import type { Insight, ServiceRow, Summary, TrendPoint } from './types';

export interface DashboardData {
  summary: Summary | null;
  trend: TrendPoint[];
  rows: ServiceRow[];
  insights: Insight[];
}

export interface DashboardState extends DashboardData {
  service: string | null;
  status: 'loading' | 'ready' | 'error';
  error: string | null;
}

export type DashboardAction =
  | { type: 'loading'; service: string }
  | { type: 'success'; service: string; data: DashboardData }
  | { type: 'failure'; service: string; error: string };

export const initialDashboardState: DashboardState = {
  service: null, status: 'loading', error: null,
  summary: null, trend: [], rows: [], insights: [],
};

function emptyState(service: string, status: DashboardState['status'], error: string | null = null): DashboardState {
  return { service, status, error, summary: null, trend: [], rows: [], insights: [] };
}

export function dashboardReducer(state: DashboardState, action: DashboardAction): DashboardState {
  if (action.type === 'loading') return emptyState(action.service, 'loading');
  if (state.service !== action.service) return state;
  if (action.type === 'failure') return emptyState(action.service, 'error', action.error);
  return { ...action.data, service: action.service, status: 'ready', error: null };
}

export function dashboardForSelection(state: DashboardState, selectedService: string): DashboardState {
  return state.service === selectedService ? state : emptyState(selectedService, 'loading');
}
