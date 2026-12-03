import { describe, expect, it } from 'vitest';
import type { SourceRecord } from '../types.js';
import { isValidDate, loadUsage } from '../data/loadUsage.js';
import { findQualityIssues, getDateRange } from './processUsage.js';
import { getDailyTrend, getInsights, getServiceRows, getSummary } from './summarizeUsage.js';

const records: SourceRecord[] = [
  { date: '2026-10-01', service: 'search', region: 'ap-southeast-1', requests: 100, errors: 10, p95_ms: 200, cost_usd: 2, sourceRecord: 1 },
  { date: '2026-10-01', service: 'search', region: 'ap-southeast-1', requests: 100, errors: 10, p95_ms: 200, cost_usd: 2, sourceRecord: 2 },
  { date: '2026-10-03', service: 'Payments-API', region: 'ap-south-1', requests: 50, errors: 1, p95_ms: null, cost_usd: -3, sourceRecord: 3 },
  { date: '2026-10-04', service: 'payments-api', region: 'ap-south-1', requests: 50, errors: 2, p95_ms: 800, cost_usd: 4, sourceRecord: 4 },
  { date: '2026-10-05', service: 'payments-api', region: 'ap-south-1', requests: 1, errors: 0, p95_ms: 150, cost_usd: 1, sourceRecord: 5 },
];

describe('read-only usage processing', () => {
  it('calculates raw totals and separately labeled duplicate-adjusted and validated cost totals', () => {
    const result = getSummary(records);
    expect(result.raw).toEqual({ requests: 301, errors: 23, errorRate: 23 / 301, costUsd: 6 });
    expect(result.adjusted.requests).toBe(201);
    expect(result.adjusted.errors).toBe(13);
    expect(result.adjusted.costUsd).toBe(4);
    expect(result.adjusted.policy).toContain('Exact duplicate rows counted once');
    expect(result.validatedCostUsd).toBe(9);
    expect(result.highestP95).toEqual({ value: 800, service: 'payments-api', date: '2026-10-04', sourceRecord: 4 });
  });

  it('keeps raw service labels distinct and reports max observed p95 per service', () => {
    const rows = getServiceRows(records);
    expect(rows.map((row) => row.service)).toContain('Payments-API');
    expect(rows.find((row) => row.service === 'Payments-API')?.p95Ms).toBeNull();
    expect(rows.find((row) => row.service === 'search')?.p95Ms).toBe(200);
  });

  it('represents absent service dates as null values and never averages p95 across services', () => {
    const dates = getDateRange(records);
    const selected = getDailyTrend(records, dates, 'Payments-API');
    expect(selected.find((point) => point.date === '2026-10-02')).toMatchObject({ requests: null, errors: null, recordCount: 0 });
    const all = getDailyTrend(records, dates);
    expect(all.find((point) => point.date === '2026-10-01')?.p95Ms).toBeNull();
  });

  it('flags duplicate references, case variants, null latency and negative cost', () => {
    const issues = findQualityIssues(records);
    expect(issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'duplicate', sourceRecords: [1, 2] }),
      expect.objectContaining({ type: 'service-name', sourceRecords: [3] }),
      expect.objectContaining({ type: 'null-latency', sourceRecords: [3] }),
      expect.objectContaining({ type: 'negative-cost', sourceRecords: [3] }),
    ]));
  });

  it('validates real calendar dates and summarizes a service trend', () => {
    expect(isValidDate('2026-02-29')).toBe(false);
    expect(isValidDate('2026-10-01')).toBe(true);
    const insight = getInsights(records, 'search');
    expect(insight[0].service).toBe('search');
    expect(insight[0].latestErrors).toBe(20);
  });

  it('references only the exceptional raw label and verifies null p95 source indices in the dataset', () => {
    const source = loadUsage();
    const nullLatency = source.filter((record) => record.p95_ms === null);
    expect(nullLatency.map((record) => [record.sourceRecord, record.date, record.service])).toEqual([
      [38, '2026-10-05', 'media-resize'],
      [114, '2026-10-15', 'auth-api'],
    ]);
    const labelIssues = findQualityIssues(source).filter((issue) => issue.type === 'service-name');
    expect(labelIssues).toHaveLength(1);
    expect(labelIssues[0]).toMatchObject({ service: 'Payments-API', date: '2026-10-19', sourceRecords: [152] });
  });
});
