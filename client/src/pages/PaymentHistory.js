import { useEffect, useState, useCallback } from 'react';
import Navbar from '../components/Navbar';
import api from '../api';

const METHODS = [
  { value: '', label: 'All Methods' },
  { value: 'BANK_TRANSFER',        label: 'Bank Transfer' },
  { value: 'CHEQUE',               label: 'Cheque' },
  { value: 'GIRO',                 label: 'GIRO' },
  { value: 'TELEGRAPHIC_TRANSFER', label: 'Telegraphic Transfer' },
];
const METHOD_LABEL = Object.fromEntries(METHODS.slice(1).map(m => [m.value, m.label]));

const fmtAmt = (n) =>
  'S$' + Number(n || 0).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  return `${String(dt.getUTCDate()).padStart(2,'0')}/${String(dt.getUTCMonth()+1).padStart(2,'0')}/${String(dt.getUTCFullYear()).slice(2)}`;
};

const firstOfMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`;
};
const today = () => new Date().toISOString().slice(0, 10);

export default function PaymentHistory() {
  const [customers,   setCustomers]   = useState([]);
  const [payments,    setPayments]    = useState([]);
  const [summary,     setSummary]     = useState({ totalCollected: 0, numberOfPayments: 0, averagePayment: 0 });
  const [total,       setTotal]       = useState(0);
  const [page,        setPage]        = useState(1);
  const [totalPages,  setTotalPages]  = useState(1);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState('');
  const limit = 10;

  // Filter state
  const [filterCustomer, setFilterCustomer] = useState('');
  const [filterMethod,   setFilterMethod]   = useState('');
  const [filterStart,    setFilterStart]    = useState(firstOfMonth());
  const [filterEnd,      setFilterEnd]      = useState(today());

  // Applied filters (only update on "Filter" click)
  const [applied, setApplied] = useState({
    customerId: '', method: '', startDate: firstOfMonth(), endDate: today(),
  });

  useEffect(() => {
    api.get('/api/customers', { params: { limit: 200 } })
      .then(r => setCustomers(r.data.data.customers))
      .catch(() => {});
  }, []);

  const fetchPayments = useCallback(() => {
    setLoading(true);
    setError('');
    const params = { page, limit, ...applied };
    // Remove empty keys
    Object.keys(params).forEach(k => { if (!params[k]) delete params[k]; });
    api.get('/api/payments', { params })
      .then(r => {
        const d = r.data.data;
        setPayments(d.payments);
        setSummary(d.summary);
        setTotal(d.total);
        setTotalPages(d.totalPages);
      })
      .catch(() => setError('Failed to load payments'))
      .finally(() => setLoading(false));
  }, [page, applied]);

  useEffect(() => { fetchPayments(); }, [fetchPayments]);

  const applyFilters = () => {
    setPage(1);
    setApplied({ customerId: filterCustomer, method: filterMethod, startDate: filterStart, endDate: filterEnd });
  };

  // Running balance (cumulative from top of current page, desc order so subtract)
  const runningBalances = (() => {
    let running = 0;
    return payments.map(p => { running += parseFloat(p.amount); return running; });
  })();

  const exportCsv = () => {
    const headers = ['Date','Invoice #','Customer','Amount','Method','Reference','Notes'];
    const rows = payments.map(p => [
      fmtDate(p.paymentDate),
      p.Invoice?.invoiceNumber || '',
      p.Invoice?.Customer?.companyName || '',
      parseFloat(p.amount).toFixed(2),
      METHOD_LABEL[p.method] || p.method,
      p.referenceNumber || '',
      (p.notes || '').replace(/,/g, ';'),
    ]);
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `payments_${applied.startDate}_${applied.endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end   = Math.min(page * limit, total);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <Navbar />
      <div style={styles.container}>
        <h2 style={styles.title}>Payment History</h2>

        {/* Filter row */}
        <div style={styles.filterCard}>
          <div style={styles.filterGrid}>
            <div style={styles.field}>
              <label style={styles.label}>Customer</label>
              <select style={styles.select} value={filterCustomer} onChange={e => setFilterCustomer(e.target.value)}>
                <option value="">All Customers</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.companyName}</option>)}
              </select>
            </div>
            <div style={styles.field}>
              <label style={styles.label}>Method</label>
              <select style={styles.select} value={filterMethod} onChange={e => setFilterMethod(e.target.value)}>
                {METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
            <div style={styles.field}>
              <label style={styles.label}>From Date</label>
              <input style={styles.input} type="date" value={filterStart} onChange={e => setFilterStart(e.target.value)} />
            </div>
            <div style={styles.field}>
              <label style={styles.label}>To Date</label>
              <input style={styles.input} type="date" value={filterEnd} onChange={e => setFilterEnd(e.target.value)} />
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: '1rem' }}>
              <button style={styles.filterBtn} onClick={applyFilters}>Filter</button>
            </div>
          </div>
        </div>

        {/* Summary cards */}
        <div style={styles.cardRow}>
          <SummaryCard label="Total Collected"    value={fmtAmt(summary.totalCollected)}                                    accent="#059669" />
          <SummaryCard label="Number of Payments" value={summary.numberOfPayments}                                          accent="#2563eb" />
          <SummaryCard label="Average Payment"    value={fmtAmt(summary.averagePayment)}                                    accent="#7c3aed" />
        </div>

        {error && <p style={{ color: '#dc2626' }}>{error}</p>}

        {/* Table + export */}
        <div style={styles.tableSection}>
          <div style={styles.tableHeader}>
            <span style={styles.tableLabel}>
              {loading ? 'Loading…' : `Showing ${start}–${end} of ${total} payment${total !== 1 ? 's' : ''}`}
            </span>
            <button style={styles.exportBtn} onClick={exportCsv} disabled={payments.length === 0}>
              ↓ Export CSV
            </button>
          </div>

          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  {['Date','Invoice #','Customer','Amount','Method','Reference','Running Total'].map(h => (
                    <th key={h} style={styles.th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {!loading && payments.length === 0 && (
                  <tr><td colSpan={7} style={styles.centerCell}>No payments found for selected filters.</td></tr>
                )}
                {!loading && payments.map((p, i) => (
                  <tr key={p.id}>
                    <td style={styles.td}>{fmtDate(p.paymentDate)}</td>
                    <td style={{ ...styles.td, fontWeight: 600 }}>{p.Invoice?.invoiceNumber}</td>
                    <td style={styles.td}>{p.Invoice?.Customer?.companyName}</td>
                    <td style={{ ...styles.td, fontWeight: 600, color: '#059669' }}>{fmtAmt(p.amount)}</td>
                    <td style={styles.td}>{METHOD_LABEL[p.method] || p.method}</td>
                    <td style={{ ...styles.td, color: '#6b7280' }}>{p.referenceNumber || '—'}</td>
                    <td style={{ ...styles.td, fontWeight: 600 }}>{fmtAmt(runningBalances[i])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {!loading && total > 0 && (
            <div style={styles.pagination}>
              <button style={styles.pageBtn} disabled={page === 1} onClick={() => setPage(p => p - 1)}>‹ Prev</button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button key={p} style={{ ...styles.pageBtn, ...(p === page ? styles.activePage : {}) }} onClick={() => setPage(p)}>{p}</button>
              ))}
              <button style={styles.pageBtn} disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>Next ›</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SummaryCard({ label, value, accent }) {
  return (
    <div style={{ flex: '1 1 200px', backgroundColor: '#fff', borderRadius: 8, padding: '1.25rem 1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', borderTop: `4px solid ${accent}` }}>
      <p style={{ margin: '0 0 0.4rem', fontSize: '0.78rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: accent }}>{label}</p>
      <p style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: '#111827' }}>{value}</p>
    </div>
  );
}

const styles = {
  container:    { maxWidth: 1200, margin: '0 auto', padding: '2rem 1.5rem' },
  title:        { margin: '0 0 1.25rem', fontSize: '1.4rem', fontWeight: 700, color: '#111827' },
  filterCard:   { backgroundColor: '#fff', borderRadius: 8, padding: '1.25rem 1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: '1.25rem' },
  filterGrid:   { display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-start' },
  field:        { flex: '1 1 160px' },
  label:        { display: 'block', marginBottom: '0.3rem', fontSize: '0.875rem', fontWeight: 500, color: '#374151' },
  input:        { width: '100%', padding: '0.55rem 0.75rem', border: '1px solid #d1d5db', borderRadius: 6, fontSize: '0.875rem', boxSizing: 'border-box' },
  select:       { width: '100%', padding: '0.55rem 0.75rem', border: '1px solid #d1d5db', borderRadius: 6, fontSize: '0.875rem', boxSizing: 'border-box', backgroundColor: '#fff' },
  filterBtn:    { padding: '0.55rem 1.25rem', backgroundColor: '#2563eb', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem', whiteSpace: 'nowrap' },
  cardRow:      { display: 'flex', gap: '1rem', marginBottom: '1.5rem', flexWrap: 'wrap' },
  tableSection: { backgroundColor: '#fff', borderRadius: 8, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'hidden' },
  tableHeader:  { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem 1.25rem', borderBottom: '1px solid #e5e7eb' },
  tableLabel:   { fontSize: '0.875rem', color: '#6b7280' },
  exportBtn:    { padding: '0.4rem 0.9rem', backgroundColor: '#f0fdf4', color: '#059669', border: '1px solid #bbf7d0', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: '0.82rem' },
  tableWrap:    { overflowX: 'auto' },
  table:        { width: '100%', borderCollapse: 'collapse', minWidth: 800 },
  th:           { textAlign: 'left', padding: '0.65rem 0.85rem', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb', textTransform: 'uppercase', whiteSpace: 'nowrap' },
  td:           { padding: '0.75rem 0.85rem', fontSize: '0.875rem', color: '#374151', borderBottom: '1px solid #f3f4f6', whiteSpace: 'nowrap' },
  centerCell:   { padding: '2rem', textAlign: 'center', color: '#9ca3af' },
  pagination:   { display: 'flex', gap: '0.3rem', padding: '1rem 1.25rem', justifyContent: 'center' },
  pageBtn:      { padding: '0.4rem 0.75rem', border: '1px solid #d1d5db', borderRadius: 4, backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.875rem', color: '#374151' },
  activePage:   { backgroundColor: '#2563eb', color: '#fff', borderColor: '#2563eb' },
};
