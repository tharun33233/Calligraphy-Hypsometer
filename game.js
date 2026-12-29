(() => {
  'use strict';

  const canvas = document.querySelector('#game');
  const ctx = canvas.getContext('2d');
  const screen = document.querySelector('#screen');
  const state = { width: 0, height: 0, lastTime: 0, time: 0, mode: 'loading' };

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
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  state.mode = 'ready';
  requestAnimationFrame(frame);
})();
