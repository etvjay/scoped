const toggle = document.querySelector('#theme');
const root = document.documentElement;
const sync = () => toggle.setAttribute('aria-pressed', String(root.dataset.theme === 'light'));
toggle.hidden = false;
sync();
toggle.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('invoice-ui-theme', root.dataset.theme); } catch {}
  sync();
});
const calm = document.querySelector('#calm');
calm.hidden = false;
calm.setAttribute('aria-pressed', String(root.hasAttribute('data-calm')));
calm.addEventListener('click', () => {
  const enabled = root.toggleAttribute('data-calm');
  calm.setAttribute('aria-pressed', String(enabled));
  try { localStorage.setItem('invoice-ui-calm', String(enabled)); } catch {}
});

const sidebar = document.querySelector('#sidebar-toggle');
if (sidebar) {
  sidebar.hidden = false;
  sidebar.addEventListener('click', () => {
    const collapsed = document.body.classList.toggle('nav-collapsed');
    sidebar.setAttribute('aria-expanded', String(!collapsed));
    sidebar.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
  });
}
