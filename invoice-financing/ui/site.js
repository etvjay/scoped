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

const funding = document.querySelector('#financing[data-read-only]');
if (funding) {
  const walkthrough = document.querySelector('#walkthrough');
  const panels = [funding, walkthrough];
  const links = panels.map(panel => document.querySelector(`#app-nav a[href="#${panel.id}"]`));
  const showView = (focus = false) => {
    const active = location.hash === '#walkthrough' ? walkthrough : funding;
    const changed = active.hidden;
    panels.forEach((panel, index) => {
      panel.hidden = panel !== active;
      if (panel === active) links[index].setAttribute('aria-current', 'page');
      else links[index].removeAttribute('aria-current');
    });
    if (focus && changed) {
      const heading = active.querySelector('h1');
      heading.tabIndex = -1;
      heading.focus({preventScroll: true});
      window.scrollTo(0, 0);
    }
  };
  showView();
  window.addEventListener('hashchange', () => showView(true));
  document.querySelector('.skip').addEventListener('click', event => {
    event.preventDefault();
    document.querySelector('#main').focus();
  });
}
