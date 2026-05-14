const express  = require('express');
const Anthropic = require('@anthropic-ai/sdk');
const auth      = require('../middleware/auth');
const { getInvoices, getCustomers, getPayments, getArAgeing, getOutstanding, getCreditNotes } = require('../lib/arQueries');

const router = express.Router();
router.use(auth);

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL  = 'claude-sonnet-4-5';

const SYSTEM_PROMPT = `You are an AR analytics assistant for TSH Synergy. \
You have tools to query the database. Analyze the data and provide actionable insights. \
Format tables using markdown. Be concise.`;

const TOOLS = [
  {
    name: 'get_invoices',
    description: 'Retrieve AR invoices with optional filters. Returns invoice details including line items and customer information.',
    input_schema: {
      type: 'object',
      properties: {
        status:     { type: 'string', enum: ['DRAFT','SENT','PAID','OVERDUE','PARTIALLY_PAID'], description: 'Filter by invoice status' },
        customerId: { type: 'number', description: 'Filter by customer ID' },
        startDate:  { type: 'string', description: 'Invoice date range start (YYYY-MM-DD)' },
        endDate:    { type: 'string', description: 'Invoice date range end (YYYY-MM-DD)' },
      },
    },
  },
  {
    name: 'get_customers',
    description: 'Retrieve customer list with outstanding balance and credit limit utilisation percentage.',
    input_schema: {
      type: 'object',
      properties: {
        search:         { type: 'string',  description: 'Search by company name, contact person, or email' },
        hasOutstanding: { type: 'boolean', description: 'true = only customers with outstanding balance' },
      },
    },
  },
  {
    name: 'get_payments',
    description: 'Retrieve payment records with invoice number and customer name.',
    input_schema: {
      type: 'object',
      properties: {
        customerId: { type: 'number', description: 'Filter by customer ID' },
        invoiceId:  { type: 'number', description: 'Filter by invoice ID' },
        startDate:  { type: 'string', description: 'Payment date range start (YYYY-MM-DD)' },
        endDate:    { type: 'string', description: 'Payment date range end (YYYY-MM-DD)' },
      },
    },
  },
  {
    name: 'get_ar_ageing',
    description: 'Get AR ageing analysis: outstanding amounts split into Current (0–30), 31–60, 61–90, and 90+ day buckets with totals and percentages.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'get_outstanding',
    description: 'Get outstanding AR balances per customer with invoice-level breakdown and aging bucket classification.',
    input_schema: {
      type: 'object',
      properties: {
        customerId: { type: 'number', description: 'Filter to a single customer by ID' },
      },
    },
  },
  {
    name: 'get_credit_notes',
    description: 'Retrieve credit notes with customer name and linked invoice.',
    input_schema: {
      type: 'object',
      properties: {
        status:     { type: 'string',  description: 'Filter by credit note status' },
        customerId: { type: 'number',  description: 'Filter by customer ID' },
      },
    },
  },
];

async function executeTool(name, input) {
  switch (name) {
    case 'get_invoices':     return getInvoices(input);
    case 'get_customers':    return getCustomers(input);
    case 'get_payments':     return getPayments(input);
    case 'get_ar_ageing':    return getArAgeing(input);
    case 'get_outstanding':  return getOutstanding(input);
    case 'get_credit_notes': return getCreditNotes(input);
    default: throw new Error(`Unknown tool: ${name}`);
  }
}

// POST /api/ai/query
router.post('/query', async (req, res) => {
  const { question } = req.body;
  if (!question || !question.trim()) {
    return res.status(400).json({ success: false, message: 'Question is required' });
  }

  const messages = [{ role: 'user', content: question.trim() }];

  try {
    // Agentic loop — Claude may call multiple tools before giving a final answer
    for (let turn = 0; turn < 10; turn++) {
      const response = await client.messages.create({
        model:      MODEL,
        max_tokens: 4096,
        system:     SYSTEM_PROMPT,
        tools:      TOOLS,
        messages,
      });

      messages.push({ role: 'assistant', content: response.content });

      if (response.stop_reason === 'end_turn') {
        const text = response.content
          .filter(b => b.type === 'text')
          .map(b => b.text)
          .join('\n')
          .trim();
        return res.json({ success: true, data: { response: text } });
      }

      if (response.stop_reason === 'tool_use') {
        const toolResults = [];
        for (const block of response.content) {
          if (block.type !== 'tool_use') continue;
          try {
            const result = await executeTool(block.name, block.input);
            toolResults.push({
              type:        'tool_result',
              tool_use_id: block.id,
              content:     JSON.stringify(result),
            });
          } catch (err) {
            toolResults.push({
              type:        'tool_result',
              tool_use_id: block.id,
              is_error:    true,
              content:     err.message,
            });
          }
        }
        messages.push({ role: 'user', content: toolResults });
        continue;
      }

      // Unexpected stop reason
      break;
    }

    res.status(500).json({ success: false, message: 'AI did not produce a final response' });
  } catch (err) {
    console.error('[AI] Error:', err.message);
    const msg = err.status === 401
      ? 'Invalid Anthropic API key — set ANTHROPIC_API_KEY in server/.env'
      : err.message || 'AI query failed';
    res.status(500).json({ success: false, message: msg });
  }
});

module.exports = router;
