import { SoundEngine } from '../audio/SoundEngine.ts';
import { InputManager } from '../input/InputManager.ts';
import {
  COLORS,
  DASH_CONFIG,
  LIMITS,
  STANDARD_VICTORY_TIME,
  WORLD_HALF_H,
  WORLD_HALF_W
} from './constants.ts';
import { BOSS_DEFS, BOSS_ORDER, ENEMY_ARCHETYPES } from './data/enemies.ts';
import { PASSIVE_ORDER, PASSIVES } from './data/upgrades.ts';
import { WEAPON_ORDER, WEAPONS } from './data/weapons.ts';
import { Renderer } from './Renderer.ts';
import { ParticleSystem } from './systems/ParticleSystem.ts';
import { loadSaveData, persistSaveData } from './systems/Storage.ts';
import { clampToArena, WaveSpawner } from './systems/WaveSpawner.ts';
import { WeaponSystem } from './systems/WeaponSystem.ts';
import type {
  BossHazardZone,
  BossLaser,
  BossVariant,
  Enemy,
  EnemyKind,
  EnemyProjectile,
  GameMode,
  GamePhase,
  HudSnapshot,
  PassiveId,
  Pickup,
  PickupKind,
  PlayerState,
  RunStats,
  SaveData,
  UpgradeChoice,
  WeaponId
} from './types.ts';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onLevelUpChoices: (choices: UpgradeChoice[], rerolls: number) => void;
  onPhaseChange: (phase: GamePhase) => void;
  onBanner: (text: string, tone: 'danger' | 'info' | 'gold') => void;
  onEndSummary: (stats: RunStats, mode: GameMode, victory: boolean) => void;
  onFirstTouch: () => void;
}

export class GameEngine {
  private renderer: Renderer;
  private input: InputManager;
  private sound = new SoundEngine();
  private particles = new ParticleSystem();
  private weapons = new WeaponSystem();
  private spawner = new WaveSpawner();
  private callbacks: EngineCallbacks;

  private width = 390;
  private height = 844;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private hudAccum = 0;
  private animTime = 0;
  private hitStopTimer = 0;
  private shakeMag = 0;
  private camX = 0;
  private camY = 0;

  private nextEnemyId = 1;
  private nextEnemyProjId = 1;
  private nextPickupId = 1;
  private nextLaserId = 1;
  private nextHazardId = 1;

  phase: GamePhase = 'start';
  mode: GameMode = 'standard';
  save: SaveData;
  player: PlayerState;
  enemies: Enemy[] = [];
  enemyProjectiles: EnemyProjectile[] = [];
  bossLasers: BossLaser[] = [];
  bossHazards: BossHazardZone[] = [];
  pickups: Pickup[] = [];
  currentChoices: UpgradeChoice[] = [];
  private pendingLevelUps = 0;
  private afterimageTimer = 0;
  stats: RunStats;
  private victoryAchievedThisRun = false;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
    this.renderer = new Renderer(canvas);
    this.input = new InputManager(canvas);
    this.save = loadSaveData();
    this.sound.setMuted(this.save.muted);
    this.sound.setHaptics(this.save.haptics);

    this.player = this.createInitialPlayer();
    this.stats = this.createInitialStats();

    this.input.setCallbacks({
      onPauseToggle: () => {
        if (this.phase === 'playing') this.pause();
        else if (this.phase === 'paused') this.resume();
      },
      onLevelPick: (idx) => {
        if (this.phase === 'levelup' && idx < this.currentChoices.length) {
          this.selectUpgrade(idx);
        }
      },
      onFirstTouch: () => {
        this.sound.unlock();
        this.callbacks.onFirstTouch();
      }
    });

