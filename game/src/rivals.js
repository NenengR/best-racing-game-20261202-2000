// Rival AI and the autopilot. Each rival follows the racing line with its own
// lateral offset and pace, brakes early for sharp corners (the fast way round
// is to slow before the turn, not in it) and carries small seeded errors so
// the three cars do not drive in lockstep. The same autopilot steers the
// player's car in the deterministic screenshot scenes.

import { RIVALS } from './config.js';
import { createCar, forwardSpeed, stepCar } from './car.js';
import { mulberry32 } from './track.js';

/** Grid slots: rivals ahead of the player, just behind the start line. */
export function createRivals(track) {
  const line = track.length;
  return RIVALS.map((spec, i) => {
    const slot = line - 130 - i * 95;
    const p = track.pointAt(slot);
    const t = track.tangentAt(slot);
    const nx = -t[1];
    const ny = t[0];
    const lateral = i === 0 ? -30 : i === 1 ? 28 : -8;
    const car = createCar({
      ...spec,
      x: p[0] + nx * lateral,
      y: p[1] + ny * lateral,
      angle: Math.atan2(t[1], t[0]),
      progress: slot,
    });
    car.rng = mulberry32(1000 + i * 77);
    car.wobble = 0;
    return car;
  });
}

function angleDiff(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Drive controls for a car on the racing line. lookAhead scales with speed;
 * targetSpeed drops where the curvature ahead is sharp, so the car brakes
 * before the corner. pace 0..1 scales the top speed, offset shifts the line
 * sideways, error adds a small steering wobble.
 */
export function autopilotControl(car, track, opts) {
  const pace = opts.pace ?? 1;
  const offset = opts.offset ?? 0;
  const speed = Math.abs(forwardSpeed(car));
  // Off the ribbon, aim at the nearest centreline point to get back on it
  // instead of chasing a lookahead point further down the track.
  const offTrack = track.nearest(car.x, car.y).dist > track.halfWidth;
  const lookAhead = offTrack ? 0 : 150 + speed * 0.42;
  const aim = track.pointAt(car.progress + lookAhead);
  const t = track.tangentAt(car.progress + lookAhead);
  const tx = aim[0] + -t[1] * offset;
  const ty = aim[1] + t[0] * offset;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(desired, car.angle);
  // Recovery: nearly stopped and facing away from the line, reverse out of
  // it (steering flips while reversing, so the sign flips too).
  if (Math.abs(diff) > 1.9 && speed < 150) {
    return { steer: diff > 0 ? -1 : 1, throttle: 0, brake: 1, handbrake: false };
  }
  let steer = Math.max(-1, Math.min(1, diff * 2.4));
  if (opts.error) steer += (opts.error() - 0.5) * 0.14;

  // Brake early: check the curvature a little past the aim point.
  const curve = Math.abs(track.curvatureAt(car.progress + lookAhead + 120));
  const cornerFactor = curve > 0.0016 ? 0.52 : curve > 0.0009 ? 0.72 : 1;
  const targetSpeed = car.topSpeed * pace * cornerFactor;
  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed + 30 ? 1 : 0;
  return { steer, throttle, brake, handbrake: false };
}

/**
 * Step one rival: autopilot plus a gentle rubber band so the field stays
 * close for a whole race (a rival far ahead eases off, one far behind pushes).
 */
export function stepRival(car, spec, dt, track, playerTotal, onMark) {
  car.wobble += dt;
  const gap = playerTotal - car.total;
  let pace = spec.skill;
  if (gap > 900) pace = Math.min(1.02, spec.skill + 0.05);
  else if (gap < -900) pace = Math.max(0.85, spec.skill - 0.04);
  const ctrl = autopilotControl(car, track, {
    pace,
    offset: spec.offset + Math.sin(car.wobble * 0.7) * 6,
    error: car.rng,
  });
  // Rivals never drift on purpose; they brake instead, so they stay tidy.
  if (Math.abs(ctrl.steer) > 0.8 && Math.abs(forwardSpeed(car)) > 300) {
    ctrl.throttle = 0;
    ctrl.brake = 1;
  }
  stepCar(car, ctrl, dt, track, onMark);
}
