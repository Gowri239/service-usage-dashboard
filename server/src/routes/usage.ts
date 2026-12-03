import { Router } from 'express';
import type { SourceRecord } from '../types.js';
import { findQualityIssues, getDateRange } from '../services/processUsage.js';
import { getDailyTrend, getInsights, getServiceRows, getSummary } from '../services/summarizeUsage.js';

export function createUsageRouter(records: SourceRecord[]) {
  const router = Router();
  const dates = getDateRange(records);
  const services = [...new Set(records.map((row) => row.service))].sort();
  const hasService = (value: string | undefined) => !value || services.includes(value);

  router.get('/', (_request, response) => {
    response.json({ records, dateRange: dates.length ? [dates[0], dates.at(-1)] : [], services });
  });
  router.get('/summary', (request, response) => {
    const service = typeof request.query.service === 'string' ? request.query.service : undefined;
    if (!hasService(service)) return response.status(400).json({ error: 'Unknown service label' });
    response.json({ service: service ?? null, ...getSummary(service ? records.filter((row) => row.service === service) : records) });
  });
  router.get('/trends', (request, response) => {
    const service = typeof request.query.service === 'string' ? request.query.service : undefined;
    if (!hasService(service)) return response.status(400).json({ error: 'Unknown service label' });
    response.json({ service: service ?? null, dates, data: getDailyTrend(records, dates, service) });
  });
  router.get('/services', (request, response) => {
    const service = typeof request.query.service === 'string' ? request.query.service : undefined;
    if (!hasService(service)) return response.status(400).json({ error: 'Unknown service label' });
    const selected = service ? records.filter((row) => row.service === service) : records;
    response.json({ data: getServiceRows(selected) });
  });
  router.get('/quality', (_request, response) => response.json({ issues: findQualityIssues(records) }));
  router.get('/insights', (request, response) => {
    const service = typeof request.query.service === 'string' ? request.query.service : undefined;
    if (!hasService(service)) return response.status(400).json({ error: 'Unknown service label' });
    response.json({ service: service ?? null, insights: getInsights(records, service) });
  });
  return router;
}
