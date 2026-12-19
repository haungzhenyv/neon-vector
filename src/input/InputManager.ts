import { JOYSTICK_CONFIG } from '../game/constants.ts';
import type { JoystickState } from '../game/types.ts';

export class InputManager {
  private canvas: HTMLCanvasElement;
  private keys = new Set<string>();
  private dashQueued = false;
  private onPauseToggle: (() => void) | null = null;
  private onLevelPick: ((index: number) => void) | null = null;
  private onFirstTouch: (() => void) | null = null;
  private touchedOnce = false;

  readonly joystick: JoystickState = {
    active: false,
    pointerId: null,
    originX: 0,
    originY: 0,
    knobX: 0,
    knobY: 0,
    dx: 0,
    dy: 0,
    radius: JOYSTICK_CONFIG.maxRadius
  };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.bindEvents();
  }

  setCallbacks(opts: {
    onPauseToggle?: () => void;
    onLevelPick?: (index: number) => void;
    onFirstTouch?: () => void;
  }): void {
    this.onPauseToggle = opts.onPauseToggle ?? null;
    this.onLevelPick = opts.onLevelPick ?? null;
    this.onFirstTouch = opts.onFirstTouch ?? null;
  }

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', this.handlePointerDown, { passive: false });
    window.addEventListener('pointermove', this.handlePointerMove, { passive: false });
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    // Prevent pinch/scroll gestures on mobile Safari
    this.canvas.addEventListener(
      'touchstart',
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );
    this.canvas.addEventListener(
      'touchmove',
      (e) => {
        e.preventDefault();
      },
      { passive: false }
    );
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (this.joystick.active) return;

    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    this.joystick.active = true;
    this.joystick.pointerId = e.pointerId;
    this.joystick.originX = x;
    this.joystick.originY = y;
    this.joystick.knobX = x;
    this.joystick.knobY = y;
    this.joystick.dx = 0;
    this.joystick.dy = 0;

    if (!this.touchedOnce) {
      this.touchedOnce = true;
      this.onFirstTouch?.();
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.joystick.active || e.pointerId !== this.joystick.pointerId) return;
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const rawDx = x - this.joystick.originX;
    const rawDy = y - this.joystick.originY;
    const dist = Math.hypot(rawDx, rawDy);
    const maxR = this.joystick.radius;

    if (dist > 0.001) {
      const clamped = Math.min(dist, maxR);
      const nx = rawDx / dist;
      const ny = rawDy / dist;
      this.joystick.knobX = this.joystick.originX + nx * clamped;
      this.joystick.knobY = this.joystick.originY + ny * clamped;

      const mag = clamped / maxR;
      if (mag < JOYSTICK_CONFIG.deadzone) {
        this.joystick.dx = 0;
        this.joystick.dy = 0;
      } else {
        const scaled = (mag - JOYSTICK_CONFIG.deadzone) / (1 - JOYSTICK_CONFIG.deadzone);
        this.joystick.dx = nx * scaled;
        this.joystick.dy = ny * scaled;
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.joystick.active || e.pointerId !== this.joystick.pointerId) return;
    this.resetJoystick();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.dashQueued = true;
    } else if (code === 'KeyP' || code === 'Escape') {
      this.onPauseToggle?.();
    } else if (code === 'Digit1') {
      this.onLevelPick?.(0);
    } else if (code === 'Digit2') {
      this.onLevelPick?.(1);
    } else if (code === 'Digit3') {
      this.onLevelPick?.(2);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.resetJoystick();
  };

  triggerDash(): void {
    this.dashQueued = true;
  }

  consumeDash(): boolean {
    if (!this.dashQueued) return false;
    this.dashQueued = false;
    return true;
  }

  resetJoystick(): void {
    this.joystick.active = false;
    this.joystick.pointerId = null;
    this.joystick.dx = 0;
    this.joystick.dy = 0;
  }

  getMoveVector(): { x: number; y: number } {
    if (this.joystick.active && (Math.abs(this.joystick.dx) > 0.01 || Math.abs(this.joystick.dy) > 0.01)) {
      return { x: this.joystick.dx, y: this.joystick.dy };
    }

    let x = 0;
    let y = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y += 1;

    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  destroy(): void {
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}
