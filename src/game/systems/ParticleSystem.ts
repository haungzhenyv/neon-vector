import { LIMITS } from '../constants.ts';
import type { Afterimage, FloatingText, NovaRing, Particle } from '../types.ts';

export class ParticleSystem {
  particles: Particle[] = [];
  texts: FloatingText[] = [];
  rings: NovaRing[] = [];
  afterimages: Afterimage[] = [];

  clear(): void {
    this.particles.length = 0;
    this.texts.length = 0;
    this.rings.length = 0;
    this.afterimages.length = 0;
  }

  burst(
    x: number,
    y: number,
    color: string,
    count: number,
    speedMin = 60,
    speedMax = 240,
    sizeMin = 2,
    sizeMax = 5,
    shape: Particle['shape'] = 'shard'
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= LIMITS.maxParticles) {
        this.particles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const maxLife = 0.25 + Math.random() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        color,
        life: maxLife,
        maxLife,
        shape,
        angle: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 14,
        drag: 0.92
      });
    }
  }

  spark(x: number, y: number, color: string, count = 4): void {
    this.burst(x, y, color, count, 70, 190, 1.8, 3.2, 'spark');
  }

  spawnRing(x: number, y: number, maxRadius: number, color: string, duration = 0.38, lineWidth = 4): void {
    if (this.rings.length >= LIMITS.maxNovaRings) {
      this.rings.shift();
    }
    this.rings.push({
      x,
      y,
      radius: 10,
      maxRadius,
      color,
      life: duration,
      maxLife: duration,
      lineWidth
    });
  }

  spawnText(x: number, y: number, text: string, color: string, size = 14, duration = 0.58): void {
    if (this.texts.length >= LIMITS.maxFloatingTexts) {
      this.texts.shift();
    }
    this.texts.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y - 8,
      vy: -56 - Math.random() * 24,
      text,
      color,
      size,
      life: duration,
      maxLife: duration
    });
  }

  spawnAfterimage(x: number, y: number, angle: number, color: string): void {
    if (this.afterimages.length >= LIMITS.maxAfterimages) {
      this.afterimages.shift();
    }
    this.afterimages.push({
      x,
      y,
      angle,
      life: 0.24,
      maxLife: 0.24,
      color
    });
  }

  update(dt: number): void {
    const dragFactor = Math.pow(0.92, dt * 60);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= dragFactor;
      p.vy *= dragFactor;
      p.angle += p.rotSpeed * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.rings.splice(i, 1);
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 3);
      r.radius = r.maxRadius * eased;
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const f = this.texts[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.texts.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= Math.pow(0.95, dt * 60);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.life -= dt;
      if (a.life <= 0) {
        this.afterimages.splice(i, 1);
      }
    }
  }
}
