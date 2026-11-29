import prisma from "../src/lib/db";
import type { ProductVariant } from "@prisma/client";

const PREFIX = "TESTING-DATA";

async function main(){
    if (process.env.NODE_ENV === "production") {
        throw new Error(
            "Annual report seed cannot run in production."
        );
    }

    const category = await prisma.productCategory.upsert({
        where: {name: "TESTING-DATA"},
        update: {},
        create: { name: "TESTING-DATA"},
    });

    const unit = await prisma.unit.upsert({
        where: {name: "TESTING-DATA"},
        update: {},
        create: {name:"TESTING-DATA"},
    });


    
    // The first product needs at least 3 variants (used by the multi-variant orders and process runs)
    const catalog: {
        code: string;
        name: string;
        variants: [name: string, presentation: string][];
    }[] = [
        { code: "GAL", name: "Galletas", variants: [
            ["Amaranto", "250 g"],
            ["Mezquite", "500 g"],
            ["Chocolate", "500 g"],
            ["Vainilla", "250 g"],
        ] },
        { code: "HAR", name: "Harina", variants: [
            ["Amaranto", "500 g"],
            ["Mezquite", "1 kg"],
            ["Maíz", "1 kg"],
            ["Plátano verde", "250 g"],
        ] },
        { code: "FRI", name: "Frijol", variants: [
            ["Negro", "1 kg"],
            ["Bayo", "5 kg"],
            ["Pinto", "1 kg"],
        ] },
        { code: "CAF", name: "Sustituto de café", variants: [
            ["Mezquite", "250 g"],
            ["Garbanzo", "500 g"],
        ] },
        { code: "TOS", name: "Tostadas", variants: [
            ["Maíz azul", "300 g"],
            ["Nopal", "300 g"],
            ["Amaranto", "500 g"],
        ] },
        { code: "TOR", name: "Tortillas", variants: [
            ["Maíz azul", "1 kg"],
            ["Mezquite", "500 g"],
        ] },
        { code: "BAR", name: "Barras", variants: [
            ["Amaranto", "40 g"],
            ["Mezquite", "40 g"],
            ["Chocolate", "60 g"],
        ] },
        { code: "GRA", name: "Granola", variants: [
            ["Amaranto", "400 g"],
            ["Mezquite", "250 g"],
        ] },
        { code: "ALE", name: "Alegrías", variants: [
            ["Tradicional", "100 g"],
            ["Cacahuate", "100 g"],
            ["Chocolate", "250 g"],
        ] },
        { code: "PIN", name: "Pinole", variants: [
            ["Maíz", "500 g"],
            ["Mezquite", "250 g"],
        ] },
        { code: "ATO", name: "Atole", variants: [
            ["Mezquite", "400 g"],
            ["Amaranto", "400 g"],
            ["Maíz", "1 kg"],
        ] },
        { code: "MIE", name: "Miel", variants: [
            ["Mezquite", "500 g"],
            ["Azahar", "250 g"],
        ] },
        { code: "CHI", name: "Chiles secos", variants: [
            ["Ancho", "250 g"],
            ["Guajillo", "500 g"],
            ["Árbol", "100 g"],
        ] },
        { code: "NOP", name: "Nopal", variants: [
            ["Deshidratado", "200 g"],
            ["En polvo", "250 g"],
        ] },
        { code: "SAL", name: "Salsas", variants: [
            ["Macha", "250 mL"],
            ["Chile de árbol", "500 mL"],
        ] },
        { code: "SEM", name: "Semillas", variants: [
            ["Chía", "500 g"],
            ["Calabaza", "250 g"],
            ["Amaranto", "1 kg"],
        ] },
    ];

    const variants: ProductVariant[] = [];

    for (const entry of catalog) {
        const sku = `${PREFIX}-${entry.code}`;

        const product = await prisma.product.upsert({
            where: { sku },
            update: {},
            create: {
                sku,
                name: entry.name,
                categoryId: category.id,
            },
        });

        for (const [variantName, presentation] of entry.variants) {
            const variant = await prisma.productVariant.upsert({
                where: {
                    productId_name: {
                        productId: product.id,
                        name: variantName,
                    },
                },
                update: {
                    presentation,
                },
                create: {
                    productId: product.id,
                    name: variantName,
                    presentation,
                    defaultUnitId: unit.id,
                },
            });

            variants.push(variant);
        }
    }


    // Create test orders of different status, delivery variant, etc.
    async function createTestOrder(
        label: string,
        date: string,
        status: "DELIVERED" | "CANCELLED" | "SCHEDULED",
        variantId: number,
        quantity: number,
        deliveryVariant: "MAIL" | "PERSONAL" | "CONSIGNMENT" = "MAIL"
    ) {
        const clientName = `${PREFIX}-${label}`;

        const existing = await prisma.order.findFirst({
            where: { clientName },
        });

        if (existing) return;

        await prisma.order.create({
            data: {
                clientName,
                deliveryDate: new Date(date),
                status,
                deliveryVariant,
                deliveredAt:
                    status === "DELIVERED" ? new Date(date) : null,
                orderItems: {
                    create: [{
                        productVariantId: variantId,
                        quantity,
                        unitId: unit.id,
                    }],
                },
            },
        });
    }

    // test out the 2025 and 2026 boundary
    await createTestOrder(
        "end-2025",
        "2025-12-31T23:59:00.000Z",
        "DELIVERED",
        variants[0].id,
        10
    );

    await createTestOrder(
        "start-2026",
        "2026-01-01T00:01:00.000Z",
        "DELIVERED",
        variants[0].id,
        20
    );

    // test out the cancelled and scheduled orders
    await createTestOrder(
        "cancelled-2026",
        "2026-03-10T12:00:00.000Z",
        "CANCELLED",
        variants[1].id,
        5
    );

    await createTestOrder(
        "scheduled-2026",
        "2026-04-10T12:00:00.000Z",
        "SCHEDULED",
        variants[1].id,
        8
    );

    await createTestOrder(
        "multi-variant-A",
        "2026-08-10T12:00:00.000Z",
        "DELIVERED",
        variants[0].id,
        10
    );

    await createTestOrder(
        "multi-variant-B",
        "2026-08-10T12:00:00.000Z",
        "DELIVERED",
        variants[1].id,
        15
    );

    await createTestOrder(
        "multi-variant-C",
        "2026-09-10T12:00:00.000Z",
        "DELIVERED",
        variants[2].id,
        20
    );

    // create one delivered order per variant to test if the PDF page breaks are correct
    await Promise.all(
        variants.map((variant, i) =>
            createTestOrder(
                `bulk-${i + 1}`,
                "2026-06-15T12:00:00.000Z",
                "DELIVERED",
                variant.id,
                i + 1,
                i % 2 === 0 ? "MAIL" : "PERSONAL"
            )
        )
    );

    // create delivered orders in every month of 2025 and 2026 so every monthly table has data
    for (const year of [2025, 2026]) {
        for (let month = 0; month < 12; month++) {
            for (let j = 0; j < 5; j++) {
                const variant = variants[(month * 3 + j * 7) % variants.length];
                const quantity = 5 + ((month + 1) * (j + 3)) % 23 + j;
                const date = new Date(Date.UTC(year, month, 10 + j, 12)).toISOString();

                await createTestOrder(
                    `monthly-${year}-${month + 1}-${j + 1}`,
                    date,
                    "DELIVERED",
                    variant.id,
                    quantity,
                    (["MAIL", "PERSONAL", "CONSIGNMENT"] as const)[(month + j) % 3]
                );
            }
        }
    }

    // Create a process template that has two steps, mixing and packaging
    const template = await prisma.processTemplate.upsert({
        where: {
            productVariantId_version: {
                productVariantId: variants[0].id,
                version: 1,
            },
        },
        update: {},
        create: {
            productVariantId: variants[0].id,
            version: 1,
            name: `${PREFIX}-Galletas`,
        },
    });

    const mixing = await prisma.templateStep.upsert({
        where: {
            processTemplateId_position: {
                processTemplateId: template.id,
                position: 1,
            },
        },
        update: {},
        create: {
            processTemplateId: template.id,
            position: 1,
            name: "Mezclado",
            idealDurationMin: 30,
        },
    });

    const packaging = await prisma.templateStep.upsert({
        where: {
            processTemplateId_position: {
                processTemplateId: template.id,
                position: 2,
            },
        },
        update: {},
        create: {
            processTemplateId: template.id,
            position: 2,
            name: "Empaquetado",
            idealDurationMin: 20,
        },
    });

    //Create process runs with different statuses and actual time taken
    async function createTestRun(
        code: string,
        status: "COMPLETED" | "IN_PROGRESS" | "CANCELLED",
        startedAt: string,
        actualMinutes: number,
        skipPackaging = false
    ) {
        const batchCode = `${PREFIX}-${code}`;

        const existing = await prisma.processRun.findUnique({
            where: { batchCode },
        });

        if (existing) return;

        await prisma.processRun.create({
            data: {
                batchCode,
                productVariantId: variants[0].id,
                processTemplateId: template.id,
                status,
                startedAt: new Date(startedAt),
                finishedAt:
                    status === "COMPLETED"
                        ? new Date(new Date(startedAt).getTime() + 3600000)
                        : null,
                stepExecutions: {
                    create: [
                        {
                            templateStepId: mixing.id,
                            status: "DONE",
                            actualDurationMin: actualMinutes,
                        },
                        {
                            templateStepId: packaging.id,
                            status: skipPackaging ? "SKIPPED" : "DONE",
                            actualDurationMin: skipPackaging ? null : 25,
                        },
                    ],
                },
            },
        });
    }

    //create 5 process test runs

    await createTestRun(
        "completed-2025",
        "COMPLETED",
        "2025-12-31T23:00:00.000Z",
        35
    );

    await createTestRun(
        "completed-2026-A",
        "COMPLETED",
        "2026-02-10T10:00:00.000Z",
        40
    );

    await createTestRun(
        "completed-2026-B",
        "COMPLETED",
        "2026-03-10T10:00:00.000Z",
        25,
        true
    );

    await createTestRun(
        "in-progress-2026",
        "IN_PROGRESS",
        "2026-04-10T10:00:00.000Z",
        100
    );

    await createTestRun(
        "cancelled-2026",
        "CANCELLED",
        "2026-05-10T10:00:00.000Z",
        200
    );

}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(async () => {
        await prisma.$disconnect();
    });