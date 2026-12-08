// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, play, goal, paused and full-time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?match=N plays a match of N seconds
// (for tests: a short match still reaches full-time).
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_DIFF_1, ACTION_DIFF_2, ACTION_DIFF_3, ACTION_MUTE, ACTION_PAUSE, ACTION_TITLE, createInput } from './input.js';
import { createRenderer, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { shakeOffset } from './particles.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), 'pro');
const renderer = createRenderer(canvas);

// Test hook: the play-test reads the match through this.
window.__lumen = {
  world,
  get phase() { return world.phase; },
  get score() { return { ...world.state.score }; },
  get clock() { return world.state.clock; },
  get screen() { return screen; },
};

let screen = SCREEN_TITLE;

function runShot(name) {
  const scene = stageShot(name, world);
  screen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world, screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    let elapsed = (now - last) / 1000;
    last = now;
    if (elapsed > MAX_FRAME) elapsed = MAX_FRAME;
    if (elapsed <= 0) return;

    // Screen transitions from input.
    if (screen === SCREEN_TITLE) {
      if (input.wasPressed(ACTION_DIFF_1)) world.setDifficulty('amateur');
      if (input.wasPressed(ACTION_DIFF_2)) world.setDifficulty('pro');
      if (input.wasPressed(ACTION_DIFF_3)) world.setDifficulty('legend');
      if (input.wasPressed(ACTION_CONFIRM) || input.mouse.pressed) {
        world.audio.unlock();
        world.audio.click();
        world.startMatch();
        screen = SCREEN_PLAY;
      }
    } else if (screen === SCREEN_PLAY) {
      if (input.wasPressed(ACTION_PAUSE)) {
        screen = SCREEN_PAUSED;
        world.audio.click();
      }
    } else if (screen === SCREEN_PAUSED) {
      if (input.wasPressed(ACTION_PAUSE)) {
        screen = SCREEN_PLAY;
        world.audio.click();
      } else if (input.wasPressed(ACTION_CONFIRM)) {
        world.startMatch();
        screen = SCREEN_PLAY;
      }
    } else if (screen === SCREEN_FULLTIME) {
      if (input.wasPressed(ACTION_CONFIRM)) {
        world.startMatch();
        screen = SCREEN_PLAY;
      } else if (input.wasPressed(ACTION_TITLE)) {
        world.reset();
        screen = SCREEN_TITLE;
      }
    }
    if (input.wasPressed(ACTION_MUTE)) world.audio.toggleMute();

    // The world steps only while playing (or celebrating a goal).
    if ((screen === SCREEN_PLAY || screen === SCREEN_GOAL) && !world.paused) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        world.step(STEP, input);
        accumulator -= STEP;
      }
      if (world.phase === 'goal') screen = SCREEN_GOAL;
      else if (world.phase === 'fulltime') screen = SCREEN_FULLTIME;
      else if (world.phase === 'play') screen = SCREEN_PLAY;
    }

    // Screen shake: offset the canvas by the trauma, then draw.
    const off = shakeOffset(world.fx, elapsed);
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.translate(off.x, off.y);
    renderer.draw(world, screen);
    ctx.restore();

    // Announce the score for screen readers.
    const s = world.state;
    status.textContent = `Lumen ${s.score.home}, Ember ${s.score.away}. ${screen}.`;
    input.endFrame();
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
