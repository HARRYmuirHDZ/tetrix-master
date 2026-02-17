// =====================
// TETRIS PRO+ (Arcade)
// - Pause P, Restart R, Theme T
// - Line clear animation, particles
// - Combo + Back-to-back + Perfect Clear
// - High score localStorage
// - Modes: Marathon / Sprint 40 / Ultra 120s
// - WebAudio SFX + simple chiptune BGM (no files needed)
// =====================

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const MINI_BLOCK = 20; // mini canvases: 120px => 6*20

const HIGH_KEY = "tetris-proplus-highscore-v1";

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");

const holdCanvas = document.getElementById("hold");
const holdCtx = holdCanvas.getContext("2d");

const nextCanvas = document.getElementById("next");
const nextCtx = nextCanvas.getContext("2d");

canvas.width = COLS * BLOCK;
canvas.height = ROWS * BLOCK;

const scoreEl = document.getElementById("score");
const highScoreEl = document.getElementById("highScore");
const levelEl = document.getElementById("level");
const linesEl = document.getElementById("lines");

const overlayEl = document.getElementById("overlay");
const overlayTitleEl = document.getElementById("overlayTitle");
const overlayHintEl = document.getElementById("overlayHint");

const toastEl = document.getElementById("toast");

const modeSel = document.getElementById("mode");
const btnAudio = document.getElementById("btnAudio");
const btnTheme = document.getElementById("btnTheme");

// ---------- pieces ----------
const COLORS = {
  I: "#00FFFF",
  J: "#3b6cff",
  L: "#ff9b35",
  O: "#ffe04a",
  S: "#39ff6b",
  T: "#b04cff",
  Z: "#ff3b3b",
};

const SHAPES = {
  I: [[1, 1, 1, 1]],
  J: [[1, 0, 0],[1, 1, 1]],
  L: [[0, 0, 1],[1, 1, 1]],
  O: [[1, 1],[1, 1]],
  S: [[0, 1, 1],[1, 1, 0]],
  T: [[0, 1, 0],[1, 1, 1]],
  Z: [[1, 1, 0],[0, 1, 1]],
};

// ---------- state ----------
let board;
let score;
let highScore;
let level;
let linesCleared;
let dropSpeed;

let currentPiece;
let holdPiece;
let canHold;
let nextQueue;

let paused = false;
let isGameOver = false;

// scoring extras
let combo = 0;           // consecutive line clears
let backToBack = false;  // consecutive tetris
let lastClearWasLine = false;

// modes
let mode = "marathon";
let ultraTimeLeft = 120;   // seconds for ultra
let sprintTarget = 40;     // lines for sprint

// animations
let clearingRows = null;   // {rows: number[], t: number}
let gameOverAnim = null;   // {row: number, t: number}
let particles = [];        // [{x,y,vx,vy,life,color}]

// loop
let dropCounter = 0;
let lastTime = 0;

// ---------- utils ----------
function clamp(n, a, b){ return Math.max(a, Math.min(b, n)); }

function cloneShape(shape){ return shape.map(r => r.slice()); }

function makePiece(type){ return { type, shape: cloneShape(SHAPES[type]), x: 3, y: 0 }; }

function randomPiece(){
  const keys = Object.keys(SHAPES);
  const type = keys[Math.floor(Math.random() * keys.length)];
  return makePiece(type);
}

function clonePiece(p){ return { type: p.type, shape: cloneShape(p.shape), x: p.x, y: p.y }; }

// ---------- overlay / toast ----------
function showOverlay(title, hint){
  overlayTitleEl.textContent = title;
  overlayHintEl.textContent = hint;
  overlayEl.classList.remove("hidden");
  overlayEl.setAttribute("aria-hidden","false");
}
function hideOverlay(){
  overlayEl.classList.add("hidden");
  overlayEl.setAttribute("aria-hidden","true");
}

let toastTimer = 0;
function toast(text){
  toastEl.textContent = text;
  toastEl.classList.remove("hidden");
  toastTimer = 900; // ms
}

function setPaused(next){
  if (isGameOver) return;
  paused = next;
  if (paused) showOverlay("PAUSED","Press P to resume");
  else hideOverlay();
}

function triggerGameOver(){
  if (isGameOver) return;
  isGameOver = true;
  paused = false;
  showOverlay("GAME OVER","Press R to restart");
  // start wipe animation
  gameOverAnim = { row: ROWS - 1, t: 0 };
  sfx("gameover");
}

