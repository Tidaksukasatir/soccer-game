// Movement, ball physics and collisions. Everything here is pure numbers:
// no drawing, no sound, so the world can step it deterministically.
import { BALL, PITCH, PLAYER } from './config.js';

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

/** Exponential damping: velocity * e^(-k*dt). */
export function damp(v, k, dt) {
  return v * Math.exp(-k * dt);
}

export function makeBall(x, y) {
  return {
    x, y, vx: 0, vy: 0,
    spin: 0, // curve: sideways acceleration while the ball flies
    float: 0, // 0..1: how far the ball floats off the ground (Zero-G)
    owner: null, // the player dribbling it, or null when loose
    lastTouch: null,
    noPickup: 0, // seconds after a parry during which nobody can catch it
    trail: [],
  };
}

export function makePlayer(team, role, x, y, homeX, homeY) {
  return {
    team, role, x, y, vx: 0, vy: 0,
    homeX, homeY,
    facing: team === 'home' ? 0 : Math.PI,
    speed: PLAYER.maxSpeed,
    stamina: PLAYER.staminaMax,
    sprinting: false,
    dashT: 0, dashCd: 0, dashDirX: 1, dashDirY: 0,
    tackleT: 0, tackleCd: 0,
    kickCd: 0,
    powerup: null, powerupT: 0,
    frozenT: 0,
    anim: 0, // run-cycle phase
    moving: false,
    giantT: 0,
    radius: PLAYER.radius,
  };
}

/** Step the ball one fixed step: friction, curve, walls, posts and goals. */
export function stepBall(ball, dt, zeroG) {
  if (ball.owner) return 'held';
  if (ball.noPickup > 0) ball.noPickup -= dt;
  const friction = zeroG ? BALL.zeroGFriction : BALL.friction;
  ball.vx = damp(ball.vx, friction, dt);
  ball.vy = damp(ball.vy, friction, dt);
  // Curve: spin bends the flight sideways, fading as the ball slows.
  if (ball.spin !== 0) {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 40) {
      const px = -ball.vy / speed;
      const py = ball.vx / speed;
      ball.vx += px * ball.spin * dt;
      ball.vy += py * ball.spin * dt;
      ball.spin = damp(ball.spin, 1.6, dt);
    } else {
      ball.spin = 0;
    }
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // Float (Zero-G): the ball rides high, its shadow lagging below.
  const speed = Math.hypot(ball.vx, ball.vy);
  const wantFloat = zeroG ? clamp(speed / 500, 0.25, 1) : 0;
  ball.float += (wantFloat - ball.float) * Math.min(1, dt * 4);

  // Trail for the renderer.
  ball.trail.push({ x: ball.x, y: ball.y, a: 0.5 });
  if (ball.trail.length > 14) ball.trail.shift();
  for (const t of ball.trail) t.a *= Math.pow(0.86, dt * 60);

  const r = BALL.radius;
  const cy = PITCH.top + (PITCH.bottom - PITCH.top) / 2;
  const inMouth = ball.y > cy - PITCH.goalHalf && ball.y < cy + PITCH.goalHalf;
  // Goals: the ball crossed a goal line inside the mouth. The line itself
  // is the judge — the net is only scenery, it never stops a goal.
  if (ball.x < PITCH.left - 2 && inMouth) return 'goal-away';
  if (ball.x > PITCH.right + 2 && inMouth) return 'goal-home';
  // Walls: bounce everywhere except the mouths, where the ball runs into the net.
  if (ball.x - r < PITCH.left) {
    if (inMouth && ball.x - r < PITCH.left - PITCH.goalDepth + 6) {
      ball.x = PITCH.left - PITCH.goalDepth + 6 + r;
      ball.vx = Math.abs(ball.vx) * BALL.bounce;
    } else if (!inMouth) {
      ball.x = PITCH.left + r;
      ball.vx = Math.abs(ball.vx) * BALL.bounce;
    }
  }
  if (ball.x + r > PITCH.right) {
    if (inMouth && ball.x + r > PITCH.right + PITCH.goalDepth - 6) {
      ball.x = PITCH.right + PITCH.goalDepth - 6 - r;
      ball.vx = -Math.abs(ball.vx) * BALL.bounce;
    } else if (!inMouth) {
      ball.x = PITCH.right - r;
      ball.vx = -Math.abs(ball.vx) * BALL.bounce;
    }
  }
  if (ball.y - r < PITCH.top) {
    ball.y = PITCH.top + r;
    ball.vy = Math.abs(ball.vy) * BALL.bounce;
  }
  if (ball.y + r > PITCH.bottom) {
    ball.y = PITCH.bottom - r;
    ball.vy = -Math.abs(ball.vy) * BALL.bounce;
  }
  // Goal posts: small hard circles at the mouth corners.
  for (const px of [PITCH.left, PITCH.right]) {
    for (const py of [cy - PITCH.goalHalf, cy + PITCH.goalHalf]) {
      const dx = ball.x - px;
      const dy = ball.y - py;
      const d = Math.hypot(dx, dy);
      const min = r + 5;
      if (d > 0.01 && d < min) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = px + nx * min;
        ball.y = py + ny * min;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx * 0.9;
          ball.vy -= 2 * dot * ny * 0.9;
        }
      }
    }
  }
  return 'play';
}

