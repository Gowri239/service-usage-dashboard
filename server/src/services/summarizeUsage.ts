import type { SourceRecord, Totals } from '../types.js';
import { isValidDate } from '../data/loadUsage.js';

export function sumTotals(records: SourceRecord[]): Totals {
  const requests = records.reduce((total, row) => total + row.requests, 0);
  const errors = records.reduce((total, row) => total + row.errors, 0);
  const costUsd = records.reduce((cents, row) => cents + Math.round(row.cost_usd * 100), 0) / 100;
  return { requests, errors, errorRate: requests ? errors / requests : null, costUsd };
}

export function getSummary(records: SourceRecord[]) {
  const validRecords = records.filter((row) => isValidDate(row.date));
  const raw = sumTotals(validRecords);
  const seen = new Set<string>();
  const uniqueRows = validRecords.filter((row) => {
    const key = JSON.stringify([row.date, row.service, row.region, row.requests, row.errors, row.p95_ms, row.cost_usd]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const highestP95 = validRecords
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
    validatedCostUsd: validRecords.filter((row) => row.cost_usd >= 0)
      .reduce((cents, row) => cents + Math.round(row.cost_usd * 100), 0) / 100,
    validatedCostPolicy: 'Excludes rows with negative cost; raw cost remains separately available.',
    highestP95,
  };
}

export function getServiceRows(records: SourceRecord[]) {
  const grouped = new Map<string, SourceRecord[]>();
  for (const row of records.filter((record) => isValidDate(record.date))) {
    grouped.set(row.service, [...(grouped.get(row.service) ?? []), row]);
  }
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
  return dates.filter(isValidDate).map((date) => {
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
  const focus = (service ? records.filter((row) => row.service === service) : records.filter((row) => row.service === 'search'))
    .filter((row) => isValidDate(row.date));
  const target = service ?? 'search';
  const daily = new Map<string, { errors: number; p95Ms: number | null }>();
  for (const row of focus) {
    const totals = daily.get(row.date) ?? { errors: 0, p95Ms: null };
    totals.errors += row.errors;
    if (row.p95_ms !== null) totals.p95Ms = totals.p95Ms === null ? row.p95_ms : Math.max(totals.p95Ms, row.p95_ms);
    daily.set(row.date, totals);
  }
  const availableDates = [...daily.keys()].sort();
  if (!availableDates.length) return [];
  const firstWindow = new Set(availableDates.slice(0, 7));
  const lastWindow = new Set(availableDates.slice(-7));
  const averageDaily = (window: Set<string>, getter: (day: { errors: number; p95Ms: number | null }) => number | null) => {
    const values = [...window].map((date) => getter(daily.get(date)!)).filter((value): value is number => value !== null);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  };
  const errorsEarly = averageDaily(firstWindow, (day) => day.errors);
  const errorsRecent = averageDaily(lastWindow, (day) => day.errors);
  const p95Early = averageDaily(firstWindow, (day) => day.p95Ms);
  const p95Recent = averageDaily(lastWindow, (day) => day.p95Ms);
  if (errorsEarly === null || errorsRecent === null) return [];
  const errorMultiple = errorsEarly === 0 ? null : errorsRecent / errorsEarly;
  const errorChange = errorMultiple === null ? 'n/a (zero baseline)' : `${errorMultiple.toFixed(1)}×`;
  const latencyChange = p95Early === null || p95Recent === null
    ? 'unavailable (no non-null daily p95 values)'
    : p95Early === 0 ? 'n/a (zero baseline)' : `${(p95Recent / p95Early).toFixed(1)}×`;
  const latest = focus.filter((row) => row.date === availableDates.at(-1));
  const latestP95Values = latest.flatMap((row) => row.p95_ms === null ? [] : [row.p95_ms]);
  return [{
    id: `${target}-trend`, service: target, severity: errorMultiple !== null ? (errorMultiple >= 2 ? 'critical' : 'warning') : (errorsRecent > 0 ? 'critical' : 'warning'),
    title: `${target} error and latency trend`,
    detail: `${target} errors averaged ${Math.round(errorsEarly).toLocaleString()}/day in the first 7 observed dates and ${Math.round(errorsRecent).toLocaleString()}/day in the last 7 (${errorChange}). Daily max p95 moved from ${p95Early === null ? 'unavailable' : `${Math.round(p95Early)} ms`} to ${p95Recent === null ? 'unavailable' : `${Math.round(p95Recent)} ms`} (${latencyChange}).`,
    latestDate: availableDates.at(-1),
    latestErrors: latest.reduce((sum, row) => sum + row.errors, 0),
    latestP95Ms: latestP95Values.length ? Math.max(...latestP95Values) : null,
  }];
}
