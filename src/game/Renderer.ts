import { COLORS, WORLD_HALF_H, WORLD_HALF_W, WORLD_HEIGHT, WORLD_WIDTH } from './constants.ts';
import type { ParticleSystem } from './systems/ParticleSystem.ts';
import type { WeaponSystem } from './systems/WeaponSystem.ts';
import type {
  Enemy,
  EnemyProjectile,
  JoystickState,
  Pickup,
  PlayerState
} from './types.ts';

export interface RenderScene {
  width: number;
  height: number;
  camX: number;
  camY: number;
  shakeX: number;
  shakeY: number;
  time: number;
  player: PlayerState;
  enemies: Enemy[];
  enemyProjectiles: EnemyProjectile[];
  pickups: Pickup[];
  weapons: WeaponSystem;
  particles: ParticleSystem;
  joystick: JoystickState;
  showJoystick: boolean;
}

const LIGHT_ANGLE = -Math.PI * 0.72; // Top-left directional key light
const LIGHT_X = Math.cos(LIGHT_ANGLE);
const LIGHT_Y = Math.sin(LIGHT_ANGLE);

export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;

  constructor(private canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
  }

  resize(width: number, height: number): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(width * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(height * this.dpr));
  }

  render(scene: RenderScene): void {
    const ctx = this.ctx;
    const { width, height, camX, camY, shakeX, shakeY, time } = scene;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Base deep space background
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, width, height);

    // World space transform
    const viewLeft = camX - width / 2 + shakeX;
    const viewTop = camY - height / 2 + shakeY;

    ctx.save();
    ctx.translate(-viewLeft, -viewTop);

    this.drawGrid(ctx, viewLeft, viewTop, width, height, time);
    this.drawArenaBorder(ctx, time);

    this.drawPickups(ctx, scene.pickups, viewLeft, viewTop, width, height, time);
    this.drawRings(ctx, scene.particles);
    this.drawAfterimages(ctx, scene.particles);
    this.drawEnemies(ctx, scene.enemies, viewLeft, viewTop, width, height, time);
    this.drawPlayer(ctx, scene.player, time);
    this.drawWeapons(ctx, scene.weapons, scene.player, time);
    this.drawEnemyProjectiles(ctx, scene.enemyProjectiles, viewLeft, viewTop, width, height);
    this.drawParticles(ctx, scene.particles);
    this.drawFloatingTexts(ctx, scene.particles);

    ctx.restore();

    // Subtle radial vignette for focus and cyber depth
    this.drawVignette(ctx, width, height, scene.player.hitFlash);

    // Off-screen Boss tracking indicators
    this.drawOffscreenBossIndicators(ctx, scene.enemies, viewLeft, viewTop, width, height, time);

    // Screen-space dynamic virtual joystick
    if (scene.showJoystick && scene.joystick.active) {
      this.drawJoystick(ctx, scene.joystick);
    }

    ctx.restore();
  }

  private drawGrid(
    ctx: CanvasRenderingContext2D,
    viewLeft: number,
    viewTop: number,
    width: number,
    height: number,
    time: number
  ): void {
    const cell = 64;
    const major = 256;
    const startX = Math.max(-WORLD_HALF_W, Math.floor(viewLeft / cell) * cell);
    const endX = Math.min(WORLD_HALF_W, Math.ceil((viewLeft + width) / cell) * cell);
    const startY = Math.max(-WORLD_HALF_H, Math.floor(viewTop / cell) * cell);
    const endY = Math.min(WORLD_HALF_H, Math.ceil((viewTop + height) / cell) * cell);

    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += cell) {
      if (x % major === 0) continue;
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
    }
    for (let y = startY; y <= endY; y += cell) {
      if (y % major === 0) continue;
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
    }
    ctx.stroke();

    const pulse = 0.72 + 0.16 * Math.sin(time * 1.4);
    ctx.strokeStyle = `rgba(34, 58, 120, ${pulse})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const mStartX = Math.max(-WORLD_HALF_W, Math.floor(viewLeft / major) * major);
    const mStartY = Math.max(-WORLD_HALF_H, Math.floor(viewTop / major) * major);
    for (let x = mStartX; x <= endX; x += major) {
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
    }
    for (let y = mStartY; y <= endY; y += major) {
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
    }
    ctx.stroke();

    ctx.fillStyle = 'rgba(0, 240, 255, 0.22)';
    for (let x = mStartX; x <= endX; x += major) {
      for (let y = mStartY; y <= endY; y += major) {
        ctx.fillRect(x - 2, y - 2, 4, 4);
      }
    }
  }

  private drawArenaBorder(ctx: CanvasRenderingContext2D, time: number): void {
    const glow = 0.45 + 0.2 * Math.sin(time * 3);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 42, 109, ${glow * 0.4})`;
    ctx.lineWidth = 16;
    ctx.strokeRect(-WORLD_HALF_W, -WORLD_HALF_H, WORLD_WIDTH, WORLD_HEIGHT);

    ctx.strokeStyle = COLORS.border;
    ctx.lineWidth = 3;
    ctx.strokeRect(-WORLD_HALF_W, -WORLD_HALF_H, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.restore();
  }

  private drawShadow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rx: number,
    ry: number,
    offsetX = 6,
    offsetY = 10,
    alpha = 0.44
  ): void {
    ctx.fillStyle = `rgba(2, 4, 12, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(x + offsetX, y + offsetY, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawExtrudedSlab(
    ctx: CanvasRenderingContext2D,
    radius: number,
    sides: number,
    rotation: number,
    depth: number,
    darkColor: string
  ): void {
    ctx.save();
    ctx.translate(0, depth);
    drawRegularPolygon(ctx, 0, 0, radius, sides, rotation);
    ctx.fillStyle = darkColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  private drawFacetedPoly(
    ctx: CanvasRenderingContext2D,
    radius: number,
    sides: number,
    rotation: number,
    baseColor: string,
    flashing: boolean,
    apexScale = 0.16,
    rimWidth = 1.8
  ): void {
    const verts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < sides; i++) {
      const a = rotation + (i / sides) * Math.PI * 2;
      verts.push({ x: Math.cos(a) * radius, y: Math.sin(a) * radius });
    }
    const apexX = LIGHT_X * radius * apexScale;
    const apexY = LIGHT_Y * radius * apexScale;

    for (let i = 0; i < sides; i++) {
      const v1 = verts[i];
      const v2 = verts[(i + 1) % sides];
      const mx = (v1.x + v2.x) * 0.5;
      const my = (v1.y + v2.y) * 0.5;
      const mLen = Math.hypot(mx, my) || 1;
      const dot = (mx / mLen) * LIGHT_X + (my / mLen) * LIGHT_Y;
      // Map directional dot [-1..1] to shade multiplier [0.38..1.32]
      const shade = flashing ? 1.8 : 0.72 + dot * 0.45;
      ctx.fillStyle = flashing ? 'rgba(255,255,255,0.92)' : shadeHex(baseColor, shade, 0.94);
      ctx.beginPath();
      ctx.moveTo(apexX, apexY);
      ctx.lineTo(v1.x, v1.y);
      ctx.lineTo(v2.x, v2.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = flashing ? '#ffffff' : shadeHex(baseColor, shade * 1.15, 0.45);
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }

    // Crisp outer rim
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      if (i === 0) ctx.moveTo(verts[i].x, verts[i].y);
      else ctx.lineTo(verts[i].x, verts[i].y);
    }
    ctx.closePath();
    ctx.strokeStyle = flashing ? '#ffffff' : shadeHex(baseColor, 1.35, 0.95);
    ctx.lineWidth = rimWidth;
    ctx.stroke();

    // Specular ridge apex glint
    ctx.fillStyle = flashing ? '#ffffff' : shadeHex(baseColor, 1.7, 0.85);
    ctx.beginPath();
    ctx.arc(apexX, apexY, Math.max(1.8, radius * 0.13), 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPickups(
    ctx: CanvasRenderingContext2D,
    pickups: Pickup[],
    viewLeft: number,
    viewTop: number,
    width: number,
    height: number,
    time: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < pickups.length; i++) {
      const p = pickups[i];
      if (
        p.x < viewLeft - 40 ||
        p.x > viewLeft + width + 40 ||
        p.y < viewTop - 40 ||
        p.y > viewTop + height + 40
      ) {
        continue;
      }
      const bob = Math.sin(time * 4.5 + p.bobPhase) * 2.5;
      const y = p.y + bob;

      // Soft outer halo
      ctx.fillStyle = hexAlpha(p.color, 0.22);
      ctx.beginPath();
      ctx.arc(p.x, y, p.radius * 1.9, 0, Math.PI * 2);
      ctx.fill();

      if (p.kind === 'xp') {
        // 3D two-tone faceted diamond crystal
        ctx.save();
        ctx.translate(p.x, y);
        ctx.rotate(Math.sin(time * 2.4 + p.bobPhase) * 0.25);
        const rx = p.radius * 0.95;
        const ry = p.radius * 1.35;
        // Lit left facet
        ctx.fillStyle = shadeHex(p.color, 1.4, 0.98);
        ctx.beginPath();
        ctx.moveTo(0, -ry);
        ctx.lineTo(-rx, 0);
        ctx.lineTo(0, ry);
        ctx.closePath();
        ctx.fill();
        // Shaded right facet
        ctx.fillStyle = shadeHex(p.color, 0.65, 0.95);
        ctx.beginPath();
        ctx.moveTo(0, -ry);
        ctx.lineTo(rx, 0);
        ctx.lineTo(0, ry);
        ctx.closePath();
        ctx.fill();
        // White glint
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -ry * 0.6);
        ctx.lineTo(-rx * 0.38, -ry * 0.08);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'heal') {
        ctx.fillStyle = p.color;
        const s = p.radius * 0.45;
        const l = p.radius * 1.25;
        ctx.fillRect(p.x - l, y - s, l * 2, s * 2);
        ctx.fillRect(p.x - s, y - l, s * 2, l * 2);
      } else if (p.kind === 'magnet') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, y, p.radius * 0.9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, y, p.radius * 0.42, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'bomb') {
        ctx.fillStyle = p.color;
        drawRegularPolygon(ctx, p.x, y, p.radius * 1.1, 6, time * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, y, p.radius * 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Supply chest 3D core
        ctx.save();
        ctx.translate(p.x, y);
        ctx.rotate(time * 2.2);
        this.drawFacetedPoly(ctx, p.radius * 1.3, 6, 0, p.color, false, 0.14, 2.2);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawRings(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    if (particles.rings.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const r of particles.rings) {
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.strokeStyle = hexAlpha(r.color, alpha * 0.85);
      ctx.lineWidth = r.lineWidth * alpha + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = hexAlpha(r.color, alpha * 0.25);
      ctx.lineWidth = r.lineWidth * 3 * alpha;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawAfterimages(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    if (particles.afterimages.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const a of particles.afterimages) {
      const alpha = Math.max(0, a.life / a.maxLife) * 0.48;
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.angle);
      ctx.fillStyle = hexAlpha(a.color, alpha);
      // Swept stealth fighter jet silhouette
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(6, -5);
      ctx.lineTo(-4, -18);
      ctx.lineTo(-10, -16);
      ctx.lineTo(-6, -6);
      ctx.lineTo(-16, -9);
      ctx.lineTo(-14, 0);
      ctx.lineTo(-16, 9);
      ctx.lineTo(-6, 6);
      ctx.lineTo(-10, 16);
      ctx.lineTo(-4, 18);
      ctx.lineTo(6, 5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawEnemies(
    ctx: CanvasRenderingContext2D,
    enemies: Enemy[],
    viewLeft: number,
    viewTop: number,
    width: number,
    height: number,
    time: number
  ): void {
    // Draw bosses last so they layer crisply over small minions
    const deferredBosses: Enemy[] = [];

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.kind === 'boss') {
        deferredBosses.push(e);
        continue;
      }
      const pad = e.radius + 40;
      if (
        e.x < viewLeft - pad ||
        e.x > viewLeft + width + pad ||
        e.y < viewTop - pad ||
        e.y > viewTop + height + pad
      ) {
        continue;
      }
      this.drawRegularEnemy(ctx, e, time);
    }

    for (const boss of deferredBosses) {
      this.drawBossTelegraphs(ctx, boss, time);
      const pad = boss.radius + 70;
      if (
        boss.x < viewLeft - pad ||
        boss.x > viewLeft + width + pad ||
        boss.y < viewTop - pad ||
        boss.y > viewTop + height + pad
      ) {
        continue;
      }
      this.drawBoss(ctx, boss, time);
    }
  }

  private drawRegularEnemy(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
    const flashing = e.hitFlash > 0;
    const r = e.radius;

    // Hover shadow on grid floor
    this.drawShadow(ctx, e.x, e.y, r * 0.92, r * 0.62, 5, 9, 0.42);

    // Shooter charging ring telegraph
    if (e.kind === 'shooter' && e.chargeTimer > 0) {
      const p = 1 - e.chargeTimer / 0.6;
      ctx.save();
      ctx.strokeStyle = hexAlpha(COLORS.shooter, 0.35 + p * 0.6);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, r + 12 - p * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(e.x, e.y);

    // Subtle additive ground halo
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = hexAlpha(e.color, flashing ? 0.5 : 0.14);
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (e.kind === 'swarmer') {
      // Swept 3D armored dart fighter bug
      ctx.rotate(e.aimAngle);
      const flame = 5 + Math.sin(time * 28 + e.id) * 2.5;
      ctx.fillStyle = hexAlpha('#ff85a1', 0.85);
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -3);
      ctx.lineTo(-r * 0.55 - flame, 0);
      ctx.lineTo(-r * 0.55, 3);
      ctx.closePath();
      ctx.fill();

      // Extruded underside
      ctx.fillStyle = shadeHex(e.color, 0.32, 0.95);
      ctx.beginPath();
      ctx.moveTo(r * 1.18, 2);
      ctx.lineTo(-r * 0.8, -r * 0.82 + 3);
      ctx.lineTo(-r * 0.38, 2);
      ctx.lineTo(-r * 0.8, r * 0.82 + 3);
      ctx.closePath();
      ctx.fill();

      // Lit upper wing
      ctx.fillStyle = flashing ? '#ffffff' : shadeHex(e.color, 1.25, 0.96);
      ctx.beginPath();
      ctx.moveTo(r * 1.2, 0);
      ctx.lineTo(-r * 0.82, -r * 0.82);
      ctx.lineTo(-r * 0.35, 0);
      ctx.closePath();
      ctx.fill();

      // Shaded lower wing
      ctx.fillStyle = flashing ? '#f8fafc' : shadeHex(e.color, 0.58, 0.96);
      ctx.beginPath();
      ctx.moveTo(r * 1.2, 0);
      ctx.lineTo(-r * 0.35, 0);
      ctx.lineTo(-r * 0.82, r * 0.82);
      ctx.closePath();
      ctx.fill();

      // Neon rim & glowing eye core
      ctx.strokeStyle = flashing ? '#ffffff' : shadeHex(e.color, 1.5, 0.9);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(r * 1.2, 0);
      ctx.lineTo(-r * 0.82, -r * 0.82);
      ctx.lineTo(-r * 0.35, 0);
      ctx.lineTo(-r * 0.82, r * 0.82);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = '#fff1f2';
      ctx.beginPath();
      ctx.arc(r * 0.25, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'mini') {
      // Spinning 3D faceted triangular crystal shard
      this.drawFacetedPoly(ctx, r * 1.12, 3, e.angle, e.color, flashing, 0.18, 1.4);
    } else if (e.kind === 'splitter') {
      // 3D floating octahedral crystal core
      this.drawExtrudedSlab(ctx, r * 0.98, 4, e.angle, 4.5, shadeHex(e.color, 0.28, 0.95));
      this.drawFacetedPoly(ctx, r, 4, e.angle, e.color, flashing, 0.2, 2);
      ctx.fillStyle = flashing ? '#ffffff' : '#f5d0fe';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22 + Math.sin(time * 8 + e.id) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'tank') {
      // Thick extruded hexagonal heavy armor fortress
      this.drawExtrudedSlab(ctx, r * 1.02, 6, e.angle, 7.5, shadeHex(e.color, 0.28, 0.98));
      this.drawFacetedPoly(ctx, r, 6, e.angle, e.color, flashing, 0.14, 2.2);
      // Inner armored turret cap
      this.drawExtrudedSlab(ctx, r * 0.56, 6, -e.angle * 0.8, 3, shadeHex('#291400', 1, 0.92));
      this.drawFacetedPoly(ctx, r * 0.54, 6, -e.angle * 0.8, '#ffb347', flashing, 0.18, 1.4);
      // Glowing reactor center
      ctx.fillStyle = flashing ? '#ffffff' : '#fff7ed';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'shooter') {
      // 3D armored saucer turret with aiming cannon barrel
      this.drawExtrudedSlab(ctx, r * 1.02, 5, e.angle, 5.5, shadeHex(e.color, 0.3, 0.95));
      this.drawFacetedPoly(ctx, r, 5, e.angle, e.color, flashing, 0.15, 2);

      // Directional turret barrel
      ctx.save();
      ctx.rotate(e.aimAngle);
      ctx.fillStyle = '#332b00';
      ctx.strokeStyle = flashing ? '#ffffff' : e.color;
      ctx.lineWidth = 1.6;
      ctx.fillRect(2, -4.2, r * 1.02, 8.4);
      ctx.strokeRect(2, -4.2, r * 1.02, 8.4);
      // Muzzle charge orb
      if (e.chargeTimer > 0) {
        const p = 1 - e.chargeTimer / 0.6;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(r * 1.05, 0, 3 + p * 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Domed cockpit cap
      const domeGrad = ctx.createRadialGradient(-3, -3, 1, 0, 0, r * 0.45);
      domeGrad.addColorStop(0, '#ffffff');
      domeGrad.addColorStop(0.45, e.color);
      domeGrad.addColorStop(1, '#5c4b00');
      ctx.fillStyle = flashing ? '#ffffff' : domeGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    // Elite golden crown ring
    if (e.isElite) {
      ctx.strokeStyle = 'rgba(255, 238, 0, 0.72)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 5, time * 2, time * 2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();

    // Mini HP bar for damaged tanks/elites/shooters
    if (e.hp < e.maxHp && (e.kind === 'tank' || e.isElite || e.kind === 'shooter')) {
      const bw = r * 1.8;
      const bh = 3.5;
      const bx = e.x - bw / 2;
      const by = e.y - r - 12;
      ctx.fillStyle = 'rgba(0,0,0,0.68)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = e.color;
      ctx.fillRect(bx, by, bw * Math.max(0, e.hp / e.maxHp), bh);
    }
  }

  private drawBossTelegraphs(ctx: CanvasRenderingContext2D, boss: Enemy, time: number): void {
    // Dash laser path telegraph
    if (boss.bossChargeTelegraph > 0) {
      ctx.save();
      ctx.strokeStyle = hexAlpha(boss.color, 0.78);
      ctx.lineWidth = 5;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.moveTo(boss.x, boss.y);
      ctx.lineTo(boss.x + boss.bossDashDirX * 420, boss.y + boss.bossDashDirY * 420);
      ctx.stroke();
      ctx.restore();
    }

    // Dreadnought AoE shockwave slam warning ring
    if (boss.bossSlamTelegraph && boss.bossSlamTelegraph > 0) {
      const maxR = boss.bossSlamRadius ?? 175;
      const p = Math.max(0, Math.min(1, 1 - boss.bossSlamTelegraph / 0.75));
      ctx.save();
      ctx.fillStyle = hexAlpha(boss.color, 0.08 + p * 0.14);
      ctx.beginPath();
      ctx.arc(boss.x, boss.y, maxR * p, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = hexAlpha('#ffee00', 0.5 + p * 0.45);
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(boss.x, boss.y, maxR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Overlord blink landing target circle
    if (boss.bossTeleportTimer && boss.bossTeleportTimer > 0) {
      const tx = boss.bossTeleportX ?? boss.x;
      const ty = boss.bossTeleportY ?? boss.y;
      const pulse = 0.85 + Math.sin(time * 24) * 0.15;
      ctx.save();
      ctx.strokeStyle = hexAlpha('#e879f9', 0.82);
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(tx, ty, boss.radius * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(189, 0, 255, 0.16)';
      ctx.fill();
      ctx.restore();
    }
  }

  private drawBoss(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
    const flashing = e.hitFlash > 0;
    const variant = e.bossVariant ?? 'leviathan';
    const r = e.radius;
    const isPhase2 = (e.bossPhase ?? 1) === 2;

    // Ground hover shadow
    this.drawShadow(ctx, e.x, e.y, r * 1.18, r * 0.72, 10, 18, 0.5);

    ctx.save();
    ctx.translate(e.x, e.y);

    // Additive Boss aura glow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = hexAlpha(e.color, isPhase2 ? 0.28 + Math.sin(time * 12) * 0.08 : 0.18);
    ctx.beginPath();
    ctx.arc(0, 0, r * (isPhase2 ? 1.85 : 1.55), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (variant === 'interceptor') {
      // CRIMSON INTERCEPTOR — huge 3D swept-wing fighter Boss
      ctx.rotate(e.aimAngle);
      const flame = 22 + Math.sin(time * 34) * 7;
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#ff85a1';
        ctx.beginPath();
        ctx.moveTo(-r * 0.52, side * 12 - 5);
        ctx.lineTo(-r * 0.52 - flame, side * 12);
        ctx.lineTo(-r * 0.52, side * 12 + 5);
        ctx.closePath();
        ctx.fill();
      }
      // Extruded hull base
      ctx.fillStyle = shadeHex(e.color, 0.26, 0.96);
      ctx.beginPath();
      ctx.moveTo(r * 1.28, 5);
      ctx.lineTo(r * 0.18, -r * 0.35 + 5);
      ctx.lineTo(-r * 0.45, -r * 1.18 + 5);
      ctx.lineTo(-r * 0.78, -r * 0.95 + 5);
      ctx.lineTo(-r * 0.48, -r * 0.28 + 5);
      ctx.lineTo(-r * 0.75, 5);
      ctx.lineTo(-r * 0.48, r * 0.28 + 5);
      ctx.lineTo(-r * 0.78, r * 0.95 + 5);
      ctx.lineTo(-r * 0.45, r * 1.18 + 5);
      ctx.lineTo(r * 0.18, r * 0.35 + 5);
      ctx.closePath();
      ctx.fill();

      // Lit upper wing half
      ctx.fillStyle = flashing ? '#ffffff' : shadeHex(e.color, 1.18, 0.96);
      ctx.beginPath();
      ctx.moveTo(r * 1.3, 0);
      ctx.lineTo(r * 0.18, -r * 0.36);
      ctx.lineTo(-r * 0.48, -r * 1.18);
      ctx.lineTo(-r * 0.78, -r * 0.92);
      ctx.lineTo(-r * 0.48, -r * 0.26);
      ctx.lineTo(-r * 0.76, 0);
      ctx.closePath();
      ctx.fill();

      // Shaded lower wing half
      ctx.fillStyle = flashing ? '#f8fafc' : shadeHex(e.color, 0.56, 0.96);
      ctx.beginPath();
      ctx.moveTo(r * 1.3, 0);
      ctx.lineTo(-r * 0.76, 0);
      ctx.lineTo(-r * 0.48, r * 0.26);
      ctx.lineTo(-r * 0.78, r * 0.92);
      ctx.lineTo(-r * 0.48, r * 1.18);
      ctx.lineTo(r * 0.18, r * 0.36);
      ctx.closePath();
      ctx.fill();

      // Bright armor spine & leading edge neon trim
      ctx.strokeStyle = flashing ? '#ffffff' : '#ff9ebb';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(r * 1.3, 0);
      ctx.lineTo(-r * 0.48, -r * 1.18);
      ctx.moveTo(r * 1.3, 0);
      ctx.lineTo(-r * 0.48, r * 1.18);
      ctx.stroke();

      // Wingtip plasma pods
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-r * 0.52, side * r * 0.96, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glossy crimson visor canopy
      const visorGrad = ctx.createRadialGradient(r * 0.32, -3, 1, r * 0.26, 0, 14);
      visorGrad.addColorStop(0, '#ffffff');
      visorGrad.addColorStop(0.4, '#ff2a6d');
      visorGrad.addColorStop(1, '#3d0016');
      ctx.fillStyle = visorGrad;
      ctx.beginPath();
      ctx.ellipse(r * 0.28, 0, 15, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (variant === 'dreadnought') {
      // AEGIS DREADNOUGHT — colossal extruded hexagonal armored carrier
      this.drawExtrudedSlab(ctx, r * 1.06, 6, e.angle, 13, shadeHex(e.color, 0.25, 0.98));
      this.drawFacetedPoly(ctx, r, 6, e.angle, e.color, flashing, 0.14, 3);

      // 6 outer armor vent plates
      for (let i = 0; i < 6; i++) {
        const a = e.angle + (i / 6) * Math.PI * 2 + Math.PI / 6;
        ctx.fillStyle = '#fff3c4';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rotating top twin-cannon armored turret
      ctx.save();
      ctx.rotate(e.aimAngle);
      ctx.fillStyle = '#3b1d00';
      ctx.strokeStyle = '#ffba66';
      ctx.lineWidth = 2;
      ctx.fillRect(6, -13, r * 0.88, 8);
      ctx.strokeRect(6, -13, r * 0.88, 8);
      ctx.fillRect(6, 5, r * 0.88, 8);
      ctx.strokeRect(6, 5, r * 0.88, 8);
      this.drawFacetedPoly(ctx, r * 0.44, 6, 0, '#ffae42', flashing, 0.18, 2);
      ctx.restore();
    } else if (variant === 'overlord') {
      // PRISM OVERLORD — floating 3D crystal monolith with tilted perspective ring & 4 prism satellites
      ctx.save();
      ctx.rotate(Math.sin(time * 1.1) * 0.16);
      ctx.strokeStyle = hexAlpha('#f0abfc', 0.72);
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.48, r * 0.56, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Tethered hovering 3D prism satellites
      for (let n = 0; n < 4; n++) {
        const na = time * 1.7 + (n * Math.PI) / 2;
        const nx = Math.cos(na) * r * 1.42;
        const ny = Math.sin(na) * r * 0.62;
        ctx.strokeStyle = hexAlpha(e.color, 0.48);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        ctx.save();
        ctx.translate(nx, ny);
        this.drawFacetedPoly(ctx, 11, 4, na * 2, '#e879f9', flashing, 0.2, 1.5);
        ctx.restore();
      }

      // Main extruded octahedron monolith
      this.drawExtrudedSlab(ctx, r * 0.94, 8, e.angle, 9, shadeHex(e.color, 0.25, 0.92));
      this.drawFacetedPoly(ctx, r * 0.92, 8, e.angle, e.color, flashing, 0.18, 2.6);
      this.drawFacetedPoly(ctx, r * 0.52, 4, -e.angle * 1.8, '#f0abfc', flashing, 0.22, 2);
    } else {
      // OMEGA LEVIATHAN — massive twin-prow 3D flagship with Phase II blazing aura
      if (isPhase2) {
        ctx.strokeStyle = hexAlpha('#ffee00', 0.65);
        ctx.lineWidth = 2.5;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.46, -time * 2.4, -time * 2.4 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.save();
      ctx.rotate(e.aimAngle);
      // Twin-prow mandible hull extrusion
      ctx.fillStyle = shadeHex('#2a0010', 1, 0.96);
      ctx.beginPath();
      ctx.moveTo(r * 1.24, -r * 0.34 + 8);
      ctx.lineTo(r * 0.45, -r * 0.95 + 8);
      ctx.lineTo(-r * 0.85, -r * 0.72 + 8);
      ctx.lineTo(-r * 0.95, 8);
      ctx.lineTo(-r * 0.85, r * 0.72 + 8);
      ctx.lineTo(r * 0.45, r * 0.95 + 8);
      ctx.lineTo(r * 1.24, r * 0.34 + 8);
      ctx.lineTo(r * 0.45, r * 0.14 + 8);
      ctx.lineTo(r * 0.45, -r * 0.14 + 8);
      ctx.closePath();
      ctx.fill();

      // Main hull top
      const hullGrad = ctx.createLinearGradient(0, -r, 0, r);
      hullGrad.addColorStop(0, flashing ? '#ffffff' : '#ff4d79');
      hullGrad.addColorStop(0.5, flashing ? '#ffffff' : '#99002a');
      hullGrad.addColorStop(1, flashing ? '#f1f5f9' : '#4a0015');
      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = flashing ? '#ffffff' : isPhase2 ? '#ffee00' : '#ff85a1';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(r * 1.24, -r * 0.34);
      ctx.lineTo(r * 0.45, -r * 0.95);
      ctx.lineTo(-r * 0.85, -r * 0.72);
      ctx.lineTo(-r * 0.95, 0);
      ctx.lineTo(-r * 0.85, r * 0.72);
      ctx.lineTo(r * 0.45, r * 0.95);
      ctx.lineTo(r * 1.24, r * 0.34);
      ctx.lineTo(r * 0.45, r * 0.14);
      ctx.lineTo(r * 0.45, -r * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Pulsing central 3D reactor dome
      const coreGrad = ctx.createRadialGradient(-5, -5, 2, 0, 0, r * 0.46);
      coreGrad.addColorStop(0, '#ffffff');
      coreGrad.addColorStop(0.45, isPhase2 ? '#ffee00' : '#ff2a6d');
      coreGrad.addColorStop(1, '#3b0014');
      ctx.fillStyle = flashing ? '#ffffff' : coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.44 + Math.sin(time * 9) * 2, 0, Math.PI * 2);
      ctx.fill();

      // 6 orbiting 3D turret nodes
      for (let n = 0; n < 6; n++) {
        const na = time * (isPhase2 ? 2.4 : 1.5) + (n * Math.PI) / 3;
        const nx = Math.cos(na) * (r + 18);
        const ny = Math.sin(na) * (r + 18);
        ctx.save();
        ctx.translate(nx, ny);
        this.drawFacetedPoly(ctx, 8, 4, na * 2, isPhase2 ? '#ffee00' : '#ff4d79', flashing, 0.2, 1.3);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, player: PlayerState, time: number): void {
    const invulnBlink = player.invulnTimer > 0 && Math.floor(time * 20) % 2 === 0;
    const isDashing = player.dashTimer > 0;
    const color = player.hitFlash > 0 ? '#ffffff' : COLORS.player;
    const bank = player.bank;

    // Hover shadow on grid floor
    this.drawShadow(ctx, player.x, player.y, 19, 13, 7, 13, 0.48);

    ctx.save();
    ctx.translate(player.x, player.y);

    // Subtle pickup range indicator when magnet upgraded
    const magnetLv = player.passives.magnet ?? 0;
    if (magnetLv > 0) {
      ctx.strokeStyle = 'rgba(189, 0, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 108 * (1 + magnetLv * 0.35), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer neon bloom
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = hexAlpha(isDashing ? '#ffffff' : color, isDashing ? 0.34 : 0.18);
    ctx.beginPath();
    ctx.arc(0, 0, isDashing ? 38 : 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rotating subtle shield arc
    ctx.strokeStyle = hexAlpha(color, isDashing ? 0.92 : 0.36);
    ctx.lineWidth = isDashing ? 3 : 1.7;
    const sa = time * 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, player.radius + 11, sa, sa + Math.PI * 0.65);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, player.radius + 11, sa + Math.PI, sa + Math.PI * 1.65);
    ctx.stroke();

    if (!invulnBlink || isDashing) {
      ctx.rotate(player.angle);

      const leftScale = 1 - Math.max(0, bank) * 0.24;
      const rightScale = 1 - Math.max(0, -bank) * 0.24;
      const spineShift = bank * 2.4;

      // Twin engine plasma afterburner flames
      const flame = 12 + Math.sin(time * 40) * 4 + (isDashing ? 18 : 0);
      for (const side of [-1, 1]) {
        const yPos = side * 5.2;
        ctx.fillStyle = isDashing ? '#ffee88' : hexAlpha('#00f0ff', 0.85);
        ctx.beginPath();
        ctx.moveTo(-13, yPos - 3);
        ctx.lineTo(-13 - flame, yPos);
        ctx.lineTo(-13, yPos + 3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(-13, yPos - 1.4);
        ctx.lineTo(-13 - flame * 0.58, yPos);
        ctx.lineTo(-13, yPos + 1.4);
        ctx.closePath();
        ctx.fill();
      }

      // Swept stealth fighter dark metallic underside rim
      ctx.fillStyle = '#071526';
      ctx.beginPath();
      ctx.moveTo(22, 1.5);
      ctx.lineTo(8, -5 * leftScale + 2);
      ctx.lineTo(-4, -19 * leftScale + 2);
      ctx.lineTo(-10, -17 * leftScale + 2);
      ctx.lineTo(-7, -6 * leftScale + 2);
      ctx.lineTo(-16, -10 * leftScale + 2);
      ctx.lineTo(-14, 2);
      ctx.lineTo(-16, 10 * rightScale + 2);
      ctx.lineTo(-7, 6 * rightScale + 2);
      ctx.lineTo(-10, 17 * rightScale + 2);
      ctx.lineTo(-4, 19 * rightScale + 2);
      ctx.lineTo(8, 5 * rightScale + 2);
      ctx.closePath();
      ctx.fill();

      // Left (lit) main wing & canard
      const leftGrad = ctx.createLinearGradient(0, -19, 0, 0);
      leftGrad.addColorStop(0, '#1fa5c8');
      leftGrad.addColorStop(0.55, '#194d6e');
      leftGrad.addColorStop(1, '#266d94');
      ctx.fillStyle = player.hitFlash > 0 ? '#ffffff' : leftGrad;
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(10, -3.5 * leftScale);
      ctx.lineTo(7, -8.5 * leftScale); // forward canard
      ctx.lineTo(4, -5.5 * leftScale);
      ctx.lineTo(-4, -19 * leftScale); // main delta wingtip
      ctx.lineTo(-10, -17 * leftScale);
      ctx.lineTo(-6, -6.5 * leftScale);
      ctx.lineTo(-16, -10 * leftScale); // rear stabilizer
      ctx.lineTo(-14, 0);
      ctx.closePath();
      ctx.fill();

      // Right (shaded) main wing & canard
      const rightGrad = ctx.createLinearGradient(0, 0, 0, 19);
      rightGrad.addColorStop(0, '#123852');
      rightGrad.addColorStop(0.6, '#0d263a');
      rightGrad.addColorStop(1, '#091b2b');
      ctx.fillStyle = player.hitFlash > 0 ? '#e2e8f0' : rightGrad;
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(10, 3.5 * rightScale);
      ctx.lineTo(7, 8.5 * rightScale);
      ctx.lineTo(4, 5.5 * rightScale);
      ctx.lineTo(-4, 19 * rightScale);
      ctx.lineTo(-10, 17 * rightScale);
      ctx.lineTo(-6, 6.5 * rightScale);
      ctx.lineTo(-16, 10 * rightScale);
      ctx.lineTo(-14, 0);
      ctx.closePath();
      ctx.fill();

      // Raised bevelled central fuselage spine
      ctx.fillStyle = player.hitFlash > 0 ? '#ffffff' : '#35a9cb';
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(4, -3.5 + spineShift * 0.4);
      ctx.lineTo(-13, -4 + spineShift * 0.4);
      ctx.lineTo(-13, spineShift * 0.4);
      ctx.closePath();
      ctx.fill();

      // Glowing leading-edge neon trim
      ctx.strokeStyle = isDashing ? '#ffffff' : color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(4, -5.5 * leftScale);
      ctx.lineTo(-4, -19 * leftScale);
      ctx.moveTo(22, 0);
      ctx.lineTo(4, 5.5 * rightScale);
      ctx.lineTo(-4, 19 * rightScale);
      ctx.stroke();

      // Wingtip navigation micro-lights
      ctx.fillStyle = '#00ff9d';
      ctx.beginPath();
      ctx.arc(-7, -17.8 * leftScale, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff2a6d';
      ctx.beginPath();
      ctx.arc(-7, 17.8 * rightScale, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Glossy 3D teardrop glass canopy
      const canopyGrad = ctx.createRadialGradient(
        7.5,
        -1.5 + spineShift * 0.6,
        0.8,
        5,
        spineShift * 0.5,
        7.5
      );
      canopyGrad.addColorStop(0, '#ffffff');
      canopyGrad.addColorStop(0.42, '#7ef9ff');
      canopyGrad.addColorStop(1, '#084c61');
      ctx.fillStyle = canopyGrad;
      ctx.beginPath();
      ctx.ellipse(5.5, spineShift * 0.45, 7.2, 3.1, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawOffscreenBossIndicators(
    ctx: CanvasRenderingContext2D,
    enemies: Enemy[],
    viewLeft: number,
    viewTop: number,
    width: number,
    height: number,
    time: number
  ): void {
    const pad = 28;
    const cx = width * 0.5;
    const cy = height * 0.5;
    for (const e of enemies) {
      if (e.kind !== 'boss') continue;
      const sx = e.x - viewLeft;
      const sy = e.y - viewTop;
      if (sx > 10 && sx < width - 10 && sy > 10 && sy < height - 10) continue;

      const angle = Math.atan2(sy - cy, sx - cx);
      const halfW = cx - pad;
      const halfH = cy - pad - 44; // keep clear of top HUD
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const tx = cos !== 0 ? Math.abs(halfW / cos) : Infinity;
      const ty = sin !== 0 ? Math.abs(halfH / sin) : Infinity;
      const t = Math.min(tx, ty);
      const ix = cx + cos * t;
      const iy = cy + sin * t;
      const pulse = 0.85 + Math.sin(time * 10) * 0.15;

      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(angle);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = e.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-9, -8);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-9, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawWeapons(
    ctx: CanvasRenderingContext2D,
    weapons: WeaponSystem,
    player: PlayerState,
    time: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (const l of weapons.lasers) {
      const alpha = Math.max(0, l.life / l.maxLife);
      ctx.lineCap = 'round';
      ctx.strokeStyle = hexAlpha(l.color, alpha * 0.35);
      ctx.lineWidth = l.width * 2.1 * alpha;
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo(l.x2, l.y2);
      ctx.stroke();

      ctx.strokeStyle = hexAlpha(l.color, alpha * 0.9);
      ctx.lineWidth = l.width * alpha;
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo(l.x2, l.y2);
      ctx.stroke();

      ctx.strokeStyle = hexAlpha('#ffffff', alpha);
      ctx.lineWidth = Math.max(2, l.width * 0.36 * alpha);
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo(l.x2, l.y2);
      ctx.stroke();
    }

    for (const arc of weapons.arcs) {
      const alpha = Math.max(0, arc.life / arc.maxLife);
      if (arc.points.length < 2) continue;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(arc.points[0].x, arc.points[0].y);
      for (let i = 1; i < arc.points.length; i++) {
        ctx.lineTo(arc.points[i].x, arc.points[i].y);
      }
      ctx.strokeStyle = hexAlpha(arc.color, alpha * 0.55);
      ctx.lineWidth = 7;
      ctx.stroke();

      ctx.strokeStyle = hexAlpha('#ffffff', alpha);
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    for (const blade of weapons.orbitals) {
      const bx = player.x + Math.cos(blade.angle) * blade.dist;
      const by = player.y + Math.sin(blade.angle) * blade.dist;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(blade.angle + time * 8);

      ctx.fillStyle = hexAlpha(COLORS.orbit, 0.25);
      ctx.beginPath();
      ctx.arc(0, 0, blade.radius * 1.35, 0, Math.PI * 2);
      ctx.fill();

      drawRegularPolygon(ctx, 0, 0, blade.radius, 4, 0);
      ctx.strokeStyle = COLORS.orbit;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      drawRegularPolygon(ctx, 0, 0, blade.radius * 0.45, 4, Math.PI / 4);
      ctx.fill();
      ctx.restore();
    }

    for (const p of weapons.projectiles) {
      if (p.trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x, p.trail[0].y);
        for (let i = 1; i < p.trail.length; i++) {
          ctx.lineTo(p.trail[i].x, p.trail[i].y);
        }
        ctx.strokeStyle = hexAlpha(p.color, p.homing ? 0.55 : 0.4);
        ctx.lineWidth = p.homing ? 4 : 3;
        ctx.stroke();
      }

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      if (p.homing) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-7, -5.5);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-7, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(2, 0, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = hexAlpha(p.color, 0.35);
        ctx.beginPath();
        ctx.ellipse(0, 0, p.radius * 2.2, p.radius * 1.15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.radius * 1.4, p.radius * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawEnemyProjectiles(
    ctx: CanvasRenderingContext2D,
    projectiles: EnemyProjectile[],
    viewLeft: number,
    viewTop: number,
    width: number,
    height: number
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of projectiles) {
      if (
        p.x < viewLeft - 24 ||
        p.x > viewLeft + width + 24 ||
        p.y < viewTop - 24 ||
        p.y > viewTop + height + 24
      ) {
        continue;
      }
      ctx.fillStyle = hexAlpha(p.color, 0.35);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    if (particles.particles.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < particles.particles.length; i++) {
      const p = particles.particles[i];
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = hexAlpha(p.color, alpha);
      if (p.shape === 'dot') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'spark') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(Math.atan2(p.vy, p.vx));
        ctx.fillRect(-p.size * 1.4, -p.size * 0.35, p.size * 2.8, p.size * 0.7);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        const s = p.size * (0.5 + alpha * 0.5);
        ctx.beginPath();
        ctx.moveTo(s, 0);
        ctx.lineTo(-s * 0.8, -s * 0.7);
        ctx.lineTo(-s * 0.8, s * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, particles: ParticleSystem): void {
    if (particles.texts.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of particles.texts) {
      const alpha = Math.max(0, f.life / f.maxLife);
      ctx.globalAlpha = Math.min(1, alpha * 1.4);
      ctx.font = `700 ${f.size}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.restore();
  }

  private drawVignette(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    hitFlash: number
  ): void {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.34,
      width / 2,
      height / 2,
      Math.hypot(width, height) * 0.58
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(3,5,12,0.58)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 0, 68, ${Math.min(0.28, hitFlash * 0.9)})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  private drawJoystick(ctx: CanvasRenderingContext2D, joy: JoystickState): void {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 240, 255, 0.08)';
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(joy.originX, joy.originY, joy.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0, 240, 255, 0.25)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(joy.originX + Math.cos(a) * (joy.radius - 9), joy.originY + Math.sin(a) * (joy.radius - 9));
      ctx.lineTo(joy.originX + Math.cos(a) * (joy.radius + 3), joy.originY + Math.sin(a) * (joy.radius + 3));
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(0, 240, 255, 0.34)';
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(joy.knobX, joy.knobY, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e8feff';
    ctx.beginPath();
    ctx.arc(joy.knobX, joy.knobY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawRegularPolygon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  sides: number,
  rotation: number
): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i / sides) * Math.PI * 2;
    const px = x + Math.cos(a) * radius;
    const py = y + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

