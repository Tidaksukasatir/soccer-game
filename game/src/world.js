// The match: kickoff, play, goals, power-ups, hype, full-time. It owns the
// players, the ball and the clock, and steps them in fixed 1/60 s slices.
import { BALL, DIFFICULTY, MATCH, PITCH, PLAYER } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createParticles, addShake, burstConfetti, burstDust, burstFirework, stepParticles } from './particles.js';
import { createPowerups, magnetPull, playerSpeedMult, shotPowerMult, stepPowerups } from './powerups.js';
import { angleTo, clamp, dist, dribble, keepInside, makeBall, makePlayer, movePlayer, parryCheck, separate, stepBall, tryPickup } from './physics.js';
import { goalTarget, pickControlled, stepAI } from './ai.js';

const FORM = {
  home: [
    ['GK', 0.045, 0.5, 1],
    ['DF', 0.22, 0.22, 2],
    ['DF2', 0.22, 0.78, 3],
    ['MF', 0.44, 0.5, 4],
    ['FW', 0.62, 0.5, 5],
  ],
  away: [
    ['GK', 0.955, 0.5, 1],
    ['DF', 0.78, 0.22, 6],
    ['DF2', 0.78, 0.78, 7],
    ['MF', 0.56, 0.5, 8],
    ['FW', 0.38, 0.5, 9],
  ],
};

