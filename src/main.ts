import './style.css';
import { WEAPON_ORDER, WEAPONS } from './game/data/weapons.ts';
import { GameEngine } from './game/GameEngine.ts';
import type { GameMode, GamePhase, HudSnapshot, RunStats, UpgradeChoice } from './game/types.ts';

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element: #${id}`);
  return el as T;
}

function formatTime(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatCompact(n: number): string {
  if (n >= 100000) return `${(n / 1000).toFixed(0)}K`;
  if (n >= 10000) return `${(n / 1000).toFixed(1)}K`;
  return String(Math.round(n));
}

const canvas = $<HTMLCanvasElement>('game-canvas');
const hud = $('hud');
const xpFill = $('xp-fill');
const xpLabel = $('xp-label');
const hpFill = $('hp-fill');
const hpText = $('hp-text');
const killCount = $('kill-count');
const scoreCount = $('score-count');
const timerText = $('timer-text');
const modeBadge = $('mode-badge');
const weaponBar = $('weapon-bar');
const bossHud = $('boss-hud');
const bossName = $('boss-name');
const bossPhaseBadge = $('boss-phase-badge');
const bossSubtitle = $('boss-subtitle');
const bossHpNum = $('boss-hp-num');
const bossBarFill = $('boss-bar-fill');
const eventBanner = $('event-banner');
const touchHint = $('touch-hint');

const btnMute = $<HTMLButtonElement>('btn-mute');
const iconSoundOn = $('icon-sound-on');
const iconSoundOff = $('icon-sound-off');
const btnPause = $<HTMLButtonElement>('btn-pause');
const btnDash = $<HTMLButtonElement>('btn-dash');
const dashRingFg = document.getElementById('dash-ring-fg') as SVGCircleElement | null;
const dashCdText = $('dash-cd-text');

const screenStart = $('screen-start');
const screenLevelUp = $('screen-levelup');
const screenPause = $('screen-pause');
const screenEnd = $('screen-end');

const modeStandardBtn = $<HTMLButtonElement>('mode-standard');
const modeBossRushBtn = $<HTMLButtonElement>('mode-bossrush');
const modeEndlessBtn = $<HTMLButtonElement>('mode-endless');
const btnStart = $<HTMLButtonElement>('btn-start');

const bestTimeEl = $('best-time');
const bestScoreEl = $('best-score');
const bestLevelEl = $('best-level');
const totalKillsEl = $('total-kills');

const upgradeChoicesEl = $('upgrade-choices');
const btnReroll = $<HTMLButtonElement>('btn-reroll');
const rerollCountEl = $('reroll-count');

const pauseToggleSound = $<HTMLButtonElement>('pause-toggle-sound');
const pauseSoundState = $('pause-sound-state');
const pauseToggleHaptics = $<HTMLButtonElement>('pause-toggle-haptics');
const pauseHapticsState = $('pause-haptics-state');
const pauseBuildList = $('pause-build-list');
const btnResume = $<HTMLButtonElement>('btn-resume');
const btnRestartPause = $<HTMLButtonElement>('btn-restart-pause');
const btnHomePause = $<HTMLButtonElement>('btn-home-pause');

const endBadge = $('end-badge');
const endTitle = $('end-title');
const endNewRecord = $('end-new-record');
const endTime = $('end-time');
const endScore = $('end-score');
const endKills = $('end-kills');
const endLevel = $('end-level');
const damageBars = $('damage-bars');
const btnContinueEndless = $<HTMLButtonElement>('btn-continue-endless');
const btnPlayAgain = $<HTMLButtonElement>('btn-play-again');
const btnHomeEnd = $<HTMLButtonElement>('btn-home-end');

const DASH_CIRCUMFERENCE = 2 * Math.PI * 34;
let selectedMode: GameMode = 'standard';
let bannerTimeout: number | null = null;

function showBanner(text: string, tone: 'danger' | 'info' | 'gold'): void {
  eventBanner.textContent = text;
  eventBanner.className = `event-banner ${tone}`;
  if (bannerTimeout !== null) {
    window.clearTimeout(bannerTimeout);
  }
  bannerTimeout = window.setTimeout(() => {
    eventBanner.classList.add('hidden');
  }, 2400);
}

function updateStartRecords(): void {
  bestTimeEl.textContent = formatTime(engine.save.bestTime);
  bestScoreEl.textContent = formatCompact(engine.save.bestScore);
  bestLevelEl.textContent = `LV.${engine.save.bestLevel}`;
  totalKillsEl.textContent = formatCompact(engine.save.totalKills);
}

function updatePhaseUI(phase: GamePhase): void {
  screenStart.classList.toggle('hidden', phase !== 'start');
  screenLevelUp.classList.toggle('hidden', phase !== 'levelup');
  screenPause.classList.toggle('hidden', phase !== 'paused');
  screenEnd.classList.toggle('hidden', phase !== 'gameover' && phase !== 'victory');
  hud.classList.toggle('hidden', phase === 'start');
  hud.setAttribute('aria-hidden', phase === 'start' ? 'true' : 'false');

  if (phase === 'start') {
    updateStartRecords();
  }
}

function renderWeaponChips(container: HTMLElement, snap: HudSnapshot): void {
  const parts: string[] = [];
  for (const w of snap.weapons) {
    parts.push(
      `<span class="weapon-chip" style="border-color:${w.color}66"><span style="color:${w.color}">${w.icon}</span><span class="weapon-chip-lv">${w.level}</span></span>`
    );
  }
  for (const ps of snap.passives) {
    parts.push(
      `<span class="weapon-chip" style="border-color:${ps.color}44;opacity:0.9"><span style="color:${ps.color}">${ps.icon}</span><span class="weapon-chip-lv">${ps.level}</span></span>`
    );
  }
  container.innerHTML = parts.join('');
}

function updateHud(snap: HudSnapshot): void {
  const xpPct = Math.min(100, (snap.xp / Math.max(1, snap.xpToNext)) * 100);
  xpFill.style.width = `${xpPct.toFixed(1)}%`;
  xpLabel.textContent = `LV.${snap.level}`;

  const hpPct = Math.max(0, Math.min(100, (snap.hp / Math.max(1, snap.maxHp)) * 100));
  hpFill.style.width = `${hpPct.toFixed(1)}%`;
  hpText.textContent = `${snap.hp} / ${snap.maxHp}`;

  killCount.textContent = String(snap.kills);
  scoreCount.textContent = formatCompact(snap.score);
  timerText.textContent = formatTime(snap.time);
  modeBadge.textContent =
    snap.mode === 'bossrush' ? 'BOSS 狂潮' : snap.mode === 'endless' ? '无尽模式' : '标准模式';

  // Mute / haptics icons
  iconSoundOn.classList.toggle('hidden', snap.muted);
  iconSoundOff.classList.toggle('hidden', !snap.muted);
  pauseSoundState.textContent = snap.muted ? '关' : '开';
  pauseHapticsState.textContent = snap.haptics ? '开' : '关';

  // Dash cooldown ring
  const ready = snap.dashCooldown <= 0.01;
  btnDash.classList.toggle('cooling', !ready);
  if (dashRingFg) {
    const ratio = ready ? 1 : Math.max(0, 1 - snap.dashCooldown / Math.max(0.1, snap.dashMaxCooldown));
    dashRingFg.style.strokeDashoffset = String(DASH_CIRCUMFERENCE * (1 - ratio));
  }
  if (ready) {
    dashCdText.classList.add('hidden');
  } else {
    dashCdText.classList.remove('hidden');
    dashCdText.textContent = snap.dashCooldown.toFixed(1);
  }

  // Weapon chips
  renderWeaponChips(weaponBar, snap);
  if (snap.phase === 'paused') {
    renderWeaponChips(pauseBuildList, snap);
  }

  // Boss HP bar
  if (snap.boss) {
    bossHud.classList.remove('hidden');
    const bPct = Math.max(0, Math.min(100, (snap.boss.hp / Math.max(1, snap.boss.maxHp)) * 100));
    bossHud.style.setProperty('--boss-color', snap.boss.color);
    bossName.textContent = snap.boss.name;
    bossSubtitle.textContent = snap.boss.subtitle;
    bossPhaseBadge.classList.toggle('hidden', snap.boss.phase !== 2);
    bossHpNum.textContent = `${Math.ceil(bPct)}%`;
    bossBarFill.style.width = `${bPct.toFixed(1)}%`;
  } else {
    bossHud.classList.add('hidden');
  }
}

function renderUpgradeChoices(choices: UpgradeChoice[], rerolls: number): void {
  upgradeChoicesEl.innerHTML = '';
  choices.forEach((choice, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'upgrade-card';
    btn.style.setProperty('--card-color', choice.color);
    btn.innerHTML = `
      <div class="upgrade-icon">${choice.icon}</div>
      <div class="upgrade-info">
        <div class="upgrade-top">
          <span class="upgrade-title">${choice.title}</span>
          <span class="upgrade-badge ${choice.isNew ? 'new' : ''}">${choice.subtitle}</span>
        </div>
        <div class="upgrade-desc">${choice.description}</div>
      </div>
    `;
    btn.addEventListener('click', () => engine.selectUpgrade(index));
    upgradeChoicesEl.appendChild(btn);
  });

  rerollCountEl.textContent = String(rerolls);
  btnReroll.disabled = rerolls <= 0;
}

function renderEndSummary(stats: RunStats, mode: GameMode, victory: boolean): void {
  endBadge.textContent = victory ? 'MISSION CLEAR' : 'SIGNAL LOST';
  endBadge.classList.toggle('victory', victory);
  endTitle.textContent = victory ? '通关成功 · 终极核心已摧毁' : '防线失守 · 战斗结束';
  endNewRecord.classList.toggle('hidden', !stats.newRecord);
  btnContinueEndless.classList.toggle('hidden', !(victory && mode === 'standard'));

  endTime.textContent = formatTime(stats.time);
  endScore.textContent = formatCompact(stats.score);
  endKills.textContent = String(stats.kills);
  endLevel.textContent = `LV.${stats.level}`;

  const entries = WEAPON_ORDER.map((id) => ({
    name: WEAPONS[id].name,
    color: WEAPONS[id].color,
    dmg: Math.round(stats.damageByWeapon[id] ?? 0)
  }))
    .filter((e) => e.dmg > 0)
    .sort((a, b) => b.dmg - a.dmg);

  const maxDmg = Math.max(1, ...entries.map((e) => e.dmg));
  damageBars.innerHTML =
    entries.length === 0
      ? '<div class="dmg-val" style="text-align:center">暂无输出记录</div>'
      : entries
          .map(
            (e) => `
        <div class="dmg-row">
          <span style="color:${e.color};font-weight:700">${e.name}</span>
          <div class="dmg-track">
            <div class="dmg-fill" style="width:${((e.dmg / maxDmg) * 100).toFixed(1)}%;background:${e.color}"></div>
          </div>
          <span class="dmg-val">${formatCompact(e.dmg)}</span>
        </div>`
          )
          .join('');
}

const engine = new GameEngine(canvas, {
  onHudUpdate: updateHud,
  onLevelUpChoices: renderUpgradeChoices,
  onPhaseChange: updatePhaseUI,
  onBanner: showBanner,
  onEndSummary: renderEndSummary,
  onFirstTouch: () => {
    touchHint.classList.add('faded');
  }
});

// Mode switch buttons
function setSelectedMode(mode: GameMode): void {
  selectedMode = mode;
  engine.setMode(mode);
  modeStandardBtn.classList.toggle('active', mode === 'standard');
  modeBossRushBtn.classList.toggle('active', mode === 'bossrush');
  modeEndlessBtn.classList.toggle('active', mode === 'endless');
}
modeStandardBtn.addEventListener('click', () => setSelectedMode('standard'));
modeBossRushBtn.addEventListener('click', () => setSelectedMode('bossrush'));
modeEndlessBtn.addEventListener('click', () => setSelectedMode('endless'));

// Primary controls
btnStart.addEventListener('click', () => {
  touchHint.classList.remove('faded');
  engine.startGame(selectedMode);
});
btnPause.addEventListener('click', (e) => {
  e.stopPropagation();
  engine.pause();
});
btnMute.addEventListener('click', (e) => {
  e.stopPropagation();
  engine.toggleMute();
});

// Multi-touch safe Dash button (does not cancel joystick pointer)
btnDash.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  e.preventDefault();
  engine.triggerDash();
});

// Level-up reroll
btnReroll.addEventListener('click', () => engine.rerollUpgrades());

// Pause modal buttons
pauseToggleSound.addEventListener('click', () => engine.toggleMute());
pauseToggleHaptics.addEventListener('click', () => engine.toggleHaptics());
btnResume.addEventListener('click', () => engine.resume());
btnRestartPause.addEventListener('click', () => engine.startGame(selectedMode));
btnHomePause.addEventListener('click', () => engine.goHome());

// End modal buttons
btnContinueEndless.addEventListener('click', () => engine.continueEndless());
btnPlayAgain.addEventListener('click', () => engine.startGame(selectedMode));
btnHomeEnd.addEventListener('click', () => engine.goHome());

// Handle resize & phone rotation cleanly
function handleResize(): void {
  engine.resize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', handleResize);
window.addEventListener('orientationchange', () => {
  window.setTimeout(handleResize, 120);
});

updateStartRecords();
engine.startLoop();
