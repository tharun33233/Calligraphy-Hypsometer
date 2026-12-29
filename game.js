(() => {
  'use strict';

  const canvas = document.querySelector('#game');
  const ctx = canvas.getContext('2d');
  const screen = document.querySelector('#screen');
  const assets = {};
  const state = {
    width: 0, height: 0, lastTime: 0, time: 0, mode: 'loading', view: 'menu',
    angle: 42, targetAngle: 42, step: 0, shaft: 0, pointerDown: false, pointerDragged: false,
    pointerStart: null, feedback: '', levelIndex: 0, strokeMarks: [], timerRemaining: Infinity,
    maxTime: Infinity, combo: 0, maxCombo: 0, score: 0, bestScores: [], unlockedLevels: 1,
    completedLevels: [], completedShafts: new Set(), progressRecorded: false,
    soundEnabled: true, soundVolume: 0.35, audioContext: null, effects: [], saveNotice: '',
    guideOpen: true, guideCache: ''
  };
  const levels = [
    { name: 'Parchment Practice Studio', objective: 'Practice 4 marked elevations. This room has no clock or ink hazards.', shafts: 1, angles: [42, 51, 34, 63], time: 0, precision: 5, hazards: false },
    { name: 'Blotting Ink Workshop', objective: 'Record 6 elevations across 2 shafts, then enter the unlocked exit.', shafts: 2, angles: [40, 55, 33, 62, 47, 29], shaftsForSteps: [0, 0, 0, 1, 1, 1], time: 75, precision: 5, hazards: true, exitRequired: true },
    { name: 'Illuminated Scroll Archive', objective: 'Follow 9 targets across 3 shafts within a ±3° alignment window.', shafts: 3, angles: [38, 58, 31, 65, 44, 27, 52, 36, 61], shaftsForSteps: [0, 1, 2, 0, 1, 2, 0, 1, 2], time: 120, precision: 3, hazards: true },
    { name: 'Grand Calligraphy Atelier', objective: 'Record 12 targets across 4 shafts within ±2°, then enter the exit.', shafts: 4, angles: [37, 61, 29, 54, 42, 68, 33, 57, 25, 49, 64, 35], shaftsForSteps: [0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3], time: 150, precision: 2, hazards: true, exitRequired: true, masterTrial: true }
  ];

  function currentLevel() { return levels[state.levelIndex]; }
  function loadAsset(path) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Unable to load game asset: ' + path));
      image.src = path;
    });
  }
  function loadAssets() {
    state.mode = 'loading';
    state.view = 'loading';
    ui.innerHTML = '<section class="paper-panel compact-panel"><p class="eyebrow">G1429 · FIELD NOTES</p><h2>Unfurling the scroll…</h2><p class="panel-copy">Preparing the atelier.</p></section>';
    return loadAsset('assets/atelier-seal.svg').then(image => { assets.seal = image; });
  }
  function loadProgress() {
    try {
      const saved = localStorage.getItem('g1429.progress.v1');
      if (!saved) return;
      const data = JSON.parse(saved);
      if (!data || !Number.isInteger(data.unlockedLevels) || !Array.isArray(data.bestScores) ||
          !Array.isArray(data.completedLevels) || typeof data.soundEnabled !== 'boolean' ||
          !Number.isFinite(data.soundVolume) || data.soundVolume < 0 || data.soundVolume > 1) {
        throw new Error('Saved progress has an invalid format.');
      }
      state.unlockedLevels = Math.max(1, Math.min(levels.length, data.unlockedLevels));
      state.bestScores = levels.map((_, index) => Number.isFinite(data.bestScores[index]) && data.bestScores[index] >= 0 ? data.bestScores[index] : 0);
      state.completedLevels = levels.map((_, index) => data.completedLevels[index] === true);
      state.soundEnabled = data.soundEnabled;
      state.soundVolume = data.soundVolume;
    } catch (error) {
      console.warn('Saved progress could not be loaded:', error);
      state.saveNotice = 'Saved progress could not be loaded; this session will start fresh.';
    }
  }
  function saveProgress() {
    try {
      localStorage.setItem('g1429.progress.v1', JSON.stringify({
        unlockedLevels: state.unlockedLevels,
        completedLevels: state.completedLevels,
        bestScores: state.bestScores,
        soundEnabled: state.soundEnabled,
        soundVolume: state.soundVolume
      }));
      state.saveNotice = '';
    } catch (error) {
      console.error('Progress could not be saved:', error);
      state.saveNotice = 'Progress could not be saved in this browser.';
    }
  }
  function shaftForStep(step, level = currentLevel()) {
    return level.shaftsForSteps ? level.shaftsForSteps[step] : Math.floor(step / Math.ceil(level.angles.length / level.shafts));
  }
  function stepsForShaft(shaft, level = currentLevel()) {
    return level.angles.map((_, index) => index).filter(index => shaftForStep(index, level) === shaft);
  }
  function localStepIndex(step, level = currentLevel()) {
    return stepsForShaft(shaftForStep(step, level), level).indexOf(step);
  }
  function shaftPosition(index, level = currentLevel()) {
    return level.shafts === 1 ? state.width * .7 : state.width * (.54 + index * (.34 / (level.shafts - 1)));
  }
  const ui = document.querySelector('#interface');

  function startGame() {
    playSound('page');
    state.view = 'game';
    state.mode = 'playing';
    state.angle = 42;
    state.targetAngle = currentLevel().angles[0];
    state.step = 0;
    state.shaft = 0;
    state.feedback = '';
    state.strokeMarks = [];
    state.timerRemaining = currentLevel().time || Infinity;
    state.maxTime = state.timerRemaining;
    state.lowTimeSounded = false;
    state.combo = 0;
    state.maxCombo = 0;
    state.score = 0;
    state.completedShafts = new Set();
    state.progressRecorded = false;
    state.effects = [];
    state.view = 'game';
    state.guideOpen = true;
    state.guideCache = '';
    ui.innerHTML = '<div class="game-tools"><button data-action="guide" id="guide-toggle" aria-pressed="true">Guide</button><button data-action="pause" aria-label="Pause">Ⅱ</button><button data-action="restart">↻</button><button data-action="back">Menu</button></div><div class="aim-readout" id="aim-readout">SIGHT · 42°</div><aside class="player-guide" id="player-guide" aria-live="polite"><div class="player-guide-head"><span>FIELD COMPANION</span><button data-action="guide" id="guide-hide" aria-label="Hide player guide">×</button></div><small id="guide-objective"></small><b id="guide-step">NEXT MEASURE</b><p id="guide-message"></p><small id="guide-tip"></small></aside><div class="hud" aria-live="polite"><span>STEP <b id="hud-progress">0 / 4</b></span><span>SHAFT <b id="hud-shaft">01</b></span><span>TIME <b id="hud-time">∞</b></span><span>COMBO <b id="hud-combo">0</b></span><span>SCORE <b id="hud-score">0</b></span><span id="hud-status">READY</span></div>';
  }

  function showTutorial() {
    state.view = 'tutorial';
    ui.innerHTML = `
      <section class="paper-panel guide-panel">
        <p class="eyebrow">FIELD GUIDE · 01</p><h2>Measure with care.</h2>
        <div class="guide-copy">
          <p><b>01 · ALIGN</b> Match the brass sight to the marked elevation. Switch vertical shafts as you work.</p>
          <p><b>02 · MEASURE</b> Press <kbd>Space</kbd> or click the instrument to draw a confirming stroke. Each step counts once.</p>
          <p><b>03 · KEEP IT CLEAN</b> Accurate strokes build a combo and extend the clock. Ink blots can obstruct your route; watch their warning marks.</p>
        </div>
        <div class="guide-controls"><span><kbd>←</kbd> <kbd>→</kbd> align</span><span><kbd>↑</kbd> shaft</span><span><kbd>Space</kbd> stroke</span><span><kbd>Esc</kbd> pause</span><span>Mouse: drag the dial, click to stroke</span></div>
        <div class="guide-actions"><button data-action="back">← Menu</button><button class="primary" data-action="play">Start Game →</button></div>
      </section>`;
  }

  function drawRig() {
    const w = state.width;
    const h = state.height;
    const baseX = w * .28;
    const baseY = h * .75;
    const length = Math.min(w, h) * .28;
    const radians = -state.angle * Math.PI / 180;
    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.fillStyle = '#79522d';
    ctx.fillRect(-28, 0, 56, 9);
    ctx.fillRect(-5, -12, 10, 14);
    ctx.strokeStyle = '#72502c';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(Math.cos(radians) * length, Math.sin(radians) * length); ctx.stroke();
    ctx.strokeStyle = '#c39144'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(Math.cos(radians) * length, Math.sin(radians) * length); ctx.stroke();
    ctx.fillStyle = '#a63c26';
    ctx.beginPath(); ctx.arc(Math.cos(radians) * length, Math.sin(radians) * length, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  function renderGame() {
    if (state.view !== 'game') return;
    state.targetAngle = currentLevel().angles[Math.min(state.step, currentLevel().angles.length - 1)];
    const w = state.width;
    const h = state.height;
    ctx.fillStyle = 'rgba(77, 52, 29, .24)';
    ctx.fillRect(0, h * .78, w, h * .22);
    ctx.fillStyle = '#8b6740';
    ctx.fillRect(0, h * .78, w, 2);
    ctx.fillStyle = '#e2c99a';
    ctx.fillRect(w * .04, h * .12, w * .92, h * .66);
    ctx.fillStyle = 'rgba(77, 52, 29, .20)';
    ctx.fillRect(w * .04, h * .78, w * .92, h * .22);
    ctx.fillStyle = '#8b6740';
    ctx.fillRect(w * .04, h * .78, w * .92, 2);
    const level = currentLevel();
    const shaftPositions = [];
    for (let s = 0; s < level.shafts; s++) {
      const shaftX = shaftPosition(s, level);
      shaftPositions.push(shaftX);
      ctx.fillStyle = s === state.shaft % level.shafts ? 'rgba(89, 61, 36, .16)' : 'rgba(89, 61, 36, .08)';
      ctx.fillRect(shaftX - 32, h * .17, 64, h * .61);
      ctx.fillStyle = '#86643d';
      ctx.fillRect(shaftX - 36, h * .17, 4, h * .61);
      ctx.fillRect(shaftX + 32, h * .17, 4, h * .61);
      const stepsPerShaft = Math.ceil(level.angles.length / level.shafts);
      const shaftSteps = stepsForShaft(s, level);
      for (let i = 0; i < shaftSteps.length; i++) {
        const index = shaftSteps[i];
        const markerY = h * (.31 + i * (.4 / Math.max(shaftSteps.length - 1, 1)));
        ctx.strokeStyle = index < state.step ? '#4d7554' : index === state.step && s === shaftForStep(state.step, level) ? '#a63c26' : '#9d7a4c';
        ctx.lineWidth = index === state.step ? 3 : 1;
        ctx.beginPath(); ctx.moveTo(shaftX - 24, markerY); ctx.lineTo(shaftX + 24, markerY); ctx.stroke();
        if (index < state.step) {
          ctx.strokeStyle = '#456c4b';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(shaftX - 19, markerY - 4); ctx.lineTo(shaftX + 18, markerY + 4); ctx.stroke();
        }
      }
    }
    if (state.levelIndex >= 1) {
      ctx.strokeStyle = '#8d6840';
      ctx.lineWidth = 6;
      for (let shelf = 0; shelf < 3; shelf++) {
        const shelfY = h * (.2 + shelf * .22);
        ctx.beginPath(); ctx.moveTo(w * .09, shelfY); ctx.lineTo(w * .48, shelfY); ctx.stroke();
        ctx.fillStyle = '#c9a974';
        ctx.fillRect(w * (.1 + shelf * .09), shelfY - 27, w * .07, 23);
      }
    }
    if (state.levelIndex >= 2) {
      ctx.fillStyle = 'rgba(64, 105, 88, .18)';
      ctx.fillRect(w * .05, h * .72, w * .9, h * .035);
      ctx.fillStyle = '#d1ac61';
      ctx.shadowColor = '#f3d37e';
      ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(w * .28, h * .75, 12, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#71502c';
      ctx.font = '9px "DM Mono", monospace';
      ctx.fillText('MASTER SIGHT', w * .23, h * .69);
    }
    if (state.levelIndex >= 3) {
      ctx.strokeStyle = '#b58a4d';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(w * .43, h * .49, 39, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(w * .43, h * .49, 30, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#a63c26';
      ctx.shadowColor = state.step === currentLevel().angles.length ? '#bce6a8' : '#dc8c59';
      ctx.shadowBlur = 14;
      ctx.fillStyle = state.step === currentLevel().angles.length ? '#4d7554' : '#a63c26';
      ctx.beginPath(); ctx.arc(w * .43, h * .49, 5, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#63462a';
      ctx.font = '9px "DM Mono", monospace';
      ctx.fillText('MASTER STATION', w * .385, h * .59);
      ctx.fillStyle = 'rgba(68, 45, 28, .12)';
      ctx.fillRect(w * .05, h * .22, w * .9, 3);
    }
    if (level.hazards) {
      for (let shaft = 0; shaft < level.shafts; shaft++) {
        const hazard = hazardPosition(shaft);
        ctx.save();
        ctx.strokeStyle = '#a63c2680';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(hazard.x, hazard.y, 22, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#302019';
        ctx.beginPath(); ctx.ellipse(hazard.x, hazard.y, 13, 17, .15, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(hazard.x + 8, hazard.y + 13, 5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    if (level.exitRequired && state.step === level.angles.length) {
      ctx.fillStyle = '#4d7554';
      ctx.fillRect(w * .86, h * .64, 15, h * .14);
      ctx.fillStyle = '#f0dfbd';
      ctx.fillText('EXIT', w * .855, h * .81);
    }
    drawRig();
    ctx.fillStyle = '#664a2f';
    ctx.font = '11px "DM Mono", monospace';
    ctx.fillStyle = '#4f3924';
    ctx.font = '600 16px "Playfair Display", Georgia, serif';
    ctx.fillText(currentLevel().name, w * .07, h * .09);
    ctx.font = '11px "DM Mono", monospace';
    ctx.fillText(level.hazards ? 'INK WORKSHOP · WATCH THE BLOTTING' : 'PRACTICE SHAFT · NO SPILLS', shaftPositions[state.shaft % level.shafts] - 78, h * .13);
    ctx.fillStyle = '#a63c26';
    ctx.font = '10px "DM Mono", monospace';
    const requiredShaft = shaftForStep(Math.min(state.step, level.angles.length - 1), level);
    const activeSteps = stepsForShaft(requiredShaft, level);
    const activeLocalStep = localStepIndex(Math.min(state.step, level.angles.length - 1), level);
    const targetY = h * (.31 + activeLocalStep * (.4 / Math.max(activeSteps.length - 1, 1)));
    ctx.fillText('TARGET ' + state.targetAngle + '°', shaftPositions[requiredShaft] + 42, targetY + 4);
    ctx.strokeStyle = Math.abs(state.angle - state.targetAngle) <= currentLevel().precision ? '#4d7554' : '#a63c26';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * .28, h * .75 - 6, 25, -Math.PI * .9, -Math.PI * .42);
    ctx.stroke();
    ctx.fillText('SIGHT ' + Math.round(state.angle) + '°', w * .1, h * .86);
    renderEffects();
    updateHud();
  }

  function updateHud() {
    const progress = document.querySelector('#hud-progress');
    const shaft = document.querySelector('#hud-shaft');
    const status = document.querySelector('#hud-status');
    const aim = document.querySelector('#aim-readout');
    const timer = document.querySelector('#hud-time');
    const combo = document.querySelector('#hud-combo');
    const score = document.querySelector('#hud-score');
    if (progress) progress.textContent = Math.min(state.step, currentLevel().angles.length) + ' / ' + currentLevel().angles.length;
    if (shaft) shaft.textContent = String(state.shaft + 1).padStart(2, '0');
    if (status) status.textContent = state.feedback || (Math.abs(state.angle - state.targetAngle) <= currentLevel().precision ? 'ALIGNED' : 'ALIGN SIGHT');
    if (aim) aim.textContent = 'SIGHT · ' + Math.round(state.angle) + '°';
    if (timer) timer.textContent = Number.isFinite(state.timerRemaining) ? Math.ceil(state.timerRemaining) + 's' : '∞';
    if (combo) combo.textContent = String(state.combo);
    if (score) score.textContent = String(state.score);
    const hud = document.querySelector('.hud');
    if (hud) hud.classList.toggle('low-time', state.timerRemaining <= 15);
    updatePlayerGuide();
  }

  function updatePlayerGuide() {
    const panel = document.querySelector('#player-guide');
    const toggle = document.querySelector('#guide-toggle');
    if (!panel) return;
    panel.hidden = !state.guideOpen;
    if (toggle) toggle.setAttribute('aria-pressed', String(state.guideOpen));
    if (!state.guideOpen) return;

    const level = currentLevel();
    const total = level.angles.length;
    let phase;
    let message;
    let tip;
    if (state.step >= total) {
      phase = 'MEASUREMENTS COMPLETE';
      message = level.exitRequired
        ? 'All marks are recorded. Select “Enter the exit” to finish this scroll.'
        : 'All marks are recorded. Your results are ready.';
      tip = 'You can still pause or restart from the controls above.';
    } else {
      const step = state.step;
      const requiredShaft = shaftForStep(step, level);
      const target = level.angles[step];
      const difference = Math.abs(state.angle - target);
      phase = 'STEP ' + (step + 1) + ' OF ' + total + ' · SHAFT ' + (requiredShaft + 1);
      if (state.shaft !== requiredShaft) {
        message = 'Switch to shaft ' + (requiredShaft + 1) + ' to reach this mark. Use ↑ / ↓ or press ' + (requiredShaft + 1) + '.';
        tip = 'Each shaft has its own sequence; follow the highlighted target.';
      } else if (level.hazards && isHazardAtTarget()) {
        message = 'A moving ink blot is covering the target. Wait for it to clear; your progress is safe.';
        tip = 'Watch the dashed warning ring, then make the stroke when it moves away.';
      } else if (difference > level.precision) {
        message = 'Align the sight to ' + target + '°. You are at ' + Math.round(state.angle) + '°; get within ±' + level.precision + '°.';
        tip = 'Tap ← / → or A / D to adjust, or drag across the canvas.';
      } else {
        message = 'Aligned at ' + Math.round(state.angle) + '°. Make one clean stroke to record this elevation.';
        tip = 'Press Space or click the canvas. A clean chain adds score and time.';
      }
      if (Number.isFinite(state.timerRemaining) && state.timerRemaining <= 15) {
        tip = 'Low time: prioritize the marked angle. Each clean stroke restores 4 seconds.';
      }
    }

    const stepLabel = document.querySelector('#guide-step');
    const messageLabel = document.querySelector('#guide-message');
    const tipLabel = document.querySelector('#guide-tip');
    const objective = level.objective;
    const content = objective + '|' + phase + '|' + message + '|' + tip;
    if (content !== state.guideCache) {
      state.guideCache = content;
      const objectiveLabel = document.querySelector('#guide-objective');
      if (stepLabel) stepLabel.textContent = phase;
      if (messageLabel) messageLabel.textContent = message;
      if (tipLabel) tipLabel.textContent = tip;
      if (objectiveLabel) objectiveLabel.textContent = objective;
    }
  }

  function togglePlayerGuide() {
    state.guideOpen = !state.guideOpen;
    updatePlayerGuide();
  }

  function renderEffects() {
    state.effects = state.effects.filter(effect => effect.age < effect.duration);
    for (const effect of state.effects) {
      const progress = effect.age / effect.duration;
      ctx.globalAlpha = 1 - progress;
      ctx.strokeStyle = '#d1a34e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, 7 + progress * 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function showGameOver() {
    state.mode = 'game-over';
    state.feedback = 'TIME EXPIRED';
    playSound('warning');
    ui.insertAdjacentHTML('beforeend', '<section class="paper-panel compact-panel result-panel"><p class="eyebrow">THE INK HAS SET</p><h2>Time is up.</h2><p class="panel-copy">The measurement sequence is unfinished. Reset your instrument and try again.</p><button class="primary" data-action="restart">Retry sequence</button><button data-action="back">Return to title</button></section>');
  }
  function togglePause() {
    if (state.mode === 'playing') {
      state.mode = 'paused';
      ui.insertAdjacentHTML('beforeend', '<section class="paper-panel compact-panel pause-panel"><p class="eyebrow">THE INK RESTS</p><h2>Paused</h2><p class="panel-copy">Take a breath before the next measure.</p><button class="primary" data-action="resume">Resume</button><button data-action="restart">Restart</button><button data-action="back">Return to title</button></section>');
    } else if (state.mode === 'paused') {
      state.mode = 'resumed';
      ui.querySelector('.pause-panel')?.remove();
    }
  }

  function handleKey(event) {
    if (event.key === 'Escape') { togglePause(); return; }
    if (event.repeat && event.code === 'Space') return;
    if (state.view !== 'game' || state.mode !== 'playing') return;
    if (event.key.toLowerCase() === 'h') { togglePlayerGuide(); return; }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) event.preventDefault();
    if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'a') { state.angle = Math.max(10, state.angle - 1.5); state.feedback = ''; }
    if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'd') { state.angle = Math.min(80, state.angle + 1.5); state.feedback = ''; }
    if (event.key === 'ArrowUp') state.shaft = Math.max(0, state.shaft - 1);
    if (event.key === 'ArrowDown') state.shaft = Math.min(currentLevel().shafts - 1, state.shaft + 1);
    if (/^[1-4]$/.test(event.key)) state.shaft = Math.min(currentLevel().shafts - 1, Number(event.key) - 1);
    if (event.code === 'Space') { event.preventDefault(); attemptMeasurement(); }
    if (event.key.toLowerCase() === 'r') startGame();
    const readout = document.querySelector('#aim-readout');
    if (readout) readout.textContent = 'SIGHT · ' + Math.round(state.angle) + '°';
  }

  function handlePointerMove(event) {
    if (!state.pointerDown || state.mode !== 'playing') return;
    const bounds = canvas.getBoundingClientRect();
    const ratio = (event.clientX - bounds.left) / bounds.width;
    state.angle = Math.max(10, Math.min(80, Math.round(10 + ratio * 70)));
  }

  function attemptMeasurement() {
    if (state.mode !== 'playing') return;
    const steps = currentLevel().angles;
    if (state.step >= steps.length) return;
    state.targetAngle = steps[state.step];
    if (state.shaft !== shaftForStep(state.step)) {
      state.feedback = 'SWITCH TO SHAFT ' + String(shaftForStep(state.step) + 1).padStart(2, '0');
      state.combo = 0;
      return;
    }
    if (currentLevel().hazards && isHazardAtTarget()) {
      state.feedback = 'INK SPILL · WAIT FOR CLEAR';
      state.combo = 0;
      playSound('warning');
      return;
    }
    if (Math.abs(state.angle - state.targetAngle) > currentLevel().precision) {
      state.feedback = 'SLOPPY STROKE · RE-ALIGN';
      state.combo = 0;
      playSound('error');
      return;
    }
    state.strokeMarks.push(state.step);
    const effectY = state.height * (.31 + localStepIndex(state.step) * (.4 / Math.max(stepsForShaft(shaftForStep(state.step)).length - 1, 1)));
    state.effects.push({ x: shaftPosition(shaftForStep(state.step)), y: effectY, age: 0, duration: .65 });
    playSound('stroke');
    const accuracyBonus = Math.round((currentLevel().precision - Math.abs(state.angle - state.targetAngle)) * 15);
    state.step++;
    state.combo++;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    state.score += 100 + accuracyBonus + state.combo * 20;
    const shaft = shaftForStep(state.step - 1);
    if (!state.completedShafts.has(shaft) && stepsForShaft(shaft).every(index => index < state.step)) {
      state.completedShafts.add(shaft);
      state.score += 200;
    }
    if (Number.isFinite(state.timerRemaining)) {
      state.timerRemaining = Math.min(state.maxTime + 20, state.timerRemaining + 4);
    }
    state.feedback = 'CLEAN STROKE · RECORDED';
    if (state.step === steps.length) {
      if (currentLevel().exitRequired) showExitGate();
      else showResults();
    }
  }

  function showExitGate() {
    state.mode = 'exit-ready';
    ui.insertAdjacentHTML('beforeend', '<section class="paper-panel compact-panel result-panel"><p class="eyebrow">ALL MEASUREMENTS VERIFIED</p><h2>The way is clear.</h2><p class="panel-copy">The workshop exit is unlocked. Reach the green seal to finish this scroll.</p><button class="primary" data-action="exit">Enter the exit →</button></section>');
  }

  function hazardPosition(index) {
    const level = currentLevel();
    const x = shaftPosition(index, level);
    const y = state.height * (.47 + Math.sin(state.time * 1.05 + index * 1.4) * .16);
    return { x, y };
  }

  function isHazardAtTarget() {
    const requiredShaft = shaftForStep(Math.min(state.step, currentLevel().angles.length - 1));
    const hazard = hazardPosition(requiredShaft);
    const targetY = state.height * (.31 + localStepIndex(Math.min(state.step, currentLevel().angles.length - 1)) * (.4 / Math.max(stepsForShaft(requiredShaft).length - 1, 1)));
    const targetX = shaftPosition(requiredShaft);
    return Math.hypot(hazard.x - targetX, hazard.y - targetY) < 28;
  }

  function showResults() {
    ui.querySelectorAll('.result-panel').forEach(panel => panel.remove());
    const isLast = state.levelIndex === levels.length - 1;
    state.mode = isLast ? 'victory' : 'level-complete';
    if (!state.progressRecorded) {
      playSound('win');
      state.progressRecorded = true;
      state.completedLevels[state.levelIndex] = true;
      state.bestScores[state.levelIndex] = Math.max(state.bestScores[state.levelIndex] || 0, state.score);
      state.unlockedLevels = Math.max(state.unlockedLevels, Math.min(levels.length, state.levelIndex + 2));
      saveProgress();
    }
    const canAdvance = !isLast && state.levelIndex + 1 < state.unlockedLevels;
    const heading = isLast ? 'The atlas is complete.' : currentLevel().name;
    const eyebrow = isLast ? 'FINAL VICTORY' : 'SCROLL COMPLETE';
    const nextLabel = isLast ? 'Start a new atlas' : canAdvance ? 'Next Level →' : 'Measure again';
    const nextAction = isLast ? 'new-atlas' : canAdvance ? 'next' : 'restart';
    const summary = isLast ? 'The Grand Atelier is signed. Every scroll in the atlas is complete.' : 'Every elevation has been recorded with a clean stroke.';
    ui.insertAdjacentHTML('beforeend', `<section class="paper-panel compact-panel result-panel" aria-live="polite"><p class="eyebrow">${eyebrow}</p><h2>${heading}</h2><p class="panel-copy">${summary}</p><div class="result-score"><span>SCORE <b>${state.score}</b></span><span>BEST <b>${state.bestScores[state.levelIndex]}</b></span></div><div class="result-score"><span>MEASURES <b>${state.step} / ${currentLevel().angles.length}</b></span><span>BEST CHAIN <b>${state.maxCombo}</b></span></div><button class="primary" data-action="${nextAction}">${nextLabel}</button><button data-action="back">Return to title</button></section>`);
  }

  canvas.addEventListener('pointerdown', event => {
    state.pointerDown = true;
    state.pointerDragged = false;
    state.pointerStart = { x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (state.pointerDown && state.pointerStart && Math.hypot(event.clientX - state.pointerStart.x, event.clientY - state.pointerStart.y) > 4) state.pointerDragged = true;
    handlePointerMove(event);
  });
  canvas.addEventListener('pointerup', () => {
    if (state.mode === 'playing' && !state.pointerDragged) attemptMeasurement();
    state.pointerDown = false;
    state.pointerStart = null;
  });

  function showMenu() {
    state.view = 'menu';
    state.mode = 'menu';
    ui.innerHTML = `
      <section class="paper-panel menu-panel">
        <p class="eyebrow">THE CARTOGRAPHER'S FIELD STUDY</p>
        <h2>Read the height<br><em>between the lines.</em></h2>
        <p class="panel-copy">A quiet instrument. A careful hand. Four scrolls waiting to be measured.</p>
        <label class="level-picker">SELECT A SCROLL
          <select id="level-select">${levels.slice(0, state.unlockedLevels).map((level, index) => `<option value="${index}" ${index === state.levelIndex ? 'selected' : ''}>${String(index + 1).padStart(2, '0')} · ${level.name}</option>`).join('')}</select>
        </label>
        ${state.saveNotice ? `<p class="save-notice" role="status">${state.saveNotice}</p>` : ''}
        <nav class="menu-actions" aria-label="Main menu">
          <button class="primary" data-action="play">Begin measuring <span>→</span></button>
          <button data-action="tutorial">Field guide</button>
          <button data-action="settings">Settings</button>
          <button class="quiet" data-action="exit">Leave the atelier</button>
        </nav>
        <span class="seal" aria-hidden="true">G<br>1429</span>
      </section>`;
  }

  function showSettings() {
    state.view = 'settings';
    ui.innerHTML = `
      <section class="paper-panel compact-panel">
        <p class="eyebrow">PREFERENCES</p><h2>Atelier settings</h2>
        <label class="setting-row"><span>Sound effects</span><input id="sound-enabled" type="checkbox" ${state.soundEnabled ? 'checked' : ''}></label>
        <label class="setting-row"><span>Volume</span><input id="sound-volume" type="range" min="0" max="1" step=".05" value="${state.soundVolume}"><output id="volume-value">${Math.round(state.soundVolume * 100)}%</output></label>
        <p class="panel-copy progress-summary">Scrolls unlocked: ${state.unlockedLevels} / ${levels.length}</p>
        ${state.saveNotice ? `<p class="save-notice" role="status">${state.saveNotice}</p>` : ''}
        <button data-action="reset-progress">Reset saved progress</button>
        <button data-action="back">← Return to title</button>
      </section>`;
  }

  function playSound(kind) {
    if (!state.soundEnabled || state.soundVolume <= 0) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    if (!state.audioContext) state.audioContext = new AudioContext();
    const audio = state.audioContext;
    if (audio.state === 'suspended') audio.resume().catch(error => console.warn('Audio could not resume:', error));
    const tones = { page: [330, .14], stroke: [590, .1], warning: [190, .22], error: [145, .16], win: [740, .25] };
    const [frequency, duration] = tones[kind] || tones.stroke;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const now = audio.currentTime;
    oscillator.type = kind === 'warning' || kind === 'error' ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(Math.max(.0001, state.soundVolume * .12), now);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }

  function handleSettingsInput(event) {
    if (event.target.id === 'sound-enabled') state.soundEnabled = event.target.checked;
    if (event.target.id === 'sound-volume') {
      state.soundVolume = Number(event.target.value);
      const output = document.querySelector('#volume-value');
      if (output) output.value = Math.round(state.soundVolume * 100) + '%';
    }
    if (event.target.id === 'sound-enabled' || event.target.id === 'sound-volume') saveProgress();
  }

  function handleUiClick(event) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'play') {
      const selectedLevel = document.querySelector('#level-select');
      state.levelIndex = selectedLevel ? Math.min(Number(selectedLevel.value), state.unlockedLevels - 1) : state.unlockedLevels - 1;
      startGame();
    }
    if (action === 'tutorial') showTutorial();
    if (action === 'settings') showSettings();
    if (action === 'back') showMenu();
    if (action === 'pause') togglePause();
    if (action === 'resume') togglePause();
    if (action === 'guide') togglePlayerGuide();
    if (action === 'restart') startGame();
    if (action === 'next') {
      state.levelIndex = Math.min(state.levelIndex + 1, levels.length - 1);
      startGame();
    }
    if (action === 'new-atlas') {
      state.levelIndex = 0;
      startGame();
    }
    if (action === 'reset-progress' && window.confirm('Reset all unlocked scrolls, completed levels, and best scores? This cannot be undone.')) {
      state.unlockedLevels = 1;
      state.bestScores = [];
      state.completedLevels = [];
      state.levelIndex = 0;
      saveProgress();
      showSettings();
    }
    if (action === 'exit' && state.view === 'game') showResults();
    else if (action === 'exit') {
      button.textContent = 'You may close this tab';
      window.setTimeout(() => { if (state.view === 'menu') showMenu(); }, 1800);
    }
  }

  function resize() {
    const bounds = screen.getBoundingClientRect();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    state.width = bounds.width;
    state.height = bounds.height;
    canvas.width = Math.round(bounds.width * ratio);
    canvas.height = Math.round(bounds.height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function paintPaper() {
    const gradient = ctx.createLinearGradient(0, 0, state.width, state.height);
    gradient.addColorStop(0, '#f1e4c4');
    gradient.addColorStop(.52, '#e8d4a9');
    gradient.addColorStop(1, '#dfc797');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, state.width, state.height);
    ctx.strokeStyle = 'rgba(107, 70, 38, .08)';
    ctx.lineWidth = 1;
    for (let y = 18; y < state.height; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(state.width, y);
      ctx.stroke();
    }
  }

  function frame(timestamp) {
    const delta = Math.min((timestamp - (state.lastTime || timestamp)) / 1000, .05);
    state.lastTime = timestamp;
    state.time += delta;
    if (state.mode === 'resumed') state.mode = 'playing';
    state.effects.forEach(effect => { effect.age += delta; });
    if (state.view === 'game' && state.mode === 'playing' && Number.isFinite(state.timerRemaining)) {
      state.timerRemaining = Math.max(0, state.timerRemaining - delta);
      if (state.timerRemaining <= 15 && !state.lowTimeSounded) {
        state.lowTimeSounded = true;
        playSound('warning');
      }
      if (state.timerRemaining === 0) showGameOver();
    }
    paintPaper();
    if (state.view === 'menu') {
      ctx.globalAlpha = .12 + Math.sin(state.time * .8) * .04;
      ctx.fillStyle = '#3a271b';
      ctx.beginPath();
      ctx.ellipse(state.width * .86, state.height * .18, 12, 8, Math.sin(state.time * .3) * .15, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      if (assets.seal) ctx.drawImage(assets.seal, state.width * .82, state.height * .18, 54, 54);
    }
    renderGame();
    requestAnimationFrame(frame);
  }

  ui.addEventListener('click', handleUiClick);
  ui.addEventListener('input', handleSettingsInput);
  window.addEventListener('keydown', handleKey);
  window.addEventListener('resize', resize);
  resize();
  loadProgress();
  loadAssets().then(showMenu).catch(error => {
    console.error(error);
    state.mode = 'error';
    state.view = 'error';
    ui.innerHTML = '<section class="paper-panel compact-panel"><p class="eyebrow">ATELIER UNAVAILABLE</p><h2>Could not prepare the game.</h2><p class="panel-copy">Check that the local asset files are present, then reload this page.</p></section>';
  });
  requestAnimationFrame(frame);
})();
