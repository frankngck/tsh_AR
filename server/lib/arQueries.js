const { Op } = require('sequelize');
const { Customer, Invoice, InvoiceItem, Payment, CreditNote } = require('../models');

const fmt = (n) => parseFloat(Number(n || 0).toFixed(2));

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

async function getInvoices({ status, customerId, startDate, endDate } = {}) {
  const where = {};
  if (status)     where.status     = status;
  if (customerId) where.customerId = customerId;
  if (startDate || endDate) {
    where.invoiceDate = {};
    if (startDate) where.invoiceDate[Op.gte] = startDate;
    if (endDate)   where.invoiceDate[Op.lte] = endDate;
  }

  const invoices = await Invoice.findAll({
    where,
    include: [
      { model: Customer,    attributes: ['id', 'companyName', 'email'] },
      { model: InvoiceItem, attributes: ['description', 'quantity', 'unitPrice', 'amount'] },
    ],
    order: [['invoiceDate', 'DESC']],
  });

  return invoices.map(inv => ({
    id:            inv.id,
    invoiceNumber: inv.invoiceNumber,
    customer:      inv.Customer?.companyName || '—',
    customerEmail: inv.Customer?.email       || '—',
    invoiceDate:   inv.invoiceDate,
    dueDate:       inv.dueDate,
    subtotal:      fmt(inv.subtotal),
    gstAmount:     fmt(inv.gstAmount),
    total:         fmt(inv.total),
    amountPaid:    fmt(inv.amountPaid),
    balance:       fmt(parseFloat(inv.total) - parseFloat(inv.amountPaid)),
    status:        inv.status,
    notes:         inv.notes || '',
    lineItems:     (inv.InvoiceItems || []).map(item => ({
      description: item.description,
      quantity:    item.quantity,
      unitPrice:   fmt(item.unitPrice),
      amount:      fmt(item.amount),
    })),
  }));
}

async function getCustomers({ search, hasOutstanding } = {}) {
  const where = {};
  if (search) {
    where[Op.or] = [
      { companyName:   { [Op.like]: `%${search}%` } },
      { contactPerson: { [Op.like]: `%${search}%` } },
      { email:         { [Op.like]: `%${search}%` } },
    ];
  }

  const customers = await Customer.findAll({ where, order: [['companyName', 'ASC']] });
  if (customers.length === 0) return [];

  const outstandingRows = await Invoice.findAll({
    where: {
      customerId: customers.map(c => c.id),
      status:     { [Op.notIn]: ['PAID', 'DRAFT'] },
    },
    attributes: ['customerId', 'total', 'amountPaid'],
    raw: true,
  });

  const outstandingMap = {};
  for (const inv of outstandingRows) {
    const bal = Math.max(0, parseFloat(inv.total) - parseFloat(inv.amountPaid));
    outstandingMap[inv.customerId] = (outstandingMap[inv.customerId] || 0) + bal;
  }

  let result = customers.map(c => {
    const outstanding = outstandingMap[c.id] || 0;
    const creditLimit = parseFloat(c.creditLimit) || 0;
    const utilisation = creditLimit > 0
      ? `${((outstanding / creditLimit) * 100).toFixed(1)}%`
      : 'N/A';
    return {
      id:                     c.id,
      companyName:            c.companyName,
      contactPerson:          c.contactPerson,
      email:                  c.email,
      phone:                  c.phone || '',
      creditLimit:            fmt(creditLimit),
      paymentTerms:           `${c.paymentTerms} days`,
      outstandingBalance:     fmt(outstanding),
      creditLimitUtilisation: utilisation,
    };
  });

  if (hasOutstanding === true)  result = result.filter(c => c.outstandingBalance > 0);
  if (hasOutstanding === false) result = result.filter(c => c.outstandingBalance === 0);

  return result;
}

async function getPayments({ customerId, invoiceId, startDate, endDate } = {}) {
  const paymentWhere = {};
  if (invoiceId) paymentWhere.invoiceId = invoiceId;
  if (startDate || endDate) {
    paymentWhere.paymentDate = {};
    if (startDate) paymentWhere.paymentDate[Op.gte] = startDate;
    if (endDate)   paymentWhere.paymentDate[Op.lte] = endDate;
  }

  const invoiceWhere = {};
  if (customerId) invoiceWhere.customerId = customerId;

  const payments = await Payment.findAll({
    where: paymentWhere,
    include: [{
      model:    Invoice,
      attributes: ['invoiceNumber', 'customerId'],
      where:    Object.keys(invoiceWhere).length > 0 ? invoiceWhere : undefined,
      required: Object.keys(invoiceWhere).length > 0,
      include:  [{ model: Customer, attributes: ['companyName'] }],
    }],
    order: [['paymentDate', 'DESC']],
  });

  return payments.map(p => ({
    id:              p.id,
    paymentDate:     p.paymentDate,
    amount:          fmt(p.amount),
    method:          p.method,
    referenceNumber: p.referenceNumber || '',
    notes:           p.notes || '',
    invoiceNumber:   p.Invoice?.invoiceNumber        || '—',
    customer:        p.Invoice?.Customer?.companyName || '—',
  }));
}

