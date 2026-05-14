import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api';

const GST_RATE = 0.09;

const REASONS = [
  'Defective goods',
  'Pricing error',
  'Short shipment',
  'Service not rendered',
  'Other',
];

const newItem = () => ({ id: Date.now(), description: '', quantity: 1, unitPrice: '' });

const fmtAmt = (n) =>
  'S$' + Number(n || 0).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const today = () => new Date().toISOString().slice(0, 10);

export default function CreateCreditNote() {
  const navigate = useNavigate();
  const { id }   = useParams();
  const isEdit   = Boolean(id);

  const [cnNumber, setCnNumber]       = useState('…');
  const [customers, setCustomers]     = useState([]);
  const [customerId, setCustomerId]   = useState('');
  const [invoices, setInvoices]       = useState([]);
  const [invoiceId, setInvoiceId]     = useState('');
  const [cnDate, setCnDate]           = useState(today());
  const [reason, setReason]           = useState('');
  const [notes, setNotes]             = useState('');
  const [items, setItems]             = useState([newItem()]);
  const [saving, setSaving]           = useState(false);
  const [loading, setLoading]         = useState(isEdit);
  const [error, setError]             = useState('');

  // Computed totals
  const subtotal  = items.reduce((s, it) => s + (parseFloat(it.quantity) || 0) * (parseFloat(it.unitPrice) || 0), 0);
  const gstAmount = Math.round(subtotal * GST_RATE * 100) / 100;
  const total     = Math.round((subtotal + gstAmount) * 100) / 100;

  // Load customers + CN number on mount
  useEffect(() => {
    api.get('/api/customers', { params: { limit: 200 } })
      .then(r => setCustomers(r.data.data.customers))
      .catch(() => {});

    if (isEdit) {
      api.get(`/api/credit-notes/${id}`)
        .then(r => {
          const cn = r.data.data;
          setCnNumber(cn.cnNumber);
          setCustomerId(String(cn.customerId));
          setInvoiceId(cn.invoiceId ? String(cn.invoiceId) : '');
          setCnDate(cn.cnDate);
          setReason(cn.reason || '');
          setNotes(cn.notes || '');
          // Pre-populate items with the existing subtotal as a single line
          setItems([{ id: Date.now(), description: 'Credit adjustment', quantity: 1, unitPrice: String(cn.subtotal) }]);
        })
        .catch(() => setError('Failed to load credit note'))
        .finally(() => setLoading(false));
    } else {
      api.get('/api/credit-notes/next-number')
        .then(r => setCnNumber(r.data.cnNumber))
        .catch(() => {});
    }
  }, [id, isEdit]);

  // Fetch invoices when customer changes
  useEffect(() => {
    if (!customerId) { setInvoices([]); setInvoiceId(''); return; }
    api.get('/api/invoices', { params: { customerId, limit: 200 } })
      .then(r => {
        setInvoices(r.data.data.invoices || []);
        // Clear invoice selection if it doesn't belong to this customer
        setInvoiceId(prev => {
          const valid = r.data.data.invoices?.some(inv => String(inv.id) === prev);
          return valid ? prev : '';
        });
      })
      .catch(() => setInvoices([]));
  }, [customerId]);

  const updateItem = (itemId, field, val) =>
    setItems(prev => prev.map(it => it.id === itemId ? { ...it, [field]: val } : it));
  const addItem    = () => setItems(prev => [...prev, newItem()]);
  const removeItem = (itemId) => setItems(prev => prev.filter(it => it.id !== itemId));

  const submit = async (status) => {
    setError('');
    if (!customerId) { setError('Please select a customer'); return; }
    if (subtotal <= 0) { setError('Credit amount must be greater than 0 — add at least one line item'); return; }

    setSaving(true);
    try {
      const payload = { customerId: parseInt(customerId), invoiceId: invoiceId ? parseInt(invoiceId) : null, cnDate, subtotal, reason, notes, status };
      if (isEdit) {
        await api.put(`/api/credit-notes/${id}`, payload);
      } else {
        await api.post('/api/credit-notes', payload);
      }
      navigate('/credit-notes');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save credit note');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <div style={{ textAlign: 'center', marginTop: '4rem', color: '#6b7280' }}>Loading…</div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <div style={styles.container}>

        <div style={styles.headerRow}>
          <h2 style={styles.title}>{isEdit ? 'Edit Credit Note' : 'New Credit Note'}</h2>
          <span style={styles.cnNum}>{cnNumber}</span>
        </div>

        {error && <div style={styles.errBanner}>{error}</div>}

        <div style={styles.card}>
          {/* Header fields */}
          <div style={styles.grid3}>
            <div style={styles.field}>
              <label style={styles.label}>Customer <span style={styles.req}>*</span></label>
              <select
                style={styles.select}
                value={customerId}
                onChange={e => setCustomerId(e.target.value)}
                disabled={isEdit}
              >
                <option value="">— Select customer —</option>
                {customers.map(c => <option key={c.id} value={c.id}>{c.companyName}</option>)}
              </select>
            </div>

            <div style={styles.field}>
              <label style={styles.label}>Linked Invoice (optional)</label>
              <select
                style={styles.select}
                value={invoiceId}
                onChange={e => setInvoiceId(e.target.value)}
                disabled={!customerId}
              >
                <option value="">— None —</option>
                {invoices.map(inv => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber} — {inv.Customer?.companyName || ''} (S${Number(inv.total).toFixed(2)})
                  </option>
                ))}
              </select>
            </div>

            <div style={styles.field}>
              <label style={styles.label}>Credit Note Date <span style={styles.req}>*</span></label>
              <input style={styles.input} type="date" value={cnDate} onChange={e => setCnDate(e.target.value)} />
            </div>
          </div>

          <div style={styles.field}>
            <label style={styles.label}>Reason <span style={styles.req}>*</span></label>
            <select style={{ ...styles.select, maxWidth: 360 }} value={reason} onChange={e => setReason(e.target.value)}>
              <option value="">— Select reason —</option>
              {REASONS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>

          {/* Credit items */}
          <h3 style={styles.sectionTitle}>Credit Items</h3>
          <table style={styles.table}>
            <thead>
              <tr>
                {['#', 'Description', 'Qty', 'Unit Price (S$)', 'Amount (S$)', ''].map(h => (
                  <th key={h} style={styles.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((it, idx) => {
                const amt = (parseFloat(it.quantity) || 0) * (parseFloat(it.unitPrice) || 0);
                return (
                  <tr key={it.id}>
                    <td style={styles.td}>{idx + 1}</td>
                    <td style={{ ...styles.td, width: '40%' }}>
                      <input
                        style={styles.lineInput}
                        value={it.description}
                        onChange={e => updateItem(it.id, 'description', e.target.value)}
                        placeholder="Description of credit item"
                      />
                    </td>
                    <td style={styles.td}>
                      <input
                        style={{ ...styles.lineInput, width: 60, textAlign: 'right' }}
                        type="number" min="1" value={it.quantity}
                        onChange={e => updateItem(it.id, 'quantity', e.target.value)}
                      />
                    </td>
                    <td style={styles.td}>
                      <input
                        style={{ ...styles.lineInput, width: 100, textAlign: 'right' }}
                        type="number" min="0" step="0.01" value={it.unitPrice}
                        onChange={e => updateItem(it.id, 'unitPrice', e.target.value)}
                        placeholder="0.00"
                      />
                    </td>
                    <td style={{ ...styles.td, textAlign: 'right', fontWeight: 600 }}>
                      {fmtAmt(amt)}
                    </td>
                    <td style={styles.td}>
                      {items.length > 1 && (
                        <button style={styles.removeBtn} onClick={() => removeItem(it.id)} title="Remove">✕</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <button style={styles.addLineBtn} onClick={addItem}>+ Add Line Item</button>

          {/* Totals */}
          <div style={styles.totalsWrap}>
            <div style={styles.totalsBox}>
              <TotalRow label="Credit Subtotal" value={fmtAmt(subtotal)} />
              <TotalRow label="GST (9%)"        value={fmtAmt(gstAmount)} />
              <TotalRow label="Credit Total"    value={fmtAmt(total)} bold />
            </div>
          </div>

          {/* Notes */}
          <div style={{ marginTop: '1.25rem' }}>
            <label style={styles.label}>Notes (optional)</label>
            <textarea
              style={styles.textarea}
              rows={3}
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Additional remarks…"
            />
          </div>

          {/* Actions */}
          <div style={styles.actions}>
            <button style={styles.cancelBtn} onClick={() => navigate('/credit-notes')} disabled={saving}>
              Cancel
            </button>
            <button style={styles.draftBtn} onClick={() => submit('DRAFT')} disabled={saving}>
              {saving ? 'Saving…' : 'Save Draft'}
            </button>
            {!isEdit && (
              <button style={styles.issueBtn} onClick={() => submit('APPROVED')} disabled={saving}>
                {saving ? 'Saving…' : 'Issue Credit Note'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function TotalRow({ label, value, bold }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0', borderTop: bold ? '2px solid #e5e7eb' : 'none', marginTop: bold ? '0.25rem' : 0 }}>
      <span style={{ fontSize: '0.9rem', color: bold ? '#111827' : '#6b7280', fontWeight: bold ? 700 : 400 }}>{label}</span>
      <span style={{ fontSize: '0.9rem', fontWeight: bold ? 700 : 500, color: bold ? '#0D9488' : '#111827' }}>{value}</span>
    </div>
  );
}

const styles = {
  container:    { maxWidth: 960, margin: '0 auto', padding: '2rem 1.5rem' },
  headerRow:    { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' },
  title:        { margin: 0, fontSize: '1.4rem', fontWeight: 700, color: '#111827' },
  cnNum:        { fontSize: '1rem', fontWeight: 600, color: '#0D9488', backgroundColor: '#f0fdfa', padding: '0.4rem 0.9rem', borderRadius: 6, border: '1px solid #99f6e4' },
  errBanner:    { backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 6, padding: '0.75rem 1rem', marginBottom: '1rem', fontSize: '0.9rem' },
  card:         { backgroundColor: '#fff', borderRadius: 8, padding: '1.75rem', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' },
  grid3:        { display: 'grid', gridTemplateColumns: '2fr 2fr 1fr', gap: '0 1.25rem', marginBottom: '0.5rem' },
  field:        { marginBottom: '1rem' },
  label:        { display: 'block', marginBottom: '0.3rem', fontSize: '0.875rem', fontWeight: 500, color: '#374151' },
  req:          { color: '#dc2626' },
  input:        { width: '100%', padding: '0.55rem 0.75rem', border: '1px solid #d1d5db', borderRadius: 6, fontSize: '0.9rem', boxSizing: 'border-box' },
  select:       { width: '100%', padding: '0.55rem 0.75rem', border: '1px solid #d1d5db', borderRadius: 6, fontSize: '0.9rem', boxSizing: 'border-box', backgroundColor: '#fff' },
  sectionTitle: { margin: '0.5rem 0 0.75rem', fontSize: '0.95rem', fontWeight: 600, color: '#374151' },
  table:        { width: '100%', borderCollapse: 'collapse' },
  th:           { textAlign: 'left', padding: '0.6rem 0.5rem', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', borderBottom: '1px solid #e5e7eb', textTransform: 'uppercase' },
  td:           { padding: '0.5rem', borderBottom: '1px solid #f3f4f6', verticalAlign: 'middle' },
  lineInput:    { padding: '0.45rem 0.5rem', border: '1px solid #d1d5db', borderRadius: 4, fontSize: '0.875rem', width: '100%', boxSizing: 'border-box' },
  removeBtn:    { background: 'none', border: 'none', color: '#9ca3af', cursor: 'pointer', fontSize: '1rem', padding: '0.2rem 0.4rem', borderRadius: 4 },
  addLineBtn:   { marginTop: '0.75rem', padding: '0.4rem 0.9rem', backgroundColor: '#f3f4f6', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', fontSize: '0.875rem', color: '#374151', fontWeight: 500 },
  totalsWrap:   { display: 'flex', justifyContent: 'flex-end', marginTop: '1.25rem' },
  totalsBox:    { width: 280, borderTop: '1px solid #e5e7eb', paddingTop: '0.5rem' },
  textarea:     { width: '100%', padding: '0.55rem 0.75rem', border: '1px solid #d1d5db', borderRadius: 6, fontSize: '0.9rem', boxSizing: 'border-box', resize: 'vertical' },
  actions:      { display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.75rem', paddingTop: '1.25rem', borderTop: '1px solid #f3f4f6' },
  cancelBtn:    { padding: '0.6rem 1.2rem', backgroundColor: '#fff', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', color: '#374151', fontWeight: 500 },
  draftBtn:     { padding: '0.6rem 1.2rem', backgroundColor: '#f3f4f6', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', color: '#374151', fontWeight: 600 },
  issueBtn:     { padding: '0.6rem 1.4rem', backgroundColor: '#0D9488', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 },
};
