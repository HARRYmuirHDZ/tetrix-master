// ui.js
import { MINI_BLOCK, clamp } from "..js/board.js";

export function initUI(dom, state, audioApi, themeApi) {
  const {
    scoreEl, highScoreEl, levelEl, linesEl,
    overlayEl, overlayTitleEl, overlayHintEl,
    toastEl, modeSel, btnAudio, btnTheme,
    holdCanvas, holdCtx, nextCanvas, nextCtx,
  } = dom;

  let toastTimer = 0;

  function showOverlay(title, hint) {
    overlayTitleEl.textContent = title;
    overlayHintEl.textContent = hint;
    overlayEl.classList.remove("hidden");
    overlayEl.setAttribute("aria-hidden", "false");
  }

  function hideOverlay() {
    overlayEl.classList.add("hidden");
    overlayEl.setAttribute("aria-hidden", "true");
  }

  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.remove("hidden");
    toastTimer = 900;
  }

  function stepToast(dt) {
    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) toastEl.classList.add("hidden");
    }
  }

  function updateHud() {
    scoreEl.textContent = state.score;
    highScoreEl.textContent = state.highScore;
    levelEl.textContent = state.level;
    linesEl.textContent = state.linesCleared;

    if (state.score > state.highScore) {
      state.highScore = state.score;
      state.saveHighScore(state.highScore);
      highScoreEl.textContent = state.highScore;
    }

    if (state.mode === "ultra") {
      levelEl.textContent = `${state.level}  |  ${state.ultraTimeLeft}s`;
    }
  }

  function setPaused(next) {
    if (state.isGameOver) return;
    state.paused = next;
    if (state.paused) showOverlay("PAUSED", "Press P to resume");
    else hideOverlay();
  }

  function triggerGameOver(title = "GAME OVER", hint = "Press R to restart") {
    if (state.isGameOver) return;
    state.isGameOver = true;
    state.paused = false;
    showOverlay(title, hint);
    state.gameOverAnim = { row: state.ROWS - 1, t: 0 };
    audioApi.sfx("gameover");
  }

  function winScreen(text) {
    state.paused = true;
    showOverlay(text, "Press R to play again");
    audioApi.sfx("win");
  }

  // Mini canvases (hold / next)
  function clearMini(ctx2, w, h) { ctx2.clearRect(0, 0, w, h); }

  function drawMiniPiece(ctx2, piece, COLORS, offsetRows = 0) {
    if (!piece) return;
    const shape = piece.shape;
    const w = shape[0].length;
    const h = shape.length;
    const startX = Math.floor((6 - w) / 2);
    const startY = Math.floor((6 - h) / 2) + offsetRows;

    shape.forEach((row, y) => {
      row.forEach((v, x) => {
        if (!v) return;
        ctx2.fillStyle = COLORS[piece.type];
        ctx2.fillRect((startX + x) * MINI_BLOCK, (startY + y) * MINI_BLOCK, MINI_BLOCK, MINI_BLOCK);
        ctx2.strokeStyle = "#111";
        ctx2.strokeRect((startX + x) * MINI_BLOCK, (startY + y) * MINI_BLOCK, MINI_BLOCK, MINI_BLOCK);
      });
    });
  }

  function renderHold(COLORS) {
    clearMini(holdCtx, holdCanvas.width, holdCanvas.height);
    drawMiniPiece(holdCtx, state.holdPiece, COLORS, 0);
  }

  function renderNext(COLORS) {
    clearMini(nextCtx, nextCanvas.width, nextCanvas.height);
    for (let i = 0; i < Math.min(3, state.nextQueue.length); i++) {
      drawMiniPiece(nextCtx, state.nextQueue[i], COLORS, i * 6);
    }
  }

  // Themes
  const themes = ["theme-neon", "theme-retro", "theme-minimal"];
  let themeIndex = 0;
  function cycleTheme() {
    themeIndex = (themeIndex + 1) % themes.length;
    document.body.classList.remove(...themes);
    document.body.classList.add(themes[themeIndex]);
    toast(themes[themeIndex].replace("theme-", "THEME "));
  }

  // Wire buttons
  btnAudio.addEventListener("click", () => {
    const on = audioApi.toggleAudio();
    btnAudio.textContent = `Audio: ${on ? "ON" : "OFF"}`;
    if (on) audioApi.startBGM(() => ({ paused: state.paused, isGameOver: state.isGameOver }));
  });

  btnTheme.addEventListener("click", () => cycleTheme());

  modeSel.addEventListener("change", () => {
    // reinicia en game.js vía callback
    state.onModeChange?.();
  });

  // Expose
  return {
    showOverlay, hideOverlay, toast, stepToast,
    updateHud, setPaused, triggerGameOver, winScreen,
    renderHold, renderNext,
    cycleTheme,
  };
}

// partículas (se quedan aquí porque dibujan en el ctx)
export function updateParticles(state, dt) {
  state.particles = state.particles.filter(p => {
    p.life -= dt;
    p.vy += 600 * (dt / 1000);
    p.x += p.vx * (dt / 1000);
    p.y += p.vy * (dt / 1000);
    return p.life > 0;
  });
}

export function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const a = clamp(p.life / 500, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    ctx.globalAlpha = 1;
  }
}
