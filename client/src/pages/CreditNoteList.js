import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

const STATUS_TABS = [
  { label: 'All',     value: '' },
  { label: 'Draft',   value: 'DRAFT' },
  { label: 'Issued',  value: 'APPROVED' },
  { label: 'Applied', value: 'APPLIED' },
];

const STATUS_BADGE = {
  DRAFT:    { bg: '#f3f4f6', color: '#374151' },
  APPROVED: { bg: '#dbeafe', color: '#1e40af' },
  APPLIED:  { bg: '#d1fae5', color: '#065f46' },
};

const STATUS_LABEL = { DRAFT: 'Draft', APPROVED: 'Issued', APPLIED: 'Applied' };

const fmtAmt = (n) =>
  'S$' + Number(n || 0).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  return `${String(dt.getUTCDate()).padStart(2,'0')}/${String(dt.getUTCMonth()+1).padStart(2,'0')}/${String(dt.getUTCFullYear()).slice(2)}`;
};

export default function CreditNoteList() {
  const navigate = useNavigate();
  const [notes, setNotes]       = useState([]);
  const [status, setStatus]     = useState('');
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState('');
  const [applyTarget, setApplyTarget] = useState(null);
  const [applyMsg, setApplyMsg]       = useState('');
  const [applying, setApplying]       = useState(false);
  const [viewTarget, setViewTarget]   = useState(null);
  const [toast, setToast]             = useState('');

  const fetchNotes = useCallback(() => {
    setLoading(true);
    setError('');
    api.get('/api/credit-notes', { params: status ? { status } : {} })
      .then(r => setNotes(r.data.data))
      .catch(() => setError('Failed to load credit notes'))
      .finally(() => setLoading(false));
  }, [status]);

  useEffect(() => { fetchNotes(); }, [fetchNotes]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const handleIssue = async (cn) => {
    try {
      await api.put(`/api/credit-notes/${cn.id}/issue`);
      showToast(`${cn.cnNumber} issued successfully.`);
      fetchNotes();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to issue credit note');
    }
  };

  const openApply = (cn) => { setApplyTarget(cn); setApplyMsg(''); };
  const closeApply = () => { setApplyTarget(null); setApplyMsg(''); };

  const confirmApply = async () => {
    setApplying(true);
    try {
      const r = await api.put(`/api/credit-notes/${applyTarget.id}/apply`);
      const d = r.data.data;
      closeApply();
      showToast(`${d.cnNumber} applied to ${d.invoiceNumber}. Invoice is now ${STATUS_LABEL[d.invoiceStatus] || d.invoiceStatus}.`);
      fetchNotes();
    } catch (err) {
      setApplyMsg(err.response?.data?.message || 'Failed to apply credit note');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <div style={styles.container}>

        <div style={styles.headerRow}>
          <h2 style={styles.title}>Credit Note Management</h2>
          <button style={styles.addBtn} onClick={() => navigate('/credit-notes/new')}>
            + New Credit Note
          </button>
        </div>

        {/* Tabs */}
        <div style={styles.tabs}>
          {STATUS_TABS.map(tab => (
            <button
              key={tab.value}
              style={{ ...styles.tab, ...(status === tab.value ? styles.activeTab : {}) }}
              onClick={() => setStatus(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && <p style={{ color: '#dc2626' }}>{error}</p>}

        {/* Table */}
        <div style={styles.tableWrap}>
          <table style={styles.table}>
            <thead>
              <tr>
                {['CN #','Customer','Linked Invoice','Date','Amount','Reason','Status','Actions'].map(h => (
                  <th key={h} style={styles.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={8} style={styles.centerCell}>Loading…</td></tr>}
              {!loading && notes.length === 0 && (
                <tr><td colSpan={8} style={styles.centerCell}>No credit notes found.</td></tr>
              )}
              {!loading && notes.map(cn => (
                <tr key={cn.id} style={styles.row}>
                  <td style={{ ...styles.td, fontWeight: 600, color: '#111827' }}>{cn.cnNumber}</td>
                  <td style={styles.td}>{cn.Customer?.companyName || '—'}</td>
                  <td style={styles.td}>{cn.Invoice?.invoiceNumber || <span style={{ color: '#9ca3af' }}>None</span>}</td>
                  <td style={styles.td}>{fmtDate(cn.cnDate)}</td>
                  <td style={{ ...styles.td, fontWeight: 600 }}>{fmtAmt(cn.total)}</td>
                  <td style={{ ...styles.td, maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {cn.reason || <span style={{ color: '#9ca3af' }}>—</span>}
                  </td>
                  <td style={styles.td}>
                    <span style={{ ...styles.badge, ...STATUS_BADGE[cn.status] }}>
                      {STATUS_LABEL[cn.status] || cn.status}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <button style={styles.viewBtn} onClick={() => setViewTarget(cn)}>View</button>
                    {cn.status === 'DRAFT' && (
                      <>
                        <button style={styles.issueBtn} onClick={() => handleIssue(cn)}>Issue</button>
                        <button style={styles.editBtn}  onClick={() => navigate(`/credit-notes/edit/${cn.id}`)}>Edit</button>
                      </>
                    )}
                    {cn.status === 'APPROVED' && (
                      <button style={styles.applyBtn} onClick={() => openApply(cn)}>Apply</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div style={styles.toast}>{toast}</div>
      )}

      {/* View modal */}
      {viewTarget && (
        <div style={styles.overlay} onClick={() => setViewTarget(null)}>
          <div style={styles.modal} onClick={e => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3 style={styles.modalTitle}>{viewTarget.cnNumber}</h3>
              <span style={{ ...styles.badge, ...STATUS_BADGE[viewTarget.status] }}>
                {STATUS_LABEL[viewTarget.status]}
              </span>
            </div>
            <div style={styles.detailGrid}>
              <DetailRow label="Customer"       value={viewTarget.Customer?.companyName || '—'} />
              <DetailRow label="Linked Invoice" value={viewTarget.Invoice?.invoiceNumber || 'None'} />
              <DetailRow label="Date"           value={fmtDate(viewTarget.cnDate)} />
              <DetailRow label="Subtotal"       value={fmtAmt(viewTarget.subtotal)} />
              <DetailRow label="GST (9%)"       value={fmtAmt(viewTarget.gstAmount)} />
              <DetailRow label="Total"          value={fmtAmt(viewTarget.total)} bold />
              <DetailRow label="Reason"         value={viewTarget.reason || '—'} />
              {viewTarget.notes && <DetailRow label="Notes" value={viewTarget.notes} />}
            </div>
            <div style={{ textAlign: 'right', marginTop: '1.25rem' }}>
              <button style={styles.cancelBtn} onClick={() => setViewTarget(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Apply confirmation modal */}
      {applyTarget && (
        <div style={styles.overlay}>
          <div style={styles.modal}>
            <h3 style={styles.modalTitle}>Apply Credit Note</h3>
            <p style={styles.modalBody}>
              Apply <strong>{applyTarget.cnNumber}</strong> ({fmtAmt(applyTarget.total)}) against{' '}
              <strong>{applyTarget.Invoice?.invoiceNumber || 'linked invoice'}</strong>?
              <br />
              <span style={{ fontSize: '0.875rem', color: '#6b7280', marginTop: '0.4rem', display: 'block' }}>
                This will reduce the invoice outstanding balance and cannot be undone.
              </span>
            </p>
            {applyMsg && (
              <p style={{ color: '#dc2626', fontSize: '0.875rem', margin: '0 0 0.75rem' }}>{applyMsg}</p>
            )}
            <div style={styles.modalActions}>
              <button style={styles.cancelBtn} onClick={closeApply} disabled={applying}>Cancel</button>
              <button style={styles.applyConfirmBtn} onClick={confirmApply} disabled={applying}>
                {applying ? 'Applying…' : 'Apply Credit Note'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailRow({ label, value, bold }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.45rem 0', borderBottom: '1px solid #f3f4f6' }}>
      <span style={{ fontSize: '0.85rem', color: '#6b7280', fontWeight: 500 }}>{label}</span>
      <span style={{ fontSize: '0.875rem', color: '#111827', fontWeight: bold ? 700 : 400, textAlign: 'right', maxWidth: '60%' }}>
        {value}
      </span>
    </div>
  );
}

const styles = {
  container:      { maxWidth: 1300, margin: '0 auto', padding: '2rem 1.5rem' },
  headerRow:      { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' },
  title:          { margin: 0, fontSize: '1.4rem', fontWeight: 700, color: '#111827' },
  addBtn:         { padding: '0.6rem 1.2rem', backgroundColor: '#0D9488', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' },
  tabs:           { display: 'flex', gap: '0.25rem', marginBottom: '1.25rem', borderBottom: '2px solid #e5e7eb' },
  tab:            { padding: '0.55rem 1.1rem', border: 'none', borderBottom: '2px solid transparent', marginBottom: '-2px', backgroundColor: 'transparent', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 500, color: '#6b7280', borderRadius: '4px 4px 0 0' },
  activeTab:      { color: '#0D9488', borderBottomColor: '#0D9488', backgroundColor: '#f0fdfa' },
  tableWrap:      { backgroundColor: '#fff', borderRadius: 8, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'auto' },
  table:          { width: '100%', borderCollapse: 'collapse', minWidth: 900 },
  th:             { textAlign: 'left', padding: '0.75rem 0.85rem', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb', textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap' },
  td:             { padding: '0.8rem 0.85rem', fontSize: '0.875rem', color: '#374151', borderBottom: '1px solid #f3f4f6', verticalAlign: 'middle' },
  row:            {},
  centerCell:     { padding: '2.5rem', textAlign: 'center', color: '#9ca3af', fontSize: '0.95rem' },
  badge:          { padding: '0.2rem 0.65rem', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, display: 'inline-block', whiteSpace: 'nowrap' },
  viewBtn:        { padding: '0.28rem 0.6rem', marginRight: '0.3rem', backgroundColor: '#f3f4f6', color: '#374151', border: '1px solid #d1d5db', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 },
  issueBtn:       { padding: '0.28rem 0.6rem', marginRight: '0.3rem', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 },
  editBtn:        { padding: '0.28rem 0.6rem', marginRight: '0.3rem', backgroundColor: '#f3f4f6', color: '#374151', border: '1px solid #d1d5db', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 },
  applyBtn:       { padding: '0.28rem 0.6rem', backgroundColor: '#f0fdfa', color: '#0D9488', border: '1px solid #99f6e4', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 },
  toast:          { position: 'fixed', bottom: '1.5rem', left: '50%', transform: 'translateX(-50%)', backgroundColor: '#1B3A4B', color: '#fff', padding: '0.75rem 1.5rem', borderRadius: 8, fontSize: '0.9rem', fontWeight: 500, boxShadow: '0 4px 16px rgba(0,0,0,0.2)', zIndex: 2000, whiteSpace: 'nowrap' },
  overlay:        { position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modal:          { backgroundColor: '#fff', borderRadius: 10, padding: '2rem', maxWidth: 460, width: '90%', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' },
  modalHeader:    { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' },
  modalTitle:     { margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#111827' },
  detailGrid:     { borderTop: '1px solid #f3f4f6' },
  modalBody:      { margin: '0 0 1.25rem', color: '#4b5563', fontSize: '0.95rem', lineHeight: 1.6 },
  modalActions:   { display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' },
  cancelBtn:      { padding: '0.55rem 1.1rem', backgroundColor: '#fff', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', fontWeight: 500, color: '#374151', fontSize: '0.9rem' },
  applyConfirmBtn:{ padding: '0.55rem 1.2rem', backgroundColor: '#0D9488', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' },
};
