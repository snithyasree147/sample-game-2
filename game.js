// Glacier - Floe Rheostat
// Phase 12: Floating +10 point popups for every safe cargo pass; completes Level 1 at target.

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;

// Clear playing area bounds inside the frozen fjord channel
const PLAY_AREA = {
  x: 110,
  y: 196,
  w: 740,
  h: 304,
  radius: 16,
};

// Two horizontal conveyor lanes inside the playing area
const LANES = [
  { id: 1, label: "LANE 1", x: PLAY_AREA.x + 28, y: 244, w: PLAY_AREA.w - 56, h: 78, direction: 1, speed: 46, offset: 0 },
  { id: 2, label: "LANE 2", x: PLAY_AREA.x + 28, y: 374, w: PLAY_AREA.w - 56, h: 78, direction: -1, speed: 46, offset: 0 },
];
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const statusText = document.getElementById("statusText");
const decreaseResistanceBtn = document.getElementById("decreaseResistanceBtn");
const increaseResistanceBtn = document.getElementById("increaseResistanceBtn");
const resistanceValueEl = document.getElementById("resistanceValue");
const speedValueEl = document.getElementById("speedValue");
const resistanceFillEl = document.getElementById("resistanceFill");

const RHEOSTAT_MIN = 10;
const RHEOSTAT_MAX = 100;
const RHEOSTAT_STEP = 10;
const INITIAL_TIME = 60; // seconds
const LEVEL_1_GOAL = 5; // deliveries needed to complete Level 1

const gameState = {
  initialized: false,
  running: false,
  gameOver: false,
  timeUp: false,
  levelComplete: false,
  collidedIds: new Set(),
  lastTime: 0,
  elapsed: 0,
  score: 0,
  deliveries: 0,
  level: 1,
  timeRemaining: INITIAL_TIME,
  resistance: 50, // Coil resistance in ohms (10..100)
  rheostat: 0.5, // Normalized resistance (0..1)
  speedFactor: 1, // Conveyor & cargo speed multiplier derived from resistance
  floes: [],
  snowflakes: [],
  cargo: [],
  popups: [],
};

function setupCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = LOGICAL_WIDTH * dpr;
  canvas.height = LOGICAL_HEIGHT * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function createInitialFloes() {
  // Subtle ambient ice floes kept clear of the conveyor lanes
  const specs = [
    { x: 260, y: 218, w: 72, h: 20, speed: 8, phase: 0.2 },
    { x: 640, y: 348, w: 96, h: 24, speed: 7, phase: 1.8 },
    { x: 350, y: 478, w: 82, h: 20, speed: 9, phase: 3.4 },
  ];

  gameState.floes = specs.map((floe) => ({ ...floe }));
}

function createSnowflakes() {
  const count = 48;
  gameState.snowflakes = Array.from({ length: count }, (_, i) => ({
    x: ((i * 73) % LOGICAL_WIDTH),
    y: ((i * 41) % LOGICAL_HEIGHT),
    r: 1.2 + (i % 3) * 0.85,
    speedY: 18 + (i % 5) * 7,
    driftX: 8 + (i % 4) * 4,
    phase: i * 0.65,
    alpha: 0.35 + (i % 4) * 0.15,
  }));
}

function createCargoItem(id, lane, offsetX, kind = "crate") {
  const palette = {
    crate: { body: "#e8a556", trim: "#f8d49a", edge: "#b5742c" },
    ice: { body: "#7fd4f5", trim: "#d4f2ff", edge: "#3f95b8" },
    core: { body: "#f06d73", trim: "#ffc2c5", edge: "#b54248" },
  };
  const colors = palette[kind] || palette.crate;
  const w = 48;
  const h = 38;

  return {
    id,
    laneId: lane.id,
    kind,
    x: lane.x + offsetX,
    y: lane.y + lane.h / 2,
    w,
    h,
    direction: lane.direction,
    speed: lane.speed,
    vx: lane.speed * lane.direction,
    colors,
  };
}

function createInitialCargo() {
  const [lane1, lane2] = LANES;
  gameState.cargo = [
    createCargoItem(1, lane1, 120, "crate"),
    createCargoItem(2, lane1, 340, "ice"),
    createCargoItem(3, lane1, 560, "core"),
    createCargoItem(4, lane2, 160, "ice"),
    createCargoItem(5, lane2, 390, "crate"),
    createCargoItem(6, lane2, 600, "core"),
  ];
}

