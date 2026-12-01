// Keyboard and pointer input. Held keys give a command number; one-shot presses (confirm,
// pause, gallery, how-to) are queued as bit flags and taken once by the loop, so a press
// between two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GALLERY = 4;
export const ACTION_HOWTO = 8;
export const ACTION_MUTE = 16;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const COMMAND_KEYS = new Map([
  ['Digit1', 'strike'],
  ['Digit2', 'special'],
  ['Digit3', 'guard'],
  ['Digit4', 'provoke'],
  ['Digit5', 'items'],
]);

export function createInput(canvas) {
  let actions = 0;
  let command = null;
  /** Pointer position in canvas CSS pixels, for hover/click on the command bar. */
  const pointer = { x: -1, y: -1, clicked: false };

  window.addEventListener('keydown', (event) => {
    if (COMMAND_KEYS.has(event.code)) {
      command = COMMAND_KEYS.get(event.code);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyG') {
      if (!event.repeat) actions |= ACTION_GALLERY;
    } else if (event.code === 'KeyH') {
      if (!event.repeat) actions |= ACTION_HOWTO;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else {
      return;
    }
    event.preventDefault();
  });
  // A key released while the tab is hidden never sends keyup: nothing held is tracked here,
  // so there is nothing to drop on blur.
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.clicked = true;
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
  });

  return {
    /** The command key pressed since the last call, or null. */
    takeCommand() {
      const taken = command;
      command = null;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The pointer state; `clicked` is consumed by takeClick. */
    takeClick() {
      const clicked = pointer.clicked;
      pointer.clicked = false;
      return clicked ? { x: pointer.x, y: pointer.y } : null;
    },
    pointer() {
      return pointer;
    },
  };
}
