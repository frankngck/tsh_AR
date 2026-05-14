const express = require('express');
const { Op }  = require('sequelize');
const { sequelize, DebitNote, Customer, Invoice } = require('../models');
const auth = require('../middleware/auth');

const router = express.Router();
router.use(auth);

const GST_RATE = () => parseFloat(process.env.GST_RATE || 0.09);

async function nextDnNumber() {
  const year = new Date().getFullYear();
  const last = await DebitNote.findOne({
    where: { dnNumber: { [Op.like]: `DN-${year}-%` } },
    order: [['dnNumber', 'DESC']],
  });
  const seq = last ? parseInt(last.dnNumber.split('-')[2], 10) + 1 : 1;
  return `DN-${year}-${String(seq).padStart(3, '0')}`;
}

function calcTotals(subtotal) {
  const sub = Math.round(parseFloat(subtotal) * 100) / 100;
  const gst = Math.round(sub * GST_RATE() * 100) / 100;
  const tot = Math.round((sub + gst) * 100) / 100;
  return { subtotal: sub, gstAmount: gst, total: tot };
}

// ── GET /api/debit-notes/next-number ──────────────────────────────────────────
router.get('/next-number', async (_req, res) => {
  try {
    res.json({ success: true, dnNumber: await nextDnNumber() });
  } catch {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── GET /api/debit-notes ───────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  const { status, customerId } = req.query;
  const where = {};
  if (status)     where.status     = status;
  if (customerId) where.customerId = parseInt(customerId);

  try {
    const rows = await DebitNote.findAll({
      where,
      include: [
        { model: Customer, attributes: ['companyName'] },
        { model: Invoice,  attributes: ['invoiceNumber'] },
      ],
      order: [['dnDate', 'DESC'], ['createdAt', 'DESC']],
    });
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── GET /api/debit-notes/:id ───────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const dn = await DebitNote.findByPk(req.params.id, {
      include: [
        { model: Customer, attributes: ['companyName', 'email'] },
        { model: Invoice,  attributes: ['invoiceNumber', 'total', 'amountPaid'] },
      ],
    });
    if (!dn) return res.status(404).json({ success: false, message: 'Debit note not found' });
    res.json({ success: true, data: dn });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── POST /api/debit-notes ──────────────────────────────────────────────────────
router.post('/', async (req, res) => {
  const { customerId, invoiceId, dnDate, subtotal, reason, notes, status } = req.body;
  if (!customerId)           return res.status(400).json({ success: false, message: 'Customer is required' });
  if (!dnDate)               return res.status(400).json({ success: false, message: 'Date is required' });
  if (!(parseFloat(subtotal) > 0))
    return res.status(400).json({ success: false, message: 'Debit amount must be greater than 0' });

  const issueNow = status === 'ISSUED';

  // If issuing immediately and an invoice is linked, do it in a transaction
  if (issueNow && invoiceId) {
    const t = await sequelize.transaction();
    try {
      const dnNumber = await nextDnNumber();
      const totals   = calcTotals(subtotal);
      const dn = await DebitNote.create({
        dnNumber, customerId, invoiceId, dnDate, ...totals, status: 'ISSUED',
        reason: reason || null, notes: notes || null,
      }, { transaction: t });

      const invoice = await Invoice.findByPk(invoiceId, { transaction: t });
      if (invoice) {
        const newTotal    = Math.round((parseFloat(invoice.total)     + totals.total)     * 100) / 100;
        const newSubtotal = Math.round((parseFloat(invoice.subtotal)  + totals.subtotal)  * 100) / 100;
        const newGst      = Math.round((parseFloat(invoice.gstAmount) + totals.gstAmount) * 100) / 100;
        const newAmtPaid  = parseFloat(invoice.amountPaid);
        const newStatus   = newAmtPaid >= newTotal ? 'PAID'
                          : newAmtPaid > 0          ? 'PARTIALLY_PAID'
                          : invoice.status === 'PAID' ? 'SENT' : invoice.status;
        await invoice.update({ total: newTotal, subtotal: newSubtotal, gstAmount: newGst, status: newStatus }, { transaction: t });
      }

      await t.commit();
      return res.status(201).json({ success: true, data: { id: dn.id, dnNumber } });
    } catch (err) {
      await t.rollback();
      console.error(err);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
  }

  // Draft or issue without linked invoice — simple create
  try {
    const dnNumber = await nextDnNumber();
    const totals   = calcTotals(subtotal);
    const dn = await DebitNote.create({
      dnNumber, customerId, invoiceId: invoiceId || null, dnDate, ...totals,
      status: issueNow ? 'ISSUED' : 'DRAFT',
      reason: reason || null, notes: notes || null,
    });
    res.status(201).json({ success: true, data: { id: dn.id, dnNumber } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── PUT /api/debit-notes/:id  (edit, DRAFT only) ──────────────────────────────
router.put('/:id', async (req, res) => {
  const { customerId, invoiceId, dnDate, subtotal, reason, notes } = req.body;
  try {
    const dn = await DebitNote.findByPk(req.params.id);
    if (!dn) return res.status(404).json({ success: false, message: 'Debit note not found' });
    if (dn.status !== 'DRAFT')
      return res.status(400).json({ success: false, message: 'Only DRAFT debit notes can be edited' });
    if (!(parseFloat(subtotal) > 0))
      return res.status(400).json({ success: false, message: 'Debit amount must be greater than 0' });

    const totals = calcTotals(subtotal);
    await dn.update({
      customerId: customerId || dn.customerId,
      invoiceId:  invoiceId  || null,
      dnDate:     dnDate     || dn.dnDate,
      ...totals,
      reason: reason || null,
      notes:  notes  || null,
    });
    res.json({ success: true, data: { id: dn.id } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── PUT /api/debit-notes/:id/issue  (DRAFT → ISSUED, increases outstanding) ───
router.put('/:id/issue', async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const dn = await DebitNote.findByPk(req.params.id, { transaction: t });
    if (!dn) { await t.rollback(); return res.status(404).json({ success: false, message: 'Debit note not found' }); }
    if (dn.status !== 'DRAFT') {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Only DRAFT debit notes can be issued' });
    }

    let invoiceResult = null;

    if (dn.invoiceId) {
      const invoice = await Invoice.findByPk(dn.invoiceId, { transaction: t });
      if (invoice) {
        const newTotal    = Math.round((parseFloat(invoice.total)     + parseFloat(dn.total))     * 100) / 100;
        const newSubtotal = Math.round((parseFloat(invoice.subtotal)  + parseFloat(dn.subtotal))  * 100) / 100;
        const newGst      = Math.round((parseFloat(invoice.gstAmount) + parseFloat(dn.gstAmount)) * 100) / 100;
        const newAmtPaid  = parseFloat(invoice.amountPaid);
        const newStatus   = newAmtPaid >= newTotal ? 'PAID'
                          : newAmtPaid > 0          ? 'PARTIALLY_PAID'
                          : invoice.status === 'PAID' ? 'SENT' : invoice.status;
        await invoice.update({ total: newTotal, subtotal: newSubtotal, gstAmount: newGst, status: newStatus }, { transaction: t });
        invoiceResult = {
          invoiceNumber: invoice.invoiceNumber,
          previousTotal: parseFloat(invoice.total),
          newTotal,
          newOutstanding: Math.max(0, newTotal - newAmtPaid),
        };
      }
    }

    await dn.update({ status: 'ISSUED' }, { transaction: t });
    await t.commit();

    res.json({
      success: true,
      data: {
        id:       dn.id,
        dnNumber: dn.dnNumber,
        status:   'ISSUED',
        amountAdded: parseFloat(dn.total),
        invoice: invoiceResult,
      },
    });
  } catch (err) {
    await t.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
