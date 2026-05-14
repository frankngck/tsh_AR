require('dotenv').config();
const { Sequelize } = require('sequelize');

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASSWORD,
  {
    host: process.env.DB_HOST,
    dialect: 'mysql',
    logging: false,
  }
);

const User        = require('./User')(sequelize);
const Customer    = require('./Customer')(sequelize);
const Invoice     = require('./Invoice')(sequelize);
const InvoiceItem = require('./InvoiceItem')(sequelize);
const Payment     = require('./Payment')(sequelize);
const CreditNote  = require('./CreditNote')(sequelize);
const DebitNote   = require('./DebitNote')(sequelize);

// Associations
Customer.hasMany(Invoice,     { foreignKey: 'customerId', onDelete: 'RESTRICT' });
Invoice.belongsTo(Customer,   { foreignKey: 'customerId' });

Invoice.hasMany(InvoiceItem,  { foreignKey: 'invoiceId', onDelete: 'CASCADE' });
InvoiceItem.belongsTo(Invoice,{ foreignKey: 'invoiceId' });

Invoice.hasMany(Payment,      { foreignKey: 'invoiceId', onDelete: 'RESTRICT' });
Payment.belongsTo(Invoice,    { foreignKey: 'invoiceId' });

CreditNote.belongsTo(Customer, { foreignKey: 'customerId' });
Customer.hasMany(CreditNote,   { foreignKey: 'customerId' });
CreditNote.belongsTo(Invoice,  { foreignKey: 'invoiceId' });
Invoice.hasMany(CreditNote,    { foreignKey: 'invoiceId' });

DebitNote.belongsTo(Customer, { foreignKey: 'customerId' });
Customer.hasMany(DebitNote,   { foreignKey: 'customerId' });
DebitNote.belongsTo(Invoice,  { foreignKey: 'invoiceId' });
Invoice.hasMany(DebitNote,    { foreignKey: 'invoiceId' });

module.exports = { sequelize, User, Customer, Invoice, InvoiceItem, Payment, CreditNote, DebitNote };
