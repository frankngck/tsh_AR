const express = require('express');
const { Op, fn, col } = require('sequelize');
const { sequelize, Payment, Invoice, Customer } = require('../models');
const auth = require('../middleware/auth');

const router = express.Router();
router.use(auth);

const VALID_METHODS = ['BANK_TRANSFER', 'CHEQUE', 'GIRO', 'TELEGRAPHIC_TRANSFER'];

// ── POST /api/payments ────────────────────────────────────────────────────────

router.post('/', async (req, res) => {
  const { invoiceId, paymentDate, amount, method, referenceNumber, notes } = req.body;

  if (!invoiceId)                         return res.status(400).json({ success: false, message: 'Invoice is required' });
  if (!paymentDate)                       return res.status(400).json({ success: false, message: 'Payment date is required' });
  if (!(parseFloat(amount) > 0))          return res.status(400).json({ success: false, message: 'Amount must be greater than 0' });
  if (!VALID_METHODS.includes(method))    return res.status(400).json({ success: false, message: 'Invalid payment method' });

  const t = await sequelize.transaction();
  try {
    const invoice = await Invoice.findByPk(invoiceId, { transaction: t });
    if (!invoice) { await t.rollback(); return res.status(404).json({ success: false, message: 'Invoice not found' }); }
    if (invoice.status === 'PAID') { await t.rollback(); return res.status(400).json({ success: false, message: 'Invoice is already fully paid' }); }

    const payment = await Payment.create({
      invoiceId,
      paymentDate,
      amount:          parseFloat(amount),
      method,
      referenceNumber: referenceNumber?.trim() || null,
      notes:           notes?.trim() || null,
    }, { transaction: t });

    const newAmountPaid = Math.round((parseFloat(invoice.amountPaid) + parseFloat(amount)) * 100) / 100;
    const newStatus = newAmountPaid >= parseFloat(invoice.total) ? 'PAID' : 'PARTIALLY_PAID';
    await invoice.update({ amountPaid: newAmountPaid, status: newStatus }, { transaction: t });

    await t.commit();
    res.status(201).json({ success: true, data: { payment, invoiceStatus: newStatus, amountPaid: newAmountPaid } });
  } catch (err) {
    await t.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── GET /api/payments ─────────────────────────────────────────────────────────

router.get('/', async (req, res) => {
  const page      = Math.max(1, parseInt(req.query.page)  || 1);
  const limit     = Math.max(1, parseInt(req.query.limit) || 10);
  const { customerId, method, startDate, endDate } = req.query;

  // Build payment-level where
  const where = {};
  if (method)    where.method = method;
  if (startDate || endDate) {
    where.paymentDate = {};
    if (startDate) where.paymentDate[Op.gte] = startDate;
    if (endDate)   where.paymentDate[Op.lte] = endDate;
  }

  // Build invoice-level where (for customer filter)
  const invoiceWhere = {};
  if (customerId) invoiceWhere.customerId = customerId;

  try {
    const { count, rows } = await Payment.findAndCountAll({
      where,
      include: [{
        model: Invoice,
        attributes: ['id', 'invoiceNumber', 'total', 'customerId'],
        where: Object.keys(invoiceWhere).length ? invoiceWhere : undefined,
        include: [{ model: Customer, attributes: ['companyName'] }],
      }],
      order:  [['paymentDate', 'DESC'], ['createdAt', 'DESC']],
      limit,
      offset: (page - 1) * limit,
    });

    // Summary over the full filtered set (no pagination)
    const summaryRows = await Payment.findAll({
      where,
      include: [{
        model: Invoice,
        attributes: [],
        where: Object.keys(invoiceWhere).length ? invoiceWhere : undefined,
      }],
      attributes: [
        [fn('SUM', col('Payment.amount')), 'totalCollected'],
        [fn('COUNT', col('Payment.id')),   'numberOfPayments'],
        [fn('AVG', col('Payment.amount')), 'averagePayment'],
      ],
      raw: true,
    });

    const s = summaryRows[0] || {};
    res.json({
      success: true,
      data: {
        payments:         rows,
        total:            count,
        page,
        totalPages:       Math.ceil(count / limit),
        summary: {
          totalCollected:   parseFloat(s.totalCollected  || 0),
          numberOfPayments: parseInt(s.numberOfPayments  || 0),
          averagePayment:   parseFloat(s.averagePayment  || 0),
        },
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
