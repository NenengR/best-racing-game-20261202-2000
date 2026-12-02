// The screenshot scenes behind ?shot=start|play|grid|finish. Each one plays
// the real race forward from a fresh grid with the autopilot (the same driver
// the rivals use), so the frame is what a short race really looks like and
// the same seed always gives the same frame. No clock or random input is
// read here: the seed fixes the world, the steps are counted.

import { STEP } from './config.js';
import { resetRace, startCountdown, stepAutopilot, stepRace, PHASE_OVER, PHASE_RACE } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PLAY } from './render.js';

/** Steps of autopilot driving, at most this many, for one scene. */
const MAX_STEPS = 60 * 240;

function driveSeconds(race, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepAutopilot(race, STEP);
}

/** Drive until the player is just past the finish line on lap 2, then stop. */
function driveToLapTwo(race) {
  for (let i = 0; i < MAX_STEPS; i += 1) {
    stepAutopilot(race, STEP);
    if (race.phase === PHASE_RACE && race.lap >= 2 && race.player.progress < 600) return;
  }
}

/** Drive until the race is over (3 laps), then stop. */
function driveToFinish(race) {
  for (let i = 0; i < MAX_STEPS; i += 1) {
    stepAutopilot(race, STEP);
    if (race.phase === PHASE_OVER) return;
  }
}

/**
 * Set `race` to the named scene (start, play, grid or finish; any other name
 * is start) and return the screen to draw over it.
 */
export function stageShot(name, race) {
  resetRace(race);
  if (name === 'grid') {
    startCountdown(race);
    driveSeconds(race, 1.1);
    return { screen: SCREEN_COUNTDOWN };
  }
  if (name === 'finish') {
    startCountdown(race);
    driveToFinish(race);
    return { screen: SCREEN_OVER };
  }
  if (name === 'play') {
    // Pure autopilot racing, mid lap 2: the car corners hard enough on its
    // own to slide and leave tyre marks, with no scripted input at all.
    startCountdown(race);
    driveSeconds(race, 26);
    return { screen: SCREEN_PLAY };
  }
  // Cover: the race just past the finish line into lap 2, at speed, with the
  // chequered line still in frame behind the car.
  startCountdown(race);
  driveToLapTwo(race);
  return { screen: SCREEN_PLAY };
}
