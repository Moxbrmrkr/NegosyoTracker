// Apply the browser preference before the first paint, including sign-in screens.
(() => {
  let preference = 'system';
  try {
    const saved = localStorage.getItem('negosyo-theme');
    if (['light', 'dark', 'system'].includes(saved)) preference = saved;
  } catch {
    // Private browsing may restrict storage.
  }
  const theme =
    preference === 'system'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : preference;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', theme === 'dark' ? '#000000' : '#126b53');
})();
