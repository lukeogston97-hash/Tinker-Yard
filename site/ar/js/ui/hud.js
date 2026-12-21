// The DOM side of the game: start screen, the few in-game controls, the menu, and messages.
const $ = (id) => document.getElementById(id);

export function createHud(version) {
  const el = {
    ui: $('ui'), start: $('start'), hud: $('hud'), stick: $('stick'), coach: $('coach'), hint: $('hint'), toast: $('toast'),
    menu: $('menu'), btnMenu: $('btn-menu'), btnAR: $('btn-ar'), btnPractice: $('btn-practice'), note: $('start-note'),
    setup: $('setup'), check: $('check'), checkFold: $('check-fold'),
  };
  document.querySelectorAll('[data-version]').forEach((n) => { n.textContent = version; });
  // In AR, touches on controls must not also count as taps on the world.
  for (const n of [el.start, el.hud, el.menu]) n.addEventListener('beforexrselect', (e) => e.preventDefault());

  let toastTimer = 0, hintTimer = 0, hintKey = null;
  const actions = {};

  function toast(msg, ms = 3800) {
    el.toast.textContent = msg; el.toast.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.toast.hidden = true; }, ms);
  }
  // A hint has a key so the game can clear exactly the one it showed.
  function hint(key, msg, ms = 0) {
    hintKey = key; el.hint.textContent = msg; el.hint.hidden = false;
    clearTimeout(hintTimer); if (ms) hintTimer = setTimeout(() => clearHint(key), ms);
  }
  function clearHint(key) { if (!key || key === hintKey) { el.hint.hidden = true; hintKey = null; } }
  function coach(msg) { el.coach.textContent = msg || ''; el.coach.hidden = !msg; }

  function setMenu(open) {
    el.menu.hidden = !open; el.btnMenu.setAttribute('aria-expanded', String(open));
    if (open) actions.menuOpened?.();
  }
  const menuOpen = () => !el.menu.hidden;
  el.btnMenu.addEventListener('click', () => setMenu(!menuOpen()));
  el.menu.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act && actions[act]) actions[act]();
  });
  el.checkFold.addEventListener('toggle', () => actions.menuOpened?.());

  // view: 'start' (title screen), 'scan' (AR, looking for the floor), 'play' (driving)
  function show(view, { ar = false } = {}) {
    el.ui.classList.toggle('is-ar', ar);
    el.start.hidden = view !== 'start';
    el.hud.hidden = view === 'start';
    el.stick.hidden = view !== 'play';
    if (view !== 'scan') coach('');
    if (view !== 'play') clearHint();
    setMenu(false);
    el.menu.querySelectorAll('[data-only="ar"]').forEach((n) => { n.hidden = !ar; });
    el.menu.querySelector('.leave').textContent = ar ? 'Leave AR' : 'Back to start';
  }

  function startNote(msg) { el.note.textContent = msg || ''; el.note.hidden = !msg; }
  function arButton({ enabled, label }) { el.btnAR.disabled = !enabled; if (label) el.btnAR.textContent = label; }
  function practiceButton(enabled) { el.btnPractice.disabled = !enabled; }

  // Setup sliders. defs: [{ key, label, min, max, step, format }]
  function buildSetup(defs, values, onChange) {
    el.setup.textContent = '';
    for (const d of defs) {
      const label = document.createElement('label');
      const name = document.createElement('span'); name.textContent = d.label;
      const out = document.createElement('output');
      const input = document.createElement('input');
      Object.assign(input, { type: 'range', min: d.min, max: d.max, step: d.step, value: values[d.key] });
      const fmt = d.format || ((v) => String(v));
      out.textContent = fmt(Number(input.value));
      input.addEventListener('input', () => { const v = Number(input.value); out.textContent = fmt(v); onChange(d.key, v); });
      label.append(name, out, input); el.setup.append(label);
    }
  }

  return {
    el, actions, toast, hint, clearHint, coach, show, setMenu, menuOpen, startNote, arButton, practiceButton, buildSetup,
    setCheck(text) { el.check.textContent = text; },
    checkOpen: () => !el.menu.hidden && el.checkFold.open,
  };
}