function updateRheostatUI() {
  const ratio = (gameState.resistance - RHEOSTAT_MIN) / (RHEOSTAT_MAX - RHEOSTAT_MIN);
  gameState.rheostat = ratio;
  // Higher resistance slows conveyor & cargo speed; lower resistance speeds them up.
  gameState.speedFactor = 1.65 - ratio * 1.25;

  if (resistanceValueEl) {
    resistanceValueEl.textContent = String(gameState.resistance);
  }
  if (speedValueEl) {
    const activeSpeed = Math.round(LANES[0].speed * gameState.speedFactor);
    speedValueEl.textContent = String(activeSpeed);
  }
  if (resistanceFillEl) {
    resistanceFillEl.style.width = `${Math.max(4, ratio * 100)}%`;
  }
  if (decreaseResistanceBtn) {
    decreaseResistanceBtn.disabled = gameState.resistance <= RHEOSTAT_MIN;
  }
  if (increaseResistanceBtn) {
    increaseResistanceBtn.disabled = gameState.resistance >= RHEOSTAT_MAX;
  }
}

function changeResistance(delta) {
  const next = Math.min(RHEOSTAT_MAX, Math.max(RHEOSTAT_MIN, gameState.resistance + delta));
  if (next === gameState.resistance) return;
  gameState.resistance = next;
  updateRheostatUI();
}

function flashButton(btn) {
  if (!btn || btn.disabled) return;
  btn.classList.add("is-active");
  window.setTimeout(() => btn.classList.remove("is-active"), 140);
}

function isOverlapping(a, b) {
  return (
    Math.abs(a.x - b.x) * 2 < a.w + b.w &&
    Math.abs(a.y - b.y) * 2 < a.h + b.h
  );
}

function checkCargoCollisions() {
  const items = gameState.cargo;
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (isOverlapping(items[i], items[j])) {
        gameState.collidedIds.add(items[i].id);
        gameState.collidedIds.add(items[j].id);
        gameState.gameOver = true;
        gameState.running = false;
        if (statusText) {
          statusText.textContent = "Collision detected! Game stopped — press R to restart.";
        }
        return true;
      }
    }
  }
  return false;
}

function resetGame() {
  gameState.gameOver = false;
  gameState.timeUp = false;
  gameState.levelComplete = false;
  gameState.collidedIds.clear();
  gameState.resistance = 50;
  gameState.elapsed = 0;
  gameState.score = 0;
  gameState.deliveries = 0;
  gameState.level = 1;
  gameState.timeRemaining = INITIAL_TIME;
  gameState.popups = [];
  createInitialCargo();
  updateRheostatUI();
  for (const lane of LANES) {
    lane.offset = 0;
  }
  if (statusText) {
    statusText.textContent = "Keys: ← / ↓ / A / S decrease Ω (faster) · → / ↑ / D / W increase Ω (slower) · R reset";
  }
  if (!gameState.running) {
    gameState.running = true;
    gameState.lastTime = performance.now();
    requestAnimationFrame(gameLoop);
  }
}

function handleKeyDown(event) {
  const key = event.key;

  if (key === "r" || key === "R") {
    resetGame();
    return;
  }

  if (gameState.gameOver) return;

  if (key === "ArrowRight" || key === "ArrowUp" || key === "d" || key === "D" || key === "w" || key === "W") {
    if (key.startsWith("Arrow")) event.preventDefault();
    changeResistance(RHEOSTAT_STEP);
    flashButton(increaseResistanceBtn);
  } else if (key === "ArrowLeft" || key === "ArrowDown" || key === "a" || key === "A" || key === "s" || key === "S") {
    if (key.startsWith("Arrow")) event.preventDefault();
    changeResistance(-RHEOSTAT_STEP);
    flashButton(decreaseResistanceBtn);
  }
}

