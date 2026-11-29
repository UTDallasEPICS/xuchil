import {
  PrismaClient,
  ProcessStatus,
  StepStatus,
  DeliveryVariant,
  OrderStatus,
} from '@prisma/client'

const prisma = new PrismaClient()

const TAG = 'report-seed'
const BATCH_PREFIX = 'RPT-'
const YEARS = [2025, 2026]
const ORDERS_PER_YEAR = 75
const RUNS_PER_YEAR = 20
// 2026 data stops before November (current month)
const MAX_MONTH_BY_YEAR: Record<number, number> = { 2025: 11, 2026: 9 }
// Share of steps in a completed run that get paused partway through
const PAUSE_CHANCE = 0.3
const PAUSE_REASONS = [
  'Falta de material',
  'Limpieza de equipo',
  'Falla de equipo',
  'Descanso',
]

const CLIENTS = [
  'Adán Yair Jiménez Santiago',
  'Alejandra Cruz Martínez',
  'Luis Fernando Vázquez Ríos',
  'Patricia López Ramos',
  'José Hernández Canseco',
  'María Guadalupe Torres',
  'Carlos Ortiz Mendoza',
  'Sofía Ramírez Luna',
  'Tienda Naturista Oaxaca',
  'Mercado Orgánico Centro',
]

// Deterministic PRNG so every run produces the same data
let seed = 42
function rand(): number {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}
function randInt(min: number, max: number): number {
  return Math.floor(rand() * (max - min + 1)) + min
}
function pick<T>(items: T[]): T {
  return items[randInt(0, items.length - 1)]
}
function weightedPick<T>(items: T[]): T {
  // earlier items are more likely
  const weights = items.map((_, i) => items.length - i)
  const total = weights.reduce((a, b) => a + b, 0)
  let r = rand() * total
  for (let i = 0; i < items.length; i++) {
    r -= weights[i]
    if (r <= 0) return items[i]
  }
  return items[items.length - 1]
}
function randomDate(year: number): Date {
  const month = randInt(0, MAX_MONTH_BY_YEAR[year])
  return new Date(Date.UTC(year, month, randInt(1, 28), randInt(14, 22), randInt(0, 59)))
}

