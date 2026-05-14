import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../api';

const STATUS_BADGE = {
  PAID:          { bg: '#d1fae5', color: '#065f46' },
  SENT:          { bg: '#dbeafe', color: '#1e40af' },
  DRAFT:         { bg: '#f3f4f6', color: '#374151' },
  OVERDUE:       { bg: '#fee2e2', color: '#991b1b' },
  PARTIALLY_PAID:{ bg: '#ffedd5', color: '#9a3412' },
};
const STATUS_LABEL = { PAID:'Paid', SENT:'Sent', DRAFT:'Draft', OVERDUE:'Overdue', PARTIALLY_PAID:'Partially Paid' };

const fmtAmt = (n) =>
  'S$' + Number(n || 0).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const yy = String(dt.getUTCFullYear()).slice(2);
  return `${dd}/${mm}/${yy}`;
};

export default function InvoiceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [inv, setInv]       = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState('');

  useEffect(() => {
    api.get(`/api/invoices/${id}`)
      .then(r => setInv(r.data.data))
      .catch(() => setError('Invoice not found'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <Navbar />
      <div style={{ textAlign: 'center', marginTop: '4rem', color: '#6b7280' }}>Loading…</div>
    </div>
  );

  if (error || !inv) return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <Navbar />
      <div style={{ textAlign: 'center', marginTop: '4rem', color: '#dc2626' }}>{error || 'Invoice not found'}</div>
    </div>
  );

  const c = inv.Customer || {};
  const items = inv.InvoiceItems || [];
  const outstanding = parseFloat(inv.total) - parseFloat(inv.amountPaid);
  const badge = STATUS_BADGE[inv.status] || STATUS_BADGE.DRAFT;

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <Navbar />
      <div style={styles.container} id="invoice-print-area">

        {/* Top bar */}
        <div style={styles.topBar}>
          <div>
            <h2 style={styles.invNum}>{inv.invoiceNumber}</h2>
            <span style={{ ...styles.badge, ...badge }}>{STATUS_LABEL[inv.status]}</span>
          </div>
          <div style={styles.actions}>
            <button style={styles.backBtn} onClick={() => navigate('/invoices')}>← Back</button>
            {inv.status !== 'PAID' && (
              <button style={styles.editBtn} onClick={() => navigate(`/invoices/edit/${inv.id}`)}>Edit</button>
            )}
            <button style={styles.printBtn} onClick={() => window.print()}>Print</button>
          </div>
        </div>

        <div style={styles.card}>
          {/* Customer + dates */}
          <div style={styles.grid2}>
            <div>
              <p style={styles.sectionLabel}>Bill To</p>
              <p style={styles.custName}>{c.companyName}</p>
              {c.contactPerson && <p style={styles.custLine}>{c.contactPerson}</p>}
              {c.email         && <p style={styles.custLine}>{c.email}</p>}
              {c.phone         && <p style={styles.custLine}>{c.phone}</p>}
              {c.address       && <p style={styles.custLine}>{c.address}</p>}
              {c.postalCode    && <p style={styles.custLine}>Singapore {c.postalCode}</p>}
            </div>
            <div style={{ textAlign: 'right' }}>
              <InfoRow label="Invoice Date"   value={fmtDate(inv.invoiceDate)} />
              <InfoRow label="Due Date"       value={fmtDate(inv.dueDate)} />
            </div>
          </div>

          {/* Line items */}
          <table style={styles.table}>
            <thead>
              <tr>
                {['#', 'Description', 'Qty', 'Unit Price', 'Amount'].map(h => (
                  <th key={h} style={styles.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={it.id}>
                  <td style={styles.td}>{i + 1}</td>
                  <td style={styles.td}>{it.description}</td>
                  <td style={styles.td}>{it.quantity}</td>
                  <td style={styles.td}>{fmtAmt(it.unitPrice)}</td>
                  <td style={{ ...styles.td, textAlign: 'right', fontWeight: 600 }}>{fmtAmt(it.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Totals */}
          <div style={styles.totalsWrap}>
            <div style={styles.totalsBox}>
              <TotalRow label="Subtotal"         value={fmtAmt(inv.subtotal)} />
              <TotalRow label="GST (9%)"         value={fmtAmt(inv.gstAmount)} />
              <TotalRow label="Total"            value={fmtAmt(inv.total)} bold />
              <TotalRow label="Amount Paid"      value={fmtAmt(inv.amountPaid)} />
              <TotalRow
                label="Outstanding Balance"
                value={fmtAmt(outstanding)}
                bold
                color={outstanding > 0 ? '#dc2626' : '#059669'}
              />
            </div>
          </div>

          {/* Notes */}
          {inv.notes && (
            <div style={styles.notesBox}>
              <p style={styles.sectionLabel}>Notes</p>
              <p style={{ margin: 0, color: '#4b5563', fontSize: '0.9rem', whiteSpace: 'pre-wrap' }}>{inv.notes}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div style={{ marginBottom: '0.5rem' }}>
      <span style={{ fontSize: '0.8rem', color: '#9ca3af', marginRight: '0.5rem' }}>{label}</span>
      <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#111827' }}>{value}</span>
    </div>
  );
}

function TotalRow({ label, value, bold, color }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderTop: bold ? '2px solid #e5e7eb' : 'none', marginTop: bold ? '0.25rem' : 0 }}>
      <span style={{ fontSize: '0.9rem', color: bold ? '#111827' : '#6b7280', fontWeight: bold ? 700 : 400 }}>{label}</span>
      <span style={{ fontSize: '0.9rem', fontWeight: bold ? 700 : 500, color: color || '#111827' }}>{value}</span>
    </div>
  );
}

const styles = {
  container:    { maxWidth: 860, margin: '0 auto', padding: '2rem 1.5rem' },
  topBar:       { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' },
  invNum:       { margin: '0 0 0.4rem', fontSize: '1.5rem', fontWeight: 700, color: '#111827' },
  badge:        { padding: '0.25rem 0.75rem', borderRadius: 12, fontSize: '0.8rem', fontWeight: 600 },
  actions:      { display: 'flex', gap: '0.6rem' },
  backBtn:      { padding: '0.5rem 1rem', backgroundColor: '#fff', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', color: '#374151', fontWeight: 500, fontSize: '0.875rem' },
  editBtn:      { padding: '0.5rem 1rem', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 6, cursor: 'pointer', color: '#2563eb', fontWeight: 600, fontSize: '0.875rem' },
  printBtn:     { padding: '0.5rem 1rem', backgroundColor: '#f3f4f6', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', color: '#374151', fontWeight: 500, fontSize: '0.875rem' },
  card:         { backgroundColor: '#fff', borderRadius: 8, padding: '2rem', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' },
  grid2:        { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '2rem' },
  sectionLabel: { margin: '0 0 0.4rem', fontSize: '0.75rem', fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.05em' },
  custName:     { margin: '0 0 0.25rem', fontWeight: 700, fontSize: '1rem', color: '#111827' },
  custLine:     { margin: '0 0 0.2rem', fontSize: '0.875rem', color: '#4b5563' },
  table:        { width: '100%', borderCollapse: 'collapse', marginBottom: '1rem' },
  th:           { textAlign: 'left', padding: '0.65rem 0.75rem', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', backgroundColor: '#f9fafb', borderBottom: '2px solid #e5e7eb', textTransform: 'uppercase' },
  td:           { padding: '0.75rem', fontSize: '0.875rem', color: '#374151', borderBottom: '1px solid #f3f4f6' },
  totalsWrap:   { display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' },
  totalsBox:    { width: 300, borderTop: '1px solid #e5e7eb', paddingTop: '0.5rem' },
  notesBox:     { marginTop: '1.5rem', padding: '1rem', backgroundColor: '#f9fafb', borderRadius: 6 },
};
