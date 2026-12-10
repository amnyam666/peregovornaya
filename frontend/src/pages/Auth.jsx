import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

function safeNext(raw) {
  if (!raw?.startsWith('/') || raw.startsWith('//')) return '/account';
  const url = new URL(raw, window.location.origin);
  if (url.origin !== window.location.origin || url.pathname.startsWith('/signin')) return '/account';
  return `${url.pathname}${url.search}${url.hash}`;
}

export default function Auth() {
  const [params] = useSearchParams();
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const next = safeNext(params.get('next'));
  const registration = params.get('mode') === 'register';
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  if (user) {
    navigate(next, { replace: true });
    return null;
  }

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    try {
      await api(registration ? '/api/register' : '/api/login', { method: 'POST', data: form });
      await refresh();
      navigate(next, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const link = `/signin?next=${encodeURIComponent(next)}`;

  return (
    <section className="mx-auto max-w-md px-4 py-16">
      <Link to="/#catalog" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-indigo-600">
        <ArrowLeft className="h-4 w-4" /> К каталогу
      </Link>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
        {registration ? 'Создать аккаунт' : 'Войти в аккаунт'}
      </h1>
      <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        {registration && (
          <label className="block text-sm font-medium text-slate-600">
            Ваше имя
            <input name="name" autoComplete="name" required minLength={2} maxLength={60}
              value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
          </label>
        )}
        <label className="block text-sm font-medium text-slate-600">
          Электронная почта
          <input type="email" autoComplete="email" required maxLength={200} placeholder="you@example.com"
            value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
        </label>
        <label className="block text-sm font-medium text-slate-600">
          Пароль
          <input type="password" autoComplete={registration ? 'new-password' : 'current-password'}
            required minLength={10} maxLength={128}
            value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
          {registration && <span className="mt-1 block text-xs font-normal text-slate-400">Минимум 10 символов</span>}
        </label>
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <button disabled={sending}
          className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50">
          {sending ? 'Подождите…' : registration ? 'Зарегистрироваться' : 'Войти'}
        </button>
        <p className="text-center text-sm text-slate-500 dark:text-slate-400">
          {registration ? (
            <>Есть аккаунт? <Link className="font-medium text-indigo-600 hover:underline" to={link}>Войдите</Link></>
          ) : (
            <>Впервые на сайте? <Link className="font-medium text-indigo-600 hover:underline" to={`${link}&mode=register`}>Зарегистрируйтесь</Link></>
          )}
        </p>
      </form>
    </section>
  );
}
