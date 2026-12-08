// Everything the eye sees: the striped pitch, the goals, the players with
// their run cycle and kit numbers, the ball with its shadow and trail, the
// particles, and every screen (title, play HUD, pause, goal, full-time).
import { BALL, FONT, FONT_BODY, MATCH, PALETTE, PITCH, POWERUPS, TEAMS } from './config.js';
import { clamp } from './physics.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_GOAL = 'goal';
export const SCREEN_FULLTIME = 'fulltime';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = 1280;
  const H = 720;

  function fit() {
    const scale = Math.min(canvas.width / W, canvas.height / H);
    ctx.setTransform(scale, 0, 0, scale, (canvas.width - W * scale) / 2, (canvas.height - H * scale) / 2);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPitch(time) {
    // Striped grass.
    const stripes = 10;
    const sw = (PITCH.right - PITCH.left) / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.left + i * sw, PITCH.top, sw + 1, PITCH.bottom - PITCH.top);
    }
    // Mow pattern shimmer: a slow diagonal sheen.
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.fillStyle = '#ffffff';
    const off = (time * 12) % 240;
    ctx.fillRect(PITCH.left - 240 + off, PITCH.top, 90, PITCH.bottom - PITCH.top);
    ctx.restore();

    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    // Halfway line and centre circle + spot.
    ctx.beginPath();
    ctx.moveTo((PITCH.left + PITCH.right) / 2, PITCH.top);
    ctx.lineTo((PITCH.left + PITCH.right) / 2, PITCH.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc((PITCH.left + PITCH.right) / 2, (PITCH.top + PITCH.bottom) / 2, PITCH.centreCircleR, 0, Math.PI * 2);
    ctx.stroke();
    dot((PITCH.left + PITCH.right) / 2, (PITCH.top + PITCH.bottom) / 2, 4);
    // Boxes on both ends.
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? PITCH.left : PITCH.right;
      const dir = side < 0 ? 1 : -1;
      ctx.strokeRect(x0, (PITCH.top + PITCH.bottom) / 2 - PITCH.penaltyH / 2, dir * PITCH.penaltyW, PITCH.penaltyH);
      ctx.strokeRect(x0, (PITCH.top + PITCH.bottom) / 2 - PITCH.sixYardH / 2, dir * PITCH.sixYardW, PITCH.sixYardH);
      // Penalty spot and arc.
      dot(x0 + dir * 105, (PITCH.top + PITCH.bottom) / 2, 4);
      ctx.beginPath();
      ctx.arc(x0 + dir * 105, (PITCH.top + PITCH.bottom) / 2, 78, side < 0 ? -0.93 : Math.PI - 0.93, side < 0 ? 0.93 : Math.PI + 0.93);
      ctx.stroke();
      // Corner arcs.
      for (const cy of [PITCH.top, PITCH.bottom]) {
        ctx.beginPath();
        ctx.arc(x0, cy, 18, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Goals: white frames with net mesh, drawn outside the lines.
    drawGoal(PITCH.left, -1);
    drawGoal(PITCH.right, 1);
  }

  function dot(x, y, r) {
    ctx.beginPath();
    ctx.fillStyle = PALETTE.line;
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGoal(x, dir) {
    const cy = (PITCH.top + PITCH.bottom) / 2;
    const top = cy - PITCH.goalHalf;
    const bottom = cy + PITCH.goalHalf;
    const depth = PITCH.goalDepth;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(dir < 0 ? x - depth : x, top, depth, bottom - top);
    ctx.strokeStyle = PALETTE.net;
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= depth; gx += 8) {
      ctx.beginPath();
      ctx.moveTo(x + dir * gx, top);
      ctx.lineTo(x + dir * gx, bottom);
      ctx.stroke();
    }
    for (let gy = top; gy <= bottom; gy += 10) {
      ctx.beginPath();
      ctx.moveTo(dir < 0 ? x - depth : x, gy);
      ctx.lineTo(dir < 0 ? x : x + depth, gy);
      ctx.stroke();
    }
    // Frame.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x + dir * depth, top);
    ctx.lineTo(x + dir * depth, bottom);
    ctx.lineTo(x, bottom);
    ctx.stroke();
    // Posts.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, top, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x, bottom, 6, 0, Math.PI * 2); ctx.fill();
  }

  function drawPowerups(list, time) {
    for (const item of list) {
      const def = POWERUPS[item.kind];
      const bob = Math.sin(item.bob) * 4;
      const x = item.x;
      const y = item.y + bob;
      const blink = item.life < 3 ? (Math.sin(time * 12) > 0 ? 1 : 0.35) : 1;
      ctx.save();
      ctx.globalAlpha = blink;
      // Glow ring.
      ctx.beginPath();
      ctx.arc(x, y, 20 + Math.sin(item.bob * 1.4) * 3, 0, Math.PI * 2);
      ctx.fillStyle = def.color + '33';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, Math.PI * 2);
      ctx.fillStyle = def.color;
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.stroke();
      ctx.fillStyle = '#12210f';
      ctx.font = `900 13px ${FONT_BODY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(kindGlyph(item.kind), x, y + 0.5);
      ctx.restore();
    }
  }

  function kindGlyph(kind) {
    if (kind === 'speed') return '»';
    if (kind === 'fireball') return 'F';
    if (kind === 'magnet') return 'U';
    if (kind === 'freeze') return '*';
    if (kind === 'zerog') return '0';
    return 'G';
  }

  function drawPlayer(p, isControlled, time) {
    const team = TEAMS[p.team];
    const r = p.giantT > 0 ? p.radius * 1.7 : p.radius;
    const frozen = p.frozenT > 0;
    // Shadow.
    ctx.beginPath();
    ctx.ellipse(p.x + 3, p.y + r * 0.75, r * 0.95, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fill();
    // Controlled-player ring.
    if (isControlled) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 7 + Math.sin(time * 6) * 1.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 7 + Math.sin(time * 6) * 1.5, 0, Math.PI * 2);
      ctx.strokeStyle = team.kit;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // Body: kit circle with a run-cycle bob and a facing tick.
    const bob = p.moving ? Math.sin(p.anim) * 2 : 0;
    const cy = p.y + bob * 0.4;
    ctx.beginPath();
    ctx.arc(p.x, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = frozen ? '#9fd8ef' : team.kit;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = team.trim;
    ctx.stroke();
    // Chest stripe in kit-dark.
    ctx.beginPath();
    ctx.arc(p.x, cy, r * 0.62, p.facing - 1.1, p.facing + 1.1);
    ctx.strokeStyle = team.kitDark;
    ctx.lineWidth = 4;
    ctx.stroke();
    // Facing nose.
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.facing) * r * 0.72, cy + Math.sin(p.facing) * r * 0.72, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = '#10230f';
    ctx.fill();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 11px ${FONT_BODY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.number), p.x, cy + 0.5);
    // Power-up aura.
    if (p.powerup && p.powerupT > 0) {
      ctx.beginPath();
      ctx.arc(p.x, cy, r + 5, 0, Math.PI * 2);
      ctx.strokeStyle = POWERUPS[p.powerup].color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    // Stamina bar under the controlled player.
    if (isControlled) {
      const w = 44;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(p.x - w / 2, p.y + r + 8, w, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = p.stamina > 30 ? '#7dff8a' : '#ffb03a';
      roundRect(p.x - w / 2, p.y + r + 8, w * clamp(p.stamina / 100, 0, 1), 5, 2.5);
      ctx.fill();
    }
    // Dash / tackle cooldown pips.
    if (isControlled) {
      drawCooldown(p.x - 22, p.y + r + 18, 'DASH', p.dashCd, 2.2);
      drawCooldown(p.x + 2, p.y + r + 18, 'SLIDE', p.tackleCd, 2.6);
    }
  }

  function drawCooldown(x, y, label, cd, max) {
    const ready = cd <= 0;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    roundRect(x, y, 20, 12, 3);
    ctx.fill();
    ctx.fillStyle = ready ? '#7dff8a' : '#8b93a3';
    ctx.font = `800 7px ${FONT_BODY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 10, y + 6.5);
    if (!ready) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(x, y, 20 * (1 - cd / max), 2);
    }
  }

  function drawBall(ball, time) {
    // Trail.
    for (const t of ball.trail) {
      ctx.beginPath();
      ctx.arc(t.x, t.y, BALL.radius * 0.7, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${Math.max(0, t.a * 0.4)})`;
      ctx.fill();
    }
    const floatLift = ball.float * 26;
    const shadowR = BALL.radius * (1 - ball.float * 0.35);
    // Shadow on the grass (it lags when the ball floats).
    ctx.beginPath();
    ctx.ellipse(ball.x + 3, ball.y + 7, shadowR, shadowR * 0.45, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.ballShadow;
    ctx.fill();
    // Zero-G glow.
    if (ball.float > 0.05) {
      ctx.beginPath();
      ctx.arc(ball.x, ball.y - floatLift, BALL.radius + 10 + Math.sin(time * 8) * 2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(125,255,212,0.25)';
      ctx.fill();
    }
    // The ball: white with a dark pentagon and a seam.
    const bx = ball.x;
    const by = ball.y - floatLift;
    ctx.beginPath();
    ctx.arc(bx, by, BALL.radius, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.ball;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#1c2b1e';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx - 2, by - 1, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = '#1c2b1e';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx + 4, by + 3, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#1c2b1e';
    ctx.fill();
  }

  function drawParticles(fx) {
    for (const p of fx.list) {
      const a = clamp(p.life / p.max, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      if (p.kind === 'confetti') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a + 0.5, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawHud(world) {
    const s = world.state;
    const w = 1280;
    // Top bar.
    ctx.fillStyle = PALETTE.panel;
    roundRect(w / 2 - 330, 8, 660, 46, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    // Team chips.
    ctx.font = `900 20px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = TEAMS.home.kit;
    ctx.fillText('LUMEN', w / 2 - 92, 32);
    ctx.textAlign = 'left';
    ctx.fillStyle = TEAMS.away.kit;
    ctx.fillText('EMBER', w / 2 + 92, 32);
    // Score.
    ctx.fillStyle = PALETTE.text;
    ctx.font = `900 30px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${s.score.home}  -  ${s.score.away}`, w / 2, 32);
    // Clock.
    const remain = Math.max(0, MATCH.duration - s.clock);
    const mm = Math.floor(remain / 60);
    const ss = Math.floor(remain % 60);
    ctx.font = `900 16px ${FONT_BODY}`;
    ctx.fillStyle = remain <= 15 ? '#ff8a80' : PALETTE.muted;
    ctx.fillText(`${mm}:${String(ss).padStart(2, '0')}`, w / 2, 52);
    // Difficulty tag.
    ctx.font = `800 11px ${FONT_BODY}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.textAlign = 'left';
    ctx.fillText(world.difficultyLabel.toUpperCase(), w / 2 - 322, 32);
    // Surge / Zero-G badges.
    let bx = w / 2 + 200;
    ctx.textAlign = 'left';
    if (world.surgeTeam) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `900 13px ${FONT}`;
      ctx.fillText('LUMEN SURGE!', bx, 32);
      bx += 130;
    }
    if (world.powerups.zeroG > 0) {
      ctx.fillStyle = '#7dffd4';
      ctx.font = `900 13px ${FONT}`;
      ctx.fillText(`ZERO-G ${Math.ceil(world.powerups.zeroG)}s`, bx, 32);
    }
    // Hype meter, bottom-left.
    const hx = 24;
    const hy = 720 - 52;
    ctx.fillStyle = PALETTE.panel;
    roundRect(hx, hy, 220, 34, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `800 11px ${FONT_BODY}`;
    ctx.textAlign = 'left';
    ctx.fillText('HYPE', hx + 10, hy + 12);
    const hypeW = 150;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    roundRect(hx + 52, hy + 8, hypeW, 12, 6);
    ctx.fill();
    const hypeFrac = clamp(s.hype / MATCH.hypeMax, 0, 1);
    ctx.fillStyle = hypeFrac >= 1 ? PALETTE.gold : '#ff9f1c';
    if (hypeFrac > 0) {
      roundRect(hx + 52, hy + 8, hypeW * hypeFrac, 12, 6);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 10px ${FONT_BODY}`;
    ctx.fillText(hypeFrac >= 1 ? 'SURGE READY' : `${Math.floor(s.hype)}`, hx + 52, hy + 28);
    // Shots / possession, bottom-right.
    ctx.fillStyle = PALETTE.panel;
    roundRect(w - 264, hy, 240, 34, 8);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `800 11px ${FONT_BODY}`;
    ctx.textAlign = 'left';
    ctx.fillText(`SHOTS ${s.stats.shotsHome}-${s.stats.shotsAway}   POS ${s.stats.possHome}%`, w - 252, hy + 13);
    ctx.fillText(`FOULS ${s.stats.tacklesHome + s.stats.tacklesAway}   POWER-UPS ${s.stats.powerups}`, w - 252, hy + 28);
    // Charge meter: a ring around the controlled player while aiming.
    if (world.charging && world.controlled) {
      const p = world.controlled;
      const frac = world.charge;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius + 14, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.strokeStyle = frac > 0.66 ? '#ff5a3c' : frac > 0.33 ? '#ffd23f' : '#7dff8a';
      ctx.lineWidth = 5;
      ctx.stroke();
      // Aim line toward the mouse.
      const aim = world.aimAngle;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(aim) * (60 + frac * 90), p.y + Math.sin(aim) * (60 + frac * 90));
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function drawGoalBanner(world) {
    const s = world.state;
    const scorer = s.lastGoalTeam === 'home' ? 'LUMEN' : 'EMBER';
    const color = s.lastGoalTeam === 'home' ? TEAMS.home.kit : TEAMS.away.kit;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pop = 1 + Math.sin(Math.min(1, s.celebrateT * 4) * Math.PI) * 0.06;
    ctx.translate(W / 2, 300);
    ctx.scale(pop, pop);
    ctx.font = `900 92px ${FONT}`;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 34;
    ctx.fillText('GOAL!', 0, 0);
    ctx.shadowBlur = 0;
    ctx.font = `900 30px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${scorer}  ${s.score.home} - ${s.score.away}`, 0, 78);
    ctx.font = `800 18px ${FONT_BODY}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(s.lastGoalText, 0, 116);
    ctx.restore();
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(6, 16, 10, 0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Badge.
    ctx.font = `900 22px ${FONT_BODY}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText('★  MAKE.FUN BOUNTY  ★', W / 2, 128);
    ctx.font = `900 96px ${FONT}`;
    const grad = ctx.createLinearGradient(W / 2 - 320, 0, W / 2 + 320, 0);
    grad.addColorStop(0, '#7dd7ff');
    grad.addColorStop(0.5, '#e1f5fe');
    grad.addColorStop(1, '#ffd23f');
    ctx.fillStyle = grad;
    ctx.shadowColor = '#29b6f6';
    ctx.shadowBlur = 28;
    ctx.fillText('LUMEN PITCH', W / 2, 216);
    ctx.shadowBlur = 0;
    ctx.font = `800 22px ${FONT_BODY}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Five-a-side football under the lights — pass, press, shoot, surge.', W / 2, 282);
    // Difficulty cards.
    const cards = [
      { key: 'amateur', x: W / 2 - 300 },
      { key: 'pro', x: W / 2 },
      { key: 'legend', x: W / 2 + 300 },
    ];
    for (const card of cards) {
      const diff = world.difficultyOptions[card.key];
      const selected = world.difficultyKey === card.key;
      ctx.fillStyle = selected ? 'rgba(41,182,246,0.28)' : PALETTE.panel;
      roundRect(card.x - 130, 330, 260, 92, 12);
      ctx.fill();
      ctx.lineWidth = selected ? 3 : 1.5;
      ctx.strokeStyle = selected ? '#29b6f6' : PALETTE.panelEdge;
      ctx.stroke();
      ctx.font = `900 26px ${FONT}`;
      ctx.fillStyle = selected ? '#ffffff' : PALETTE.text;
      ctx.fillText(diff.label.toUpperCase(), card.x, 364);
      ctx.font = `800 14px ${FONT_BODY}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Press ${card.key === 'amateur' ? '1' : card.key === 'pro' ? '2' : '3'}`, card.x, 396);
    }
    ctx.font = `800 19px ${FONT_BODY}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Click or press Enter to kick off', W / 2, 468);
    ctx.font = `400 16px ${FONT_BODY}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('WASD move  •  Mouse aim  •  Hold click to charge a shot  •  Space pass  •  Shift dash  •  E slide tackle', W / 2, 512);
    ctx.fillText('P pause  •  M mute  •  Power-ups: Speed, Fireball, Magnet, Freeze, Zero-G, Giant GK', W / 2, 540);
    ctx.fillText('LUMEN (blue) vs EMBER (red)  •  2-minute match  •  Most goals wins', W / 2, 568);
  }

  function drawPaused(world) {
    ctx.fillStyle = 'rgba(6, 16, 10, 0.66)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 64px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('PAUSED', W / 2, 320);
    ctx.font = `800 20px ${FONT_BODY}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P or Esc to resume  •  Enter restarts the match', W / 2, 384);
  }

  function drawFullTime(world) {
    const s = world.state;
    ctx.fillStyle = 'rgba(6, 16, 10, 0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 72px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('FULL-TIME', W / 2, 190);
    const result = s.score.home > s.score.away ? 'LUMEN WIN!' : s.score.home < s.score.away ? 'EMBER WIN' : 'DRAW';
    ctx.font = `900 44px ${FONT}`;
    ctx.fillStyle = s.score.home >= s.score.away ? TEAMS.home.kit : TEAMS.away.kit;
    ctx.fillText(result, W / 2, 268);
    ctx.font = `900 54px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${s.score.home}  -  ${s.score.away}`, W / 2, 340);
    ctx.font = `800 19px ${FONT_BODY}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Shots ${s.stats.shotsHome}-${s.stats.shotsAway}   •   Possession ${s.stats.possHome}%-${100 - s.stats.possHome}%   •   Tackles ${s.stats.tacklesHome + s.stats.tacklesAway}   •   Power-ups ${s.stats.powerups}`, W / 2, 410);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Press Enter to play again  •  R to change difficulty', W / 2, 462);
  }

  function draw(world, screen) {
    fit();
    // Letterbox background.
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(-100, -100, W + 200, H + 200);
    const time = world.time;
    drawPitch(time);
    drawPowerups(world.powerups.list, time);
    // Players: keepers first, then outfield, controlled last.
    const sorted = [...world.players].sort((a, b) => (a === world.controlled ? 1 : 0) - (b === world.controlled ? 1 : 0));
    for (const p of sorted) drawPlayer(p, p === world.controlled, time);
    drawBall(world.ball, time);
    drawParticles(world.fx);
    if (world.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${world.flash * 0.25})`;
      ctx.fillRect(0, 0, W, H);
    }
    if (screen === SCREEN_PLAY || screen === SCREEN_GOAL || screen === SCREEN_PAUSED) drawHud(world);
    if (screen === SCREEN_GOAL) drawGoalBanner(world);
    if (screen === SCREEN_TITLE) drawTitle(world);
    if (screen === SCREEN_PAUSED) drawPaused(world);
    if (screen === SCREEN_FULLTIME) drawFullTime(world);
  }

  return { draw, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_GOAL, SCREEN_FULLTIME };
}