function initGame() {
  setupCanvas();
  createInitialFloes();
  createSnowflakes();
  createInitialCargo();
  updateRheostatUI();

  if (decreaseResistanceBtn) {
    decreaseResistanceBtn.addEventListener("click", () => changeResistance(-RHEOSTAT_STEP));
  }
  if (increaseResistanceBtn) {
    increaseResistanceBtn.addEventListener("click", () => changeResistance(RHEOSTAT_STEP));
  }
  window.addEventListener("keydown", handleKeyDown);

  gameState.initialized = true;
  gameState.running = true;
  gameState.lastTime = performance.now();

  if (statusText) {
    statusText.textContent = "Keys: ← / ↓ / A / S decrease Ω (faster) · → / ↑ / D / W increase Ω (slower) · R reset";
  }

  requestAnimationFrame(gameLoop);
}

function spawnScorePopup(x, y, text = "+10") {
  gameState.popups.push({
    x,
    y,
    text,
    life: 0.9,
    maxLife: 0.9,
  });
}

function update(dt) {
  gameState.elapsed += dt;

  // Countdown timer
  gameState.timeRemaining = Math.max(0, gameState.timeRemaining - dt);
  if (gameState.timeRemaining <= 0) {
    gameState.timeUp = true;
    gameState.gameOver = true;
    gameState.running = false;
    if (statusText) {
      statusText.textContent = "Time's up! Press R to play again.";
    }
    return;
  }

  // Drift floes gently within the playing area horizontally
  for (const floe of gameState.floes) {
    floe.x += floe.speed * dt;
    const maxX = PLAY_AREA.x + PLAY_AREA.w + floe.w / 2;
    const minX = PLAY_AREA.x - floe.w / 2;
    if (floe.x > maxX) {
      floe.x = minX;
    }
  }

  // Accumulate conveyor belt tread offset smoothly from current speedFactor
  for (const lane of LANES) {
    lane.offset = (lane.offset + lane.speed * gameState.speedFactor * lane.direction * dt) % 44;
  }

  // Move cargo objects along their conveyor lanes scaled by rheostat speedFactor
  for (const item of gameState.cargo) {
    const lane = LANES.find((l) => l.id === item.laneId);
    if (!lane) continue;

    item.vx = item.speed * gameState.speedFactor * item.direction;
    item.x += item.vx * dt;
    item.y = lane.y + lane.h / 2;

    const minX = lane.x - item.w / 2;
    const maxX = lane.x + lane.w + item.w / 2;
    if (item.direction > 0 && item.x > maxX) {
      item.x = minX;
      gameState.score += 10;
      gameState.deliveries += 1;
      spawnScorePopup(lane.x + lane.w - 30, lane.y + 8, "+10");
    } else if (item.direction < 0 && item.x < minX) {
      item.x = maxX;
      gameState.score += 10;
      gameState.deliveries += 1;
      spawnScorePopup(lane.x + 30, lane.y + 8, "+10");
    }
  }

  // Update floating score popups
  for (let i = gameState.popups.length - 1; i >= 0; i--) {
    const p = gameState.popups[i];
    p.y -= 28 * dt;
    p.life -= dt;
    if (p.life <= 0) {
      gameState.popups.splice(i, 1);
    }
  }

  // Check Level 1 completion goal
  if (gameState.deliveries >= LEVEL_1_GOAL) {
    gameState.levelComplete = true;
    gameState.gameOver = true;
    gameState.running = false;
    if (statusText) {
      statusText.textContent = "Level 1 complete! Press R to replay.";
    }
    return;
  }

  // Stop game if any two cargo objects collide
  if (checkCargoCollisions()) {
    return;
  }

  // Update falling snow
  for (const flake of gameState.snowflakes) {
    flake.y += flake.speedY * dt;
    flake.x += Math.sin(gameState.elapsed * 0.9 + flake.phase) * flake.driftX * dt;

    if (flake.y > LOGICAL_HEIGHT + 6) {
      flake.y = -6;
      flake.x = (flake.x + LOGICAL_WIDTH) % LOGICAL_WIDTH;
    }
    if (flake.x > LOGICAL_WIDTH + 6) flake.x = -6;
    if (flake.x < -6) flake.x = LOGICAL_WIDTH + 6;
  }
}

