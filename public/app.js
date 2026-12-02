import { icon } from './icons.js';

const main = document.querySelector('#main');
const topbar = document.querySelector('#topbar');
const footer = document.querySelector('#footer');
const toast = document.querySelector('#toast');
const currency = new Intl.NumberFormat('ru-RU');
const date = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'short' });
const dateTime = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const kinds = ['Переговорная', 'Кабинет', 'Коворкинг', 'Лофт', 'Другое'];
const roles = { user: 'Пользователь', moderator: 'Модератор', admin: 'Администратор' };
const statuses = { pending: 'На модерации', published: 'Опубликовано', changes: 'Нужны правки' };
const brand = `<a class="brand" href="/" aria-label="Переговорная, главная">${icon('logo')}<span>ПЕРЕГОВОРНАЯ</span></a>`;
const city = `<span class="city">${icon('pin')} Санкт-Петербург</span>`;
const baseTitle = 'Переговорная — аренда рабочих помещений';
let session = { user: null, mode: 'local' };
let currentRoute = 0;
let refreshChat;
let toastTimer;
const filterState = { type: '', district: '', people: '', price: '', sort: 'recent', pageSize: 6, open: false };

const escape = (raw) => String(raw ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[character]));
const money = (amount) => `${currency.format(amount)} ₽`;
const price = (room) => `<span class="price">${money(room.price)} <small>/ час</small></span>`;
const roomPath = (room) => `/rooms/${encodeURIComponent(room.id)}`;
const showRating = (rating) => rating ? `<span class="rating" aria-label="Оценка ${Number(rating).toFixed(1)} из 5">${icon('star')}${Number(rating).toFixed(1).replace('.', ',')}</span>` : '';
const back = (href, text) => `<a class="back" href="${href}">${icon('back')}${text}</a>`;
const option = (value, label, selected) => `<option value="${escape(value)}"${String(value) === String(selected) ? ' selected' : ''}>${escape(label)}</option>`;
const empty = (title, text, action = '') => `<div class="empty"><h2>${title}</h2><p>${text}</p>${action}</div>`;
const heading = (title, text = '') => `<div class="heading form-top"><h1 class="title">${title}</h1>${text ? `<p>${text}</p>` : ''}</div>`;
const signin = (returnTo) => `/signin?next=${encodeURIComponent(returnTo)}`;
const headingStatus = (status) => `<span class="status ${escape(status)}">${statuses[status] ?? ''}</span>`;
const isStaff = () => ['moderator', 'admin'].includes(session.user?.role);

function safeNext(raw) {
  if (!raw?.startsWith('/') || raw.startsWith('//')) return '/account';
  const url = new URL(raw, location.origin);
  if (url.origin !== location.origin || url.pathname.startsWith('/signin')) return '/account';
  return `${url.pathname}${url.search}${url.hash}`;
}

function renderChrome() {
  topbar.innerHTML = `<div class="wrap topbar-row">${brand}<nav class="nav" aria-label="Основное меню">
    <a href="/#catalog">Каталог</a><a href="/add">Владельцам</a>${session.user ? '<a href="/account/chat">Сообщения</a>' : ''}</nav>${city}
    <div class="top-actions"><a class="button outline" href="${session.user ? '/account' : '/signin'}">${icon('user')}${session.user ? 'Кабинет' : 'Войти'}</a>
    <a class="button primary" href="/add">${icon('plus')} Объявление</a></div></div>`;
  footer.innerHTML = `<div class="wrap footer-row">${brand}${city}<nav aria-label="Меню в подвале"><a href="/#catalog">Каталог</a><a href="/add">Разместить объявление</a></nav></div>`;
}

async function api(path, { method = 'GET', data } = {}) {
  const options = { method, headers: { Accept: 'application/json' } };
  if (data instanceof FormData) options.body = data;
  else if (data !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }
  const response = await fetch(path, options);
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) {
    const error = new Error(result?.error || 'Не удалось загрузить данные. Попробуйте ещё раз.');
    error.status = response.status;
    throw error;
  }
  return result;
}

function announce(text) {
  clearTimeout(toastTimer);
  toast.textContent = text;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4800);
}

