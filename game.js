(() => {
  'use strict';

  const canvas = document.querySelector('#game');
  const ctx = canvas.getContext('2d');
  const screen = document.querySelector('#screen');
  const state = { width: 0, height: 0, lastTime: 0, time: 0, mode: 'menu', view: 'menu' };
  const ui = document.querySelector('#interface');

  function startGame() {
    state.view = 'game';
    ui.innerHTML = '<section class="paper-panel compact-panel"><p class="eyebrow">G1429 · FIELD STUDY</p><h2>Practice room</h2><p class="panel-copy">The measuring rig is being prepared.</p><button data-action="back">← Return to title</button></section>';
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

  function renderGame() {}

  function showMenu() {
    state.view = 'menu';
    ui.innerHTML = `
      <section class="paper-panel menu-panel">
        <p class="eyebrow">THE CARTOGRAPHER'S FIELD STUDY</p>
        <h2>Read the height<br><em>between the lines.</em></h2>
        <p class="panel-copy">A quiet instrument. A careful hand. Four scrolls waiting to be measured.</p>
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
        <p class="panel-copy">Sound and progress options will be available here.</p>
        <button data-action="back">← Return to title</button>
      </section>`;
  }

  function handleUiClick(event) {
    const button = event.target.closest('button[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    if (action === 'play') startGame();
    if (action === 'tutorial') showTutorial();
    if (action === 'settings') showSettings();
    if (action === 'back') showMenu();
    if (action === 'exit') {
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
    paintPaper();
    renderGame();
    requestAnimationFrame(frame);
  }

  ui.addEventListener('click', handleUiClick);
  window.addEventListener('resize', resize);
  resize();
  showMenu();
  requestAnimationFrame(frame);
})();
