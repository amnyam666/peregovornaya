import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, money } from '../api.js';
import { AccountTabs } from './Account.jsx';
import { useToast } from '../toast.jsx';

export default function Moderation() {
  const toast = useToast();
  const [rooms, setRooms] = useState(null);
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState('');

  const load = () => api('/api/moderation').then(setRooms).catch((e) => toast(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line

  const decide = async (room, status) => {
    setBusy(room.id);
    try {
      await api(`/api/moderation/${room.id}`, {
        method: 'POST',
        data: { status, note: notes[room.id] ?? '', version: room.version },
      });
      toast(status === 'published' ? 'Объявление опубликовано.' : 'Объявление возвращено автору.');
      await load();
    } catch (e) { toast(e.message); }
    finally { setBusy(''); }
  };

  return (
    <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Модерация</h1>
      <p className="mt-1 text-sm text-slate-500">Проверьте фотографии, описание и условия аренды.</p>
      <div className="mt-6"><AccountTabs /></div>

      <div className="mt-8 space-y-4">
        {rooms === null && <p className="text-sm text-slate-500">Загрузка…</p>}
        {rooms?.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center dark:border-slate-700 dark:bg-slate-900">
            <h3 className="font-semibold text-slate-900">Очередь пуста</h3>
            <p className="mt-1 text-sm text-slate-500">Новые объявления появятся здесь после отправки на проверку.</p>
          </div>
        )}
        {rooms?.map((room) => (
          <article key={room.id} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-4">
              <img src={room.photos[0]} alt="" className="h-16 w-20 rounded-lg object-cover" />
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold text-slate-900">
                  <Link to={`/rooms/${room.id}`} className="hover:text-indigo-600">{room.title}</Link>
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  {room.ownerName} · {room.address} · {money(room.price)} / час
                </p>
              </div>
              <div className="flex gap-2">
                <Link to={`/rooms/${room.id}`}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">
                  Открыть объявление
                </Link>
                <button onClick={() => decide(room, 'published')} disabled={busy === room.id}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50 dark:hover:bg-indigo-500">
                  Одобрить
                </button>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
              <label className="block text-sm font-medium text-slate-600">
                Комментарий для возврата
                <textarea value={notes[room.id] ?? ''} maxLength={500}
                  onChange={(e) => setNotes({ ...notes, [room.id]: e.target.value })}
                  placeholder="Что нужно исправить"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" rows={2} />
              </label>
              <button onClick={() => decide(room, 'changes')} disabled={busy === room.id}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                Вернуть на доработку
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
