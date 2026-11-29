import prisma from "@/lib/db";
import {
    AnnualReportData,
    DeliverySummary,
    MonthlySummary,
    PopularProduct,
    ProductAnnualSummary,
    ProcessTimeSummary,
} from "./types";

/*
 This is the main function where the data will be queried, calculated, and returned for the annual report.
 */
export async function getAnnualReportData(
    year: number
): Promise<AnnualReportData> {

    const orders = await getOrdersForYear(year);
    const processRuns = await getProcessRunsForYear(year);

    return {
        year,
        deliverySummary: calculateDeliverySummary(orders),
        monthlySummaries: calculateMonthlySummaries(orders),
        popularProducts: calculatePopularProducts(orders),
        productSummaries: calculateProductSummaries(orders),
        processTimes: calculateProcessTimes(processRuns),
    };
}


/*
    This section is for the database queries to get the orders and process runs for the year
*/

async function getOrdersForYear(year: number) {
    const startDate = new Date(Date.UTC(year, 0, 1));
    const endDate = new Date(Date.UTC(year + 1, 0, 1));

    return prisma.order.findMany({
        where: {
            deliveryDate: {
                gte: startDate,
                lt: endDate,
            },
        },

        include: {
            orderItems: {
                include: {
                    productVariant: {
                        include: {
                            product: true,
                        },
                    },
                },
            },
        },

        orderBy: {
            deliveryDate: "asc",
        },
    });
}


async function getProcessRunsForYear(year: number) {
    const startDate = new Date(Date.UTC(year, 0, 1));
    const endDate = new Date(Date.UTC(year + 1, 0, 1));

    return prisma.processRun.findMany({
        where: {
            status: "COMPLETED",
            startedAt: {
                gte: startDate,
                lt: endDate,
            },
        },

        include: {
            productVariant: {
                include: {
                    product: true,
                },
            },

            processPauses: true,

            processTemplate: {
                include: {
                    templateSteps: true,
                },
            },

            stepExecutions: {
                include: {
                    templateStep: true,
                },
            },
        },
    });
}


/* 
    calculate the delivery summary for each product, including mail, personal, consignment, cancelled, and total deliveries
    this will be used for the delivery summary table in the report(pg. 11)
*/

function calculateDeliverySummary(
    orders: Awaited<ReturnType<typeof getOrdersForYear>>
): DeliverySummary[] {

    const deliveryMap =
        new Map<number, DeliverySummary>();

    for (const order of orders) {
        for (const item of order.orderItems) {

            const variantId =
                item.productVariant.id;

            let summary =
                deliveryMap.get(variantId);

            if (!summary) {
                summary = {
                    product: `${item.productVariant.product.name} - ${item.productVariant.name} (${item.productVariant.presentation ?? "N/A"})`,
                    mail: 0,
                    personal: 0,
                    consignment: 0,
                    cancelled: 0,
                    totalDeliveries: 0,
                };

                deliveryMap.set(
                    variantId,
                    summary
                );
            }

            const quantity =
                Number(item.quantity);

            if (order.status === "CANCELLED") {
                summary.cancelled += quantity;
                continue;
            }

            if (order.status !== "DELIVERED") {
                continue;
            }

            switch (order.deliveryVariant) {
                case "MAIL":
                    summary.mail += quantity;
                    break;

                case "PERSONAL":
                    summary.personal += quantity;
                    break;

                case "CONSIGNMENT":
                    summary.consignment += quantity;
                    break;
            }

            summary.totalDeliveries += quantity;
        }
    }

    return Array.from(deliveryMap.values())
        .filter(
            (summary) =>
                summary.totalDeliveries > 0 ||
                summary.cancelled > 0
        )
        .sort((a, b) =>
            a.product.localeCompare(b.product, "es", {
                numeric: true,
            })
        );
}


/* 
    This section will caluclate the monthy summaries, including the top 4 products for each month, and their rank, name, and units sold
    this will be used for the monthly summaries table in the report(pg. 2-5)
*/