export function createWorld(random, difficultyKey) {
  const audio = createAudio();
  const fx = createParticles();
  const powerups = createPowerups(random);

  const world = {
    random,
    audio,
    fx,
    powerups,
    difficultyKey,
    get difficulty() { return DIFFICULTY[difficultyKey]; },
    get difficultyLabel() { return DIFFICULTY[difficultyKey].label; },
    difficultyOptions: DIFFICULTY,
    time: 0,
    timeScale: 1,
    slowMoT: 0,
    phase: 'title', // title | play | goal | fulltime
    paused: false,
    state: null,
    players: [],
    ball: null,
    controlled: null,
    charging: false,
    charge: 0,
    aimAngle: 0,
    mouseVel: 0,
    surgeTeam: null,
    surgeT: 0,
    flash: 0,
  };

  function freshState() {
    return {
      clock: 0,
      score: { home: 0, away: 0 },
      hype: 0,
      celebrateT: 0,
      lastGoalTeam: null,
      lastGoalText: '',
      possHomeTime: 0,
      possAwayTime: 0,
      stats: { shotsHome: 0, shotsAway: 0, tacklesHome: 0, tacklesAway: 0, powerups: 0, possHome: 50 },
    };
  }

  function placePlayers(kickoffTeam) {
    world.players = [];
    for (const team of ['home', 'away']) {
      for (const [formKey, fx0, fy0, number] of FORM[team]) {
        const role = formKey === 'GK' ? 'GK' : formKey === 'FW' ? 'FW' : formKey === 'MF' ? 'MF' : 'DF';
        const x = PITCH.left + fx0 * (PITCH.right - PITCH.left);
        const y = PITCH.top + fy0 * (PITCH.bottom - PITCH.top);
        const p = makePlayer(team, role, x, y, x, y);
        p.formKey = formKey;
        p.number = number;
        p.speed = PLAYER.maxSpeed * (team === 'away' ? world.difficulty.aiSpeed : 1);
        world.players.push(p);
      }
    }
    // Kickoff: the conceding (or home, at start) team's forward has the ball.
    const kicker = world.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
    world.ball = makeBall((PITCH.left + PITCH.right) / 2, (PITCH.top + PITCH.bottom) / 2);
    world.ball.owner = kicker;
    world.ball.lastTouch = kicker;
    world.controlled = pickControlled(world);
  }

  world.reset = function reset() {
    world.state = freshState();
    world.time = 0;
    world.timeScale = 1;
    world.slowMoT = 0;
    world.phase = 'title';
    world.paused = false;
    world.surgeTeam = null;
    world.surgeT = 0;
    world.flash = 0;
    world.charging = false;
    world.charge = 0;
    world.aimAngle = 0;
    world.fx.list = [];
    world.fx.shake = 0;
    world.powerups.list = [];
    world.powerups.timer = 5;
    world.powerups.zeroG = 0;
    world.powerups.giantTeam = null;
    world.powerups.giantT = 0;
    placePlayers('home');
  };

  world.startMatch = function startMatch() {
    world.reset();
    world.phase = 'play';
    audio.unlock();
    audio.whistle(false);
    audio.crowd(0.15);
  };

  world.setDifficulty = function setDifficulty(key) {
    if (!DIFFICULTY[key]) return;
    world.difficultyKey = key;
    for (const p of world.players) {
      if (p.team === 'away') p.speed = PLAYER.maxSpeed * world.difficulty.aiSpeed;
    }
  };

  // ---- AI helpers used by ai.js ----
  world.defenders = function defenders(team) {
    return world.players
      .filter((p) => p.team === team && p.role !== 'GK')
      .sort((a, b) => dist(a.x, a.y, world.ball.x, world.ball.y) - dist(b.x, b.y, world.ball.x, world.ball.y));
  };

  world.aiCanShoot = function aiCanShoot(p) {
    return p.kickCd <= 0 && world.ball.owner === p;
  };

  world.aiShoot = function aiShoot(p, diff) {
    const target = goalTarget(p.team);
    const cy = (PITCH.top + PITCH.bottom) / 2;
    const aimY = cy + (world.random.next() - 0.5) * 2 * (PITCH.goalHalf - 22) * (diff.aiShotErr / 26);
    const aimX = target.x;
    const ang = angleTo(p.x, p.y, aimX, aimY);
    shoot(p, ang, 0.75 + world.random.next() * 0.25, (world.random.next() - 0.5) * 160);
  };

  world.aiCanPass = function aiCanPass(p) {
    return p.kickCd <= 0 && world.ball.owner === p;
  };

  world.aiPass = function aiPass(p) {
    const mates = world.players.filter((q) => q.team === p.team && q !== p && q.role !== 'GK');
    if (mates.length === 0) return;
    // The most open teammate upfield.
    let best = null;
    let bestScore = -Infinity;
    for (const q of mates) {
      const upfield = p.team === 'home' ? q.x - p.x : p.x - q.x;
      let nearestFoe = Infinity;
      for (const f of world.players) {
        if (f.team === p.team) continue;
        nearestFoe = Math.min(nearestFoe, dist(q.x, q.y, f.x, f.y));
      }
      const score = upfield * 0.6 + nearestFoe;
      if (score > bestScore) {
        bestScore = score;
        best = q;
      }
    }
    if (best) passTo(p, best);
  };

  world.shotThreat = function shotThreat(team) {
    const ball = world.ball;
    if (ball.owner) return false;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < 320) return false;
    const gx = team === 'home' ? PITCH.left : PITCH.right;
    const toward = team === 'home' ? ball.vx < 0 : ball.vx > 0;
    if (!toward) return false;
    const t = (gx - ball.x) / ball.vx;
    if (t < 0 || t > 0.9) return false;
    const yAt = ball.y + ball.vy * t;
    const cy = (PITCH.top + PITCH.bottom) / 2;
    return yAt > cy - PITCH.goalHalf - 40 && yAt < cy + PITCH.goalHalf + 40;
  };

  world.diveTarget = function diveTarget(team) {
    const ball = world.ball;
    const gx = team === 'home' ? PITCH.left : PITCH.right;
    const t = (gx - ball.x) / ball.vx;
    if (t <= 0) return null;
    const cy = (PITCH.top + PITCH.bottom) / 2;
    // The keeper reads the shot but never perfectly: the better the
    // keeper, the smaller the guess error. A wrong guess is a goal.
    const err = (1.45 - world.difficulty.gkSkill) * 70;
    const y = clamp(
      ball.y + ball.vy * t + (world.random.next() - 0.5) * 2 * err,
      cy - PITCH.goalHalf,
      cy + PITCH.goalHalf,
    );
    return {
      x: gx + (team === 'home' ? 12 : -12),
      y,
    };
  };

  world.onPowerup = function onPowerup(p, kind) {
    world.state.stats.powerups += 1;
    audio.powerup();
    burstDust(fx, p.x, p.y, 14, '#ffffff');
    world.addHype(4);
  };

  world.addHype = function addHype(n) {
    const s = world.state;
    if (world.surgeTeam) return;
    s.hype = clamp(s.hype + n, 0, MATCH.hypeMax);
    if (s.hype >= MATCH.hypeMax) {
      world.surgeTeam = 'home';
      world.surgeT = MATCH.surgeTime;
      s.hype = 0;
      audio.goal(false);
      burstFirework(fx, (PITCH.left + PITCH.right) / 2, PITCH.top + 120);
    }
  };

  // ---- Shooting and passing ----
  function shoot(p, angle, power, spin) {
    const ball = world.ball;
    if (ball.owner !== p) return false;
    const mult = shotPowerMult(p);
    const speed = (BALL.shotMin + (BALL.shotMax - BALL.shotMin) * clamp(power, 0, 1)) * mult;
    ball.owner = null;
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    ball.spin = spin || 0;
    ball.lastTouch = p;
    p.kickCd = PLAYER.kickCooldown;
    p.facing = angle;
    const s = world.state;
    if (p.team === 'home') s.stats.shotsHome += 1;
    else s.stats.shotsAway += 1;
    world.addHype(6);
    audio.kick(clamp(power, 0, 1));
    burstDust(fx, ball.x, ball.y, 8);
    if (p.powerup === 'fireball' && p.powerupT > 0) {
      burstDust(fx, ball.x, ball.y, 10, '#ff5a3c');
    }
    return true;
  }

  function passTo(p, mate) {
    const ball = world.ball;
    if (ball.owner !== p) return false;
    const lead = 0.35;
    const tx = mate.x + mate.vx * lead;
    const ty = mate.y + mate.vy * lead;
    const ang = angleTo(p.x, p.y, tx, ty);
    const d = dist(p.x, p.y, tx, ty);
    const speed = clamp(BALL.passSpeed + d * 0.55, BALL.passSpeed, 780);
    ball.owner = null;
    ball.vx = Math.cos(ang) * speed;
    ball.vy = Math.sin(ang) * speed;
    ball.spin = 0;
    ball.lastTouch = p;
    p.kickCd = PLAYER.kickCooldown;
    p.facing = ang;
    world.addHype(5);
    audio.kick(0.35);
    burstDust(fx, ball.x, ball.y, 5);
    return true;
  }

  function tackle(p) {
    if (p.tackleCd > 0 || p.dashT > 0) return;
    p.tackleCd = PLAYER.tackleCooldown;
    p.tackleT = 0.28;
    const ball = world.ball;
    const target = ball.owner && ball.owner.team !== p.team ? ball.owner : null;
    const dir = target ? angleTo(p.x, p.y, target.x, target.y) : p.facing;
    p.dashDirX = Math.cos(dir);
    p.dashDirY = Math.sin(dir);
    p.dashT = 0.16;
    p.vx = p.dashDirX * PLAYER.tackleLunge;
    p.vy = p.dashDirY * PLAYER.tackleLunge;
    audio.tackle();
    burstDust(fx, p.x, p.y, 8);
    // If the lunge reaches the carrier, the ball pops loose.
    if (target && dist(p.x, p.y, target.x, target.y) < PLAYER.tackleRange + 14) {
      ball.owner = null;
      const away = angleTo(target.x, target.y, p.x, p.y);
      ball.vx = Math.cos(away) * 420;
      ball.vy = Math.sin(away) * 420;
      ball.lastTouch = p;
      const s = world.state;
      if (p.team === 'home') {
        s.stats.tacklesHome += 1;
        world.addHype(9);
      } else {
        s.stats.tacklesAway += 1;
      }
      burstDust(fx, ball.x, ball.y, 10);
    }
  }

  function onGoal(team) {
    const s = world.state;
    s.score[team] += 1;
    s.lastGoalTeam = team;
    s.celebrateT = 0;
    s.lastGoalText = team === 'home'
      ? 'Lumen find the net — the crowd is on its feet!'
      : 'Ember strike back — silence in the Lumen end.';
    world.phase = 'goal';
    world.slowMoT = MATCH.slowMoTime;
    world.timeScale = MATCH.slowMoScale;
    const gx = team === 'home' ? PITCH.right : PITCH.left;
    const cy = (PITCH.top + PITCH.bottom) / 2;
    burstConfetti(fx, gx, cy, 130);
    burstFirework(fx, gx, cy - 120);
    burstFirework(fx, gx, cy + 120);
    addShake(fx, 0.9);
    world.flash = 1;
    audio.goal(team === 'home');
    if (team === 'home') world.addHype(28);
    else s.hype = Math.max(0, s.hype - 15);
  }

  function kickoff(concededTeam) {
    placePlayers(concededTeam);
    world.phase = 'play';
    world.timeScale = 1;
    world.slowMoT = 0;
  }

  // ---- The step ----
  world.step = function step(dt, input) {
    world.time += dt;
    const s = world.state;
    if (world.phase === 'title' || world.phase === 'fulltime') {
      // The pitch idles behind the screens: a slow kickabout.
      stepBall(world.ball, dt, false);
      stepParticles(fx, dt);
      return;
    }

    // Slow-mo decays back to full speed.
    if (world.slowMoT > 0) {
      world.slowMoT -= dt;
      if (world.slowMoT <= 0) world.timeScale = 1;
    }
    const wdt = dt * world.timeScale;

    if (world.phase === 'goal') {
      s.celebrateT += dt;
      stepParticles(fx, dt);
      stepBall(world.ball, wdt, world.powerups.zeroG > 0);
      if (s.celebrateT >= MATCH.goalCelebrate) {
        kickoff(s.lastGoalTeam === 'home' ? 'away' : 'home');
      }
      return;
    }

    // Play: the clock runs.
    s.clock += wdt;
    if (s.clock >= MATCH.duration) {
      s.clock = MATCH.duration;
      world.phase = 'fulltime';
      audio.whistle(true);
      audio.crowd(0.4);
      updatePossession();
      return;
    }

    // Surge timer.
    if (world.surgeTeam) {
      world.surgeT -= wdt;
      if (world.surgeT <= 0) world.surgeTeam = null;
    }

    // ---- Human input on the controlled player ----
    const c = world.controlled;
    if (c) {
      const axes = input.axes();
      const sprint = c.stamina > 1;
      let speed = c.speed * playerSpeedMult(c) * (0.85 + 0.3 * (c.stamina / 100));
      if (world.surgeTeam === 'home') speed *= MATCH.surgeSpeed;
      const moving = axes.x !== 0 || axes.y !== 0;
      if (moving) c.stamina = Math.max(0, c.stamina - 6 * wdt);
      else c.stamina = Math.min(PLAYER.staminaMax, c.stamina + PLAYER.staminaRegen * wdt);
      if (!sprint) speed *= 0.9;
      movePlayer(c, axes.x, axes.y, speed, wdt);
      if (c.dashT > 0) c.dashT -= wdt;
      if (c.dashCd > 0) c.dashCd -= wdt;
      if (c.tackleT > 0) c.tackleT -= wdt;
      if (c.tackleCd > 0) c.tackleCd -= wdt;
      if (c.kickCd > 0) c.kickCd -= wdt;
      if (c.powerupT > 0) {
        c.powerupT -= wdt;
        if (c.powerupT <= 0) c.powerup = null;
      }
      if (c.giantT > 0) c.giantT -= wdt;

      // Aim with the mouse.
      const m = input.mouse;
      world.aimAngle = angleTo(c.x, c.y, m.x, m.y);
      const hasBall = world.ball.owner === c;
      if (m.down && hasBall && !world.charging) {
        world.charging = true;
        world.charge = 0;
      }
      if (world.charging) {
        if (m.down && hasBall) {
          world.charge = Math.min(1, world.charge + wdt / BALL.chargeTime);
        } else {
          // Release: shoot toward the mouse, bending across the body.
          const bend = clamp(wrapAngle(world.aimAngle - c.facing), -1, 1) * BALL.curveMax;
          shoot(c, world.aimAngle, 0.25 + world.charge * 0.75, bend);
          world.charging = false;
          world.charge = 0;
        }
      }
      if (input.wasPressed('pass') && hasBall) {
        const mates = world.players.filter((q) => q.team === 'home' && q !== c && q.role !== 'GK');
        let best = null;
        let bestScore = -Infinity;
        for (const q of mates) {
          const ang = angleTo(c.x, c.y, q.x, q.y);
          const align = Math.cos(ang - world.aimAngle);
          const upfield = q.x - c.x;
          const score = align * 2 + upfield / 200;
          if (score > bestScore) {
            bestScore = score;
            best = q;
          }
        }
        if (best) passTo(c, best);
      }
      if (input.wasPressed('dash') && c.dashCd <= 0 && c.stamina > 12) {
        const dirX = axes.x !== 0 || axes.y !== 0 ? axes.x : Math.cos(c.facing);
        const dirY = axes.x !== 0 || axes.y !== 0 ? axes.y : Math.sin(c.facing);
        const len = Math.hypot(dirX, dirY) || 1;
        c.dashDirX = dirX / len;
        c.dashDirY = dirY / len;
        c.dashT = PLAYER.dashTime;
        c.dashCd = PLAYER.dashCooldown;
        c.stamina -= 12;
        burstDust(fx, c.x, c.y, 6);
      }
      if (input.wasPressed('tackle')) tackle(c);
    }

    // ---- AI for everyone else ----
    for (const p of world.players) {
      if (p === c) continue;
      stepAI(p, world, wdt);
      if (p.powerupT > 0) {
        p.powerupT -= wdt;
        if (p.powerupT <= 0) p.powerup = null;
      }
      if (p.giantT > 0) p.giantT -= wdt;
    }

    // ---- Ball ----
    const ball = world.ball;
    if (ball.owner) {
      dribble(ball, wdt);
    } else {
      const result = stepBall(ball, wdt, world.powerups.zeroG > 0);
      if (result === 'goal-home') onGoal('home');
      else if (result === 'goal-away') onGoal('away');
      // A fast ball at a keeper is parried, not caught.
      if (world.phase === 'play') {
        for (const gk of world.players) {
          if (gk.role !== 'GK') continue;
          if (parryCheck(ball, gk)) {
            burstDust(fx, ball.x, ball.y, 8);
            audio.kick(0.5);
            break;
          }
        }
      }
      // Pickups: the nearest player to a slow ball takes it.
      if (world.phase === 'play') {
        let best = null;
        let bestD = Infinity;
        for (const p of world.players) {
          if (p.frozenT > 0) continue;
          const d = dist(ball.x, ball.y, p.x, p.y);
          if (d < bestD) {
            bestD = d;
            best = p;
          }
        }
        if (best && tryPickup(ball, best)) {
          world.controlled = pickControlled(world);
        }
      }
    }
    // Keep the controlled player fresh: nearest home outfielder to the ball.
    const next = pickControlled(world);
    if (next && next !== world.controlled) {
      world.controlled = next;
      world.charging = false;
      world.charge = 0;
    }

    separate(world.players, wdt);
    for (const p of world.players) keepInside(p);
    magnetPull(world.powerups, world, wdt);
    stepPowerups(world.powerups, world, wdt);
    stepParticles(fx, wdt);

    // Possession clock.
    if (ball.owner) {
      if (ball.owner.team === 'home') s.possHomeTime += wdt;
      else s.possAwayTime += wdt;
    }
    updatePossession();

    // Crowd follows the action.
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    audio.crowd(clamp(0.1 + ballSpeed / 2500 + (world.surgeTeam ? 0.25 : 0), 0, 1));
  };

  function updatePossession() {
    const s = world.state;
    const total = s.possHomeTime + s.possAwayTime;
    s.stats.possHome = total > 0 ? Math.round((s.possHomeTime / total) * 100) : 50;
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  world.reset();
  return world;
}
