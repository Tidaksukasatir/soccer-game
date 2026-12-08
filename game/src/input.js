// Keyboard + mouse, read every frame. WASD (or arrows) move, the mouse aims,
// click-and-hold charges a shot, Space passes, Shift dashes, E slide-tackles,
// P or Escape pauses, M mutes, Enter confirms.
export const ACTION_PASS = 'pass';
export const ACTION_DASH = 'dash';
export const ACTION_TACKLE = 'tackle';
export const ACTION_PAUSE = 'pause';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_MUTE = 'mute';
export const ACTION_TITLE = 'totitle';
export const ACTION_DIFF_1 = 'diff1';
export const ACTION_DIFF_2 = 'diff2';
export const ACTION_DIFF_3 = 'diff3';

const KEY_MAP = {
  Space: ACTION_PASS,
  ShiftLeft: ACTION_DASH,
  ShiftRight: ACTION_DASH,
  KeyE: ACTION_TACKLE,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  Enter: ACTION_CONFIRM,
  KeyM: ACTION_MUTE,
  KeyR: ACTION_TITLE,
  Digit1: ACTION_DIFF_1,
  Digit2: ACTION_DIFF_2,
  Digit3: ACTION_DIFF_3,
  Numpad1: ACTION_DIFF_1,
  Numpad2: ACTION_DIFF_2,
  Numpad3: ACTION_DIFF_3,
};

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, pressed: false, released: false };

  function onKeyDown(e) {
    if (e.repeat) return;
    keys.add(e.code);
    const action = KEY_MAP[e.code];
    if (action) {
      pressed.add(action);
      e.preventDefault();
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  }
  function onKeyUp(e) {
    keys.delete(e.code);
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 1280;
    mouse.y = ((e.clientY - rect.top) / rect.height) * 720;
  }
  function onMouseDown(e) {
    if (e.button !== 0) return;
    onMouseMove(e);
    if (!mouse.down) mouse.pressed = true;
    mouse.down = true;
  }
  function onMouseUp(e) {
    if (e.button !== 0) return;
    mouse.down = false;
    mouse.released = true;
  }
  function onBlur() {
    keys.clear();
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    // -1..1 movement axes from WASD or arrows.
    axes() {
      let x = 0;
      let y = 0;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
      return { x, y };
    },
    mouse,
    // True once per physical press; call endFrame() every frame to clear.
    wasPressed(action) {
      return pressed.has(action);
    },
    endFrame() {
      pressed.clear();
      mouse.pressed = false;
      mouse.released = false;
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
    },
  };
}