function calculateMonthlySummaries(
    orders: Awaited<ReturnType<typeof getOrdersForYear>>
): MonthlySummary[] {

    const monthlySummaries: MonthlySummary[] = [];

    for (let month = 0; month < 12; month++) {

        const productMap = new Map<
            number,
            { product: string; unitsSold: number }
        >();

        const monthlyOrders = orders.filter(
            (order) =>
                order.deliveryDate.getUTCMonth() === month
        );

        for (const order of monthlyOrders) {

            if (order.status !== "DELIVERED") {
                continue;
            }

            for (const item of order.orderItems) {

                const variantId = item.productVariant.id;

                const productName =
                    item.productVariant.product.name;

                const variantName =
                    item.productVariant.name;

                const presentation =
                    item.productVariant.presentation ?? "N/A";

                const quantity = Number(item.quantity);

                let summary = productMap.get(variantId);

                if (!summary) {
                    summary = {
                        product: `${productName} - ${variantName} (${presentation})`,
                        unitsSold: 0,
                    };

                    productMap.set(variantId, summary);
                }

                summary.unitsSold += quantity;
            }
        }

        const products = Array.from(productMap.values())
            .sort((a, b) => b.unitsSold - a.unitsSold)
            .slice(0, 4)
            .map((summary, index) => ({
                rank: index + 1,
                product: summary.product,
                unitsSold: summary.unitsSold,
            }));

        monthlySummaries.push({
            month: month + 1,
            products,
        });
    }

    return monthlySummaries;
}



/* 
    This section will calculate the most popular products for the year, including their rank, name, and units sold
    this will be used for the popular products table in the report(pg. 2)
*/


function calculatePopularProducts(
    orders: Awaited<ReturnType<typeof getOrdersForYear>>
): PopularProduct[] {

    const annualProductMap = new Map<
        number,
        { product: string; unitsSold: number }
    >();

    for (const order of orders) {

        if (order.status !== "DELIVERED") {
            continue;
        }

        for (const item of order.orderItems) {

            const variantId = item.productVariant.id;

            const productName =
                item.productVariant.product.name;

            const variantName =
                item.productVariant.name;

            const presentation =
                item.productVariant.presentation ?? "N/A";

            const quantity = Number(item.quantity);

            let summary = annualProductMap.get(variantId);

            if (!summary) {
                summary = {
                    product: `${productName} - ${variantName} (${presentation})`,
                    unitsSold: 0,
                };

                annualProductMap.set(variantId, summary);
            }

            summary.unitsSold += quantity;
        }
    }

    return Array.from(annualProductMap.values())
        .sort((a, b) => b.unitsSold - a.unitsSold)
        .slice(0, 14)
        .map((summary, index) => ({
            rank: index + 1,
            product: summary.product,
            unitsSold: summary.unitsSold,
        }));
}



/* 
    This section will calculate the product summaries for the year, including the total units sold, variants, and the four most popular months for each product
    this will be used for the product summaries table in the report(pg. 6-10)
*/


