// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between title, countdown,
// race, paused and race-over screens.
//
// ?seed=N fixes the world. ?shot=start|play|grid|finish (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRace, resetRace, startCountdown, stepRace, PHASE_COUNTDOWN, PHASE_OVER, PHASE_RACE, PHASE_TITLE } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, readBest());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownShown = 3;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function beginRace() {
    resetRace(race);
    startCountdown(race);
    screen = SCREEN_COUNTDOWN;
    lastCountdownShown = 3;
    audio.ensure();
    audio.countdownBeep(false);
    announce('Get ready. Three, two, one, go.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    audio.setEngine(0, false);
    audio.setSkid(false);
    audio.finishFanfare();
    const totalMs = Math.round((race.totalTime ?? 0) * 1000);
    if (totalMs > 0 && (best === 0 || totalMs < best)) {
      best = totalMs;
      saveBest(best);
    }
    announce(`Race over. Finished P${race.position}. Total time ${race.totalTime.toFixed(1)} seconds.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.ensure();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER) beginRace();
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        audio.setEngine(0, false);
        audio.setSkid(false);
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Racing.');
      }
    }
  }

  function step() {
    if (race.phase === PHASE_COUNTDOWN) {
      const event = stepRace(race, { steer: 0, throttle: 0, brake: 0, handbrake: false }, STEP);
      if (race.countdownShown !== lastCountdownShown) {
        lastCountdownShown = race.countdownShown;
        if (race.countdownShown > 0) audio.countdownBeep(false);
      }
      if (event === 'go') {
        screen = SCREEN_PLAY;
        audio.countdownBeep(true);
        announce('Go!');
      }
      return;
    }
    if (race.phase === PHASE_RACE) {
      stepRace(race, input.drive(), STEP);
      const speed01 = Math.min(1, Math.hypot(race.player.vx, race.player.vy) / 560);
      audio.setEngine(speed01, true);
      audio.setSkid(race.player.drifting);
      if (race.phase === PHASE_OVER) endRace();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const drawScreen = race.phase === PHASE_TITLE ? SCREEN_TITLE : screen;
    renderer.draw(race, drawScreen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.setEngine(0, false);
      audio.setSkid(false);
      announce('Paused.');
    }
  });

  announce('Ember Circuit. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
