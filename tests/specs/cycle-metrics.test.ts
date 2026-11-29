import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {SignJWT} from 'jose';
import {PrismaClient} from '@prisma/client';

// Cycle-time stats checked against a RUNNING dev server and a dev.db freshly loaded with
// `pnpm prisma:seed:demo` or `pnpm prisma:seed:demo:full`. Expected numbers are worked out by hand
// from the runs in prisma/seeds/demo/seed.process-runs.ts, so production runs added after seeding will break them.
// Skipped (not failed) when no server answers at BASE_URL or the demo runs aren't there.
if (existsSync('.env')) process.loadEnvFile('.env');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const COOKIE = process.env.SESSION_COOKIE_NAME || 'session';
const MEZQUITE = 1;
const CAFE = 11;
const MAIZ = 3;

type Task = {
  variantId: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  average: number;
  max: number;
  count: number;
  hasSufficientData: boolean;
};
type Metrics = {totalQualifyingRuns: number; totalExcludedRuns: number; categories: {tasks: Task[]}[]};

async function cookieFor(user: {id: number; workerId: number | null}): Promise<string> {
  const key = new TextEncoder().encode(process.env.SESSION_SECRET);
  const token = await new SignJWT({authUserId: user.id, workerId: user.workerId, isAdmin: false})
    .setProtectedHeader({alg: 'HS256'})
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(key);
  return `${COOKIE}=${token}`;
}

describe('cycle metrics API', function () {
  const prisma = new PrismaClient();
  let worker: string;

  async function metrics(query: string): Promise<Metrics> {
    const res = await fetch(`${BASE_URL}/api/process-runs/cycle-metrics?${query}`, {headers: {cookie: worker}});
    assert.equal(res.status, 200);
    return res.json();
  }

  function task(body: Metrics, variantId: number): Task {
    const found = body.categories.flatMap((c) => c.tasks).find((t) => t.variantId === variantId);
    assert.ok(found, `variant ${variantId} in response`);
    return found;
  }

  before(async function () {
    try {
      await fetch(BASE_URL + '/api/health');
    } catch {
      this.skip();
    }
    if (!(await prisma.processRun.findFirst({where: {batchCode: 'LOTE-MEZQUITE-1'}}))) this.skip();
    const login = await prisma.authUser.findFirstOrThrow({where: {isAdmin: false, isActive: true, workerId: {not: null}}});
    worker = await cookieFor(login);
  });

  after(() => prisma.$disconnect());

  it('rejects requests without a login', async () => {
    const res = await fetch(`${BASE_URL}/api/process-runs/cycle-metrics`, {redirect: 'manual'});
    assert.equal(res.status, 401);
  });

  it('computes net minutes for the last 30 days by default', async () => {
    // Net 180, 180, 225, 240, 270, 360 (the 600-minute run finished 50 days ago).
    const t = task(await metrics(''), MEZQUITE);
    assert.deepEqual(
      {min: t.min, q1: t.q1, median: t.median, q3: t.q3, average: t.average, max: t.max, count: t.count},
      {min: 180, q1: 191.3, median: 232.5, q3: 262.5, average: 242.5, max: 360, count: 6},
    );
    assert.equal(t.hasSufficientData, true);
  });

  it('includes pauses in gross mode', async () => {
    // Gross 180, 210, 240, 260, 310, 420.
    const t = task(await metrics('period=30d&mode=gross'), MEZQUITE);
    assert.deepEqual({min: t.min, median: t.median, average: t.average, max: t.max}, {min: 180, median: 250, average: 270, max: 420});
  });

  it('filters by period', async () => {
    const week = task(await metrics('period=7d'), MEZQUITE);
    assert.equal(week.count, 3);
    assert.equal(week.hasSufficientData, false);

    const all = task(await metrics('period=all'), MEZQUITE);
    assert.deepEqual({count: all.count, median: all.median, average: all.average, max: all.max}, {count: 7, median: 240, average: 293.6, max: 600});
  });

  it('flags small samples', async () => {
    const body = await metrics('period=30d');
    assert.deepEqual([task(body, CAFE).count, task(body, CAFE).hasSufficientData], [2, false]);
    assert.deepEqual([task(body, MAIZ).min, task(body, MAIZ).max, task(body, MAIZ).count], [185, 185, 1]);
  });

  it('skips runs with missing, reversed, sub-minute, over-4-day or fully paused times', async () => {
    for (const period of ['7d', '30d', 'all']) {
      const body = await metrics(`period=${period}`);
      assert.equal(body.totalExcludedRuns, 5, period);
    }
    assert.equal((await metrics('period=30d')).totalQualifyingRuns, 18);
  });
});
