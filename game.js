// Glacier - Floe Rheostat
// Phase 1: Canvas setup, game state, and initialization loop.

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const statusText = document.getElementById("statusText");

const gameState = {
  initialized: false,
  running: false,
  lastTime: 0,
  elapsed: 0,
  rheostat: 0.5, // Normalized placeholder control value (0..1)
  floes: [],
};

function setupCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = LOGICAL_WIDTH * dpr;
  canvas.height = LOGICAL_HEIGHT * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function createInitialFloes() {
  const specs = [
    { x: 160, y: 190, w: 120, h: 46, speed: 12, phase: 0.2 },
    { x: 460, y: 270, w: 160, h: 58, speed: 9, phase: 1.4 },
    { x: 760, y: 210, w: 110, h: 40, speed: 15, phase: 2.7 },
    { x: 300, y: 390, w: 145, h: 50, speed: 10, phase: 3.9 },
    { x: 690, y: 380, w: 130, h: 44, speed: 13, phase: 5.1 },
  ];

  gameState.floes = specs.map((floe) => ({ ...floe }));
}

function initGame() {
  setupCanvas();
  createInitialFloes();
  gameState.initialized = true;
  gameState.running = true;
  gameState.lastTime = performance.now();

  if (statusText) {
    statusText.textContent = "Game initialized — canvas ready.";
  }

  requestAnimationFrame(gameLoop);
}

function update(dt) {
  gameState.elapsed += dt;

  for (const floe of gameState.floes) {
    floe.x += floe.speed * dt;
    if (floe.x - floe.w / 2 > LOGICAL_WIDTH + 20) {
      floe.x = -floe.w / 2 - 20;
    }
  }
}

function drawWaterBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  gradient.addColorStop(0, "#0c2d42");
  gradient.addColorStop(0.5, "#113d59");
  gradient.addColorStop(1, "#092130");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Subtle horizontal current lines
  ctx.strokeStyle = "rgba(168, 216, 240, 0.08)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const y = 70 + i * 62;
    const offset = Math.sin(gameState.elapsed * 0.7 + i) * 18;
    ctx.beginPath();
    ctx.moveTo(40 + offset, y);
    ctx.lineTo(LOGICAL_WIDTH - 40 + offset, y);
    ctx.stroke();
  }
}

function drawFloe(floe) {
  const bob = Math.sin(gameState.elapsed * 1.4 + floe.phase) * 3;
  const x = floe.x - floe.w / 2;
  const y = floe.y - floe.h / 2 + bob;

  // Underwater shadow
  ctx.fillStyle = "rgba(4, 18, 28, 0.35)";
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 10, floe.w, floe.h, 14);
  ctx.fill();

  // Ice side edge
  ctx.fillStyle = "#7ec4e2";
  ctx.beginPath();
  ctx.roundRect(x, y + 5, floe.w, floe.h, 12);
  ctx.fill();

  // Ice top surface
  ctx.fillStyle = "#e3f5ff";
  ctx.beginPath();
  ctx.roundRect(x, y, floe.w, floe.h - 4, 12);
  ctx.fill();
}

function drawOverlay() {
  ctx.save();
  ctx.textAlign = "center";

  ctx.fillStyle = "rgba(230, 246, 255, 0.92)";
  ctx.font = "600 32px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("GLACIER - FLOE RHEOSTAT", LOGICAL_WIDTH / 2, 118);

  ctx.fillStyle = "rgba(158, 192, 212, 0.85)";
  ctx.font = "400 15px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText("Phase 1 initialized · Ready for gameplay mechanics", LOGICAL_WIDTH / 2, 148);

  ctx.restore();
}

function render() {
  drawWaterBackground();

  for (const floe of gameState.floes) {
    drawFloe(floe);
  }

  drawOverlay();
}

function gameLoop(now) {
  if (!gameState.running) return;

  const dt = Math.min((now - gameState.lastTime) / 1000, 0.05);
  gameState.lastTime = now;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

window.addEventListener("resize", setupCanvas);
window.addEventListener("DOMContentLoaded", initGame);