async function getArAgeing() {
  const invoices = await Invoice.findAll({
    where: { status: { [Op.notIn]: ['PAID', 'DRAFT'] } },
    attributes: ['dueDate', 'total', 'amountPaid'],
    raw: true,
  });

  const buckets  = { current: 0, bucket31_60: 0, bucket61_90: 0, bucket90plus: 0 };
  let grandTotal = 0;
  let count      = 0;

  for (const inv of invoices) {
    const bal = Math.max(0, parseFloat(inv.total) - parseFloat(inv.amountPaid));
    if (bal === 0) continue;
    buckets[bucket(daysOverdue(inv.dueDate))] += bal;
    grandTotal += bal;
    count++;
  }

  const pct = (v) => grandTotal > 0 ? +((v / grandTotal) * 100).toFixed(1) : 0;

  return {
    totalOutstanding:    fmt(grandTotal),
    outstandingInvoices: count,
    buckets: {
      current:      { amount: fmt(buckets.current),      pct: pct(buckets.current),      label: 'Current (0–30 days)' },
      overdue31_60: { amount: fmt(buckets.bucket31_60),  pct: pct(buckets.bucket31_60),  label: '31–60 days overdue' },
      overdue61_90: { amount: fmt(buckets.bucket61_90),  pct: pct(buckets.bucket61_90),  label: '61–90 days overdue' },
      overdue90plus:{ amount: fmt(buckets.bucket90plus), pct: pct(buckets.bucket90plus), label: '90+ days overdue' },
    },
  };
}

async function getOutstanding({ customerId } = {}) {
  const where = { status: { [Op.notIn]: ['PAID', 'DRAFT'] } };
  if (customerId) where.customerId = customerId;

  const invoices = await Invoice.findAll({
    where,
    include: [{ model: Customer, attributes: ['id', 'companyName', 'email', 'paymentTerms'] }],
    order:   [['dueDate', 'ASC']],
  });

  const byCustomer = {};
  for (const inv of invoices) {
    const outstanding = Math.max(0, parseFloat(inv.total) - parseFloat(inv.amountPaid));
    if (outstanding === 0) continue;

    const cid = inv.customerId;
    if (!byCustomer[cid]) {
      byCustomer[cid] = {
        customerId:       cid,
        companyName:      inv.Customer?.companyName  || '—',
        email:            inv.Customer?.email        || '—',
        paymentTerms:     inv.Customer?.paymentTerms || 30,
        totalOutstanding: 0,
        invoices:         [],
      };
    }

    const days = daysOverdue(inv.dueDate);
    byCustomer[cid].totalOutstanding += outstanding;
    byCustomer[cid].invoices.push({
      invoiceNumber: inv.invoiceNumber,
      invoiceDate:   inv.invoiceDate,
      dueDate:       inv.dueDate,
      total:         fmt(inv.total),
      amountPaid:    fmt(inv.amountPaid),
      outstanding:   fmt(outstanding),
      daysOverdue:   days,
      agingBucket:   days <= 0  ? 'Current (not yet due)'
                    : days <= 30 ? 'Current (0–30 days)'
                    : days <= 60 ? '31–60 days overdue'
                    : days <= 90 ? '61–90 days overdue'
                    : '90+ days overdue',
      status: inv.status,
    });
  }

  return Object.values(byCustomer)
    .sort((a, b) => b.totalOutstanding - a.totalOutstanding)
    .map(c => ({ ...c, totalOutstanding: fmt(c.totalOutstanding) }));
}

async function getCreditNotes({ status, customerId } = {}) {
  const where = {};
  if (status)     where.status     = status;
  if (customerId) where.customerId = customerId;

  const rows = await CreditNote.findAll({
    where,
    include: [
      { model: Customer, attributes: ['companyName'] },
      { model: Invoice,  attributes: ['invoiceNumber'] },
    ],
    order: [['cnDate', 'DESC']],
  });

  return rows.map(cn => ({
    id:            cn.id,
    cnNumber:      cn.cnNumber,
    customer:      cn.Customer?.companyName  || '—',
    linkedInvoice: cn.Invoice?.invoiceNumber || null,
    cnDate:        cn.cnDate,
    subtotal:      fmt(cn.subtotal),
    gstAmount:     fmt(cn.gstAmount),
    total:         fmt(cn.total),
    status:        cn.status,
    reason:        cn.reason || '',
    notes:         cn.notes  || '',
  }));
}

module.exports = { getInvoices, getCustomers, getPayments, getArAgeing, getOutstanding, getCreditNotes };