function bindForm(form, action) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = event.submitter || form.querySelector('button[type="submit"]');
    const error = form.querySelector('.form-error');
    if (button) button.disabled = true;
    if (error) error.textContent = '';
    try { await action(new FormData(form, event.submitter || undefined)); }
    catch (failure) { if (error) error.textContent = failure.message; else announce(failure.message); }
    finally { if (button) button.disabled = false; }
  });
}

function card(room) {
  return `<a class="card" href="${roomPath(room)}"><div class="card-picture">
    <img src="${escape(room.photos[0])}" alt="" loading="lazy"><span class="type-label">${escape(room.type)}</span>${room.demo ? '<span class="type-label example-label">Пример</span>' : ''}</div>
    <div class="card-content"><div class="card-title"><h3>${escape(room.title)}</h3>${showRating(room.rating)}</div>
    <div class="location">${icon('pin')}${escape(room.district)} район</div>
    <div class="features"><span>${icon('people')} до ${room.capacity} чел.</span><span>${icon('area')} ${room.area} м²</span></div>
    <div class="card-footer">${price(room)}<span class="card-details">Подробнее ${icon('chevron')}</span></div></div></a>`;
}

async function catalog(route) {
  main.innerHTML = `<section class="hero wrap" aria-labelledby="hero-title"><div class="hero-content"><span class="eyebrow">Аренда рабочих помещений</span>
    <h1 id="hero-title">Место для <em>важных встреч</em></h1><p>Переговорные, кабинеты и лофты в Санкт-Петербурге для работы, встреч и командных сессий.</p>
    <a class="button primary" href="#catalog">Смотреть помещения</a></div></section>
    <section class="wrap catalog" id="catalog" aria-labelledby="catalog-title"><div class="section-head"><div><h2 id="catalog-title">Найдите своё пространство</h2>
    <p>Почасовая аренда для встреч и работы</p></div></div><div id="catalog-controls"></div><div id="catalog-results" role="status">Загрузка объявлений…</div></section>
    <aside class="wrap callout"><h2>Сдаёте рабочее пространство?</h2><p>Добавьте фотографии и условия аренды. Мы проверим объявление перед публикацией.</p>
    <a class="button primary" href="/add">${icon('plus')} Разместить объявление</a></aside>`;
  const controls = main.querySelector('#catalog-controls');
  const results = main.querySelector('#catalog-results');
  let rooms;
  try { rooms = await api('/api/listings'); }
  catch (error) { if (route === currentRoute) results.textContent = error.message; return; }
  if (route !== currentRoute) return;
  const availableKinds = kinds.filter((kind) => rooms.some((room) => room.type === kind));
  const districts = [...new Set(rooms.map((room) => room.district))].sort((a, b) => a.localeCompare(b, 'ru'));
  controls.innerHTML = `<div class="tools"><div class="chips" aria-label="Тип помещения">${['', ...availableKinds].map((kind) =>
    `<button type="button" class="chip" data-type="${escape(kind)}">${escape(({ '': 'Все помещения', Переговорная: 'Переговорные', Кабинет: 'Кабинеты', Коворкинг: 'Коворкинги', Лофт: 'Лофты' })[kind] || kind)}</button>`).join('')}</div>
    <button class="button outline compact filter-button" type="button" aria-controls="filters" id="filter-toggle">${icon('filter')} Фильтры</button></div>
    <form class="filters" id="filters"${filterState.open ? '' : ' hidden'}>
    <label>Район<select name="district">${option('', 'Все районы', filterState.district)}${districts.map((district) => option(district, district, filterState.district)).join('')}</select></label>
    <label>От скольких гостей<input name="people" type="number" min="1" max="500" placeholder="Любое число" value="${escape(filterState.people)}"></label>
    <label>Цена до, ₽/час<input name="price" type="number" min="1" placeholder="Любая цена" value="${escape(filterState.price)}"></label>
    <button class="button outline" id="clear-filters" type="button">Сбросить</button></form>
    <div class="sort-bar"><span id="catalog-count" aria-live="polite"></span><label class="sort-control"><span>Сортировка</span>
    <select id="sort" aria-label="Сортировка объявлений">${option('recent', 'Сначала новые', filterState.sort)}${option('low', 'Сначала дешевле', filterState.sort)}${option('high', 'Сначала дороже', filterState.sort)}${option('ratings', 'По оценке', filterState.sort)}</select></label></div>`;
  results.removeAttribute('role');
  const form = controls.querySelector('#filters');
  const toggle = controls.querySelector('#filter-toggle');
  const chips = [...controls.querySelectorAll('[data-type]')];
  function displayRooms() {
    for (const chip of chips) {
      const active = chip.dataset.type === filterState.type;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', String(active));
    }
    const filtered = rooms.filter((room) => (!filterState.type || room.type === filterState.type) &&
      (!filterState.district || room.district === filterState.district) &&
      (!filterState.people || room.capacity >= Number(filterState.people)) &&
      (!filterState.price || room.price <= Number(filterState.price)));
    if (filterState.sort === 'low') filtered.sort((a, b) => a.price - b.price);
    if (filterState.sort === 'high') filtered.sort((a, b) => b.price - a.price);
    if (filterState.sort === 'ratings') filtered.sort((a, b) => b.rating - a.rating);
    controls.querySelector('#catalog-count').textContent = `Найдено: ${filtered.length}`;
    results.innerHTML = filtered.length ? `<div class="grid">${filtered.slice(0, filterState.pageSize).map(card).join('')}</div>
      ${filtered.length > filterState.pageSize ? '<div class="more"><button class="button outline" type="button" id="more">Показать ещё</button></div>' : ''}` :
      empty('Помещения не найдены', 'Измените параметры поиска или сбросьте фильтры.', '<button class="button outline" type="button" id="empty-reset">Сбросить фильтры</button>');
    results.querySelector('#more')?.addEventListener('click', () => { filterState.pageSize += 6; displayRooms(); });
    results.querySelector('#empty-reset')?.addEventListener('click', reset);
  }
  function reset() {
    Object.assign(filterState, { type: '', district: '', people: '', price: '', pageSize: 6 });
    for (const field of ['district', 'people', 'price']) form.elements[field].value = '';
    displayRooms();
  }
  chips.forEach((chip) => chip.addEventListener('click', () => {
    filterState.type = chip.dataset.type;
    filterState.pageSize = 6;
    displayRooms();
  }));
  toggle.setAttribute('aria-expanded', String(filterState.open));
  toggle.addEventListener('click', () => {
    filterState.open = !filterState.open;
    form.hidden = !filterState.open;
    toggle.setAttribute('aria-expanded', String(filterState.open));
  });
  form.addEventListener('submit', (event) => event.preventDefault());
  form.addEventListener('input', () => {
    for (const field of ['district', 'people', 'price']) filterState[field] = form.elements[field].value;
    filterState.pageSize = 6;
    displayRooms();
  });
  controls.querySelector('#clear-filters').addEventListener('click', reset);
  controls.querySelector('#sort').addEventListener('change', (event) => { filterState.sort = event.target.value; displayRooms(); });
  displayRooms();
}

