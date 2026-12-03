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

  it('excludes invalid calendar dates from date ranges and trend points', () => {
    const invalidDate: SourceRecord = { ...records[0], date: '2026-10-32', sourceRecord: 9 };
    const dateRange = getDateRange([...records, invalidDate]);
    expect(dateRange).not.toContain('2026-10-32');
    expect(dateRange).toContain('2026-10-05');
    expect(getDailyTrend([...records, invalidDate], ['2026-10-32', '2026-10-01'])[0].date).toBe('2026-10-01');
  });

  it('excludes invalid-date records consistently from summaries and service aggregates', () => {
    const invalidDate: SourceRecord = {
      ...records[0], date: '2026-10-32', service: 'invalid-date-service', requests: 500_000,
      errors: 20_000, p95_ms: 99_999, cost_usd: 9999, sourceRecord: 20,
    };

    expect(getSummary([...records, invalidDate])).toEqual(getSummary(records));
    expect(getServiceRows([...records, invalidDate])).toEqual(getServiceRows(records));
    expect(getServiceRows([...records, invalidDate]).some((row) => row.service === 'invalid-date-service')).toBe(false);
  });

  it('formats zero baselines safely and preserves a latest p95 of zero', () => {
    const zeroBaseline: SourceRecord[] = Array.from({ length: 14 }, (_, index) => {
      const date = new Date(Date.UTC(2026, 9, 1 + index)).toISOString().slice(0, 10);
      const recent = index >= 7;
      return {
        date, service: 'zero-baseline', region: 'test', requests: 10,
        errors: recent ? 5 : 0,
        p95_ms: recent && index < 13 ? 20 : 0,
        cost_usd: 1, sourceRecord: index + 1,
      };
    });
    const [insight] = getInsights(zeroBaseline, 'zero-baseline');
    expect(insight.detail).toContain('n/a (zero baseline)');
    expect(insight.detail).not.toContain('undefined×');
    expect(insight.latestP95Ms).toBe(0);
  });

  it('calculates insight averages from per-date aggregates, not per-record averages', () => {
    const dailyRecords: SourceRecord[] = [];
    for (let index = 0; index < 14; index++) {
      const date = new Date(Date.UTC(2026, 9, 1 + index)).toISOString().slice(0, 10);
      const early = index < 7;
      const errors = index === 0 ? 10 : early ? index + 1 : index + 3;
      const p95 = early ? (index === 0 ? 0 : 100) : 200;
      const row: SourceRecord = {
        date, service: 'daily-average', region: 'region-west', requests: 100,
        errors, p95_ms: p95, cost_usd: 1, sourceRecord: index + 1,
      };
      dailyRecords.push(row);
      if (index === 0) {
        // Insights intentionally include every raw record: this exact duplicate adds 10 errors.
        dailyRecords.push({ ...row, sourceRecord: 15 });
        // A second region on the same date contributes to that date's aggregate too.
        dailyRecords.push({ ...row, region: 'region-east', errors: 2, p95_ms: 50, sourceRecord: 16 });
      }
    }
    const [insight] = getInsights(dailyRecords, 'daily-average');
    // Early daily errors are 22, 2, 3, 4, 5, 6, 7: mean 7. A de-duplicated result would be 6/day.
    expect(insight.detail).toContain('errors averaged 7/day in the first 7 observed dates and 13/day in the last 7');
    expect(insight.detail).toContain('Daily max p95 moved from 93 ms to 200 ms');
  });

  it('excludes invalid calendar dates from insight windows and latest-date selection', () => {
    const validRecords: SourceRecord[] = Array.from({ length: 14 }, (_, index) => ({
      date: new Date(Date.UTC(2026, 9, 1 + index)).toISOString().slice(0, 10),
      service: 'date-validation', region: 'test', requests: 100,
      errors: index < 7 ? index : index + 3,
      p95_ms: index < 7 ? 100 : 200,
      cost_usd: 1, sourceRecord: index + 1,
    }));
    const invalidRecord: SourceRecord = {
      ...validRecords[13], date: '2026-10-32', errors: 99_999, p95_ms: 99_999, sourceRecord: 15,
    };

    const [validInsight] = getInsights(validRecords, 'date-validation');
    const [withInvalidDate] = getInsights([...validRecords, invalidRecord], 'date-validation');
    expect(withInvalidDate).toEqual(validInsight);
    expect(withInvalidDate.latestDate).toBe('2026-10-14');
  });

  it('preserves zero p95 in the summary, daily trend, and service rows', () => {
    const zeroP95: SourceRecord = {
      date: '2026-10-01', service: 'zero-p95', region: 'test', requests: 10,
      errors: 0, p95_ms: 0, cost_usd: 1, sourceRecord: 1,
    };

    expect(getSummary([zeroP95]).highestP95).toMatchObject({ value: 0, service: 'zero-p95', date: '2026-10-01' });
    expect(getDailyTrend([zeroP95], ['2026-10-01'], 'zero-p95')[0].p95Ms).toBe(0);
    expect(getServiceRows([zeroP95])[0].p95Ms).toBe(0);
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
