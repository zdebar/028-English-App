(() => {
  const root = document.documentElement;
  let theme = null;

  try {
    const storedTheme = localStorage.getItem('theme_active');
    if (storedTheme === 'light' || storedTheme === 'dark') {
      theme = storedTheme;
    }
  } catch {
    // Fall back to the system preference when storage is unavailable.
  }

  if (!theme) {
    theme = globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  }

  root.classList.remove('light', 'dark');
  root.classList.add(theme);
  document
    .querySelector("meta[name='theme-color']")
    ?.setAttribute('content', theme === 'dark' ? '#111827' : '#f7b740');
})();
