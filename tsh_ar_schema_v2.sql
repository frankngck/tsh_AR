-- ============================================================
-- TSH Synergy Pte Ltd
-- Accounts Receivable (AR) Module — Stage 1 Database Schema
-- Updated: AI Features + SOA Automation + Customer Portal
-- MySQL 8 | Compatible with AP module for future integration
-- ============================================================

CREATE DATABASE IF NOT EXISTS tsh_ar;
USE tsh_ar;

-- ============================================================
-- INTEGRATION NOTE: When merging AR and AP into a single DB,
-- the `users` table is shared. Add a `module` ENUM column
-- ('AR','AP','BOTH') to control access per module.
-- All monetary fields use DECIMAL(12,2) for consistency.
-- All timestamps use Sequelize-managed createdAt/updatedAt.
-- GST rate: 9% (configurable via process.env.GST_RATE).
-- ============================================================

-- ============================================================
-- Table 1: users
-- Authentication and role-based access control.
-- Identical structure to AP module for integration.
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
    id          INT           AUTO_INCREMENT PRIMARY KEY,
    email       VARCHAR(255)  NOT NULL UNIQUE,
    password    VARCHAR(255)  NOT NULL,                -- bcryptjs hashed
    name        VARCHAR(100)  NOT NULL,
    role        ENUM('admin','user') NOT NULL DEFAULT 'user',
    createdAt   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
                              ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- Table 2: customers
