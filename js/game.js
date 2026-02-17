// game.js
import { COLORS, clonePiece, randomPiece, rotate } from "../js/pieces.js";
import {
  COLS, ROWS, BLOCK,
  createEmptyBoard, collision, merge,
  findFullRows, applyClearRowsToBoard,
  boardIsEmpty, drawBoard, drawPiece, drawBlock
} from "./board.js";
import { createAudio } from "./audio.js";
import { initUI, updateParticles, drawParticles } from "/js/ui";
import { initModeState, stepUltraTimer, checkSprintWin } from "../js/modes.js";

const HIGH_KEY = "tetris-proplus-highscore-v1";

// --- DOM ---
const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
canvas.width = COLS * BLOCK;
canvas.height = ROWS * BLOCK;

const dom = {
  scoreEl: document.getElementById("score"),
  highScoreEl: document.getElementById("highScore"),
  levelEl: document.getElementById("level"),
  linesEl: document.getElementById("lines"),

  overlayEl: document.getElementById("overlay"),
  overlayTitleEl: document.getElementById("overlayTitle"),
  overlayHintEl: document.getElementById("overlayHint"),

  toastEl: document.getElementById("toast"),

  modeSel: document.getElementById("mode"),
  btnAudio: document.getElementById("btnAudio"),
  btnTheme: document.getElementById("btnTheme"),

  holdCanvas: document.getElementById("hold"),
  holdCtx: document.getElementById("hold").getContext("2d"),

  nextCanvas: document.getElementById("next"),
  nextCtx: document.getElementById("next").getContext("2d"),
};

// --- audio ---
const audioApi = createAudio();

// --- state ---
const state = {
  COLS, ROWS, BLOCK,

  board: createEmptyBoard(),
  score: 0,
  highScore: 0,
  level: 1,
  linesCleared: 0,
  dropSpeed: 1000,

  currentPiece: null,
  holdPiece: null,
  canHold: true,
  nextQueue: [],

  paused: false,
  isGameOver: false,

  combo: 0,
  backToBack: false,
  lastClearWasLine: false,

  mode: "marathon",
  ultraTimeLeft: 120,
  sprintTarget: 40,

  clearingRows: null, // {rows, t}
  gameOverAnim: null, // {row,t}
  particles: [],

  dropCounter: 0,
  lastTime: 0,

  loadHighScore,
  saveHighScore,

  onModeChange: null,
};

// --- UI ---
const uiApi = initUI(dom, state, audioApi, {});

// callback para cambio de modo (sin romper ui.js)
state.onModeChange = () => resetGame();

// --- helpers ---
function loadHighScore() {
  const v = Number(localStorage.getItem(HIGH_KEY) || "0");
  return Number.isFinite(v) ? v : 0;
}
function saveHighScore(v) {
  localStorage.setItem(HIGH_KEY, String(v));
}

function ensureQueue() {
  while (state.nextQueue.length < 5) state.nextQueue.push(randomPiece());
}

function spawnPiece() {
  ensureQueue();
  state.currentPiece = state.nextQueue.shift();
  state.nextQueue.push(randomPiece());
  state.canHold = true;

  if (collision(state.board, state.currentPiece)) {
    uiApi.triggerGameOver("GAME OVER", "Press R to restart");
  }

  uiApi.renderNext(COLORS);
  uiApi.renderHold(COLORS);
}

function startLineClearAnimation(rows) {
  state.clearingRows = { rows, t: 0 };
}

function settleNoClear() {
  state.lastClearWasLine = false;
  state.combo = 0;
}

function spawnParticlesForDrop(piece) {
  const color = COLORS[piece.type];
  for (let i = 0; i < 26; i++) {
    const px = (piece.x + Math.random() * 4) * BLOCK + BLOCK / 2;
    const py = (piece.y + Math.random() * 4) * BLOCK + BLOCK / 2;
    state.particles.push({
      x: px, y: py,
      vx: (Math.random() - 0.5) * 240,
      vy: -(80 + Math.random() * 220),
      life: 420 + Math.random() * 220,
      color
    });
  }
}

