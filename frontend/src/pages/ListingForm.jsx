import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, ImagePlus } from 'lucide-react';
import { api, TYPES } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useToast } from '../toast.jsx';

const inputCls = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
const labelCls = 'block text-sm font-medium text-slate-600';

export default function ListingForm() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [room, setRoom] = useState(id ? null : {});
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [files, setFiles] = useState([]);
  const [keep, setKeep] = useState({});

  useEffect(() => {
    if (!id) return;
    api(`/api/listings/${encodeURIComponent(id)}`).then((data) => {
      if (!data.own) throw new Error('Редактировать объявление может его автор.');
      setRoom(data);
      setKeep(Object.fromEntries((data.photos ?? []).map((src) => [src.split('/').pop(), true])));
    }).catch((e) => setError(e.message));
  }, [id]);

  if (!user) return null;
  if (id && !room) {
    return error
      ? <div className="mx-auto max-w-3xl px-4 py-16 text-center"><p className="text-rose-600">{error}</p></div>
      : <div className="mx-auto max-w-3xl animate-pulse px-4 py-10"><div className="h-8 w-72 rounded bg-slate-200" /><div className="mt-6 h-96 rounded-2xl bg-slate-200" /></div>;
  }

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    setError('');
    const form = new FormData(e.target);
    form.delete('photos');
    for (const file of files) form.append('photos', file);
    for (const [key, checked] of Object.entries(keep)) if (checked) form.append('keep', key);
    try {
      await api(id ? `/api/listings/${id}` : '/api/listings', {
        method: id ? 'PUT' : 'POST', formData: form,
      });
      toast('Объявление отправлено на модерацию.');
      navigate('/account');
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const title = id ? 'Редактировать объявление' : 'Добавить помещение';

  return (
    <section className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Link to="/account" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-indigo-600">
        <ArrowLeft className="h-4 w-4" /> К моим объявлениям
      </Link>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">Объявление появится в каталоге после проверки модератором.</p>

      {room?.moderatorNote && (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/50 dark:bg-amber-950/40">
          <strong className="text-sm text-amber-900">Комментарий модератора</strong>
          <p className="mt-1 text-sm text-amber-800">{room.moderatorNote}</p>
        </div>
      )}

      <form onSubmit={submit} className="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        {id && <input type="hidden" name="version" value={room.version} />}
        <label className={labelCls}>
          Название помещения
          <input name="title" required minLength={4} maxLength={90} defaultValue={room.title ?? ''}
            placeholder="Например, Переговорная «Свет»" className={inputCls} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelCls}>
            Тип помещения
            <select name="type" required defaultValue={room.type ?? ''} className={inputCls}>
              <option value="" disabled>Выберите тип</option>
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label className={labelCls}>
            Город
            <input name="city" required minLength={2} maxLength={60} defaultValue={room.city ?? ''}
              placeholder="Например, Санкт-Петербург" className={inputCls} />
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={labelCls}>
            Улица и номер дома
            <input name="address" required minLength={5} maxLength={150} defaultValue={room.address ?? ''}
              placeholder="Невский проспект, 28" className={inputCls} />
          </label>
          <label className={labelCls}>
            Телефон владельца
            <input name="phone" type="tel" required minLength={7} maxLength={25} defaultValue={room.phone ?? ''}
              placeholder="+7 (999) 000-00-00" className={inputCls} />
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className={labelCls}>
            Цена, ₽/час
            <input name="price" type="number" required min={1} max={1000000} defaultValue={room.price ?? ''} className={inputCls} />
          </label>
          <label className={labelCls}>
            Вместимость, чел.
            <input name="capacity" type="number" required min={1} max={500} defaultValue={room.capacity ?? ''} className={inputCls} />
          </label>
          <label className={labelCls}>
            Площадь, м²
            <input name="area" type="number" required min={1} max={10000} defaultValue={room.area ?? ''} className={inputCls} />
          </label>
        </div>
        <label className={labelCls}>
          Описание
          <textarea name="description" required minLength={20} maxLength={2500} rows={5}
            defaultValue={room.description ?? ''} placeholder="Расскажите о помещении и условиях аренды" className={inputCls} />
        </label>
        <label className={labelCls}>
          Оснащение через запятую
          <input name="amenities" maxLength={240} defaultValue={room.amenities?.join(', ') ?? ''}
            placeholder="Wi-Fi, экран, флипчарт" className={inputCls} />
        </label>

        {room.photos?.length > 0 && (
          <div>
            <p className="text-xs text-slate-400">Снимите отметку с фото, чтобы удалить его.</p>
            <div className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-6">
              {room.photos.map((src, i) => {
                const key = src.split('/').pop();
                return (
                  <label key={key} className="group relative cursor-pointer">
                    <img src={src} alt={`Фото ${i + 1}`} className="aspect-square w-full rounded-lg object-cover" />
                    <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 rounded-b-lg bg-slate-900/70 py-1 text-xs text-white">
                      <input type="checkbox" className="accent-indigo-600"
                        checked={!!keep[key]}
                        onChange={(e) => setKeep({ ...keep, [key]: e.target.checked })} />
                      Оставить
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-8 text-center transition hover:border-indigo-400 hover:bg-indigo-50/50 dark:border-slate-700 dark:hover:bg-indigo-950/30">
          <Camera className="h-8 w-8 text-slate-400" />
          <span className="text-sm font-medium text-slate-700">Фотографии</span>
          <input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple
            className="hidden" onChange={(e) => setFiles([...e.target.files])} />
          <span className="text-xs text-slate-400">От 1 до 6 фотографий в JPEG, PNG или WebP. Каждая до 3 МБ.</span>
        </label>
        {files.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {files.map((f, i) => (
              <span key={i} className="flex items-center gap-1 rounded-full bg-indigo-50 px-3 py-1 text-xs text-indigo-700">
                <ImagePlus className="h-3.5 w-3.5" /> {f.name}
              </span>
            ))}
          </div>
        )}

        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

        <div className="flex gap-3">
          <button disabled={sending}
            className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:opacity-50">
            {sending ? 'Отправляем…' : 'Отправить на модерацию'}
          </button>
          <Link to="/account" className="rounded-xl border border-slate-300 px-6 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">
            Отмена
          </Link>
        </div>
      </form>
    </section>
  );
}
