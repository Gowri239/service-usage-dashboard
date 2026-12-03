import type { QualityIssue, SourceRecord } from '../types.js';
import { validateRecords } from '../data/loadUsage.js';

const keyOf = (record: SourceRecord) => JSON.stringify([
  record.date, record.service, record.region, record.requests, record.errors, record.p95_ms, record.cost_usd,
]);

export function findQualityIssues(records: SourceRecord[]): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const byExactRow = new Map<string, SourceRecord[]>();
  const serviceLabels = new Map<string, Map<string, SourceRecord[]>>();

  for (const record of records) {
    const duplicates = byExactRow.get(keyOf(record)) ?? [];
    duplicates.push(record);
    byExactRow.set(keyOf(record), duplicates);
    const canonical = record.service.toLowerCase();
    const labels = serviceLabels.get(canonical) ?? new Map<string, SourceRecord[]>();
    labels.set(record.service, [...(labels.get(record.service) ?? []), record]);
    serviceLabels.set(canonical, labels);
    if (record.p95_ms === null) issues.push({
      type: 'null-latency', severity: 'warning',
      message: 'p95 latency is unknown and is excluded from latency calculations.',
      sourceRecords: [record.sourceRecord], date: record.date, service: record.service,
    });
    if (record.cost_usd < 0) issues.push({
      type: 'negative-cost', severity: 'warning',
      message: 'Recorded cost is negative; preserved in raw totals and excluded from validated cost.',
      sourceRecords: [record.sourceRecord], date: record.date, service: record.service,
    });
  }

  for (const matching of byExactRow.values()) {
    if (matching.length > 1) {
      const extraCopies = matching.length - 1;
      const example = matching[0];
      const duplicateCost = Math.round(example.cost_usd * 100) * extraCopies / 100;
      issues.push({
        type: 'duplicate', severity: 'warning',
        message: `Exact duplicate rows are preserved in raw totals (${matching.length} copies); the extra ${extraCopies} row${extraCopies === 1 ? '' : 's'} add ${(example.requests * extraCopies).toLocaleString()} requests, ${(example.errors * extraCopies).toLocaleString()} errors, and $${duplicateCost.toFixed(2)} cost.`,
        sourceRecords: matching.map((record) => record.sourceRecord), date: example.date, service: example.service,
      });
    }
  }
  for (const [canonical, labels] of serviceLabels) {
    if (labels.size < 2) continue;
    const ranked = [...labels.entries()].sort((a, b) => b[1].length - a[1].length);
    const [commonLabel, commonRows] = ranked[0];
    // Only flag labels that are genuine minority variants. Keep the consistently
    // recorded raw label out of the issue references and do not merge either label.
    if (ranked.length < 2 || commonRows.length === ranked[1][1].length) continue;
    for (const [rawLabel, exceptionalRows] of ranked.slice(1)) {
      issues.push({
        type: 'service-name', severity: 'warning',
        message: `The raw label "${rawLabel}" is a case variant of the commonly recorded "${commonLabel}". It remains separate: all-service totals include this row, while service-specific totals keep it under "${rawLabel}".`,
        sourceRecords: exceptionalRows.map((record) => record.sourceRecord),
        date: exceptionalRows[0].date, service: rawLabel,
      });
    }
  }
  for (const { record, message } of validateRecords(records)) issues.push({
    type: 'invalid-record', severity: 'error', message,
    sourceRecords: [record.sourceRecord], date: record.date, service: record.service,
  });
  return issues.sort((a, b) => a.sourceRecords[0] - b.sourceRecords[0]);
}

export function getDateRange(records: SourceRecord[]): string[] {
  const dates = records.map((record) => record.date).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date));
  if (!dates.length) return [];
  const sorted = [...new Set(dates)].sort();
  const start = new Date(`${sorted[0]}T00:00:00Z`);
  const end = new Date(`${sorted.at(-1)}T00:00:00Z`);
  const range: string[] = [];
  for (const day = new Date(start); day <= end; day.setUTCDate(day.getUTCDate() + 1)) {
    range.push(day.toISOString().slice(0, 10));
  }
  return range;
}