function reviewForm(room) {
  if (room.demo || room.own || room.status !== 'published') return '';
  if (!session.user) return `<a class="button outline" href="${signin(roomPath(room))}">Войдите, чтобы оставить отзыв</a>`;
  const existing = room.reviews.find((review) => review.own);
  return `<form class="panel form" id="review-form"><h2>${existing ? 'Изменить свой отзыв' : 'Оставить отзыв'}</h2>
    <label>Оценка<select name="rating" required>${[5, 4, 3, 2, 1].map((rating) => option(rating, `${rating} из 5`, existing?.rating ?? 5)).join('')}</select></label>
    <label>Отзыв<textarea name="body" required minlength="5" maxlength="1500" placeholder="Расскажите о помещении">${escape(existing?.body)}</textarea></label>
    <div><button class="button primary" type="submit">${existing ? 'Сохранить отзыв' : 'Опубликовать отзыв'}</button></div><p class="form-error" role="alert"></p></form>`;
}

function contactPanel(room) {
  let content;
  if (room.demo) content = '<h2>Демонстрационное объявление</h2><p>Фотографии и условия приведены для примера. У этого помещения нет контактов для аренды.</p>';
  else if (room.own) content = `<h2>Ваше объявление</h2>${headingStatus(room.status)}${room.moderatorNote ? `<p>${escape(room.moderatorNote)}</p>` : ''}<a class="button outline" href="/edit/${room.id}">Редактировать</a>`;
  else if (room.status !== 'published') content = `<h2>${escape(room.ownerName)}</h2>${headingStatus(room.status)}`;
  else if (!session.user) content = `<h2>Владелец · ${escape(room.ownerName)}</h2><p>Войдите, чтобы связаться с владельцем.</p><a class="button primary" href="${signin(roomPath(room))}">Войти</a>`;
  else content = `<h2>Владелец · ${escape(room.ownerName)}</h2><button class="button primary" id="contact" type="button">${icon('message')} Написать владельцу</button>
    <a class="button outline" href="tel:${escape(room.phone.replace(/[^+\d]/g, ''))}">${icon('phone')} ${escape(room.phone)}</a>`;
  return `<aside class="panel contact-panel">${price(room)}${content}</aside>`;
}

