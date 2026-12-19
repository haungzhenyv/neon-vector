import { LIMITS } from '../constants.ts';
import { WEAPONS } from '../data/weapons.ts';
import type {
  Enemy,
  EnemyProjectile,
  LaserBeam,
  LightningArc,
  OrbitalBlade,
  PlayerState,
  Projectile,
  WeaponId
} from '../types.ts';
import type { ParticleSystem } from './ParticleSystem.ts';

export interface WeaponCallbacks {
  onDamageEnemy: (enemy: Enemy, rawDamage: number, weaponId: WeaponId, isCrit: boolean, kbX: number, kbY: number) => void;
  onPlaySfx: (kind: 'pulse' | 'lightning' | 'nova' | 'missile' | 'laser') => void;
  onShake: (amount: number) => void;
}

export class WeaponSystem {
  projectiles: Projectile[] = [];
  orbitals: OrbitalBlade[] = [];
  lasers: LaserBeam[] = [];
  arcs: LightningArc[] = [];
  private orbitAngle = 0;
  private nextProjId = 1;

  reset(): void {
    this.projectiles.length = 0;
    this.orbitals.length = 0;
    this.lasers.length = 0;
    this.arcs.length = 0;
    this.orbitAngle = 0;
  }

  private getFireRateMult(player: PlayerState): number {
    const lv = player.passives.fireRate ?? 0;
    return 1 + lv * 0.14;
  }

  private getDamageMult(player: PlayerState): number {
    const lv = player.passives.damage ?? 0;
    return 1 + lv * 0.18;
  }

  private rollDamage(baseDamage: number, player: PlayerState): { value: number; isCrit: boolean } {
    const critLv = player.passives.crit ?? 0;
    const critChance = 0.05 + critLv * 0.1;
    const critMult = 1.6 + critLv * 0.25;
    const isCrit = Math.random() < critChance;
    const value = baseDamage * this.getDamageMult(player) * (isCrit ? critMult : 1);
    return { value, isCrit };
  }

