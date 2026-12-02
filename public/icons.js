const paths = {
  logo: '<path d="M4 20V4h10v16M4 4l10-2m0 18 5-2V6l-5-2M8 11v3"/>',
  pin: '<path d="M20 10c0 5-8 10-8 10s-8-5-8-10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  people: '<path d="M3 19v-2a4 4 0 0 1 4-4h5a4 4 0 0 1 4 4v2m1-6a4 4 0 0 1 4 4v2"/><circle cx="9.5" cy="7" r="3"/><path d="M16 4a3 3 0 0 1 0 6"/>',
  area: '<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M8 16l8-8m-4 0h4v4"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2-5.5-2.9-5.5 2.9 1-6.2L3 9.6l6.2-.9L12 3Z"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  filter: '<path d="M4 7h3m4 0h9M4 17h9m4 0h3"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  message: '<path d="M21 11a8 8 0 0 1-8 8H5l1.5-3.4A8 8 0 1 1 21 11Z"/><path d="M9 11h6"/>',
  phone: '<path d="M8 3H5a2 2 0 0 0-2 2c0 8.8 7.2 16 16 16a2 2 0 0 0 2-2v-3l-5-2-2 2a12 12 0 0 1-6-6l2-2-2-5Z"/>',
  camera: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="m8 6 1-2h6l1 2"/><circle cx="12" cy="13" r="3"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  inbox: '<path d="M4 7h16l2 9v4H2v-4l2-9Z"/><path d="M2 16h6l2 2h4l2-2h6"/>'
};

export function icon(name, extra = '') {
  return `<svg class="icon ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? ''}</svg>`;
}