async function detail(id, route) {
  const room = await api(`/api/listings/${encodeURIComponent(id)}`);
  if (route !== currentRoute) return;
  document.title = `${room.title} — Переговорная`;
  main.innerHTML = `<article class="wrap page-space">${back('/#catalog', 'К каталогу')}<h1 class="title">${escape(room.title)}</h1>
    <div class="detail-meta"><span class="status">${escape(room.type)}</span><span class="location">${icon('pin')} ${escape(room.address)}, Санкт-Петербург</span>${showRating(room.rating)}</div>
    <div class="detail-grid"><div><img class="gallery-picture" src="${escape(room.photos[0])}" alt="${escape(room.title)} — фото 1">
    ${room.photos.length > 1 ? `<div class="thumbs">${room.photos.map((src, index) => `<button class="thumb" type="button" aria-label="Фото ${index + 1}" aria-pressed="${index === 0}" data-index="${index}"><img src="${escape(src)}" alt=""></button>`).join('')}</div>` : ''}</div>
    ${contactPanel(room)}<div class="detail-copy"><section class="block"><h2>О помещении</h2><div class="features"><span>${icon('people')} до ${room.capacity} чел.</span><span>${icon('area')} ${room.area} м²</span></div><p>${escape(room.description)}</p></section>
    ${room.amenities.length ? `<section class="block"><h2>Оснащение</h2><div class="amenities">${room.amenities.map((item) => `<span>${icon('check')}${escape(item)}</span>`).join('')}</div></section>` : ''}
    <section class="block" id="reviews"><h2>Отзывы${room.reviewCount && !room.demo ? ` · ${room.reviewCount}` : ''}</h2><div class="reviews">
    ${room.reviews.length ? room.reviews.map((review) => `<div class="review"><header><strong>${escape(review.name)}</strong>${showRating(review.rating)}</header>
    <p>${escape(review.body)}</p>${review.created ? `<small class="muted">${date.format(review.created)}</small>` : ''}</div>`).join('') : '<p class="muted">Отзывов пока нет.</p>'}</div>${reviewForm(room)}</section></div></div></article>`;
  const thumbs = [...main.querySelectorAll('.thumb')];
  thumbs.forEach((thumb) => thumb.addEventListener('click', () => {
    const index = Number(thumb.dataset.index);
    const picture = main.querySelector('.gallery-picture');
    picture.src = room.photos[index];
    picture.alt = `${room.title} — фото ${index + 1}`;
    thumbs.forEach((item) => item.setAttribute('aria-pressed', String(item === thumb)));
  }));
  const contact = main.querySelector('#contact');
  contact?.addEventListener('click', async () => {
    contact.disabled = true;
    try {
      const result = await api(`/api/listings/${id}/contact`, { method: 'POST' });
      await navigate(`/account/chat/${result.id}`);
    } catch (error) { announce(error.message); }
    finally { contact.disabled = false; }
  });
  const form = main.querySelector('#review-form');
  if (form) bindForm(form, async (fields) => {
    await api(`/api/listings/${id}/reviews`, { method: 'POST', data: Object.fromEntries(fields) });
    announce('Отзыв сохранён.');
    await detail(id, route);
    document.getElementById('reviews')?.scrollIntoView();
  });
}