    this.seedAttractScene();
    this.resize(window.innerWidth, window.innerHeight);
  }

  private createInitialPlayer(): PlayerState {
    return {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      bank: 0,
      radius: 14,
      hp: 100,
      maxHp: 100,
      regenPerSec: 0,
      xp: 0,
      xpToNext: 14,
      level: 1,
      baseSpeed: 232,
      invulnTimer: 0.4,
      hitFlash: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: DASH_CONFIG.baseCooldown,
      dashDirX: 0,
      dashDirY: -1,
      weapons: { pulse: 1 },
      passives: {},
      weaponTimers: { pulse: 0.1 },
      rerolls: 2,
      shieldPhase: 0
    };
  }

  private createInitialStats(): RunStats {
    return {
      time: 0,
      kills: 0,
      score: 0,
      level: 1,
      bossesDefeated: 0,
      damageByWeapon: {
        pulse: 0,
        orbit: 0,
        lightning: 0,
        nova: 0,
        missile: 0,
        laser: 0
      },
      newRecord: false
    };
  }

  private seedAttractScene(): void {
    this.enemies.length = 0;
    this.pickups.length = 0;
    this.enemyProjectiles.length = 0;
    this.bossLasers.length = 0;
    this.bossHazards.length = 0;
    this.weapons.reset();
    this.particles.clear();
    // Showcase a floating volumetric Boss alongside escort drones on the title screen
    this.spawnEnemy('boss', 0, -175, 0, true, 'overlord', 1);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const d = 175 + Math.random() * 130;
      const kinds: EnemyKind[] = ['swarmer', 'splitter', 'tank', 'shooter'];
      const kind = kinds[i % kinds.length];
      this.spawnEnemy(kind, Math.cos(a) * d, Math.sin(a) * d, 0, false);
    }
  }

  resize(width: number, height: number): void {
    this.width = Math.max(240, width);
    this.height = Math.max(320, height);
    this.renderer.resize(this.width, this.height);
  }

  startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      this.step(dt);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  setMode(mode: GameMode): void {
    this.mode = mode;
  }

  startGame(mode?: GameMode): void {
    this.sound.unlock();
    this.sound.playClick();
    if (mode) this.mode = mode;

    this.player = this.createInitialPlayer();
    this.stats = this.createInitialStats();
    this.enemies.length = 0;
    this.enemyProjectiles.length = 0;
    this.bossLasers.length = 0;
    this.bossHazards.length = 0;
    this.pickups.length = 0;
    this.weapons.reset();
    this.particles.clear();
    this.spawner.reset(this.mode);
    this.input.resetJoystick();
    this.pendingLevelUps = 0;
    this.victoryAchievedThisRun = false;
    this.camX = 0;
    this.camY = 0;
    this.shakeMag = 0;
    this.hitStopTimer = 0;

    // Seed initial nearby enemies so action starts within 1 second
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.random() * 0.3;
      const dist = 260 + Math.random() * 90;
      this.spawnEnemy('swarmer', Math.cos(a) * dist, Math.sin(a) * dist, 0, false);
    }

    this.phase = 'playing';
    this.sound.setMusicActive(true);
    this.callbacks.onPhaseChange('playing');
    this.emitHud();
  }

  continueEndless(): void {
    this.sound.unlock();
    this.sound.playClick();
    this.mode = 'endless';
    this.player.invulnTimer = 1.2;
    this.phase = 'playing';
    this.sound.setMusicActive(true);
    this.callbacks.onPhaseChange('playing');
    this.callbacks.onBanner('已进入无尽模式 · 极限挑战!', 'info');
    this.emitHud();
  }

  pause(): void {
    if (this.phase !== 'playing') return;
    this.sound.playClick();
    this.phase = 'paused';
    this.sound.setMusicActive(false);
    this.input.resetJoystick();
    this.callbacks.onPhaseChange('paused');
    this.emitHud();
  }

  resume(): void {
    if (this.phase !== 'paused') return;
    this.sound.unlock();
    this.sound.playClick();
    this.phase = 'playing';
    this.sound.setMusicActive(true);
    this.callbacks.onPhaseChange('playing');
    this.emitHud();
  }

  goHome(): void {
    this.sound.playClick();
    this.phase = 'start';
    this.sound.setMusicActive(false);
    this.input.resetJoystick();
    this.player = this.createInitialPlayer();
    this.seedAttractScene();
    this.callbacks.onPhaseChange('start');
    this.emitHud();
  }

  triggerDash(): void {
    this.sound.unlock();
    this.input.triggerDash();
  }

  toggleMute(): boolean {
    this.sound.unlock();
    const next = !this.save.muted;
    this.save.muted = next;
    this.sound.setMuted(next);
    persistSaveData(this.save);
    if (!next) this.sound.playClick();
    this.emitHud();
    return next;
  }

  toggleHaptics(): boolean {
    const next = !this.save.haptics;
    this.save.haptics = next;
    this.sound.setHaptics(next);
    persistSaveData(this.save);
    if (next) this.sound.vibrate(20);
    this.emitHud();
    return next;
  }

  rerollUpgrades(): void {
    if (this.phase !== 'levelup' || this.player.rerolls <= 0) return;
    this.sound.playClick();
    this.player.rerolls--;
    this.currentChoices = this.generateUpgradeChoices();
    this.callbacks.onLevelUpChoices(this.currentChoices, this.player.rerolls);
    this.emitHud();
  }

  selectUpgrade(index: number): void {
    if (this.phase !== 'levelup') return;
    const choice = this.currentChoices[index];
    if (!choice) return;
    this.sound.playClick();

    if (choice.kind === 'weapon') {
      const id = choice.id as WeaponId;
      this.player.weapons[id] = (this.player.weapons[id] ?? 0) + 1;
      if (id !== 'orbit' && this.player.weaponTimers[id] === undefined) {
        this.player.weaponTimers[id] = 0.08;
      }
    } else if (choice.kind === 'passive') {
      const id = choice.id as PassiveId;
      const lv = (this.player.passives[id] ?? 0) + 1;
      this.player.passives[id] = lv;
      if (id === 'armor') {
        this.player.maxHp += 25;
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + (lv === 5 ? 30 : 25));
        this.player.regenPerSec = lv * 1.2;
      } else if (id === 'speed') {
        const reduction = Math.min(0.55, 1 - Math.pow(0.85, lv));
        this.player.dashMaxCooldown = DASH_CONFIG.baseCooldown * (1 - reduction);
      }
    } else if (choice.id === 'bonus_heal') {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + Math.round(this.player.maxHp * 0.45));
      this.particles.spawnText(this.player.x, this.player.y - 18, '+HP', COLORS.heal, 18, 0.8);
    } else if (choice.id === 'bonus_score') {
      this.stats.score += 450;
      this.particles.spawnText(this.player.x, this.player.y - 18, '+450', COLORS.crit, 18, 0.8);
    }

    this.particles.spawnRing(this.player.x, this.player.y, 110, choice.color, 0.34, 4);

    if (this.pendingLevelUps > 0) {
      this.pendingLevelUps--;
      this.currentChoices = this.generateUpgradeChoices();
      this.callbacks.onLevelUpChoices(this.currentChoices, this.player.rerolls);
      this.emitHud();
      return;
    }

    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.6);
    this.phase = 'playing';
    this.sound.setMusicActive(true);
    this.callbacks.onPhaseChange('playing');
    this.emitHud();
  }

  private generateUpgradeChoices(): UpgradeChoice[] {
    const pool: UpgradeChoice[] = [];

    for (const id of WEAPON_ORDER) {
      const def = WEAPONS[id];
      const curr = this.player.weapons[id] ?? 0;
      if (curr >= def.maxLevel) continue;
      pool.push({
        kind: 'weapon',
        id,
        title: def.name,
        subtitle: curr === 0 ? '新武器' : `LV.${curr} → LV.${curr + 1}`,
        description: def.levelDescs[curr],
        icon: def.icon,
        color: def.color,
        currentLevel: curr,
        nextLevel: curr + 1,
        maxLevel: def.maxLevel,
        isNew: curr === 0
      });
    }

    for (const id of PASSIVE_ORDER) {
      const def = PASSIVES[id];
      const curr = this.player.passives[id] ?? 0;
      if (curr >= def.maxLevel) continue;
      pool.push({
        kind: 'passive',
        id,
        title: def.name,
        subtitle: curr === 0 ? '新模块' : `LV.${curr} → LV.${curr + 1}`,
        description: def.levelDescs[curr],
        icon: def.icon,
        color: def.color,
        currentLevel: curr,
        nextLevel: curr + 1,
        maxLevel: def.maxLevel,
        isNew: curr === 0
      });
    }

    // Shuffle with slight preference for upgrading owned weapons
    const weighted = pool.map((item) => ({
      item,
      weight:
        Math.random() +
        (item.kind === 'weapon' && !item.isNew ? 0.25 : 0) +
        (item.kind === 'weapon' && Object.keys(this.player.weapons).length < 3 && item.isNew ? 0.2 : 0)
    }));
    weighted.sort((a, b) => b.weight - a.weight);

    const chosen = weighted.slice(0, 3).map((w) => w.item);
    while (chosen.length < 3) {
      if (chosen.length === 0 || this.player.hp < this.player.maxHp) {
        chosen.push({
          kind: 'bonus',
          id: 'bonus_heal',
          title: '纳米修复',
          subtitle: '紧急补给',
          description: '立即恢复 45% 最大生命值',
          icon: '✚',
          color: COLORS.heal,
          currentLevel: 0,
          nextLevel: 1,
          maxLevel: 1,
          isNew: false
        });
      } else {
        chosen.push({
          kind: 'bonus',
          id: 'bonus_score',
          title: '能量超载',
          subtitle: '分数奖励',
          description: '立即获得 +450 战斗积分',
          icon: '★',
          color: COLORS.crit,
          currentLevel: 0,
          nextLevel: 1,
          maxLevel: 1,
          isNew: false
        });
      }
    }

    return chosen;
  }

  private step(dt: number): void {
    this.animTime += dt;

    if (this.phase === 'start') {
      this.stepAttract(dt);
      this.renderFrame();
      return;
    }

    if (this.phase === 'playing') {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer -= dt;
      } else {
        this.updatePlaying(dt);
      }
      this.hudAccum += dt;
      if (this.hudAccum >= 0.08) {
        this.hudAccum = 0;
        this.emitHud();
      }
    } else if (this.phase === 'gameover' || this.phase === 'victory') {
      this.particles.update(dt * 0.5);
      this.shakeMag *= Math.pow(0.05, dt);
    }

    this.renderFrame();
  }

  private stepAttract(dt: number): void {
    const t = this.animTime;
    const prevAngle = this.player.angle;
    this.player.x = Math.cos(t * 0.55) * 62;
    this.player.y = Math.sin(t * 0.55) * 42 + 45;
    this.player.angle = Math.atan2(
      Math.cos(t * 0.55) * 42 * 0.55,
      -Math.sin(t * 0.55) * 62 * 0.55
    );
    const angleDelta = normalizeAngle(this.player.angle - prevAngle);
    const targetBank = Math.max(-1, Math.min(1, angleDelta * 14));
    this.player.bank += (targetBank - this.player.bank) * Math.min(1, dt * 8);

    this.camX += (0 - this.camX) * dt * 3;
    this.camY += (-20 - this.camY) * dt * 3;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      e.angle += e.rotSpeed * dt;
      if (e.kind === 'boss') {
        e.x = Math.sin(t * 0.45) * 95;
        e.y = -185 + Math.cos(t * 0.9) * 14;
        e.aimAngle = Math.atan2(this.player.y - e.y, this.player.x - e.x);
      } else {
        const orbitA = Math.atan2(e.y, e.x) + dt * (0.3 + (i % 3) * 0.08);
        const r = 175 + (i % 4) * 38;
        const nx = Math.cos(orbitA) * r;
        const ny = Math.sin(orbitA) * r;
        e.aimAngle = Math.atan2(ny - e.y, nx - e.x);
        e.x = nx;
        e.y = ny;
      }
    }
    this.particles.update(dt);
  }

  private updatePlaying(dt: number): void {
    const p = this.player;
    this.stats.time += dt;

    // Gentle HP regeneration from Nano Armor
    if (p.regenPerSec > 0 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + p.regenPerSec * dt);
    }

    // Cooldowns & timers
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);

    // Move vector & Dash trigger
    const move = this.input.getMoveVector();
    const speedMult = 1 + (p.passives.speed ?? 0) * 0.12;
    const moveSpeed = p.baseSpeed * speedMult;

    if (this.input.consumeDash() && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      const mag = Math.hypot(move.x, move.y);
      p.dashDirX = mag > 0.1 ? move.x / mag : Math.cos(p.angle);
      p.dashDirY = mag > 0.1 ? move.y / mag : Math.sin(p.angle);
      p.dashTimer = DASH_CONFIG.duration;
      p.dashCooldown = p.dashMaxCooldown;
      p.invulnTimer = Math.max(p.invulnTimer, DASH_CONFIG.duration + 0.12);
      this.particles.spawnRing(p.x, p.y, 78, COLORS.player, 0.28, 4);
      this.sound.playDash();

      // Dash launch knockback
      for (const e of this.enemies) {
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d <= DASH_CONFIG.knockbackRadius) {
          const factor = 1 / Math.max(0.8, e.mass * 0.5);
          e.vx += (dx / d) * DASH_CONFIG.knockbackForce * factor;
          e.vy += (dy / d) * DASH_CONFIG.knockbackForce * factor;
        }
      }
    }

    let targetBank = 0;
    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDirX * moveSpeed * DASH_CONFIG.speedMultiplier;
      p.vy = p.dashDirY * moveSpeed * DASH_CONFIG.speedMultiplier;
      p.angle = Math.atan2(p.dashDirY, p.dashDirX);
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.032;
        this.particles.spawnAfterimage(p.x, p.y, p.angle, COLORS.player);
      }
    } else {
      p.vx = move.x * moveSpeed;
      p.vy = move.y * moveSpeed;
      const mag = Math.hypot(move.x, move.y);
      if (mag > 0.1) {
        const desiredAngle = Math.atan2(move.y, move.x);
        const diff = normalizeAngle(desiredAngle - p.angle);
        targetBank = Math.max(-1, Math.min(1, diff * 1.9));
        p.angle = normalizeAngle(p.angle + diff * Math.min(1, dt * 15));
      }
    }
    p.bank += (targetBank - p.bank) * Math.min(1, dt * 10);

    const clampedPos = clampToArena(p.x + p.vx * dt, p.y + p.vy * dt, p.radius + 10);
    p.x = clampedPos.x;
    p.y = clampedPos.y;

    // Smooth camera follow
    const camLerp = 1 - Math.exp(-9 * dt);
    this.camX += (p.x - this.camX) * camLerp;
    this.camY += (p.y - this.camY) * camLerp;
    this.shakeMag *= Math.pow(0.015, dt);

    // Spawn waves
    this.spawner.update(
      dt,
      this.stats.time,
      this.mode,
      this.enemies,
      p.x,
      p.y,
      this.width,
      this.height,
      (kind, x, y, elapsed, isElite, bossVariant, bossTier) =>
        this.spawnEnemy(kind, x, y, elapsed, isElite, bossVariant, bossTier),
      (variant, tier) => {
        const def = BOSS_DEFS[variant];
        const suffix = tier > 1 ? ` MK.${toRoman(tier)}` : '';
        this.sound.playBossWarn();
        this.callbacks.onBanner(`警告: ${def.name}${suffix} 来袭!`, 'danger');
      }
    );

    // Weapons
    this.weapons.update(dt, p, this.enemies, this.enemyProjectiles, this.particles, {
      onDamageEnemy: (e, raw, wId, isCrit, kbX, kbY) => this.damageEnemy(e, raw, wId, isCrit, kbX, kbY),
      onPlaySfx: (kind) => {
        if (kind === 'pulse') this.sound.playPulse();
        else if (kind === 'lightning') this.sound.playLightning();
        else if (kind === 'nova') this.sound.playNova();
        else if (kind === 'missile') this.sound.playMissile();
        else if (kind === 'laser') this.sound.playLaser();
      },
      onShake: (amt) => this.addShake(amt)
    });

    // Update enemies
    this.updateEnemies(dt);
    this.updateBossLasers(dt);
    this.updateBossHazards(dt);
    this.updateEnemyProjectiles(dt);
    this.updatePickups(dt);
    this.particles.update(dt);

    // Standard mode victory check (defeat all 4 Bosses or survive 3:00 with no Boss left)
    if (
      this.mode === 'standard' &&
      !this.victoryAchievedThisRun &&
      !this.enemies.some((e) => e.kind === 'boss') &&
      ((this.stats.time >= 160 && this.stats.bossesDefeated >= 4) ||
        this.stats.time >= STANDARD_VICTORY_TIME)
    ) {
      this.finishRun(true);
    }
  }

  private spawnEnemy(
    kind: EnemyKind,
    x: number,
    y: number,
    elapsed: number,
    isElite = false,
    bossVariant?: BossVariant,
    bossTier = 1
  ): void {
    const minutes = elapsed / 60;
    const speedScale = 1 + Math.min(0.45, minutes * 0.08);

    if (kind === 'boss') {
      const variant: BossVariant = bossVariant ?? BOSS_ORDER[this.spawner.bossIndex % BOSS_ORDER.length];
      const def = BOSS_DEFS[variant];
      const tierScale = 1 + (bossTier - 1) * 0.65;
      const hpScale = (1 + minutes * 0.28) * tierScale;
      const clamped = clampToArena(x, y, def.radius + 20);
      const suffix = bossTier > 1 ? ` MK.${toRoman(bossTier)}` : '';
      const bossHp = Math.round(def.baseHp * hpScale);

      const boss: Enemy = {
        id: this.nextEnemyId++,
        kind: 'boss',
        x: clamped.x,
        y: clamped.y,
        vx: 0,
        vy: 0,
        radius: def.radius,
        hp: bossHp,
        maxHp: bossHp,
        speed: def.speed * (1 + Math.min(0.25, (bossTier - 1) * 0.06)),
        damage: Math.round(def.damage * (1 + minutes * 0.1 + (bossTier - 1) * 0.18)),
        xpValue: def.xpValue,
        scoreValue: Math.round(def.scoreValue * tierScale),
        color: def.color,
        angle: 0,
        aimAngle: Math.atan2(this.player.y - clamped.y, this.player.x - clamped.x),
        rotSpeed: variant === 'overlord' ? 1.4 : variant === 'dreadnought' ? 0.35 : 0.75,
        hitFlash: 0,
        slowTimer: 0,
        shootTimer: 2,
        chargeTimer: 0,
        bossPatternTimer: 2.2,
        bossDashTimer: 0,
        bossDashDirX: 0,
        bossDashDirY: 0,
        bossChargeTelegraph: 0,
        bossPatternIndex: 0,
        bossVariant: variant,
        bossName: `${def.name}${suffix}`,
        bossSubtitle: def.subtitle,
        bossPhase: 1,
        bossSlamTelegraph: 0,
        bossSlamRadius: 175,
        bossTeleportTimer: 0,
        bossTeleportX: clamped.x,
        bossTeleportY: clamped.y,
        mass: def.mass,
        isElite: true
      };
      this.enemies.push(boss);
      return;
    }

    const base = ENEMY_ARCHETYPES[kind];
    const hpScale = (1 + minutes * 0.34) * (isElite ? 2.15 : 1);
    const clamped = clampToArena(x, y, base.radius + 16);

    const enemy: Enemy = {
      id: this.nextEnemyId++,
      kind,
      x: clamped.x,
      y: clamped.y,
      vx: 0,
      vy: 0,
      radius: isElite ? base.radius * 1.24 : base.radius,
      hp: Math.round(base.hp * hpScale),
      maxHp: Math.round(base.hp * hpScale),
      speed: base.speed * speedScale,
      damage: Math.round(base.damage * (1 + minutes * 0.14)),
      xpValue: isElite ? base.xpValue * 3 : base.xpValue,
      scoreValue: isElite ? base.scoreValue * 3 : base.scoreValue,
      color: base.color,
      angle: Math.random() * Math.PI * 2,
      aimAngle: Math.atan2(this.player.y - clamped.y, this.player.x - clamped.x),
      rotSpeed: base.rotSpeed,
      hitFlash: 0,
      slowTimer: 0,
      shootTimer: 1.6 + Math.random() * 1.6,
      chargeTimer: 0,
      bossPatternTimer: 2.8,
      bossDashTimer: 0,
      bossDashDirX: 0,
      bossDashDirY: 0,
      bossChargeTelegraph: 0,
      bossPatternIndex: 0,
      mass: isElite ? base.mass * 1.5 : base.mass,
      isElite
    };
    this.enemies.push(enemy);
  }

  private damageEnemy(
    e: Enemy,
    rawDamage: number,
    weaponId: WeaponId,
    isCrit: boolean,
    kbX: number,
    kbY: number
  ): void {
    if (e.hp <= 0) return;
    const dmg = Math.max(1, Math.round(rawDamage));
    e.hp -= dmg;
    e.hitFlash = 0.09;
    this.stats.damageByWeapon[weaponId] += dmg;

    const kbFactor = 1 / Math.max(1, e.mass);
    e.vx += kbX * kbFactor;
    e.vy += kbY * kbFactor;

    if (isCrit || e.kind === 'boss' || dmg >= 35) {
      this.particles.spawnText(
        e.x,
        e.y - e.radius * 0.6,
        isCrit ? `${dmg}!` : `${dmg}`,
        isCrit ? COLORS.crit : '#f8fafc',
        isCrit ? 17 : 13,
        0.52
      );
    }

    if (e.hp <= 0) {
      this.killEnemy(e);
    }
  }

  private killEnemy(e: Enemy): void {
    this.stats.kills++;
    this.stats.score += e.scoreValue;

    const isBig = e.kind === 'boss' || e.kind === 'tank' || e.isElite;
    this.sound.playKill(isBig);
    this.particles.burst(e.x, e.y, e.color, e.kind === 'boss' ? 32 : isBig ? 14 : 7, 70, e.kind === 'boss' ? 360 : 220, 2.5, e.kind === 'boss' ? 8 : 5);
    this.particles.spawnRing(e.x, e.y, e.radius * (e.kind === 'boss' ? 3.5 : 1.9), e.color, e.kind === 'boss' ? 0.55 : 0.25, e.kind === 'boss' ? 6 : 2.5);

    if (e.kind === 'boss') {
      // Clear any active beams owned by this defeated Boss
      for (let i = this.bossLasers.length - 1; i >= 0; i--) {
        if (this.bossLasers[i].ownerId === e.id) {
          this.bossLasers.splice(i, 1);
        }
      }
      this.stats.bossesDefeated++;
      this.player.rerolls++;
      this.hitStopTimer = 0.05;
      this.addShake(15);
      this.sound.vibrate([50, 30, 80]);
      // Massive drop reward
      this.spawnPickup('chest', e.x, e.y, 18);
      this.spawnPickup('heal', e.x + 28, e.y - 16, 40);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        this.spawnPickup('xp', e.x + Math.cos(a) * 34, e.y + Math.sin(a) * 34, 4);
      }
      this.callbacks.onBanner(`${e.bossName ?? 'BOSS'} 已击破! 刷新次数 +1`, 'gold');
    } else if (e.kind === 'splitter') {
      // Split into 2 mini fast shards
      for (let s = 0; s < 2; s++) {
        const a = Math.random() * Math.PI * 2;
        this.spawnEnemy('mini', e.x + Math.cos(a) * 14, e.y + Math.sin(a) * 14, this.stats.time, false);
      }
      this.spawnPickup('xp', e.x, e.y, e.xpValue);
    } else {
      if (e.isElite) {
        this.hitStopTimer = 0.025;
        this.addShake(5);
      }
      this.spawnPickup('xp', e.x, e.y, e.xpValue);
      const r = Math.random();
      if (e.isElite && r < 0.35) {
        this.spawnPickup('heal', e.x + 10, e.y, 28);
      } else if (r < 0.012) {
        this.spawnPickup('bomb', e.x, e.y, 1);
      } else if (r < 0.022) {
        this.spawnPickup('magnet', e.x, e.y, 1);
      } else if (r < 0.044) {
        this.spawnPickup('heal', e.x, e.y, 25);
      }
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    const damping = Math.pow(0.06, dt);

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].hp <= 0) {
        this.enemies.splice(i, 1);
      }
    }

    const len = this.enemies.length;
    for (let i = 0; i < len; i++) {
      const e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      e.angle += e.rotSpeed * dt;

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const dirX = dx / dist;
      const dirY = dy / dist;
      const targetAim = Math.atan2(dirY, dirX);
      const aimDiff = normalizeAngle(targetAim - e.aimAngle);
      e.aimAngle = normalizeAngle(e.aimAngle + aimDiff * Math.min(1, dt * (e.kind === 'boss' ? 4.5 : 8)));

      // Special AI behaviors
      if (e.kind === 'shooter') {
        if (e.chargeTimer > 0) {
          e.chargeTimer -= dt;
          if (e.chargeTimer <= 0) {
            this.fireEnemyProjectile(
              e.x + Math.cos(e.aimAngle) * (e.radius + 6),
              e.y + Math.sin(e.aimAngle) * (e.radius + 6),
              dirX * 260,
              dirY * 260,
              e.damage,
              COLORS.shooter
            );
            e.shootTimer = 2.6 + Math.random() * 1.1;
          }
        } else {
          const desiredVx = dist > 260 ? dirX * e.speed : dist < 170 ? -dirX * e.speed * 0.7 : 0;
          const desiredVy = dist > 260 ? dirY * e.speed : dist < 170 ? -dirY * e.speed * 0.7 : 0;
          e.vx = e.vx * damping + desiredVx * (1 - damping);
          e.vy = e.vy * damping + desiredVy * (1 - damping);
          e.shootTimer -= dt;
          if (e.shootTimer <= 0 && dist < 560) {
            e.chargeTimer = 0.6;
          }
        }
      } else if (e.kind === 'boss') {
        this.updateBossAI(e, dt, damping, dirX, dirY, dist);
      } else {
        e.vx = e.vx * damping + dirX * e.speed * (1 - damping);
        e.vy = e.vy * damping + dirY * e.speed * (1 - damping);
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;

      // Clamp to arena bounds
      e.x = Math.max(-WORLD_HALF_W + e.radius, Math.min(WORLD_HALF_W - e.radius, e.x));
      e.y = Math.max(-WORLD_HALF_H + e.radius, Math.min(WORLD_HALF_H - e.radius, e.y));

      // Enemy-player collision
      const hitDist = p.radius + e.radius - 3;
      const pdx = p.x - e.x;
      const pdy = p.y - e.y;
      if (pdx * pdx + pdy * pdy < hitDist * hitDist) {
        this.damagePlayer(e.damage);
      }
    }

    // Soft enemy separation so swarms fan out cleanly
    for (let i = 0; i < len; i++) {
      const a = this.enemies[i];
      for (let j = i + 1; j < len; j++) {
        const b = this.enemies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius;
        const dSq = dx * dx + dy * dy;
        if (dSq > 0.001 && dSq < minDist * minDist) {
          const d = Math.sqrt(dSq);
          const overlap = (minDist - d) * 0.45;
          const nx = dx / d;
          const ny = dy / d;
          const totalMass = a.mass + b.mass;
          const wa = b.mass / totalMass;
          const wb = a.mass / totalMass;
          a.x -= nx * overlap * wa;
          a.y -= ny * overlap * wa;
          b.x += nx * overlap * wb;
          b.y += ny * overlap * wb;
        }
      }
    }
  }

  private fireEnemyProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    damage: number,
    color: string,
    homing = false,
    life = 3.4
  ): void {
    if (this.enemyProjectiles.length >= LIMITS.maxEnemyProjectiles) return;
    this.enemyProjectiles.push({
      id: this.nextEnemyProjId++,
      x,
      y,
      vx,
      vy,
      radius: homing ? 7.5 : 6,
      damage,
      color,
      life,
      homing,
      speed: Math.hypot(vx, vy)
    });
  }

  private updateEnemyProjectiles(dt: number): void {
    const p = this.player;
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const b = this.enemyProjectiles[i];
      b.life -= dt;
      if (b.homing && b.speed) {
        const curAngle = Math.atan2(b.vy, b.vx);
        const desired = Math.atan2(p.y - b.y, p.x - b.x);
        const diff = normalizeAngle(desired - curAngle);
        const turn = Math.max(-1.85 * dt, Math.min(1.85 * dt, diff));
        const nextAngle = curAngle + turn;
        b.vx = Math.cos(nextAngle) * b.speed;
        b.vy = Math.sin(nextAngle) * b.speed;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (
        b.life <= 0 ||
        b.x < -WORLD_HALF_W ||
        b.x > WORLD_HALF_W ||
        b.y < -WORLD_HALF_H ||
        b.y > WORLD_HALF_H
      ) {
        this.enemyProjectiles.splice(i, 1);
        continue;
      }

      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const hitR = p.radius + b.radius - 3;
      if (dx * dx + dy * dy <= hitR * hitR) {
        this.damagePlayer(b.damage);
        this.particles.spark(b.x, b.y, b.color, 4);
        this.enemyProjectiles.splice(i, 1);
      }
    }
  }

  private damagePlayer(amount: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || p.dashTimer > 0 || this.phase !== 'playing') return;

    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 0.65;
    p.hitFlash = 0.28;
    this.addShake(9);
    this.sound.playPlayerHit();
    this.particles.spawnText(p.x, p.y - 20, `-${amount}`, '#ff4d6d', 16, 0.65);

    if (p.hp <= 0) {
      this.finishRun(false);
    }
  }

  private spawnPickup(kind: PickupKind, x: number, y: number, value: number): void {
    if (this.pickups.length >= LIMITS.maxPickups && kind === 'xp') {
      // Merge into closest XP gem
      const existing = this.pickups.find((p) => p.kind === 'xp');
      if (existing) {
        existing.value += value;
        existing.color = existing.value >= 4 ? COLORS.xpLarge : COLORS.xpMed;
        return;
      }
    }
    const color =
      kind === 'heal'
        ? COLORS.heal
        : kind === 'magnet'
          ? COLORS.magnet
          : kind === 'bomb'
            ? COLORS.bomb
            : kind === 'chest'
              ? COLORS.chest
              : value >= 4
                ? COLORS.xpLarge
                : value >= 3
                  ? COLORS.xpMed
                  : COLORS.xpSmall;

    const clamped = clampToArena(x, y, 24);
    this.pickups.push({
      id: this.nextPickupId++,
      kind,
      x: clamped.x,
      y: clamped.y,
      vx: (Math.random() - 0.5) * 40,
      vy: (Math.random() - 0.5) * 40,
      radius: kind === 'chest' ? 13 : kind === 'xp' ? (value >= 4 ? 7.5 : 5.5) : 9,
      value,
      color,
      magnetized: false,
      bobPhase: Math.random() * Math.PI * 2
    });
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    const magnetRadius = 108 * (1 + (p.passives.magnet ?? 0) * 0.35);
    const magnetSq = magnetRadius * magnetRadius;
    const xpMult = 1 + (p.passives.magnet ?? 0) * 0.1;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.vx *= Math.pow(0.08, dt);
      pk.vy *= Math.pow(0.08, dt);
      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const dSq = dx * dx + dy * dy;

      if (dSq < magnetSq) {
        pk.magnetized = true;
      }

      if (pk.magnetized) {
        const d = Math.sqrt(dSq) || 1;
        const speed = 490;
        pk.x += (dx / d) * speed * dt;
        pk.y += (dy / d) * speed * dt;
      } else {
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;
      }

      if (dSq < (p.radius + pk.radius + 8) * (p.radius + pk.radius + 8)) {
        this.collectPickup(pk, xpMult);
        this.pickups.splice(i, 1);
      }
    }
  }

  private collectPickup(pk: Pickup, xpMult: number): void {
    const p = this.player;
    if (pk.kind === 'xp') {
      this.gainXp(pk.value * xpMult);
      this.sound.playXp();
    } else if (pk.kind === 'heal') {
      p.hp = Math.min(p.maxHp, p.hp + pk.value);
      this.particles.spawnText(p.x, p.y - 18, `+${pk.value} HP`, COLORS.heal, 15, 0.7);
      this.particles.spawnRing(p.x, p.y, 56, COLORS.heal, 0.3, 3);
      this.sound.playXp();
    } else if (pk.kind === 'magnet') {
      for (const other of this.pickups) {
        if (other.kind === 'xp') other.magnetized = true;
      }
      this.particles.spawnRing(p.x, p.y, 260, COLORS.magnet, 0.45, 3);
      this.callbacks.onBanner('全屏引力脉冲 · 吸附经验!', 'info');
      this.sound.playNova();
    } else if (pk.kind === 'bomb') {
      this.hitStopTimer = 0.04;
      this.addShake(13);
      this.sound.playNova();
      this.particles.spawnRing(p.x, p.y, 520, COLORS.bomb, 0.5, 7);
      this.enemyProjectiles.length = 0;
      for (const e of this.enemies) {
        if (e.kind === 'boss') {
          this.damageEnemy(e, e.maxHp * 0.14, 'nova', true, 0, 0);
        } else {
          this.damageEnemy(e, 9999, 'nova', false, 0, 0);
        }
      }
      this.callbacks.onBanner('EMP 清屏脉冲引爆!', 'gold');
    } else if (pk.kind === 'chest') {
      p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.3));
      this.stats.score += 300;
      for (const other of this.pickups) {
        if (other.kind === 'xp') other.magnetized = true;
      }
      this.gainXp(Math.round(p.xpToNext * 0.65));
    }
  }

  private gainXp(amount: number): void {
    const p = this.player;
    p.xp += amount;
    let leveled = false;
    while (p.xp >= p.xpToNext) {
      p.xp -= p.xpToNext;
      p.level++;
      this.stats.level = p.level;
      p.xpToNext = Math.round(12 + p.level * 10 + Math.pow(p.level, 1.62) * 2.2);
      if (leveled) {
        this.pendingLevelUps++;
      } else {
        leveled = true;
      }
    }

    if (leveled && this.phase === 'playing') {
      this.sound.playLevelUp();
      this.sound.setMusicActive(false);
      this.input.resetJoystick();
      this.phase = 'levelup';
      this.currentChoices = this.generateUpgradeChoices();
      this.callbacks.onPhaseChange('levelup');
      this.callbacks.onLevelUpChoices(this.currentChoices, p.rerolls);
      this.emitHud();
    }
  }

  private finishRun(victory: boolean): void {
    this.sound.setMusicActive(false);
    this.input.resetJoystick();

    let newRecord = false;
    if (this.stats.score > this.save.bestScore) {
      this.save.bestScore = this.stats.score;
      newRecord = true;
    }
    if (this.stats.time > this.save.bestTime) {
      this.save.bestTime = this.stats.time;
      newRecord = true;
    }
    if (this.stats.level > this.save.bestLevel) {
      this.save.bestLevel = this.stats.level;
    }
    this.save.totalKills += this.stats.kills;
    this.stats.newRecord = newRecord;
    persistSaveData(this.save);

    if (victory) {
      this.victoryAchievedThisRun = true;
      this.phase = 'victory';
      this.sound.playVictory();
    } else {
      this.phase = 'gameover';
      this.sound.playKill(true);
    }

    this.callbacks.onPhaseChange(this.phase);
    this.callbacks.onEndSummary({ ...this.stats, damageByWeapon: { ...this.stats.damageByWeapon } }, this.mode, victory);
    this.emitHud();
  }

  private addShake(amount: number): void {
    this.shakeMag = Math.min(18, Math.max(this.shakeMag, amount));
  }

  private emitHud(): void {
    const p = this.player;
    const boss = this.enemies.find((e) => e.kind === 'boss') ?? null;

    const weaponsList = WEAPON_ORDER.filter((id) => (p.weapons[id] ?? 0) > 0).map((id) => ({
      id,
      icon: WEAPONS[id].icon,
      name: WEAPONS[id].name,
      level: p.weapons[id] ?? 0,
      color: WEAPONS[id].color
    }));

    const passivesList = PASSIVE_ORDER.filter((id) => (p.passives[id] ?? 0) > 0).map((id) => ({
      id,
      icon: PASSIVES[id].icon,
      name: PASSIVES[id].name,
      level: p.passives[id] ?? 0,
      color: PASSIVES[id].color
    }));

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      xp: p.xp,
      xpToNext: p.xpToNext,
      level: p.level,
      kills: this.stats.kills,
      score: this.stats.score,
      time: this.stats.time,
      dashCooldown: p.dashCooldown,
      dashMaxCooldown: p.dashMaxCooldown,
      weapons: weaponsList,
      passives: passivesList,
      boss: boss
        ? {
            name: boss.bossName ?? 'OMEGA LEVIATHAN',
            subtitle: boss.bossSubtitle ?? '',
            hp: Math.max(0, boss.hp),
            maxHp: boss.maxHp,
            color: boss.color,
            phase: boss.bossPhase ?? 1
          }
        : null,
      muted: this.save.muted,
      haptics: this.save.haptics,
      rerolls: p.rerolls
    });
  }

  private renderFrame(): void {
    const shakeX = (Math.random() - 0.5) * 2 * this.shakeMag;
    const shakeY = (Math.random() - 0.5) * 2 * this.shakeMag;
    this.renderer.render({
      width: this.width,
      height: this.height,
      camX: this.camX,
      camY: this.camY,
      shakeX,
      shakeY,
      time: this.animTime,
      player: this.player,
      enemies: this.enemies,
      enemyProjectiles: this.enemyProjectiles,
      bossLasers: this.bossLasers,
      bossHazards: this.bossHazards,
      pickups: this.pickups,
      weapons: this.weapons,
      particles: this.particles,
      joystick: this.input.joystick,
      showJoystick: this.phase === 'playing'
    });
  }

  private updateBossLasers(dt: number): void {
    const p = this.player;
    for (let i = this.bossLasers.length - 1; i >= 0; i--) {
      const l = this.bossLasers[i];
      const owner = this.enemies.find((e) => e.id === l.ownerId);
      if (!owner || owner.hp <= 0) {
        this.bossLasers.splice(i, 1);
        continue;
      }
      l.x = owner.x;
      l.y = owner.y;

      if (l.telegraphTimer > 0) {
        l.telegraphTimer -= dt;
        if (l.telegraphTimer <= 0) {
          this.sound.playLaser();
          this.addShake(4);
        }
        continue;
      }

      l.angle += l.sweepSpeed * dt;
      l.activeTimer -= dt;
      if (l.activeTimer <= 0) {
        this.bossLasers.splice(i, 1);
        continue;
      }

      const x2 = l.x + Math.cos(l.angle) * l.length;
      const y2 = l.y + Math.sin(l.angle) * l.length;
      const dist = pointToSegDist(p.x, p.y, l.x, l.y, x2, y2);
      if (dist <= p.radius + l.width * 0.45) {
        this.damagePlayer(l.damage);
      }
    }
  }

  private updateBossHazards(dt: number): void {
    const p = this.player;
    for (let i = this.bossHazards.length - 1; i >= 0; i--) {
      const h = this.bossHazards[i];
      h.timer -= dt;
      const dx = h.x - p.x;
      const dy = h.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;

      if (h.kind === 'strike') {
        if (h.timer <= 0) {
          this.particles.spawnRing(h.x, h.y, h.radius * 1.15, h.color, 0.36, 5);
          this.particles.burst(h.x, h.y, h.color, 10, 60, 210, 2.2, 4.8);
          this.sound.playNova();
          this.addShake(5);
          if (dist <= h.radius) {
            this.damagePlayer(h.damage);
          }
          this.bossHazards.splice(i, 1);
        }
      } else {
        // vortex gravity pull
        const pullRadius = h.radius * 1.45;
        if (dist < pullRadius && p.dashTimer <= 0) {
          const pullStrength = 135 * (1 - dist / pullRadius) * dt;
          const clamped = clampToArena(
            p.x + (dx / dist) * pullStrength,
            p.y + (dy / dist) * pullStrength,
            p.radius + 10
          );
          p.x = clamped.x;
          p.y = clamped.y;
        }
        h.tickTimer -= dt;
        if (h.tickTimer <= 0) {
          h.tickTimer = 0.45;
          if (dist <= h.radius * 0.38) {
            this.damagePlayer(h.damage);
          }
        }
        if (h.timer <= 0) {
          this.particles.spawnRing(h.x, h.y, h.radius * 0.9, h.color, 0.3, 3);
          this.bossHazards.splice(i, 1);
        }
      }
    }
  }

  private spawnBossLaser(
    owner: Enemy,
    angle: number,
    sweepSpeed: number,
    length: number,
    width: number,
    telegraph: number,
    active: number,
    damage: number,
    color: string
  ): void {
    this.bossLasers.push({
      id: this.nextLaserId++,
      ownerId: owner.id,
      x: owner.x,
      y: owner.y,
      angle,
      sweepSpeed,
      length,
      width,
      telegraphTimer: telegraph,
      maxTelegraph: telegraph,
      activeTimer: active,
      maxActive: active,
      damage,
      color
    });
  }

  private spawnBossHazard(
    kind: 'strike' | 'vortex',
    x: number,
    y: number,
    radius: number,
    duration: number,
    damage: number,
    color: string
  ): void {
    const clamped = clampToArena(x, y, Math.min(radius, 60));
    this.bossHazards.push({
      id: this.nextHazardId++,
      kind,
      x: clamped.x,
      y: clamped.y,
      radius,
      timer: duration,
      maxTimer: duration,
      damage,
      color,
      tickTimer: 0.45
    });
  }

  private updateBossAI(
    e: Enemy,
    dt: number,
    damping: number,
    dirX: number,
    dirY: number,
    dist: number
  ): void {
    const p = this.player;
    const variant = e.bossVariant ?? 'leviathan';
    const baseAngle = Math.atan2(dirY, dirX);

    // Leviathan Phase II enrage trigger at 50% HP
    if (variant === 'leviathan' && (e.bossPhase ?? 1) === 1 && e.hp <= e.maxHp * 0.5) {
      e.bossPhase = 2;
      e.speed *= 1.18;
      this.particles.spawnRing(e.x, e.y, 180, '#ff0044', 0.55, 6);
      this.particles.spawnRing(e.x, e.y, 120, '#ffffff', 0.4, 3);
      this.addShake(11);
      this.sound.playBossWarn();
      this.callbacks.onBanner('终极利维坦进入狂暴阶段!', 'danger');
    }

    // Active dash
    if (e.bossDashTimer > 0) {
      e.bossDashTimer -= dt;
      const dashSpeed = variant === 'interceptor' ? 460 : 410;
      e.vx = e.bossDashDirX * dashSpeed;
      e.vy = e.bossDashDirY * dashSpeed;
      if (Math.random() < 0.65) {
        this.particles.spark(e.x, e.y, e.color, 2);
      }
      return;
    }

    // Dash telegraph
    if (e.bossChargeTelegraph > 0) {
      e.bossChargeTelegraph -= dt;
      e.vx *= 0.84;
      e.vy *= 0.84;
      if (e.bossChargeTelegraph <= 0) {
        e.bossDashTimer = variant === 'interceptor' ? 0.45 : 0.42;
        this.particles.spawnRing(e.x, e.y, e.radius * 1.9, e.color, 0.25, 3);
      }
      return;
    }

    // Dreadnought slam telegraph
    if (e.bossSlamTelegraph && e.bossSlamTelegraph > 0) {
      e.bossSlamTelegraph -= dt;
      e.vx *= 0.8;
      e.vy *= 0.8;
      if (e.bossSlamTelegraph <= 0) {
        const slamR = e.bossSlamRadius ?? 175;
        this.particles.spawnRing(e.x, e.y, slamR, e.color, 0.45, 7);
        this.particles.spawnRing(e.x, e.y, slamR * 0.68, '#ffee00', 0.32, 3);
        this.addShake(9);
        this.sound.playNova();
        if (dist <= slamR) {
          this.damagePlayer(Math.round(e.damage * 0.95));
        }
      }
      return;
    }

    // Overlord blink teleport telegraph
    if (e.bossTeleportTimer && e.bossTeleportTimer > 0) {
      e.bossTeleportTimer -= dt;
      e.vx *= 0.85;
      e.vy *= 0.85;
      if (e.bossTeleportTimer <= 0) {
        const tx = e.bossTeleportX ?? e.x;
        const ty = e.bossTeleportY ?? e.y;
        this.particles.spawnRing(e.x, e.y, 90, e.color, 0.3, 4);
        e.x = tx;
        e.y = ty;
        this.particles.spawnRing(e.x, e.y, 130, '#e879f9', 0.4, 5);
        this.particles.burst(e.x, e.y, e.color, 14, 70, 230, 2.5, 5);
        const burst = 10;
        const offset = Math.random() * Math.PI * 2;
        for (let b = 0; b < burst; b++) {
          const a = offset + (b / burst) * Math.PI * 2;
          this.fireEnemyProjectile(
            e.x + Math.cos(a) * (e.radius * 0.9),
            e.y + Math.sin(a) * (e.radius * 0.9),
            Math.cos(a) * 205,
            Math.sin(a) * 205,
            Math.round(e.damage * 0.72),
            '#d946ef'
          );
        }
      }
      return;
    }

    // Normal approach
    e.vx = e.vx * damping + dirX * e.speed * (1 - damping);
    e.vy = e.vy * damping + dirY * e.speed * (1 - damping);
    e.bossPatternTimer -= dt;
    if (e.bossPatternTimer > 0) return;

    const isPhase2 = (e.bossPhase ?? 1) === 2;
    const step = e.bossPatternIndex++;

    if (variant === 'interceptor') {
      e.bossPatternTimer = 2.45;
      const moveIdx = step % 4;
      if (moveIdx === 0) {
        // Aimed 5-way plasma fan + wingtip shots
        for (let k = -2; k <= 2; k++) {
          const a = baseAngle + k * 0.16;
          this.fireEnemyProjectile(
            e.x + Math.cos(a) * e.radius,
            e.y + Math.sin(a) * e.radius,
            Math.cos(a) * 270,
            Math.sin(a) * 270,
            Math.round(e.damage * 0.72),
            e.color
          );
        }
        for (const side of [-1, 1]) {
          const wa = baseAngle + side * (Math.PI / 2);
          const wx = e.x + Math.cos(wa) * (e.radius * 0.75);
          const wy = e.y + Math.sin(wa) * (e.radius * 0.75);
          this.fireEnemyProjectile(
            wx,
            wy,
            Math.cos(baseAngle) * 310,
            Math.sin(baseAngle) * 310,
            Math.round(e.damage * 0.65),
            '#ff7aa2'
          );
        }
      } else if (moveIdx === 1) {
        e.bossDashDirX = dirX;
        e.bossDashDirY = dirY;
        e.bossChargeTelegraph = 0.55;
      } else if (moveIdx === 2) {
        // NEW: 3 curving homing plasma orbs
        this.particles.spawnText(e.x, e.y - e.radius - 16, '追踪离子球', '#ff7aa2', 14, 0.9);
        for (let k = -1; k <= 1; k++) {
          const a = baseAngle + k * 0.45;
          this.fireEnemyProjectile(
            e.x + Math.cos(a) * e.radius,
            e.y + Math.sin(a) * e.radius,
            Math.cos(a) * 215,
            Math.sin(a) * 215,
            Math.round(e.damage * 0.78),
            '#ff7aa2',
            true,
            2.7
          );
        }
      } else {
        // NEW: Aimed crimson railgun laser
        this.particles.spawnText(e.x, e.y - e.radius - 16, '猩红轨炮', '#ff2a6d', 15, 0.9);
        this.spawnBossLaser(e, baseAngle, 0, 820, 24, 0.78, 0.65, Math.round(e.damage * 0.85), '#ff2a6d');
      }
    } else if (variant === 'dreadnought') {
      e.bossPatternTimer = 2.85;
      const moveIdx = step % 4;
      if (moveIdx === 0) {
        // 14-way amber fortress spiral barrage
        const count = 14;
        const offset = e.angle;
        for (let b = 0; b < count; b++) {
          const a = offset + (b / count) * Math.PI * 2;
          this.fireEnemyProjectile(
            e.x + Math.cos(a) * e.radius,
            e.y + Math.sin(a) * e.radius,
            Math.cos(a) * 195,
            Math.sin(a) * 195,
            Math.round(e.damage * 0.72),
            e.color
          );
        }
        this.particles.spawnRing(e.x, e.y, 120, e.color, 0.35, 4);
      } else if (moveIdx === 1) {
        // Summon 4 escort drones
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + e.angle;
          const sx = e.x + Math.cos(a) * (e.radius + 32);
          const sy = e.y + Math.sin(a) * (e.radius + 32);
          this.spawnEnemy('swarmer', sx, sy, this.stats.time, false);
          this.particles.spawnRing(sx, sy, 34, e.color, 0.25, 2);
        }
      } else if (moveIdx === 2) {
        // Telegraphed AoE shockwave slam
        e.bossSlamRadius = 175;
        e.bossSlamTelegraph = 0.75;
      } else {
        // NEW: Orbital bombardment lock-on zones
        this.particles.spawnText(e.x, e.y - e.radius - 16, '轨道轰炸', '#ff8c00', 15, 0.9);
        for (let k = 0; k < 5; k++) {
          const ang = (k / 5) * Math.PI * 2 + Math.random() * 0.5;
          const rad = k === 0 ? 18 : 85 + Math.random() * 75;
          const leadX = p.x + p.vx * 0.25 + Math.cos(ang) * rad;
          const leadY = p.y + p.vy * 0.25 + Math.sin(ang) * rad;
          this.spawnBossHazard('strike', leadX, leadY, 68, 0.85 + k * 0.1, Math.round(e.damage * 0.82), '#ff8c00');
        }
      }
    } else if (variant === 'overlord') {
      e.bossPatternTimer = 2.65;
      const moveIdx = step % 4;
      if (moveIdx === 0) {
        // Double offset 8-way geometric crystal rings
        for (let ring = 0; ring < 2; ring++) {
          const count = 8;
          const offset = e.angle + ring * (Math.PI / count);
          const speed = ring === 0 ? 185 : 240;
          for (let b = 0; b < count; b++) {
            const a = offset + (b / count) * Math.PI * 2;
            this.fireEnemyProjectile(
              e.x + Math.cos(a) * e.radius * 0.85,
              e.y + Math.sin(a) * e.radius * 0.85,
              Math.cos(a) * speed,
              Math.sin(a) * speed,
              Math.round(e.damage * 0.68),
              ring === 0 ? '#bd00ff' : '#f0abfc'
            );
          }
        }
        this.particles.spawnRing(e.x, e.y, 115, e.color, 0.35, 4);
      } else if (moveIdx === 1) {
        // Phase-blink teleport ~210px from player
        const blinkAngle = Math.random() * Math.PI * 2;
        const clamped = clampToArena(
          p.x + Math.cos(blinkAngle) * 210,
          p.y + Math.sin(blinkAngle) * 210,
          e.radius + 24
        );
        e.bossTeleportX = clamped.x;
        e.bossTeleportY = clamped.y;
        e.bossTeleportTimer = 0.7;
      } else if (moveIdx === 2) {
        // NEW: 4-way rotating prism laser cross
        this.particles.spawnText(e.x, e.y - e.radius - 16, '棱镜扫射', '#e879f9', 15, 0.9);
        const startA = baseAngle + Math.PI / 4;
        for (let k = 0; k < 4; k++) {
          this.spawnBossLaser(
            e,
            startA + (k * Math.PI) / 2,
            0.52,
            620,
            16,
            0.85,
            1.25,
            Math.round(e.damage * 0.72),
            '#bd00ff'
          );
        }
      } else {
        // NEW: Gravity singularity vortex + crystal burst
        this.particles.spawnText(e.x, e.y - e.radius - 16, '奇点漩涡', '#c084fc', 15, 0.9);
        const vAng = Math.random() * Math.PI * 2;
        this.spawnBossHazard(
          'vortex',
          p.x + Math.cos(vAng) * 70,
          p.y + Math.sin(vAng) * 70,
          155,
          2.7,
          Math.round(e.damage * 0.55),
          '#c084fc'
        );
        for (let b = 0; b < 6; b++) {
          const a = (b / 6) * Math.PI * 2 + e.angle;
          this.fireEnemyProjectile(
            e.x + Math.cos(a) * e.radius,
            e.y + Math.sin(a) * e.radius,
            Math.cos(a) * 195,
            Math.sin(a) * 195,
            Math.round(e.damage * 0.65),
            '#f0abfc'
          );
        }
      }
    } else {
      // leviathan
      e.bossPatternTimer = isPhase2 ? 2.1 : 2.75;
      const moveIdx = step % 4;
      if (moveIdx === 0) {
        // Twin counter-rotating rings
        const count = isPhase2 ? 12 : 9;
        for (let ring = 0; ring < 2; ring++) {
          const offset = e.angle * (ring === 0 ? 1 : -1) + ring * 0.28;
          const speed = ring === 0 ? 190 : isPhase2 ? 265 : 235;
          for (let b = 0; b < count; b++) {
            const a = offset + (b / count) * Math.PI * 2;
            this.fireEnemyProjectile(
              e.x + Math.cos(a) * e.radius,
              e.y + Math.sin(a) * e.radius,
              Math.cos(a) * speed,
              Math.sin(a) * speed,
              Math.round(e.damage * 0.7),
              ring === 0 ? '#ff0044' : '#ff8c00'
            );
          }
        }
        this.particles.spawnRing(e.x, e.y, 140, e.color, 0.38, 5);
      } else if (moveIdx === 1) {
        // Aimed dash + 3-way spread
        for (let k = -1; k <= 1; k++) {
          const a = baseAngle + k * 0.22;
          this.fireEnemyProjectile(
            e.x + Math.cos(a) * e.radius,
            e.y + Math.sin(a) * e.radius,
            Math.cos(a) * (isPhase2 ? 290 : 250),
            Math.sin(a) * (isPhase2 ? 290 : 250),
            Math.round(e.damage * 0.75),
            '#ff4d79'
          );
        }
        e.bossDashDirX = dirX;
        e.bossDashDirY = dirY;
        e.bossChargeTelegraph = isPhase2 ? 0.5 : 0.62;
      } else if (moveIdx === 2) {
        // Summon 3 mini crystal shards + 12-way nova
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 + e.angle;
          const sx = e.x + Math.cos(a) * (e.radius + 26);
          const sy = e.y + Math.sin(a) * (e.radius + 26);
          this.spawnEnemy('mini', sx, sy, this.stats.time, false);
          this.particles.spawnRing(sx, sy, 28, '#ff66a3', 0.22, 2);
        }
        const count = 12;
        for (let b = 0; b < count; b++) {
          const a = (b / count) * Math.PI * 2 + e.angle * 0.5;
          this.fireEnemyProjectile(
            e.x + Math.cos(a) * e.radius,
            e.y + Math.sin(a) * e.radius,
            Math.cos(a) * 205,
            Math.sin(a) * 205,
            Math.round(e.damage * 0.68),
            e.color
          );
        }
      } else {
        // NEW: Sweeping Doomsday Beam(s) + 4 orbital strike zones
        this.particles.spawnText(e.x, e.y - e.radius - 18, '末日射线', '#ff0044', 16, 0.95);
        this.spawnBossLaser(e, baseAngle - 0.35, 0.42, 860, 28, 0.85, 1.15, Math.round(e.damage * 0.88), '#ff0044');
        if (isPhase2) {
          this.spawnBossLaser(
            e,
            baseAngle + Math.PI - 0.35,
            0.42,
            860,
            28,
            0.85,
            1.15,
            Math.round(e.damage * 0.88),
            '#ff0044'
          );
        }
        for (let k = 0; k < 4; k++) {
          const ang = (k / 4) * Math.PI * 2 + Math.random() * 0.5;
          const distR = 75 + Math.random() * 85;
          this.spawnBossHazard(
            'strike',
            p.x + Math.cos(ang) * distR,
            p.y + Math.sin(ang) * distR,
            64,
            0.95 + k * 0.12,
            Math.round(e.damage * 0.82),
            '#ff0044'
          );
        }
      }
    }
  }
}

function pointToSegDist(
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
  return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
}

function normalizeAngle(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function toRoman(num: number): string {
  const map: Array<[number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I']
  ];
  let n = Math.max(1, num);
  let out = '';
  for (const [val, sym] of map) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}
