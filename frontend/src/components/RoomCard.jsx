import { Link } from 'react-router-dom';
import { ChevronRight, MapPin, Ruler, Star, Users } from 'lucide-react';
import { money } from '../api.js';

export function Rating({ value }) {
  if (!value) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
      {Number(value).toFixed(1).replace('.', ',')}
    </span>
  );
}

export function StatusBadge({ status }) {
  const styles = {
    pending: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    published: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    changes: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
  };
  const labels = { pending: 'На модерации', published: 'Опубликовано', changes: 'Нужны правки' };
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${styles[status] ?? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
      {labels[status] ?? status}
    </span>
  );
}

export function RoomCard({ room }) {
  return (
    <Link
      to={`/rooms/${encodeURIComponent(room.id)}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:border-indigo-300 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800">
        <img src={room.photos[0]} alt="" loading="lazy"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-slate-700 backdrop-blur dark:bg-slate-950/80 dark:text-slate-200">
          {room.type}
        </span>
        {room.demo && (
          <span className="absolute right-3 top-3 rounded-full bg-slate-900/80 px-2.5 py-1 text-xs font-medium text-white">
            Пример
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold leading-snug text-slate-900 group-hover:text-indigo-700 dark:text-slate-100 dark:group-hover:text-indigo-300">{room.title}</h3>
          <Rating value={room.rating} />
        </div>
        <p className="flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400">
          <MapPin className="h-4 w-4" /> {room.city}
        </p>
        <div className="mt-auto flex items-center justify-between pt-2">
          <div className="flex gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" /> до {room.capacity} чел.</span>
            <span className="flex items-center gap-1"><Ruler className="h-3.5 w-3.5" /> {room.area} м²</span>
          </div>
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {money(room.price)} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">/ час</span>
          </span>
        </div>
        <span className="flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400">
          Подробнее <ChevronRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}
