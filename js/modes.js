// modes.js
export function initModeState(state, mode) {
  state.mode = mode;
  state.ultraTimeLeft = 120;
  state.sprintTarget = 40;
}

export function stepUltraTimer(state, dt, audioApi, uiApi) {
  if (state.paused || state.isGameOver || state.mode !== "ultra") return;

  const before = state.ultraTimeLeft;
  state.ultraTimeLeft -= dt / 1000;
  state.ultraTimeLeft = Math.max(0, Math.ceil(state.ultraTimeLeft));

  if (before !== state.ultraTimeLeft && state.ultraTimeLeft <= 10 && state.ultraTimeLeft > 0) {
    audioApi.beep(880, 0.03, "square", 0.04);
  }

  if (state.ultraTimeLeft <= 0) {
    uiApi.triggerGameOver("ULTRA OVER", "Press R to restart");
    state.isGameOver = true;
  }
}

export function checkSprintWin(state, uiApi) {
  if (state.mode === "sprint" && state.linesCleared >= state.sprintTarget) {
    uiApi.winScreen("SPRINT CLEAR!");
  }
}
