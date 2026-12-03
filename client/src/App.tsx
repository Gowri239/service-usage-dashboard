import { useEffect, useMemo, useReducer, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { usageApi } from './api/usage';
import { dashboardForSelection, dashboardReducer, initialDashboardState } from './dashboardState';
import type { QualityIssue } from './types';

const number = new Intl.NumberFormat('en-US');
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const percent = (value: number | null) => value === null ? '\u2014' : `${(value * 100).toFixed(2)}%`;
const dateLabel = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

type IconName = 'activity' | 'shield' | 'clock' | 'dollar' | 'calendar' | 'warning' | 'duplicate' | 'tag' | 'latency' | 'check';

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const shared = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const paths: Record<IconName, ReactNode> = {
    activity: <><path d="M3 12h4l3-8 4 16 3-8h4" /><path d="M3 5v14" /></>,
    shield: <><path d="M12 3 20 6v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-3Z" /><path d="m9 12 2 2 4-4" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    dollar: <><path d="M12 2v20" /><path d="M17 6.5c-.8-1-2.3-1.5-4.5-1.5-2.5 0-4 1.2-4 3s1.5 2.7 4.5 3.3 4.5 1.4 4.5 3.4-1.8 3.3-4.5 3.3c-2.3 0-4-.8-5-2" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    warning: <><path d="m12 3 10 18H2L12 3Z" /><path d="M12 9v5M12 17h.01" /></>,
    duplicate: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
    tag: <><path d="m20 13-7 7-10-10V3h7l10 10Z" /><circle cx="7.5" cy="7.5" r=".8" /></>,
    latency: <><path d="M4 18V5M4 18h16" /><path d="m7 14 4-4 3 2 5-6" /></>,
    check: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...shared}>{paths[name]}</svg>;
}

function KpiCard({ icon, label, value, detail, tone }: { icon: IconName; label: string; value: string; detail: string; tone: string }) {
  return <article className={`kpi-card ${tone}`}>
    <div className="kpi-topline"><span className="kpi-icon"><Icon name={icon} size={21} /></span><span className="kpi-label">{label}</span></div>
    <div className="kpi-value">{value}</div>
    <div className="kpi-detail">{detail}</div>
  </article>;
}

const issueLabels: Record<string, string> = {
  duplicate: 'Duplicate records',
  'service-name': 'Inconsistent service names',
  'null-latency': 'Unknown latency',
  'negative-cost': 'Negative cost',
  'invalid-record': 'Invalid values',
};
const issueIcons: Record<string, IconName> = {
  duplicate: 'duplicate', 'service-name': 'tag', 'null-latency': 'latency', 'negative-cost': 'dollar', 'invalid-record': 'warning',
};

function calculationImpact(issue: QualityIssue): string {
  switch (issue.type) {
    case 'duplicate': return 'Included in recorded totals. Adjusted totals count the exact duplicate once; the issue description shows the extra contribution.';
    case 'service-name': return 'Included in all-service totals and reported under this exact raw label. It is not merged into another service totals.';
    case 'null-latency': return 'Excluded from highest-p95 calculations because the latency is unknown. Requests, errors and cost are unaffected.';
    case 'negative-cost': return 'Included in recorded cost. Excluded from validated cost; request and error totals are unaffected.';
    case 'invalid-record': return 'The row is retained. Its flagged value can affect raw totals; review it before relying on affected metrics.';
    default: return 'The row is preserved; review the source before relying on affected calculations.';
  }
}

