// Dust, confetti, fireworks, ball trails and screen shake. Pure state in,
// pure drawing out: the renderer reads these and paints them.
export function createParticles() {
  return { list: [], shake: 0, flash: 0 };
}

export function addShake(fx, amount) {
  fx.shake = Math.min(1, fx.shake + amount);
}

export function addFlash(fx, amount) {
  fx.flash = Math.min(1, fx.flash + amount);
}

export function shakeOffset(fx, dt) {
  fx.shake = Math.max(0, fx.shake - dt * 1.6);
  fx.flash = Math.max(0, fx.flash - dt * 2.2);
  const mag = fx.shake * fx.shake * 13;
  return {
    x: (Math.random() * 2 - 1) * mag,
    y: (Math.random() * 2 - 1) * mag,
  };
}

export function burstDust(fx, x, y, n, color) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 40 + Math.random() * 130;
    fx.list.push({
      kind: 'dust', x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
      life: 0.5 + Math.random() * 0.4, max: 0.9,
      size: 2 + Math.random() * 4, color: color || '#cfe8c9',
    });
  }
}

export function burstConfetti(fx, x, y, n) {
  const colors = ['#ffd23f', '#29b6f6', '#ff7043', '#7dffd4', '#c77dff', '#f8f9fa'];
  for (let i = 0; i < n; i += 1) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
    const sp = 180 + Math.random() * 420;
    fx.list.push({
      kind: 'confetti', x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 1.4 + Math.random() * 1.2, max: 2.6,
      size: 4 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      spin: (Math.random() - 0.5) * 12, rot: Math.random() * Math.PI,
    });
  }
}

export function burstFirework(fx, x, y) {
  const colors = ['#ffd23f', '#ff5a3c', '#7dd7ff', '#c77dff'];
  const color = colors[Math.floor(Math.random() * colors.length)];
  for (let i = 0; i < 46; i += 1) {
    const a = (i / 46) * Math.PI * 2 + Math.random() * 0.2;
    const sp = 120 + Math.random() * 260;
    fx.list.push({
      kind: 'spark', x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.8 + Math.random() * 0.7, max: 1.5,
      size: 2 + Math.random() * 3, color,
    });
  }
  addFlash(fx, 0.5);
}

export function stepParticles(fx, dt) {
  for (const p of fx.list) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'confetti') {
      p.vy += 320 * dt;
      p.vx *= Math.exp(-0.6 * dt);
      p.rot += p.spin * dt;
    } else if (p.kind === 'spark') {
      p.vy += 160 * dt;
      p.vx *= Math.exp(-1.2 * dt);
      p.vy *= Math.exp(-1.2 * dt);
    } else {
      p.vy += 60 * dt;
      p.vx *= Math.exp(-2 * dt);
      p.vy *= Math.exp(-2 * dt);
    }
  }
  fx.list = fx.list.filter((p) => p.life > 0);
  if (fx.list.length > 600) fx.list.splice(0, fx.list.length - 600);
}