function authPage() {
  document.title = 'Вход — Переговорная';
  const params = new URLSearchParams(location.search);
  const next = safeNext(params.get('next'));
  const link = signin(next);
  if (session.user) { void navigate(next, { replace: true }); return; }
  const registration = params.get('mode') === 'register';
  main.innerHTML = `<section class="wrap page-space"><div class="form-narrow">${back('/#catalog', 'К каталогу')}
    ${heading(registration ? 'Создать аккаунт' : 'Войти в аккаунт')}
    ${session.mode === 'hosted' ? `<div class="panel form"><p>Войдите через ChatGPT, чтобы писать владельцам, оставлять отзывы и размещать объявления.</p>
      <a class="button primary" href="/signin-with-chatgpt?return_to=${encodeURIComponent(next)}" target="_top">Войти через ChatGPT</a></div>` :
      `<form class="panel form" id="auth-form">${registration ? '<label>Ваше имя<input name="name" autocomplete="name" required minlength="2" maxlength="60"></label>' : ''}
      <label>Электронная почта<input type="email" name="email" autocomplete="email" required maxlength="200" placeholder="you@example.com"></label>
      <label>Пароль<input type="password" name="password" autocomplete="${registration ? 'new-password' : 'current-password'}" required minlength="10" maxlength="128">${registration ? '<span class="field-note">Минимум 10 символов</span>' : ''}</label>
      <button class="button primary" type="submit">${registration ? 'Зарегистрироваться' : 'Войти'}</button><p class="form-error" role="alert"></p>
      <p class="muted">${registration ? `Есть аккаунт? <a class="text-button" href="${link}">Войдите</a>` : `Впервые на сайте? <a class="text-button" href="${link}&amp;mode=register">Зарегистрируйтесь</a>`}</p></form>`}</div></section>`;
  const form = main.querySelector('#auth-form');
  if (form) bindForm(form, async (fields) => {
    const result = await api(registration ? '/api/register' : '/api/login', { method: 'POST', data: Object.fromEntries(fields) });
    session.user = result.user;
    renderChrome();
    await navigate(next, { replace: true });
  });
}

function textInput(label, name, data, { min = 1, max = 100, type = 'text', placeholder = '', optional = false } = {}) {
  const bounds = type === 'number' ? `min="${min}" max="${max}"` : `minlength="${min}" maxlength="${max}"`;
  return `<label>${label}<input type="${type}" name="${name}" ${bounds} value="${escape(data[name])}" ${optional ? '' : 'required'} placeholder="${escape(placeholder)}"></label>`;
}