function winScreen(text){
  paused = true;
  showOverlay(text, "Press R to play again");
  sfx("win");
}

// ---------- audio (WebAudio, no files) ----------
let audioOn = true;
let actx = null;
let master = null;
let bgmTimer = null;
let bgmStep = 0;

function ensureAudio(){
  if (actx) return;
  actx = new (window.AudioContext || window.webkitAudioContext)();
  master = actx.createGain();
  master.gain.value = 0.22;
  master.connect(actx.destination);
}

function beep(freq, dur=0.07, type="square", gain=0.14){
  if (!audioOn) return;
  ensureAudio();
  const o = actx.createOscillator();
  const g = actx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.value = gain;
  o.connect(g);
  g.connect(master);
  const t = actx.currentTime;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.start(t);
  o.stop(t + dur);
}

function sfx(kind){
  if (!audioOn) return;
  if (kind === "move") beep(220, 0.03, "square", 0.10);
  if (kind === "rotate") beep(330, 0.04, "square", 0.12);
  if (kind === "soft") beep(180, 0.02, "square", 0.08);
  if (kind === "drop") { beep(140, 0.05, "square", 0.14); beep(90, 0.06, "triangle", 0.10); }
  if (kind === "hold") beep(260, 0.05, "square", 0.12);
  if (kind === "line") { beep(440, 0.05, "square", 0.13); beep(660, 0.06, "square", 0.10); }
  if (kind === "tetris") { beep(523, 0.06, "square", 0.14); beep(784, 0.09, "square", 0.12); beep(1046, 0.10, "square", 0.10); }
  if (kind === "perfect") { beep(880, 0.08, "square", 0.14); beep(988, 0.10, "square", 0.12); }
  if (kind === "gameover") { beep(196, 0.12, "sawtooth", 0.14); beep(98, 0.18, "sawtooth", 0.12); }
  if (kind === "win") { beep(659, 0.08, "square", 0.14); beep(784, 0.10, "square", 0.12); beep(988, 0.12, "square", 0.10); }
}

function startBGM(){
  if (!audioOn) return;
  ensureAudio();
  stopBGM();
  bgmStep = 0;
  const seq = [330, 392, 440, 392, 330, 294, 262, 294, 330, 392, 523, 392]; // chiptune loop
  bgmTimer = setInterval(() => {
    if (!audioOn || paused || isGameOver) return;
    beep(seq[bgmStep % seq.length], 0.08, "square", 0.05);
    bgmStep++;
  }, 140);
}
function stopBGM(){
  if (bgmTimer) clearInterval(bgmTimer);
  bgmTimer = null;
}

// ---------- drawing ----------
function drawBlock(x,y,color,alpha=1){
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x*BLOCK, y*BLOCK, BLOCK, BLOCK);
  ctx.strokeStyle = "#111";
  ctx.strokeRect(x*BLOCK, y*BLOCK, BLOCK, BLOCK);
  ctx.globalAlpha = 1;
}

function drawBoard(){
  ctx.clearRect(0,0,canvas.width,canvas.height);
  for (let y=0; y<ROWS; y++){
    for (let x=0; x<COLS; x++){
      const val = board[y][x];
      if (val) drawBlock(x,y,val,1);
    }
  }
}

function drawPiece(piece, ghost=false){
  if (!piece) return;
  const a = ghost ? 0.22 : 1;
  piece.shape.forEach((row, ry) => {
    row.forEach((v, rx) => {
      if (!v) return;
      drawBlock(piece.x+rx, piece.y+ry, COLORS[piece.type], a);
    });
  });
}

// ---------- mini canvases ----------
function clearMini(ctx2,w,h){ ctx2.clearRect(0,0,w,h); }

function drawMiniPiece(ctx2, piece, offsetRows=0){
  if (!piece) return;
  const shape = piece.shape;
  const w = shape[0].length;
  const h = shape.length;
  const startX = Math.floor((6 - w)/2);
  const startY = Math.floor((6 - h)/2) + offsetRows;

  shape.forEach((row,y)=>{
    row.forEach((v,x)=>{
      if (!v) return;
      ctx2.fillStyle = COLORS[piece.type];
      ctx2.fillRect((startX+x)*MINI_BLOCK, (startY+y)*MINI_BLOCK, MINI_BLOCK, MINI_BLOCK);
      ctx2.strokeStyle = "#111";
      ctx2.strokeRect((startX+x)*MINI_BLOCK, (startY+y)*MINI_BLOCK, MINI_BLOCK, MINI_BLOCK);
    });
  });
}

