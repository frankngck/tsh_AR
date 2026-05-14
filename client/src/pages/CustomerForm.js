import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import api from '../api';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EMPTY = { companyName: '', contactPerson: '', email: '', phone: '', address: '', postalCode: '', creditLimit: '', paymentTerms: '30' };

function validateForm(f) {
  const errs = {};
  if (!f.companyName.trim())   errs.companyName   = 'Company name is required';
  if (!f.contactPerson.trim()) errs.contactPerson = 'Contact person is required';
  if (!f.email.trim())         errs.email         = 'Email is required';
  else if (!EMAIL_RE.test(f.email.trim())) errs.email = 'Email address is invalid';
  return errs;
}

export default function CustomerForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = Boolean(id);

  const [form, setForm]       = useState(EMPTY);
  const [errors, setErrors]   = useState({});
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving]   = useState(false);
  const [serverErr, setServerErr] = useState('');

  useEffect(() => {
    if (!isEdit) return;
    api.get(`/api/customers/${id}`)
      .then(res => {
        const d = res.data.data;
        setForm({
          companyName:   d.companyName   || '',
          contactPerson: d.contactPerson || '',
          email:         d.email         || '',
          phone:         d.phone         || '',
          address:       d.address       || '',
          postalCode:    d.postalCode    || '',
          creditLimit:   d.creditLimit   != null ? String(d.creditLimit) : '',
          paymentTerms:  d.paymentTerms  != null ? String(d.paymentTerms) : '30',
        });
      })
      .catch(() => setServerErr('Failed to load customer'))
      .finally(() => setLoading(false));
  }, [id, isEdit]);

  const set = (field) => (e) => setForm(f => ({ ...f, [field]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errs = validateForm(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});
    setSaving(true);
    setServerErr('');
    try {
      if (isEdit) {
        await api.put(`/api/customers/${id}`, form);
      } else {
        await api.post('/api/customers', form);
      }
      navigate('/customers');
    } catch (err) {
      setServerErr(err.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <Navbar />
      <div style={{ textAlign: 'center', marginTop: '4rem', color: '#6b7280' }}>Loading…</div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
      <Navbar />
      <div style={styles.container}>
        <div style={styles.card}>
          <h2 style={styles.title}>{isEdit ? 'Edit Customer' : 'Add Customer'}</h2>

          {serverErr && <div style={styles.serverErr}>{serverErr}</div>}

          <form onSubmit={handleSubmit} noValidate>
            <div style={styles.grid}>
              <Field label="Company Name" required error={errors.companyName}>
                <input style={inp(errors.companyName)} value={form.companyName} onChange={set('companyName')} placeholder="Acme Pte Ltd" />
              </Field>
              <Field label="Contact Person" required error={errors.contactPerson}>
                <input style={inp(errors.contactPerson)} value={form.contactPerson} onChange={set('contactPerson')} placeholder="Jane Smith" />
              </Field>
              <Field label="Email" required error={errors.email}>
                <input style={inp(errors.email)} type="email" value={form.email} onChange={set('email')} placeholder="jane@acme.sg" />
              </Field>
              <Field label="Phone" error={errors.phone}>
                <input style={inp()} value={form.phone} onChange={set('phone')} placeholder="+65 6123 4567" />
              </Field>
              <Field label="Credit Limit (SGD)" error={errors.creditLimit} style={{ gridColumn: 'span 1' }}>
                <input style={inp()} type="number" min="0" step="0.01" value={form.creditLimit} onChange={set('creditLimit')} placeholder="0.00" />
              </Field>
              <Field label="Payment Terms (Days)" error={errors.paymentTerms}>
                <input style={inp()} type="number" min="1" value={form.paymentTerms} onChange={set('paymentTerms')} placeholder="30" />
              </Field>
            </div>

            <Field label="Address" error={errors.address}>
              <input style={{ ...inp(), width: '100%', boxSizing: 'border-box' }} value={form.address} onChange={set('address')} placeholder="123 Orchard Road, #01-01" />
            </Field>
            <Field label="Postal Code" error={errors.postalCode} style={{ maxWidth: 200 }}>
              <input style={inp()} value={form.postalCode} onChange={set('postalCode')} placeholder="238859" maxLength={10} />
            </Field>

            <div style={styles.actions}>
              <button type="button" style={styles.cancelBtn} onClick={() => navigate('/customers')}>
                Cancel
              </button>
              <button type="submit" style={styles.submitBtn} disabled={saving}>
                {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Customer'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

function Field({ label, required, error, children, style }) {
  return (
    <div style={{ marginBottom: '1rem', ...style }}>
      <label style={styles.label}>
        {label}{required && <span style={{ color: '#dc2626' }}> *</span>}
      </label>
      {children}
      {error && <p style={styles.fieldErr}>{error}</p>}
    </div>
  );
}

const inp = (err) => ({
  padding: '0.55rem 0.75rem',
  border: `1px solid ${err ? '#dc2626' : '#d1d5db'}`,
  borderRadius: 6,
  fontSize: '0.9rem',
  width: '100%',
  boxSizing: 'border-box',
  outline: 'none',
  backgroundColor: err ? '#fef2f2' : '#fff',
});

const styles = {
  container:  { maxWidth: 760, margin: '0 auto', padding: '2rem 1.5rem' },
  card:       { backgroundColor: '#fff', borderRadius: 8, padding: '2rem', boxShadow: '0 1px 4px rgba(0,0,0,0.08)' },
  title:      { margin: '0 0 1.5rem', fontSize: '1.3rem', fontWeight: 700, color: '#111827' },
  serverErr:  { backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: 6, padding: '0.75rem 1rem', marginBottom: '1.25rem', fontSize: '0.9rem' },
  grid:       { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 1.25rem' },
  label:      { display: 'block', marginBottom: '0.3rem', fontSize: '0.875rem', fontWeight: 500, color: '#374151' },
  fieldErr:   { margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#dc2626' },
  actions:    { display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.75rem', paddingTop: '1.25rem', borderTop: '1px solid #f3f4f6' },
  cancelBtn:  { padding: '0.6rem 1.25rem', backgroundColor: '#fff', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', fontWeight: 500, color: '#374151', fontSize: '0.9rem' },
  submitBtn:  { padding: '0.6rem 1.5rem', backgroundColor: '#2563eb', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600, fontSize: '0.9rem' },
};
