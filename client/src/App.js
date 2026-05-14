import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import Dashboard from './pages/Dashboard';
import CustomerList from './pages/CustomerList';
import CustomerForm from './pages/CustomerForm';
import InvoiceList from './pages/InvoiceList';
import CreateInvoice from './pages/CreateInvoice';
import InvoiceDetail from './pages/InvoiceDetail';
import RecordPayment from './pages/RecordPayment';
import PaymentHistory from './pages/PaymentHistory';
import OutstandingReport from './pages/OutstandingReport';
import AgeingReport from './pages/AgeingReport';
import ComingSoon from './pages/ComingSoon';
import CreditNoteList from './pages/CreditNoteList';
import CreateCreditNote from './pages/CreateCreditNote';
import DebitNoteList from './pages/DebitNoteList';
import CreateDebitNote from './pages/CreateDebitNote';
import AIReports from './pages/AIReports';
import PrivateRoute from './components/PrivateRoute';
import Layout from './components/Layout';

function ProtectedLayout({ children }) {
  return (
    <PrivateRoute>
      <Layout>{children}</Layout>
    </PrivateRoute>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<LoginPage />} />

        <Route path="/dashboard" element={<ProtectedLayout><Dashboard /></ProtectedLayout>} />

        <Route path="/customers" element={<ProtectedLayout><CustomerList /></ProtectedLayout>} />
        <Route path="/customers/new" element={<ProtectedLayout><CustomerForm /></ProtectedLayout>} />
        <Route path="/customers/edit/:id" element={<ProtectedLayout><CustomerForm /></ProtectedLayout>} />

        <Route path="/invoices" element={<ProtectedLayout><InvoiceList /></ProtectedLayout>} />
        <Route path="/invoices/new" element={<ProtectedLayout><CreateInvoice /></ProtectedLayout>} />
        <Route path="/invoices/edit/:id" element={<ProtectedLayout><CreateInvoice /></ProtectedLayout>} />
        <Route path="/invoices/:id" element={<ProtectedLayout><InvoiceDetail /></ProtectedLayout>} />

        <Route path="/payments" element={<ProtectedLayout><RecordPayment /></ProtectedLayout>} />
        <Route path="/payments/history" element={<ProtectedLayout><PaymentHistory /></ProtectedLayout>} />

        <Route path="/reports" element={<Navigate to="/reports/outstanding" replace />} />
        <Route path="/reports/outstanding" element={<ProtectedLayout><OutstandingReport /></ProtectedLayout>} />
        <Route path="/reports/ageing" element={<ProtectedLayout><AgeingReport /></ProtectedLayout>} />

        <Route path="/credit-notes" element={<ProtectedLayout><CreditNoteList /></ProtectedLayout>} />
        <Route path="/credit-notes/new" element={<ProtectedLayout><CreateCreditNote /></ProtectedLayout>} />
        <Route path="/credit-notes/edit/:id" element={<ProtectedLayout><CreateCreditNote /></ProtectedLayout>} />

        <Route path="/debit-notes" element={<ProtectedLayout><DebitNoteList /></ProtectedLayout>} />
        <Route path="/debit-notes/new" element={<ProtectedLayout><CreateDebitNote /></ProtectedLayout>} />
        <Route path="/debit-notes/edit/:id" element={<ProtectedLayout><CreateDebitNote /></ProtectedLayout>} />

        <Route path="/soa" element={<ProtectedLayout><ComingSoon title="Statement of Accounts" /></ProtectedLayout>} />
        <Route path="/ai-reports" element={<ProtectedLayout><AIReports /></ProtectedLayout>} />
        <Route path="/reminders" element={<ProtectedLayout><ComingSoon title="Reminders" /></ProtectedLayout>} />
        <Route path="/portal" element={<ProtectedLayout><ComingSoon title="Customer Portal" /></ProtectedLayout>} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