async function listingForm(id, route) {
  const room = id ? await api(`/api/listings/${encodeURIComponent(id)}`) : {};
  if (route !== currentRoute) return;
  if (id && !room.own) throw new Error('Редактировать объявление может его автор.');
  const title = id ? 'Редактировать объявление' : 'Добавить помещение';
  document.title = `${title} — Переговорная`;
  main.innerHTML = `<section class="wrap page-space"><div class="form-wide">${back('/account', 'К моим объявлениям')}
    ${heading(title, 'Объявление появится в каталоге после проверки модератором.')}
    ${room.moderatorNote ? `<div class="panel"><strong>Комментарий модератора</strong><p>${escape(room.moderatorNote)}</p></div>` : ''}
    <form class="panel form" id="listing-form">${id ? `<input type="hidden" name="version" value="${room.version}">` : ''}
    ${textInput('Название помещения', 'title', room, { min: 4, max: 90, placeholder: 'Например, Переговорная «Свет»' })}
    <div class="fields"><label>Тип помещения<select name="type" required>${option('', 'Выберите тип', room.type ?? '')}${kinds.map((kind) => option(kind, kind, room.type)).join('')}</select></label>
    ${textInput('Район Санкт-Петербурга', 'district', room, { min: 2, max: 60, placeholder: 'Например, Центральный' })}</div>
    <div class="fields">${textInput('Улица и номер дома', 'address', room, { min: 5, max: 150, placeholder: 'Невский проспект, 28' })}
    ${textInput('Телефон владельца', 'phone', room, { min: 7, max: 25, type: 'tel', placeholder: '+7 (999) 000-00-00' })}</div>
    <div class="fields three">${textInput('Цена, ₽/час', 'price', room, { max: 1000000, type: 'number' })}${textInput('Вместимость, чел.', 'capacity', room, { max: 500, type: 'number' })}${textInput('Площадь, м²', 'area', room, { max: 10000, type: 'number' })}</div>
    <label>Описание<textarea name="description" required minlength="20" maxlength="2500" placeholder="Расскажите о помещении и условиях аренды">${escape(room.description)}</textarea></label>
    ${textInput('Оснащение через запятую', 'amenities', { amenities: room.amenities?.join(', ') }, { max: 240, optional: true, placeholder: 'Wi-Fi, экран, флипчарт' })}
    ${room.photos?.length ? `<div><p class="field-note">Снимите отметку с фото, чтобы удалить его.</p><div class="existing-photos">${room.photos.map((src, index) => `<label><img src="${escape(src)}" alt="Фото ${index + 1}"><input type="checkbox" name="keep" value="${escape(src.split('/').at(-1))}" checked>Оставить</label>`).join('')}</div></div>` : ''}
    <label class="upload-box">${icon('camera')} Фотографии<input name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple ${id ? '' : 'required'}><span class="field-note">От 1 до 6 фотографий в JPEG, PNG или WebP. Каждая до 3 МБ.</span></label>
    <div class="form-actions"><button class="button primary" type="submit">Отправить на модерацию</button><a class="button outline" href="/account">Отмена</a></div><p class="form-error" role="alert"></p>
    </form></div></section>`;
  bindForm(main.querySelector('#listing-form'), async (fields) => {
    await api(id ? `/api/listings/${id}` : '/api/listings', { method: id ? 'PUT' : 'POST', data: fields });
    announce('Объявление отправлено на модерацию.');
    await navigate('/account');
  });
}

function tabs(active) {
  const items = [['/account', 'Мои объявления'], ['/account/chat', 'Сообщения']];
  if (isStaff()) items.push(['/moderation', 'Модерация']);
  if (session.user.role === 'admin') items.push(['/users', 'Пользователи']);
  return `<nav class="tabs" aria-label="Разделы личного кабинета">${items.map(([path, label]) =>
    `<a class="button outline compact" href="${path}"${active === path ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
}

const addLink = `<a class="button primary" href="/add">${icon('plus')} Добавить помещение</a>`;

async function account(route) {
  const rooms = await api('/api/mine');
  if (route !== currentRoute) return;
  document.title = 'Личный кабинет — Переговорная';
  main.innerHTML = `<section class="wrap page-space"><div class="section-head"><div>${heading('Личный кабинет', escape(`${session.user.name} · ${roles[session.user.role]}`))}</div>
    ${session.mode === 'hosted' ? '<a class="button outline" href="/signout-with-chatgpt?return_to=%2F" target="_top">Выйти</a>' : '<button class="button outline" type="button" id="logout">Выйти</button>'}</div>
    ${tabs('/account')}<div class="section-head"><h2>Мои объявления</h2>${rooms.length ? addLink : ''}</div>
    ${rooms.length ? `<div class="row-list">${rooms.map((room) => `<div class="list-row"><div class="row-main"><img src="${escape(room.photos[0])}" alt=""><div><h3><a href="${roomPath(room)}">${escape(room.title)}</a></h3>
      ${headingStatus(room.status)}${room.moderatorNote ? `<p class="muted">Комментарий модератора · ${escape(room.moderatorNote)}</p>` : ''}</div></div><a class="button outline compact" href="/edit/${room.id}">Редактировать</a></div>`).join('')}</div>` :
    empty('У вас пока нет объявлений', 'Добавьте своё рабочее помещение, чтобы отправить его на модерацию.', addLink)}</section>`;
  main.querySelector('#logout')?.addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try { await api('/api/logout', { method: 'POST' }); session.user = null; renderChrome(); await navigate('/'); }
    catch (error) { announce(error.message); }
    finally { button.disabled = false; }
  });
}

