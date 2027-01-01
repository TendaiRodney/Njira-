import type { BorderReport, Direction } from "./types.ts";

export type BorderEstimate = {
  direction: Direction;
  medianHours: number | null;
  reports: number;
  latestAt: string | null;
  confidence: "none" | "low" | "good";
};

const WINDOW_MS = 6 * 60 * 60 * 1000;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Typical wait from driver reports in the last six hours. */
export function estimateWait(reports: BorderReport[], direction: Direction, now = Date.now()): BorderEstimate {
  const recent = reports
    .filter((r) => r.direction === direction && now - new Date(r.createdAt).getTime() <= WINDOW_MS)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (recent.length === 0) return { direction, medianHours: null, reports: 0, latestAt: null, confidence: "none" };
  return {
    direction,
    medianHours: Math.round(median(recent.map((r) => r.waitHours)) * 2) / 2,
    reports: recent.length,
    latestAt: recent[0].createdAt,
    confidence: recent.length >= 3 ? "good" : "low",
  };
}

/** Beitbridge is busiest at month-end, when trucks rush loads out before the month closes. */
export function isMonthEndPeak(date = new Date()): boolean {
  const d = date.getDate();
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return d >= last - 4 || d <= 2;
}

export function formatHours(h: number): string {
  if (h < 1) return `${Math.round(h * 60)} min`;
  return `${h % 1 === 0 ? h : h.toFixed(1)} h`;
}
