// Light, dark or automatic. Kept on this device only, not in the backup.
{
  const KEY = 'workout.theme', phone = matchMedia('(prefers-color-scheme: dark)');
  const get = () => { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : 'auto'; };
  const apply = () => {
    const dark = get() === 'dark' || (get() === 'auto' && phone.matches);
    document.documentElement.toggleAttribute('data-dark', dark);
    document.querySelector('meta[name=theme-color]').content = dark ? '#000000' : '#f2f2f7';
  };
  phone.addEventListener('change', apply);
  window.appTheme = { get, set(v) { if (v === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); apply(); } };
  apply();
}
