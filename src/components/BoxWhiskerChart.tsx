"use client";

import React, { useCallback, useRef, useState } from 'react';
import styles from '@/styles/BoxWhiskerChart.module.css';

export interface TaskTimeData {
  taskName: string;
  min: number;
  q1?: number;
  median: number;
  q3?: number;
  average?: number;
  max: number;
  count?: number;
  hasSufficientData?: boolean;
  statusMessage?: string;
}

interface BoxWhiskerChartProps {
  data: TaskTimeData[];
  title?: string;
  unit?: string;
  maxWidth?: string | number;
}

const CHART_HEIGHT = 60;
const TICK_FONT_SIZE = 11;

const BoxWhiskerChart: React.FC<BoxWhiskerChartProps> = ({
  data,
  title,
  unit = 'minutos',
  maxWidth = '100%',
}) => {
  const item = data && data.length > 0 ? data[0] : null;

  // SVG is drawn at the container's real pixel width so text keeps its size on narrow screens
  const [width, setWidth] = useState(0);
  const observerRef = useRef<ResizeObserver | null>(null);
  const chartRef = useCallback((el: HTMLDivElement | null) => {
    observerRef.current?.disconnect();
    if (!el) return;
    observerRef.current = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observerRef.current.observe(el);
  }, []);

  // Empty state for variants with 0 completed runs
  const isZeroData = !item || item.count === 0 || (item.min === 0 && item.max === 0);
  if (isZeroData) {
    return (
      <div className={`${styles.card} ${styles.emptyCard}`} style={{ maxWidth }}>
        <strong>{title}</strong>
        <span>Sin corridas completadas en este período</span>
      </div>
    );
  }

  const { min, median, max } = item;
  const q1 = item.q1 ?? min;
  const q3 = item.q3 ?? max;
  const average = typeof item.average === 'number' ? item.average : median;
  const count = item.count ?? 1;
  const hasSufficientData = item.hasSufficientData ?? (count >= 4);

  // Whiskers end at the chart edges, leaving only enough room for the min/max labels
  const labelWidth = (val: number) => String(val).length * TICK_FONT_SIZE * 0.6 + 8;
  const leftPad = labelWidth(min) / 2;
  const rightPad = labelWidth(max) / 2;
  const domainPadding = max === min ? 1 : 0;
  const domainMin = min - domainPadding;
  const domainRange = max + domainPadding - domainMin;

  const toX = (val: number) => leftPad + ((val - domainMin) / domainRange) * (width - leftPad - rightPad);

  // Ticks in priority order; a tick is dropped if its label would overlap one already placed
  const ticks = [min, max, median, q1, q3].reduce<number[]>((acc, val) => {
    const fits = acc.every(
      (t) => t !== val && Math.abs(toX(t) - toX(val)) >= (labelWidth(t) + labelWidth(val)) / 2
    );
    if (fits) acc.push(val);
    return acc;
  }, []);

  return (
    <div className={styles.card} style={{ maxWidth }}>
      {/* Title & Simple Summary Header */}
      <div className={styles.header}>
        <h3 className={styles.title}>
          {title} <span className={styles.count}>(N = {count})</span>
          {!hasSufficientData && (
            <span title={item.statusMessage} className={styles.limited}>
              (Muestra limitada)
            </span>
          )}
        </h3>

        <div className={styles.stats}>
          <span>Mín: {min}</span>
          <span>Q1: <strong>{q1}</strong></span>
          <span className={styles.median}>Mediana: {median}</span>
          <span className={styles.average}>Promedio: {average}</span>
          <span>Q3: <strong>{q3}</strong></span>
          <span>Máx: {max} {unit}</span>
        </div>
      </div>

      {/* Box & Whisker Chart */}
      <div ref={chartRef} className={styles.chart}>
        {width > 0 && (
          <svg width={width} height={CHART_HEIGHT} style={{ display: 'block', overflow: 'visible' }}>
            {min === max ? (
              /* Single-point display when every run has the same duration */
              <g>
                <line x1={leftPad} y1={18} x2={width - rightPad} y2={18} stroke="#e5e7eb" strokeWidth={1.5} />
                <circle cx={toX(median)} cy={18} r={6} fill="#214e34" stroke="#ffffff" strokeWidth={2} />
                <line x1={toX(median)} y1={18} x2={toX(median)} y2={34} stroke="#214e34" strokeWidth={1} />
                <text x={toX(median)} y={50} textAnchor="middle" fontSize={TICK_FONT_SIZE + 1} fontWeight="700" fill="#214e34">
                  {median} {unit}
                </text>
              </g>
            ) : (
              <g>
                {/* Left Whisker (Min to Q1) with End Cap */}
                <line x1={toX(min)} y1={18} x2={toX(q1)} y2={18} stroke="#4b5563" strokeWidth={1.5} />
                <line x1={toX(min)} y1={10} x2={toX(min)} y2={26} stroke="#4b5563" strokeWidth={2} />

                {/* Box (Q1 to Q3) */}
                <rect
                  x={toX(q1)}
                  y={6}
                  width={Math.max(toX(q3) - toX(q1), 2)}
                  height={24}
                  fill="#dcfce7"
                  stroke="#214e34"
                  strokeWidth={1.5}
                  rx={2}
                />

                {/* Median Line */}
                <line x1={toX(median)} y1={6} x2={toX(median)} y2={30} stroke="#214e34" strokeWidth={2.5} />

                {/* Right Whisker (Q3 to Max) with End Cap */}
                <line x1={toX(q3)} y1={18} x2={toX(max)} y2={18} stroke="#4b5563" strokeWidth={1.5} />
                <line x1={toX(max)} y1={10} x2={toX(max)} y2={26} stroke="#4b5563" strokeWidth={2} />

                {/* Average Circle Marker */}
                <circle cx={toX(average)} cy={18} r={5} fill="#d97706" stroke="#ffffff" strokeWidth={1.5} />

                {/* Axis Baseline & Ticks */}
                <line x1={toX(min)} y1={38} x2={toX(max)} y2={38} stroke="#d1d5db" strokeWidth={1} />
                {ticks.map((val) => (
                  <g key={val}>
                    <line x1={toX(val)} y1={38} x2={toX(val)} y2={42} stroke="#9ca3af" strokeWidth={1} />
                    <text x={toX(val)} y={55} textAnchor="middle" fontSize={TICK_FONT_SIZE} fill="#4b5563">
                      {val}
                    </text>
                  </g>
                ))}
              </g>
            )}
          </svg>
        )}
      </div>
    </div>
  );
};

export default BoxWhiskerChart;
