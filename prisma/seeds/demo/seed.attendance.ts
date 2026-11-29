import { PrismaClient } from '@prisma/client'
import { addLocalDays, currentAttendanceDate, localMidnightUtc } from '../../../src/lib/attendance'

const prisma = new PrismaClient()

const DAYS_BACK = 30
const ABSENCE_RATE = 0.1
const HOUR = 60 * 60 * 1000

// Deterministic PRNG so every run produces the same data
let seed = 7
function rand(): number {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}
function randInt(min: number, max: number): number {
  return Math.floor(rand() * (max - min + 1)) + min
}

function localDay(daysAgo: number): Date {
  return addLocalDays(localMidnightUtc(new Date()), -daysAgo)
}
function at(day: Date, hours: number, minutes: number): Date {
  return new Date(day.getTime() + hours * HOUR + minutes * 60 * 1000)
}

async function main() {
  console.log('Start seeding attendance data ...')

  // Remove attendance data from previous runs
  await prisma.shiftCorrection.deleteMany()
  await prisma.workerShift.deleteMany()

  const workers = await prisma.worker.findMany({
    where: { isActive: true },
    select: { id: true },
    orderBy: { id: 'asc' },
  })
  const admin = await prisma.authUser.findFirst({ where: { isAdmin: true } })

  if (workers.length === 0) {
    throw new Error('Run a demo seed first (prisma:seed:demo:full or prisma:seed:demo): no workers found.')
  }

  // Edge cases: second worker has a shift open since today, third has one left open since yesterday
  const openTodayWorkerId = workers[1]?.id
  const staleOpenWorkerId = workers[2]?.id

  const closedShifts: Array<{ workerId: number; startedAt: Date; endedAt: Date }> = []
  for (const worker of workers) {
    const startDaysAgo = worker.id === staleOpenWorkerId ? 2 : 1
    for (let daysAgo = DAYS_BACK; daysAgo >= startDaysAgo; daysAgo--) {
      const day = localDay(daysAgo)
      const weekday = currentAttendanceDate(day).getUTCDay()
      if (weekday === 0) continue
      if (weekday === 6 && rand() < 0.7) continue
      if (rand() < ABSENCE_RATE) continue

      const startedAt = at(day, randInt(7, 9), randInt(0, 59))
      const hours = weekday === 6 ? randInt(3, 5) : randInt(6, 9)
      const endedAt = new Date(startedAt.getTime() + hours * HOUR + randInt(0, 59) * 60 * 1000)
      closedShifts.push({ workerId: worker.id, startedAt, endedAt })
    }
  }
  await prisma.workerShift.createMany({ data: closedShifts })

  let openCount = 0
  if (openTodayWorkerId) {
    await prisma.workerShift.create({
      data: { workerId: openTodayWorkerId, startedAt: new Date(Date.now() - 2 * HOUR) },
    })
    openCount++
  }
  if (staleOpenWorkerId) {
    await prisma.workerShift.create({
      data: { workerId: staleOpenWorkerId, startedAt: at(localDay(1), 8, 15) },
    })
    openCount++
  }

  let correctionCount = 0
  if (admin) {
    const toCorrect = await prisma.workerShift.findMany({
      where: { endedAt: { not: null } },
      orderBy: { startedAt: 'desc' },
      take: 3,
    })
    const reasons = [
      'Olvidó registrar la salida.',
      'Registró la entrada tarde por falla del dispositivo.',
      'Ajuste solicitado por el trabajador.',
    ]
    for (const [i, shift] of toCorrect.entries()) {
      const originalEndedAt = new Date(shift.endedAt!.getTime() + 3 * HOUR)
      await prisma.shiftCorrection.create({
        data: {
          workerShiftId: shift.id,
          editorAuthUserId: admin.id,
          reason: reasons[i],
          originalStartedAt: shift.startedAt,
          originalEndedAt,
          updatedStartedAt: shift.startedAt,
          updatedEndedAt: shift.endedAt,
        },
      })
      correctionCount++
    }
  }

  console.log(`  ${closedShifts.length} turnos cerrados, ${openCount} abiertos, ${correctionCount} correcciones (${workers.length} trabajadores)`)
  console.log('Attendance seeding finished!')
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
