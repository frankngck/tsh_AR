export default function ComingSoon({ title }) {
  return (
    <div style={styles.wrapper}>
      <div style={styles.icon}>🚧</div>
      <h2 style={styles.title}>{title}</h2>
      <p style={styles.sub}>This feature is coming soon.</p>
    </div>
  );
}

const styles = {
  wrapper: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '60vh',
    padding: '3rem 2rem',
    textAlign: 'center',
  },
  icon: { fontSize: '3.5rem', marginBottom: '1rem' },
  title: { margin: '0 0 0.5rem', fontSize: '1.5rem', fontWeight: 700, color: '#1B3A4B' },
  sub: { margin: 0, color: '#6b7280', fontSize: '0.95rem' },
};
