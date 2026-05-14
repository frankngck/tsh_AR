import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../api';

const STATUS_TABS = [
  { label: 'All',     value: '' },
  { label: 'Draft',   value: 'DRAFT' },
  { label: 'Sent',    value: 'SENT' },
  { label: 'Overdue', value: 'OVERDUE' },
  { label: 'Paid',    value: 'PAID' },
  { label: 'Partial', value: 'PARTIALLY_PAID' },
];

const STATUS_BADGE = {
  PAID:          { bg: '#d1fae5', color: '#065f46' },
  SENT:          { bg: '#dbeafe', color: '#1e40af' },
  DRAFT:         { bg: '#f3f4f6', color: '#374151' },
  OVERDUE:       { bg: '#fee2e2', color: '#991b1b' },
  PARTIALLY_PAID:{ bg: '#ffedd5', color: '#9a3412' },
};

const STATUS_LABEL = {
  PAID: 'Paid', SENT: 'Sent', DRAFT: 'Draft',
  OVERDUE: 'Overdue', PARTIALLY_PAID: 'Partial',
};

const fmtAmt = (n) =>
  'S$' + Number(n).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const yy = String(dt.getUTCFullYear()).slice(2);
  return `${dd}/${mm}/${yy}`;
};

export default function InvoiceList() {
  const navigate = useNavigate();
  const [invoices, setInvoices]         = useState([]);
  const [total, setTotal]               = useState(0);
  const [page, setPage]                 = useState(1);
  const [totalPages, setTotalPages]     = useState(1);
  const [status, setStatus]             = useState('');
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteErr, setDeleteErr]       = useState('');
  const [deleting, setDeleting]         = useState(false);
  const limit = 10;

  const fetchInvoices = useCallback(() => {
    setLoading(true);
    setError('');
    api.get('/api/invoices', { params: { page, limit, status } })
      .then(res => {
        const d = res.data.data;
        setInvoices(d.invoices);
        setTotal(d.total);
        setTotalPages(d.totalPages);
      })
      .catch(() => setError('Failed to load invoices'))
      .finally(() => setLoading(false));
  }, [page, status]);

  useEffect(() => { fetchInvoices(); }, [fetchInvoices]);

  const switchTab = (val) => { setStatus(val); setPage(1); };

  const openDelete  = (inv) => { setDeleteTarget(inv); setDeleteErr(''); };
  const closeDelete = () => { setDeleteTarget(null); setDeleteErr(''); };
  const confirmDelete = () => {
    setDeleting(true);
    api.delete(`/api/invoices/${deleteTarget.id}`)
      .then(() => { closeDelete(); fetchInvoices(); })
      .catch(err => setDeleteErr(err.response?.data?.message || 'Delete failed'))
      .finally(() => setDeleting(false));
  };

  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end   = Math.min(page * limit, total);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <Navbar />
      <div style={styles.container}>

        <div style={styles.headerRow}>
          <h2 style={styles.title}>Invoice Management</h2>
          <button style={styles.addBtn} onClick={() => navigate('/invoices/new')}>
            + New Invoice
          </button>
        </div>

        <div style={styles.tabs}>
          {STATUS_TABS.map(tab => (
            <button
              key={tab.value}
              style={{ ...styles.tab, ...(status === tab.value ? styles.activeTab : {}) }}
              onClick={() => switchTab(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && <p style={{ color: '#dc2626' }}>{error}</p>}

        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                {['Invoice #','Customer','Date','Due Date','Subtotal','GST (9%)','Total','Status','Actions'].map(h => (
                  <th key={h} style={styles.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={9} style={styles.centerCell}>Loading…</td></tr>
              )}
              {!loading && invoices.length === 0 && (
                <tr><td colSpan={9} style={styles.centerCell}>No invoices found.</td></tr>
              )}
              {!loading && invoices.map(inv => (
                <tr key={inv.id} style={styles.row}>
                  <td style={{ ...styles.td, fontWeight: 600, color: '#111827' }}>{inv.invoiceNumber}</td>
                  <td style={styles.td}>{inv.Customer?.companyName || '—'}</td>
                  <td style={styles.td}>{fmtDate(inv.invoiceDate)}</td>
                  <td style={styles.td}>{fmtDate(inv.dueDate)}</td>
                  <td style={styles.td}>{fmtAmt(inv.subtotal)}</td>
                  <td style={styles.td}>{fmtAmt(inv.gstAmount)}</td>
                  <td style={{ ...styles.td, fontWeight: 600 }}>{fmtAmt(inv.total)}</td>
                  <td style={styles.td}>
                    <span style={{ ...styles.badge, ...STATUS_BADGE[inv.status] }}>
                      {STATUS_LABEL[inv.status] || inv.status}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <button style={styles.viewBtn} onClick={() => navigate(`/invoices/${inv.id}`)}>
                      View
                    </button>
                    {inv.status !== 'PAID' && (
                      <button style={styles.editBtn} onClick={() => navigate(`/invoices/edit/${inv.id}`)}>
                        Edit
                      </button>
                    )}
                    {inv.status === 'DRAFT' && (
                      <button style={styles.delBtn} onClick={() => openDelete(inv)}>
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!loading && total > 0 && (
          <div style={styles.pagination}>
            <span style={styles.pageInfo}>
              Showing {start}–{end} of {total} invoice{total !== 1 ? 's' : ''}
            </span>
            <div style={styles.pageControls}>
              <button style={styles.pageBtn} disabled={page === 1} onClick={() => setPage(p => p - 1)}>
                ‹ Prev
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button
                  key={p}
                  style={{ ...styles.pageBtn, ...(p === page ? styles.activePage : {}) }}
                  onClick={() => setPage(p)}
                >
                  {p}
                </button>
              ))}
              <button style={styles.pageBtn} disabled={page === totalPages} onClick={() => setPage(p => p + 1)}>
                Next ›
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Delete modal */}
      {deleteTarget && (
        <div style={styles.overlay}>
          <div style={styles.modal}>
            <h3 style={styles.modalTitle}>Delete Invoice</h3>
            <p style={styles.modalBody}>
              Are you sure you want to delete <strong>{deleteTarget.invoiceNumber}</strong>?
              This action cannot be undone.
            </p>
            {deleteErr && <p style={{ color: '#dc2626', fontSize: '0.875rem', margin: '0 0 0.75rem' }}>{deleteErr}</p>}
            <div style={styles.modalActions}>
              <button style={styles.cancelBtn} onClick={closeDelete} disabled={deleting}>Cancel</button>
              <button style={styles.confirmDelBtn} onClick={confirmDelete} disabled={deleting}>
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  container:     { maxWidth: 1300, margin: '0 auto', padding: '2rem 1.5rem' },
  headerRow:     { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' },
  title:         { margin: 0, fontSize: '1.4rem', fontWeight: 700, color: '#111827' },
  addBtn:        { padding: '0.6rem 1.2rem', backgroundColor: '#2563eb', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' },
  tabs:          { display: 'flex', gap: '0.25rem', marginBottom: '1.25rem', borderBottom: '2px solid #e5e7eb', paddingBottom: 0 },
  tab:           { padding: '0.55rem 1.1rem', border: 'none', borderBottom: '2px solid transparent', marginBottom: '-2px', backgroundColor: 'transparent', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 500, color: '#6b7280', borderRadius: '4px 4px 0 0' },
  activeTab:     { color: '#2563eb', borderBottomColor: '#2563eb', backgroundColor: '#eff6ff' },
  tableWrap:     { backgroundColor: '#fff', borderRadius: 8, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'auto' },
  table:         { width: '100%', borderCollapse: 'collapse', minWidth: 900 },
  th:            { textAlign: 'left', padding: '0.75rem 0.85rem', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb', textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap' },
  td:            { padding: '0.8rem 0.85rem', fontSize: '0.875rem', color: '#374151', borderBottom: '1px solid #f3f4f6', verticalAlign: 'middle', whiteSpace: 'nowrap' },
  row:           {},
  centerCell:    { padding: '2rem', textAlign: 'center', color: '#9ca3af', fontSize: '0.95rem' },
  badge:         { padding: '0.2rem 0.65rem', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, display: 'inline-block' },
  viewBtn:       { padding: '0.28rem 0.6rem', marginRight: '0.3rem', backgroundColor: '#f3f4f6', color: '#374151', border: '1px solid #d1d5db', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 },
  editBtn:       { padding: '0.28rem 0.6rem', marginRight: '0.3rem', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 },
  delBtn:        { padding: '0.28rem 0.6rem', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 },
  pagination:    { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' },
  pageInfo:      { fontSize: '0.875rem', color: '#6b7280' },
  pageControls:  { display: 'flex', gap: '0.3rem' },
  pageBtn:       { padding: '0.4rem 0.75rem', border: '1px solid #d1d5db', borderRadius: 4, backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.875rem', color: '#374151' },
  activePage:    { backgroundColor: '#2563eb', color: '#fff', borderColor: '#2563eb' },
  overlay:       { position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modal:         { backgroundColor: '#fff', borderRadius: 10, padding: '2rem', maxWidth: 440, width: '90%', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' },
  modalTitle:    { margin: '0 0 0.75rem', fontSize: '1.1rem', fontWeight: 700, color: '#111827' },
  modalBody:     { margin: '0 0 1.25rem', color: '#4b5563', fontSize: '0.95rem', lineHeight: 1.5 },
  modalActions:  { display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' },
  cancelBtn:     { padding: '0.55rem 1.1rem', backgroundColor: '#fff', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', fontWeight: 500, color: '#374151', fontSize: '0.9rem' },
  confirmDelBtn: { padding: '0.55rem 1.1rem', backgroundColor: '#dc2626', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' },
};
