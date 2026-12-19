export type GameMode = 'standard' | 'endless' | 'bossrush';

export type BossVariant = 'interceptor' | 'dreadnought' | 'overlord' | 'leviathan';

export type GamePhase =
  | 'start'
  | 'playing'
  | 'levelup'
  | 'paused'
  | 'gameover'
  | 'victory';

export type WeaponId =
  | 'pulse'
  | 'orbit'
  | 'lightning'
  | 'nova'
  | 'missile'
  | 'laser';

export type PassiveId =
  | 'fireRate'
  | 'damage'
  | 'crit'
  | 'speed'
  | 'magnet'
  | 'armor';

export type EnemyKind =
  | 'swarmer'
  | 'mini'
  | 'tank'
  | 'splitter'
  | 'shooter'
  | 'boss';

export type PickupKind = 'xp' | 'heal' | 'magnet' | 'bomb' | 'chest';

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  bank: number;
  radius: number;
  hp: number;
  maxHp: number;
  regenPerSec: number;
  xp: number;
  xpToNext: number;
  level: number;
  baseSpeed: number;
  invulnTimer: number;
  hitFlash: number;
  dashTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  dashDirX: number;
  dashDirY: number;
  weapons: Partial<Record<WeaponId, number>>;
  passives: Partial<Record<PassiveId, number>>;
  weaponTimers: Partial<Record<WeaponId, number>>;
  rerolls: number;
  shieldPhase: number;
}

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xpValue: number;
  scoreValue: number;
  color: string;
  angle: number;
  aimAngle: number;
  rotSpeed: number;
  hitFlash: number;
  slowTimer: number;
  shootTimer: number;
  chargeTimer: number;
  bossPatternTimer: number;
  bossDashTimer: number;
  bossDashDirX: number;
  bossDashDirY: number;
  bossChargeTelegraph: number;
  bossPatternIndex: number;
  bossVariant?: BossVariant;
  bossName?: string;
  bossSubtitle?: string;
  bossPhase?: 1 | 2;
  bossSlamTelegraph?: number;
  bossSlamRadius?: number;
  bossTeleportTimer?: number;
  bossTeleportX?: number;
  bossTeleportY?: number;
  mass: number;
  isElite: boolean;
}

export interface Projectile {
  id: number;
  weaponId: WeaponId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  radius: number;
  damage: number;
  color: string;
  life: number;
  maxLife: number;
  pierce: number;
  hitIds: Set<number>;
  homing?: boolean;
  explodeRadius?: number;
  angle: number;
  trail: Array<{ x: number; y: number }>;
}

export interface EnemyProjectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  color: string;
  life: number;
  homing?: boolean;
  speed?: number;
}

export interface BossLaser {
  id: number;
  ownerId: number;
  x: number;
  y: number;
  angle: number;
  sweepSpeed: number;
  length: number;
  width: number;
  telegraphTimer: number;
  maxTelegraph: number;
  activeTimer: number;
  maxActive: number;
  damage: number;
  color: string;
}

export interface BossHazardZone {
  id: number;
  kind: 'strike' | 'vortex';
  x: number;
  y: number;
  radius: number;
  timer: number;
  maxTimer: number;
  damage: number;
  color: string;
  tickTimer: number;
}

export interface OrbitalBlade {
  angle: number;
  dist: number;
  radius: number;
  hitCooldowns: Map<number, number>;
}

export interface LaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface LightningArc {
  points: Array<{ x: number; y: number }>;
  color: string;
  life: number;
  maxLife: number;
}

export interface NovaRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

export interface Pickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  value: number;
  color: string;
  magnetized: boolean;
  bobPhase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'dot' | 'spark' | 'shard';
  angle: number;
  rotSpeed: number;
  drag: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface Afterimage {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface UpgradeChoice {
  kind: 'weapon' | 'passive' | 'bonus';
  id: WeaponId | PassiveId | 'bonus_heal' | 'bonus_score';
  title: string;
  subtitle: string;
  description: string;
  icon: string;
  color: string;
  currentLevel: number;
  nextLevel: number;
  maxLevel: number;
  isNew: boolean;
}

export interface RunStats {
  time: number;
  kills: number;
  score: number;
  level: number;
  bossesDefeated: number;
  damageByWeapon: Record<WeaponId, number>;
  newRecord: boolean;
}

export interface SaveData {
  bestTime: number;
  bestScore: number;
  bestLevel: number;
  totalKills: number;
  muted: boolean;
  haptics: boolean;
}

export interface JoystickState {
  active: boolean;
  pointerId: number | null;
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
  dx: number;
  dy: number;
  radius: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  kills: number;
  score: number;
  time: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  weapons: Array<{ id: WeaponId; icon: string; name: string; level: number; color: string }>;
  passives: Array<{ id: PassiveId; icon: string; name: string; level: number; color: string }>;
  boss: {
    name: string;
    subtitle: string;
    hp: number;
    maxHp: number;
    color: string;
    phase: 1 | 2;
  } | null;
  muted: boolean;
  haptics: boolean;
  rerolls: number;
}