function calculateProductSummaries(
    orders: Awaited<ReturnType<typeof getOrdersForYear>>
): ProductAnnualSummary[] {

    // Group by product ID instead of variant name
    const productSummaryMap =
        new Map<number, ProductAnnualSummary>();

    // Track variant IDs separately for each product
    const variantMaps = new Map<
        number,
        Map<number, ProductAnnualSummary["variants"][number]>
    >();

    // Track monthly totals for each product
    const productMonthTotals = new Map<
        number,
        Map<number, number>
    >();

    for (const order of orders) {

        // Only include delivered orders
        if (order.status !== "DELIVERED") {
            continue;
        }

        const month = order.deliveryDate.getUTCMonth() + 1;

        for (const item of order.orderItems) {

            const productId = item.productVariant.product.id;
            const productName = item.productVariant.product.name;

            const variantId = item.productVariant.id;
            const variantName = item.productVariant.name;

            const presentation =
                item.productVariant.presentation ?? "N/A";

            const quantity = Number(item.quantity);

            // Find or create the product summary
            let productSummary = productSummaryMap.get(productId);

            if (!productSummary) {
                productSummary = {
                    product: productName,
                    variants: [],
                    totalUnitsSold: 0,
                    popularMonths: [],
                };

                productSummaryMap.set(productId, productSummary);
                variantMaps.set(productId, new Map());
                productMonthTotals.set(productId, new Map());
            }

            // Find or create the variant summary
            const variantMap = variantMaps.get(productId)!;

            let variantSummary = variantMap.get(variantId);

            if (!variantSummary) {
                variantSummary = {
                    name: variantName,
                    presentation,
                    unitsSold: 0,
                };

                variantMap.set(variantId, variantSummary);
                productSummary.variants.push(variantSummary);
            }

            // Add units sold to the variant and product
            variantSummary.unitsSold += quantity;
            productSummary.totalUnitsSold += quantity;

            // Add units sold to this product's monthly totals
            const monthTotals = productMonthTotals.get(productId)!;

            monthTotals.set(
                month,
                (monthTotals.get(month) ?? 0) + quantity
            );
        }
    }

    // Find the four most popular months for each product
    for (const [productId, productSummary] of productSummaryMap) {

        const monthTotals = productMonthTotals.get(productId)!;

        productSummary.popularMonths =
            Array.from(monthTotals.entries())
                .sort((a, b) => b[1] - a[1])
                .slice(0, 4)
                .map(([month]) => month);

        productSummary.variants.sort((a, b) =>
            a.name.localeCompare(b.name, "es", {
                numeric: true,
            })
        );
    }

    return Array.from(productSummaryMap.values())
        .sort((a, b) =>
            a.product.localeCompare(b.product, "es", {
                numeric: true,
            })
        );
}



/* 
    This section is for the process times, including the expected time, actual time, dead time (pauses), and percentage of actual vs expected time for each process
    this will be used for the "Tiempo por proceso" table in the report(pg. 10)
*/

function calculateProcessTimes(
    processRuns: Awaited<
        ReturnType<typeof getProcessRunsForYear>
    >
): ProcessTimeSummary[] {

    // create a map so the products of the same name are combined
    const processMap = new Map<string, ProcessTimeSummary>();

    // actual minutes of steps that have an expected time, so the percentage compares like with like
    const comparableActualMap = new Map<string, number>();

    // pause time is kept in ms and rounded once at the end
    const pausedMsMap = new Map<string, number>();

    for (const run of processRuns) {

        const completeSteps = run.stepExecutions.filter(
            (execution) =>
                execution.status === "DONE" &&
            execution.actualDurationMin != null
        )

        //only count meaningful runs with data
        if (completeSteps.length===0){
            continue;
        }

        const key = `${run.processTemplateId}-${run.productVariantId}`;

        let total = processMap.get(key);

        if(!total){
            total = {
                process: `${run.productVariant.product.name} - ${run.productVariant.name}`,
                expectedMinutes: 0,
                actualMinutes: 0,
                deadMinutes: 0,
                timePercent: 0,
            };

            processMap.set(key, total)
        }

        for( const execution of completeSteps){

            //add up the actual time
            total.actualMinutes += execution.actualDurationMin!;

            //only steps with an expected time count toward the percentage
            const idealMinutes = execution.templateStep.idealDurationMin;

            if (idealMinutes != null && idealMinutes > 0) {
                total.expectedMinutes += idealMinutes;

                comparableActualMap.set(
                    key,
                    (comparableActualMap.get(key) ?? 0) + execution.actualDurationMin!
                );
            }
        }

        //add up the dead time from the run's closed pauses
        for (const pause of run.processPauses) {
            if (!pause.endedAt) {
                continue;
            }

            const pausedMs = pause.endedAt.getTime() - pause.startedAt.getTime();

            if (pausedMs > 0) {
                pausedMsMap.set(key, (pausedMsMap.get(key) ?? 0) + pausedMs);
            }
        }
    }

    //calculate the dead time and the percentage
    for(const [key, total] of processMap){
        total.deadMinutes = Math.round((pausedMsMap.get(key) ?? 0) / 60000);

        const comparableActual = comparableActualMap.get(key) ?? 0;

        const timePercent = total.expectedMinutes > 0 
        ?(comparableActual/total.expectedMinutes)*100: 0;

        total.timePercent= Math.round(timePercent*100)/100;
    }
    
    return Array.from(processMap.values());
}