async function main() {
  console.log('Start seeding report data ...')

  // Remove data from previous runs of this script
  await prisma.stepExecution.deleteMany({
    where: { processRun: { batchCode: { startsWith: BATCH_PREFIX } } },
  })
  await prisma.processPause.deleteMany({
    where: { processRun: { batchCode: { startsWith: BATCH_PREFIX } } },
  })
  await prisma.processRun.deleteMany({ where: { batchCode: { startsWith: BATCH_PREFIX } } })
  await prisma.orderItem.deleteMany({ where: { order: { notes: TAG } } })
  await prisma.order.deleteMany({ where: { notes: TAG } })

  const variants = await prisma.productVariant.findMany({
    where: { isActive: true },
    orderBy: { id: 'asc' },
  })
  const templates = await prisma.processTemplate.findMany({
    where: { isActive: true },
    include: { templateSteps: { orderBy: { position: 'asc' } } },
  })
  const workers = await prisma.worker.findMany({ select: { id: true } })
  const admin = await prisma.authUser.findFirst({ where: { isAdmin: true } })

  if (variants.length === 0 || templates.length === 0 || workers.length === 0) {
    throw new Error('Run a demo seed first (prisma:seed:demo:full): no variants, templates or workers found.')
  }

  const deliveryVariants = [
    DeliveryVariant.MAIL,
    DeliveryVariant.PERSONAL,
    DeliveryVariant.CONSIGNMENT,
  ]

  async function createOrder(
    deliveryDate: Date,
    status: OrderStatus,
    deliveryVariant: DeliveryVariant,
  ) {
    const itemCount = randInt(1, 4)
    const chosen = new Set<number>()
    while (chosen.size < Math.min(itemCount, variants.length)) {
      chosen.add(weightedPick(variants).id)
    }

    await prisma.order.create({
      data: {
        clientName: pick(CLIENTS),
        addressText: 'Oaxaca, Oax.',
        deliveryDate,
        deliveryVariant,
        status,
        deliveredAt: status === OrderStatus.DELIVERED ? deliveryDate : null,
        createdByUserId: admin?.id ?? null,
        notes: TAG,
        orderItems: {
          create: Array.from(chosen).map((variantId) => {
            const variant = variants.find((v) => v.id === variantId)!
            return {
              productVariantId: variantId,
              quantity: randInt(2, 25),
              unitId: variant.defaultUnitId,
            }
          }),
        },
      },
    })
  }

  async function createRun(
    n: number,
    startedAt: Date,
    status: ProcessStatus,
    template = pick(templates),
  ) {
    const steps = template.templateSteps.filter((s) => s.idealDurationMin !== null)
    const completed = status === ProcessStatus.COMPLETED
    const stepsToRun = completed ? steps : steps.slice(0, Math.max(1, Math.floor(steps.length / 2)))

    let cursor = startedAt.getTime()
    const pauses: { startedAt: Date; endedAt: Date; reason: string }[] = []
    const executions = stepsToRun.map((step) => {
      const ideal = step.idealDurationMin as number
      const actual = Math.max(1, Math.round(ideal * (0.8 + rand() * 0.7)))
      const stepStart = new Date(cursor)
      cursor += actual * 60 * 1000
      // A pause stretches the step's wall-clock time; actualDurationMin stays net of it,
      // like the finish action in api/step-executions computes it.
      if (completed && rand() < PAUSE_CHANCE) {
        const pauseStart = stepStart.getTime() + Math.floor((actual * 60 * 1000) / 2)
        const pauseMs = randInt(5, 30) * 60 * 1000
        pauses.push({
          startedAt: new Date(pauseStart),
          endedAt: new Date(pauseStart + pauseMs),
          reason: pick(PAUSE_REASONS),
        })
        cursor += pauseMs
      }
      return {
        templateStepId: step.id,
        workerId: pick(workers).id,
        status: StepStatus.DONE,
        startedAt: stepStart,
        finishedAt: new Date(cursor),
        actualDurationMin: actual,
        notes: TAG,
      }
    })

    const planned = randInt(10, 50)
    await prisma.processRun.create({
      data: {
        productVariantId: template.productVariantId,
        processTemplateId: template.id,
        batchCode: `${BATCH_PREFIX}${startedAt.getUTCFullYear()}-${n}`,
        createdByWorkerId: pick(workers).id,
        plannedQty: planned,
        plannedUnitId: 1,
        status,
        startedAt,
        finishedAt: completed ? new Date(cursor) : null,
        goodOutputQty: completed ? planned - randInt(0, 3) : null,
        scrapQty: completed ? randInt(0, 3) : null,
        outputUnitId: completed ? 1 : null,
        notes: TAG,
        stepExecutions: { create: executions },
        processPauses: { create: pauses },
      },
    })
  }

  let orderCount = 0
  let runCount = 0

  for (const year of YEARS) {
    for (let i = 0; i < ORDERS_PER_YEAR; i++) {
      const status = rand() < 0.85 ? OrderStatus.DELIVERED : OrderStatus.CANCELLED
      await createOrder(randomDate(year), status, pick(deliveryVariants))
      orderCount++
    }

    for (let i = 0; i < RUNS_PER_YEAR; i++) {
      await createRun(++runCount, randomDate(year), ProcessStatus.COMPLETED)
    }
  }

  // Edge cases
  // Year boundary (local time): should fall in 2025 and 2026 respectively
  await createOrder(new Date(2025, 11, 31, 23, 30), OrderStatus.DELIVERED, DeliveryVariant.MAIL)
  await createOrder(new Date(2026, 0, 1, 0, 30), OrderStatus.DELIVERED, DeliveryVariant.MAIL)
  // Scheduled order (should not count as delivered)
  await createOrder(new Date(Date.UTC(2026, 2, 15, 15)), OrderStatus.SCHEDULED, DeliveryVariant.PERSONAL)
  orderCount += 3

  // In-progress and cancelled runs (should be excluded once the report filters by COMPLETED)
  await createRun(++runCount, new Date(Date.UTC(2026, 4, 10, 14)), ProcessStatus.IN_PROGRESS)
  await createRun(++runCount, new Date(Date.UTC(2026, 5, 3, 14)), ProcessStatus.CANCELLED)

  console.log(`  ${orderCount} pedidos y ${runCount} corridas de proceso creados (${YEARS.join(', ')})`)
  console.log('Report seeding finished!')
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (e) => {
    console.error(e)
    await prisma.$disconnect()
    process.exit(1)
  })
