// Race state: the countdown, laps, timing and positions. One race object
// holds the player, the rivals, the tyre marks and the clock; main.js only
// feeds it input and asks the renderer to draw it.

import { LAPS, PLAYER, RIVALS, STEP } from './config.js';
import { createCar, forwardSpeed, stepCar } from './car.js';
import { autopilotControl, createRivals, stepRival } from './rivals.js';
import { buildDecor, buildTrack } from './track.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_OVER = 'over';

/** Countdown lights: 3 seconds of red, then GO. */
export const COUNTDOWN_SECONDS = 3;

/** Tyre marks kept on the track at once; older ones fade out. */
const MAX_MARKS = 420;

export function createRace(seed) {
  const track = buildTrack();
  const decor = buildDecor(track, seed);
  const race = {
    track, decor, seed,
    phase: PHASE_TITLE,
    countdown: 0,
    countdownShown: 3,
    raceTime: 0,
    lap: 1,
    lapStart: 0,
    /** True once the first start-line crossing has started lap timing. */
    timingStarted: false,
    lapTimes: [],
    bestLap: null,
    totalTime: null,
    position: 4,
    marks: [],
    player: null,
    rivals: [],
    goAt: 0,
  };
  resetRace(race);
  return race;
}

function gridCar(race, spec, slotProgress, lateral) {
  const p = race.track.pointAt(slotProgress);
  const t = race.track.tangentAt(slotProgress);
  const nx = -t[1];
  const ny = t[0];
  return createCar({
    ...spec,
    x: p[0] + nx * lateral,
    y: p[1] + ny * lateral,
    angle: Math.atan2(t[1], t[0]),
    progress: slotProgress,
  });
}

export function resetRace(race) {
  const line = race.track.length;
  race.player = gridCar(race, {
    name: 'You', color: '#ffb703', accent: '#1d3557',
    length: PLAYER.length, width: PLAYER.width,
    topSpeed: PLAYER.topSpeed, accel: PLAYER.accel,
  }, line - 400, 30);
  race.player.total = 0;
  race.rivals = createRivals(race.track);
  for (const rival of race.rivals) rival.total = 0;
  race.phase = PHASE_TITLE;
  race.countdown = COUNTDOWN_SECONDS;
  race.countdownShown = 3;
  race.raceTime = 0;
  race.lap = 1;
  race.lapStart = 0;
  race.timingStarted = false;
  race.lapTimes = [];
  race.bestLap = null;
  race.totalTime = null;
  race.position = 4;
  race.marks = [];
}

export function startCountdown(race) {
  race.phase = PHASE_COUNTDOWN;
  race.countdown = COUNTDOWN_SECONDS;
  race.countdownShown = 3;
  race.raceTime = 0;
  race.lap = 1;
  race.lapStart = 0;
  race.timingStarted = false;
  race.lapTimes = [];
  race.bestLap = null;
  race.totalTime = null;
}

/** Record a tyre mark segment, dropping the oldest when the cap is hit. */
function addMark(race, x1, y1, x2, y2) {
  race.marks.push({ x1, y1, x2, y2, life: 1 });
  if (race.marks.length > MAX_MARKS) race.marks.splice(0, race.marks.length - MAX_MARKS);
}

/** Crossed the start line this step: progress wrapped from near the end to near the start. */
function crossedLine(prev, next, length) {
  return prev > length * 0.75 && next < length * 0.25;
}

function updateLapAndPosition(race, car, isPlayer) {
  const prev = car._prevProgress ?? car.progress;
  const length = race.track.length;
  if (crossedLine(prev, car.progress, length)) {
    car.lap += 1;
    if (isPlayer) {
      // The first crossing is the run-up from the grid: it starts lap timing
      // instead of counting as a lap, so lap 1 is a real full lap.
      if (!race.timingStarted) {
        race.timingStarted = true;
        race.lapStart = race.raceTime;
      } else {
        const lapTime = race.raceTime - race.lapStart;
        race.lapTimes.push(lapTime);
        if (race.bestLap === null || lapTime < race.bestLap) race.bestLap = lapTime;
        race.lapStart = race.raceTime;
        race.lap = Math.min(race.lapTimes.length + 1, LAPS);
        if (race.lapTimes.length >= LAPS) {
          car.finished = true;
          car.finishTime = race.raceTime;
          race.totalTime = race.raceTime;
          race.phase = PHASE_OVER;
        }
      }
    }
  }
  car._prevProgress = car.progress;
  car.total = (car.lap - 1) * length + car.progress;
}

function rankPosition(race) {
  const all = [race.player, ...race.rivals];
  const sorted = [...all].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.total - a.total;
  });
  race.position = sorted.indexOf(race.player) + 1;
}

/**
 * Advance the race one fixed step. playerCtrl is the drive input; during the
 * countdown every car holds still. Returns 'go' on the step the lights go out.
 */
export function stepRace(race, playerCtrl, dt) {
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    const shown = Math.ceil(race.countdown);
    if (shown !== race.countdownShown) race.countdownShown = Math.max(0, shown);
    if (race.countdown <= 0) {
      race.phase = PHASE_RACE;
      return 'go';
    }
    return null;
  }
  if (race.phase !== PHASE_RACE) return null;

  race.raceTime += dt;
  const onMark = (x1, y1, x2, y2) => addMark(race, x1, y1, x2, y2);
  stepCar(race.player, playerCtrl, dt, race.track, onMark);
  for (let i = 0; i < race.rivals.length; i += 1) {
    stepRival(race.rivals[i], RIVALS[i], dt, race.track, race.player.total, onMark);
  }
  updateLapAndPosition(race, race.player, true);
  for (const rival of race.rivals) updateLapAndPosition(race, rival, false);
  rankPosition(race);
  for (const mark of race.marks) mark.life -= dt * 0.03;
  return null;
}

/** Autopilot drive for the player car (used by the screenshot scenes). */
export function autopilotPlayer(race, dt) {
  const ctrl = autopilotControl(race.player, race.track, { pace: 0.99, offset: 0 });
  return ctrl;
}

/** One fixed step of the race with the player on autopilot (screenshot staging). */
export function stepAutopilot(race, dt) {
  if (race.phase === PHASE_COUNTDOWN) return stepRace(race, { steer: 0, throttle: 0, brake: 0, handbrake: false }, dt);
  const ctrl = autopilotPlayer(race, dt);
  return stepRace(race, ctrl, dt);
}

export { STEP };
