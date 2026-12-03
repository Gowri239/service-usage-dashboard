import { Router } from 'express';
import type { Request } from 'express';
import type { SourceRecord } from '../types.js';
import { findQualityIssues, getDateRange } from '../services/processUsage.js';
import { getDailyTrend, getInsights, getServiceRows, getSummary } from '../services/summarizeUsage.js';

function readServiceFilter(request: Request): { valid: true; service?: string } | { valid: false } {
  const queryValue = request.query.service;
  const query = new URL(request.originalUrl, 'http://localhost').searchParams;
  const repeatedService = query.getAll('service').length > 1;
  const arrayService = [...query.keys()].some((key) => /^service\[/.test(key));
  if (repeatedService || arrayService || (queryValue !== undefined && typeof queryValue !== 'string')) {
    return { valid: false };
  }
  return { valid: true, service: typeof queryValue === 'string' ? queryValue : undefined };
}

export function createUsageRouter(records: SourceRecord[]) {
  const router = Router();
  const dates = getDateRange(records);
  const services = [...new Set(records.map((row) => row.service))].sort();
  const hasService = (value: string | undefined) => !value || services.includes(value);

  router.get('/', (_request, response) => {
    response.json({ records, dateRange: dates.length ? [dates[0], dates.at(-1)] : [], services });
  });
  router.get('/summary', (request, response) => {
    const filter = readServiceFilter(request);
    if (!filter.valid) return response.status(400).json({ error: 'service must be provided once as a single value' });
    const { service } = filter;
    if (!hasService(service)) return response.status(400).json({ error: 'Unknown service label' });
    response.json({ service: service ?? null, ...getSummary(service ? records.filter((row) => row.service === service) : records) });
  });
  router.get('/trends', (request, response) => {
    const filter = readServiceFilter(request);
    if (!filter.valid) return response.status(400).json({ error: 'service must be provided once as a single value' });
    const { service } = filter;
    if (!hasService(service)) return response.status(400).json({ error: 'Unknown service label' });
    response.json({ service: service ?? null, dates, data: getDailyTrend(records, dates, service) });
  });
  router.get('/services', (request, response) => {
    const filter = readServiceFilter(request);
    if (!filter.valid) return response.status(400).json({ error: 'service must be provided once as a single value' });
    const { service } = filter;
    if (!hasService(service)) return response.status(400).json({ error: 'Unknown service label' });
    const selected = service ? records.filter((row) => row.service === service) : records;
    response.json({ data: getServiceRows(selected) });
  });
  router.get('/quality', (_request, response) => response.json({ issues: findQualityIssues(records) }));
  router.get('/insights', (request, response) => {
    const filter = readServiceFilter(request);
    if (!filter.valid) return response.status(400).json({ error: 'service must be provided once as a single value' });
    const { service } = filter;
    if (!hasService(service)) return response.status(400).json({ error: 'Unknown service label' });
    response.json({ service: service ?? null, insights: getInsights(records, service) });
  });
  return router;
}
