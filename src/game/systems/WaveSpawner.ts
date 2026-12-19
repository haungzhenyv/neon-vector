import { LIMITS, WORLD_HALF_H, WORLD_HALF_W } from '../constants.ts';
import { BOSS_ORDER, ENEMY_ARCHETYPES } from '../data/enemies.ts';
import type { BossVariant, Enemy, EnemyKind, GameMode } from '../types.ts';

const STANDARD_BOSS_TIMES = [30, 70, 115, 160];
const ENDLESS_INITIAL_TIMES = [30, 75, 120, 165];

export class WaveSpawner {
  private spawnTimer = 0.25;
  private nextBossTime = 30;
  private bossRushCooldown = 6;
  bossIndex = 0;

  reset(mode: GameMode = 'standard'): void {
    this.spawnTimer = 0.25;
    this.bossIndex = 0;
    this.nextBossTime = mode === 'endless' ? ENDLESS_INITIAL_TIMES[0] : STANDARD_BOSS_TIMES[0];
    this.bossRushCooldown = 6;
  }

  update(
    dt: number,
    elapsed: number,
    mode: GameMode,
    enemies: Enemy[],
    playerX: number,
    playerY: number,
    viewW: number,
    viewH: number,
    spawnEnemy: (
      kind: EnemyKind,
      x: number,
      y: number,
      elapsed: number,
      isElite?: boolean,
      bossVariant?: BossVariant,
      bossTier?: number
    ) => void,
    onBossSpawn: (variant: BossVariant, tier: number) => void
  ): void {
    // Boss scheduling per mode
    if (mode === 'bossrush') {
      const hasBoss = enemies.some((e) => e.kind === 'boss');
      if (!hasBoss) {
        this.bossRushCooldown -= dt;
        if (this.bossRushCooldown <= 0) {
          const variant = BOSS_ORDER[this.bossIndex % BOSS_ORDER.length];
          const tier = Math.floor(this.bossIndex / BOSS_ORDER.length) + 1;
          const pos = this.pickOffscreenPosition(playerX, playerY, viewW, viewH, 90);
          spawnEnemy('boss', pos.x, pos.y, elapsed, true, variant, tier);
          onBossSpawn(variant, tier);
          this.bossIndex++;
          this.bossRushCooldown = 5;
        }
      }
    } else if (mode === 'standard') {
      if (this.bossIndex < STANDARD_BOSS_TIMES.length && elapsed >= STANDARD_BOSS_TIMES[this.bossIndex]) {
        const hasBoss = enemies.some((e) => e.kind === 'boss');
        if (!hasBoss) {
          const variant = BOSS_ORDER[this.bossIndex];
          const pos = this.pickOffscreenPosition(playerX, playerY, viewW, viewH, 90);
          spawnEnemy('boss', pos.x, pos.y, elapsed, true, variant, 1);
          onBossSpawn(variant, 1);
          this.bossIndex++;
        }
      }
    } else {
      // endless mode
      if (elapsed >= this.nextBossTime) {
        const variant = BOSS_ORDER[this.bossIndex % BOSS_ORDER.length];
        const tier = Math.floor(this.bossIndex / BOSS_ORDER.length) + 1;
        const pos = this.pickOffscreenPosition(playerX, playerY, viewW, viewH, 90);
        spawnEnemy('boss', pos.x, pos.y, elapsed, true, variant, tier);
        onBossSpawn(variant, tier);
        this.bossIndex++;
        if (this.bossIndex < ENDLESS_INITIAL_TIMES.length) {
          this.nextBossTime = ENDLESS_INITIAL_TIMES[this.bossIndex];
        } else {
          this.nextBossTime += 45;
        }
      }
    }

    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const enemyCap = mode === 'bossrush' ? Math.min(LIMITS.maxEnemies, 95) : LIMITS.maxEnemies;
    if (enemies.length >= enemyCap) {
      this.spawnTimer = 0.4;
      return;
    }

    // Dynamic spawn pacing curve
    const minutes = elapsed / 60;
    const baseInterval = mode === 'bossrush' ? 1.05 : 1.15;
    const interval = Math.max(mode === 'bossrush' ? 0.55 : 0.28, baseInterval - minutes * 0.24);
    this.spawnTimer = interval;

    const batchSize =
      mode === 'bossrush'
        ? Math.min(4, Math.floor(2 + minutes * 0.8))
        : Math.min(9, Math.floor(2 + minutes * 1.9 + (elapsed > 45 ? 1 : 0)));

    const anchor = this.pickOffscreenPosition(playerX, playerY, viewW, viewH, 68);
    const spreadCluster = Math.random() < 0.45;

    for (let i = 0; i < batchSize; i++) {
      if (enemies.length >= enemyCap) break;
      const kind = this.pickEnemyKind(elapsed, mode);
      const isElite = kind !== 'swarmer' && minutes >= 1.2 && Math.random() < 0.08;
      let pos = spreadCluster
        ? {
            x: anchor.x + (Math.random() - 0.5) * 110,
            y: anchor.y + (Math.random() - 0.5) * 110
          }
        : this.pickOffscreenPosition(playerX, playerY, viewW, viewH, 68);

      pos = clampToArena(pos.x, pos.y, ENEMY_ARCHETYPES[kind].radius + 20);
      spawnEnemy(kind, pos.x, pos.y, elapsed, isElite);
    }
  }

  private pickEnemyKind(elapsed: number, mode: GameMode): EnemyKind {
    const r = Math.random();
    if (mode === 'bossrush') {
      if (r < 0.14) return 'tank';
      if (r < 0.32) return 'splitter';
      if (r < 0.48) return 'shooter';
      return 'swarmer';
    }
    if (elapsed < 18) {
      return 'swarmer';
    }
    if (elapsed < 40) {
      if (r < 0.24) return 'splitter';
      return 'swarmer';
    }
    if (elapsed < 70) {
      if (r < 0.16) return 'tank';
      if (r < 0.34) return 'splitter';
      if (r < 0.48) return 'shooter';
      return 'swarmer';
    }
    if (elapsed < 120) {
      if (r < 0.18) return 'tank';
      if (r < 0.36) return 'splitter';
      if (r < 0.54) return 'shooter';
      return 'swarmer';
    }
    // High intensity 2m+
    if (r < 0.22) return 'tank';
    if (r < 0.42) return 'splitter';
    if (r < 0.62) return 'shooter';
    return 'swarmer';
  }

  private pickOffscreenPosition(
    playerX: number,
    playerY: number,
    viewW: number,
    viewH: number,
    margin: number
  ): { x: number; y: number } {
    const halfW = viewW * 0.5 + margin;
    const halfH = viewH * 0.5 + margin;
    const side = Math.floor(Math.random() * 4);
    let x = playerX;
    let y = playerY;
    if (side === 0) {
      x = playerX + (Math.random() * 2 - 1) * halfW;
      y = playerY - halfH;
    } else if (side === 1) {
      x = playerX + (Math.random() * 2 - 1) * halfW;
      y = playerY + halfH;
    } else if (side === 2) {
      x = playerX - halfW;
      y = playerY + (Math.random() * 2 - 1) * halfH;
    } else {
      x = playerX + halfW;
      y = playerY + (Math.random() * 2 - 1) * halfH;
    }
    return clampToArena(x, y, 40);
  }
}

export function clampToArena(x: number, y: number, pad: number): { x: number; y: number } {
  return {
    x: Math.max(-WORLD_HALF_W + pad, Math.min(WORLD_HALF_W - pad, x)),
    y: Math.max(-WORLD_HALF_H + pad, Math.min(WORLD_HALF_H - pad, y))
  };
}