// --- scoring/clear ---
function applyClearRows(rows) {
  const cleared = rows.length;

  state.board = applyClearRowsToBoard(state.board, rows);
  state.linesCleared += cleared;

  checkSprintWin(state, uiApi);

  // combo
  state.combo = state.lastClearWasLine ? state.combo + 1 : 1;
  state.lastClearWasLine = true;

  const base = [0, 100, 300, 500, 800][cleared] * state.level;

  let b2bBonus = 0;
  if (cleared === 4) {
    b2bBonus = state.backToBack ? Math.floor(base * 0.5) : 0;
    state.backToBack = true;
  } else {
    state.backToBack = false;
  }

  const comboBonus = Math.max(0, (state.combo - 1)) * 50 * state.level;
  state.score += base + b2bBonus + comboBonus;

  if (boardIsEmpty(state.board)) {
    state.score += 1000 * state.level;
    uiApi.toast("PERFECT CLEAR!");
    audioApi.sfx("perfect");
  } else {
    if (cleared === 1) uiApi.toast(state.combo >= 2 ? `SINGLE x${state.combo}` : "SINGLE");
    if (cleared === 2) uiApi.toast(state.combo >= 2 ? `DOUBLE x${state.combo}` : "DOUBLE");
    if (cleared === 3) uiApi.toast(state.combo >= 2 ? `TRIPLE x${state.combo}` : "TRIPLE");
    if (cleared === 4) uiApi.toast(state.backToBack ? `TETRIS B2B! x${state.combo}` : (state.combo >= 2 ? `TETRIS x${state.combo}` : "TETRIS!"));
  }

  if (cleared === 4) audioApi.sfx("tetris");
  else audioApi.sfx("line");

  if (state.mode === "marathon") {
    if (state.linesCleared >= state.level * 10) {
      state.level++;
      state.dropSpeed *= 0.9;
      uiApi.toast(`LEVEL UP! ${state.level}`);
    }
  }
}

// --- moves ---
function hardDrop() {
  if (!state.currentPiece) return;
  let moved = false;
  while (!collision(state.board, state.currentPiece)) {
    state.currentPiece.y++;
    moved = true;
  }
  if (moved) state.currentPiece.y--;

  spawnParticlesForDrop(state.currentPiece);
  audioApi.sfx("drop");

  merge(state.board, state.currentPiece, COLORS);

  const full = findFullRows(state.board);
  if (full.length) startLineClearAnimation(full);
  else { settleNoClear(); spawnPiece(); }
}

function hold() {
  if (!state.canHold || !state.currentPiece) return;

  audioApi.sfx("hold");

  if (!state.holdPiece) {
    state.holdPiece = clonePiece(state.currentPiece);
    spawnPiece();
  } else {
    const temp = clonePiece(state.currentPiece);
    state.currentPiece = clonePiece(state.holdPiece);
    state.holdPiece = temp;
    state.currentPiece.x = 3;
    state.currentPiece.y = 0;
    if (collision(state.board, state.currentPiece)) uiApi.triggerGameOver();
  }

  state.canHold = false;
  uiApi.renderHold(COLORS);
  uiApi.renderNext(COLORS);
}

// --- animations ---
function drawClearFlash() {
  if (!state.clearingRows) return;
  const phase = Math.sin((state.clearingRows.t / 180) * Math.PI);
  const alpha = 0.25 + phase * 0.45;

  for (const y of state.clearingRows.rows) {
    for (let x = 0; x < COLS; x++) {
      drawBlock(ctx, x, y, "#ffffff", alpha);
    }
  }
}

function stepGameOverWipe(dt) {
  if (!state.gameOverAnim) return;

  state.gameOverAnim.t += dt;
  if (state.gameOverAnim.t < 35) return;
  state.gameOverAnim.t = 0;

  const y = state.gameOverAnim.row;
  if (y >= 0) {
    for (let x = 0; x < COLS; x++) {
      state.board[y][x] = "rgba(255,255,255,0.10)";
    }
    state.gameOverAnim.row--;
  } else {
    state.gameOverAnim = null;
  }
}