const RGB_CACHE = new Map<string, [number, number, number]>();
function parseHexRgb(hex: string): [number, number, number] {
  const cached = RGB_CACHE.get(hex);
  if (cached) return cached;
  let r = 255;
  let g = 255;
  let b = 255;
  if (hex.startsWith('#')) {
    if (hex.length === 4) {
      r = parseInt(hex[1] + hex[1], 16);
      g = parseInt(hex[2] + hex[2], 16);
      b = parseInt(hex[3] + hex[3], 16);
    } else if (hex.length === 7) {
      r = parseInt(hex.slice(1, 3), 16);
      g = parseInt(hex.slice(3, 5), 16);
      b = parseInt(hex.slice(5, 7), 16);
    }
  }
  const tuple: [number, number, number] = [r, g, b];
  RGB_CACHE.set(hex, tuple);
  return tuple;
}

const ALPHA_CACHE = new Map<string, string>();
function hexAlpha(hex: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, Math.round(alpha * 100) / 100));
  const key = `${hex}_${a}`;
  const cached = ALPHA_CACHE.get(key);
  if (cached) return cached;
  if (!hex.startsWith('#') || (hex.length !== 7 && hex.length !== 4)) {
    return hex;
  }
  const [r, g, b] = parseHexRgb(hex);
  const out = `rgba(${r},${g},${b},${a})`;
  if (ALPHA_CACHE.size < 1024) {
    ALPHA_CACHE.set(key, out);
  }
  return out;
}

const SHADE_CACHE = new Map<string, string>();
function shadeHex(hex: string, mult: number, alpha = 1): string {
  const m = Math.round(mult * 20) / 20;
  const a = Math.max(0, Math.min(1, Math.round(alpha * 100) / 100));
  const key = `${hex}_${m}_${a}`;
  const cached = SHADE_CACHE.get(key);
  if (cached) return cached;
  const [br, bg, bb] = parseHexRgb(hex);
  const r = Math.max(0, Math.min(255, Math.round(br * m)));
  const g = Math.max(0, Math.min(255, Math.round(bg * m)));
  const b = Math.max(0, Math.min(255, Math.round(bb * m)));
  const out = a >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
  if (SHADE_CACHE.size < 2048) {
    SHADE_CACHE.set(key, out);
  }
  return out;
}
