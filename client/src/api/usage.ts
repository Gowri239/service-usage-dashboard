import type { Insight, QualityIssue, ServiceRow, Summary, TrendPoint, UsageRecord } from '../types';

async function get<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`API request failed (${response.status})`);
  return response.json() as Promise<T>;
}

export const usageApi = {
  records: () => get<{ records: UsageRecord[]; dateRange: string[]; services: string[] }>('/api/usage'),
  summary: (service: string) => get<Summary>(`/api/usage/summary${service ? `?service=${encodeURIComponent(service)}` : ''}`),
  trends: (service: string) => get<{ data: TrendPoint[] }>(`/api/usage/trends${service ? `?service=${encodeURIComponent(service)}` : ''}`),
  services: (service: string) => get<{ data: ServiceRow[] }>(`/api/usage/services${service ? `?service=${encodeURIComponent(service)}` : ''}`),
  quality: () => get<{ issues: QualityIssue[] }>('/api/usage/quality'),
  insights: (service: string) => get<{ insights: Insight[] }>(`/api/usage/insights${service ? `?service=${encodeURIComponent(service)}` : ''}`),
};
