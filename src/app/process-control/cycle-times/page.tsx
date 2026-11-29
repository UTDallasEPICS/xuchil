"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { ChevronLeft } from "lucide-react";
import { TaskTimeData } from "@/components/BoxWhiskerChart";
import styles from "./CycleTimes.module.css";

const BoxWhiskerChart = dynamic(() => import("@/components/BoxWhiskerChart"), {
  ssr: false,
  loading: () => <p className={styles.status}>Cargando gráficos...</p>,
});

interface GroupedCategory {
  category: string;
  categoryId: number;
  tasks: (TaskTimeData & { variantId: number })[];
}

const PERIOD_LABELS = {
  "7d": "7 días",
  "30d": "30 días",
  "90d": "90 días",
  all: "Todo",
} as const;

const PERIOD_DESCRIPTIONS = {
  "7d": "Últimos 7 días",
  "30d": "Últimos 30 días",
  "90d": "Últimos 90 días",
  all: "Histórico completo",
} as const;

type Period = keyof typeof PERIOD_LABELS;

export default function CycleTimesPage() {
  const router = useRouter();

  const [taskCategories, setTaskCategories] = useState<GroupedCategory[]>([]);
  const [chartLoading, setChartLoading] = useState<boolean>(true);
  const [chartError, setChartError] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>("30d");
  const [mode, setMode] = useState<"net" | "gross">("net");
  const [metricsSummary, setMetricsSummary] = useState<{ totalQualifying: number; totalExcluded: number } | null>(null);

  const loadChartMetrics = useCallback(async () => {
    try {
      setChartLoading(true);
      setChartError(null);
      const res = await fetch(`/api/process-runs/cycle-metrics?period=${period}&mode=${mode}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("No se pudieron cargar las métricas de ciclo");
      const json = await res.json();
      setTaskCategories(json.categories);
      setMetricsSummary({
        totalQualifying: json.totalQualifyingRuns,
        totalExcluded: json.totalExcludedRuns,
      });
    } catch (err) {
      setChartError(err instanceof Error ? err.message : "Error al cargar gráficos");
    } finally {
      setChartLoading(false);
    }
  }, [period, mode]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadChartMetrics();
  }, [loadChartMetrics]);

  const hasData = taskCategories.some((cat) => cat.tasks.some((t) => (t.count ?? 0) > 0));

  return (
    <div className={styles.wrapper}>
      <button
        type="button"
        className={styles.back}
        onClick={() => router.push("/process-control")}
      >
        <ChevronLeft size={18} />
        Control de procesos
      </button>

      <header>
        <h1 className={styles.title}>Tiempos de ciclo</h1>
        <p className={styles.subtitle}>Duración de producción completada agrupada por producto</p>
      </header>

      <div className={styles.legendBar}>
        <span className={styles.legendItem}>
          <span className={`${styles.swatch} ${styles.swatchBox}`} />
          Rango típico (50% central)
        </span>
        <span className={styles.legendItem}>
          <span className={`${styles.swatch} ${styles.swatchMedian}`} />
          Mediana (típico)
        </span>
        <span className={styles.legendItem}>
          <span className={`${styles.swatch} ${styles.swatchAverage}`} />
          Promedio
        </span>
        <span className={styles.legendItem}>
          <span className={`${styles.swatch} ${styles.swatchRange}`} />
          Rango (Mín - Máx)
        </span>
      </div>

      <section className={styles.section}>
        <div className={styles.controlsBar}>
          <button
            type="button"
            className={styles.modeBtn}
            onClick={() => setMode((m) => (m === "net" ? "gross" : "net"))}
          >
            {mode === "net" ? "Neto (sin pausas)" : "Bruto (con pausas)"}
          </button>

          <div className={styles.periodGroup}>
            {(Object.keys(PERIOD_LABELS) as Period[]).map((p) => (
              <button
                key={p}
                type="button"
                className={`${styles.periodBtn} ${period === p ? styles.periodBtnActive : ""}`}
                onClick={() => setPeriod(p)}
              >
                {PERIOD_LABELS[p]}
              </button>
            ))}
          </div>
        </div>

        {metricsSummary && (
          <div className={styles.metadataBar}>
            <span>Período: <strong>{PERIOD_DESCRIPTIONS[period]}</strong></span>
            <span>Unidad: <strong>minutos</strong></span>
            <span>Total corridas analizadas: <strong>{metricsSummary.totalQualifying}</strong></span>
            {metricsSummary.totalExcluded > 0 && (
              <span className={styles.excluded}>
                (Corridas omitidas por datos incompletos o fuera de rango: {metricsSummary.totalExcluded})
              </span>
            )}
          </div>
        )}

        {chartLoading && !metricsSummary && (
          <p className={styles.status}>Cargando métricas de producción...</p>
        )}

        {chartError && (
          <div className={styles.error}>
            <p>Error: {chartError}</p>
            <button type="button" className={styles.retryBtn} onClick={loadChartMetrics}>
              Reintentar
            </button>
          </div>
        )}

        {metricsSummary && !chartError && !hasData && (
          <p className={styles.empty}>No hay productos con corridas completas en este período.</p>
        )}

        {metricsSummary && !chartError && (
          <div className={`${styles.categoryList} ${chartLoading ? styles.refetching : ""}`}>
            {taskCategories.map((category) => {
              const activeTasks = category.tasks.filter((t) => (t.count ?? 0) > 0);
              if (activeTasks.length === 0) return null;

              return (
                <div key={category.categoryId} className={styles.category}>
                  <h2 className={styles.categoryTitle}>Categoría: {category.category}</h2>

                  {activeTasks.map((task) => (
                    <BoxWhiskerChart
                      key={task.variantId}
                      data={[task]}
                      title={task.taskName}
                      unit="minutos"
                    />
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
