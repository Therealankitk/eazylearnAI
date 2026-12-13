// Applies the saved theme before React loads to avoid a flash of the wrong theme.
(function () {
  try {
    var saved = localStorage.getItem('eazylearn-theme');
    var theme = saved || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
  } catch {
    document.documentElement.dataset.theme = 'light';
  }
})();
