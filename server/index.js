require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { sequelize } = require('./models');

const app = express();

app.use(cors());
app.use(express.json());

app.use('/api/auth',         require('./routes/auth'));
app.use('/api/dashboard',    require('./routes/dashboard'));
app.use('/api/customers',    require('./routes/customers'));
app.use('/api/invoices',     require('./routes/invoices'));
app.use('/api/payments',     require('./routes/payments'));
app.use('/api/reports',      require('./routes/reports'));
app.use('/api/credit-notes', require('./routes/creditNotes'));
app.use('/api/debit-notes',  require('./routes/debitNotes'));
app.use('/api/ai',           require('./routes/ai'));

app.get('/api/health', async (req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ status: 'ok', db: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', db: err.message });
  }
});

const PORT = process.env.PORT || 5000;

sequelize.sync({ alter: true }).then(() => {
  console.log('All models synced.');
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}).catch(err => {
  console.error('DB sync failed:', err.message);
  process.exit(1);
});
