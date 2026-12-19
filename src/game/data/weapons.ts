import { COLORS } from '../constants.ts';
import type { WeaponId } from '../types.ts';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortDesc: string;
  icon: string;
  color: string;
  maxLevel: number;
  levelDescs: string[];
  cooldowns: number[];
  damages: number[];
  // Weapon-specific parameters
  counts: number[];
  pierces: number[];
  ranges: number[];
  speeds: number[];
}

export const WEAPON_ORDER: WeaponId[] = [
  'pulse',
  'orbit',
  'lightning',
  'nova',
  'missile',
  'laser'
];

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pulse: {
    id: 'pulse',
    name: '脉冲光炮',
    shortDesc: '自动锁定最近敌人发射霓虹光弹',
    icon: '◈',
    color: COLORS.player,
    maxLevel: 5,
    levelDescs: [
      '发射 1 发高频青色脉冲光弹',
      '双发齐射，伤害 +25%',
      '光弹可穿透 1 名敌人，射速提升',
      '三发扇形齐射，伤害大幅提升',
      '四发穿透弹幕，极速火力压制'
    ],
    cooldowns: [0.46, 0.42, 0.37, 0.33, 0.27],
    damages: [16, 20, 24, 30, 38],
    counts: [1, 2, 2, 3, 4],
    pierces: [0, 0, 1, 1, 2],
    ranges: [560, 580, 620, 660, 720],
    speeds: [760, 790, 820, 860, 920]
  },
  orbit: {
    id: 'orbit',
    name: '环绕光刃',
    shortDesc: '围绕机身高速旋转切割周围敌人',
    icon: '✦',
    color: COLORS.orbit,
    maxLevel: 5,
    levelDescs: [
      '召唤 2 把高速旋转的霓虹光刃',
      '光刃数量 +1，旋转半径扩大',
      '光刃可切碎敌方子弹，伤害提升',
      '光刃数量 +1，转速大幅提高',
      '5 把光刃风暴，全面护体切割'
    ],
    cooldowns: [0.28, 0.26, 0.24, 0.21, 0.18],
    damages: [18, 23, 29, 36, 46],
    counts: [2, 3, 3, 4, 5],
    pierces: [999, 999, 999, 999, 999],
    ranges: [82, 92, 98, 106, 114],
    speeds: [3.4, 3.8, 4.2, 4.8, 5.5]
  },
  lightning: {
    id: 'lightning',
    name: '链式电弧',
    shortDesc: '瞬发高压闪电在敌群间连锁跳跃',
    icon: '⚡',
    color: COLORS.lightning,
    maxLevel: 5,
    levelDescs: [
      '释放电弧，最多跳跃 2 名敌人',
      '跳跃目标 +1，伤害 +28%',
      '电弧射程扩大，跳跃增至 4 名',
      '跳跃增至 5 名，冷却大幅缩短',
      '极限超载电弧，跳跃 7 名并附带强力伤害'
    ],
    cooldowns: [1.85, 1.65, 1.48, 1.25, 1.05],
    damages: [28, 36, 44, 54, 68],
    counts: [2, 3, 4, 5, 7],
    pierces: [0, 0, 0, 0, 0],
    ranges: [360, 400, 440, 480, 540],
    speeds: [220, 240, 260, 280, 310] // jump radius
  },
  nova: {
    id: 'nova',
    name: '震荡脉冲环',
    shortDesc: '向四周释放强力冲击波并击退敌人',
    icon: '◎',
    color: COLORS.nova,
    maxLevel: 5,
    levelDescs: [
      '定期释放范围震荡环击退近身敌人',
      '冲击范围扩大，伤害 +28%',
      '冷却缩短，击退力度增强',
      '超大范围冲击波，可秒杀弱小敌群',
      '高频毁灭脉冲，清场神器'
    ],
    cooldowns: [3.1, 2.75, 2.35, 1.98, 1.62],
    damages: [30, 38, 48, 60, 76],
    counts: [1, 1, 1, 1, 1],
    pierces: [999, 999, 999, 999, 999],
    ranges: [148, 175, 200, 228, 265],
    speeds: [340, 390, 430, 480, 540] // knockback force
  },
  missile: {
    id: 'missile',
    name: '追踪微导弹',
    shortDesc: '发射自动追踪并范围爆炸的微导弹',
    icon: '➤',
    color: COLORS.missile,
    maxLevel: 5,
    levelDescs: [
      '发射 1 枚追踪微导弹，命中后爆炸',
      '导弹数量 +1，爆炸范围扩大',
      '伤害大幅提升，追踪更灵敏',
      '齐射 3 枚微导弹，火力覆盖全屏',
      '4 枚高爆微导弹，范围清场'
    ],
    cooldowns: [1.75, 1.55, 1.38, 1.22, 1.0],
    damages: [32, 40, 50, 62, 78],
    counts: [1, 2, 2, 3, 4],
    pierces: [0, 0, 0, 0, 0],
    ranges: [72, 84, 96, 110, 128], // explode radius
    speeds: [360, 390, 420, 450, 490]
  },
  laser: {
    id: 'laser',
    name: '穿透激光束',
    shortDesc: '向最密集敌群发射高能贯通射线',
    icon: '━',
    color: COLORS.laser,
    maxLevel: 5,
    levelDescs: [
      '发射 1 道高能激光，贯穿整条直线',
      '光束加宽，伤害 +30%',
      '同时发射 2 道对称贯通激光',
      '冷却大幅缩短，光束威力暴涨',
      '3 道终极激光矩阵，瞬间蒸发敌潮'
    ],
    cooldowns: [2.4, 2.15, 1.9, 1.62, 1.35],
    damages: [44, 57, 70, 88, 110],
    counts: [1, 1, 2, 2, 3],
    pierces: [999, 999, 999, 999, 999],
    ranges: [680, 740, 780, 820, 880],
    speeds: [16, 22, 24, 28, 34] // beam width
  }
};