function drawSky() {
  const sky = ctx.createLinearGradient(0, 0, 0, 210);
  sky.addColorStop(0, "#102840");
  sky.addColorStop(0.55, "#2b5b7c");
  sky.addColorStop(1, "#a7d4e8");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, 220);

  // Soft pale arctic sun glow
  const sunX = LOGICAL_WIDTH * 0.5;
  const sunY = 128;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
  sunGlow.addColorStop(0, "rgba(255, 250, 235, 0.85)");
  sunGlow.addColorStop(0.25, "rgba(210, 240, 255, 0.35)");
  sunGlow.addColorStop(1, "rgba(210, 240, 255, 0)");
  ctx.fillStyle = sunGlow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
  ctx.fill();
}

function drawMountainRange(peaks, fillStyle, snowColor) {
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.moveTo(peaks[0].x, peaks[0].y);
  for (let i = 1; i < peaks.length; i++) {
    ctx.lineTo(peaks[i].x, peaks[i].y);
  }
  ctx.closePath();
  ctx.fill();

  // Snow caps on peaks that protrude upward
  ctx.fillStyle = snowColor;
  for (let i = 1; i < peaks.length - 1; i++) {
    const prev = peaks[i - 1];
    const curr = peaks[i];
    const next = peaks[i + 1];
    if (curr.y < prev.y && curr.y < next.y) {
      const capHeight = Math.min(34, (Math.max(prev.y, next.y) - curr.y) * 0.42);
      const tL = capHeight / (prev.y - curr.y);
      const tR = capHeight / (next.y - curr.y);
      const lx = curr.x + (prev.x - curr.x) * tL;
      const ly = curr.y + (prev.y - curr.y) * tL;
      const rx = curr.x + (next.x - curr.x) * tR;
      const ry = curr.y + (next.y - curr.y) * tR;

      ctx.beginPath();
      ctx.moveTo(curr.x, curr.y);
      ctx.lineTo(rx, ry);
      ctx.lineTo((lx + rx) / 2, Math.max(ly, ry) - 6);
      ctx.lineTo(lx, ly);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawFjordMountains() {
  // Far misty mountains across the fjord
  drawMountainRange(
    [
      { x: 0, y: 205 },
      { x: 0, y: 120 },
      { x: 110, y: 74 },
      { x: 230, y: 135 },
      { x: 350, y: 88 },
      { x: 480, y: 148 },
      { x: 605, y: 92 },
      { x: 730, y: 132 },
      { x: 850, y: 72 },
      { x: 960, y: 118 },
      { x: 960, y: 205 },
    ],
    "#5b86a3",
    "rgba(232, 246, 255, 0.85)"
  );

  // Midground fjord walls framing left and right
  drawMountainRange(
    [
      { x: 0, y: 215 },
      { x: 0, y: 88 },
      { x: 95, y: 66 },
      { x: 195, y: 146 },
      { x: 280, y: 195 },
      { x: 335, y: 215 },
    ],
    "#355c78",
    "#dff3ff"
  );

  drawMountainRange(
    [
      { x: 625, y: 215 },
      { x: 690, y: 190 },
      { x: 775, y: 138 },
      { x: 875, y: 64 },
      { x: 960, y: 96 },
      { x: 960, y: 215 },
    ],
    "#355c78",
    "#dff3ff"
  );
}

function drawFrozenWater() {
  const water = ctx.createLinearGradient(0, 188, 0, LOGICAL_HEIGHT);
  water.addColorStop(0, "#7ab4d1");
  water.addColorStop(0.18, "#29698d");
  water.addColorStop(0.65, "#154666");
  water.addColorStop(1, "#0c2b40");
  ctx.fillStyle = water;
  ctx.fillRect(0, 188, LOGICAL_WIDTH, LOGICAL_HEIGHT - 188);

  // Soft horizon sheen
  ctx.fillStyle = "rgba(220, 245, 255, 0.25)";
  ctx.fillRect(0, 188, LOGICAL_WIDTH, 10);

  // Subtle ice-water current lines
  ctx.strokeStyle = "rgba(195, 232, 248, 0.12)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const y = 225 + i * 44;
    const offset = Math.sin(gameState.elapsed * 0.6 + i * 0.9) * 14;
    ctx.beginPath();
    ctx.moveTo(PLAY_AREA.x + 28 + offset, y);
    ctx.lineTo(PLAY_AREA.x + PLAY_AREA.w - 28 + offset, y);
    ctx.stroke();
  }

  // Faint frozen cracks near the edges
  ctx.strokeStyle = "rgba(225, 245, 255, 0.18)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(18, 310);
  ctx.lineTo(68, 336);
  ctx.lineTo(94, 322);
  ctx.moveTo(942, 286);
  ctx.lineTo(892, 312);
  ctx.lineTo(862, 298);
  ctx.stroke();
}

function drawSnowBanks() {
  // Left snow shore bank
  ctx.fillStyle = "#cde8f5";
  ctx.beginPath();
  ctx.moveTo(0, 195);
  ctx.lineTo(106, 195);
  ctx.quadraticCurveTo(86, 300, 96, 400);
  ctx.quadraticCurveTo(104, 470, 90, LOGICAL_HEIGHT);
  ctx.lineTo(0, LOGICAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#f0f9ff";
  ctx.beginPath();
  ctx.moveTo(0, 195);
  ctx.lineTo(96, 195);
  ctx.quadraticCurveTo(72, 305, 82, 410);
  ctx.quadraticCurveTo(88, 475, 76, LOGICAL_HEIGHT);
  ctx.lineTo(0, LOGICAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Right snow shore bank
  ctx.fillStyle = "#cde8f5";
  ctx.beginPath();
  ctx.moveTo(LOGICAL_WIDTH, 195);
  ctx.lineTo(854, 195);
  ctx.quadraticCurveTo(874, 300, 864, 400);
  ctx.quadraticCurveTo(856, 470, 870, LOGICAL_HEIGHT);
  ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#f0f9ff";
  ctx.beginPath();
  ctx.moveTo(LOGICAL_WIDTH, 195);
  ctx.lineTo(864, 195);
  ctx.quadraticCurveTo(888, 305, 878, 410);
  ctx.quadraticCurveTo(872, 475, 884, LOGICAL_HEIGHT);
  ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Bottom foreground snow lip
  ctx.fillStyle = "#e6f5fc";
  ctx.beginPath();
  ctx.moveTo(0, LOGICAL_HEIGHT - 22);
  ctx.quadraticCurveTo(240, LOGICAL_HEIGHT - 34, 480, LOGICAL_HEIGHT - 22);
  ctx.quadraticCurveTo(720, LOGICAL_HEIGHT - 12, LOGICAL_WIDTH, LOGICAL_HEIGHT - 26);
  ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
  ctx.lineTo(0, LOGICAL_HEIGHT);
  ctx.closePath();
  ctx.fill();
}

function drawConveyorLane(lane) {
  const { x, y, w, h, direction, speed, label } = lane;
  const r = 10;

  ctx.save();

  // Soft shadow beneath lane
  ctx.fillStyle = "rgba(3, 14, 24, 0.42)";
  ctx.beginPath();
  ctx.roundRect(x, y + 6, w, h, r);
  ctx.fill();

  // Outer frame / metallic rails
  ctx.fillStyle = "#4f7c96";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();

  // Top and bottom icy rail highlights
  ctx.fillStyle = "#9ad0e8";
  ctx.fillRect(x + 10, y + 2, w - 20, 4);
  ctx.fillStyle = "#2d536b";
  ctx.fillRect(x + 10, y + h - 6, w - 20, 4);

  // Inner clear conveyor belt surface
  const beltY = y + 8;
  const beltH = h - 16;
  ctx.fillStyle = "#17374c";
  ctx.beginPath();
  ctx.roundRect(x + 8, beltY, w - 16, beltH, 6);
  ctx.fill();

  // Clip animated tread marks to the belt surface
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 8, beltY, w - 16, beltH, 6);
  ctx.clip();

  const spacing = 44;
  const travel = lane.offset;
  ctx.strokeStyle = "rgba(130, 212, 245, 0.24)";
  ctx.lineWidth = 3;
  for (let gx = x - spacing; gx < x + w + spacing; gx += spacing) {
    const px = gx + travel;
    const midY = beltY + beltH / 2;
    const tipOffset = direction * 10;
    ctx.beginPath();
    ctx.moveTo(px - tipOffset, beltY + 12);
    ctx.lineTo(px + tipOffset, midY);
    ctx.lineTo(px - tipOffset, beltY + beltH - 12);
    ctx.stroke();
  }
  ctx.restore();

  // Left and right end rollers
  const rollerW = 10;
  ctx.fillStyle = "#b8e2f5";
  ctx.beginPath();
  ctx.roundRect(x + 4, beltY + 2, rollerW, beltH - 4, 5);
  ctx.roundRect(x + w - rollerW - 4, beltY + 2, rollerW, beltH - 4, 5);
  ctx.fill();

  // Clean subtle lane label above the left edge
  ctx.fillStyle = "rgba(220, 244, 255, 0.8)";
  ctx.font = "600 11px 'Segoe UI', system-ui, sans-serif";
  ctx.letterSpacing = "0.08em";
  ctx.fillText(label, x + 12, y - 8);

  ctx.restore();
}

function drawPlayingAreaFrame() {
  const { x, y, w, h, radius } = PLAY_AREA;
  ctx.save();

  // Subtle frosted tint to distinguish the clear playing area
  ctx.fillStyle = "rgba(210, 240, 255, 0.04)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();

  // Dashed ice-blue boundary line
  ctx.strokeStyle = "rgba(210, 242, 255, 0.48)";
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.stroke();

  ctx.restore();
}

function drawFloe(floe) {
  const bob = Math.sin(gameState.elapsed * 1.4 + floe.phase) * 2.5;
  const x = floe.x - floe.w / 2;
  const y = floe.y - floe.h / 2 + bob;

  // Underwater shadow
  ctx.fillStyle = "rgba(4, 18, 28, 0.34)";
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 9, floe.w, floe.h, 13);
  ctx.fill();

  // Ice side edge
  ctx.fillStyle = "#7cc3e2";
  ctx.beginPath();
  ctx.roundRect(x, y + 5, floe.w, floe.h, 11);
  ctx.fill();

  // Ice top surface
  ctx.fillStyle = "#e8f7ff";
  ctx.beginPath();
  ctx.roundRect(x, y, floe.w, floe.h - 4, 11);
  ctx.fill();
}

function drawCargoItem(item) {
  const x = item.x - item.w / 2;
  const y = item.y - item.h / 2;

  // Contact shadow on belt
  ctx.fillStyle = "rgba(3, 14, 24, 0.45)";
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 5, item.w, item.h, 6);
  ctx.fill();

  // Lower edge / depth
  ctx.fillStyle = item.colors.edge;
  ctx.beginPath();
  ctx.roundRect(x, y + 3, item.w, item.h - 2, 6);
  ctx.fill();

  // Main cargo body
  ctx.fillStyle = item.colors.body;
  ctx.beginPath();
  ctx.roundRect(x, y, item.w, item.h - 5, 6);
  ctx.fill();

  // Top highlight band
  ctx.fillStyle = item.colors.trim;
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 5, item.w - 12, 8, 3);
  ctx.fill();

  // Center strap / crate detail
  ctx.strokeStyle = "rgba(20, 40, 56, 0.3)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(item.x, y + 3);
  ctx.lineTo(item.x, y + item.h - 8);
  ctx.stroke();

  // Highlight colliding cargo
  if (gameState.collidedIds.has(item.id)) {
    ctx.strokeStyle = "#ff5c66";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x - 2, y - 2, item.w + 4, item.h + 4, 8);
    ctx.stroke();
  }
}

