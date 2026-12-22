// Turns the stick (or the keys) into throttle and steering, in one of two styles.
//
//   'point': push the stick the way you want to go on the screen, and the car turns to go there.
//   'rc':    like a real RC transmitter: up and down is throttle, left and right is steering.
//
// Both give { throttle, steer } from -1 to 1 (steer above zero turns right).

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function createDrive() {
  let reversing = false;

  // stick: { x, y } with right and up positive. yaw: the way the car points (0 = south, growing towards east).
  function read(mode, stick, yaw, speed) {
    const mag = Math.min(1, Math.hypot(stick.x, stick.y));
    if (mag < 0.01) { reversing = false; return { throttle: 0, steer: 0 }; }
    if (mode === 'rc') return { throttle: stick.y, steer: stick.x };

    // The camera never turns: up the screen is north (-z), right is east (+x).
    const want = Math.atan2(stick.x, -stick.y);
    const off = wrap(want - yaw); // how far the nose is from where the stick points; above zero = it lies to the car's left
    // Pointing well behind the car backs it up instead of swinging the nose all the way round.
    if (Math.abs(off) > (reversing ? 1.75 : 2.5) && speed < 0.35) reversing = true;
    else if (Math.abs(off) < 1.75) reversing = false;
    if (reversing) {
      const tail = wrap(off - Math.PI); // the same thing for the tail
      return { throttle: -mag, steer: Math.max(-1, Math.min(1, tail * 2.2)) };
    }
    const turn = Math.max(-1, Math.min(1, -off * 2.2));
    return { throttle: mag * (0.4 + 0.6 * Math.max(0, Math.cos(off))), steer: turn };
  }
  return { read };
}

// Arrow keys and WASD as a stick.
export function createKeys() {
  const down = new Set();
  const map = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
  const out = { x: 0, y: 0, active: false };
  const refresh = () => { out.x = (down.has('r') ? 1 : 0) - (down.has('l') ? 1 : 0); out.y = (down.has('u') ? 1 : 0) - (down.has('d') ? 1 : 0); out.active = down.size > 0; };
  addEventListener('keydown', (e) => { const k = map[e.code]; if (k) { down.add(k); refresh(); e.preventDefault(); } });
  addEventListener('keyup', (e) => { const k = map[e.code]; if (k) { down.delete(k); refresh(); } });
  addEventListener('blur', () => { down.clear(); refresh(); });
  return out;
}