/** Move one player toward (tx, ty) at up to `speed`, with acceleration. */
export function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) {
    p.vx = damp(p.vx, 8, dt);
    p.vy = damp(p.vy, 8, dt);
    p.moving = Math.hypot(p.vx, p.vy) > 30;
  } else {
    const want = speed;
    p.vx += (dx / d) * want * 6 * dt;
    p.vy += (dy / d) * want * 6 * dt;
    const sp = Math.hypot(p.vx, p.vy);
    const cap = want;
    if (sp > cap) {
      p.vx = (p.vx / sp) * cap;
      p.vy = (p.vy / sp) * cap;
    }
    p.facing = Math.atan2(dy, dx);
    p.moving = true;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.anim += Math.hypot(p.vx, p.vy) * dt * 0.055;
  keepInside(p);
}

/** Direct velocity control (the human player): axes -1..1. */
export function movePlayer(p, ax, ay, speed, dt) {
  if (p.dashT > 0) {
    p.vx = p.dashDirX * PLAYER.dashSpeed;
    p.vy = p.dashDirY * PLAYER.dashSpeed;
  } else {
    p.vx += ax * PLAYER.accel * dt;
    p.vy += ay * PLAYER.accel * dt;
    const sp = Math.hypot(p.vx, p.vy);
    const cap = speed;
    if (sp > cap) {
      p.vx = (p.vx / sp) * cap;
      p.vy = (p.vy / sp) * cap;
    }
    if (ax === 0 && ay === 0) {
      p.vx = damp(p.vx, 7, dt);
      p.vy = damp(p.vy, 7, dt);
    }
  }
  if (Math.hypot(p.vx, p.vy) > 40) p.facing = Math.atan2(p.vy, p.vx);
  p.moving = Math.hypot(p.vx, p.vy) > 40;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.anim += Math.hypot(p.vx, p.vy) * dt * 0.055;
  keepInside(p);
}

export function keepInside(p) {
  const r = p.radius;
  p.x = clamp(p.x, PITCH.left - PITCH.goalDepth + 4 + r, PITCH.right + PITCH.goalDepth - 4 - r);
  p.y = clamp(p.y, PITCH.top + r, PITCH.bottom - r);
  // Keepers stay near their own goal.
  if (p.role === 'GK') {
    const box = p.team === 'home' ? PITCH.left + 130 : PITCH.right - 130;
    if (p.team === 'home') p.x = clamp(p.x, PITCH.left - 20, box);
    else p.x = clamp(p.x, box, PITCH.right + 20);
  }
}

/** Soft separation so players never stack on each other. */
export function separate(players, dt) {
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = a.radius + b.radius - 2;
      if (d > 0.01 && d < min) {
        const push = ((min - d) / 2) * Math.min(1, dt * 30);
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

/** A player takes the loose ball when close and slow enough. A hard shot
 * (fast ball) cannot be caught clean — it must be parried, not smothered. */
export function tryPickup(ball, p) {
  if (ball.owner) return false;
  if (ball.noPickup > 0) return false;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 380) return false;
  if (dist(ball.x, ball.y, p.x, p.y) < BALL.dribbleDist + p.radius) {
    ball.owner = p;
    ball.vx = 0;
    ball.vy = 0;
    ball.spin = 0;
    ball.lastTouch = p;
    return true;
  }
  return false;
}

/** A goalkeeper parries a fast ball: it bounces off the keeper's body
 * instead of being caught. Only when the ball is still on the field side
 * of the keeper and travelling toward them — a ball already past the
 * keeper, or one aimed at the far corner, cannot be parried.
 * Returns true when a parry happened. */
export function parryCheck(ball, gk) {
  if (ball.owner) return false;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < 380) return false;
  // The ball must be coming at this keeper from the field side.
  if (gk.team === 'home' && (ball.vx > -40 || ball.x < gk.x - 4)) return false;
  if (gk.team === 'away' && (ball.vx < 40 || ball.x > gk.x + 4)) return false;
  const d = dist(ball.x, ball.y, gk.x, gk.y);
  const reach = gk.radius + BALL.radius - 2;
  if (d > reach || d < 0.01) return false;
  // Reflect the velocity about the keeper-to-ball normal, keep most of
  // the pace, and make it uncatchable for a beat: a parry is a rebound,
  // not a catch.
  const nx = (ball.x - gk.x) / d;
  const ny = (ball.y - gk.y) / d;
  const dot = ball.vx * nx + ball.vy * ny;
  ball.vx = (ball.vx - 2 * dot * nx) * 0.7;
  ball.vy = (ball.vy - 2 * dot * ny) * 0.7;
  // A touch of chaos: the parry sprays the ball sideways.
  ball.vx += -ny * (Math.random() - 0.5) * 160;
  ball.vy += nx * (Math.random() - 0.5) * 160;
  ball.x = gk.x + nx * (reach + 1);
  ball.y = gk.y + ny * (reach + 1);
  ball.spin = 0;
  ball.noPickup = 0.45;
  return true;
}

/** The owner dribbles: the ball rides just ahead of the carrier. */
export function dribble(ball, dt) {
  const p = ball.owner;
  if (!p) return;
  const ahead = 16;
  ball.x += ((p.x + Math.cos(p.facing) * ahead) - ball.x) * Math.min(1, dt * 18);
  ball.y += ((p.y + Math.sin(p.facing) * ahead) - ball.y) * Math.min(1, dt * 18);
  ball.float = Math.max(0, ball.float - dt * 3);
}
