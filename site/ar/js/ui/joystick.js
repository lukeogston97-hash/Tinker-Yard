// One-thumb drive stick. Wherever the thumb lands inside the ring becomes the centre, so
// touching it never jerks the car: only moving the thumb does.
export function createJoystick(el) {
  const knob = el.querySelector('.stick-knob');
  const out = { x: 0, y: 0, active: false }; // x: right is +1, y: up is +1
  const DEAD = 0.08;
  let pid = null, ox = 0, oy = 0, travel = 50;

  function move(dx, dy) {
    const d = Math.hypot(dx, dy), k = d > travel ? travel / d : 1;
    dx *= k; dy *= k;
    knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    const nx = dx / travel, ny = -dy / travel, m = Math.hypot(nx, ny);
    if (m < DEAD) { out.x = 0; out.y = 0; return; }
    const s = (m - DEAD) / (1 - DEAD) / m;
    out.x = nx * s; out.y = ny * s;
  }
  function release(e) {
    if (e && e.pointerId !== pid) return;
    pid = null; out.x = 0; out.y = 0; out.active = false;
    knob.style.transform = ''; el.classList.remove('is-active');
  }
  el.addEventListener('pointerdown', (e) => {
    if (pid !== null) return;
    pid = e.pointerId; ox = e.clientX; oy = e.clientY;
    travel = el.getBoundingClientRect().width / 2 - 24;
    try { el.setPointerCapture(pid); } catch { /* older browsers */ }
    out.active = true; el.classList.add('is-active');
    e.preventDefault(); e.stopPropagation();
  });
  el.addEventListener('pointermove', (e) => { if (e.pointerId === pid) { move(e.clientX - ox, e.clientY - oy); e.preventDefault(); } });
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('beforexrselect', (e) => e.preventDefault()); // in AR: a stick touch is not a "tap on the world"
  out.reset = () => release();
  return out;
}
