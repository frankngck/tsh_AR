import Sidebar from './Sidebar';

export default function Layout({ children }) {
  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar />
      <main style={{ marginLeft: 220, flex: 1, backgroundColor: '#f3f4f6', minHeight: '100vh' }}>
        {children}
      </main>
    </div>
  );
}
