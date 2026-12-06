(() => {
  const root = document.documentElement;
  try {
    if (localStorage.getItem('invoice-ui-theme') === 'light') root.dataset.theme = 'light';
    if (localStorage.getItem('invoice-ui-calm') === 'true') root.dataset.calm = '';
  } catch {}
  if (new URLSearchParams(location.search).get('scene') === '0') root.dataset.scene = 'off';
})();
