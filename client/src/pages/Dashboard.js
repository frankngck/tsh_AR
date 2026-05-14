import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

const STATUS_BADGE = {
  PAID:          { bg: '#d1fae5', color: '#065f46' },
  SENT:          { bg: '#dbeafe', color: '#1e40af' },
  DRAFT:         { bg: '#f3f4f6', color: '#374151' },
  OVERDUE:       { bg: '#fee2e2', color: '#991b1b' },
  PARTIALLY_PAID:{ bg: '#ffedd5', color: '#9a3412' },
};

const fmt = (n) =>
  'S$' + Number(n).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function Dashboard() {
  const navigate    = useNavigate();
  const insightsRef = useRef(null);

  const [data,            setData]            = useState(null);
  const [loading,         setLoading]         = useState(true);
  const [error,           setError]           = useState('');
  const [insights,        setInsights]        = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [insightsError,   setInsightsError]   = useState(false);

  useEffect(() => {
    api.get('/api/dashboard/summary')
      .then(res => setData(res.data.data))
      .catch(() => setError('Failed to load dashboard data'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    api.get('/api/dashboard/insights', { timeout: 60000 })
      .then(res => setInsights(res.data.data.insights))
      .catch(() => setInsightsError(true))
      .finally(() => setInsightsLoading(false));
  }, []);

  const scrollToInsights = () => {
    insightsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const ag = data?.ageingBuckets || {};

  return (
    <>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
        <div style={styles.container}>
          <h2 style={styles.pageTitle}>Dashboard</h2>

          {loading && (
            <div style={styles.center}>
              <div style={styles.spinner} />
              <p style={{ color: '#6b7280', marginTop: '1rem' }}>Loading…</p>
            </div>
          )}

          {error && <p style={{ color: '#dc2626' }}>{error}</p>}

          {data && (
            <>
              {/* Summary Cards */}
              <div style={styles.cardRow}>
                <SummaryCard label="Total Receivables" value={fmt(data.totalReceivables)} accent="#2563eb" />
                <SummaryCard label="Overdue Amount"    value={fmt(data.overdueAmount)}    accent="#dc2626" />
                <SummaryCard label="Collected (MTD)"   value={fmt(data.collectedMTD)}     accent="#059669" />
                <SummaryCard label="Active Customers"  value={data.activeCustomers}       accent="#7c3aed" />
              </div>

              {/* Ageing + AI Insights side by side */}
              <div style={styles.splitRow}>
                {/* AR Ageing */}
                <div style={{ ...styles.section, flex: '1 1 340px' }}>
                  <h3 style={styles.sectionTitle}>AR Ageing Summary</h3>
                  <div style={styles.ageingBar}>
                    <AgeSegment pct={ag.current}      color="#059669" label="Current (0-30)" />
                    <AgeSegment pct={ag.bucket31_60}  color="#f59e0b" label="31-60 days" />
                    <AgeSegment pct={ag.bucket61_90}  color="#f97316" label="61-90 days" />
                    <AgeSegment pct={ag.bucket90plus} color="#dc2626" label="90+ days" />
                  </div>
                  <div style={styles.ageingLegend}>
                    <LegendItem color="#059669" label={`Current (0-30)  ${ag.current}%`} />
                    <LegendItem color="#f59e0b" label={`31-60 days  ${ag.bucket31_60}%`} />
                    <LegendItem color="#f97316" label={`61-90 days  ${ag.bucket61_90}%`} />
                    <LegendItem color="#dc2626" label={`90+ days  ${ag.bucket90plus}%`} />
                  </div>
                </div>

                {/* AI Insights */}
                <div ref={insightsRef} style={{ ...styles.section, flex: '1 1 320px', borderLeft: '4px solid #7C3AED', paddingLeft: '1.25rem' }}>
                  <h3 style={{ ...styles.sectionTitle, color: '#7C3AED', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    ✨ AI Insights
                  </h3>

                  {insightsLoading && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', color: '#9ca3af', fontSize: '0.875rem', padding: '0.5rem 0' }}>
                      <span style={styles.insightSpinner} />
                      Generating insights…
                    </div>
                  )}

                  {insightsError && !insightsLoading && (
                    <p style={{ color: '#9ca3af', fontSize: '0.875rem', margin: 0 }}>
                      AI Insights unavailable — check that ANTHROPIC_API_KEY is configured.
                    </p>
                  )}

                  {insights && !insightsLoading && (
                    <ul style={styles.insightList}>
                      {insights.map((insight, i) => (
                        <li key={i} style={styles.insightItem}>
                          {insight}
                        </li>
                      ))}
                    </ul>
                  )}

                  {!insightsLoading && (
                    <p style={styles.insightFooter}>Powered by Claude AI · refreshes on page load</p>
                  )}
                </div>
              </div>

              {/* Recent Invoices */}
              <div style={styles.section}>
                <h3 style={styles.sectionTitle}>Recent Invoices</h3>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      {['Invoice #', 'Customer', 'Amount', 'Status'].map(h => (
                        <th key={h} style={styles.th}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentInvoices.length === 0 && (
                      <tr><td colSpan={4} style={{ ...styles.td, color: '#9ca3af' }}>No invoices yet</td></tr>
                    )}
                    {data.recentInvoices.map(inv => (
                      <tr key={inv.id} style={styles.tr}>
                        <td style={styles.td}>{inv.invoiceNumber}</td>
                        <td style={styles.td}>{inv.customer}</td>
                        <td style={styles.td}>{fmt(inv.total)}</td>
                        <td style={styles.td}>
                          <span style={{ ...styles.badge, ...STATUS_BADGE[inv.status] }}>
                            {inv.status.replace('_', ' ')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Quick Actions */}
              <div style={styles.section}>
                <h3 style={styles.sectionTitle}>Quick Actions</h3>
                <div style={styles.cardRow}>
                  <QuickAction label="+ New Customer"  onClick={() => navigate('/customers/new')}   color="#2563eb" />
                  <QuickAction label="+ New Invoice"   onClick={() => navigate('/invoices/new')}    color="#059669" />
                  <QuickAction label="Record Payment"  onClick={() => navigate('/payments')}        color="#7c3aed" />
                  <QuickAction label="View Reports"    onClick={() => navigate('/reports')}         color="#0891b2" />
                  <QuickAction label="+ Credit Note"   onClick={() => navigate('/credit-notes/new')} color="#0D9488" />
                  <QuickAction label="✨ AI Insights"   onClick={scrollToInsights}                  color="#7C3AED" />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

function SummaryCard({ label, value, accent }) {
  return (
    <div style={{ ...styles.card, borderTop: `4px solid ${accent}` }}>
      <p style={{ ...styles.cardLabel, color: accent }}>{label}</p>
      <p style={styles.cardValue}>{value}</p>
    </div>
  );
}

function AgeSegment({ pct, color, label }) {
  if (!pct) return null;
  return (
    <div
      title={`${label}: ${pct}%`}
      style={{ width: `${pct}%`, backgroundColor: color, height: '100%', transition: 'width 0.4s' }}
    />
  );
}

function LegendItem({ color, label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#4b5563' }}>
      <div style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: color }} />
      {label}
    </div>
  );
}

function QuickAction({ label, onClick, color }) {
  return (
    <button onClick={onClick} style={{ ...styles.qaBtn, borderColor: color, color }}>
      {label}
    </button>
  );
}

const styles = {
  container:      { maxWidth: 1100, margin: '0 auto', padding: '2rem 1.5rem' },
  pageTitle:      { margin: '0 0 1.5rem', fontSize: '1.4rem', fontWeight: 700, color: '#111827' },
  center:         { textAlign: 'center', marginTop: '4rem' },
  spinner:        { width: 40, height: 40, border: '4px solid #e5e7eb', borderTop: '4px solid #2563eb', borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto' },
  insightSpinner: { display: 'inline-block', width: 14, height: 14, border: '2px solid #e9d5ff', borderTop: '2px solid #7C3AED', borderRadius: '50%', animation: 'spin 0.7s linear infinite', flexShrink: 0 },
  cardRow:        { display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' },
  splitRow:       { display: 'flex', gap: '1.5rem', marginBottom: '1.5rem', flexWrap: 'wrap', alignItems: 'flex-start' },
  card:           { flex: '1 1 200px', backgroundColor: '#fff', borderRadius: 8, padding: '1.25rem 1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' },
  cardLabel:      { margin: '0 0 0.4rem', fontSize: '0.8rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' },
  cardValue:      { margin: 0, fontSize: '1.6rem', fontWeight: 700, color: '#111827' },
  section:        { backgroundColor: '#fff', borderRadius: 8, padding: '1.5rem', marginBottom: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' },
  sectionTitle:   { margin: '0 0 1rem', fontSize: '1rem', fontWeight: 600, color: '#374151' },
  ageingBar:      { display: 'flex', height: 24, borderRadius: 6, overflow: 'hidden', backgroundColor: '#f3f4f6', marginBottom: '0.75rem' },
  ageingLegend:   { display: 'flex', gap: '1.25rem', flexWrap: 'wrap' },
  table:          { width: '100%', borderCollapse: 'collapse' },
  th:             { textAlign: 'left', padding: '0.6rem 0.75rem', fontSize: '0.8rem', fontWeight: 600, color: '#6b7280', borderBottom: '1px solid #e5e7eb', textTransform: 'uppercase' },
  td:             { padding: '0.75rem', fontSize: '0.9rem', color: '#374151', borderBottom: '1px solid #f3f4f6' },
  tr:             { transition: 'background 0.1s' },
  badge:          { padding: '0.2rem 0.6rem', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600 },
  qaBtn:          { flex: '1 1 160px', padding: '0.85rem', backgroundColor: '#fff', border: '1.5px solid', borderRadius: 8, cursor: 'pointer', fontSize: '0.9rem', fontWeight: 600, transition: 'background 0.15s' },
  insightList:    { margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.75rem' },
  insightItem:    { fontSize: '0.875rem', color: '#374151', lineHeight: 1.6, paddingLeft: '0.25rem', borderBottom: '1px solid #f5f3ff', paddingBottom: '0.65rem' },
  insightFooter:  { marginTop: '1rem', fontSize: '0.75rem', color: '#c4b5fd', textAlign: 'right' },
};
