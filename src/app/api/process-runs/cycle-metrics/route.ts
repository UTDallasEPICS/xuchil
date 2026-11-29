import { NextResponse } from "next/server";
import prisma from "@/lib/db";
import { ProcessStatus } from "@prisma/client";
import { serverError } from "@/utils/responses";

const MAX_CYCLE_MS = 7*24*60*60*1000; // 7 days

function calculateMedian(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 10) / 10;
  }
  return Math.round(sorted[mid] * 10) / 10;
}

//Q1 and Q3 of boxes
function getPercentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const index = p * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;
  return Math.round((sorted[lower] * (1 - weight) + sorted[upper] * weight) * 10) / 10;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const period = searchParams.get("period") || "30d"; // '7d' | '30d' | '90d' | 'all'
    const mode = searchParams.get("mode") || "net";      // 'net' (deducts pauses) | 'gross' (includes pauses)

    // 1. Reporting period cutoff date
    let cutoffDate: Date | null = null;
    const now = new Date();
    if (period === "7d") cutoffDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    else if (period === "30d") cutoffDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    else if (period === "90d") cutoffDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

    // 2. Query active products with completed process runs
    const categoryRecords = await prisma.productCategory.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        products: {
          where: { isActive: true },
          select: {
            id: true,
            name: true,
            variants: {
              where: { isActive: true },
              select: {
                id: true,
                name: true,
                processRuns: {
                  where: {
                    status: ProcessStatus.COMPLETED,
                    ...(cutoffDate ? { finishedAt: { gte: cutoffDate } } : {}),
                  },
                  select: {
                    id: true,
                    batchCode: true,
                    startedAt: true,
                    finishedAt: true,
                    processPauses: {
                      select: { startedAt: true, endedAt: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { name: "asc" },
    });

    let totalQualifyingRuns = 0;
    let totalExcludedRuns = 0;

    // 3. Calculate results per variant, grouped by category
    const categories = categoryRecords.map((cat) => {
      const allVariants = cat.products.flatMap((p) => p.variants);
      const tasks = allVariants.map((variant) => {
        const taskName = variant.name;
        const validDurations: number[] = [];

        for (const run of variant.processRuns) {
          // Exclusion rule 1: Must have both start and finish timestamps
          if (!run.startedAt || !run.finishedAt) {
            totalExcludedRuns++;
            continue;
          }

          const start = new Date(run.startedAt).getTime();
          const end = new Date(run.finishedAt).getTime();

          // Exclusion rule 2: finishedAt must be strictly greater than startedAt
          if (isNaN(start) || isNaN(end) || end <= start) {
            totalExcludedRuns++;
            continue;
          }

          const grossMs = end - start;

          // Exclusion rule 3: Gross duration must be at least 1 minute (excludes immediate/accidental clicks) and at most MAX_CYCLE_MS (7 days; excludes stale runs completed long after they started)
          if (grossMs < 60 * 1000 ||grossMs > MAX_CYCLE_MS) {
            totalExcludedRuns++;
            continue;
          }

          // Calculate valid closed pauses
          let pauseMs = 0;
          for (const pause of run.processPauses) {
            if (pause.startedAt && pause.endedAt) {
              const pStart = new Date(pause.startedAt).getTime();
              const pEnd = new Date(pause.endedAt).getTime();
              if (!isNaN(pStart) && !isNaN(pEnd) && pEnd > pStart) {
                pauseMs += Math.min(pEnd - pStart, grossMs);
              }
            }
          }

          // Exclusion rule 4: Pauses covering the whole run are corrupt; excluded in both modes so N matches
          if (pauseMs >= grossMs) {
            totalExcludedRuns++;
            continue;
          }
          const durationMs = mode === "gross" ? grossMs : grossMs - pauseMs;

          const durationMin = Math.round ((durationMs / (1000*60)) * 10)/10;
          validDurations.push(durationMin);
        }

        const count = validDurations.length;
        totalQualifyingRuns += count;

        // Handle variants with 0 completed runs in this period
        if (count === 0) {
          return {
            variantId: variant.id,
            taskName,
            min: 0,
            q1: 0,
            median: 0,
            q3: 0,
            average: 0,
            max: 0,
            count: 0,
            hasSufficientData: false,
            statusMessage: "Sin corridas completadas en este período",
          };
        }

        validDurations.sort((a, b) => a - b);
        const min = validDurations[0];
        const max = validDurations[count - 1];
        const q1 = getPercentile(validDurations, 0.25);
        const q3 = getPercentile(validDurations, 0.75);
        const median = calculateMedian(validDurations);
        const sum = validDurations.reduce((acc, curr) => acc + curr, 0);
        const average = Math.round((sum / count) * 10) / 10;
        const hasSufficientData = count >= 4;

        return {
          variantId: variant.id,
          taskName,
          min,
          q1,
          median,
          q3,
          average,
          max,
          count,
          hasSufficientData,
          statusMessage: hasSufficientData
            ? undefined
            : `Muestra limitada (N = ${count}, mínimo recomendado: 4)`,
        };
      });

      return {
        category: cat.name,
        categoryId: cat.id,
        tasks,
      };
    });

    return NextResponse.json({
      period,
      mode,
      unit: "minutos",
      totalQualifyingRuns,
      totalExcludedRuns,
      categories,
    });
  } catch (error) {
    return serverError("production cycle metrics", "fetch", error);
  }
}