function renderHold(){
  clearMini(holdCtx, holdCanvas.width, holdCanvas.height);
  drawMiniPiece(holdCtx, holdPiece, 0);
}

function renderNext(){
  clearMini(nextCtx, nextCanvas.width, nextCanvas.height);
  for (let i=0; i<Math.min(3, nextQueue.length); i++){
    drawMiniPiece(nextCtx, nextQueue[i], i*6);
  }
}

// ---------- collision / merge ----------
function collision(piece){
  return piece.shape.some((row, ry)=>
    row.some((v, rx)=>{
      if (!v) return false;
      const nx = piece.x + rx;
      const ny = piece.y + ry;
      return (
        nx < 0 || nx >= COLS || ny >= ROWS ||
        (board[ny] && board[ny][nx])
      );
    })
  );
}

function merge(piece){
  piece.shape.forEach((row, ry)=>{
    row.forEach((v, rx)=>{
      if (!v) return;
      const y = piece.y + ry;
      const x = piece.x + rx;
      if (y >= 0 && y < ROWS && x >=0 && x < COLS){
        board[y][x] = COLORS[piece.type];
      }
    });
  });
}

function rotate(matrix){
  return matrix[0].map((_,i)=>matrix.map(r=>r[i])).reverse();
}

// ---------- particles ----------
function spawnParticlesForDrop(piece){
  const color = COLORS[piece.type];
  // spawn around bottom of piece
  for (let i=0; i<26; i++){
    const px = (piece.x + Math.random()*4) * BLOCK + BLOCK/2;
    const py = (piece.y + Math.random()*4) * BLOCK + BLOCK/2;
    particles.push({
      x: px, y: py,
      vx: (Math.random()-0.5)*240,
      vy: -(80 + Math.random()*220),
      life: 420 + Math.random()*220,
      color
    });
  }
}

function updateParticles(dt){
  particles = particles.filter(p => {
    p.life -= dt;
    p.vy += 600 * (dt/1000);
    p.x += p.vx * (dt/1000);
    p.y += p.vy * (dt/1000);
    return p.life > 0;
  });
}

function drawParticles(){
  for (const p of particles){
    const a = clamp(p.life/500, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x-2, p.y-2, 4, 4);
    ctx.globalAlpha = 1;
  }
}

// ---------- scoring & clears ----------
function boardIsEmpty(){
  for (let y=0; y<ROWS; y++){
    for (let x=0; x<COLS; x++){
      if (board[y][x]) return false;
    }
  }
  return true;
}

function findFullRows(){
  const rows = [];
  for (let y=0; y<ROWS; y++){
    if (board[y].every(c => c)) rows.push(y);
  }
  return rows;
}

function startLineClearAnimation(rows){
  clearingRows = { rows, t: 0 };
}

function applyClearRows(rows){
  let cleared = rows.length;

  board = board.filter((_, idx) => !rows.includes(idx));
  while (board.length < ROWS) board.unshift(Array(COLS).fill(0));

  linesCleared += cleared;

  // mode checks
  if (mode === "sprint" && linesCleared >= sprintTarget){
    winScreen("SPRINT CLEAR!");
  }

  // combo
  combo = lastClearWasLine ? combo + 1 : 1;
  lastClearWasLine = true;

  // base score per lines
  const base = [0, 100, 300, 500, 800][cleared] * level;

  // back-to-back bonus for tetris
  let b2bBonus = 0;
  if (cleared === 4){
    b2bBonus = backToBack ? Math.floor(base * 0.5) : 0;
    backToBack = true;
  } else {
    backToBack = false;
  }

  // combo bonus
  const comboBonus = Math.max(0, (combo - 1)) * 50 * level;

  score += base + b2bBonus + comboBonus;

  // perfect clear
  if (boardIsEmpty()){
    score += 1000 * level;
    toast("PERFECT CLEAR!");
    sfx("perfect");
  } else {
    if (cleared === 1) toast(combo >= 2 ? `SINGLE x${combo}` : "SINGLE");
    if (cleared === 2) toast(combo >= 2 ? `DOUBLE x${combo}` : "DOUBLE");
    if (cleared === 3) toast(combo >= 2 ? `TRIPLE x${combo}` : "TRIPLE");
    if (cleared === 4) toast(backToBack ? `TETRIS B2B! x${combo}` : (combo >= 2 ? `TETRIS x${combo}` : "TETRIS!"));
  }

  if (cleared === 4) sfx("tetris");
  else sfx("line");

  // level up (marathon)
  if (mode === "marathon"){
    if (linesCleared >= level * 10){
      level++;
      dropSpeed *= 0.9;
      toast(`LEVEL UP! ${level}`);
    }
  }
}

