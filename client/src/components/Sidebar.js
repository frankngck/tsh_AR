import { Link, useNavigate, useLocation } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/dashboard',           label: 'Dashboard',    icon: '🏠' },
  { to: '/customers',           label: 'Customers',    icon: '👥' },
  { to: '/invoices',            label: 'Invoices',     icon: '📄' },
  { to: '/credit-notes',        label: 'Credit Notes', icon: '📝' },
  { to: '/debit-notes',         label: 'Debit Notes',  icon: '🧾' },
  { to: '/payments',            label: 'Payments',     icon: '💳' },
  { to: '/reports/outstanding', label: 'Reports',      icon: '📊', matchPrefix: '/reports' },
  { to: '/soa',                 label: 'SOA',          icon: '📋' },
  { to: '/ai-reports',          label: 'AI Reports',   icon: '✨' },
  { to: '/reminders',           label: 'Reminders',    icon: '🔔' },
  { to: '/portal',              label: 'Portal',       icon: '🌐' },
];

export default function Sidebar() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  const isActive = ({ to, matchPrefix }) => {
    const p = location.pathname;
    if (matchPrefix) return p.startsWith(matchPrefix);
    return p === to || p.startsWith(to + '/');
  };

  return (
    <aside style={styles.sidebar}>
      <div style={styles.logoArea}>
        <div style={styles.logoIcon}>TSH</div>
        <div style={styles.logoText}>AR System</div>
      </div>

      <nav style={styles.navList}>
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            style={{ ...styles.navLink, ...(isActive(item) ? styles.activeLink : {}) }}
          >
            <span style={styles.navIcon}>{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>

      <div style={styles.bottomArea}>
        <div style={styles.userInfo}>
          <span style={styles.userDot}>●</span>
          <span style={styles.userName}>{user.name || 'User'}</span>
        </div>
        <button onClick={logout} style={styles.logoutBtn}>Logout</button>
      </div>
    </aside>
  );
}

const styles = {
  sidebar: {
    position: 'fixed',
    top: 0,
    left: 0,
    width: 220,
    height: '100vh',
    backgroundColor: '#1B3A4B',
    color: '#fff',
    display: 'flex',
    flexDirection: 'column',
    zIndex: 100,
    boxShadow: '2px 0 8px rgba(0,0,0,0.2)',
  },
  logoArea: {
    padding: '1.25rem 1rem',
    borderBottom: '1px solid rgba(255,255,255,0.1)',
    display: 'flex',
    alignItems: 'center',
    gap: '0.6rem',
  },
  logoIcon: {
    backgroundColor: '#0D9488',
    color: '#fff',
    fontWeight: 700,
    fontSize: '0.78rem',
    width: 34,
    height: 34,
    borderRadius: 7,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    letterSpacing: '0.05em',
  },
  logoText: {
    fontWeight: 700,
    fontSize: '0.92rem',
    color: '#fff',
    lineHeight: 1.2,
  },
  navList: {
    flex: 1,
    padding: '0.5rem 0',
    overflowY: 'auto',
  },
  navLink: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.7rem',
    padding: '0.6rem 1rem',
    color: '#94b8c8',
    textDecoration: 'none',
    fontSize: '0.875rem',
    fontWeight: 500,
    transition: 'background 0.15s, color 0.15s',
    margin: '1px 0.5rem',
    borderRadius: 6,
  },
  activeLink: {
    backgroundColor: '#0D9488',
    color: '#fff',
  },
  navIcon: {
    fontSize: '1rem',
    width: 22,
    textAlign: 'center',
    flexShrink: 0,
  },
  bottomArea: {
    padding: '0.85rem 1rem',
    borderTop: '1px solid rgba(255,255,255,0.1)',
  },
  userInfo: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.45rem',
    marginBottom: '0.55rem',
    overflow: 'hidden',
  },
  userDot: {
    color: '#0D9488',
    fontSize: '0.55rem',
    flexShrink: 0,
  },
  userName: {
    fontSize: '0.8rem',
    color: '#94b8c8',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  logoutBtn: {
    width: '100%',
    padding: '0.42rem 0',
    backgroundColor: 'transparent',
    border: '1px solid rgba(255,255,255,0.18)',
    color: '#94b8c8',
    borderRadius: 5,
    cursor: 'pointer',
    fontSize: '0.82rem',
    fontWeight: 500,
  },
};