-- Customer master data for invoicing and receivables.
-- ============================================================
CREATE TABLE IF NOT EXISTS customers (
    id              INT             AUTO_INCREMENT PRIMARY KEY,
    companyName     VARCHAR(200)    NOT NULL,
    contactPerson   VARCHAR(100)    NOT NULL,
    email           VARCHAR(255)    NOT NULL,
    phone           VARCHAR(20)     NULL,
    address         VARCHAR(500)    NULL,
    postalCode      VARCHAR(10)     NULL,
    creditLimit     DECIMAL(12,2)   NULL DEFAULT 0.00,
    paymentTerms    INT             NULL DEFAULT 30,    -- days
    createdAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- Table 3: invoices
-- Sales invoice headers. Status lifecycle:
-- DRAFT → SENT → PAID / OVERDUE / PARTIALLY_PAID
-- ============================================================
CREATE TABLE IF NOT EXISTS invoices (
    id              INT             AUTO_INCREMENT PRIMARY KEY,
    invoiceNumber   VARCHAR(20)     NOT NULL UNIQUE,    -- INV-YYYY-NNN
    customerId      INT             NOT NULL,
    invoiceDate     DATE            NOT NULL,
    dueDate         DATE            NOT NULL,
    subtotal        DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    gstAmount       DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    total           DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    amountPaid      DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    status          ENUM('DRAFT','SENT','PAID','OVERDUE','PARTIALLY_PAID')
                    NOT NULL DEFAULT 'DRAFT',
    notes           TEXT            NULL,
    createdAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (customerId) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- Table 4: invoice_items
-- Line items per invoice. amount = quantity × unitPrice
-- ============================================================
CREATE TABLE IF NOT EXISTS invoice_items (
    id              INT             AUTO_INCREMENT PRIMARY KEY,
    invoiceId       INT             NOT NULL,
    description     VARCHAR(500)    NOT NULL,
    quantity        INT             NOT NULL,
    unitPrice       DECIMAL(12,2)   NOT NULL,
    amount          DECIMAL(12,2)   NOT NULL,
    createdAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (invoiceId) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- Table 5: payments
-- Incoming payments from customers against invoices.
-- When recorded: invoice.amountPaid updated, status recalculated.
-- ============================================================
CREATE TABLE IF NOT EXISTS payments (
    id                INT             AUTO_INCREMENT PRIMARY KEY,
    invoiceId         INT             NOT NULL,
    paymentDate       DATE            NOT NULL,
    amount            DECIMAL(12,2)   NOT NULL,
    method            ENUM('BANK_TRANSFER','CHEQUE','GIRO','TELEGRAPHIC_TRANSFER')
                      NOT NULL,
    referenceNumber   VARCHAR(50)     NULL,
    notes             TEXT            NULL,
    createdAt         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                      ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (invoiceId) REFERENCES invoices(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- Table 6: credit_notes (NEW — Stage 1 AI Enhancement)
-- Credit notes issued to customers, linked to an invoice.
-- Status lifecycle: DRAFT → APPROVED → APPLIED
-- ============================================================
CREATE TABLE IF NOT EXISTS credit_notes (
    id              INT             AUTO_INCREMENT PRIMARY KEY,
    cnNumber        VARCHAR(20)     NOT NULL UNIQUE,    -- CN-YYYY-NNN
    customerId      INT             NOT NULL,
    invoiceId       INT             NULL,               -- optional link to original invoice
    cnDate          DATE            NOT NULL,
    subtotal        DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    gstAmount       DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    total           DECIMAL(12,2)   NOT NULL DEFAULT 0.00,
    status          ENUM('DRAFT','APPROVED','APPLIED')
                    NOT NULL DEFAULT 'DRAFT',
    reason          VARCHAR(255)    NULL,               -- reason for credit
    notes           TEXT            NULL,
    createdAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (customerId) REFERENCES customers(id),
    FOREIGN KEY (invoiceId) REFERENCES invoices(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- Table 7: soa_dispatch_logs (NEW — n8n SOA Automation)
-- Tracks every SOA email sent via n8n workflow.
-- ============================================================
CREATE TABLE IF NOT EXISTS soa_dispatch_logs (
    id              INT             AUTO_INCREMENT PRIMARY KEY,
    customerId      INT             NOT NULL,
    sentAt          DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status          ENUM('SENT','FAILED','PENDING')
                    NOT NULL DEFAULT 'PENDING',
    emailTo         VARCHAR(255)    NOT NULL,
    pdfUrl          VARCHAR(500)    NULL,               -- path to stored PDF
    invoiceCount    INT             NULL DEFAULT 0,     -- number of invoices in SOA
    totalOutstanding DECIMAL(12,2)  NULL DEFAULT 0.00,  -- total amount in SOA
    errorMessage    TEXT            NULL,               -- null if success
    createdAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customerId) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- Table 8: soa_configs (NEW — n8n Schedule Configuration)
-- Stores SOA automation schedule. Typically one row only.
-- ============================================================
CREATE TABLE IF NOT EXISTS soa_configs (
    id              INT             AUTO_INCREMENT PRIMARY KEY,
    frequency       ENUM('MONTHLY','WEEKLY','DAILY')
                    NOT NULL DEFAULT 'WEEKLY',
    dayOfWeek       INT             NULL DEFAULT 1,     -- 0=Sun, 1=Mon ... 6=Sat
    dayOfMonth      INT             NULL DEFAULT 1,     -- for MONTHLY frequency
    timeOfDay       VARCHAR(5)      NOT NULL DEFAULT '08:00', -- HH:MM format
    emailSubject    VARCHAR(255)    NOT NULL DEFAULT 'Statement of Account - TSH Synergy Pte Ltd',
    isActive        BOOLEAN         NOT NULL DEFAULT TRUE,
    updatedBy       INT             NULL,               -- FK to users.id (who last changed)
    createdAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- Table 9: customer_portal_users (NEW — Customer Portal Auth)
-- Separate auth for customers accessing the self-service portal.
-- ============================================================
CREATE TABLE IF NOT EXISTS customer_portal_users (
    id              INT             AUTO_INCREMENT PRIMARY KEY,
    customerId      INT             NOT NULL,
    email           VARCHAR(255)    NOT NULL UNIQUE,
    password        VARCHAR(255)    NOT NULL,           -- bcryptjs hashed
    lastLogin       DATETIME        NULL,
    isActive        BOOLEAN         NOT NULL DEFAULT TRUE,
    createdAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                    ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (customerId) REFERENCES customers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
-- Sample Data: Admin User
-- Password: password123 (bcrypt hashed)
-- ============================================================
INSERT INTO users (email, password, name, role) VALUES
('admin@tsh.sg', '$2a$10$xPBMHNqLg5Wnv2IqB7fZPOIGfjfNk.H3JMlhfT5Fj8YcqXjPW2lC', 'Admin', 'admin');

-- ============================================================
-- Sample Data: Customers
-- ============================================================
INSERT INTO customers (companyName, contactPerson, email, phone, creditLimit, paymentTerms) VALUES
('Flex Electronics Pte Ltd', 'James Lim', 'james@flex.sg', '+65 6123 4567', 50000.00, 30),
('Seagate Technology', 'Sarah Tan', 'sarah@seagate.com', '+65 6234 5678', 100000.00, 60),
('Venture Corp Ltd', 'David Wong', 'david@venture.sg', '+65 6345 6789', 75000.00, 45),
('Beyonics Pte Ltd', 'Lisa Chen', 'lisa@beyonics.sg', '+65 6456 7890', 30000.00, 30),
('Hi-P International', 'Michael Teo', 'michael@hip.sg', '+65 6567 8901', 80000.00, 45),
('Jabil Singapore', 'Karen Goh', 'karen@jabil.sg', '+65 6678 9012', 120000.00, 60),
('Sanmina Corp', 'Andy Loh', 'andy@sanmina.sg', '+65 6789 0123', 60000.00, 30);

-- ============================================================
-- Sample Data: Default SOA Config
-- ============================================================
INSERT INTO soa_configs (frequency, dayOfWeek, timeOfDay, emailSubject, isActive) VALUES
('WEEKLY', 1, '08:00', 'Statement of Account - TSH Synergy Pte Ltd', TRUE);

-- ============================================================
-- Verification
-- ============================================================
-- SHOW TABLES;
-- SELECT COUNT(*) AS table_count FROM information_schema.tables WHERE table_schema = 'tsh_ar';
-- Expected: 9 tables
