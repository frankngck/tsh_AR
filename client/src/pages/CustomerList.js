import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../api';

const fmt = (n) =>
  'S$' + Number(n).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function CustomerList() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [total, setTotal]         = useState(0);
  const [page, setPage]           = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch]       = useState('');
  const [query, setQuery]         = useState('');
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null); // { id, name }
  const [deleteErr, setDeleteErr]       = useState('');
  const [deleting, setDeleting]         = useState(false);
  const limit = 10;

  useEffect(() => {
    const t = setTimeout(() => { setQuery(search); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const fetchCustomers = useCallback(() => {
    setLoading(true);
    setError('');
    api.get('/api/customers', { params: { page, limit, search: query } })
      .then(res => {
        const d = res.data.data;
        setCustomers(d.customers);
        setTotal(d.total);
        setTotalPages(d.totalPages);
      })
      .catch(() => setError('Failed to load customers'))
      .finally(() => setLoading(false));
  }, [page, query]);

  useEffect(() => { fetchCustomers(); }, [fetchCustomers]);

  const openDelete = (id, name) => { setDeleteTarget({ id, name }); setDeleteErr(''); };
  const closeDelete = () => { setDeleteTarget(null); setDeleteErr(''); };

  const confirmDelete = () => {
    setDeleting(true);
    api.delete(`/api/customers/${deleteTarget.id}`)
      .then(() => { closeDelete(); fetchCustomers(); })
      .catch(err => setDeleteErr(err.response?.data?.message || 'Delete failed'))
      .finally(() => setDeleting(false));
  };

  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end   = Math.min(page * limit, total);

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <Navbar />
      <div style={styles.container}>

        {/* Header */}
        <div style={styles.headerRow}>
          <h2 style={styles.title}>Customer Management</h2>
          <button style={styles.addBtn} onClick={() => navigate('/customers/new')}>
            + Add Customer
          </button>
        </div>

        {/* Search */}
        <div style={styles.toolbar}>
          <input
            type="text"
            placeholder="Search by company or contact name…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={styles.searchInput}
          />
        </div>

        {/* Error */}
        {error && <p style={{ color: '#dc2626' }}>{error}</p>}

        {/* Table */}
        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                {['Company Name','Contact Person','Email','Phone','Credit Limit','Payment Terms','Actions'].map(h => (
                  <th key={h} style={styles.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={7} style={styles.centerCell}>Loading…</td></tr>
              )}
              {!loading && customers.length === 0 && (
                <tr><td colSpan={7} style={styles.centerCell}>No customers found.</td></tr>
              )}
              {!loading && customers.map(c => (
                <tr key={c.id} style={styles.row}>
                  <td style={styles.td}><span style={styles.bold}>{c.companyName}</span></td>
                  <td style={styles.td}>{c.contactPerson}</td>
                  <td style={styles.td}>{c.email}</td>
                  <td style={styles.td}>{c.phone || '—'}</td>
                  <td style={styles.td}>{fmt(c.creditLimit)}</td>
                  <td style={styles.td}>{c.paymentTerms} days</td>
                  <td style={styles.td}>
                    <button style={styles.editBtn} onClick={() => navigate(`/customers/edit/${c.id}`)}>Edit</button>
                    <button style={styles.delBtn}  onClick={() => openDelete(c.id, c.companyName)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && total > 0 && (
          <div style={styles.pagination}>
            <span style={styles.pageInfo}>
              Showing {start}–{end} of {total} customer{total !== 1 ? 's' : ''}
            </span>
            <div style={styles.pageControls}>
              <button
                style={styles.pageBtn}
                disabled={page === 1}
                onClick={() => setPage(p => p - 1)}
              >‹ Prev</button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
                <button
                  key={p}
                  style={{ ...styles.pageBtn, ...(p === page ? styles.activePage : {}) }}
                  onClick={() => setPage(p)}
                >
                  {p}
                </button>
              ))}
              <button
                style={styles.pageBtn}
                disabled={page === totalPages}
                onClick={() => setPage(p => p + 1)}
              >Next ›</button>
            </div>
          </div>
        )}
      </div>

      {/* Delete confirmation modal */}
      {deleteTarget && (
        <div style={styles.overlay}>
          <div style={styles.modal}>
            <h3 style={styles.modalTitle}>Delete Customer</h3>
            <p style={styles.modalBody}>
              Are you sure you want to delete <strong>{deleteTarget.name}</strong>?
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
  container:   { maxWidth: 1200, margin: '0 auto', padding: '2rem 1.5rem' },
  headerRow:   { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' },
  title:       { margin: 0, fontSize: '1.4rem', fontWeight: 700, color: '#111827' },
  addBtn:      { padding: '0.6rem 1.2rem', backgroundColor: '#2563eb', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' },
  toolbar:     { marginBottom: '1rem' },
  searchInput: { padding: '0.6rem 0.9rem', border: '1px solid #d1d5db', borderRadius: 6, fontSize: '0.9rem', width: 320, outline: 'none' },
  tableWrap:   { backgroundColor: '#fff', borderRadius: 8, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'hidden' },
  table:       { width: '100%', borderCollapse: 'collapse' },
  th:          { textAlign: 'left', padding: '0.75rem 1rem', fontSize: '0.78rem', fontWeight: 600, color: '#6b7280', backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb', textTransform: 'uppercase', letterSpacing: '0.04em' },
  td:          { padding: '0.85rem 1rem', fontSize: '0.9rem', color: '#374151', borderBottom: '1px solid #f3f4f6', verticalAlign: 'middle' },
  row:         { transition: 'background 0.1s' },
  bold:        { fontWeight: 600, color: '#111827' },
  centerCell:  { padding: '2rem', textAlign: 'center', color: '#9ca3af', fontSize: '0.95rem' },
  editBtn:     { padding: '0.3rem 0.7rem', marginRight: '0.4rem', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: 4, cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600 },
  delBtn:      { padding: '0.3rem 0.7rem', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 4, cursor: 'pointer', fontSize: '0.82rem', fontWeight: 600 },
  pagination:  { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' },
  pageInfo:    { fontSize: '0.875rem', color: '#6b7280' },
  pageControls:{ display: 'flex', gap: '0.3rem' },
  pageBtn:     { padding: '0.4rem 0.75rem', border: '1px solid #d1d5db', borderRadius: 4, backgroundColor: '#fff', cursor: 'pointer', fontSize: '0.875rem', color: '#374151' },
  activePage:  { backgroundColor: '#2563eb', color: '#fff', borderColor: '#2563eb' },
  overlay:     { position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modal:       { backgroundColor: '#fff', borderRadius: 10, padding: '2rem', maxWidth: 440, width: '90%', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' },
  modalTitle:  { margin: '0 0 0.75rem', fontSize: '1.1rem', fontWeight: 700, color: '#111827' },
  modalBody:   { margin: '0 0 1.25rem', color: '#4b5563', fontSize: '0.95rem', lineHeight: 1.5 },
  modalActions:{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' },
  cancelBtn:   { padding: '0.55rem 1.1rem', backgroundColor: '#fff', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', fontWeight: 500, color: '#374151', fontSize: '0.9rem' },
  confirmDelBtn:{ padding: '0.55rem 1.1rem', backgroundColor: '#dc2626', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' },
};
