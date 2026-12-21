import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api } from './lib/api';
import { match, navigate, usePath } from './lib/router';
import { Layout, type User } from './components/Layout';
import { Logo } from './components/ui';
import Login from './pages/Login';
import Overview from './pages/Overview';
import Sources from './pages/Sources';
import SourceDetail from './pages/SourceDetail';
import Graph from './pages/Graph';
import MapPage from './pages/MapPage';
import Analyze from './pages/Analyze';
import Cases from './pages/Cases';
import CaseDetail from './pages/CaseDetail';
import Security from './pages/Security';
import { useT } from './lib/i18n';

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const path = usePath();
  const t = useT();

  const load = useCallback(() => {
    api<{ user: User }>('/api/me').then((r) => setUser(r.user)).catch(() => setUser(null));
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const off = () => setUser(null);
    window.addEventListener('rg:unauth', off);
    return () => window.removeEventListener('rg:unauth', off);
  }, []);

  if (user === undefined) {
    return <div className="grid h-full place-items-center"><motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.4 }}><Logo /></motion.div></div>;
  }
  if (!user) return <Login onDone={(u) => { setUser(u); navigate('/'); }} />;

  const logout = async () => { try { await api('/api/logout', { method: 'POST' }); } finally { setUser(null); navigate('/'); } };
  const can = (...roles: User['role'][]) => roles.includes(user.role);

  let page: React.ReactNode = null;
  let m: Record<string, string> | null;
  if (path === '/') page = <Overview user={user} />;
  else if (path === '/sources' && can('analyst', 'supervisor')) page = <Sources />;
  else if ((m = match('/sources/:id', path)) && can('analyst', 'supervisor')) page = <SourceDetail id={m.id} />;
  else if (path === '/graph' && can('analyst', 'supervisor')) page = <Graph />;
  else if (path === '/map') page = <MapPage user={user} />;
  else if (path === '/analyze') page = <Analyze />;
  else if (path === '/cases') page = <Cases user={user} />;
  else if ((m = match('/cases/:id', path))) page = <CaseDetail id={m.id} user={user} />;
  else if (path === '/security' && can('supervisor')) page = <Security />;
  else page = (
    <div className="grid place-items-center py-24 text-center">
      <div className="num text-[64px] font-bold text-line-2">404</div>
      <p className="text-muted">{t("Sahifa topilmadi yoki sizga ruxsat yo'q", 'Страница не найдена или нет доступа')}</p>
    </div>
  );

  return (
    <Layout user={user} onLogout={logout}>
      <AnimatePresence mode="wait">
        <motion.div key={path} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.22 }}>
          {page}
        </motion.div>
      </AnimatePresence>
    </Layout>
  );
}
