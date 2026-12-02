// Keyboard, mouse and touch input. The game reads the held keys every frame;
// actions (confirm, pause, mute) are edge-triggered and consumed by main.js.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'brake',
};

export function createInput(canvas) {
  const held = { up: false, down: false, left: false, right: false, brake: false };
  let actions = 0;
  let pointerDown = false;

  function onKeyDown(event) {
    const name = KEYMAP[event.code];
    if (name) {
      held[name] = true;
      event.preventDefault();
      return;
    }
    if (event.code === 'Enter' || event.code === 'Space') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
  }

  function onKeyUp(event) {
    const name = KEYMAP[event.code];
    if (name) held[name] = false;
  }

  function onPointerDown(event) {
    pointerDown = true;
    actions |= ACTION_CONFIRM;
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    /** Steering and pedals for this frame: steer -1..1, throttle 0..1, brake 0..1, handbrake bool. */
    drive() {
      const steer = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const throttle = held.up ? 1 : 0;
      const brake = held.down ? 1 : 0;
      return { steer, throttle, brake, handbrake: held.brake };
    },
    /** Actions pressed since the last call; reading clears them. */
    takeActions() {
      const value = actions;
      actions = 0;
      return value;
    },
    /** True while the pointer is held down (touch steering uses the pointer x). */
    pointerHeld() {
      return pointerDown;
    },
    releasePointer() {
      pointerDown = false;
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
    },
  };
}
