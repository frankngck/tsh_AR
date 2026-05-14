import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../api';

const fmt = (n) =>
  'S$' + Number(n || 0).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  return `${String(dt.getUTCDate()).padStart(2,'0')}/${String(dt.getUTCMonth()+1).padStart(2,'0')}/${String(dt.getUTCFullYear()).slice(2)}`;
};

const AGEING_CONFIG = [
  { key: 'current',      label: 'Current (0–30)',  color: '#059669' },
  { key: 'bucket31_60',  label: '31–60 days',      color: '#f59e0b' },
  { key: 'bucket61_90',  label: '61–90 days',      color: '#f97316' },
  { key: 'bucket90plus', label: '90+ days',         color: '#dc2626' },
];

export default function AgeingReport() {
  const navigate = useNavigate();
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');

  useEffect(() => {
    api.get('/api/reports/ageing')
      .then(r => setData(r.data.data))
      .catch(() => setError('Failed to load report'))
      .finally(() => setLoading(false));
  }, []);

  const maxMonthly = data
    ? Math.max(...data.monthlyCollections.map(m => m.amount), 1)
    : 1;

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <Navbar />
      <div style={styles.container}>
        <div style={styles.headerRow}>
          <div>
            <h2 style={styles.title}>Ageing Analysis</h2>
            <p style={styles.subtitle}>Receivables ageing, collection trend, and overdue invoices</p>
          </div>
          <button style={styles.navBtn} onClick={() => navigate('/reports/outstanding')}>
            ← Outstanding Report
          </button>
        </div>

        {error   && <p style={{ color: '#dc2626' }}>{error}</p>}
        {loading && <p style={{ color: '#6b7280' }}>Loading…</p>}

        {data && (
          <>
            {/* ── Ageing Distribution ── */}
            <div style={styles.card}>
              <h3 style={styles.sectionTitle}>Receivables Ageing Distribution</h3>

              {/* Stacked bar */}
              <div style={styles.stackedBar}>
                {AGEING_CONFIG.map(({ key, color }) => {
                  const pct = data.ageingDistribution[key] || 0;
                  if (!pct) return null;
                  return (
                    <div
                      key={key}
                      title={`${pct}%`}
                      style={{ width: `${pct}%`, backgroundColor: color, height: '100%', transition: 'width 0.4s' }}
                    />
                  );
                })}
              </div>

              {/* Per-bucket bars with labels */}
              <div style={styles.ageingRows}>
                {AGEING_CONFIG.map(({ key, label, color }) => {
                  const pct = data.ageingDistribution[key] || 0;
                  return (
                    <div key={key} style={styles.ageingRow}>
                      <span style={styles.ageingLabel}>{label}</span>
                      <div style={styles.barTrack}>
                        <div style={{ width: `${pct}%`, height: '100%', backgroundColor: color, borderRadius: 3, transition: 'width 0.4s', minWidth: pct > 0 ? 4 : 0 }} />
                      </div>
                      <span style={{ ...styles.ageingPct, color }}>{pct}%</span>
                    </div>
                  );
                })}
              </div>

              {/* Legend */}
              <div style={styles.legend}>
                {AGEING_CONFIG.map(({ key, label, color }) => (
                  <div key={key} style={styles.legendItem}>
                    <div style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: color }} />
                    <span>{label} — {data.ageingDistribution[key] || 0}%</span>
                  </div>
                ))}
              </div>
            </div>

            {/* ── Monthly Collection Trend ── */}
            <div style={styles.card}>
              <h3 style={styles.sectionTitle}>Monthly Collection Trend (Last 6 Months)</h3>
              <div style={styles.barChart}>
                {data.monthlyCollections.map(m => {
                  const heightPct = maxMonthly > 0 ? (m.amount / maxMonthly) * 100 : 0;
                  return (
                    <div key={m.month} style={styles.barColumn}>
                      <span style={styles.barValue}>{m.amount > 0 ? fmt(m.amount) : '—'}</span>
                      <div style={styles.barOuter}>
                        <div
                          style={{
                            width: '100%',
                            height: `${heightPct}%`,
                            backgroundColor: m.amount > 0 ? '#2563eb' : '#e5e7eb',
                            borderRadius: '4px 4px 0 0',
                            alignSelf: 'flex-end',
                            transition: 'height 0.4s',
                            minHeight: m.amount > 0 ? 4 : 0,
                          }}
                        />
                      </div>
                      <span style={styles.barLabel}>{m.month}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ── Overdue Invoices ── */}
            <div style={styles.card}>
              <h3 style={styles.sectionTitle}>Overdue Invoices</h3>
              {data.overdueList.length === 0 ? (
                <p style={{ color: '#6b7280', padding: '1rem 0', margin: 0 }}>No overdue invoices.</p>
              ) : (
                <div style={styles.tableWrap}>
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        {['Invoice #','Customer','Invoice Date','Due Date','Days Overdue','Total','Outstanding'].map(h => (
                          <th key={h} style={styles.th}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {data.overdueList.map(inv => {
                        const critical = inv.daysOverdue > 90;
                        return (
                          <tr key={inv.id} style={{ backgroundColor: critical ? '#fef2f2' : 'transparent' }}>
                            <td style={{ ...styles.td, fontWeight: 600 }}>{inv.invoiceNumber}</td>
                            <td style={styles.td}>{inv.customer}</td>
                            <td style={styles.td}>{fmtDate(inv.invoiceDate)}</td>
                            <td style={styles.td}>{fmtDate(inv.dueDate)}</td>
                            <td style={{ ...styles.td }}>
                              <span style={{
                                padding: '0.2rem 0.55rem', borderRadius: 10, fontSize: '0.78rem', fontWeight: 700,
                                backgroundColor: critical ? '#fee2e2' : inv.daysOverdue > 60 ? '#ffedd5' : '#fef9c3',
                                color:           critical ? '#991b1b' : inv.daysOverdue > 60 ? '#9a3412' : '#854d0e',
                              }}>
                                {inv.daysOverdue}d
                              </span>
                            </td>
                            <td style={styles.td}>{fmt(inv.total)}</td>
                            <td style={{ ...styles.td, fontWeight: 700, color: critical ? '#dc2626' : '#111827' }}>
                              {fmt(inv.outstanding)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const styles = {
  container:   { maxWidth: 1100, margin: '0 auto', padding: '2rem 1.5rem' },
  headerRow:   { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' },
  title:       { margin: '0 0 0.25rem', fontSize: '1.4rem', fontWeight: 700, color: '#111827' },
  subtitle:    { margin: 0, fontSize: '0.875rem', color: '#6b7280' },
  navBtn:      { padding: '0.5rem 1rem', backgroundColor: '#fff', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', color: '#374151', fontWeight: 500, fontSize: '0.875rem', whiteSpace: 'nowrap' },
  card:        { backgroundColor: '#fff', borderRadius: 8, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: '1.5rem' },
  sectionTitle:{ margin: '0 0 1.25rem', fontSize: '1rem', fontWeight: 600, color: '#374151' },
  stackedBar:  { display: 'flex', height: 28, borderRadius: 6, overflow: 'hidden', backgroundColor: '#f3f4f6', marginBottom: '1.25rem' },
  ageingRows:  { display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1rem' },
  ageingRow:   { display: 'flex', alignItems: 'center', gap: '0.75rem' },
  ageingLabel: { width: 120, fontSize: '0.82rem', color: '#4b5563', flexShrink: 0 },
  barTrack:    { flex: 1, height: 16, backgroundColor: '#f3f4f6', borderRadius: 4, overflow: 'hidden' },
  ageingPct:   { width: 44, textAlign: 'right', fontSize: '0.82rem', fontWeight: 700, flexShrink: 0 },
  legend:      { display: 'flex', gap: '1.5rem', flexWrap: 'wrap', marginTop: '0.5rem' },
  legendItem:  { display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: '#4b5563' },
  barChart:    { display: 'flex', gap: '1rem', alignItems: 'flex-end', height: 220, padding: '0.5rem 0' },
  barColumn:   { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem', height: '100%' },
  barValue:    { fontSize: '0.7rem', color: '#6b7280', textAlign: 'center', minHeight: 28, display: 'flex', alignItems: 'flex-end' },
  barOuter:    { flex: 1, width: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' },
  barLabel:    { fontSize: '0.78rem', color: '#374151', fontWeight: 500, textAlign: 'center' },
  tableWrap:   { overflowX: 'auto' },
  table:       { width: '100%', borderCollapse: 'collapse', minWidth: 750 },
  th:          { textAlign: 'left', padding: '0.65rem 0.85rem', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb', textTransform: 'uppercase', whiteSpace: 'nowrap' },
  td:          { padding: '0.75rem 0.85rem', fontSize: '0.875rem', color: '#374151', borderBottom: '1px solid #f3f4f6', whiteSpace: 'nowrap' },
};
