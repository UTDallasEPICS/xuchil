import { PrismaClient, ProcessStatus } from '@prisma/client'

// CORRIDAS DE PRODUCCIÓN Y PAUSAS (ProcessRun & ProcessPause)
// Datos para /process-control/cycle-times. Duración neta = bruta - pausa.
// Requiere las variantes 1, 3, 5, 9, 11 y las plantillas 1-5.
export async function seedProcessRuns(prisma: PrismaClient) {
  const now = new Date();
  const dayAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  type SeedRun = { gross: number; pause: number; days: number };

  const createRuns = async (
    productVariantId: number,
    processTemplateId: number,
    prefix: string,
    goodOutputQty: number,
    pauseOffsetMin: number,
    pauseReason: string,
    runs: SeedRun[],
  ) => {
    for (let i = 0; i < runs.length; i++) {
      const { gross, pause, days } = runs[i];
      const finishTime = dayAgo(days);
      const startTime = new Date(finishTime.getTime() - gross * 60 * 1000);

      await prisma.processRun.create({
        data: {
          productVariantId,
          processTemplateId,
          batchCode: `LOTE-${prefix}-${i + 1}`,
          status: ProcessStatus.COMPLETED,
          startedAt: startTime,
          finishedAt: finishTime,
          goodOutputQty,
          ...(pause > 0
            ? {
                processPauses: {
                  create: [
                    {
                      startedAt: new Date(startTime.getTime() + pauseOffsetMin * 60 * 1000),
                      endedAt: new Date(startTime.getTime() + (pauseOffsetMin + pause) * 60 * 1000),
                      reason: pauseReason,
                    },
                  ],
                },
              }
            : {}),
        },
      });
    }
  };

  // Harina de Mezquite: 7 corridas, netas 180, 180, 225, 240, 270, 360, 600.
  // Todo: mediana 240, promedio 293.6. 30 días (sin la de 600): mediana 232.5, promedio 242.5.
  await createRuns(1, 1, 'MEZQUITE', 50, 20, 'Mantenimiento / Limpieza', [
    { gross: 180, pause: 0, days: 2 },
    { gross: 210, pause: 30, days: 3 },
    { gross: 240, pause: 15, days: 5 },
    { gross: 260, pause: 20, days: 12 },
    { gross: 310, pause: 40, days: 18 },
    { gross: 420, pause: 60, days: 25 },
    { gross: 680, pause: 80, days: 50 },
  ]);

  // Sustituto de Café: N = 2, muestra limitada (netas 140, 210)
  await createRuns(11, 2, 'CAFE', 30, 15, 'Espera de tostadora', [
    { gross: 150, pause: 10, days: 4 },
    { gross: 230, pause: 20, days: 10 },
  ]);

  // Galletas de Amaranto: 4 corridas (netas 80, 95, 120, 170)
  await createRuns(5, 3, 'GALLETA', 100, 10, 'Espera de horno', [
    { gross: 90, pause: 10, days: 1 },
    { gross: 110, pause: 15, days: 4 },
    { gross: 125, pause: 5, days: 8 },
    { gross: 200, pause: 30, days: 16 },
  ]);

  // Frijol Negro: 5 corridas muy cercanas (netas 150, 152, 148, 155, 160)
  await createRuns(9, 5, 'FRIJOL', 40, 30, 'Cambio de costales', [
    { gross: 150, pause: 0, days: 2 },
    { gross: 160, pause: 8, days: 6 },
    { gross: 158, pause: 10, days: 9 },
    { gross: 165, pause: 10, days: 14 },
    { gross: 170, pause: 10, days: 20 },
  ]);

  // Harina de Maíz: N = 1 (neta 185)
  await createRuns(3, 4, 'MAIZ', 20, 0, '', [
    { gross: 185, pause: 0, days: 3 },
  ]);

  // Corridas inválidas: las 5 terminan dentro de los últimos 7 días y se omiten en todo período.
  const invalidRun = (batchCode: string, startedAt: Date | null, finishedAt: Date) =>
    prisma.processRun.create({
      data: { productVariantId: 1, processTemplateId: 1, batchCode, status: ProcessStatus.COMPLETED, startedAt, finishedAt },
    });

  const invalidFinish = dayAgo(1);
  await invalidRun('INVALIDA-SIN-INICIO', null, invalidFinish);
  await invalidRun('INVALIDA-NEGATIVA', new Date(invalidFinish.getTime() + 45 * 60 * 1000), invalidFinish);
  await invalidRun('INVALIDA-SUBMINUTO', new Date(invalidFinish.getTime() - 15 * 1000), invalidFinish);
  await invalidRun('INVALIDA-MAS-DE-4-DIAS', new Date(invalidFinish.getTime() - 5 * 24 * 60 * 60 * 1000), invalidFinish);

  const corruptStart = dayAgo(4);
  await prisma.processRun.create({
    data: {
      productVariantId: 11,
      processTemplateId: 2,
      batchCode: 'INVALIDA-PAUSA-CORRUPTA',
      status: ProcessStatus.COMPLETED,
      startedAt: corruptStart,
      finishedAt: new Date(corruptStart.getTime() + 30 * 60 * 1000),
      processPauses: {
        create: [
          {
            startedAt: corruptStart,
            endedAt: new Date(corruptStart.getTime() + 60 * 60 * 1000),
            reason: 'Pausa corrupta',
          },
        ],
      },
    },
  });
  console.log('  Corridas de producción (tiempos de ciclo)');
}
