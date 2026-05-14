const express = require('express');
const { Op } = require('sequelize');
const { sequelize, Invoice, InvoiceItem, Customer } = require('../models');
const auth = require('../middleware/auth');

const router = express.Router();
router.use(auth);

// ── helpers ──────────────────────────────────────────────────────────────────

async function nextInvoiceNumber() {
  const year = new Date().getFullYear();
  const last = await Invoice.findOne({
    where: { invoiceNumber: { [Op.like]: `INV-${year}-%` } },
    order: [['invoiceNumber', 'DESC']],
  });
  const seq = last
    ? parseInt(last.invoiceNumber.split('-')[2], 10) + 1
    : 1;
  return `INV-${year}-${String(seq).padStart(3, '0')}`;
}

function calcTotals(items) {
  const subtotal  = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const gstAmount = Math.round(subtotal * parseFloat(process.env.GST_RATE || 0.09) * 100) / 100;
  const total     = Math.round((subtotal + gstAmount) * 100) / 100;
  return { subtotal: Math.round(subtotal * 100) / 100, gstAmount, total };
}

function validateInvoice({ customerId, invoiceDate, dueDate, items }) {
  if (!customerId)                      return 'Customer is required';
  if (!invoiceDate)                     return 'Invoice date is required';
  if (!dueDate)                         return 'Due date is required';
  if (!Array.isArray(items) || items.length === 0) return 'At least one line item is required';
  for (const it of items) {
    if (!it.description?.trim())        return 'Each line item must have a description';
    if (!(it.quantity > 0))             return 'Quantity must be greater than 0';
    if (!(it.unitPrice >= 0))           return 'Unit price must be 0 or greater';
  }
  return null;
}

// ── GET list ─────────────────────────────────────────────────────────────────

router.get('/', async (req, res) => {
  const page       = Math.max(1, parseInt(req.query.page)  || 1);
  const limit      = Math.max(1, parseInt(req.query.limit) || 10);
  const status     = req.query.status     || '';
  const customerId = req.query.customerId || '';
  const where      = {};
  if (status)     where.status     = status;
  if (customerId) where.customerId = parseInt(customerId);

  try {
    const { count, rows } = await Invoice.findAndCountAll({
      where,
      include: [{ model: Customer, attributes: ['companyName'] }],
      limit,
      offset: (page - 1) * limit,
      order: [['invoiceDate', 'DESC']],
    });
    res.json({ success: true, data: { invoices: rows, total: count, page, totalPages: Math.ceil(count / limit) } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── GET next invoice number ──────────────────────────────────────────────────

router.get('/next-number', async (req, res) => {
  try {
    res.json({ success: true, invoiceNumber: await nextInvoiceNumber() });
  } catch {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── GET single ───────────────────────────────────────────────────────────────

router.get('/:id', async (req, res) => {
  try {
    const invoice = await Invoice.findByPk(req.params.id, {
      include: [
        { model: Customer, attributes: ['id', 'companyName', 'contactPerson', 'email', 'phone', 'address', 'postalCode'] },
        { model: InvoiceItem },
      ],
    });
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
    res.json({ success: true, data: invoice });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── POST create ──────────────────────────────────────────────────────────────

router.post('/', async (req, res) => {
  const { customerId, invoiceDate, dueDate, items = [], notes, status } = req.body;
  const err = validateInvoice({ customerId, invoiceDate, dueDate, items });
  if (err) return res.status(400).json({ success: false, message: err });

  const t = await sequelize.transaction();
  try {
    const invoiceNumber = await nextInvoiceNumber();
    const { subtotal, gstAmount, total } = calcTotals(items);

    const invoice = await Invoice.create({
      invoiceNumber,
      customerId,
      invoiceDate,
      dueDate,
      subtotal,
      gstAmount,
      total,
      amountPaid: 0,
      status: status === 'SENT' ? 'SENT' : 'DRAFT',
      notes: notes || null,
    }, { transaction: t });

    await InvoiceItem.bulkCreate(
      items.map(it => ({
        invoiceId:   invoice.id,
        description: it.description.trim(),
        quantity:    it.quantity,
        unitPrice:   it.unitPrice,
        amount:      Math.round(it.quantity * it.unitPrice * 100) / 100,
      })),
      { transaction: t }
    );

    await t.commit();
    res.status(201).json({ success: true, data: { id: invoice.id, invoiceNumber } });
  } catch (err) {
    await t.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── PUT update ───────────────────────────────────────────────────────────────

router.put('/:id', async (req, res) => {
  const { customerId, invoiceDate, dueDate, items = [], notes, status } = req.body;
  const err = validateInvoice({ customerId, invoiceDate, dueDate, items });
  if (err) return res.status(400).json({ success: false, message: err });

  const t = await sequelize.transaction();
  try {
    const invoice = await Invoice.findByPk(req.params.id, { transaction: t });
    if (!invoice) { await t.rollback(); return res.status(404).json({ success: false, message: 'Invoice not found' }); }
    if (!['DRAFT', 'SENT'].includes(invoice.status)) {
      await t.rollback();
      return res.status(400).json({ success: false, message: 'Only DRAFT or SENT invoices can be edited' });
    }

    const { subtotal, gstAmount, total } = calcTotals(items);
    await invoice.update({ customerId, invoiceDate, dueDate, subtotal, gstAmount, total, notes: notes || null,
      status: status === 'SENT' ? 'SENT' : invoice.status }, { transaction: t });

    await InvoiceItem.destroy({ where: { invoiceId: invoice.id }, transaction: t });
    await InvoiceItem.bulkCreate(
      items.map(it => ({
        invoiceId:   invoice.id,
        description: it.description.trim(),
        quantity:    it.quantity,
        unitPrice:   it.unitPrice,
        amount:      Math.round(it.quantity * it.unitPrice * 100) / 100,
      })),
      { transaction: t }
    );

    await t.commit();
    res.json({ success: true, data: { id: invoice.id } });
  } catch (err) {
    await t.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── DELETE ───────────────────────────────────────────────────────────────────

router.delete('/:id', async (req, res) => {
  try {
    const invoice = await Invoice.findByPk(req.params.id);
    if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
    if (invoice.status !== 'DRAFT') {
      return res.status(400).json({ success: false, message: 'Only DRAFT invoices can be deleted' });
    }
    await invoice.destroy();
    res.json({ success: true, message: 'Invoice deleted' });
  } catch {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