// --- reset ---
function resetGame() {
  state.board = createEmptyBoard();
  state.score = 0;
  state.level = 1;
  state.linesCleared = 0;
  state.dropSpeed = 1000;

  state.currentPiece = null;
  state.holdPiece = null;
  state.canHold = true;
  state.nextQueue = [];

  state.paused = false;
  state.isGameOver = false;

  state.combo = 0;
  state.backToBack = false;
  state.lastClearWasLine = false;

  state.clearingRows = null;
  state.gameOverAnim = null;
  state.particles = [];

  initModeState(state, dom.modeSel.value);

  uiApi.hideOverlay();
  spawnPiece();
  uiApi.updateHud();

  audioApi.startBGM(() => ({ paused: state.paused, isGameOver: state.isGameOver }));
}

// --- input ---
document.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();

  if (key === "p") { uiApi.setPaused(!state.paused); return; }
  if (key === "r") { resetGame(); return; }
  if (key === "t") { uiApi.cycleTheme(); return; }
  if (key === "m") {
    const on = audioApi.toggleAudio();
    dom.btnAudio.textContent = `Audio: ${on ? "ON" : "OFF"}`;
    if (on) audioApi.startBGM(() => ({ paused: state.paused, isGameOver: state.isGameOver }));
    return;
  }

  if (state.paused || state.isGameOver) return;
  if (!state.currentPiece) return;

  if (e.key === "ArrowLeft") {
    state.currentPiece.x--;
    if (collision(state.board, state.currentPiece)) state.currentPiece.x++;
    else audioApi.sfx("move");
  }

  if (e.key === "ArrowRight") {
    state.currentPiece.x++;
    if (collision(state.board, state.currentPiece)) state.currentPiece.x--;
    else audioApi.sfx("move");
  }

  if (e.key === "ArrowDown") {
    state.currentPiece.y++;
    if (collision(state.board, state.currentPiece)) state.currentPiece.y--;
    else audioApi.sfx("soft");
  }

  if (e.key === "ArrowUp") {
    const rotated = rotate(state.currentPiece.shape);
    const backup = state.currentPiece.shape;
    state.currentPiece.shape = rotated;
    if (collision(state.board, state.currentPiece)) state.currentPiece.shape = backup;
    else audioApi.sfx("rotate");
  }

  if (e.key === " ") hardDrop();
  if (key === "c") hold();
});

// --- loop ---
function update(time = 0) {
  const dt = time - state.lastTime;
  state.lastTime = time;

  uiApi.stepToast(dt);
  stepUltraTimer(state, dt, audioApi, uiApi);

  updateParticles(state, dt);

  if (!state.paused && !state.isGameOver) {
    if (state.clearingRows) {
      state.clearingRows.t += dt;
      if (state.clearingRows.t >= 220) {
        const rows = state.clearingRows.rows;
        state.clearingRows = null;
        applyClearRows(rows);
        spawnPiece();
      }
    } else {
      state.dropCounter += dt;

      if (state.dropCounter > state.dropSpeed) {
        state.currentPiece.y++;
        if (collision(state.board, state.currentPiece)) {
          state.currentPiece.y--;
          merge(state.board, state.currentPiece, COLORS);

          const full = findFullRows(state.board);
          if (full.length) startLineClearAnimation(full);
          else { settleNoClear(); spawnPiece(); }
        }
        state.dropCounter = 0;
      }
    }
  } else {
    state.dropCounter = 0;
  }

  if (state.isGameOver) stepGameOverWipe(dt);

  // render
  drawBoard(ctx, canvas, state.board);

  if (state.currentPiece) {
    const ghost = clonePiece(state.currentPiece);
    while (!collision(state.board, ghost)) ghost.y++;
    ghost.y--;
    drawPiece(ctx, ghost, COLORS, true);
    drawPiece(ctx, state.currentPiece, COLORS, false);
  }

  drawClearFlash();
  drawParticles(ctx, state);

  uiApi.renderHold(COLORS);
  uiApi.renderNext(COLORS);
  uiApi.updateHud();

  requestAnimationFrame(update);
}

// --- start ---
state.highScore = loadHighScore();
dom.highScoreEl.textContent = state.highScore;
dom.btnAudio.textContent = `Audio: ${audioApi.audio.audioOn ? "ON" : "OFF"}`;

resetGame();
update();
