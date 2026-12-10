export async function api(path, { method = 'GET', data, formData } = {}) {
  const options = { method, headers: { Accept: 'application/json' }, credentials: 'same-origin' };
  if (formData) {
    options.body = formData;
  } else if (data !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }
  const response = await fetch(path, options);
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) {
    const error = new Error(result?.detail || result?.error || 'Не удалось загрузить данные. Попробуйте ещё раз.');
    error.status = response.status;
    throw error;
  }
  return result;
}

export const money = (amount) => `${new Intl.NumberFormat('ru-RU').format(amount)} ₽`;
export const TYPES = ['Переговорная', 'Кабинет', 'Коворкинг', 'Лофт', 'Другое'];
export const ROLES = { user: 'Пользователь', moderator: 'Модератор', admin: 'Администратор' };
export const STATUSES = { pending: 'На модерации', published: 'Опубликовано', changes: 'Нужны правки' };
