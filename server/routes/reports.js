const express = require('express');
const { Op, fn, col, literal } = require('sequelize');
const { Invoice, InvoiceItem, Customer, Payment } = require('../models');
const auth = require('../middleware/auth');

const router = express.Router();
router.use(auth);

function daysOverdue(dueDate) {
  const due   = new Date(dueDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  return Math.floor((today - due) / 86400000);
}

function bucket(days) {
  if (days <= 30)  return 'current';
  if (days <= 60)  return 'bucket31_60';
  if (days <= 90)  return 'bucket61_90';
  return 'bucket90plus';
}

// ── GET /api/reports/outstanding ──────────────────────────────────────────────

router.get('/outstanding', async (req, res) => {
  try {
    const invoices = await Invoice.findAll({
      where: { status: { [Op.notIn]: ['PAID', 'DRAFT'] } },
      include: [{ model: Customer, attributes: ['id', 'companyName'] }],
      order: [['dueDate', 'ASC']],
    });

    const byCustomer = {};

    for (const inv of invoices) {
      const outstanding = parseFloat(inv.total) - parseFloat(inv.amountPaid);
      if (outstanding <= 0) continue;
      const days = daysOverdue(inv.dueDate);
      const b    = bucket(days);
      const cid  = inv.customerId;

      if (!byCustomer[cid]) {
        byCustomer[cid] = {
          customerId:   cid,
          companyName:  inv.Customer?.companyName || '—',
          current:      0,
          bucket31_60:  0,
          bucket61_90:  0,
          bucket90plus: 0,
          total:        0,
        };
      }
      byCustomer[cid][b]    += outstanding;
      byCustomer[cid].total += outstanding;
    }

    const rows = Object.values(byCustomer).sort((a, b) => b.total - a.total);

    const totals = rows.reduce((acc, r) => ({
      current:      acc.current      + r.current,
      bucket31_60:  acc.bucket31_60  + r.bucket31_60,
      bucket61_90:  acc.bucket61_90  + r.bucket61_90,
      bucket90plus: acc.bucket90plus + r.bucket90plus,
      total:        acc.total        + r.total,
    }), { current: 0, bucket31_60: 0, bucket61_90: 0, bucket90plus: 0, total: 0 });

    const customersWithBalance = rows.length;
    const overdue31plus = totals.bucket31_60 + totals.bucket61_90 + totals.bucket90plus;

    res.json({
      success: true,
      data: {
        summary: {
          totalOutstanding:    totals.total,
          current:             totals.current,
          overdue31plus,
          customersWithBalance,
        },
        totals,
        rows,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ── GET /api/reports/ageing ───────────────────────────────────────────────────

router.get('/ageing', async (req, res) => {
  try {
    // 1. Ageing distribution
    const outstanding = await Invoice.findAll({
      where: { status: { [Op.notIn]: ['PAID', 'DRAFT'] } },
      attributes: ['dueDate', 'total', 'amountPaid'],
      raw: true,
    });

    let ag = { current: 0, bucket31_60: 0, bucket61_90: 0, bucket90plus: 0 };
    for (const inv of outstanding) {
      const bal  = parseFloat(inv.total) - parseFloat(inv.amountPaid);
      if (bal <= 0) continue;
      ag[bucket(daysOverdue(inv.dueDate))] += bal;
    }
    const agTotal = Object.values(ag).reduce((s, v) => s + v, 0) || 1;
    const ageingDistribution = Object.fromEntries(
      Object.entries(ag).map(([k, v]) => [k, +((v / agTotal) * 100).toFixed(1)])
    );

    // 2. Monthly collections — last 6 months
    const monthlyCollections = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d     = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const start = new Date(d.getFullYear(), d.getMonth(), 1);
      const end   = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      const rows  = await Payment.findAll({
        where: { paymentDate: { [Op.between]: [start, end] } },
        attributes: [[fn('SUM', col('amount')), 'total']],
        raw: true,
      });
      monthlyCollections.push({
        month:  d.toLocaleString('en-SG', { month: 'short', year: '2-digit' }),
        amount: parseFloat(rows[0]?.total || 0),
      });
    }

    // 3. Overdue invoices
    const overdueInvoices = await Invoice.findAll({
      where: { status: { [Op.notIn]: ['PAID', 'DRAFT'] } },
      include: [{ model: Customer, attributes: ['companyName'] }],
      order: [['dueDate', 'ASC']],
    });

    const overdueList = overdueInvoices
      .map(inv => {
        const days = daysOverdue(inv.dueDate);
        return {
          id:            inv.id,
          invoiceNumber: inv.invoiceNumber,
          customer:      inv.Customer?.companyName || '—',
          invoiceDate:   inv.invoiceDate,
          dueDate:       inv.dueDate,
          daysOverdue:   days,
          total:         parseFloat(inv.total),
          outstanding:   parseFloat(inv.total) - parseFloat(inv.amountPaid),
        };
      })
      .filter(r => r.outstanding > 0)
      .sort((a, b) => b.daysOverdue - a.daysOverdue);

    res.json({
      success: true,
      data: { ageingDistribution, monthlyCollections, overdueList },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
