import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, MessageSquare, Phone, Ruler, Star, Users } from 'lucide-react';
import { api, money } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';
import { Rating, StatusBadge } from '../components/RoomCard.jsx';
import { Trash2 } from 'lucide-react';

const dateFmt = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'short' });

export default function Room() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [room, setRoom] = useState(null);
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState(0);
  const [contacting, setContacting] = useState(false);
  const [review, setReview] = useState({ rating: 5, body: '' });
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteMode, setDeleteMode] = useState(false);
  const [deleteComment, setDeleteComment] = useState('');

  const load = () => api(`/api/listings/${encodeURIComponent(id)}`).then((data) => {
    setRoom(data);
    const own = data.reviews?.find((r) => r.own);
    if (own) setReview({ rating: own.rating, body: own.body });
  }).catch((e) => setError(e.message));
  useEffect(() => { setRoom(null); setPhoto(0); load(); }, [id]); // eslint-disable-line

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-xl font-bold">Не удалось открыть страницу</h1>
        <p className="mt-2 text-slate-500">{error}</p>
        <Link to="/" className="mt-6 inline-block rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-medium hover:bg-slate-50">На главную</Link>
      </div>
    );
  }
  if (!room) {
    return <div className="mx-auto max-w-7xl animate-pulse px-4 py-10 sm:px-6"><div className="h-8 w-64 rounded bg-slate-200" /><div className="mt-6 aspect-[16/9] rounded-2xl bg-slate-200" /></div>;
  }

  const isAdmin = user?.role === 'admin';

  const removeListing = async () => {
    setDeleting(true);
    try {
      await api(`/api/listings/${id}/delete`, { method: 'POST', data: { comment: deleteComment } });
      toast('Объявление удалено.');
      navigate('/');
    } catch (e) { toast(e.message); setDeleting(false); }
  };

  const ownReview = room.reviews?.find((r) => r.own);
  const canReview = !room.demo && !room.own && room.status === 'published';

  const contact = async () => {
    setContacting(true);
    try {
      const result = await api(`/api/listings/${id}/contact`, { method: 'POST' });
      navigate(`/account/chat/${result.id}`);
    } catch (e) { toast(e.message); }
    finally { setContacting(false); }
  };

  const submitReview = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await api(`/api/listings/${id}/reviews`, { method: 'POST', data: review });
      toast('Отзыв сохранён.');
      await load();
    } catch (err) { toast(err.message); }
    finally { setSending(false); }
  };

  return (
    <article className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link to="/#catalog" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-indigo-600">
        <ArrowLeft className="h-4 w-4" /> К каталогу
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900">{room.title}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
        <span className="rounded-full bg-indigo-50 px-3 py-1 font-medium text-indigo-700">{room.type}</span>
        <span className="flex items-center gap-1"><Star className="h-4 w-4 text-slate-300" /> {room.city}, {room.address}</span>
        <Rating value={room.rating} />
        {room.reviewCount > 0 && !room.demo && <span>{room.reviewCount} отзывов</span>}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div>
          {/* Gallery */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800">
            <img src={room.photos[photo]} alt={`${room.title} — фото ${photo + 1}`}
              className="aspect-[16/9] w-full object-cover" />
          </div>
          {room.photos.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {room.photos.map((src, i) => (
                <button key={i} onClick={() => setPhoto(i)}
                  className={`h-20 w-28 shrink-0 overflow-hidden rounded-lg border-2 transition ${i === photo ? 'border-indigo-600' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          {isAdmin && !room.demo && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/50 p-4 dark:border-rose-900/50 dark:bg-rose-950/20">
              {!deleteMode ? (
                <button onClick={() => setDeleteMode(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-rose-300 px-4 py-2 text-sm font-medium text-rose-600 transition hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950/40">
                  <Trash2 className="h-4 w-4" /> Удалить объявление
                </button>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-rose-800 dark:text-rose-300">
                    Комментарий для владельца <span className="font-normal text-rose-500">(обязательно, 5–500 символов)</span>
                    <textarea value={deleteComment} onChange={(e) => setDeleteComment(e.target.value)}
                      rows={3} maxLength={500} placeholder="Например: нарушение правил размещения"
                      className="mt-1 w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm text-slate-900 dark:border-rose-900 dark:bg-slate-950 dark:text-slate-100" />
                  </label>
                  <div className="mt-2 flex gap-2">
                    <button onClick={removeListing} disabled={deleting || deleteComment.trim().length < 5}
                      className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-rose-700 disabled:opacity-50">
                      {deleting ? 'Удаляем…' : 'Подтвердить удаление'}
                    </button>
                    <button onClick={() => { setDeleteMode(false); setDeleteComment(''); }}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                      Отмена
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Description */}
          <section className="mt-8">
            <h2 className="text-xl font-bold text-slate-900">О помещении</h2>
            <div className="mt-3 flex gap-4 text-sm text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-indigo-500" /> до {room.capacity} чел.</span>
              <span className="flex items-center gap-1.5"><Ruler className="h-4 w-4 text-indigo-500" /> {room.area} м²</span>
            </div>
            <p className="mt-4 leading-relaxed text-slate-600 dark:text-slate-300">{room.description}</p>
          </section>

          {room.amenities?.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-bold text-slate-900">Оснащение</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {room.amenities.map((item) => (
                  <span key={item} className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <Check className="h-4 w-4" /> {item}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* Reviews */}
          <section className="mt-10" id="reviews">
            <h2 className="text-xl font-bold text-slate-900">
              Отзывы{room.reviewCount && !room.demo ? ` · ${room.reviewCount}` : ''}
            </h2>
            <div className="mt-4 space-y-4">
              {room.reviews?.length ? room.reviews.map((r, i) => (
                <div key={i} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between">
                    <strong className="text-slate-900">{r.name}</strong>
                    <Rating value={r.rating} />
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{r.body}</p>
                  {r.created && <small className="mt-2 block text-xs text-slate-400">{dateFmt.format(r.created)}</small>}
                </div>
              )) : <p className="text-sm text-slate-500 dark:text-slate-400">Отзывов пока нет.</p>}
            </div>

            {canReview && user && (
              <form onSubmit={submitReview} className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="font-semibold text-slate-900">{ownReview ? 'Изменить свой отзыв' : 'Оставить отзыв'}</h3>
                <label className="mt-4 block text-sm font-medium text-slate-600">
                  Оценка
                  <select value={review.rating} onChange={(e) => setReview({ ...review, rating: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
                    {[5, 4, 3, 2, 1].map((r) => <option key={r} value={r}>{r} из 5</option>)}
                  </select>
                </label>
                <label className="mt-4 block text-sm font-medium text-slate-600">
                  Отзыв
                  <textarea required minLength={5} maxLength={1500} rows={4}
                    placeholder="Расскажите о помещении"
                    value={review.body}
                    onChange={(e) => setReview({ ...review, body: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
                </label>
                <button disabled={sending}
                  className="mt-4 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50">
                  {ownReview ? 'Сохранить отзыв' : 'Опубликовать отзыв'}
                </button>
              </form>
            )}
            {canReview && !user && (
              <Link to={`/signin?next=${encodeURIComponent(`/rooms/${id}`)}`}
                className="mt-6 inline-block rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                Войдите, чтобы оставить отзыв
              </Link>
            )}
          </section>
        </div>

        {/* Contact panel */}
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-24">
          <p className="text-2xl font-bold text-slate-900">
            {money(room.price)} <span className="text-sm font-normal text-slate-500">/ час</span>
          </p>
          <div className="mt-5 space-y-3">
            {room.demo ? (
              <>
                <h3 className="font-semibold text-slate-900">Демонстрационное объявление</h3>
                <p className="text-sm text-slate-500">Фотографии и условия приведены для примера. У этого помещения нет контактов для аренды.</p>
              </>
            ) : room.own ? (
              <>
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-slate-900">Ваше объявление</h3>
                  <StatusBadge status={room.status} />
                </div>
                {room.moderatorNote && <p className="text-sm text-slate-500">{room.moderatorNote}</p>}
                <Link to={`/edit/${room.id}`} className="inline-block rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                  Редактировать
                </Link>
              </>
            ) : room.status !== 'published' ? (
              <>
                <h3 className="font-semibold text-slate-900">{room.ownerName}</h3>
                <StatusBadge status={room.status} />
              </>
            ) : !user ? (
              <>
                <h3 className="font-semibold text-slate-900">Владелец · {room.ownerName}</h3>
                <p className="text-sm text-slate-500">Войдите, чтобы связаться с владельцем.</p>
                <Link to={`/signin?next=${encodeURIComponent(`/rooms/${id}`)}`}
                  className="block rounded-xl bg-indigo-600 px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-indigo-700 dark:hover:bg-indigo-500">
                  Войти
                </Link>
              </>
            ) : (
              <>
                <h3 className="font-semibold text-slate-900">Владелец · {room.ownerName}</h3>
                <button onClick={contact} disabled={contacting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50 dark:hover:bg-indigo-500">
                  <MessageSquare className="h-4 w-4" /> {contacting ? 'Открываем…' : 'Написать владельцу'}
                </button>
                {room.phone && (
                  <a href={`tel:${room.phone.replace(/[^+\d]/g, '')}`}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                    <Phone className="h-4 w-4" /> {room.phone}
                  </a>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
    </article>
  );
}
