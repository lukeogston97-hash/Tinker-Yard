// Things in the yard: what they weigh, their solid shape, and the tidy-up rule.
// No three.js in here (the same file has to run on the server later).
//
// Luke's rule: everything players knock over or move tidies itself. A "set piece" (one cone,
// or a whole wall of boxes) pops back a while after it was last disturbed, once it has come
// to rest and nobody is in the way.
import { G, STATIC_WORLD, LOOSE } from './groups.js';

// shapes: ['box', [half x, y, z], [at x, y, z]] | ['cyl', halfHeight, radius, at] | ['cone', halfHeight, radius, at] | ['ball', radius, at]
// `at` is measured from the prop's own origin, which is on the ground under its middle.
// drag: [sliding, spinning]. Round things get more, standing in for the rolling resistance a real
// tyre or ball has; without it a knocked tyre rolls right across the yard.
export const PROP_KINDS = {
  cone: { mass: 0.07, friction: 0.7, bounce: 0.15, drag: [0.2, 0.7], shapes: [['box', [0.052, 0.005, 0.052], [0, 0.005, 0]], ['cone', 0.065, 0.036, [0, 0.075, 0]]] },
  tyre: { mass: 0.14, friction: 0.9, bounce: 0.4, drag: [0.7, 1.4], shapes: [['cyl', 0.023, 0.056, [0, 0.023, 0]]] },
  carton: { mass: 0.05, friction: 0.5, bounce: 0.1, shapes: [['box', [0.07, 0.07, 0.07], [0, 0.07, 0]]] },
  pin: { mass: 0.1, friction: 0.5, bounce: 0.25, drag: [0.35, 0.9], shapes: [['cyl', 0.05, 0.022, [0, 0.05, 0]], ['cyl', 0.025, 0.013, [0, 0.125, 0]]] },
  ball: { mass: 0.16, friction: 0.6, bounce: 0.7, drag: [0.4, 0.9], shapes: [['ball', 0.11, [0, 0.11, 0]]] },
  barrier: { mass: 1.4, friction: 0.6, bounce: 0.1, shapes: [['box', [0.25, 0.1, 0.03], [0, 0.1, 0]], ['box', [0.25, 0.015, 0.08], [0, 0.015, 0]]] },
  flag: { mass: 0.2, friction: 0.7, bounce: 0.1, shapes: [['cyl', 0.006, 0.05, [0, 0.006, 0]], ['cyl', 0.24, 0.008, [0, 0.26, 0]]] },
  tree: { fixed: true, shapes: [['cyl', 0.3, 0.06, [0, 0.3, 0]]] },
  board: { fixed: true, shapes: [['box', [1.04, 0.3, 0.5], [0, 0.3, 0.45]]] },
  ramp: { fixed: true, friction: 0.9, hulls: 'ramp' },
  rock_a: { fixed: true, friction: 1.0, hulls: 'rock_a' },
  rock_b: { fixed: true, friction: 1.0, hulls: 'rock_b' },
  rock_c: { fixed: true, friction: 1.0, hulls: 'rock_c' },
  rock_slab: { fixed: true, friction: 1.0, hulls: 'rock_slab' },
};

export const TIDY = {
  after: 15, // seconds after the last movement before a set piece pops back (30 in the plan; shorter here so it is easy to see)
  moved: 0.03, // metres off its spot that counts as "moved"
  tipped: 0.1, // or leaning by about this much (radians)
  clear: 0.55, // the car has to be this far from where the piece belongs
  still: 0.06, // m/s: slower than this counts as at rest
};

const yawQuat = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

