import { COLORS } from '../constants.ts';
import type { BossVariant, EnemyKind } from '../types.ts';

export interface EnemyArchetype {
  kind: EnemyKind;
  radius: number;
  hp: number;
  speed: number;
  damage: number;
  xpValue: number;
  scoreValue: number;
  color: string;
  mass: number;
  rotSpeed: number;
}

export interface BossDef {
  variant: BossVariant;
  name: string;
  subtitle: string;
  color: string;
  radius: number;
  baseHp: number;
  speed: number;
  damage: number;
  xpValue: number;
  scoreValue: number;
  mass: number;
}

export const ENEMY_ARCHETYPES: Record<EnemyKind, EnemyArchetype> = {
  swarmer: {
    kind: 'swarmer',
    radius: 13,
    hp: 20,
    speed: 132,
    damage: 10,
    xpValue: 1,
    scoreValue: 15,
    color: COLORS.swarmer,
    mass: 1.0,
    rotSpeed: 1.6
  },
  mini: {
    kind: 'mini',
    radius: 9,
    hp: 14,
    speed: 165,
    damage: 8,
    xpValue: 1,
    scoreValue: 12,
    color: COLORS.swarmerMini,
    mass: 0.65,
    rotSpeed: 3.4
  },
  tank: {
    kind: 'tank',
    radius: 22,
    hp: 96,
    speed: 74,
    damage: 18,
    xpValue: 4,
    scoreValue: 45,
    color: COLORS.tank,
    mass: 3.2,
    rotSpeed: 0.7
  },
  splitter: {
    kind: 'splitter',
    radius: 16,
    hp: 46,
    speed: 105,
    damage: 13,
    xpValue: 3,
    scoreValue: 30,
    color: COLORS.splitter,
    mass: 1.6,
    rotSpeed: 2.0
  },
  shooter: {
    kind: 'shooter',
    radius: 16,
    hp: 42,
    speed: 96,
    damage: 12,
    xpValue: 3,
    scoreValue: 38,
    color: COLORS.shooter,
    mass: 1.4,
    rotSpeed: 1.4
  },
  boss: {
    kind: 'boss',
    radius: 42,
    hp: 980,
    speed: 82,
    damage: 26,
    xpValue: 26,
    scoreValue: 650,
    color: COLORS.boss,
    mass: 12.0,
    rotSpeed: 0.9
  }
};

export const BOSS_ORDER: BossVariant[] = [
  'interceptor',
  'dreadnought',
  'overlord',
  'leviathan'
];

export const BOSS_DEFS: Record<BossVariant, BossDef> = {
  interceptor: {
    variant: 'interceptor',
    name: 'CRIMSON INTERCEPTOR',
    subtitle: '绯红裁决者 · 突袭战机',
    color: '#ff2a6d',
    radius: 40,
    baseHp: 760,
    speed: 104,
    damage: 22,
    xpValue: 22,
    scoreValue: 600,
    mass: 10.0
  },
  dreadnought: {
    variant: 'dreadnought',
    name: 'AEGIS DREADNOUGHT',
    subtitle: '琥珀重装母舰 · 堡垒战舰',
    color: '#ff8c00',
    radius: 48,
    baseHp: 1280,
    speed: 68,
    damage: 26,
    xpValue: 28,
    scoreValue: 850,
    mass: 16.0
  },
  overlord: {
    variant: 'overlord',
    name: 'PRISM OVERLORD',
    subtitle: '裂光棱镜领主 · 浮游晶核',
    color: '#bd00ff',
    radius: 44,
    baseHp: 1450,
    speed: 82,
    damage: 25,
    xpValue: 32,
    scoreValue: 1000,
    mass: 12.0
  },
  leviathan: {
    variant: 'leviathan',
    name: 'OMEGA LEVIATHAN',
    subtitle: '终极利维坦 · 旗舰主宰',
    color: '#ff0044',
    radius: 52,
    baseHp: 1950,
    speed: 86,
    damage: 30,
    xpValue: 40,
    scoreValue: 1500,
    mass: 18.0
  }
};

export const BOSS_NAMES = BOSS_ORDER.map((v) => BOSS_DEFS[v].name);
