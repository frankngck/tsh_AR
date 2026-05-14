import { NavLink, useNavigate } from 'react-router-dom';

const links = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/customers', label: 'Customers' },
  { to: '/invoices', label: 'Invoices' },
  { to: '/payments', label: 'Payments' },
  { to: '/reports/outstanding', label: 'Reports' },
];

export default function Navbar() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem('user') || '{}');

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  return (
    <nav style={styles.nav}>
      <span style={styles.brand}>TSH Synergy AR</span>
      <div style={styles.links}>
        {links.map(({ to, label }) => (
          <NavLink
            key={to}
            to={to}
            style={({ isActive }) => ({
              ...styles.link,
              ...(isActive ? styles.activeLink : {}),
            })}
          >
            {label}
          </NavLink>
        ))}
      </div>
      <div style={styles.right}>
        <span style={styles.userLabel}>{user.name}</span>
        <button onClick={logout} style={styles.logoutBtn}>Logout</button>
      </div>
    </nav>
  );
}

const styles = {
  nav: {
    display: 'flex',
    alignItems: 'center',
    backgroundColor: '#1e3a5f',
    color: '#fff',
    padding: '0 1.5rem',
    height: '56px',
    gap: '1.5rem',
  },
  brand: {
    fontWeight: 700,
    fontSize: '1.05rem',
    color: '#fff',
    whiteSpace: 'nowrap',
    marginRight: '1rem',
  },
  links: {
    display: 'flex',
    gap: '0.25rem',
    flex: 1,
  },
  link: {
    color: '#cbd5e1',
    textDecoration: 'none',
    padding: '0.4rem 0.85rem',
    borderRadius: '4px',
    fontSize: '0.9rem',
    fontWeight: 500,
  },
  activeLink: {
    color: '#fff',
    backgroundColor: '#2d5a8e',
  },
  right: {
    display: 'flex',
    alignItems: 'center',
    gap: '1rem',
    marginLeft: 'auto',
  },
  userLabel: {
    fontSize: '0.875rem',
    color: '#cbd5e1',
  },
  logoutBtn: {
    padding: '0.35rem 0.9rem',
    backgroundColor: 'transparent',
    border: '1px solid #4a7aab',
    color: '#cbd5e1',
    borderRadius: '4px',
    cursor: 'pointer',
    fontSize: '0.85rem',
  },
};
