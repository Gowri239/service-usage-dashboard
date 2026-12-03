import { describe, expect, it } from 'vitest';
import { dashboardForSelection, dashboardReducer, initialDashboardState } from './dashboardState';
import type { DashboardData, DashboardState } from './dashboardState';

const oldData: DashboardData = {
  summary: {
    service: 'search',
    raw: { requests: 100, errors: 5, errorRate: 0.05, costUsd: 1 },
    adjusted: { requests: 100, errors: 5, errorRate: 0.05, costUsd: 1, policy: '' },
    validatedCostUsd: 1, validatedCostPolicy: '', highestP95: null,
  },
  trend: [{ date: '2026-10-01', requests: 100, errors: 5, errorRate: 0.05, costUsd: 1, p95Ms: null, recordCount: 1 }],
  rows: [],
  insights: [],
};

describe('dashboard request state', () => {
  it('hides the prior service snapshot immediately while a new selection is loading', () => {
    const ready: DashboardState = dashboardReducer(initialDashboardState, { type: 'loading', service: 'search' });
    const withData = dashboardReducer(ready, { type: 'success', service: 'search', data: oldData });

    const displayed = dashboardForSelection(withData, 'payments-api');
    expect(displayed).toMatchObject({ service: 'payments-api', status: 'loading', summary: null, trend: [], rows: [], insights: [] });
  });

  it('clears the active snapshot on request failure', () => {
    const loading = dashboardReducer(initialDashboardState, { type: 'loading', service: 'search' });
    const withData = dashboardReducer(loading, { type: 'success', service: 'search', data: oldData });
    const nextLoading = dashboardReducer(withData, { type: 'loading', service: 'payments-api' });
    const failed = dashboardReducer(nextLoading, { type: 'failure', service: 'payments-api', error: 'network failure' });

    expect(failed).toMatchObject({ status: 'error', error: 'network failure', summary: null, trend: [], rows: [], insights: [] });
  });

  it('ignores late responses for a previously selected service', () => {
    const loading = dashboardReducer(initialDashboardState, { type: 'loading', service: 'payments-api' });
    const staleResponse = dashboardReducer(loading, { type: 'success', service: 'search', data: oldData });

    expect(staleResponse).toBe(loading);
    expect(staleResponse.summary).toBeNull();
  });
});
