// Lumen Pitch — every tuning number, colour and rule in one place.
// The pitch is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const STEP = 1 / 60;

export const PITCH = {
  width: 1280,
  height: 720,
  // Playable bounds (the white lines).
  left: 70,
  right: 1210,
  top: 70,
  bottom: 650,
  goalDepth: 34,
  goalHalf: 92, // half the mouth height
  centreCircleR: 92,
  penaltyW: 150,
  penaltyH: 300,
  sixYardW: 62,
  sixYardH: 170,
};

export const BALL = {
  radius: 9,
  friction: 1.15, // per second, exponential damping
  zeroGFriction: 0.06,
  maxSpeed: 1050,
  bounce: 0.62,
  dribbleDist: 26,
  // Charge shot: power grows with hold time.
  shotMin: 330,
  shotMax: 950,
  chargeTime: 0.85,
  passSpeed: 520,
  curveMax: 260, // sideways velocity a curved shot can add
};

export const PLAYER = {
  radius: 13,
  accel: 1500,
  maxSpeed: 265,
  sprintMult: 1.32,
  staminaMax: 100,
  staminaDrain: 26, // per second while sprinting
  staminaRegen: 15,
  dashSpeed: 640,
  dashTime: 0.16,
  dashCooldown: 2.2,
  tackleRange: 46,
  tackleCooldown: 2.6,
  tackleLunge: 560,
  kickCooldown: 0.35,
};

export const MATCH = {
  duration: 120, // seconds of play
  goalCelebrate: 2.6, // seconds the goal banner runs
  kickoffDelay: 0.9,
  slowMoScale: 0.35,
  slowMoTime: 0.85,
  powerupInterval: 9, // seconds between spawns
  powerupMax: 2,
  hypePerPass: 7,
  hypePerShot: 12,
  hypePerTackle: 9,
  hypePerGoal: 34,
  hypeMax: 100,
  surgeTime: 10, // seconds of Lumen Surge at full hype
  surgeSpeed: 1.2,
};

export const DIFFICULTY = {
  amateur: { label: 'Amateur', aiSpeed: 0.82, aiReact: 0.55, gkSkill: 0.7, aiShotErr: 46 },
  pro: { label: 'Pro', aiSpeed: 1.0, aiReact: 0.3, gkSkill: 1.0, aiShotErr: 26 },
  legend: { label: 'Legend', aiSpeed: 1.14, aiReact: 0.12, gkSkill: 1.28, aiShotErr: 12 },
};

export const POWERUPS = {
  speed: { label: 'SPEED', color: '#ffd23f', time: 8 },
  fireball: { label: 'FIREBALL', color: '#ff5a3c', time: 10 },
  magnet: { label: 'MAGNET', color: '#c77dff', time: 9 },
  freeze: { label: 'FREEZE', color: '#7dd7ff', time: 3 },
  zerog: { label: 'ZERO-G', color: '#7dffd4', time: 8 },
  giant: { label: 'GIANT GK', color: '#ff9f1c', time: 10 },
};

export const TEAMS = {
  home: { name: 'LUMEN', short: 'LUM', kit: '#29b6f6', kitDark: '#0277bd', trim: '#e1f5fe', keeper: '#ffd23f' },
  away: { name: 'EMBER', short: 'EMB', kit: '#ff7043', kitDark: '#bf360c', trim: '#fff3e0', keeper: '#7dd7ff' },
};

export const PALETTE = {
  grassA: '#2f9e44',
  grassB: '#2b8f3d',
  stripe: '#35a847',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.75)',
  backdrop: '#0d1b12',
  panel: 'rgba(8, 20, 12, 0.82)',
  panelEdge: 'rgba(255,255,255,0.18)',
  text: '#f2f7f2',
  muted: '#b9c8bb',
  gold: '#ffd23f',
  ball: '#f8f9fa',
  ballShadow: 'rgba(0,0,0,0.35)',
  trail: 'rgba(255,255,255,0.35)',
};

export const FONT = '"Arial Black", "Segoe UI", system-ui, sans-serif';
export const FONT_BODY = '"Segoe UI", system-ui, sans-serif';
