export const WORLD_WIDTH = 2400;
export const WORLD_HEIGHT = 2400;
export const WORLD_HALF_W = WORLD_WIDTH / 2;
export const WORLD_HALF_H = WORLD_HEIGHT / 2;

export const STANDARD_VICTORY_TIME = 180; // 3 minutes
export const BOSS_INTERVAL = 60; // Boss every 60s

export const COLORS = {
  bg: '#070913',
  bgDeep: '#04060d',
  grid: '#121d3a',
  gridAccent: '#1b2c59',
  border: '#ff2a6d',
  player: '#00f0ff',
  playerCore: '#e8feff',
  swarmer: '#ff2a6d',
  swarmerMini: '#ff66a3',
  tank: '#ff8c00',
  splitter: '#bd00ff',
  shooter: '#ffee00',
  boss: '#ff0044',
  heal: '#00ff9d',
  xpSmall: '#38bdf8',
  xpMed: '#00f0ff',
  xpLarge: '#ffee00',
  magnet: '#bd00ff',
  bomb: '#ff8c00',
  chest: '#ffee00',
  orbit: '#38f8ff',
  lightning: '#a855f7',
  nova: '#00f0ff',
  missile: '#ff8c00',
  laser: '#ff2a6d',
  crit: '#ffee00',
  text: '#f1f5f9',
  muted: '#94a3b8'
} as const;

export const LIMITS = {
  maxParticles: 340,
  maxFloatingTexts: 64,
  maxNovaRings: 18,
  maxAfterimages: 22,
  maxEnemies: 240,
  maxProjectiles: 220,
  maxEnemyProjectiles: 140,
  maxPickups: 260
} as const;

export const DASH_CONFIG = {
  duration: 0.22,
  baseCooldown: 3.5,
  speedMultiplier: 3.15,
  knockbackRadius: 120,
  knockbackForce: 460
} as const;

export const JOYSTICK_CONFIG = {
  maxRadius: 58,
  deadzone: 0.12
} as const;

export const STORAGE_KEY = 'neon_vector_survivor_v1';
