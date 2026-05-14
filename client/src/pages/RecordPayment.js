import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../api';

const METHODS = [
  { value: 'BANK_TRANSFER',       label: 'Bank Transfer' },
  { value: 'CHEQUE',              label: 'Cheque' },
  { value: 'GIRO',                label: 'GIRO' },
  { value: 'TELEGRAPHIC_TRANSFER',label: 'Telegraphic Transfer' },
];

const METHOD_LABEL = Object.fromEntries(METHODS.map(m => [m.value, m.label]));

const today = () => new Date().toISOString().slice(0, 10);

const fmtAmt = (n) =>
  'S$' + Number(n || 0).toLocaleString('en-SG', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtDate = (d) => {
  if (!d) return '—';
  const dt = new Date(d);
  return `${String(dt.getUTCDate()).padStart(2,'0')}/${String(dt.getUTCMonth()+1).padStart(2,'0')}/${String(dt.getUTCFullYear()).slice(2)}`;
};

export default function RecordPayment() {
  const navigate = useNavigate();

  // Form state
  const [invoiceId,       setInvoiceId]       = useState('');
  const [paymentDate,     setPaymentDate]     = useState(today());
  const [amount,          setAmount]          = useState('');
  const [method,          setMethod]          = useState('BANK_TRANSFER');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [notes,           setNotes]           = useState('');

  // Data
  const [openInvoices,  setOpenInvoices]  = useState([]);
  const [recentPayments,setRecentPayments]= useState([]);
  const [saving,        setSaving]        = useState(false);
  const [error,         setError]         = useState('');
  const [success,       setSuccess]       = useState('');

  const loadData = useCallback(() => {
    // Invoices eligible for payment
    Promise.all([
      api.get('/api/invoices', { params: { limit: 200 } }),
      api.get('/api/payments', { params: { limit: 6 } }),
    ]).then(([invRes, payRes]) => {
      const eligible = invRes.data.data.invoices.filter(i =>
        ['SENT', 'OVERDUE', 'PARTIALLY_PAID'].includes(i.status)
      );
      setOpenInvoices(eligible);
      setRecentPayments(payRes.data.data.payments);
    }).catch(() => {});
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // Auto-fill amount with outstanding balance when invoice is selected
  useEffect(() => {
    if (!invoiceId) return;
    const inv = openInvoices.find(i => String(i.id) === String(invoiceId));
    if (inv) {
      const outstanding = parseFloat(inv.total) - parseFloat(inv.amountPaid);
      setAmount(outstanding.toFixed(2));
    }
  }, [invoiceId, openInvoices]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSaving(true);
    try {
      const res = await api.post('/api/payments', {
        invoiceId: parseInt(invoiceId),
        paymentDate,
        amount:          parseFloat(amount),
        method,
        referenceNumber: referenceNumber || undefined,
        notes:           notes || undefined,
      });
      const { invoiceStatus } = res.data.data;
      setSuccess(`Payment recorded. Invoice status updated to ${invoiceStatus}.`);
      // Reset form
      setInvoiceId(''); setAmount(''); setReferenceNumber(''); setNotes('');
      setPaymentDate(today());
      loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <Navbar />
      <div style={styles.container}>
        <div style={styles.headerRow}>
          <h2 style={styles.title}>Record Payment</h2>
          <button style={styles.historyBtn} onClick={() => navigate('/payments/history')}>
            Payment History →
          </button>
        </div>

        {/* Form */}
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Record New Payment</h3>

          {error   && <div style={styles.errBanner}>{error}</div>}
          {success && <div style={styles.successBanner}>{success}</div>}

          <form onSubmit={handleSubmit}>
            <div style={styles.grid2}>
              <div style={styles.field}>
                <label style={styles.label}>Invoice <span style={styles.req}>*</span></label>
                <select style={styles.select} value={invoiceId} onChange={e => setInvoiceId(e.target.value)} required>
                  <option value="">— Select invoice —</option>
                  {openInvoices.map(inv => {
                    const outstanding = parseFloat(inv.total) - parseFloat(inv.amountPaid);
                    return (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} – {inv.Customer?.companyName} ({fmtAmt(outstanding)} outstanding)
                      </option>
                    );
                  })}
                </select>
                {openInvoices.length === 0 && (
                  <p style={styles.hint}>No open invoices. All invoices are paid or in DRAFT.</p>
                )}
              </div>

              <div style={styles.field}>
                <label style={styles.label}>Payment Date <span style={styles.req}>*</span></label>
                <input style={styles.input} type="date" value={paymentDate} onChange={e => setPaymentDate(e.target.value)} required />
              </div>

              <div style={styles.field}>
                <label style={styles.label}>Amount (S$) <span style={styles.req}>*</span></label>
                <input style={styles.input} type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" required />
              </div>

              <div style={styles.field}>
                <label style={styles.label}>Payment Method <span style={styles.req}>*</span></label>
                <select style={styles.select} value={method} onChange={e => setMethod(e.target.value)}>
                  {METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </div>

              <div style={styles.field}>
                <label style={styles.label}>Reference Number</label>
                <input style={styles.input} type="text" value={referenceNumber} onChange={e => setReferenceNumber(e.target.value)} placeholder="Cheque / transfer ref" />
              </div>

              <div style={styles.field}>
                <label style={styles.label}>Notes</label>
                <input style={styles.input} type="text" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional remarks" />
              </div>
            </div>

            <div style={styles.actions}>
              <button type="button" style={styles.cancelBtn} onClick={() => navigate('/invoices')}>Cancel</button>
              <button type="submit" style={styles.submitBtn} disabled={saving || !invoiceId}>
                {saving ? 'Recording…' : 'Record Payment'}
              </button>
            </div>
          </form>
        </div>

        {/* Recent payments */}
        <div style={styles.card}>
          <h3 style={styles.cardTitle}>Recent Payments</h3>
          <table style={styles.table}>
            <thead>
              <tr>
                {['Date','Invoice #','Customer','Amount','Method'].map(h => (
                  <th key={h} style={styles.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {recentPayments.length === 0 && (
                <tr><td colSpan={5} style={styles.centerCell}>No payments recorded yet.</td></tr>
              )}
              {recentPayments.map(p => (
                <tr key={p.id}>
                  <td style={styles.td}>{fmtDate(p.paymentDate)}</td>
                  <td style={{ ...styles.td, fontWeight: 600 }}>{p.Invoice?.invoiceNumber}</td>
                  <td style={styles.td}>{p.Invoice?.Customer?.companyName}</td>
                  <td style={{ ...styles.td, fontWeight: 600, color: '#059669' }}>{fmtAmt(p.amount)}</td>
                  <td style={styles.td}>{METHOD_LABEL[p.method] || p.method}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const styles = {
  container:     { maxWidth: 900, margin: '0 auto', padding: '2rem 1.5rem' },
  headerRow:     { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' },
  title:         { margin: 0, fontSize: '1.4rem', fontWeight: 700, color: '#111827' },
  historyBtn:    { padding: '0.5rem 1rem', backgroundColor: '#fff', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', color: '#374151', fontWeight: 500, fontSize: '0.875rem' },
  card:          { backgroundColor: '#fff', borderRadius: 8, padding: '1.75rem', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: '1.5rem' },
  cardTitle:     { margin: '0 0 1.25rem', fontSize: '1rem', fontWeight: 600, color: '#374151' },
  errBanner:     { backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 6, padding: '0.75rem 1rem', marginBottom: '1rem', fontSize: '0.9rem' },
  successBanner: { backgroundColor: '#f0fdf4', color: '#065f46', border: '1px solid #bbf7d0', borderRadius: 6, padding: '0.75rem 1rem', marginBottom: '1rem', fontSize: '0.9rem' },
  grid2:         { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 1.25rem' },
  field:         { marginBottom: '1rem' },
  label:         { display: 'block', marginBottom: '0.3rem', fontSize: '0.875rem', fontWeight: 500, color: '#374151' },
  req:           { color: '#dc2626' },
  hint:          { margin: '0.25rem 0 0', fontSize: '0.78rem', color: '#9ca3af' },
  input:         { width: '100%', padding: '0.55rem 0.75rem', border: '1px solid #d1d5db', borderRadius: 6, fontSize: '0.9rem', boxSizing: 'border-box' },
  select:        { width: '100%', padding: '0.55rem 0.75rem', border: '1px solid #d1d5db', borderRadius: 6, fontSize: '0.9rem', boxSizing: 'border-box', backgroundColor: '#fff' },
  actions:       { display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem', paddingTop: '1.25rem', borderTop: '1px solid #f3f4f6' },
  cancelBtn:     { padding: '0.6rem 1.2rem', backgroundColor: '#fff', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', color: '#374151', fontWeight: 500 },
  submitBtn:     { padding: '0.6rem 1.4rem', backgroundColor: '#059669', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' },
  table:         { width: '100%', borderCollapse: 'collapse' },
  th:            { textAlign: 'left', padding: '0.65rem 0.75rem', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', backgroundColor: '#f9fafb', borderBottom: '1px solid #e5e7eb', textTransform: 'uppercase' },
  td:            { padding: '0.75rem', fontSize: '0.875rem', color: '#374151', borderBottom: '1px solid #f3f4f6' },
  centerCell:    { padding: '2rem', textAlign: 'center', color: '#9ca3af', fontSize: '0.9rem' },
};
