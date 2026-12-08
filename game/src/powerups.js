// Power-ups: they spawn on the pitch, a player runs over one to take it,
// and each bends the game a different way — including Zero-G, the
// anti-gravity one, which makes the ball float and drift.
import { MATCH, PITCH, POWERUPS } from './config.js';
import { dist } from './physics.js';

const KINDS = ['speed', 'fireball', 'magnet', 'freeze', 'zerog', 'giant'];

export function createPowerups(random) {
  return {
    list: [],
    timer: 5,
    random,
    zeroG: 0, // seconds of anti-gravity left on the ball
    giantTeam: null,
    giantT: 0,
  };
}

export function spawnPowerup(pu, forbidNear) {
  if (pu.list.length >= MATCH.powerupMax) return;
  const kind = pu.random.pick(KINDS);
  let x = 0;
  let y = 0;
  for (let tries = 0; tries < 12; tries += 1) {
    x = pu.random.range(PITCH.left + 120, PITCH.right - 120);
    y = pu.random.range(PITCH.top + 90, PITCH.bottom - 90);
    if (!forbidNear || dist(x, y, forbidNear.x, forbidNear.y) > 200) break;
  }
  pu.list.push({ kind, x, y, bob: pu.random.range(0, Math.PI * 2), life: 14 });
}

export function stepPowerups(pu, world, dt) {
  pu.timer -= dt;
  if (pu.timer <= 0) {
    pu.timer = MATCH.powerupInterval;
    spawnPowerup(pu, world.ball);
  }
  if (pu.zeroG > 0) pu.zeroG -= dt;
  if (pu.giantT > 0) {
    pu.giantT -= dt;
    if (pu.giantT <= 0) pu.giantTeam = null;
  }
  for (const item of pu.list) {
    item.bob += dt * 3;
    item.life -= dt;
  }
  pu.list = pu.list.filter((item) => item.life > 0);

  // Pickups: any player running over one takes it.
  for (const item of [...pu.list]) {
    for (const p of world.players) {
      if (p.frozenT > 0) continue;
      if (dist(p.x, p.y, item.x, item.y) < p.radius + 20) {
        applyPowerup(pu, world, p, item.kind);
        pu.list.splice(pu.list.indexOf(item), 1);
        break;
      }
    }
  }
}

function applyPowerup(pu, world, p, kind) {
  const def = POWERUPS[kind];
  world.onPowerup(p, kind);
  if (kind === 'freeze') {
    // Freeze the nearest two opponents where they stand.
    const foes = world.players
      .filter((q) => q.team !== p.team && q.role !== 'GK')
      .sort((a, b) => dist(p.x, p.y, a.x, a.y) - dist(p.x, p.y, b.x, b.y))
      .slice(0, 2);
    for (const q of foes) q.frozenT = def.time;
    return;
  }
  if (kind === 'zerog') {
    // Anti-gravity: the ball floats and drifts, friction almost gone.
    pu.zeroG = def.time;
    world.ball.float = 0.6;
    return;
  }
  if (kind === 'giant') {
    pu.giantTeam = p.team;
    pu.giantT = def.time;
    const gk = world.players.find((q) => q.team === p.team && q.role === 'GK');
    if (gk) gk.giantT = def.time;
    return;
  }
  p.powerup = kind;
  p.powerupT = def.time;
}

export function playerSpeedMult(p) {
  let m = 1;
  if (p.powerup === 'speed' && p.powerupT > 0) m *= 1.35;
  return m;
}

export function shotPowerMult(p) {
  if (p.powerup === 'fireball' && p.powerupT > 0) return 1.3;
  return 1;
}

/** Magnet: the loose ball drifts toward a magnet carrier. */
export function magnetPull(pu, world, dt) {
  const ball = world.ball;
  if (ball.owner) return;
  for (const p of world.players) {
    if (p.powerup === 'magnet' && p.powerupT > 0) {
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d > 30 && d < 320) {
        const pull = 260 * (1 - d / 320);
        ball.vx += ((p.x - ball.x) / d) * pull * dt;
        ball.vy += ((p.y - ball.y) / d) * pull * dt;
      }
    }
  }
}