async function moderation(route) {
  const rooms = await api('/api/moderation');
  if (route !== currentRoute) return;
  document.title = 'Модерация — Переговорная';
  main.innerHTML = `<section class="wrap page-space">${heading('Модерация', 'Проверьте фотографии, описание и условия аренды.')}${tabs('/moderation')}
    ${rooms.length ? rooms.map((room) => `<article class="panel"><div class="row-main"><img src="${escape(room.photos[0])}" alt=""><div><h2><a href="${roomPath(room)}">${escape(room.title)}</a></h2>
      <p class="muted">${escape(room.ownerName)} · ${escape(room.address)} · ${money(room.price)} / час</p></div></div>
      <form class="moderation-form" data-id="${room.id}" data-version="${room.version}"><div class="panel-actions"><a class="button outline compact" href="${roomPath(room)}">Открыть объявление</a>
      <button class="button primary compact" name="status" value="published" type="submit">Одобрить</button></div><label>Комментарий для возврата<textarea name="note" maxlength="500" placeholder="Что нужно исправить"></textarea></label>
      <div><button class="button outline compact" name="status" value="changes" type="submit">Вернуть на доработку</button></div><p class="form-error" role="alert"></p></form></article>`).join('') :
    empty('Очередь пуста', 'Новые объявления появятся здесь после отправки на проверку.')}</section>`;
  for (const form of main.querySelectorAll('.moderation-form')) bindForm(form, async (fields) => {
    const status = fields.get('status') ?? 'changes';
    await api(`/api/moderation/${form.dataset.id}`, { method: 'POST', data: { status, note: fields.get('note'), version: Number(form.dataset.version) } });
    announce(status === 'published' ? 'Объявление опубликовано.' : 'Объявление возвращено автору.');
    await moderation(route);
  });
}

async function userAdmin(route) {
  const people = await api('/api/users');
  if (route !== currentRoute) return;
  document.title = 'Управление пользователями — Переговорная';
  main.innerHTML = `<section class="wrap page-space">${heading('Пользователи', 'Назначайте модераторов из числа зарегистрированных пользователей.')}${tabs('/users')}
    <div class="row-list">${people.map((person) => `<div class="list-row"><div class="row-main">${icon('user')}<div><h3>${escape(person.name)}</h3><p class="muted">${escape(person.email)}</p></div></div>
    <div class="panel-actions"><span class="status">${roles[person.role]}</span>${person.role === 'admin' ? '' : `<button class="button outline compact" type="button" data-id="${escape(person.id)}" data-role="${person.role === 'user' ? 'moderator' : 'user'}">${person.role === 'user' ? 'Назначить модератором' : 'Снять роль модератора'}</button>`}</div></div>`).join('')}</div></section>`;
  for (const button of main.querySelectorAll('button[data-role]')) button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      await api(`/api/users/${encodeURIComponent(button.dataset.id)}`, { method: 'POST', data: { role: button.dataset.role } });
      announce('Роль обновлена.');
      await userAdmin(route);
    } catch (error) { announce(error.message); }
    finally { button.disabled = false; }
  });
}

