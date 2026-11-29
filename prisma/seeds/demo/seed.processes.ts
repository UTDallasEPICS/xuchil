import { PrismaClient, ProcessStatus } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log(`Start seeding processes...`)

  
  // PLANTILLAS DE PROCESO (ProcessTemplate)
  
  const templates = await prisma.processTemplate.createMany({
    data: [
      { id: 1, productVariantId: 1, version: 1, name: "Producción Harina de Mezquite" },
      { id: 2, productVariantId: 11, version: 1, name: "Producción Sustituto de Café" },
      { id: 3, productVariantId: 5, version: 1, name: "Producción Galletas de Amaranto" },
      { id: 4, productVariantId: 3, version: 1, name: "Producción Harina de Maíz" },
      { id: 5, productVariantId: 9, version: 1, name: "Producción Frijol Negro" },
      { id: 6, productVariantId: 6, version: 1, name: "Producción Galletas de Mezquite" },
    ]
  });
  console.log('  Plantillas de proceso creadas');

  
  // PASOS DE PLANTILLA (TemplateStep)
  

  // Harina de Mezquite (17 pasos)
  await prisma.templateStep.createMany({
    data: [
      { id: 1, processTemplateId: 1, position: 1, name: "Recepción de materia prima", idealDurationMin: 2, requiresInput: true, instructions: "Verificar y pesar la materia prima recibida." },
      { id: 2, processTemplateId: 1, position: 2, name: "Recepción de ingredientes", idealDurationMin: 2, requiresInput: false, instructions: "Registrar los ingredientes recibidos." },
      { id: 3, processTemplateId: 1, position: 3, name: "Recepción de envase y etiquetas", idealDurationMin: 2, requiresInput: false, instructions: "Verificar la calidad y cantidad de envases y etiquetas." },
      { id: 4, processTemplateId: 1, position: 4, name: "Transporte", idealDurationMin: 5, requiresInput: false, instructions: "Trasladar la materia prima al área de procesamiento." },
      { id: 5, processTemplateId: 1, position: 5, name: "Pesaje de mezquite", idealDurationMin: 5, requiresInput: true, instructions: "Pesar el mezquite para su posterior procesamiento." },
      { id: 6, processTemplateId: 1, position: 6, name: "Limpieza", idealDurationMin: 10, requiresInput: false, instructions: "Limpiar y preparar la materia prima." },
      { id: 7, processTemplateId: 1, position: 7, name: "Lavado", idealDurationMin: 120, requiresInput: false, instructions: "Lavar y enjuagar las vainas de mezquite." },
      { id: 8, processTemplateId: 1, position: 8, name: "Secado", idealDurationMin: 60, requiresInput: false, instructions: "Secar la materia prima en condiciones controladas." },
      { id: 9, processTemplateId: 1, position: 9, name: "Molienda", idealDurationMin: 120, requiresInput: false, instructions: "Moler el mezquite hasta obtener una consistencia fina." },
      { id: 10, processTemplateId: 1, position: 10, name: "Tamizado", idealDurationMin: 90, requiresInput: false, instructions: "Tamizar la harina para eliminar impurezas." },
      { id: 11, processTemplateId: 1, position: 11, name: "Cernido", idealDurationMin: 180, requiresInput: false, instructions: "Cernir manualmente la harina para separarla por consistencias." },
      { id: 12, processTemplateId: 1, position: 12, name: "Almacén", idealDurationMin: 5, requiresInput: false, instructions: "Almacenar la harina en condiciones óptimas." },
      { id: 13, processTemplateId: 1, position: 13, name: "Etiquetado", idealDurationMin: 5, requiresInput: false, instructions: "Etiquetar los productos con la información correspondiente." },
      { id: 14, processTemplateId: 1, position: 14, name: "Envasado", idealDurationMin: 15, requiresInput: false, instructions: "Empaquetar el producto final." },
      { id: 15, processTemplateId: 1, position: 15, name: "Venta", idealDurationMin: 5, requiresInput: false, instructions: "Registrar la venta del producto." },
      { id: 16, processTemplateId: 1, position: 16, name: "Rastreo de mercancía", idealDurationMin: null, requiresInput: false, instructions: "Realizar el seguimiento del envío." },
      { id: 17, processTemplateId: 1, position: 17, name: "Entrega y envío", idealDurationMin: null, requiresInput: false, instructions: "Entregar el producto al cliente o al transportista." },
    ]
  });

  // Sustituto de Café (15 pasos)
  await prisma.templateStep.createMany({
    data: [
      { id: 18, processTemplateId: 2, position: 1, name: "Recepción de materia prima", idealDurationMin: 2, requiresInput: true, instructions: "Verificar y pesar la materia prima recibida." },
      { id: 19, processTemplateId: 2, position: 2, name: "Recepción de ingredientes", idealDurationMin: 2, requiresInput: false, instructions: "Registrar los ingredientes recibidos." },
      { id: 20, processTemplateId: 2, position: 3, name: "Recepción de envase y etiquetas", idealDurationMin: 2, requiresInput: false, instructions: "Verificar la calidad y cantidad de envases y etiquetas." },
      { id: 21, processTemplateId: 2, position: 4, name: "Transporte", idealDurationMin: 5, requiresInput: false, instructions: "Trasladar la materia prima al área de procesamiento." },
      { id: 22, processTemplateId: 2, position: 5, name: "Pesaje de merma", idealDurationMin: 5, requiresInput: true, instructions: "Pesar la merma a trabajar." },
      { id: 23, processTemplateId: 2, position: 6, name: "Tostado", idealDurationMin: 120, requiresInput: false, instructions: "Tostar la merma de manera uniforme." },
      { id: 24, processTemplateId: 2, position: 7, name: "Molienda", idealDurationMin: 120, requiresInput: false, instructions: "Moler la materia para obtener la consistencia adecuada." },
      { id: 25, processTemplateId: 2, position: 8, name: "Tamizado", idealDurationMin: 90, requiresInput: false, instructions: "Tamizar el producto para eliminar impurezas." },
      { id: 26, processTemplateId: 2, position: 9, name: "Cernido", idealDurationMin: 60, requiresInput: false, instructions: "Cernir manualmente el producto." },
      { id: 27, processTemplateId: 2, position: 10, name: "Almacén", idealDurationMin: 5, requiresInput: false, instructions: "Almacenar el producto terminado." },
      { id: 28, processTemplateId: 2, position: 11, name: "Etiquetado", idealDurationMin: 5, requiresInput: false, instructions: "Etiquetar el producto con la información necesaria." },
      { id: 29, processTemplateId: 2, position: 12, name: "Envasado", idealDurationMin: 15, requiresInput: false, instructions: "Empaquetar el producto final." },
      { id: 30, processTemplateId: 2, position: 13, name: "Venta", idealDurationMin: 5, requiresInput: false, instructions: "Registrar la venta del producto." },
      { id: 31, processTemplateId: 2, position: 14, name: "Rastreo de mercancía", idealDurationMin: null, requiresInput: false, instructions: "Realizar el seguimiento del envío." },
      { id: 32, processTemplateId: 2, position: 15, name: "Entrega y envío", idealDurationMin: null, requiresInput: false, instructions: "Entregar el producto al cliente o transportista." },
    ]
  });

  // Galletas de Amaranto (3 pasos)
  await prisma.templateStep.createMany({
    data: [
      { id: 33, processTemplateId: 3, position: 1, name: "Molienda y tamizado", idealDurationMin: 45, requiresInput: true, instructions: "Moler y tamizar el amaranto." },
      { id: 34, processTemplateId: 3, position: 2, name: "Lavado y secado", idealDurationMin: 45, requiresInput: false, instructions: "Lavar y secar los ingredientes." },
      { id: 35, processTemplateId: 3, position: 3, name: "Envasado", idealDurationMin: 60, requiresInput: false, instructions: "Envasar las galletas de amaranto." },
    ]
  });

  // Harina de Maíz (2 pasos)
  await prisma.templateStep.createMany({
    data: [
      { id: 36, processTemplateId: 4, position: 1, name: "Lavado", idealDurationMin: 90, requiresInput: true, instructions: "Lavar el maíz para eliminar impurezas." },
      { id: 37, processTemplateId: 4, position: 2, name: "Secado", idealDurationMin: 90, requiresInput: false, instructions: "Secar el maíz en condiciones controladas." },
    ]
  });

  // Frijol Negro (2 pasos)
  await prisma.templateStep.createMany({
    data: [
      { id: 38, processTemplateId: 5, position: 1, name: "Clasificación", idealDurationMin: 60, requiresInput: true, instructions: "Clasificar el frijol por calidad." },
      { id: 39, processTemplateId: 5, position: 2, name: "Embolsado de 5kg", idealDurationMin: 90, requiresInput: false, instructions: "Embolsar el frijol en presentaciones de 5kg." },
    ]
  });

  // Galletas de Mezquite (3 pasos)
  await prisma.templateStep.createMany({
    data: [
      { id: 40, processTemplateId: 6, position: 1, name: "Preparación de la mezcla", idealDurationMin: 60, requiresInput: true, instructions: "Preparar la mezcla para las galletas." },
      { id: 41, processTemplateId: 6, position: 2, name: "Horneado", idealDurationMin: 90, requiresInput: false, instructions: "Hornear las galletas de mezquite." },
      { id: 42, processTemplateId: 6, position: 3, name: "Decoración", idealDurationMin: 60, requiresInput: false, instructions: "Decorar las galletas terminadas." },
    ]
  });
  console.log('  Pasos de plantilla creados');

  
  // MATERIALES REQUERIDOS POR PASO (StepRequiredMaterial)
  
  await prisma.stepRequiredMaterial.createMany({
    data: [
      { id: 1, templateStepId: 1, rawMaterialId: 1, qtyPerUnitOutput: 2.0, unitId: 1 },
      { id: 2, templateStepId: 18, rawMaterialId: 1, qtyPerUnitOutput: 1.5, unitId: 1 },
      { id: 3, templateStepId: 33, rawMaterialId: 6, qtyPerUnitOutput: 0.5, unitId: 1 },
      { id: 4, templateStepId: 40, rawMaterialId: 2, qtyPerUnitOutput: 0.3, unitId: 1 },
    ]
  });
  console.log('  Materiales requeridos creados');

  
  // CORRIDAS DE PRODUCCIÓN Y PAUSAS (ProcessRun & ProcessPause)
  // Datos para /process-control/cycle-times. Duración neta = bruta - pausa.
  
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
  console.log('  Corridas de producción creadas');

  console.log(`Seeding processes completed!`);
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
