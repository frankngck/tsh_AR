const express = require('express');
const { Op, fn, col, literal } = require('sequelize');
const { Invoice, Payment, Customer, InvoiceItem } = require('../models');
const auth = require('../middleware/auth');

const router = express.Router();

router.get('/summary', auth, async (req, res) => {
  try {
    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);

    // Total receivables (all non-PAID invoices)
    const receivablesResult = await Invoice.findOne({
      attributes: [[fn('SUM', col('total')), 'sum']],
      where: { status: { [Op.ne]: 'PAID' } },
      raw: true,
    });
    const totalReceivables = parseFloat(receivablesResult.sum || 0);

    // Overdue amount
    const overdueResult = await Invoice.findOne({
      attributes: [[fn('SUM', col('total')), 'sum']],
      where: { status: 'OVERDUE' },
      raw: true,
    });
    const overdueAmount = parseFloat(overdueResult.sum || 0);

    // Collected MTD
    const collectedResult = await Payment.findOne({
      attributes: [[fn('SUM', col('amount')), 'sum']],
      where: { paymentDate: { [Op.between]: [startOfMonth, endOfMonth] } },
      raw: true,
    });
    const collectedMTD = parseFloat(collectedResult.sum || 0);

    // Active customers (distinct customers with at least 1 invoice)
    const activeCustomers = await Invoice.count({
      distinct: true,
      col: 'customerId',
    });

    // Ageing buckets — outstanding invoices by dueDate
    const outstanding = await Invoice.findAll({
      attributes: ['dueDate', 'total', 'amountPaid'],
      where: { status: { [Op.notIn]: ['PAID'] } },
      raw: true,
    });

    let current = 0, b31_60 = 0, b61_90 = 0, b90plus = 0;
    const todayMs = today.setHours(0, 0, 0, 0);

    for (const inv of outstanding) {
      const balance = parseFloat(inv.total) - parseFloat(inv.amountPaid);
      const daysOverdue = Math.floor((todayMs - new Date(inv.dueDate).getTime()) / 86400000);
      if (daysOverdue <= 30) current += balance;
      else if (daysOverdue <= 60) b31_60 += balance;
      else if (daysOverdue <= 90) b61_90 += balance;
      else b90plus += balance;
    }

    const totalOutstanding = current + b31_60 + b61_90 + b90plus || 1;
    const ageingBuckets = {
      current:    +((current / totalOutstanding) * 100).toFixed(1),
      bucket31_60: +((b31_60 / totalOutstanding) * 100).toFixed(1),
      bucket61_90: +((b61_90 / totalOutstanding) * 100).toFixed(1),
      bucket90plus: +((b90plus / totalOutstanding) * 100).toFixed(1),
    };

    // Recent 4 invoices with customer name
    const recentInvoices = await Invoice.findAll({
      include: [{ model: Customer, attributes: ['companyName'] }],
      order: [['createdAt', 'DESC']],
      limit: 4,
    });

    res.json({
      success: true,
      data: {
        totalReceivables,
        overdueAmount,
        collectedMTD,
        activeCustomers,
        ageingBuckets,
        recentInvoices: recentInvoices.map(inv => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          customer: inv.Customer?.companyName || '—',
          total: parseFloat(inv.total),
          status: inv.status,
        })),
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
