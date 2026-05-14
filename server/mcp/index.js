require('dotenv').config({ path: require('path').join(__dirname, '../.env') });

const express = require('express');
const { sequelize } = require('../models');
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const z = require('zod');

const { getInvoices, getCustomers, getPayments, getArAgeing, getOutstanding, getCreditNotes } = require('../lib/arQueries');

const PORT = process.env.MCP_SERVER_PORT || 3001;

// ── MCP server factory ─────────────────────────────────────────────────────────

function buildMcpServer() {
  const server = new McpServer({
    name:    'TSH-AR-MCP',
    version: '1.0.0',
  });

  // 1. get_invoices
  server.tool(
    'get_invoices',
    'Retrieve AR invoices with optional filters. Returns invoice details including line items and customer information.',
    {
      status:     z.enum(['DRAFT','SENT','PAID','OVERDUE','PARTIALLY_PAID']).optional().describe('Filter by invoice status'),
      customerId: z.number().int().positive().optional().describe('Filter by customer ID'),
      startDate:  z.string().optional().describe('Invoice date range start (YYYY-MM-DD)'),
      endDate:    z.string().optional().describe('Invoice date range end (YYYY-MM-DD)'),
    },
    async (params) => {
      const data = await getInvoices(params);
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }
  );

  // 2. get_customers
  server.tool(
    'get_customers',
    'Retrieve customer list with outstanding balance and credit limit utilisation percentage.',
    {
      search:         z.string().optional().describe('Search by company name, contact person, or email'),
      hasOutstanding: z.boolean().optional().describe('true = only customers with outstanding balance; false = only fully paid customers'),
    },
    async (params) => {
      const data = await getCustomers(params);
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }
  );

  // 3. get_payments
  server.tool(
    'get_payments',
    'Retrieve payment records with invoice number and customer name.',
    {
      customerId: z.number().int().positive().optional().describe('Filter by customer ID'),
      invoiceId:  z.number().int().positive().optional().describe('Filter by invoice ID'),
      startDate:  z.string().optional().describe('Payment date range start (YYYY-MM-DD)'),
      endDate:    z.string().optional().describe('Payment date range end (YYYY-MM-DD)'),
    },
    async (params) => {
      const data = await getPayments(params);
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }
  );

  // 4. get_ar_ageing
  server.tool(
    'get_ar_ageing',
    'Get AR ageing analysis: outstanding amounts split into Current (0–30), 31–60, 61–90, and 90+ day buckets with totals and percentages.',
    {},
    async () => {
      const data = await getArAgeing();
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }
  );

  // 5. get_outstanding
  server.tool(
    'get_outstanding',
    'Get outstanding AR balances per customer with invoice-level breakdown and aging bucket classification.',
    {
      customerId: z.number().int().positive().optional().describe('Filter to a single customer by ID'),
    },
    async (params) => {
      const data = await getOutstanding(params);
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }
  );

  // 6. get_credit_notes
  server.tool(
    'get_credit_notes',
    'Retrieve credit notes with customer name and linked invoice. (Module coming soon — returns empty set in current schema.)',
    {
      status:     z.string().optional().describe('Filter by credit note status'),
      customerId: z.number().int().positive().optional().describe('Filter by customer ID'),
    },
    async (params) => {
      const data = await getCreditNotes(params);
      return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
    }
  );

  return server;
}

// ── Express HTTP server ────────────────────────────────────────────────────────

const app = express();
app.use(express.json());

app.post('/mcp', async (req, res) => {
  try {
    const server    = buildMcpServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('[MCP] Request error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error', message: err.message });
    }
  }
});

// SSE endpoint (GET /mcp) — required for some MCP clients
app.get('/mcp', async (req, res) => {
  try {
    const server    = buildMcpServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await server.connect(transport);
    await transport.handleRequest(req, res);
  } catch (err) {
    console.error('[MCP] SSE error:', err);
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
});

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    server: 'TSH-AR-MCP',
    version: '1.0.0',
    tools: ['get_invoices','get_customers','get_payments','get_ar_ageing','get_outstanding','get_credit_notes'],
    port: PORT,
  });
});

// ── Startup ────────────────────────────────────────────────────────────────────

sequelize.authenticate()
  .then(() => {
    console.log('[MCP] Database connected.');
    app.listen(PORT, () => {
      console.log(`[MCP] TSH AR MCP Server running on port ${PORT}`);
      console.log('[MCP] Endpoint: POST http://localhost:' + PORT + '/mcp');
      console.log('[MCP] Registered tools (6):');
      [
        '  1. get_invoices    — list invoices with line items',
        '  2. get_customers   — customers with outstanding & utilisation',
        '  3. get_payments    — payment records with invoice & customer',
        '  4. get_ar_ageing   — AR ageing bucket totals & percentages',
        '  5. get_outstanding — per-customer outstanding with invoice breakdown',
        '  6. get_credit_notes — credit notes (coming soon placeholder)',
      ].forEach(l => console.log('[MCP]' + l));
    });
  })
  .catch(err => {
    console.error('[MCP] Database connection failed:', err.message);
    process.exit(1);
  });
