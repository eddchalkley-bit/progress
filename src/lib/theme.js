// Appearance: follow the phone, or always light / always dark.
// Many people with ME/CFS or long covid find bright screens hard, so dark mode is one tap away
// in Settings rather than tied to the phone's setting.
const KEY = 'progress-theme';
const BAR = { light: '#F4F2ED', dark: '#0E1413' };

export function getTheme() {
  try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; }
}

export function applyTheme(theme = getTheme()) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme;
  else delete root.dataset.theme;
  // Keep the iPhone status bar in step with the chosen theme.
  const dark = theme === 'dark' || (theme === 'auto' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    if (theme === 'auto') m.setAttribute('content', m.media?.includes('dark') ? BAR.dark : BAR.light);
    else m.setAttribute('content', dark ? BAR.dark : BAR.light);
  });
}

export function setTheme(theme) {
  try { if (theme === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, theme); } catch { /* private mode */ }
  applyTheme(theme);
}