function settleNoClear(){
  // if no line clear, reset combo chain
  lastClearWasLine = false;
  combo = 0;
}

// ---------- queue / spawn ----------
function ensureQueue(){
  while (nextQueue.length < 5) nextQueue.push(randomPiece());
}

function spawnPiece(){
  ensureQueue();
  currentPiece = nextQueue.shift();
  nextQueue.push(randomPiece());
  canHold = true;

  if (collision(currentPiece)){
    triggerGameOver();
  }

  renderNext();
  renderHold();
}

// ---------- moves ----------
function hardDrop(){
  if (!currentPiece) return;
  let moved = false;
  while (!collision(currentPiece)){
    currentPiece.y++;
    moved = true;
  }
  if (moved) currentPiece.y--;

  spawnParticlesForDrop(currentPiece);
  sfx("drop");

  merge(currentPiece);

  const full = findFullRows();
  if (full.length){
    startLineClearAnimation(full);
  } else {
    settleNoClear();
    spawnPiece();
  }
}

function hold(){
  if (!canHold || !currentPiece) return;

  sfx("hold");

  if (!holdPiece){
    holdPiece = clonePiece(currentPiece);
    spawnPiece();
  } else {
    const temp = clonePiece(currentPiece);
    currentPiece = clonePiece(holdPiece);
    holdPiece = temp;
    currentPiece.x = 3; currentPiece.y = 0;
    if (collision(currentPiece)) triggerGameOver();
  }

  canHold = false;
  renderHold();
  renderNext();
}

// ---------- HUD ----------
function loadHigh(){
  const v = Number(localStorage.getItem(HIGH_KEY) || "0");
  return Number.isFinite(v) ? v : 0;
}

function setHigh(v){
  localStorage.setItem(HIGH_KEY, String(v));
}

function updateHud(){
  scoreEl.textContent = score;
  highScoreEl.textContent = highScore;
  levelEl.textContent = level;
  linesEl.textContent = linesCleared;

  if (score > highScore){
    highScore = score;
    setHigh(highScore);
  }

  if (mode === "ultra"){
    // append timer visually
    levelEl.textContent = `${level}  |  ${ultraTimeLeft}s`;
  }
}

// ---------- reset / mode ----------
function resetGame(){
  board = Array.from({length: ROWS}, ()=>Array(COLS).fill(0));
  score = 0;
  level = 1;
  linesCleared = 0;
  dropSpeed = 1000;

  currentPiece = null;
  holdPiece = null;
  canHold = true;
  nextQueue = [];

  paused = false;
  isGameOver = false;

  combo = 0;
  backToBack = false;
  lastClearWasLine = false;

  clearingRows = null;
  gameOverAnim = null;
  particles = [];

  // modes
  mode = modeSel.value;
  ultraTimeLeft = 120;
  sprintTarget = 40;

  hideOverlay();
  spawnPiece();
  updateHud();

  startBGM();
}

// ---------- input ----------
document.addEventListener("keydown", (e)=>{
  const key = e.key.toLowerCase();

  // Pause
  if (key === "p"){ setPaused(!paused); return; }

  // Restart
  if (key === "r"){ resetGame(); return; }

  // Theme
  if (key === "t"){ cycleTheme(); return; }

  // Audio toggle quick
  if (key === "m"){ toggleAudio(); return; }

  if (paused || isGameOver) return;
  if (!currentPiece) return;

  if (e.key === "ArrowLeft"){
    currentPiece.x--;
    if (collision(currentPiece)) currentPiece.x++;
    else sfx("move");
  }

  if (e.key === "ArrowRight"){
    currentPiece.x++;
    if (collision(currentPiece)) currentPiece.x--;
    else sfx("move");
  }

  if (e.key === "ArrowDown"){
    currentPiece.y++;
    if (collision(currentPiece)) currentPiece.y--;
    else sfx("soft");
  }

  if (e.key === "ArrowUp"){
    const rotated = rotate(currentPiece.shape);
    const backup = currentPiece.shape;
    currentPiece.shape = rotated;
    if (collision(currentPiece)) currentPiece.shape = backup;
    else sfx("rotate");
  }

  if (e.key === " "){
    hardDrop();
  }

  if (key === "c"){
    hold();
  }
});