// placements: [{ kind, x, z, y?, yaw?, set? }]. shapes: the contents of models/shapes.json.
export function createProps(RAPIER, world, placements, shapes) {
  const items = [];
  const sets = new Map();

  for (const [i, place] of placements.entries()) {
    const kind = PROP_KINDS[place.kind];
    if (!kind) throw new Error(`no prop kind called ${place.kind}`);
    const home = { pos: { x: place.x, y: place.y || 0, z: place.z }, rot: yawQuat(place.yaw || 0) };
    const desc = kind.fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic().setLinearDamping(kind.drag?.[0] ?? 0.05).setAngularDamping(kind.drag?.[1] ?? 0.3);
    const body = world.createRigidBody(desc.setTranslation(home.pos.x, home.pos.y, home.pos.z).setRotation(home.rot));
    const group = kind.fixed ? STATIC_WORLD(G.ROCK) : LOOSE;
    const finish = (c, share) => {
      c.setFriction(kind.friction ?? 0.6).setRestitution(kind.bounce ?? 0.1).setCollisionGroups(group);
      if (!kind.fixed) c.setMass(kind.mass * share);
      world.createCollider(c, body);
    };
    if (kind.hulls) {
      for (const pts of shapes[kind.hulls].hulls) {
        const c = RAPIER.ColliderDesc.convexHull(new Float32Array(pts));
        if (c) finish(c, 0);
      }
    } else {
      for (const s of kind.shapes) {
        const at = s[s.length - 1];
        const c = s[0] === 'box' ? RAPIER.ColliderDesc.cuboid(s[1][0], s[1][1], s[1][2])
          : s[0] === 'cyl' ? RAPIER.ColliderDesc.cylinder(s[1], s[2])
            : s[0] === 'cone' ? RAPIER.ColliderDesc.cone(s[1], s[2])
              : RAPIER.ColliderDesc.ball(s[1]);
        finish(c.setTranslation(at[0], at[1], at[2]), 1 / kind.shapes.length);
      }
    }
    const item = { kind: place.kind, fixed: !!kind.fixed, body, home, pop: 0, gone: 0, set: place.set ?? `#${i}`, tint: place.tint || null };
    items.push(item);
    if (!item.fixed) {
      if (!sets.has(item.set)) sets.set(item.set, { members: [], quiet: 0, since: 0, away: false });
      sets.get(item.set).members.push(item);
    }
  }

  const moved = (it) => {
    if (it.gone) return false;
    const t = it.body.translation(), q = it.body.rotation(), h = it.home;
    if (Math.hypot(t.x - h.pos.x, t.y - h.pos.y, t.z - h.pos.z) > TIDY.moved) return true;
    const d = Math.abs(q.x * h.rot.x + q.y * h.rot.y + q.z * h.rot.z + q.w * h.rot.w); // 1 = same way up and round
    return 2 * Math.acos(Math.min(1, d)) > TIDY.tipped;
  };
  const moving = (it) => {
    if (it.gone || it.body.isSleeping()) return false;
    const v = it.body.linvel(), w = it.body.angvel();
    return Math.hypot(v.x, v.y, v.z) > TIDY.still || Math.hypot(w.x, w.y, w.z) > 1.0;
  };

  const home = (it) => {
    it.body.setEnabled(true);
    it.body.setTranslation(it.home.pos, true); it.body.setRotation(it.home.rot, true);
    it.body.setLinvel({ x: 0, y: 0, z: 0 }, true); it.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    it.gone = 0; it.pop = 1;
  };
  const clearOf = (set, cars) => !cars.some((c) => set.members.some((it) => Math.hypot(c.x - it.home.pos.x, c.z - it.home.pos.z) < TIDY.clear));

  // Call once per frame. cars: [{ x, z }] for every vehicle in the yard. Returns how many set pieces popped back.
  function update(dt, cars = []) {
    let popped = 0;
    for (const set of sets.values()) {
      if (set.away) { // lifted out of the way, waiting for its spot to be clear
        if (clearOf(set, cars)) { set.members.forEach(home); set.away = false; popped++; }
        continue;
      }
      if (!set.members.some(moved)) { set.quiet = 0; set.since = 0; continue; }
      set.since += dt;
      set.quiet = set.members.some(moving) ? 0 : set.quiet + dt;
      // tidy once it has been at rest long enough; or regardless, if it has been a mess for ages
      // (a ball that never quite stops, a tyre a wheel keeps spinning)
      if (set.quiet < TIDY.after && set.since < TIDY.after * 3) continue;
      set.quiet = 0; set.since = 0;
      if (clearOf(set, cars)) { set.members.forEach(home); popped++; continue; }
      // Somebody is parked where it belongs. Lift the pieces out (which also frees a car that is
      // beached on them) and put them back when the spot is clear.
      for (const it of set.members) { it.body.setEnabled(false); it.gone = 1; }
      set.away = true;
    }
    for (const it of items) if (it.pop > 0) it.pop = Math.max(0, it.pop - dt / 0.35);
    return popped;
  }

  return { items, sets, update };
}
