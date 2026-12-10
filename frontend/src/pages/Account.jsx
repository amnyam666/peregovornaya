import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, MessageSquare, Plus, ShieldCheck, Users } from 'lucide-react';
import { api, ROLES } from '../api.js';
import { useAuth } from '../auth.jsx';
import { StatusBadge } from '../components/RoomCard.jsx';
import { useToast } from '../toast.jsx';

export function AccountTabs() {
  const { user, isStaff } = useAuth();
  const items = [
    ['/account', 'Мои объявления'],
    ['/account/chat', 'Сообщения'],
  ];
  if (isStaff) items.push(['/moderation', 'Модерация']);
  if (user?.role === 'admin') items.push(['/users', 'Пользователи']);
  const cls = ({ isActive }) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${isActive ? 'bg-indigo-600 text-white' : 'border border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`;
  return (
    <nav className="flex flex-wrap gap-2">
      {items.map(([to, label]) => <NavLink key={to} to={to} end={to === '/account'} className={cls}>{label}</NavLink>)}
    </nav>
  );
}

export default function Account() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [rooms, setRooms] = useState(null);

  useEffect(() => {
    api('/api/mine').then(setRooms).catch((e) => toast(e.message));
  }, []); // eslint-disable-line

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Личный кабинет</h1>
          <p className="mt-1 text-sm text-slate-500">{user?.name} · {ROLES[user?.role]}</p>
        </div>
        <button onClick={handleLogout}
          className="flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
          <LogOut className="h-4 w-4" /> Выйти
        </button>
      </div>
      <div className="mt-6"><AccountTabs /></div>

      <div className="mt-8 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-900">Мои объявления</h2>
        {rooms?.length > 0 && (
          <Link to="/add" className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 dark:hover:bg-indigo-500">
            <Plus className="h-4 w-4" /> Добавить помещение
          </Link>
        )}
      </div>

      <div className="mt-4">
        {rooms === null && <p className="text-sm text-slate-500">Загрузка…</p>}
        {rooms?.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center dark:border-slate-700 dark:bg-slate-900">
            <h3 className="font-semibold text-slate-900">У вас пока нет объявлений</h3>
            <p className="mt-1 text-sm text-slate-500">Добавьте своё рабочее помещение, чтобы отправить его на модерацию.</p>
            <Link to="/add" className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 dark:hover:bg-indigo-500">
              <Plus className="h-4 w-4" /> Добавить помещение
            </Link>
          </div>
        )}
        {rooms?.length > 0 && (
          <div className="space-y-3">
            {rooms.map((room) => (
              <div key={room.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <img src={room.photos[0]} alt="" className="h-16 w-20 rounded-lg object-cover" />
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-slate-900">
                    <Link to={`/rooms/${room.id}`} className="hover:text-indigo-600">{room.title}</Link>
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <StatusBadge status={room.status} />
                    {room.moderatorNote && (
                      <span className="text-xs text-slate-500">Комментарий модератора · {room.moderatorNote}</span>
                    )}
                  </div>
                </div>
                <Link to={`/edit/${room.id}`}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                  Редактировать
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
