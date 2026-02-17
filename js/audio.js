// audio.js
export function createAudio() {
  const audio = {
    audioOn: true,
    actx: null,
    master: null,
    bgmTimer: null,
    bgmStep: 0,
  };

  function ensureAudio() {
    if (audio.actx) return;
    audio.actx = new (window.AudioContext || window.webkitAudioContext)();
    audio.master = audio.actx.createGain();
    audio.master.gain.value = 0.22;
    audio.master.connect(audio.actx.destination);
  }

  function beep(freq, dur = 0.07, type = "square", gain = 0.14) {
    if (!audio.audioOn) return;
    ensureAudio();
    const o = audio.actx.createOscillator();
    const g = audio.actx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = gain;
    o.connect(g);
    g.connect(audio.master);

    const t = audio.actx.currentTime;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t);
    o.stop(t + dur);
  }

  function sfx(kind) {
    if (!audio.audioOn) return;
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

  function startBGM(getFlags) {
    if (!audio.audioOn) return;
    ensureAudio();
    stopBGM();
    audio.bgmStep = 0;

    const seq = [330, 392, 440, 392, 330, 294, 262, 294, 330, 392, 523, 392];
    audio.bgmTimer = setInterval(() => {
      const flags = getFlags?.() || { paused: false, isGameOver: false };
      if (!audio.audioOn || flags.paused || flags.isGameOver) return;
      beep(seq[audio.bgmStep % seq.length], 0.08, "square", 0.05);
      audio.bgmStep++;
    }, 140);
  }

  function stopBGM() {
    if (audio.bgmTimer) clearInterval(audio.bgmTimer);
    audio.bgmTimer = null;
  }

  function toggleAudio() {
    audio.audioOn = !audio.audioOn;
    ensureAudio();
    if (audio.actx && audio.actx.state === "suspended") audio.actx.resume();
    if (!audio.audioOn) stopBGM();
    return audio.audioOn;
  }

  return { audio, ensureAudio, beep, sfx, startBGM, stopBGM, toggleAudio };
}
