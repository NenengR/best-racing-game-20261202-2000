// Car physics: a velocity-vector arcade model. The heading turns with the
// wheel, the velocity follows with grip, and hard cornering at speed breaks
// grip so the tail slides, scrubs speed and leaves tyre marks. Off the ribbon
// the car bogs down; past the wall line the wall pushes it back.

import { PLAYER, TRACK } from './config.js';

export function createCar(spec) {
  return {
    name: spec.name || 'You',
    color: spec.color,
    accent: spec.accent || '#ffffff',
    length: spec.length || PLAYER.length,
    width: spec.width || PLAYER.width,
    topSpeed: spec.topSpeed || PLAYER.topSpeed,
    accel: spec.accel || PLAYER.accel,
    x: spec.x || 0,
    y: spec.y || 0,
    angle: spec.angle || 0,
    vx: 0,
    vy: 0,
    drifting: false,
    offTrack: false,
    /** Distance along the centreline at the last step. */
    progress: spec.progress || 0,
    /** Total race distance (laps * length + progress), for ranking. */
    total: 0,
    lap: 1,
    finished: false,
    finishTime: null,
  };
}

/** Forward speed along the heading, in world units per second. */
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

/** Lateral speed across the heading; large values mean the car is sliding. */
export function lateralSpeed(car) {
  return -car.vx * Math.sin(car.angle) + car.vy * Math.cos(car.angle);
}

export function kmh(car) {
  return Math.round(Math.hypot(car.vx, car.vy) * 0.62);
}

/**
 * Advance one car one fixed step. ctrl is { steer -1..1, throttle 0..1,
 * brake 0..1, handbrake bool }. onMark(x1, y1, x2, y2) is called for each
 * rear wheel while the car slides, so the caller can record tyre marks.
 */
export function stepCar(car, ctrl, dt, track, onMark) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let fwd = car.vx * fx + car.vy * fy;
  let lat = -car.vx * fy + car.vy * fx;

  const near = track.nearest(car.x, car.y);
  car.offTrack = near.dist > track.halfWidth;
  car.progress = near.progress;

  const maxSpeed = car.offTrack ? PLAYER.offTrackMax : car.topSpeed;

  // Pedals.
  if (ctrl.throttle > 0 && fwd < maxSpeed) {
    fwd += car.accel * ctrl.throttle * dt * (car.offTrack ? 0.55 : 1);
  }
  if (ctrl.brake > 0) {
    if (fwd > 0) fwd -= PLAYER.brake * ctrl.brake * dt;
    else fwd = Math.max(fwd - car.accel * 0.6 * dt, -PLAYER.reverseMax);
  }
  // Rolling drag, stronger off track and in the grass.
  const drag = car.offTrack ? 1.15 : 0.10;
  fwd -= fwd * drag * dt;
  if (fwd > maxSpeed) fwd = Math.max(maxSpeed, fwd - 320 * dt);

  // Steering scales with speed: no turn at a standstill, less at top speed.
  const speedFactor = Math.max(0, Math.min(1, Math.abs(fwd) / 220));
  const highSpeedDamp = 1 - Math.min(0.45, Math.abs(fwd) / 1400);
  const steerRate = PLAYER.steerRate * speedFactor * highSpeedDamp;
  car.angle += ctrl.steer * steerRate * dt * (fwd < 0 ? -1 : 1);

  // Drift: hard lock at speed, or the handbrake, breaks rear grip.
  car.drifting = (Math.abs(ctrl.steer) > 0.72 && Math.abs(fwd) > 290) || (ctrl.handbrake && Math.abs(fwd) > 180);
  if (car.drifting) {
    car.angle += ctrl.steer * 0.35 * dt;
    fwd -= Math.abs(fwd) * 0.35 * dt;
  }
  const grip = car.drifting ? PLAYER.driftGrip : PLAYER.normalGrip;
  lat -= lat * Math.min(1, grip * dt);

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * fwd - nfy * lat;
  car.vy = nfy * fwd + nfx * lat;

  const px = car.x;
  const py = car.y;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Tyre marks from the rear wheels while sliding.
  if (car.drifting && onMark) {
    const bx = -nfx;
    const by = -nfy;
    const rx = -nfy;
    const ry = nfx;
    const halfL = car.length / 2 - 6;
    const halfW = car.width / 2 - 3;
    for (const side of [-1, 1]) {
      const wx = car.x + bx * halfL + rx * halfW * side;
      const wy = car.y + by * halfL + ry * halfW * side;
      const ox = px + bx * halfL + rx * halfW * side;
      const oy = py + by * halfL + ry * halfW * side;
      onMark(ox, oy, wx, wy);
    }
  }

  // Wall: past the ribbon edge plus margin, push back toward the centreline
  // and scrub speed instead of letting the car cut the corner.
  const after = track.nearest(car.x, car.y);
  const limit = track.halfWidth + TRACK.wallMargin;
  if (after.dist > limit) {
    const centre = track.pointAt(after.progress);
    const dx = centre[0] - car.x;
    const dy = centre[1] - car.y;
    const len = Math.hypot(dx, dy) || 1;
    const push = after.dist - limit;
    car.x += (dx / len) * push;
    car.y += (dy / len) * push;
    car.vx *= 0.55;
    car.vy *= 0.55;
  }
}