async function chat(id, route) {
  const [threads, thread] = await Promise.all([api('/api/threads'), id ? api(`/api/threads/${id}`) : null]);
  if (route !== currentRoute) return;
  document.title = 'Сообщения — Переговорная';
  main.innerHTML = `<section class="wrap page-space">${heading('Сообщения')}${tabs('/account/chat')}
    ${threads.length ? `<div class="chat-layout"><nav class="panel thread-list" aria-label="Диалоги">${threads.map((item) => `<a class="thread" href="/account/chat/${item.id}"${item.id === id ? ' aria-current="page"' : ''}>
      <strong>${escape(item.otherName)}</strong><small class="muted">${escape(item.title)}</small></a>`).join('')}</nav>
      ${thread ? `<section class="panel chat-panel"><div class="chat-header"><h2>${escape(thread.otherName)}</h2><a href="/rooms/${thread.listingId}">${escape(thread.title)}</a></div>
      <div class="messages" aria-label="История сообщений"></div><form class="form message-form"><label>Сообщение<textarea name="body" required maxlength="3000" placeholder="Напишите сообщение"></textarea></label>
      <div><button class="button primary" type="submit">Отправить</button></div><p class="form-error" role="alert"></p></form></section>` : empty('Выберите диалог', 'Откройте переписку из списка.')} </div>` :
      empty('Диалогов пока нет', 'Откройте объявление в каталоге, чтобы написать владельцу.', '<a class="button outline" href="/#catalog">Перейти в каталог</a>')}</section>`;
  if (!thread) return;
  const history = main.querySelector('.messages');
  let latest = null;
  function displayMessages(data, force = false) {
    if (route !== currentRoute) return;
    const revision = data.map((item) => item.id).join(',');
    if (revision === latest) return;
    const atBottom = history.scrollHeight - history.scrollTop - history.clientHeight < 90;
    history.innerHTML = data.length ? data.map((item) => `<div class="message ${item.own ? 'mine' : ''}"><p>${escape(item.body)}</p><small>${escape(item.name)} · ${dateTime.format(item.created)}</small></div>`).join('') : '<p class="muted">Напишите первое сообщение.</p>';
    latest = revision;
    if (force || atBottom) history.scrollTop = history.scrollHeight;
  }
  displayMessages(thread.messages, true);
  const form = main.querySelector('.message-form');
  bindForm(form, async (data) => {
    await api(`/api/threads/${id}`, { method: 'POST', data: Object.fromEntries(data) });
    form.reset();
    displayMessages((await api(`/api/threads/${id}`)).messages, true);
  });
  let updating = false;
  refreshChat = setInterval(async () => {
    if (document.hidden || updating) return;
    updating = true;
    try { displayMessages((await api(`/api/threads/${id}`)).messages); }
    catch { /* The next refresh retries transient network errors. */ }
    finally { updating = false; }
  }, 4000);
}

async function renderRoute({ focus = true } = {}) {
  const route = ++currentRoute;
  clearInterval(refreshChat);
  document.title = baseTitle;
  const path = location.pathname.replace(/\/$/, '') || '/';
  const segments = path.split('/').slice(1);
  main.innerHTML = '<div class="wrap page-space" role="status">Загрузка…</div>';
  try {
    if (path === '/') await catalog(route);
    else if (segments[0] === 'rooms') await detail(segments[1], route);
    else if (path === '/signin') authPage();
    else if (!session.user) {
      await navigate(signin(path), { replace: true });
      return;
    } else if (path === '/add' || segments[0] === 'edit') await listingForm(segments[1], route);
    else if (path === '/account') await account(route);
    else if (segments[0] === 'account' && segments[1] === 'chat') await chat(segments[2], route);
    else if (path === '/moderation') await moderation(route);
    else if (path === '/users') await userAdmin(route);
    else throw new Error('Страница не найдена.');
  } catch (error) {
    if (route === currentRoute) main.innerHTML = `<section class="wrap page-space">${back('/#catalog', 'К каталогу')}${empty('Не удалось открыть страницу', escape(error.message), '<a class="button outline" href="/">На главную</a>')}</section>`;
  }
  if (route !== currentRoute) return;
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  else if (focus) { window.scrollTo({ top: 0, behavior: 'instant' }); main.focus({ preventScroll: true }); }
}

async function navigate(path, { replace = false } = {}) {
  window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
  await renderRoute();
}

document.addEventListener('click', (event) => {
  const anchor = event.target.closest('a[href]');
  if (!anchor || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || anchor.target || anchor.hasAttribute('download')) return;
  const href = anchor.getAttribute('href');
  if (!href.startsWith('/') || href.startsWith('//')) return;
  const url = new URL(anchor.href);
  if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
  event.preventDefault();
  void navigate(`${url.pathname}${url.search}${url.hash}`);
});
window.addEventListener('popstate', () => { void renderRoute(); });

try { session = await api('/api/session'); }
catch { announce('Не удалось проверить вход. Каталог остаётся доступен.'); }
renderChrome();
await renderRoute({ focus: false });