function QualityPanel({ issues }: { issues: QualityIssue[] }) {
  const grouped = useMemo(() => issues.reduce<Record<string, QualityIssue[]>>((all, issue) => {
    (all[issue.type] ??= []).push(issue);
    return all;
  }, {}), [issues]);
  const categories = ['duplicate', 'service-name', 'null-latency', 'negative-cost', 'invalid-record'];
  const errors = issues.filter((issue) => issue.severity === 'error').length;

  return <section className="panel quality-panel">
    <div className="section-heading quality-heading">
      <div><p className="eyebrow">SOURCE INTEGRITY</p><h2>Data quality</h2><p className="section-description">Review flagged records before drawing conclusions from affected metrics.</p></div>
      <span className={`quality-status ${errors ? 'has-errors' : ''}`}><span />{errors ? `${errors} errors` : `${issues.length} warnings`}</span>
    </div>
    <div className="quality-counts">
      {categories.map((type) => {
        const count = grouped[type]?.length ?? 0;
        const isError = grouped[type]?.some((issue) => issue.severity === 'error') ?? false;
        return <div className={`quality-count ${isError ? 'count-error' : ''}`} key={type}>
          <span className="quality-count-icon"><Icon name={issueIcons[type]} size={18} /></span>
          <span className="quality-count-label">{issueLabels[type]}</span>
          <strong>{count}</strong>
        </div>;
      })}
    </div>
    <div className="issue-list">
      {issues.map((issue) => <details className={`issue-item ${issue.severity === 'error' ? 'issue-error' : ''}`} key={`${issue.type}-${issue.sourceRecords.join('-')}`}>
        <summary>
          <span className="issue-indicator"><Icon name={issue.severity === 'error' ? 'warning' : issueIcons[issue.type]} size={17} /></span>
          <span className="issue-summary-text"><strong>{issueLabels[issue.type] ?? issue.type}</strong><small>{issue.date ?? 'Source validation'}{issue.service ? ` \u00b7 ${issue.service}` : ''}</small></span>
          <span className="issue-ref-count">Record{issue.sourceRecords.length === 1 ? '' : 's'} {issue.sourceRecords.join(', ')}</span>
          <span className="issue-expand" aria-hidden="true">+</span>
        </summary>
        <div className="issue-details">
          <div className="issue-detail-row"><span>Issue</span><p>{issue.message}</p></div>
          <div className="issue-detail-meta"><div><span>Affected date</span><p>{issue.date ?? 'Not specified'}</p></div><div><span>Service</span><p>{issue.service ?? 'Not specified'}</p></div><div><span>Source record</span><p>{issue.sourceRecords.join(', ')}</p></div></div>
          <div className="issue-detail-row impact-row"><span>Calculation impact</span><p>{calculationImpact(issue)}</p></div>
        </div>
      </details>)}
    </div>
    <p className="quality-footnote">Recorded totals retain duplicate rows and negative costs. Adjusted request and error totals count exact duplicates once; validated cost excludes negative-cost rows. The source file is never changed.</p>
  </section>;
}

