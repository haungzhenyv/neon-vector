import type { PassiveId } from '../types.ts';

export interface PassiveDef {
  id: PassiveId;
  name: string;
  shortDesc: string;
  icon: string;
  color: string;
  maxLevel: number;
  levelDescs: string[];
}

export const PASSIVE_ORDER: PassiveId[] = [
  'fireRate',
  'damage',
  'crit',
  'speed',
  'magnet',
  'armor'
];

export const PASSIVES: Record<PassiveId, PassiveDef> = {
  fireRate: {
    id: 'fireRate',
    name: '超频核心',
    shortDesc: '全武器攻速 +14%',
    icon: '⏱',
    color: '#00f0ff',
    maxLevel: 5,
    levelDescs: [
      '全武器攻击频率 +14%',
      '全武器攻击频率 +28%',
      '全武器攻击频率 +42%',
      '全武器攻击频率 +56%',
      '全武器攻击频率 +70%'
    ]
  },
  damage: {
    id: 'damage',
    name: '动能增幅',
    shortDesc: '全武器伤害 +18%',
    icon: '◆',
    color: '#ff2a6d',
    maxLevel: 5,
    levelDescs: [
      '全武器伤害 +18%',
      '全武器伤害 +36%',
      '全武器伤害 +54%',
      '全武器伤害 +72%',
      '全武器伤害 +90%'
    ]
  },
  crit: {
    id: 'crit',
    name: '暴击矩阵',
    shortDesc: '暴击率 +10%，暴伤 +25%',
    icon: '✧',
    color: '#ffee00',
    maxLevel: 5,
    levelDescs: [
      '暴击率 +10%，暴击伤害 +25%',
      '暴击率 +20%，暴击伤害 +50%',
      '暴击率 +30%，暴击伤害 +75%',
      '暴击率 +40%，暴击伤害 +100%',
      '暴击率 +50%，暴击伤害 +125%'
    ]
  },
  speed: {
    id: 'speed',
    name: '矢量推进器',
    shortDesc: '移速 +12%，冲刺冷却 -15%',
    icon: '»',
    color: '#38bdf8',
    maxLevel: 5,
    levelDescs: [
      '移速 +12%，冲刺冷却 -15%',
      '移速 +24%，冲刺冷却 -28%',
      '移速 +36%，冲刺冷却 -39%',
      '移速 +48%，冲刺冷却 -48%',
      '移速 +60%，冲刺冷却 -55%'
    ]
  },
  magnet: {
    id: 'magnet',
    name: '引力力场',
    shortDesc: '拾取范围 +35%，经验 +10%',
    icon: '◌',
    color: '#bd00ff',
    maxLevel: 5,
    levelDescs: [
      '拾取范围 +35%，经验获取 +10%',
      '拾取范围 +70%，经验获取 +20%',
      '拾取范围 +105%，经验获取 +30%',
      '拾取范围 +140%，经验获取 +40%',
      '拾取范围 +175%，经验获取 +50%'
    ]
  },
  armor: {
    id: 'armor',
    name: '纳米护盾',
    shortDesc: '生命上限 +25，每秒缓回 +1.2',
    icon: '⬡',
    color: '#00ff9d',
    maxLevel: 5,
    levelDescs: [
      '生命上限 +25，立刻回复 25，缓回 +1.2/s',
      '生命上限 +50，立刻回复 25，缓回 +2.4/s',
      '生命上限 +75，立刻回复 25，缓回 +3.6/s',
      '生命上限 +100，立刻回复 25，缓回 +4.8/s',
      '生命上限 +125，立刻回复 30，缓回 +6.0/s'
    ]
  }
};
