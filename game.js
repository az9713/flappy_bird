(() => {
  'use strict';

  // Canvas setup with HiDPI support
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  function setupHiDPI() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const cssW = canvas.clientWidth || canvas.width;
    const cssH = canvas.clientHeight || canvas.height;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  setupHiDPI();
  window.addEventListener('resize', setupHiDPI);

  // UI elements
  const scoreEl = document.getElementById('score');
  const bestEl = document.getElementById('best');
  const overlayEl = document.getElementById('overlay');
  const gameoverEl = document.getElementById('gameover');
  const startBtn = document.getElementById('startBtn');
  const retryBtn = document.getElementById('retryBtn');
  const finalScoreEl = document.getElementById('finalScore');
  const finalBestEl = document.getElementById('finalBest');

  // Game constants
  const W = 400;
  const H = 600;
  const GROUND_H = 80;
  const GRAVITY = 1400; // px/s^2
  const FLAP_VELOCITY = -360; // px/s
  const PIPE_GAP = 140;
  const PIPE_SPEED = 130; // px/s
  const PIPE_SPAWN_SECS = 1.25; // seconds between spawns
  const PIPE_WIDTH = 66;
  const BIRD_X = 100;
  const BIRD_SIZE = 24;

  // State
  let state = 'menu'; // 'menu' | 'playing' | 'paused' | 'gameover'
  let birdY = H / 2;
  let birdV = 0;
  let pipes = []; // {x, top, bottom, passed}
  let timeToNextPipe = PIPE_SPAWN_SECS;
  let score = 0;
  let best = Number(localStorage.getItem('flappy_best') || 0);
  let lastTime = 0;

  bestEl.textContent = `BEST ${best}`;

  function resetGame() {
    state = 'playing';
    birdY = H / 2;
    birdV = 0;
    pipes = [];
    timeToNextPipe = 0.5; // quicker first pipe
    score = 0;
    scoreEl.textContent = '0';
    overlayEl.classList.add('hidden');
    gameoverEl.classList.add('hidden');
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  // Input
  function flap() {
    if (state === 'menu') {
      resetGame();
    } else if (state === 'playing') {
      birdV = FLAP_VELOCITY;
    } else if (state === 'gameover') {
      resetGame();
    }
  }

  function togglePause() {
    if (state === 'playing') state = 'paused';
    else if (state === 'paused') state = 'playing';
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      flap();
    } else if (e.key.toLowerCase() === 'p') {
      togglePause();
    }
  });
  window.addEventListener('pointerdown', flap);
  startBtn.addEventListener('click', resetGame);
  retryBtn.addEventListener('click', resetGame);

  // Pipe helpers
  function spawnPipe() {
    // choose random gap center between margins
    const margin = 60;
    const gapCenter = margin + Math.random() * (H - GROUND_H - margin * 2);
    const topEnd = gapCenter - PIPE_GAP / 2;
    const bottomStart = gapCenter + PIPE_GAP / 2;
    pipes.push({ x: W + 30, top: topEnd, bottom: bottomStart, passed: false });
  }

  function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  // Drawing
  function drawBackground() {
    // sky
    ctx.fillStyle = '#89d6e8';
    ctx.fillRect(0, 0, W, H);

    // simple distant clouds
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 6; i++) {
      const x = (i * 70 + (Date.now() * 0.02) % W) % W;
      const y = 60 + (i % 3) * 40;
      ctx.beginPath();
      ctx.ellipse(x, y, 25, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 18, y + 4, 18, 10, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 18, y + 6, 16, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // ground
    ctx.fillStyle = '#ded895';
    ctx.fillRect(0, H - GROUND_H, W, GROUND_H);
    // ground stripes
    ctx.fillStyle = 'rgba(0,0,0,0.05)';
    for (let x = 0; x < W; x += 20) {
      ctx.fillRect(x, H - GROUND_H + 20, 10, 8);
    }
  }

  function drawBird(x, y) {
    // body
    ctx.save();
    const tilt = clamp(birdV / 400, -0.6, 0.6);
    ctx.translate(x + BIRD_SIZE / 2, y + BIRD_SIZE / 2);
    ctx.rotate(tilt);
    ctx.translate(-BIRD_SIZE / 2, -BIRD_SIZE / 2);
    ctx.fillStyle = '#ffdd57';
    ctx.strokeStyle = '#e0b200';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(0, 0, BIRD_SIZE, BIRD_SIZE, 6);
    ctx.fill();
    ctx.stroke();

    // wing
    ctx.fillStyle = '#ffd23c';
    ctx.beginPath();
    ctx.roundRect(6, 8, 12, 8, 4);
    ctx.fill();

    // beak
    ctx.fillStyle = '#ff9933';
    ctx.beginPath();
    ctx.moveTo(BIRD_SIZE - 2, BIRD_SIZE / 2 - 3);
    ctx.lineTo(BIRD_SIZE + 8, BIRD_SIZE / 2);
    ctx.lineTo(BIRD_SIZE - 2, BIRD_SIZE / 2 + 3);
    ctx.closePath();
    ctx.fill();

    // eye
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(16, 10, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(17, 10, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPipe(x, topEnd, bottomStart) {
    ctx.fillStyle = '#76c442';
    ctx.strokeStyle = '#5aa22f';
    ctx.lineWidth = 2;
    // top pipe
    ctx.beginPath();
    ctx.rect(x, 0, PIPE_WIDTH, topEnd);
    ctx.fill();
    ctx.stroke();
    // cap
    ctx.fillStyle = '#6ab83a';
    ctx.fillRect(x - 3, topEnd - 14, PIPE_WIDTH + 6, 14);
    // bottom pipe
    ctx.fillStyle = '#76c442';
    ctx.beginPath();
    ctx.rect(x, bottomStart, PIPE_WIDTH, H - GROUND_H - bottomStart);
    ctx.fill();
    ctx.stroke();
    // cap
    ctx.fillStyle = '#6ab83a';
    ctx.fillRect(x - 3, bottomStart, PIPE_WIDTH + 6, 14);
  }

  // Game loop
  function step(ts) {
    if (!lastTime) lastTime = ts;
    const dt = Math.min(0.033, (ts - lastTime) / 1000); // clamp delta
    lastTime = ts;

    if (state === 'playing') update(dt);
    render();
    requestAnimationFrame(step);
  }

  function update(dt) {
    // bird physics
    birdV += GRAVITY * dt;
    birdY += birdV * dt;

    // spawn pipes
    timeToNextPipe -= dt;
    if (timeToNextPipe <= 0) {
      spawnPipe();
      timeToNextPipe = PIPE_SPAWN_SECS;
    }

    // move pipes and check pass/collisions
    for (let i = pipes.length - 1; i >= 0; i--) {
      const p = pipes[i];
      p.x -= PIPE_SPEED * dt;
      // score when the bird crosses the center of pipe
      if (!p.passed && p.x + PIPE_WIDTH < BIRD_X) {
        p.passed = true;
        score += 1;
        scoreEl.textContent = String(score);
      }
      // remove off-screen pipes
      if (p.x + PIPE_WIDTH < -50) pipes.splice(i, 1);
    }

    // collisions with pipes
    const birdRect = { x: BIRD_X, y: birdY, w: BIRD_SIZE, h: BIRD_SIZE };
    for (const p of pipes) {
      // top
      if (rectsOverlap(birdRect.x, birdRect.y, birdRect.w, birdRect.h, p.x, 0, PIPE_WIDTH, p.top)
        || rectsOverlap(birdRect.x, birdRect.y, birdRect.w, birdRect.h, p.x, p.bottom, PIPE_WIDTH, H - GROUND_H - p.bottom)) {
        return onGameOver();
      }
    }

    // ground / ceiling
    if (birdY + BIRD_SIZE >= H - GROUND_H || birdY <= 0) {
      return onGameOver();
    }
  }

  function onGameOver() {
    state = 'gameover';
    if (score > best) {
      best = score;
      localStorage.setItem('flappy_best', String(best));
      bestEl.textContent = `BEST ${best}`;
    }
    finalScoreEl.textContent = `Score: ${score}`;
    finalBestEl.textContent = `Best: ${best}`;
    gameoverEl.classList.remove('hidden');
  }

  function render() {
    drawBackground();
    // pipes
    for (const p of pipes) drawPipe(p.x, p.top, p.bottom);
    // bird
    drawBird(BIRD_X, birdY);

    // overlays when paused or menu
    if (state === 'menu') {
      overlayEl.classList.remove('hidden');
    } else if (state === 'paused') {
      // pause veil
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused (press P to resume)', W / 2, H / 2);
    } else {
      overlayEl.classList.add('hidden');
    }
  }

  // Start loop
  requestAnimationFrame(step);
})();

