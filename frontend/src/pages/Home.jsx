import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownWideNarrow, Plus, SearchX, SlidersHorizontal } from 'lucide-react';
import { api, TYPES } from '../api.js';
import { RoomCard } from '../components/RoomCard.jsx';

const TYPE_LABELS = {
  '': 'Все помещения',
  Переговорная: 'Переговорные',
  Кабинет: 'Кабинеты',
  Коворкинг: 'Коворкинги',
  Лофт: 'Лофты',
  Другое: 'Другое',
};

const PAGE_SIZE = 6;

export default function Home() {
  const [rooms, setRooms] = useState(null);
  const [error, setError] = useState('');
  const [type, setType] = useState('');
  const [city, setCity] = useState('');
  const [people, setPeople] = useState('');
  const [price, setPrice] = useState('');
  const [sort, setSort] = useState('recent');
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [filtersOpen, setFiltersOpen] = useState(false);

  useEffect(() => {
    api('/api/listings').then(setRooms).catch((e) => setError(e.message));
  }, []);

  const cities = useMemo(
    () => [...new Set((rooms ?? []).map((r) => r.city))].sort((a, b) => a.localeCompare(b, 'ru')),
    [rooms]
  );
  const availableTypes = useMemo(
    () => TYPES.filter((t) => (rooms ?? []).some((r) => r.type === t)),
    [rooms]
  );

  const filtered = useMemo(() => {
    if (!rooms) return [];
    const list = rooms.filter((r) =>
      (!type || r.type === type) &&
      (!city || r.city === city) &&
      (!people || r.capacity >= Number(people)) &&
      (!price || r.price <= Number(price))
    );
    if (sort === 'low') list.sort((a, b) => a.price - b.price);
    if (sort === 'high') list.sort((a, b) => b.price - a.price);
    if (sort === 'ratings') list.sort((a, b) => b.rating - a.rating);
    return list;
  }, [rooms, type, city, people, price, sort]);

  const reset = () => {
    setType(''); setCity(''); setPeople(''); setPrice(''); setVisible(PAGE_SIZE);
  };

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-slate-900 text-white dark:bg-slate-950">
        <img src="/images/hero.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-900/90 via-slate-900/60 to-transparent dark:from-slate-950/95 dark:via-slate-950/70" />
        <div className="relative mx-auto max-w-7xl px-4 py-24 sm:px-6 sm:py-32">
          <span className="inline-block rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-medium uppercase tracking-widest text-indigo-300">
            Аренда рабочих помещений
          </span>
          <h1 className="mt-4 max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
            Место для <em className="not-italic text-indigo-400">важных встреч</em>
          </h1>
          <p className="mt-4 max-w-xl text-lg text-slate-300">
            Переговорные, кабинеты и лофты в Санкт-Петербурге для работы, встреч и командных сессий.
          </p>
          <a href="#catalog"
            className="mt-8 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 font-medium text-white transition hover:bg-indigo-500">
            Смотреть помещения
          </a>
        </div>
      </section>

      {/* Catalog */}
      <section id="catalog" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Найдите своё пространство</h2>
            <p className="mt-1 text-sm text-slate-500">Почасовая аренда для встреч и работы</p>
          </div>
        </div>

        {/* Type chips */}
        <div className="mt-6 flex flex-wrap gap-2">
          {['', ...availableTypes].map((t) => (
            <button key={t} onClick={() => { setType(t); setVisible(PAGE_SIZE); }}
              className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                type === t ? 'bg-indigo-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-indigo-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:ring-indigo-600'
              }`}>
              {TYPE_LABELS[t] ?? t}
            </button>
          ))}
          <button onClick={() => setFiltersOpen(!filtersOpen)}
            className="ml-auto flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-sm font-medium text-slate-600 ring-1 ring-slate-200 transition hover:ring-indigo-300 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700 dark:hover:ring-indigo-600">
            <SlidersHorizontal className="h-4 w-4" /> Фильтры
          </button>
        </div>

        {/* Filters */}
        {filtersOpen && (
          <div className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-4">
            <label className="text-sm font-medium text-slate-600">
              Город
              <select value={city} onChange={(e) => { setCity(e.target.value); setVisible(PAGE_SIZE); }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
                <option value="">Все города</option>
                {cities.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-600">
              От скольких гостей
              <input type="number" min="1" max="500" placeholder="Любое число" value={people}
                onChange={(e) => { setPeople(e.target.value); setVisible(PAGE_SIZE); }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
            </label>
            <label className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Цена до, ₽/час
              <input type="number" min="1" placeholder="Любая цена" value={price}
                onChange={(e) => { setPrice(e.target.value); setVisible(PAGE_SIZE); }}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
            </label>
            <div className="flex items-end gap-2">
              <button onClick={reset} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                Сбросить
              </button>
            </div>
          </div>
        )}

        {/* Sort + count */}
        <div className="mt-6 flex items-center justify-between">
          <span className="text-sm text-slate-500 dark:text-slate-400">
            {rooms ? `Найдено: ${filtered.length}` : 'Загрузка…'}
          </span>
          <label className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            <ArrowDownWideNarrow className="h-4 w-4" />
            <select value={sort} onChange={(e) => setSort(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
              <option value="recent">Сначала новые</option>
              <option value="low">Сначала дешевле</option>
              <option value="high">Сначала дороже</option>
              <option value="ratings">По оценке</option>
            </select>
          </label>
        </div>

        {/* Results */}
        <div className="mt-6">
          {error && <p className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{error}</p>}
          {!error && rooms === null && (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="animate-pulse overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <div className="aspect-[4/3] bg-slate-200 dark:bg-slate-800" />
                  <div className="space-y-2 p-4">
                    <div className="h-4 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
                  </div>
                </div>
              ))}
            </div>
          )}
          {rooms && filtered.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center dark:border-slate-700 dark:bg-slate-900">
              <SearchX className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
              <h3 className="mt-3 font-semibold text-slate-900 dark:text-slate-100">Помещения не найдены</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Измените параметры поиска или сбросьте фильтры.</p>
              <button onClick={reset} className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                Сбросить фильтры
              </button>
            </div>
          )}
          {filtered.length > 0 && (
            <>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.slice(0, visible).map((room) => <RoomCard key={room.id} room={room} />)}
              </div>
              {filtered.length > visible && (
                <div className="mt-8 text-center">
                  <button onClick={() => setVisible(visible + PAGE_SIZE)}
                    className="rounded-xl border border-slate-300 bg-white px-6 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800">
                    Показать ещё
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-gradient-to-r from-indigo-600 to-violet-600 p-8 text-white sm:flex-row sm:items-center sm:p-12">
          <div>
            <h2 className="text-2xl font-bold">Сдаёте рабочее пространство?</h2>
            <p className="mt-2 max-w-lg text-indigo-100">
              Добавьте фотографии и условия аренды. Мы проверим объявление перед публикацией.
            </p>
          </div>
          <Link to="/add"
            className="flex shrink-0 items-center gap-2 rounded-xl bg-white px-6 py-3 font-medium text-indigo-700 transition hover:bg-indigo-50">
            <Plus className="h-5 w-5" /> Разместить объявление
          </Link>
        </div>
      </section>
    </div>
  );
}
