const express = require('express');
const { Op } = require('sequelize');
const { Customer, Invoice } = require('../models');
const auth = require('../middleware/auth');

const router = express.Router();
router.use(auth);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(body) {
  const { companyName, contactPerson, email } = body;
  if (!companyName || !companyName.trim())   return 'Company name is required';
  if (!contactPerson || !contactPerson.trim()) return 'Contact person is required';
  if (!email || !email.trim())               return 'Email is required';
  if (!EMAIL_RE.test(email.trim()))          return 'Email address is invalid';
  return null;
}

router.get('/', async (req, res) => {
  const page   = Math.max(1, parseInt(req.query.page)  || 1);
  const limit  = Math.max(1, parseInt(req.query.limit) || 10);
  const search = (req.query.search || '').trim();

  const where = search
    ? { [Op.or]: [
        { companyName:   { [Op.like]: `%${search}%` } },
        { contactPerson: { [Op.like]: `%${search}%` } },
      ]}
    : {};

  try {
    const { count, rows } = await Customer.findAndCountAll({
      where,
      limit,
      offset: (page - 1) * limit,
      order: [['companyName', 'ASC']],
    });
    res.json({ success: true, data: { customers: rows, total: count, page, totalPages: Math.ceil(count / limit) } });
  } catch {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id);
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });
    res.json({ success: true, data: customer });
  } catch {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.post('/', async (req, res) => {
  const err = validate(req.body);
  if (err) return res.status(400).json({ success: false, message: err });

  const { companyName, contactPerson, email, phone, address, postalCode, creditLimit, paymentTerms } = req.body;
  try {
    const customer = await Customer.create({
      companyName:   companyName.trim(),
      contactPerson: contactPerson.trim(),
      email:         email.trim(),
      phone:         phone?.trim() || null,
      address:       address?.trim() || null,
      postalCode:    postalCode?.trim() || null,
      creditLimit:   parseFloat(creditLimit) || 0,
      paymentTerms:  parseInt(paymentTerms) || 30,
    });
    res.status(201).json({ success: true, data: customer });
  } catch {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.put('/:id', async (req, res) => {
  const err = validate(req.body);
  if (err) return res.status(400).json({ success: false, message: err });

  try {
    const customer = await Customer.findByPk(req.params.id);
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });

    const { companyName, contactPerson, email, phone, address, postalCode, creditLimit, paymentTerms } = req.body;
    await customer.update({
      companyName:   companyName.trim(),
      contactPerson: contactPerson.trim(),
      email:         email.trim(),
      phone:         phone?.trim() || null,
      address:       address?.trim() || null,
      postalCode:    postalCode?.trim() || null,
      creditLimit:   parseFloat(creditLimit) || 0,
      paymentTerms:  parseInt(paymentTerms) || 30,
    });
    res.json({ success: true, data: customer });
  } catch {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id);
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found' });

    const invoiceCount = await Invoice.count({ where: { customerId: customer.id } });
    if (invoiceCount > 0) {
      return res.status(400).json({ success: false, message: 'Cannot delete customer with existing invoices' });
    }

    await customer.destroy();
    res.json({ success: true, message: 'Customer deleted' });
  } catch {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
