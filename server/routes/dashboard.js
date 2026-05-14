const express   = require('express');
const Anthropic  = require('@anthropic-ai/sdk');
const { Op, fn, col } = require('sequelize');
const { Invoice, Payment, Customer } = require('../models');
const auth       = require('../middleware/auth');
const { getOutstanding, getCustomers } = require('../lib/arQueries');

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

// GET /api/dashboard/insights
router.get('/insights', auth, async (req, res) => {
  try {
    const now            = new Date();
    const startThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endLastMonth   = new Date(now.getFullYear(), now.getMonth(), 0);

    const [overdueRow, thisMonthRow, lastMonthRow, outstanding, customers] = await Promise.all([
      Invoice.findOne({
        attributes: [
          [fn('SUM', col('total')), 'total'],
          [fn('COUNT', col('id')), 'cnt'],
        ],
        where: { status: 'OVERDUE' },
        raw: true,
      }),
      Payment.findOne({
        attributes: [[fn('SUM', col('amount')), 'sum']],
        where: { paymentDate: { [Op.gte]: startThisMonth } },
        raw: true,
      }),
      Payment.findOne({
        attributes: [[fn('SUM', col('amount')), 'sum']],
        where: { paymentDate: { [Op.between]: [startLastMonth, endLastMonth] } },
        raw: true,
      }),
      getOutstanding(),
      getCustomers(),
    ]);

    const overdueTotal = parseFloat(overdueRow?.total || 0);
    const overdueCount = parseInt(overdueRow?.cnt  || 0);
    const thisMonth    = parseFloat(thisMonthRow?.sum || 0);
    const lastMonth    = parseFloat(lastMonthRow?.sum || 0);
    const collectionTrend = lastMonth > 0
      ? `${((thisMonth - lastMonth) / lastMonth * 100).toFixed(1)}% vs last month`
      : 'No prior month data available';

    const nearLimit = customers.filter(c => {
      const u = parseFloat(c.creditLimitUtilisation);
      return !isNaN(u) && u >= 70;
    });

    const payload = {
      overdue: { totalSGD: overdueTotal.toFixed(2), invoiceCount: overdueCount },
      collection: {
        thisMonthSGD: thisMonth.toFixed(2),
        lastMonthSGD: lastMonth.toFixed(2),
        trend: collectionTrend,
      },
      topOutstandingCustomers: outstanding.slice(0, 5).map(c => ({
        name: c.companyName,
        outstandingSGD: c.totalOutstanding,
      })),
      creditRiskCustomers: nearLimit.map(c => ({
        name: c.companyName,
        utilisation: c.creditLimitUtilisation,
        creditLimitSGD: c.creditLimit,
      })),
    };

    const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    const response = await client.messages.create({
      model:      'claude-sonnet-4-5',
      max_tokens: 512,
      messages: [{
        role: 'user',
        content: `Based on this AR data, provide 3 short actionable insights.
Use emojis: ⚠️ for risks, ✅ for positive, ℹ️ for neutral.
Each insight should be 1-2 sentences max.
Focus on: 1. Overdue risks, 2. Collection performance, 3. Credit limit warnings.

AR Data: ${JSON.stringify(payload)}

Respond with ONLY a JSON array of exactly 3 strings, no markdown, no extra text:
["insight 1", "insight 2", "insight 3"]`,
      }],
    });

    const text = response.content[0]?.text || '[]';
    let insights;
    try {
      const match = text.match(/\[[\s\S]*\]/);
      insights = match ? JSON.parse(match[0]) : [];
    } catch {
      insights = [];
    }

    while (insights.length < 3) insights.push('ℹ️ Insufficient data for this insight.');
    insights = insights.slice(0, 3);

    res.json({ success: true, data: { insights } });
  } catch (err) {
    console.error('[Dashboard Insights]', err.message);
    res.status(500).json({ success: false, message: err.message || 'Failed to generate insights' });
  }
});

module.exports = router;
