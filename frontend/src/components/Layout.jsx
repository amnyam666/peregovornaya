import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Bell, Building2, CheckCheck, MapPin, Menu, MessageSquare, Moon, Plus, Sun, User, X } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

const dateTime = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

const KIND_ICONS = {
  published: '✓',
  changes: '!',
  review: '★',
  message: '✉',
};

function NotificationBell() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const load = () => {
    if (!user) return;
    api('/api/notifications').then(setData).catch(() => {});
  };

  useEffect(() => {
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [user]); // eslint-disable-line

  useEffect(() => {
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  if (!user) return null;

  const openNotification = async (item) => {
    setOpen(false);
    await api('/api/notifications/read', { method: 'POST' }).catch(() => {});
    load();
    if (item.link) navigate(item.link);
  };

  const markAll = async () => {
    await api('/api/notifications/read', { method: 'POST' }).catch(() => {});
    load();
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-label="Уведомления"
        className="relative rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200">
        <Bell className="h-5 w-5" />
        {data?.unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {data.unread > 9 ? '9+' : data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-50 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <strong className="text-sm text-slate-900 dark:text-slate-100">Уведомления</strong>
            {data?.unread > 0 && (
              <button onClick={markAll} className="flex items-center gap-1 text-xs text-indigo-600 hover:underline dark:text-indigo-400">
                <CheckCheck className="h-3.5 w-3.5" /> Прочитать все
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {data === null && <p className="px-4 py-6 text-center text-sm text-slate-400">Загрузка…</p>}
            {data?.items.length === 0 && <p className="px-4 py-6 text-center text-sm text-slate-400">Уведомлений нет</p>}
            {data?.items.map((item) => (
              <button key={item.id} onClick={() => openNotification(item)}
                className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800 ${item.read ? 'opacity-60' : ''}`}>
                <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  item.kind === 'published' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                  : item.kind === 'changes' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                  : item.kind === 'review' ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300'
                  : item.kind === 'deleted' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300'
                  : 'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300'
                }`}>
                  {KIND_ICONS[item.kind] ?? '•'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-slate-800 dark:text-slate-200">{item.text}</span>
                  <span className="mt-0.5 block text-xs text-slate-400">{dateTime.format(item.created)}</span>
                </span>
                {!item.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500" />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-bold tracking-tight text-slate-900 dark:text-slate-100">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
        <Building2 className="h-5 w-5" />
      </span>
      <span className="text-sm uppercase tracking-widest">Переговорная</span>
    </Link>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const navClass = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'}`;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex">
            <NavLink to="/" end className={navClass}>Каталог</NavLink>
            <NavLink to="/add" className={navClass}>Владельцам</NavLink>
            {user && <NavLink to="/account/chat" className={navClass}>Сообщения</NavLink>}
          </nav>
          <div className="hidden items-center gap-2 md:flex">
            <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
              <MapPin className="h-3.5 w-3.5" /> Санкт-Петербург
            </span>
            <NotificationBell />
            <button onClick={toggleTheme} aria-label="Переключить тему"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200">
              {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <Link to={user ? '/account' : '/signin'}
              className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
              <User className="h-4 w-4" /> {user ? 'Кабинет' : 'Войти'}
            </Link>
            <Link to="/add"
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-indigo-700">
              <Plus className="h-4 w-4" /> Объявление
            </Link>
          </div>
          <div className="flex items-center gap-1 md:hidden">
            <NotificationBell />
            <button onClick={toggleTheme} aria-label="Переключить тему"
              className="rounded-lg p-2 text-slate-500 dark:text-slate-400">
              {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800" onClick={() => setOpen(!open)} aria-label="Меню">
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {open && (
          <nav className="border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-col gap-1">
              <NavLink to="/" end className={navClass} onClick={() => setOpen(false)}>Каталог</NavLink>
              <NavLink to="/add" className={navClass} onClick={() => setOpen(false)}>Владельцам</NavLink>
              {user && <NavLink to="/account/chat" className={navClass} onClick={() => setOpen(false)}>Сообщения</NavLink>}
              <Link to={user ? '/account' : '/signin'} className={navClass} onClick={() => setOpen(false)}>
                {user ? 'Кабинет' : 'Войти'}
              </Link>
              {user && (
                <button onClick={() => { setOpen(false); handleLogout(); }} className="rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800">
                  Выйти
                </button>
              )}
            </div>
          </nav>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
          <Logo />
          <span className="flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400">
            <MapPin className="h-4 w-4" /> Санкт-Петербург
          </span>
          <nav className="flex gap-4 text-sm text-slate-500 dark:text-slate-400">
            <Link to="/" className="hover:text-slate-900 dark:hover:text-slate-100">Каталог</Link>
            <Link to="/add" className="hover:text-slate-900 dark:hover:text-slate-100">Разместить объявление</Link>
            {user && <Link to="/account/chat" className="flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100"><MessageSquare className="h-4 w-4" />Сообщения</Link>}
          </nav>
        </div>
      </footer>
    </div>
  );
}
