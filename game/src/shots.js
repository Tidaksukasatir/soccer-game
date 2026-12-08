// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (the controlled player chases the ball, charges a
// shot in the attacking third and passes when pressed), so the frame is what
// a short game really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 34;
const GOAL_SECONDS = 40;

/** A stateful fake input: the autopilot holds the mouse to charge a shot. */
function makeAutopilot(world) {
  const input = {
    holdT: 0,
    passPressed: false,
    // Aim for the top corner, away from the keeper's line.
    mouse: { x: 1210, y: 298, down: false, pressed: false, released: false },
    axes() {
      const c = world.controlled;
      const ball = world.ball;
      if (!c) return { x: 0, y: 0 };
      const dx = ball.x - c.x;
      const dy = ball.y - c.y;
      const d = Math.hypot(dx, dy);
      if (d < 24) return { x: 0, y: 0 };
      return { x: dx / d, y: dy / d };
    },
    wasPressed(action) {
      if (action === 'pass' && input.passPressed) {
        input.passPressed = false;
        return true;
      }
      return false;
    },
    endFrame() {},
    // Called once per step: aim the mouse, charge, release, pass.
    tick() {
      const c = world.controlled;
      input.passPressed = false;
      const hasBall = c && world.ball.owner === c;
      if (hasBall && c.x > 800) {
        // Hold to charge, release after ~0.55 s to shoot, pause, repeat.
        input.holdT += STEP;
        if (input.holdT < 0.55) input.mouse.down = true;
        else {
          input.mouse.down = false;
          if (input.holdT > 0.85) input.holdT = 0;
        }
      } else {
        input.mouse.down = false;
        input.holdT = 0;
      }
      if (hasBall) {
        // A marker tight on the carrier: pass instead of dribbling into them.
        let nearest = Infinity;
        for (const q of world.players) {
          if (q.team === c.team) continue;
          nearest = Math.min(nearest, Math.hypot(q.x - c.x, q.y - c.y));
        }
        if (nearest < 55) input.passPressed = true;
      }
    },
  };
  return input;
}

/** Run the world forward `seconds` with the autopilot at the wheel. */
function playFor(world, seconds) {
  const input = makeAutopilot(world);
  for (let i = 0; i < seconds / STEP; i += 1) {
    input.tick();
    world.step(STEP, input);
    if (world.phase === 'fulltime') break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the title over a fresh pitch. play: mid-match action. goal: the
 * goal banner mid-celebration. end: the full-time screen.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    world.startMatch();
    playFor(world, PLAY_SECONDS);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    world.startMatch();
    playFor(world, GOAL_SECONDS);
    // If the autopilot has not scored yet, force the moment: put the ball
    // on the line and bend it at the top corner, so the scene is a real goal.
    if (world.phase !== 'goal') {
      const ball = world.ball;
      ball.owner = null;
      ball.x = 1080;
      ball.y = 360;
      const ang = Math.atan2(290 - 360, 1210 - 1080);
      ball.vx = Math.cos(ang) * 800;
      ball.vy = Math.sin(ang) * 800;
      const input = makeAutopilot(world);
      for (let i = 0; i < 1.5 / STEP; i += 1) {
        input.tick();
        world.step(STEP, input);
        if (world.phase === 'goal') break;
      }
    }
    return { screen: world.phase === 'goal' ? SCREEN_GOAL : SCREEN_PLAY };
  }
  if (name === 'end') {
    world.startMatch();
    // Play until the whistle: goals eat clock time (celebrations run the
    // clock slow), so run past the nominal 120 s until full-time lands.
    playFor(world, 200);
    return { screen: SCREEN_FULLTIME };
  }
  // start (and anything else): title over a fresh pitch, a few seconds in.
  const input = makeAutopilot(world);
  for (let i = 0; i < START_SECONDS / STEP; i += 1) {
    input.tick();
    world.step(STEP, input);
  }
  return { screen: SCREEN_TITLE };
}
