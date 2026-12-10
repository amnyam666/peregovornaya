import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MessageSquare, Send } from 'lucide-react';
import { api } from '../api.js';
import { AccountTabs } from './Account.jsx';
import { useToast } from '../toast.jsx';

const dateTime = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

export default function Chat() {
  const { id } = useParams();
  const toast = useToast();
  const [threads, setThreads] = useState(null);
  const [thread, setThread] = useState(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const historyRef = useRef(null);

  useEffect(() => {
    api('/api/threads').then(setThreads).catch((e) => toast(e.message));
  }, []); // eslint-disable-line

  useEffect(() => {
    setThread(null);
    if (!id) return;
    api(`/api/threads/${id}`).then(setThread).catch((e) => toast(e.message));
  }, [id]); // eslint-disable-line

  // Poll for new messages
  useEffect(() => {
    if (!id) return;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const data = await api(`/api/threads/${id}`);
        setThread((prev) => {
          if (!prev) return data;
          const revision = (list) => list.map((m) => m.id).join(',');
          return revision(prev.messages) === revision(data.messages) ? prev : data;
        });
      } catch { /* retry next tick */ }
    }, 4000);
    return () => clearInterval(timer);
  }, [id]);

  useEffect(() => {
    const el = historyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [thread?.messages?.length]);

  const send = async (e) => {
    e.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    try {
      await api(`/api/threads/${id}`, { method: 'POST', data: { body } });
      setBody('');
      setThread(await api(`/api/threads/${id}`));
    } catch (err) { toast(err.message); }
    finally { setSending(false); }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Сообщения</h1>
      <div className="mt-6"><AccountTabs /></div>

      <div className="mt-6">
        {threads === null && <p className="text-sm text-slate-500">Загрузка…</p>}
        {threads?.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center dark:border-slate-700 dark:bg-slate-900">
            <MessageSquare className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 font-semibold text-slate-900">Диалогов пока нет</h3>
            <p className="mt-1 text-sm text-slate-500">Откройте объявление в каталоге, чтобы написать владельцу.</p>
            <Link to="/" className="mt-4 inline-block rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
              Перейти в каталог
            </Link>
          </div>
        )}
        {threads?.length > 0 && (
          <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
            <nav className="space-y-1 rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
              {threads.map((t) => (
                <Link key={t.id} to={`/account/chat/${t.id}`}
                  className={`block rounded-xl px-3 py-2.5 transition ${t.id === id ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                  <strong className="block text-sm">{t.otherName}</strong>
                  <small className="block truncate text-xs text-slate-500">{t.title}</small>
                </Link>
              ))}
            </nav>

            {thread ? (
              <section className="flex h-[560px] flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <div className="border-b border-slate-200 px-5 py-4">
                  <h2 className="font-semibold text-slate-900">{thread.otherName}</h2>
                  <Link to={`/rooms/${thread.listingId}`} className="text-sm text-indigo-600 hover:underline">{thread.title}</Link>
                </div>
                <div ref={historyRef} className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
                  {thread.messages.length === 0 && <p className="text-sm text-slate-500">Напишите первое сообщение.</p>}
                  {thread.messages.map((m) => (
                    <div key={m.id} className={`flex ${m.own ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm ${m.own ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100'}`}>
                        <p className="whitespace-pre-wrap">{m.body}</p>
                        <small className={`mt-1 block text-xs ${m.own ? 'text-indigo-200' : 'text-slate-400'}`}>
                          {m.name} · {dateTime.format(m.created)}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
                <form onSubmit={send} className="flex gap-2 border-t border-slate-200 p-4">
                  <input value={body} onChange={(e) => setBody(e.target.value)} required maxLength={3000}
                    placeholder="Напишите сообщение"
                    className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
                  <button disabled={sending}
                    className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50">
                    <Send className="h-4 w-4" /> Отправить
                  </button>
                </form>
              </section>
            ) : (
              <div className="flex items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                Выберите диалог
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