function drawScorePopups() {
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "700 18px 'Segoe UI', system-ui, sans-serif";
  for (const p of gameState.popups) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = `rgba(158, 232, 166, ${alpha})`;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.restore();
}

function drawSnowflakes() {
  ctx.save();
  for (const flake of gameState.snowflakes) {
    ctx.fillStyle = `rgba(240, 250, 255, ${flake.alpha})`;
    ctx.beginPath();
    ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawHudCard(x, y, w, h, label, value, valueColor = "#e6f6ff") {
  ctx.fillStyle = "rgba(8, 28, 42, 0.8)";
  ctx.strokeStyle = "rgba(168, 216, 240, 0.38)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(158, 192, 212, 0.9)";
  ctx.font = "600 10px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(label, x + w / 2, y + 18);

  ctx.fillStyle = valueColor;
  ctx.font = "700 18px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(value, x + w / 2, y + 41);
}

function drawHud() {
  const y = 16;
  const h = 54;
  const gap = 12;
  const activeSpeed = Math.round(LANES[0].speed * gameState.speedFactor);
  const secs = Math.ceil(gameState.timeRemaining);
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");
  const timerColor = secs <= 10 ? "#ff8c7a" : "#e6f6ff";

  const cards = [
    { label: "SCORE", value: String(gameState.score), color: "#f8d49a", w: 120 },
    { label: "TIMER", value: `${mm}:${ss}`, color: timerColor, w: 120 },
    { label: "RESISTANCE", value: `${gameState.resistance} \u03A9`, color: "#e6f6ff", w: 140 },
    { label: "SPEED", value: `${activeSpeed} px/s`, color: "#52d1ff", w: 140 },
    { label: "LEVEL", value: String(gameState.level), color: "#9ee8a6", w: 110 },
  ];

  const totalW = cards.reduce((sum, c) => sum + c.w, 0) + gap * (cards.length - 1);
  let x = (LOGICAL_WIDTH - totalW) / 2;

  ctx.save();
  for (const card of cards) {
    drawHudCard(x, y, card.w, h, card.label, card.value, card.color);
    x += card.w + gap;
  }
  ctx.restore();
}

function drawLevelBanner() {
  const w = 360;
  const h = 30;
  const x = (LOGICAL_WIDTH - w) / 2;
  const y = 84;

  ctx.save();
  ctx.fillStyle = "rgba(8, 28, 42, 0.72)";
  ctx.strokeStyle = "rgba(158, 232, 166, 0.45)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 999);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#e6f6ff";
  ctx.font = "600 12px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(
    `LEVEL 1 GOAL  ·  DELIVERIES: ${gameState.deliveries} / ${LEVEL_1_GOAL}`,
    LOGICAL_WIDTH / 2,
    y + 19
  );
  ctx.restore();
}

function drawCollisionOverlay() {
  if (!gameState.gameOver) return;

  ctx.save();
  ctx.fillStyle = "rgba(6, 18, 28, 0.62)";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  const boxW = 420;
  const boxH = 140;
  const bx = (LOGICAL_WIDTH - boxW) / 2;
  const by = (LOGICAL_HEIGHT - boxH) / 2;

  const accentColor = gameState.levelComplete
    ? "#9ee8a6"
    : gameState.timeUp
      ? "#f8d49a"
      : "#ff5c66";
  const titleText = gameState.levelComplete
    ? "LEVEL 1 COMPLETE!"
    : gameState.timeUp
      ? "TIME'S UP"
      : "COLLISION DETECTED";

  ctx.fillStyle = "rgba(12, 34, 50, 0.94)";
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 14);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = accentColor;
  ctx.font = "700 28px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(titleText, LOGICAL_WIDTH / 2, by + 56);

  ctx.fillStyle = "#e6f6ff";
  ctx.font = "500 15px 'Segoe UI', system-ui, sans-serif";
  ctx.fillText(`Score: ${gameState.score} · Press R to restart`, LOGICAL_WIDTH / 2, by + 94);

  ctx.restore();
}

function render() {
  drawSky();
  drawFjordMountains();
  drawFrozenWater();
  drawSnowBanks();

  // Clip drifting floes cleanly to the fjord playing area
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(PLAY_AREA.x, PLAY_AREA.y, PLAY_AREA.w, PLAY_AREA.h, PLAY_AREA.radius);
  ctx.clip();
  for (const floe of gameState.floes) {
    drawFloe(floe);
  }
  ctx.restore();

  drawPlayingAreaFrame();

  for (const lane of LANES) {
    drawConveyorLane(lane);

    // Clip cargo cleanly to this lane's belt opening
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(lane.x + 8, lane.y + 4, lane.w - 16, lane.h - 8, 6);
    ctx.clip();
    for (const item of gameState.cargo) {
      if (item.laneId === lane.id) {
        drawCargoItem(item);
      }
    }
    ctx.restore();
  }

  drawScorePopups();
  drawSnowflakes();
  drawHud();
  drawLevelBanner();
  drawCollisionOverlay();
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
