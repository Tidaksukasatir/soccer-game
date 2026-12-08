// The brains: teammates hold a formation and make runs, opponents press the
// carrier and shoot when they smell a goal, keepers track the ball and dive.
import { BALL, MATCH, PITCH, PLAYER } from './config.js';
import { angleTo, clamp, dist, moveToward } from './physics.js';

const HOME_FORMATION = {
  GK: [0.04, 0.5],
  DF: [0.24, 0.24],
  DF2: [0.24, 0.76],
  MF: [0.44, 0.5],
  FW: [0.62, 0.5],
};
const AWAY_FORMATION = {
  GK: [0.96, 0.5],
  DF: [0.76, 0.24],
  DF2: [0.76, 0.76],
  MF: [0.56, 0.5],
  FW: [0.38, 0.5],
};

function formationSpot(team, key, ballX, ballY) {
  const f = team === 'home' ? HOME_FORMATION : AWAY_FORMATION;
  const spot = f[key] || [0.5, 0.5];
  // The formation leans toward the ball: the game flows up the pitch.
  const lean = team === 'home' ? 0.1 : -0.1;
  const shift = ((ballX - (PITCH.left + PITCH.right) / 2) / (PITCH.right - PITCH.left)) * lean;
  return {
    x: PITCH.left + (spot[0] + shift) * (PITCH.right - PITCH.left),
    y: PITCH.top + spot[1] * (PITCH.bottom - PITCH.top),
  };
}

function goalTarget(team) {
  const cy = (PITCH.top + PITCH.bottom) / 2;
  return team === 'home'
    ? { x: PITCH.right + 10, y: cy }
    : { x: PITCH.left - 10, y: cy };
}

function ownGoal(team) {
  const cy = (PITCH.top + PITCH.bottom) / 2;
  return team === 'home'
    ? { x: PITCH.left, y: cy }
    : { x: PITCH.right, y: cy };
}

/** Where this player wants to be right now, and how fast to get there. */
export function decideMove(p, world, dt) {
  const ball = world.ball;
  const diff = world.difficulty;
  const speed = p.speed * diff.aiSpeed * (world.surgeTeam === p.team ? MATCH.surgeSpeed : 1);
  const ballX = ball.x;
  const ballY = ball.y;
  const hasBall = ball.owner && ball.owner.team === p.team;
  const myBall = ball.owner === p;

  // Frozen: a Freeze power-up holds this player still.
  if (p.frozenT > 0) return { tx: p.x, ty: p.y, speed: 0 };

  if (p.role === 'GK') return keeperMove(p, world, speed);

  if (myBall) {
    // The carrier dribbles up the pitch, veering away from the nearest marker.
    const target = goalTarget(p.team);
    const opp = nearestOpponent(p, world);
    let tx = target.x;
    let ty = target.y;
    if (opp && dist(p.x, p.y, opp.x, opp.y) < 120) {
      const away = angleTo(opp.x, opp.y, p.x, p.y);
      tx = p.x + Math.cos(away) * 120 + (target.x - p.x) * 0.4;
      ty = p.y + Math.sin(away) * 120;
    }
    // Shoot when in range and the angle is decent.
    const goalDist = dist(p.x, p.y, target.x, target.y);
    if (goalDist < 330 && world.aiCanShoot(p)) {
      world.aiShoot(p, diff);
      return { tx: p.x, ty: p.y, speed: 0 };
    }
    // Pass when a marker is tight and a teammate is open.
    if (opp && dist(p.x, p.y, opp.x, opp.y) < 60 && world.aiCanPass(p)) {
      world.aiPass(p);
      return { tx: p.x, ty: p.y, speed: 0 };
    }
    return { tx, ty, speed };
  }

  if (hasBall) {
    // Support: push up, spread out, stay onside of the ball.
    const spot = formationSpot(p.team, p.formKey, ballX, ballY);
    const push = p.team === 'home' ? 70 : -70;
    return { tx: spot.x + push, ty: spot.y, speed: speed * 0.85 };
  }

  // Defending: the closest outfield player presses, the next covers the lane.
  const pressers = world.defenders(p.team);
  if (pressers[0] === p) {
    // Press the carrier, but stop a step short to avoid diving in.
    const d = dist(p.x, p.y, ballX, ballY);
    if (d > 34) return { tx: ballX, ty: ballY, speed };
    return { tx: p.x, ty: p.y, speed: 0 };
  }
  if (pressers[1] === p) {
    // Cover the passing lane to the most dangerous opponent.
    const carrier = ball.owner;
    const danger = carrier ? nearestTeammate(carrier, world, p.team === 'home' ? 'away' : 'home') : null;
    if (danger) return { tx: (p.x + danger.x) / 2, ty: (p.y + danger.y) / 2, speed: speed * 0.9 };
  }
  // Everyone else: hold shape, leaning toward the ball.
  const spot = formationSpot(p.team, p.formKey, ballX, ballY);
  return { tx: spot.x, ty: spot.y, speed: speed * 0.8 };
}

function keeperMove(p, world, speed) {
  const ball = world.ball;
  const cy = (PITCH.top + PITCH.bottom) / 2;
  const gx = p.team === 'home' ? PITCH.left + 14 : PITCH.right - 14;
  // Track the ball along the line, deeper when the ball is far.
  const depth = clamp(1 - Math.abs(ball.x - gx) / 700, 0, 1);
  const tx = gx + (p.team === 'home' ? depth * 26 : -depth * 26);
  const ty = clamp(cy + (ball.y - cy) * 0.55, cy - PITCH.goalHalf - 10, cy + PITCH.goalHalf + 10);
  // Dive at a shot heading for the goal.
  if (!ball.owner && world.shotThreat(p.team)) {
    const dive = world.diveTarget(p.team);
    if (dive) return { tx: dive.x, ty: dive.y, speed: speed * 0.85 * world.difficulty.gkSkill };
  }
  return { tx, ty, speed };
}

function nearestOpponent(p, world) {
  let best = null;
  let bestD = Infinity;
  for (const q of world.players) {
    if (q.team === p.team) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

function nearestTeammate(p, world, team) {
  let best = null;
  let bestD = Infinity;
  for (const q of world.players) {
    if (q.team !== team || q === p) continue;
    const d = dist(p.x, p.y, q.x, q.y);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return best;
}

/** Step one AI-controlled player for a fixed step. */
export function stepAI(p, world, dt) {
  if (p.frozenT > 0) {
    p.frozenT -= dt;
    p.vx = 0;
    p.vy = 0;
    return;
  }
  const move = decideMove(p, world, dt);
  if (move.speed > 0) moveToward(p, move.tx, move.ty, move.speed, dt);
  else {
    p.vx = 0;
    p.vy = 0;
  }
  if (p.kickCd > 0) p.kickCd -= dt;
}

/** The controlled player (human) — the nearest home outfielder to the ball. */
export function pickControlled(world) {
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== 'home' || p.role === 'GK') continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export { goalTarget, ownGoal };
