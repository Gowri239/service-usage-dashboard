export interface UsageRecord {
  date: string; service: string; region: string; requests: number; errors: number;
  p95_ms: number | null; cost_usd: number; sourceRecord: number;
}
export interface QualityIssue {
  type: string; severity: string; message: string; sourceRecords: number[];
  date?: string; service?: string;
}
export interface Summary {
  service: string | null;
  raw: { requests: number; errors: number; errorRate: number | null; costUsd: number };
  adjusted: { requests: number; errors: number; errorRate: number | null; costUsd: number; policy: string };
  validatedCostUsd: number; validatedCostPolicy: string;
  highestP95: null | { value: number; service: string; date: string; sourceRecord: number };
}
export interface TrendPoint {
  date: string; requests: number | null; errors: number | null; errorRate: number | null;
  costUsd: number | null; p95Ms: number | null; recordCount: number;
}
export interface ServiceRow {
  service: string; regions: string[]; requests: number; errors: number; errorRate: number | null;
  costUsd: number; p95Ms: number | null; p95Observations: number; rowCount: number;
}
export interface Insight {
  id: string; service: string; severity: string; title: string; detail: string;
  latestDate: string; latestErrors: number; latestP95Ms: number | null;
}