  update(
    dt: number,
    player: PlayerState,
    enemies: Enemy[],
    enemyProjectiles: EnemyProjectile[],
    particles: ParticleSystem,
    cb: WeaponCallbacks
  ): void {
    const fireRateMult = this.getFireRateMult(player);

    // Trigger cooldown-based weapons
    const weaponIds = Object.keys(player.weapons) as WeaponId[];
    for (const id of weaponIds) {
      const lv = player.weapons[id];
      if (!lv) continue;
      if (id === 'orbit') {
        this.updateOrbitals(dt, player, lv, enemies, enemyProjectiles, particles, cb);
        continue;
      }

      const def = WEAPONS[id];
      const idx = Math.min(lv - 1, def.maxLevel - 1);
      const timer = (player.weaponTimers[id] ?? 0) - dt * fireRateMult;
      if (timer <= 0) {
        const fired = this.fireWeapon(id, idx, player, enemies, particles, cb);
        player.weaponTimers[id] = fired ? def.cooldowns[idx] : 0.12;
      } else {
        player.weaponTimers[id] = timer;
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.homing && enemies.length > 0) {
        const target = this.findNearestEnemy(p.x, p.y, enemies, 720, p.hitIds);
        if (target) {
          const desired = Math.atan2(target.y - p.y, target.x - p.x);
          let diff = desired - p.angle;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const turnRate = 6.2 * dt;
          p.angle += Math.max(-turnRate, Math.min(turnRate, diff));
          p.vx = Math.cos(p.angle) * p.speed;
          p.vy = Math.sin(p.angle) * p.speed;
        }
      }

      p.trail.push({ x: p.x, y: p.y });
      if (p.trail.length > (p.homing ? 9 : 4)) {
        p.trail.shift();
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      let removed = false;
      for (let j = 0; j < enemies.length; j++) {
        const e = enemies[j];
        if (e.hp <= 0 || p.hitIds.has(e.id)) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const hitR = e.radius + p.radius;
        if (dx * dx + dy * dy <= hitR * hitR) {
          p.hitIds.add(e.id);
          if (p.explodeRadius && p.explodeRadius > 0) {
            this.explodeMissile(p, enemies, player, particles, cb);
            this.projectiles.splice(i, 1);
            removed = true;
            break;
          }

          const { value, isCrit } = this.rollDamage(p.damage, player);
          const norm = Math.hypot(p.vx, p.vy) || 1;
          cb.onDamageEnemy(e, value, p.weaponId, isCrit, (p.vx / norm) * 140, (p.vy / norm) * 140);
          particles.spark(p.x, p.y, isCrit ? '#ffee00' : p.color, 3);

          if (p.pierce > 0) {
            p.pierce--;
          } else {
            this.projectiles.splice(i, 1);
            removed = true;
            break;
          }
        }
      }
      if (removed) continue;
    }

    // Fade laser beams
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      this.lasers[i].life -= dt;
      if (this.lasers[i].life <= 0) this.lasers.splice(i, 1);
    }

    // Fade lightning arcs
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      this.arcs[i].life -= dt;
      if (this.arcs[i].life <= 0) this.arcs.splice(i, 1);
    }
  }

  private explodeMissile(
    p: Projectile,
    enemies: Enemy[],
    player: PlayerState,
    particles: ParticleSystem,
    cb: WeaponCallbacks
  ): void {
    const r = p.explodeRadius ?? 72;
    particles.spawnRing(p.x, p.y, r, p.color, 0.28, 3.5);
    particles.burst(p.x, p.y, p.color, 10, 70, 230, 2.2, 4.8, 'shard');
    cb.onShake(3.2);

    const rSq = r * r;
    for (const e of enemies) {
      if (e.hp <= 0) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const dSq = dx * dx + dy * dy;
      if (dSq <= rSq + e.radius * e.radius) {
        const dist = Math.sqrt(dSq) || 1;
        const { value, isCrit } = this.rollDamage(p.damage, player);
        cb.onDamageEnemy(e, value, 'missile', isCrit, (dx / dist) * 260, (dy / dist) * 260);
      }
    }
  }

  private fireWeapon(
    id: WeaponId,
    idx: number,
    player: PlayerState,
    enemies: Enemy[],
    particles: ParticleSystem,
    cb: WeaponCallbacks
  ): boolean {
    const def = WEAPONS[id];

    if (id === 'pulse') {
      const target = this.findNearestEnemy(player.x, player.y, enemies, def.ranges[idx]);
      if (!target && enemies.length === 0) return false;
      const baseAngle = target
        ? Math.atan2(target.y - player.y, target.x - player.x)
        : player.angle;
      const count = def.counts[idx];
      const spread = count === 1 ? 0 : 0.14;
      const speed = def.speeds[idx];
      for (let k = 0; k < count; k++) {
        if (this.projectiles.length >= LIMITS.maxProjectiles) break;
        const offset = (k - (count - 1) / 2) * spread;
        const ang = baseAngle + offset;
        this.projectiles.push({
          id: this.nextProjId++,
          weaponId: 'pulse',
          x: player.x + Math.cos(ang) * 16,
          y: player.y + Math.sin(ang) * 16,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          speed,
          radius: 5.5,
          damage: def.damages[idx],
          color: def.color,
          life: 1.15,
          maxLife: 1.15,
          pierce: def.pierces[idx],
          hitIds: new Set(),
          angle: ang,
          trail: []
        });
      }
      cb.onPlaySfx('pulse');
      return true;
    }

    if (id === 'lightning') {
      const first = this.findNearestEnemy(player.x, player.y, enemies, def.ranges[idx]);
      if (!first) return false;
      const maxJumps = def.counts[idx];
      const jumpRange = def.speeds[idx];
      const hitSet = new Set<number>();
      let currX = player.x;
      let currY = player.y;
      let target: Enemy | null = first;

      for (let j = 0; j < maxJumps && target; j++) {
        hitSet.add(target.id);
        const points = this.buildLightningPoints(currX, currY, target.x, target.y);
        this.arcs.push({
          points,
          color: def.color,
          life: 0.22,
          maxLife: 0.22
        });
        const { value, isCrit } = this.rollDamage(def.damages[idx], player);
        cb.onDamageEnemy(target, value, 'lightning', isCrit, 0, 0);
        particles.spark(target.x, target.y, def.color, 5);

        currX = target.x;
        currY = target.y;
        target = this.findNearestEnemy(currX, currY, enemies, jumpRange, hitSet);
      }
      cb.onPlaySfx('lightning');
      return true;
    }

    if (id === 'nova') {
      const radius = def.ranges[idx];
      particles.spawnRing(player.x, player.y, radius, def.color, 0.36, 5);
      particles.spawnRing(player.x, player.y, radius * 0.72, '#ffffff', 0.25, 2.5);
      const kb = def.speeds[idx];
      const rSq = radius * radius;
      for (const e of enemies) {
        if (e.hp <= 0) continue;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const dSq = dx * dx + dy * dy;
        if (dSq <= rSq + e.radius * e.radius) {
          const dist = Math.sqrt(dSq) || 1;
          const { value, isCrit } = this.rollDamage(def.damages[idx], player);
          cb.onDamageEnemy(e, value, 'nova', isCrit, (dx / dist) * kb, (dy / dist) * kb);
        }
      }
      cb.onShake(4.2);
      cb.onPlaySfx('nova');
      return true;
    }

    if (id === 'missile') {
      if (enemies.length === 0) return false;
      const count = def.counts[idx];
      const speed = def.speeds[idx];
      const target = this.findNearestEnemy(player.x, player.y, enemies, 800);
      const baseAngle = target
        ? Math.atan2(target.y - player.y, target.x - player.x)
        : player.angle;
      for (let k = 0; k < count; k++) {
        if (this.projectiles.length >= LIMITS.maxProjectiles) break;
        const ang = baseAngle + (k - (count - 1) / 2) * 0.55 + (Math.random() - 0.5) * 0.18;
        this.projectiles.push({
          id: this.nextProjId++,
          weaponId: 'missile',
          x: player.x + Math.cos(ang) * 14,
          y: player.y + Math.sin(ang) * 14,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed,
          speed,
          radius: 7,
          damage: def.damages[idx],
          color: def.color,
          life: 2.3,
          maxLife: 2.3,
          pierce: 0,
          hitIds: new Set(),
          homing: true,
          explodeRadius: def.ranges[idx],
          angle: ang,
          trail: []
        });
      }
      cb.onPlaySfx('missile');
      return true;
    }

    if (id === 'laser') {
      const target = this.findNearestEnemy(player.x, player.y, enemies, def.ranges[idx]);
      if (!target) return false;
      const count = def.counts[idx];
      const length = def.ranges[idx];
      const width = def.speeds[idx];
      const baseAngle = Math.atan2(target.y - player.y, target.x - player.x);
      for (let k = 0; k < count; k++) {
        const ang = baseAngle + (k === 0 ? 0 : (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 5));
        const x1 = player.x + Math.cos(ang) * 14;
        const y1 = player.y + Math.sin(ang) * 14;
        const x2 = x1 + Math.cos(ang) * length;
        const y2 = y1 + Math.sin(ang) * length;

        this.lasers.push({
          x1,
          y1,
          x2,
          y2,
          width,
          color: def.color,
          life: 0.24,
          maxLife: 0.24
        });

        for (const e of enemies) {
          if (e.hp <= 0) continue;
          const dist = pointToSegmentDistance(e.x, e.y, x1, y1, x2, y2);
          if (dist <= e.radius + width * 0.65) {
            const { value, isCrit } = this.rollDamage(def.damages[idx], player);
            cb.onDamageEnemy(e, value, 'laser', isCrit, Math.cos(ang) * 110, Math.sin(ang) * 110);
            particles.spark(e.x, e.y, def.color, 4);
          }
        }
      }
      cb.onShake(3.6);
      cb.onPlaySfx('laser');
      return true;
    }

    return false;
  }

  private updateOrbitals(
    dt: number,
    player: PlayerState,
    level: number,
    enemies: Enemy[],
    enemyProjectiles: EnemyProjectile[],
    particles: ParticleSystem,
    cb: WeaponCallbacks
  ): void {
    const def = WEAPONS.orbit;
    const idx = Math.min(level - 1, def.maxLevel - 1);
    const count = def.counts[idx];
    const dist = def.ranges[idx];
    const rotSpeed = def.speeds[idx] * (1 + (player.passives.fireRate ?? 0) * 0.08);
    const hitCd = def.cooldowns[idx];

    while (this.orbitals.length < count) {
      this.orbitals.push({
        angle: 0,
        dist,
        radius: 13,
        hitCooldowns: new Map()
      });
    }
    if (this.orbitals.length > count) {
      this.orbitals.length = count;
    }

    this.orbitAngle += rotSpeed * dt;
    const canSliceBullets = level >= 3;

    for (let i = 0; i < this.orbitals.length; i++) {
      const blade = this.orbitals[i];
      blade.dist = dist;
      blade.angle = this.orbitAngle + (i / this.orbitals.length) * Math.PI * 2;
      const bx = player.x + Math.cos(blade.angle) * blade.dist;
      const by = player.y + Math.sin(blade.angle) * blade.dist;

      for (const [id, t] of blade.hitCooldowns.entries()) {
        if (t - dt <= 0) blade.hitCooldowns.delete(id);
        else blade.hitCooldowns.set(id, t - dt);
      }

      for (const e of enemies) {
        if (e.hp <= 0 || blade.hitCooldowns.has(e.id)) continue;
        const dx = e.x - bx;
        const dy = e.y - by;
        const r = e.radius + blade.radius;
        if (dx * dx + dy * dy <= r * r) {
          blade.hitCooldowns.set(e.id, hitCd);
          const { value, isCrit } = this.rollDamage(def.damages[idx], player);
          const d = Math.hypot(dx, dy) || 1;
          cb.onDamageEnemy(e, value, 'orbit', isCrit, (dx / d) * 200, (dy / d) * 200);
          particles.spark(bx, by, def.color, 3);
        }
      }

      if (canSliceBullets) {
        for (let b = enemyProjectiles.length - 1; b >= 0; b--) {
          const ep = enemyProjectiles[b];
          const dx = ep.x - bx;
          const dy = ep.y - by;
          const r = ep.radius + blade.radius + 4;
          if (dx * dx + dy * dy <= r * r) {
            particles.spark(ep.x, ep.y, def.color, 3);
            enemyProjectiles.splice(b, 1);
          }
        }
      }
    }
  }

  private buildLightningPoints(x1: number, y1: number, x2: number, y2: number): Array<{ x: number; y: number }> {
    const pts: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
    const segments = 5;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const jitter = (Math.random() - 0.5) * 28;
      pts.push({
        x: x1 + dx * t + nx * jitter,
        y: y1 + dy * t + ny * jitter
      });
    }
    pts.push({ x: x2, y: y2 });
    return pts;
  }

  private findNearestEnemy(
    x: number,
    y: number,
    enemies: Enemy[],
    maxRange: number,
    exclude?: Set<number>
  ): Enemy | null {
    let best: Enemy | null = null;
    let bestSq = maxRange * maxRange;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.hp <= 0) continue;
      if (exclude && exclude.has(e.id)) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = e;
      }
    }
    return best;
  }
}

function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const wx = px - x1;
  const wy = py - y1;
  const lenSq = vx * vx + vy * vy || 1;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const cx = x1 + t * vx;
  const cy = y1 + t * vy;
  return Math.hypot(px - cx, py - cy);
}
