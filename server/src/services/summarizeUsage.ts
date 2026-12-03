import type { SourceRecord, Totals } from '../types.js';

export function sumTotals(records: SourceRecord[]): Totals {
  const requests = records.reduce((total, row) => total + row.requests, 0);
  const errors = records.reduce((total, row) => total + row.errors, 0);
  const costUsd = records.reduce((cents, row) => cents + Math.round(row.cost_usd * 100), 0) / 100;
  return { requests, errors, errorRate: requests ? errors / requests : null, costUsd };
}

export function getSummary(records: SourceRecord[]) {
  const raw = sumTotals(records);
  const seen = new Set<string>();
  const uniqueRows = records.filter((row) => {
    const key = JSON.stringify([row.date, row.service, row.region, row.requests, row.errors, row.p95_ms, row.cost_usd]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const highestP95 = records
    .filter((row) => row.p95_ms !== null)
    .reduce<null | { value: number; service: string; date: string; sourceRecord: number }>((highest, row) => (
      !highest || row.p95_ms! > highest.value
        ? { value: row.p95_ms!, service: row.service, date: row.date, sourceRecord: row.sourceRecord }
        : highest
    ), null);
  return {
    raw,
    adjusted: {
      ...sumTotals(uniqueRows),
      policy: 'Exact duplicate rows counted once; negative costs remain included in cost.',
    },
    validatedCostUsd: records.filter((row) => row.cost_usd >= 0)
      .reduce((cents, row) => cents + Math.round(row.cost_usd * 100), 0) / 100,
    validatedCostPolicy: 'Excludes rows with negative cost; raw cost remains separately available.',
    highestP95,
  };
}

export function getServiceRows(records: SourceRecord[]) {
  const grouped = new Map<string, SourceRecord[]>();
  for (const row of records) grouped.set(row.service, [...(grouped.get(row.service) ?? []), row]);
  return [...grouped.entries()].map(([service, rows]) => {
    const totals = sumTotals(rows);
    const latency = rows.filter((row) => row.p95_ms !== null).map((row) => row.p95_ms!);
    return {
      service,
      regions: [...new Set(rows.map((row) => row.region))],
      ...totals,
      p95Ms: latency.length ? Math.max(...latency) : null,
      p95Observations: latency.length,
      rowCount: rows.length,
    };
  }).sort((a, b) => b.requests - a.requests);
}

export function getDailyTrend(records: SourceRecord[], dates: string[], service?: string) {
  const selected = service ? records.filter((row) => row.service === service) : records;
  return dates.map((date) => {
    const rows = selected.filter((row) => row.date === date);
    if (!rows.length) return { date, requests: null, errors: null, errorRate: null, costUsd: null, p95Ms: null, recordCount: 0 };
    const totals = sumTotals(rows);
    const latencyValues = rows.filter((row) => row.p95_ms !== null).map((row) => row.p95_ms!);
    return {
      date, requests: totals.requests, errors: totals.errors, errorRate: totals.errorRate,
      costUsd: totals.costUsd,
      // A multi-service p95 has no meaningful aggregate; only expose it for a single selected label.
      p95Ms: service && latencyValues.length ? Math.max(...latencyValues) : null,
      recordCount: rows.length,
    };
  });
}

export function getInsights(records: SourceRecord[], service?: string) {
  const focus = service ? records.filter((row) => row.service === service) : records.filter((row) => row.service === 'search');
  const target = service ?? 'search';
  const availableDates = [...new Set(focus.map((row) => row.date))].sort();
  if (!availableDates.length) return [];
  const firstWindow = new Set(availableDates.slice(0, 7));
  const lastWindow = new Set(availableDates.slice(-7));
  const avg = (rows: SourceRecord[], getter: (row: SourceRecord) => number | null) => {
    const values = rows.map(getter).filter((value): value is number => value !== null);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  };
  const early = focus.filter((row) => firstWindow.has(row.date));
  const recent = focus.filter((row) => lastWindow.has(row.date));
  const errorsEarly = avg(early, (row) => row.errors);
  const errorsRecent = avg(recent, (row) => row.errors);
  const p95Early = avg(early, (row) => row.p95_ms);
  const p95Recent = avg(recent, (row) => row.p95_ms);
  if (errorsEarly === null || errorsRecent === null) return [];
  const errorMultiple = errorsEarly ? errorsRecent / errorsEarly : null;
  const latencyMultiple = p95Early && p95Recent ? p95Recent / p95Early : null;
  const latest = focus.filter((row) => row.date === availableDates.at(-1));
  return [{
    id: `${target}-trend`, service: target, severity: errorMultiple !== null && errorMultiple >= 2 ? 'critical' : 'warning',
    title: `${target} error and latency trend`,
    detail: `${target} errors averaged ${Math.round(errorsEarly).toLocaleString()}/day in the first 7 observed dates and ${Math.round(errorsRecent).toLocaleString()}/day in the last 7 (${errorMultiple?.toFixed(1)}×). Average p95 moved from ${Math.round(p95Early ?? 0)} ms to ${Math.round(p95Recent ?? 0)} ms${latencyMultiple ? ` (${latencyMultiple.toFixed(1)}×)` : ''}.`,
    latestDate: availableDates.at(-1),
    latestErrors: latest.reduce((sum, row) => sum + row.errors, 0),
    latestP95Ms: Math.max(...latest.flatMap((row) => row.p95_ms === null ? [] : [row.p95_ms]), 0) || null,
  }];
}
