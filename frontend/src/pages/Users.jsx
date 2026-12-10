import { useEffect, useState } from 'react';
import { User as UserIcon } from 'lucide-react';
import { api, ROLES } from '../api.js';
import { useAuth } from '../auth.jsx';
import { AccountTabs } from './Account.jsx';
import { useToast } from '../toast.jsx';

export default function Users() {
  const { user } = useAuth();
  const toast = useToast();
  const [people, setPeople] = useState(null);
  const [busy, setBusy] = useState('');

  const load = () => api('/api/users').then(setPeople).catch((e) => toast(e.message));
  useEffect(() => { if (user?.role === 'admin') load(); }, [user]); // eslint-disable-line

  const setRole = async (person, role) => {
    setBusy(person.id);
    try {
      await api(`/api/users/${encodeURIComponent(person.id)}`, { method: 'POST', data: { role } });
      toast('Роль обновлена.');
      await load();
    } catch (e) { toast(e.message); }
    finally { setBusy(''); }
  };

  if (user?.role !== 'admin') {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-slate-900">Доступ запрещён</h1>
        <p className="mt-2 text-slate-500">Этот раздел доступен только администратору.</p>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Пользователи</h1>
      <p className="mt-1 text-sm text-slate-500">Назначайте модераторов из числа зарегистрированных пользователей.</p>
      <div className="mt-6"><AccountTabs /></div>

      <div className="mt-8 space-y-3">
        {people === null && <p className="text-sm text-slate-500">Загрузка…</p>}
        {people?.map((person) => (
          <div key={person.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
              <UserIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-slate-900">{person.name}</h3>
              <p className="text-sm text-slate-500">{person.email}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                {ROLES[person.role]}
              </span>
              {person.role !== 'admin' && (
                <button onClick={() => setRole(person, person.role === 'user' ? 'moderator' : 'user')}
                  disabled={busy === person.id}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                  {person.role === 'user' ? 'Назначить модератором' : 'Снять роль модератора'}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
