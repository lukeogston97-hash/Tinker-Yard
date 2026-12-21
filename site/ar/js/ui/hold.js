// Tap and press-and-hold on the open part of the screen (everything that is not a control).
// A ring fills around the finger; once full, the hold is "armed" and the finger can still slide
// to fine-tune the spot before letting go.
//
// Progress is advanced from the game loop (update), not window.requestAnimationFrame, because
// the page's own animation frames stop while an AR session is running.
export function createHoldGesture(surface, ring, handlers, holdMs = 420) {
  const SLOP = 16; // px the finger may wander before a press stops counting as a hold
  let pid = null, t0 = 0, sx = 0, sy = 0, x = 0, y = 0, armed = false, dead = false;

  const moveRing = () => { ring.style.left = `${x}px`; ring.style.top = `${y}px`; };
  function end() { pid = null; armed = false; dead = false; ring.hidden = true; ring.classList.remove('is-armed'); }

  surface.addEventListener('pointerdown', (e) => {
    if (pid !== null) return;
    pid = e.pointerId; t0 = performance.now(); sx = x = e.clientX; sy = y = e.clientY; armed = false;
    dead = handlers.canHold ? !handlers.canHold() : false;
    try { surface.setPointerCapture(pid); } catch { /* fine */ }
    if (!dead) { ring.style.setProperty('--p', '0'); moveRing(); ring.hidden = false; }
    e.preventDefault();
  });
  surface.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid) return;
    x = e.clientX; y = e.clientY;
    if (armed) { moveRing(); handlers.onHoldMove?.(x, y); }
    else if (!dead && Math.hypot(x - sx, y - sy) > SLOP) { dead = true; ring.hidden = true; }
  });
  const finish = (e, cancelled) => {
    if (e.pointerId !== pid) return;
    const wasArmed = armed, quick = performance.now() - t0 < holdMs, moved = Math.hypot(x - sx, y - sy) > SLOP;
    end();
    if (wasArmed) (cancelled ? handlers.onHoldCancel : handlers.onHoldEnd)?.(x, y);
    else if (!cancelled && quick && !moved) handlers.onTap?.(x, y);
  };
  surface.addEventListener('pointerup', (e) => finish(e, false));
  surface.addEventListener('pointercancel', (e) => finish(e, true));

  return {
    update() {
      if (pid === null || armed || dead) return;
      const p = Math.min(1, (performance.now() - t0) / holdMs);
      ring.style.setProperty('--p', p.toFixed(3));
      if (p >= 1) { armed = true; ring.classList.add('is-armed'); handlers.onHoldStart?.(x, y); }
    },
    cancel() { if (pid !== null) { const was = armed; end(); if (was) handlers.onHoldCancel?.(); } },
  };
}