// ---------- UI buttons ----------
btnAudio.addEventListener("click", toggleAudio);
btnTheme.addEventListener("click", cycleTheme);

modeSel.addEventListener("change", ()=>{
  // restart on mode change (simple + clean)
  resetGame();
});

function toggleAudio(){
  audioOn = !audioOn;
  btnAudio.textContent = `Audio: ${audioOn ? "ON" : "OFF"}`;
  if (!audioOn) stopBGM();
  else startBGM();
  // unlock audio on first click
  ensureAudio();
  if (actx && actx.state === "suspended") actx.resume();
}

const themes = ["theme-neon", "theme-retro", "theme-minimal"];
let themeIndex = 0;
function cycleTheme(){
  themeIndex = (themeIndex + 1) % themes.length;
  document.body.classList.remove(...themes);
  document.body.classList.add(themes[themeIndex]);
  toast(themes[themeIndex].replace("theme-","THEME "));
}

// ---------- animations helpers ----------
function drawClearFlash(){
  if (!clearingRows) return;
  // flash rows white-ish
  const phase = Math.sin((clearingRows.t/180) * Math.PI); // 0..1..0
  const alpha = 0.25 + phase * 0.45;

  for (const y of clearingRows.rows){
    for (let x=0; x<COLS; x++){
      drawBlock(x, y, "#ffffff", alpha);
    }
  }
}

function stepGameOverWipe(dt){
  if (!gameOverAnim) return;

  gameOverAnim.t += dt;
  if (gameOverAnim.t < 35) return; // wipe speed
  gameOverAnim.t = 0;

  // paint row dark
  const y = gameOverAnim.row;
  if (y >= 0){
    for (let x=0; x<COLS; x++){
      board[y][x] = "rgba(255,255,255,0.10)";
    }
    gameOverAnim.row--;
  } else {
    // stop after wipe
    gameOverAnim = null;
  }
}

// ---------- loop ----------
function update(time = 0){
  const dt = time - lastTime;
  lastTime = time;

  // toast timing
  if (toastTimer > 0){
    toastTimer -= dt;
    if (toastTimer <= 0) toastEl.classList.add("hidden");
  }

  // ultra timer
  if (!paused && !isGameOver && mode === "ultra"){
    // subtract seconds with dt
    const before = ultraTimeLeft;
    ultraTimeLeft -= dt/1000;
    ultraTimeLeft = Math.max(0, Math.ceil(ultraTimeLeft));

    if (before !== ultraTimeLeft && ultraTimeLeft <= 10 && ultraTimeLeft > 0){
      // tiny warning beep
      beep(880, 0.03, "square", 0.04);
    }

    if (ultraTimeLeft <= 0){
      triggerGameOver();
      showOverlay("ULTRA OVER", "Press R to restart");
      isGameOver = true;
    }
  }

  // particles
  updateParticles(dt);

  // gameplay step
  if (!paused && !isGameOver){
    // if line clear anim is running, pause gravity
    if (clearingRows){
      clearingRows.t += dt;
      if (clearingRows.t >= 220){
        // apply actual clear
        const rows = clearingRows.rows;
        clearingRows = null;
        applyClearRows(rows);
        spawnPiece();
      }
    } else {
      dropCounter += dt;

      if (dropCounter > dropSpeed){
        currentPiece.y++;
        if (collision(currentPiece)){
          currentPiece.y--;
          merge(currentPiece);

          const full = findFullRows();
          if (full.length){
            startLineClearAnimation(full);
          } else {
            settleNoClear();
            spawnPiece();
          }
        }
        dropCounter = 0;
      }
    }
  } else {
    dropCounter = 0;
  }

  // game over wipe
  if (isGameOver) stepGameOverWipe(dt);

  // render
  drawBoard();

  if (currentPiece){
    // ghost
    const ghost = clonePiece(currentPiece);
    while (!collision(ghost)) ghost.y++;
    ghost.y--;
    drawPiece(ghost, true);
    drawPiece(currentPiece, false);
  }

  // clear flash
  drawClearFlash();

  // particles
  drawParticles();

  renderHold();
  renderNext();
  updateHud();

  requestAnimationFrame(update);
}

// ---------- start ----------
highScore = loadHigh();
highScoreEl.textContent = highScore;
btnAudio.textContent = `Audio: ${audioOn ? "ON" : "OFF"}`;

resetGame();
update();
