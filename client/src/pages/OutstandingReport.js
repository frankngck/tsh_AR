import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../api';

const fmt = (n) =>
  'S$' + Number(n || 0).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function OutstandingReport() {
  const navigate = useNavigate();
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');

  useEffect(() => {
    api.get('/api/reports/outstanding')
      .then(r => setData(r.data.data))
      .catch(() => setError('Failed to load report'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <Navbar />
      <div style={styles.container}>
        <div style={styles.headerRow}>
          <div>
            <h2 style={styles.title}>Outstanding Receivables</h2>
            <p style={styles.subtitle}>All non-DRAFT, non-PAID invoices grouped by customer</p>
          </div>
          <button style={styles.navBtn} onClick={() => navigate('/reports/ageing')}>
            Ageing Analysis →
          </button>
        </div>

        {error   && <p style={{ color: '#dc2626' }}>{error}</p>}
        {loading && <p style={{ color: '#6b7280' }}>Loading…</p>}

        {data && (
          <>
            {/* Summary cards */}
            <div style={styles.cardRow}>
              <SummaryCard label="Total Outstanding"    value={fmt(data.summary.totalOutstanding)}    accent="#2563eb" />
              <SummaryCard label="Current (0–30 days)"  value={fmt(data.summary.current)}             accent="#059669" />
              <SummaryCard label="Overdue (31+ days)"   value={fmt(data.summary.overdue31plus)}        accent="#dc2626" />
              <SummaryCard label="Customers w/ Balance" value={data.summary.customersWithBalance}      accent="#7c3aed" />
            </div>

            {/* Outstanding by customer table */}
            <div style={styles.tableSection}>
              <h3 style={styles.sectionTitle}>Outstanding by Customer</h3>
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      {['Customer','Current (0–30)','31–60 Days','61–90 Days','Over 90 Days','Total Outstanding'].map(h => (
                        <th key={h} style={styles.th}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.length === 0 && (
                      <tr><td colSpan={6} style={styles.centerCell}>No outstanding receivables.</td></tr>
                    )}
                    {data.rows.map(r => (
                      <tr key={r.customerId} style={styles.row}>
                        <td style={{ ...styles.td, fontWeight: 600, color: '#111827' }}>{r.companyName}</td>
                        <td style={styles.td}>{r.current     > 0 ? fmt(r.current)     : '—'}</td>
                        <td style={{ ...styles.td, color: r.bucket31_60  > 0 ? '#b45309' : '#9ca3af' }}>{r.bucket31_60  > 0 ? fmt(r.bucket31_60)  : '—'}</td>
                        <td style={{ ...styles.td, color: r.bucket61_90  > 0 ? '#c2410c' : '#9ca3af' }}>{r.bucket61_90  > 0 ? fmt(r.bucket61_90)  : '—'}</td>
                        <td style={{ ...styles.td, color: r.bucket90plus > 0 ? '#991b1b' : '#9ca3af' }}>{r.bucket90plus > 0 ? fmt(r.bucket90plus) : '—'}</td>
                        <td style={{ ...styles.td, fontWeight: 700, color: '#111827' }}>{fmt(r.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                  {data.rows.length > 0 && (
                    <tfoot>
                      <tr style={styles.footerRow}>
                        <td style={styles.footerTd}>Totals</td>
                        <td style={styles.footerTd}>{fmt(data.totals.current)}</td>
                        <td style={styles.footerTd}>{fmt(data.totals.bucket31_60)}</td>
                        <td style={styles.footerTd}>{fmt(data.totals.bucket61_90)}</td>
                        <td style={styles.footerTd}>{fmt(data.totals.bucket90plus)}</td>
                        <td style={{ ...styles.footerTd, color: '#2563eb' }}>{fmt(data.totals.total)}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SummaryCard({ label, value, accent }) {
  return (
    <div style={{ flex: '1 1 200px', backgroundColor: '#fff', borderRadius: 8, padding: '1.25rem 1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderTop: `4px solid ${accent}` }}>
      <p style={{ margin: '0 0 0.4rem', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: accent }}>{label}</p>
      <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: '#111827' }}>{value}</p>
    </div>
  );
}

const styles = {
  container:    { maxWidth: 1200, margin: '0 auto', padding: '2rem 1.5rem' },
  headerRow:    { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem' },
  title:        { margin: '0 0 0.25rem', fontSize: '1.4rem', fontWeight: 700, color: '#111827' },
  subtitle:     { margin: 0, fontSize: '0.875rem', color: '#6b7280' },
  navBtn:       { padding: '0.5rem 1rem', backgroundColor: '#fff', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', color: '#374151', fontWeight: 500, fontSize: '0.875rem', whiteSpace: 'nowrap' },
  cardRow:      { display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' },
  tableSection: { backgroundColor: '#fff', borderRadius: 8, boxShadow: '0 1px 4px rgba(0,0,0,0.08)' },
  sectionTitle: { margin: 0, padding: '1.25rem 1.5rem', fontSize: '1rem', fontWeight: 600, color: '#374151', borderBottom: '1px solid #e5e7eb' },
  tableWrap:    { overflowX: 'auto' },
  table:        { width: '100%', borderCollapse: 'collapse', minWidth: 750 },
  th:           { textAlign: 'left', padding: '0.7rem 1.1rem', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb', textTransform: 'uppercase', whiteSpace: 'nowrap' },
  td:           { padding: '0.85rem 1.1rem', fontSize: '0.9rem', color: '#374151', borderBottom: '1px solid #f3f4f6' },
  row:          {},
  centerCell:   { padding: '2rem', textAlign: 'center', color: '#9ca3af' },
  footerRow:    { backgroundColor: '#f9fafb' },
  footerTd:     { padding: '0.85rem 1.1rem', fontSize: '0.9rem', fontWeight: 700, color: '#111827', borderTop: '2px solid #e5e7eb' },
};
