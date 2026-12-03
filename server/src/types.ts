export interface UsageRecord {
  date: string;
  service: string;
  region: string;
  requests: number;
  errors: number;
  p95_ms: number | null;
  cost_usd: number;
}

export interface SourceRecord extends UsageRecord {
  sourceRecord: number;
}

export interface QualityIssue {
  type: 'duplicate' | 'service-name' | 'null-latency' | 'negative-cost' | 'invalid-record';
  severity: 'warning' | 'error';
  message: string;
  sourceRecords: number[];
  date?: string;
  service?: string;
}

export interface Totals {
  requests: number;
  errors: number;
  errorRate: number | null;
  costUsd: number;
}