function App() {
  const [services, setServices] = useState<string[]>([]);
  const [dateRange, setDateRange] = useState<string[]>([]);
  const [selectedService, setSelectedService] = useState('');
  const [dashboard, dispatchDashboard] = useReducer(dashboardReducer, initialDashboardState);
  const [issues, setIssues] = useState<QualityIssue[]>([]);
  const [metadataError, setMetadataError] = useState('');

  useEffect(() => {
    usageApi.records().then((response) => { setServices(response.services); setDateRange(response.dateRange); })
      .catch((reason: Error) => setMetadataError(reason.message));
    usageApi.quality().then((response) => setIssues(response.issues))
      .catch((reason: Error) => setMetadataError(reason.message));
  }, []);

  useEffect(() => {
    let active = true;
    dispatchDashboard({ type: 'loading', service: selectedService });
    Promise.all([
      usageApi.summary(selectedService), usageApi.trends(selectedService),
      usageApi.services(selectedService), usageApi.insights(selectedService),
    ]).then(([summaryResult, trendResult, serviceResult, insightResult]) => {
      if (!active) return;
      dispatchDashboard({
        type: 'success', service: selectedService,
        data: { summary: summaryResult, trend: trendResult.data, rows: serviceResult.data, insights: insightResult.insights },
      });
    }).catch((reason: Error) => {
      if (active) dispatchDashboard({ type: 'failure', service: selectedService, error: reason.message });
    });
    return () => { active = false; };
  }, [selectedService]);

  const currentDashboard = dashboardForSelection(dashboard, selectedService);
  const { summary, trend, rows, insights, status, error } = currentDashboard;
  const currentError = error ?? metadataError;
  const rangeLabel = dateRange.length ? `${dateLabel(dateRange[0])} \u2014 ${dateLabel(dateRange[1])}, ${dateRange[0].slice(0, 4)}` : 'Loading dates\u2026';
  const title = selectedService || 'All services';
  const pointCount = status === 'ready' ? trend.filter((point) => point.recordCount > 0).length : 0;

  return <main className="app-shell">
    <div className="dashboard-shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="Service Usage dashboard home">
          <span className="brand-icon"><Icon name="activity" size={21} /></span>
          <span className="brand-wordmark">Service<span>Usage</span></span>
        </a>
        <div className="topbar-right"><span className="live-indicator"><i />Operational data</span><span className="topbar-divider" /><span className="topbar-caption">Platform overview</span></div>
      </header>

      <section className="page-intro" id="top">
        <div className="intro-copy-wrap"><p className="eyebrow">OPERATIONS / SERVICE HEALTH</p><h1>Service Health Overview</h1><p className="intro-copy">Monitor usage, reliability and operational performance across your services.</p></div>
        <div className="filter-wrap"><label htmlFor="service-filter">VIEW SERVICE</label><div className="filter-control"><select id="service-filter" value={selectedService} onChange={(event) => setSelectedService(event.target.value)}>
          <option value="">All services</option>{services.map((service) => <option key={service} value={service}>{service}</option>)}
        </select><span className="select-chevron">{'\u2304'}</span></div></div>
      </section>

      <div className="summary-strip"><span className="summary-calendar"><Icon name="calendar" size={17} /></span><span className="summary-caption">REPORTING PERIOD</span><strong>{rangeLabel}</strong><span className="summary-separator" /><span className="summary-observations">{number.format(pointCount)} daily observations{selectedService ? ` for ${selectedService}` : ''}</span><span className="summary-status"><i />Data available</span></div>

      {currentError && <div className="error-banner" role="alert"><Icon name="warning" size={18} />Could not load dashboard data: {currentError}. Check that the API is running.</div>}
      {status === 'loading' && <div className="loading-banner" role="status">Updating {title}{'\u2026'}</div>}

      <section className="kpi-grid" aria-label="Key performance indicators">
        <KpiCard icon="activity" label="TOTAL REQUESTS" value={summary ? number.format(summary.raw.requests) : '\u2014'} detail={summary ? `Recorded requests \u00b7 ${rangeLabel}` : 'Waiting for current service data'} tone="kpi-blue" />
        <KpiCard icon="shield" label={selectedService ? 'SERVICE ERROR RATE' : 'OVERALL ERROR RATE'} value={summary ? percent(summary.raw.errorRate) : '\u2014'} detail={summary ? `${number.format(summary.raw.errors)} of ${number.format(summary.raw.requests)} requests \u00b7 ${rangeLabel}` : 'Recorded errors divided by requests'} tone="kpi-red" />
        <KpiCard icon="clock" label="HIGHEST P95 LATENCY" value={summary?.highestP95 ? `${number.format(summary.highestP95.value)} ms` : '\u2014'} detail={summary?.highestP95 ? `${summary.highestP95.service} \u00b7 ${summary.highestP95.date} \u00b7 highest in period` : `No latency readings \u00b7 ${rangeLabel}`} tone="kpi-violet" />
      </section>

      <section className="cost-context" aria-label="Cost totals">
        <div className="cost-item"><span className="cost-icon"><Icon name="dollar" size={18} /></span><span className="cost-label">Recorded cost</span><strong>{summary ? currency.format(summary.raw.costUsd) : '\u2014'}</strong><small>Includes duplicates and negative values</small></div>
        <span className="cost-divider" />
        <div className="cost-item"><span className="cost-icon validated"><Icon name="check" size={18} /></span><span className="cost-label">Validated cost</span><strong>{summary ? currency.format(summary.validatedCostUsd) : '\u2014'}</strong><small>Excludes negative-cost rows; duplicates retained</small></div>
      </section>

      <section className="content-grid">
        <section className="panel chart-panel">
          <div className="section-heading chart-heading"><div><p className="eyebrow">DAILY ACTIVITY</p><h2>Usage trend</h2><p className="section-description">Request volume and errors over time \u00b7 {title}</p></div><div className="chart-legend"><span><i className="legend-request" />Requests</span><span><i className="legend-error" />Errors</span></div></div>
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={trend} margin={{ top: 12, right: 8, bottom: 2, left: 0 }}>
                <defs><linearGradient id="requestFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#5276d8" stopOpacity={0.16} /><stop offset="95%" stopColor="#5276d8" stopOpacity={0.015} /></linearGradient></defs>
                <CartesianGrid vertical={false} stroke="#edf0f5" />
                <XAxis dataKey="date" tickFormatter={dateLabel} tickLine={false} axisLine={false} tick={{ fill: '#78859a', fontSize: 12 }} minTickGap={24} />
                <YAxis yAxisId="requests" tickFormatter={(value: number) => `${Math.round(value / 1000)}k`} tickLine={false} axisLine={false} width={48} tick={{ fill: '#78859a', fontSize: 12 }} />
                <YAxis yAxisId="errors" orientation="right" tickLine={false} axisLine={false} width={44} tick={{ fill: '#78859a', fontSize: 12 }} />
                <Tooltip labelFormatter={(value) => dateLabel(String(value))} formatter={(value, name) => [value === null ? 'No record' : number.format(Number(value)), name === 'requests' ? 'Requests' : 'Errors']} contentStyle={{ border: '1px solid #e3e8f0', borderRadius: 12, boxShadow: '0 12px 32px #17233a18', fontSize: 13, padding: '10px 14px' }} />
                <Area yAxisId="requests" type="monotone" dataKey="requests" stroke="#5276d8" strokeWidth={2.6} fill="url(#requestFill)" connectNulls={false} activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }} />
                <Line yAxisId="errors" type="monotone" dataKey="errors" stroke="#dd746a" strokeWidth={2.5} dot={false} connectNulls={false} activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-footer"><span>Requests and errors use separate scales.</span><span>Missing dates remain gaps in the chart.</span></div>
        </section>

        <section className="panel insight-panel">
          <div className="section-heading insight-heading"><div><p className="eyebrow">OPERATIONAL SIGNAL</p><h2>Needs attention</h2></div><span className="insight-icon"><Icon name="warning" size={20} /></span></div>
          {insights.length ? insights.map((insight) => <div className={`insight-card ${insight.severity}`} key={insight.id}>
            <div className="insight-status"><span className="status-pulse" />{insight.severity === 'critical' ? 'PRIORITY ALERT' : 'TREND TO WATCH'}</div>
            <h3>{insight.title}</h3><p>{insight.detail}</p>
            <div className="insight-stats"><div><small>Latest errors</small><strong>{number.format(insight.latestErrors)}</strong></div><div><small>Latest p95</small><strong>{insight.latestP95Ms !== null ? `${number.format(insight.latestP95Ms)} ms` : '\u2014'}</strong></div><div><small>Latest date</small><strong>{dateLabel(insight.latestDate)}</strong></div></div>
          </div>) : <div className="empty-insight"><span><Icon name="check" size={20} /></span><p>No trend insight available for this selection.</p></div>}
          <p className="insight-footnote">Compared across the first and last seven observed dates. Investigate before drawing conclusions about cause.</p>
        </section>
      </section>

      <section className="panel table-panel">
        <div className="section-heading table-heading"><div><p className="eyebrow">SERVICE BREAKDOWN</p><h2>Usage by service</h2><p className="section-description">Recorded totals retain duplicates and original service labels.</p></div><span className="row-count">{rows.length} {rows.length === 1 ? 'service' : 'services'}</span></div>
        <div className="table-scroll"><table><thead><tr><th>SERVICE</th><th>REGION</th><th className="numeric">REQUESTS</th><th className="numeric">ERRORS</th><th className="numeric">ERROR RATE</th><th className="numeric">MAX P95</th><th className="numeric">RECORDED COST</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.service}><td><span className="service-mark" />{row.service}</td><td className="region-cell">{row.regions.join(', ')}</td><td className="numeric">{number.format(row.requests)}</td><td className="numeric">{number.format(row.errors)}</td><td className="numeric"><span className={row.errorRate !== null && row.errorRate >= 0.01 ? 'rate-high' : 'rate-normal'}>{percent(row.errorRate)}</span></td><td className="numeric">{row.p95Ms === null ? <span className="unknown">Unknown</span> : `${number.format(row.p95Ms)} ms`}</td><td className="numeric">{currency.format(row.costUsd)}</td></tr>)}</tbody>
        </table></div>
        <div className="table-footnote"><span>MAX P95 is the highest non-null observation within each service.</span><span>Recorded cost includes negative values when present.</span></div>
      </section>

      <QualityPanel issues={issues} />
      <footer className="footer"><span>Service Usage \u00b7 Operations dashboard</span><span>Read-only source data \u00b7 No values are silently corrected</span></footer>
    </div>
  </main>;
}

export default App;
