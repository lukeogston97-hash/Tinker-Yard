// Copied from the AR game (site/ar) for the look test. The real game gets its own copy in site/test/game/sim.
// Rock crawler physics: a chassis on two solid axles with four real, round wheels.
//
//   chassis --(slides up/down + rolls)--> axle --(spins)--> wheel            (rear)
//   chassis --(slides up/down + rolls)--> axle --(steers)--> knuckle --(spins)--> wheel   (front)
//
// The joints only locate the parts. The suspension itself is four coil-over shocks whose
// spring, damper and bump/droop-stop forces are applied by hand every step, at the real
// mounting points. Each wheel has its own motor, so a wheel in the air never robs the others.
//
// No three.js in here: this file also runs in Node for the automated driving tests.

import { add, sub, scale, dot, len, qIdent, qRot, clamp, approach } from './vec.js';
import { CAR_PART, CAR_WHEEL } from './groups.js';

const Q_Z90 = { x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }; // lays Rapier's Y-axis shapes along X
const ZERO = { x: 0, y: 0, z: 0 };

export function createCrawlerRig(RAPIER, world, spec, tune) {
  const R = spec.wheelRadius, wb = spec.wheelbase, hx = spec.track / 2, hz = wb / 2, kp = spec.kingpinInset;
  const m = spec.mass;
  const J = RAPIER.JointData;
  const Max = RAPIER.CoefficientCombineRule.Max;

  // ---- bodies -------------------------------------------------------------------------
  // Rest layout in the car's own frame (origin on the ground under the middle of the car).
  const rest = {
    chassis: { x: 0, y: R, z: 0 },
    axleF: { x: 0, y: R, z: hz },
    axleR: { x: 0, y: R, z: -hz },
    knuckleL: { x: hx - kp, y: R, z: hz },
    knuckleR: { x: -(hx - kp), y: R, z: hz },
    wheelFL: { x: hx, y: R, z: hz },
    wheelFR: { x: -hx, y: R, z: hz },
    wheelRL: { x: hx, y: R, z: -hz },
    wheelRR: { x: -hx, y: R, z: -hz },
  };
  const body = (name) => world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(rest[name].x, rest[name].y, rest[name].z).setCanSleep(false));

  const chassis = body('chassis');
  chassis.setAdditionalMassProperties(m.chassis,
    { x: spec.chassisCom[0], y: spec.chassisCom[1], z: spec.chassisCom[2] },
    { x: spec.chassisInertia[0], y: spec.chassisInertia[1], z: spec.chassisInertia[2] }, qIdent(), true);
  const shell = (half, at, friction, round = 0.006) => world.createCollider(
    RAPIER.ColliderDesc.roundCuboid(half[0] - round, half[1] - round, half[2] - round, round)
      .setTranslation(at[0], at[1], at[2]).setDensity(0).setFriction(friction).setRestitution(0.05)
      .setCollisionGroups(CAR_PART), chassis);
  shell([0.037, 0.014, 0.2], [0, 0.046, 0], 0.3); // frame rails
  shell([0.035, 0.008, 0.05], [0, 0.016, 0], 0.25, 0.004); // belly skid plate (slides over rocks)
  shell([0.097, 0.037, 0.082], [0, 0.12, 0], 0.35); // body between the wheel arches
  shell([0.097, 0.009, 0.23], [0, 0.157, 0.004], 0.35); // bonnet and tray, above the arches
  shell([0.09, 0.042, 0.078], [0, 0.198, -0.008], 0.35); // cab
  shell([0.08, 0.02, 0.05], [0, 0.262, -0.03], 0.35); // roof rack and its load
  shell([0.105, 0.012, 0.014], [0, 0.097, 0.247], 0.35, 0.005); // front bumper

  const makeAxle = (name) => {
    const b = body(name);
    world.createCollider(RAPIER.ColliderDesc.capsule(0.078, 0.0105).setRotation(Q_Z90)
      .setMass(m.axle * 0.8).setFriction(0.3).setCollisionGroups(CAR_PART), b);
    world.createCollider(RAPIER.ColliderDesc.ball(0.022).setTranslation(0.022, 0, 0)
      .setMass(m.axle * 0.2).setFriction(0.3).setCollisionGroups(CAR_PART), b); // diff housing
    // A thin tube has almost no inertia about its own length, and the wheel motors push against exactly
    // that axis. Left like that, the solver cannot hold the wheels still on a slope. Pad it out.
    b.setAdditionalMassProperties(0, ZERO, { x: spec.solverInertia, y: 0, z: 0 }, qIdent(), true);
    return b;
  };
  const axleF = makeAxle('axleF'), axleR = makeAxle('axleR');

  const makeKnuckle = (name) => {
    const b = body(name);
    b.setAdditionalMassProperties(m.knuckle, ZERO, { x: spec.solverInertia, y: spec.solverInertia / 2, z: spec.solverInertia / 2 }, qIdent(), true);
    return b;
  };
  const knuckleL = makeKnuckle('knuckleL'), knuckleR = makeKnuckle('knuckleR');

  // Tyres are cylinders with rounded shoulders, so they roll over rock edges like a real tyre.
  const shoulder = 0.012;
  const makeWheel = (name) => {
    const b = body(name);
    const c = world.createCollider(
      RAPIER.ColliderDesc.roundCylinder(spec.wheelWidth / 2 - shoulder, R - shoulder, shoulder).setRotation(Q_Z90)
        .setMass(m.wheel).setFriction(tune.tyreGrip).setFrictionCombineRule(Max).setRestitution(0.05)
        .setCollisionGroups(CAR_WHEEL), b);
    return { body: b, collider: c };
  };
  const wFL = makeWheel('wheelFL'), wFR = makeWheel('wheelFR'), wRL = makeWheel('wheelRL'), wRR = makeWheel('wheelRR');
  const wheels = [wFL.body, wFR.body, wRL.body, wRR.body];
  const tyres = [wFL.collider, wFR.collider, wRL.collider, wRR.collider];

  // ---- joints -------------------------------------------------------------------------
  // Axle to chassis: the joint's own X axis is the chassis "up". Free: slide along it (travel)
  // and rotate about the car's length (articulation). Everything else is locked.
  const A = RAPIER.JointAxesMask;
  const axleLocks = A.LinY | A.LinZ | A.AngX | A.AngY;
  const hangAxle = (axle, z) => {
    const j = world.createImpulseJoint(J.generic({ x: 0, y: 0, z }, ZERO, { x: 0, y: 1, z: 0 }, axleLocks), chassis, axle, true);
    j.setContactsEnabled(false);
    return j;
  };
  hangAxle(axleF, hz); hangAxle(axleR, -hz);

  const steerJoint = (knuckle, x) => {
    const j = world.createImpulseJoint(J.revolute({ x, y: 0, z: 0 }, ZERO, { x: 0, y: 1, z: 0 }), axleF, knuckle, true);
    j.setContactsEnabled(false);
    j.setLimits(-0.86, 0.86);
    j.configureMotorModel(RAPIER.MotorModel.ForceBased);
    return j;
  };
  const steerL = steerJoint(knuckleL, hx - kp), steerR = steerJoint(knuckleR, -(hx - kp));

  const spinJoint = (parent, at, wheel) => {
    const j = world.createImpulseJoint(J.revolute(at, ZERO, { x: 1, y: 0, z: 0 }), parent, wheel, true);
    j.setContactsEnabled(false);
    j.configureMotorModel(RAPIER.MotorModel.ForceBased);
    return j;
  };
  const motors = [
    spinJoint(knuckleL, { x: kp, y: 0, z: 0 }, wFL.body),
    spinJoint(knuckleR, { x: -kp, y: 0, z: 0 }, wFR.body),
    spinJoint(axleR, { x: hx, y: 0, z: 0 }, wRL.body),
    spinJoint(axleR, { x: -hx, y: 0, z: 0 }, wRR.body),
  ];

  // ---- shocks -------------------------------------------------------------------------
  const su = spec.shock.upper, sl = spec.shock.lower;
  const shocks = [];
  for (const [axle, zs] of [[axleF, 1], [axleR, -1]]) for (const xs of [1, -1]) {
    const upper = { x: xs * su[0], y: su[1], z: zs * su[2] }; // on the chassis
    const lower = { x: xs * sl[0], y: sl[1], z: sl[2] }; // on the axle
    const rideLen = len(sub(upper, add(lower, { x: 0, y: 0, z: zs * hz })));
    shocks.push({ axle, upper, lower, rideLen, len: rideLen, force: 0 });
  }
  // Static load each shock carries, so the car sits at its designed ride height whatever the spring rate.
  const g = 9.81;
  const frontShare = 0.5 + spec.chassisCom[2] / wb;
  const cornerLoad = (zs) => m.chassis * g * (zs > 0 ? frontShare : 1 - frontShare) / 2;
  shocks.forEach((s, i) => {
    const lean = (s.upper.y - s.lower.y) / s.rideLen; // shocks are laid back, so only part of the force is vertical
    s.staticForce = cornerLoad(i < 2 ? 1 : -1) / lean;
  });

  // ---- state --------------------------------------------------------------------------
  const input = { throttle: 0, steer: 0 }; // both -1..1. steer > 0 turns right.
  const state = { speedCmd: 0, steerAngle: 0, wheelSpeed: [0, 0, 0, 0] };
  const all = { chassis, axleF, axleR, knuckleL, knuckleR, wheelFL: wFL.body, wheelFR: wFR.body, wheelRL: wRL.body, wheelRR: wRR.body };

  function setTyreGrip(mu) { for (const c of tyres) c.setFriction(mu); }

  // Call once before every world.step().
  function preStep(dt) {
    // -- steering servo, with Ackermann geometry so the inner wheel turns tighter
    const steerTarget = -clamp(input.steer, -1, 1) * tune.steerMax; // + = left
    state.steerAngle = approach(state.steerAngle, steerTarget, tune.steerRate * dt);
    const d = state.steerAngle, side = Math.sign(d) || 1;
    const turnR = Math.abs(d) > 1e-3 ? wb / Math.tan(Math.abs(d)) : Infinity; // rear axle centre to turn centre
    const ack = (x) => (turnR === Infinity ? 0 : side * Math.atan(wb / (turnR - side * x)));
    for (const [j, x] of [[steerL, hx - kp], [steerR, -(hx - kp)]]) {
      j.setMotorMaxForce(tune.steerTorque);
      j.configureMotorPosition(ack(x), tune.steerStiffness, tune.steerDamping);
    }

    // -- speed controller: the stick sets a target speed; the motors hold it (that's the drag brake)
    const t = clamp(input.throttle, -1, 1);
    const target = t >= 0 ? t * tune.maxSpeed : t * tune.reverseSpeed;
    const speedingUp = Math.sign(target) === Math.sign(state.speedCmd) && Math.abs(target) > Math.abs(state.speedCmd);
    state.speedCmd = approach(state.speedCmd, target, (speedingUp ? tune.accel : tune.brake) * dt);

    // -- each wheel gets the speed it needs for the corner it is on (no tyre scrub in turns)
    const wheelPos = [[hx, wb], [-hx, wb], [hx, 0], [-hx, 0]];
    for (let i = 0; i < 4; i++) {
      const ratio = turnR === Infinity ? 1 : Math.hypot(wheelPos[i][0] - side * turnR, wheelPos[i][1]) / turnR;
      state.wheelSpeed[i] = (state.speedCmd / R) * ratio;
      motors[i].setMotorMaxForce(tune.wheelTorque);
      motors[i].configureMotorVelocity(state.wheelSpeed[i], tune.motorGain);
    }

    // -- shocks: spring + damper + bump and droop stops, along the line between the two mounts
    // (addForceAtPoint also accumulates a torque, so both have to be cleared every step)
    for (const b of [chassis, axleF, axleR]) { b.resetForces(true); b.resetTorques(true); }
    if (chassis.mass() === 0) return; // Rapier has not worked out the mass properties yet (very first step)
    const cp = chassis.translation(), cq = chassis.rotation();
    for (const s of shocks) {
      const U = add(cp, qRot(cq, s.upper));
      const L = add(s.axle.translation(), qRot(s.axle.rotation(), s.lower));
      const dvec = sub(U, L), length = len(dvec) || 1e-6, n = scale(dvec, 1 / length);
      const rate = dot(sub(chassis.velocityAtPoint(U), s.axle.velocityAtPoint(L)), n); // + = extending
      const travel = s.rideLen - length; // + = compressed past ride height
      let F = Math.max(0, s.staticForce + tune.springRate * travel) - tune.damping * rate;
      if (travel > spec.shock.bump) F += tune.stopRate * (travel - spec.shock.bump) - tune.stopDamping * Math.min(rate, 0);
      if (travel < -spec.shock.droop) F += tune.stopRate * (travel + spec.shock.droop) - tune.stopDamping * Math.max(rate, 0);
      s.len = length; s.force = F;
      chassis.addForceAtPoint(scale(n, F), U, true);
      s.axle.addForceAtPoint(scale(n, -F), L, true);
    }
  }

  // Teleport the whole car: `pos` is the point on the ground under its centre, `quat` its orientation.
  function setPose(pos, quat, lift = 0) {
    for (const name in all) {
      const p = add(pos, qRot(quat, { x: rest[name].x, y: rest[name].y + lift, z: rest[name].z }));
      all[name].setTranslation(p, true); all[name].setRotation(quat, true);
      all[name].setLinvel(ZERO, true); all[name].setAngvel(ZERO, true);
    }
    state.speedCmd = 0; state.steerAngle = 0;
  }

  const forward = () => qRot(chassis.rotation(), { x: 0, y: 0, z: 1 });
  const up = () => qRot(chassis.rotation(), { x: 0, y: 1, z: 0 });
  const speed = () => dot(chassis.linvel(), forward());

  function dispose() {
    for (const name in all) world.removeRigidBody(all[name]);
  }

  return { spec, tune, input, state, bodies: all, wheels, shocks, motors, steer: [steerL, steerR], preStep, setPose, setTyreGrip, forward, up, speed, dispose };
}
