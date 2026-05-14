import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

const STATUS_TABS = [
  { label: 'All',    value: '' },
  { label: 'Draft',  value: 'DRAFT' },
  { label: 'Issued', value: 'ISSUED' },
];

const STATUS_BADGE = {
  DRAFT:  { bg: '#f3f4f6', color: '#374151' },
  ISSUED: { bg: '#fef3c7', color: '#92400e' },
};

const STATUS_LABEL = { DRAFT: 'Draft', ISSUED: 'Issued' };

const fmtAmt = (n) =>
  'S$' + Number(n || 0).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  return `${String(dt.getUTCDate()).padStart(2,'0')}/${String(dt.getUTCMonth()+1).padStart(2,'0')}/${String(dt.getUTCFullYear()).slice(2)}`;
};

export default function DebitNoteList() {
  const navigate = useNavigate();
  const [notes, setNotes]       = useState([]);
  const [status, setStatus]     = useState('');
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState('');
  const [issueTarget, setIssueTarget] = useState(null);
  const [issueMsg, setIssueMsg]       = useState('');
  const [issuing, setIssuing]         = useState(false);
  const [viewTarget, setViewTarget]   = useState(null);
  const [toast, setToast]             = useState('');

  const fetchNotes = useCallback(() => {
    setLoading(true);
    setError('');
    api.get('/api/debit-notes', { params: status ? { status } : {} })
      .then(r => setNotes(r.data.data))
      .catch(() => setError('Failed to load debit notes'))
      .finally(() => setLoading(false));
  }, [status]);

  useEffect(() => { fetchNotes(); }, [fetchNotes]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const openIssue  = (dn) => { setIssueTarget(dn); setIssueMsg(''); };
  const closeIssue = () => { setIssueTarget(null); setIssueMsg(''); };

  const confirmIssue = async () => {
    setIssuing(true);
    try {
      const r = await api.put(`/api/debit-notes/${issueTarget.id}/issue`);
      const d = r.data.data;
      closeIssue();
      const invMsg = d.invoice
        ? ` Invoice ${d.invoice.invoiceNumber} outstanding increased to ${fmtAmt(d.invoice.newOutstanding)}.`
        : '';
      showToast(`${d.dnNumber} issued. ${fmtAmt(d.amountAdded)} added to customer balance.${invMsg}`);
      fetchNotes();
    } catch (err) {
      setIssueMsg(err.response?.data?.message || 'Failed to issue debit note');
    } finally {
      setIssuing(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <div style={styles.container}>

        <div style={styles.headerRow}>
          <h2 style={styles.title}>Debit Note Management</h2>
          <button style={styles.addBtn} onClick={() => navigate('/debit-notes/new')}>
            + New Debit Note
          </button>
        </div>

        {/* Info banner */}
        <div style={styles.infoBanner}>
          <span style={styles.infoIcon}>ℹ</span>
          Debit Notes increase the customer outstanding balance. Issuing a debit note linked to an invoice
          will add the amount to that invoice's total.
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
                {['DN #','Customer','Linked Invoice','Date','Amount','Reason','Status','Actions'].map(h => (
                  <th key={h} style={styles.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={8} style={styles.centerCell}>Loading…</td></tr>}
              {!loading && notes.length === 0 && (
                <tr><td colSpan={8} style={styles.centerCell}>No debit notes found.</td></tr>
              )}
              {!loading && notes.map(dn => (
                <tr key={dn.id} style={styles.row}>
                  <td style={{ ...styles.td, fontWeight: 600, color: '#111827' }}>{dn.dnNumber}</td>
                  <td style={styles.td}>{dn.Customer?.companyName || '—'}</td>
                  <td style={styles.td}>{dn.Invoice?.invoiceNumber || <span style={{ color: '#9ca3af' }}>None</span>}</td>
                  <td style={styles.td}>{fmtDate(dn.dnDate)}</td>
                  <td style={{ ...styles.td, fontWeight: 600 }}>{fmtAmt(dn.total)}</td>
                  <td style={{ ...styles.td, maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {dn.reason || <span style={{ color: '#9ca3af' }}>—</span>}
                  </td>
                  <td style={styles.td}>
                    <span style={{ ...styles.badge, ...STATUS_BADGE[dn.status] }}>
                      {STATUS_LABEL[dn.status] || dn.status}
                    </span>
                  </td>
                  <td style={styles.td}>
                    <button style={styles.viewBtn} onClick={() => setViewTarget(dn)}>View</button>
                    {dn.status === 'DRAFT' && (
                      <>
                        <button style={styles.issueBtn} onClick={() => openIssue(dn)}>Issue</button>
                        <button style={styles.editBtn}  onClick={() => navigate(`/debit-notes/edit/${dn.id}`)}>Edit</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Bottom note */}
        <p style={styles.footerNote}>
          Debit Notes increase the customer outstanding balance. Once issued, a debit note cannot be edited.
        </p>
      </div>

      {/* Toast */}
      {toast && <div style={styles.toast}>{toast}</div>}

      {/* View modal */}
      {viewTarget && (
        <div style={styles.overlay} onClick={() => setViewTarget(null)}>
          <div style={styles.modal} onClick={e => e.stopPropagation()}>
            <div style={styles.modalHeader}>
              <h3 style={styles.modalTitle}>{viewTarget.dnNumber}</h3>
              <span style={{ ...styles.badge, ...STATUS_BADGE[viewTarget.status] }}>
                {STATUS_LABEL[viewTarget.status]}
              </span>
            </div>
            <div style={styles.detailGrid}>
              <DetailRow label="Customer"       value={viewTarget.Customer?.companyName || '—'} />
              <DetailRow label="Linked Invoice" value={viewTarget.Invoice?.invoiceNumber || 'None'} />
              <DetailRow label="Date"           value={fmtDate(viewTarget.dnDate)} />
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

      {/* Issue confirmation modal */}
      {issueTarget && (
        <div style={styles.overlay}>
          <div style={styles.modal}>
            <h3 style={styles.modalTitle}>Issue Debit Note</h3>
            <p style={styles.modalBody}>
              Issue <strong>{issueTarget.dnNumber}</strong> for <strong>{fmtAmt(issueTarget.total)}</strong>?
              {issueTarget.Invoice?.invoiceNumber && (
                <>
                  <br />
                  <span style={{ fontSize: '0.875rem', color: '#6b7280', display: 'block', marginTop: '0.4rem' }}>
                    This will add {fmtAmt(issueTarget.total)} to invoice{' '}
                    <strong>{issueTarget.Invoice.invoiceNumber}</strong>, increasing its outstanding balance.
                  </span>
                </>
              )}
              {!issueTarget.invoiceId && (
                <span style={{ fontSize: '0.875rem', color: '#6b7280', display: 'block', marginTop: '0.4rem' }}>
                  No invoice linked — the debit will be recorded as a standalone charge.
                </span>
              )}
              <span style={{ fontSize: '0.82rem', color: '#9ca3af', display: 'block', marginTop: '0.4rem' }}>
                Issued debit notes cannot be edited.
              </span>
            </p>
            {issueMsg && (
              <p style={{ color: '#dc2626', fontSize: '0.875rem', margin: '0 0 0.75rem' }}>{issueMsg}</p>
            )}
            <div style={styles.modalActions}>
              <button style={styles.cancelBtn} onClick={closeIssue} disabled={issuing}>Cancel</button>
              <button style={styles.issueConfirmBtn} onClick={confirmIssue} disabled={issuing}>
                {issuing ? 'Issuing…' : 'Issue Debit Note'}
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
  container:       { maxWidth: 1300, margin: '0 auto', padding: '2rem 1.5rem' },
  headerRow:       { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' },
  title:           { margin: 0, fontSize: '1.4rem', fontWeight: 700, color: '#111827' },
  addBtn:          { padding: '0.6rem 1.2rem', backgroundColor: '#d97706', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' },
  infoBanner:      { display: 'flex', alignItems: 'flex-start', gap: '0.6rem', backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: 6, padding: '0.7rem 1rem', marginBottom: '1.25rem', fontSize: '0.875rem', color: '#92400e', lineHeight: 1.5 },
  infoIcon:        { fontStyle: 'normal', fontWeight: 700, fontSize: '1rem', flexShrink: 0, marginTop: '0.05rem' },
  tabs:            { display: 'flex', gap: '0.25rem', marginBottom: '1.25rem', borderBottom: '2px solid #e5e7eb' },
  tab:             { padding: '0.55rem 1.1rem', border: 'none', borderBottom: '2px solid transparent', marginBottom: '-2px', backgroundColor: 'transparent', cursor: 'pointer', fontSize: '0.9rem', fontWeight: 500, color: '#6b7280', borderRadius: '4px 4px 0 0' },
  activeTab:       { color: '#d97706', borderBottomColor: '#d97706', backgroundColor: '#fffbeb' },
  tableWrap:       { backgroundColor: '#fff', borderRadius: 8, boxShadow: '0 1px 4px rgba(0,0,0,0.08)', overflow: 'auto' },
  table:           { width: '100%', borderCollapse: 'collapse', minWidth: 900 },
  th:              { textAlign: 'left', padding: '0.75rem 0.85rem', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb', textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap' },
  td:              { padding: '0.8rem 0.85rem', fontSize: '0.875rem', color: '#374151', borderBottom: '1px solid #f3f4f6', verticalAlign: 'middle' },
  row:             {},
  centerCell:      { padding: '2.5rem', textAlign: 'center', color: '#9ca3af', fontSize: '0.95rem' },
  badge:           { padding: '0.2rem 0.65rem', borderRadius: 12, fontSize: '0.75rem', fontWeight: 600, display: 'inline-block', whiteSpace: 'nowrap' },
  viewBtn:         { padding: '0.28rem 0.6rem', marginRight: '0.3rem', backgroundColor: '#f3f4f6', color: '#374151', border: '1px solid #d1d5db', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 },
  issueBtn:        { padding: '0.28rem 0.6rem', marginRight: '0.3rem', backgroundColor: '#fffbeb', color: '#d97706', border: '1px solid #fde68a', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 },
  editBtn:         { padding: '0.28rem 0.6rem', backgroundColor: '#f3f4f6', color: '#374151', border: '1px solid #d1d5db', borderRadius: 4, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 600 },
  footerNote:      { marginTop: '1rem', fontSize: '0.82rem', color: '#9ca3af', textAlign: 'right' },
  toast:           { position: 'fixed', bottom: '1.5rem', left: '50%', transform: 'translateX(-50%)', backgroundColor: '#1B3A4B', color: '#fff', padding: '0.75rem 1.5rem', borderRadius: 8, fontSize: '0.875rem', fontWeight: 500, boxShadow: '0 4px 16px rgba(0,0,0,0.2)', zIndex: 2000, maxWidth: '90vw', textAlign: 'center' },
  overlay:         { position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  modal:           { backgroundColor: '#fff', borderRadius: 10, padding: '2rem', maxWidth: 460, width: '90%', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' },
  modalHeader:     { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' },
  modalTitle:      { margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#111827' },
  detailGrid:      { borderTop: '1px solid #f3f4f6' },
  modalBody:       { margin: '0 0 1.25rem', color: '#4b5563', fontSize: '0.95rem', lineHeight: 1.6 },
  modalActions:    { display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' },
  cancelBtn:       { padding: '0.55rem 1.1rem', backgroundColor: '#fff', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', fontWeight: 500, color: '#374151', fontSize: '0.9rem' },
  issueConfirmBtn: { padding: '0.55rem 1.2rem', backgroundColor: '#d97706', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' },
};
