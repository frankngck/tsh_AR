const express = require('express');
const { Op }  = require('sequelize');
const { sequelize, CreditNote, Customer, Invoice } = require('../models');
const auth = require('../middleware/auth');

const router = express.Router();
router.use(auth);

const GST_RATE = () => parseFloat(process.env.GST_RATE || 0.09);

async function nextCnNumber() {
  const year = new Date().getFullYear();
  const last = await CreditNote.findOne({
    where: { cnNumber: { [Op.like]: `CN-${year}-%` } },
    order: [['cnNumber', 'DESC']],
  });
  const seq = last ? parseInt(last.cnNumber.split('-')[2], 10) + 1 : 1;
  return `CN-${year}-${String(seq).padStart(3, '0')}`;
}

function calcTotals(subtotal) {
  const sub = Math.round(parseFloat(subtotal) * 100) / 100;
  const gst = Math.round(sub * GST_RATE() * 100) / 100;
  const tot = Math.round((sub + gst) * 100) / 100;
  return { subtotal: sub, gstAmount: gst, total: tot };
}

// ── GET /api/credit-notes/next-number ─────────────────────────────────────────
router.get('/next-number', async (_req, res) => {
  try {
    res.json({ success: true, cnNumber: await nextCnNumber() });
  } catch {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── GET /api/credit-notes ─────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  const { status, customerId } = req.query;
  const where = {};
  if (status)     where.status     = status;
  if (customerId) where.customerId = parseInt(customerId);

  try {
    const rows = await CreditNote.findAll({
      where,
      include: [
        { model: Customer, attributes: ['companyName'] },
        { model: Invoice,  attributes: ['invoiceNumber'] },
      ],
      order: [['cnDate', 'DESC'], ['createdAt', 'DESC']],
    });
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── GET /api/credit-notes/:id ─────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const cn = await CreditNote.findByPk(req.params.id, {
      include: [
        { model: Customer, attributes: ['companyName', 'email'] },
        { model: Invoice,  attributes: ['invoiceNumber', 'total', 'amountPaid'] },
      ],
    });
    if (!cn) return res.status(404).json({ success: false, message: 'Credit note not found' });
    res.json({ success: true, data: cn });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── POST /api/credit-notes ────────────────────────────────────────────────────
router.post('/', async (req, res) => {
  const { customerId, invoiceId, cnDate, subtotal, reason, notes, status } = req.body;
  if (!customerId)    return res.status(400).json({ success: false, message: 'Customer is required' });
  if (!cnDate)        return res.status(400).json({ success: false, message: 'Date is required' });
  if (!(parseFloat(subtotal) > 0))
                      return res.status(400).json({ success: false, message: 'Credit amount must be greater than 0' });

  try {
    const cnNumber = await nextCnNumber();
    const totals   = calcTotals(subtotal);
    const cn = await CreditNote.create({
      cnNumber,
      customerId,
      invoiceId: invoiceId || null,
      cnDate,
      ...totals,
      status:    status === 'APPROVED' ? 'APPROVED' : 'DRAFT',
      reason:    reason || null,
      notes:     notes  || null,
    });
    res.status(201).json({ success: true, data: { id: cn.id, cnNumber } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── PUT /api/credit-notes/:id  (edit, DRAFT only) ────────────────────────────
router.put('/:id', async (req, res) => {
  const { customerId, invoiceId, cnDate, subtotal, reason, notes } = req.body;
  try {
    const cn = await CreditNote.findByPk(req.params.id);
    if (!cn) return res.status(404).json({ success: false, message: 'Credit note not found' });
    if (cn.status !== 'DRAFT')
      return res.status(400).json({ success: false, message: 'Only DRAFT credit notes can be edited' });
    if (!(parseFloat(subtotal) > 0))
      return res.status(400).json({ success: false, message: 'Credit amount must be greater than 0' });

    const totals = calcTotals(subtotal);
    await cn.update({
      customerId: customerId || cn.customerId,
      invoiceId:  invoiceId  || null,
      cnDate:     cnDate     || cn.cnDate,
      ...totals,
      reason: reason || null,
      notes:  notes  || null,
    });
    res.json({ success: true, data: { id: cn.id } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── PUT /api/credit-notes/:id/issue  (DRAFT → APPROVED) ──────────────────────
router.put('/:id/issue', async (req, res) => {
  try {
    const cn = await CreditNote.findByPk(req.params.id);
    if (!cn) return res.status(404).json({ success: false, message: 'Credit note not found' });
    if (cn.status !== 'DRAFT')
      return res.status(400).json({ success: false, message: 'Only DRAFT credit notes can be issued' });
    await cn.update({ status: 'APPROVED' });
    res.json({ success: true, data: { id: cn.id, status: 'APPROVED' } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── PUT /api/credit-notes/:id/apply  (APPROVED → APPLIED + update invoice) ───
router.put('/:id/apply', async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const cn = await CreditNote.findByPk(req.params.id, { transaction: t });
    if (!cn) { await t.rollback(); return res.status(404).json({ success: false, message: 'Credit note not found' }); }
    if (cn.status !== 'APPROVED') {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Only issued credit notes can be applied' });
    }
    if (!cn.invoiceId) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Credit note has no linked invoice — edit it to link one first' });
    }

    const invoice = await Invoice.findByPk(cn.invoiceId, { transaction: t });
    if (!invoice) { await t.rollback(); return res.status(404).json({ success: false, message: 'Linked invoice not found' }); }
    if (invoice.status === 'PAID') {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Linked invoice is already fully paid' });
    }

    const newPaid = Math.round((parseFloat(invoice.amountPaid) + parseFloat(cn.total)) * 100) / 100;
    const invTotal = parseFloat(invoice.total);
    const newStatus = newPaid >= invTotal ? 'PAID'
                    : newPaid >  0        ? 'PARTIALLY_PAID'
                    : invoice.status;

    await invoice.update({ amountPaid: newPaid, status: newStatus }, { transaction: t });
    await cn.update({ status: 'APPLIED' }, { transaction: t });
    await t.commit();

    res.json({
      success: true,
      data: {
        cnNumber:      cn.cnNumber,
        invoiceNumber: invoice.invoiceNumber,
        amountApplied: parseFloat(cn.total),
        invoiceStatus: newStatus,
        newBalance:    Math.max(0, invTotal - newPaid),
      },
    });
  } catch (err) {
    await t.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
