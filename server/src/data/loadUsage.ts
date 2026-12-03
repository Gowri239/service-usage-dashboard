import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SourceRecord } from '../types.js';

const sourcePath = [
  resolve(process.cwd(), 'service-usage.json'),
  resolve(process.cwd(), '..', 'service-usage.json'),
].find(existsSync);

export function loadUsage(): SourceRecord[] {
  if (!sourcePath) throw new Error('Could not locate service-usage.json from the project or server directory');
  const parsed: unknown = JSON.parse(readFileSync(sourcePath, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error('service-usage.json must contain a JSON array');

  return parsed.map((item: unknown, index: number) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Record ${index + 1} must be an object`);
    }
    const row = item as Record<string, unknown>;
    const validString = (value: unknown) => typeof value === 'string';
    const validNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
    const valid = validString(row.date) && validString(row.service) && validString(row.region)
      && validNumber(row.requests) && validNumber(row.errors)
      && (row.p95_ms === null || validNumber(row.p95_ms)) && validNumber(row.cost_usd);
    if (!valid) throw new Error(`Record ${index + 1} has missing or invalid fields`);
    return { ...row, sourceRecord: index + 1 } as SourceRecord;
  });
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

export function validateRecords(records: SourceRecord[]) {
  const issues: Array<{ record: SourceRecord; message: string }> = [];
  for (const record of records) {
    if (!isValidDate(record.date)) issues.push({ record, message: 'Invalid calendar date' });
    if (record.requests < 0 || record.errors < 0 || (record.p95_ms !== null && record.p95_ms < 0)) {
      issues.push({ record, message: 'Negative request, error, or latency value' });
    }
    if (record.errors > record.requests) issues.push({ record, message: 'Errors exceed requests' });
  }
  return issues;
}
