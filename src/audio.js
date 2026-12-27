window.Flagbluff = window.Flagbluff || {};

(function (app) {
  let audioCtx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;
  let noiseBuffer = null;

  let sfxMuted = false;
  let musicMuted = false;
  let musicTimer = null;
  let musicPlaying = false;
  let stepIndex = 0;

  try {
    sfxMuted = localStorage.getItem('flagbluff_sfx_muted') === '1';
    musicMuted = localStorage.getItem('flagbluff_music_muted') === '1';
  } catch (_) {}

  function ensureCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      audioCtx = new Ctx();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.9;
      masterGain.connect(audioCtx.destination);

      musicGain = audioCtx.createGain();
      musicGain.gain.value = musicMuted ? 0 : 0.24;
      musicGain.connect(masterGain);

      sfxGain = audioCtx.createGain();
      sfxGain.gain.value = sfxMuted ? 0 : 0.85;
      sfxGain.connect(masterGain);

      // Short filtered white-noise buffer for crisp soft hi-hats
      const length = Math.floor(audioCtx.sampleRate * 0.04);
      noiseBuffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      }
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function tone(freq, dur, type = 'triangle', vol = 0.08, delay = 0, slideTo = null, bus = 'sfx') {
    if (bus === 'sfx' && sfxMuted) return;
    if (bus === 'music' && musicMuted) return;
    const ctx = ensureCtx();
    if (!ctx) return;

    const targetBus = bus === 'music' ? musicGain : sfxGain;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(gain);
    gain.connect(targetBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function softKick(vol = 0.14) {
    if (musicMuted) return;
    const ctx = ensureCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    osc.connect(gain);
    gain.connect(musicGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  function softHat(vol = 0.06) {
    if (musicMuted) return;
    const ctx = ensureCtx();
    if (!ctx || !noiseBuffer) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6500;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(musicGain);
    src.start(t);
    src.stop(t + 0.04);
  }

  // Upbeat 116 BPM playful Capture-the-Flag groove (C major / A minor pentatonic)
  const STEP_MS = Math.round((60 / 116 / 2) * 1000); // 8th notes (~259ms)
  const BASS_PATTERN = [
    130.81, 0, 130.81, 146.83, 164.81, 0, 146.83, 0, // C3
    110.00, 0, 110.00, 130.81, 146.83, 0, 130.81, 0, // A2
    174.61, 0, 174.61, 164.81, 146.83, 0, 130.81, 0, // F3
    196.00, 0, 146.83, 0,      196.00, 0, 164.81, 0  // G3
  ];
  const LEAD_PATTERN = [
    523.25, 0, 659.25, 587.33, 523.25, 0, 392.00, 0,
    440.00, 0, 523.25, 440.00, 392.00, 0, 329.63, 0,
    349.23, 0, 440.00, 523.25, 587.33, 0, 523.25, 0,
    587.33, 0, 659.25, 587.33, 523.25, 392.00, 440.00, 0
  ];
  const CHORD_STABS = {
    0:  [261.63, 329.63, 392.00], // C
    8:  [220.00, 261.63, 329.63], // Am
    16: [261.63, 349.23, 440.00], // F
    24: [246.94, 293.66, 392.00]  // G
  };

  function tickMusic() {
    if (!audioCtx || musicMuted || audioCtx.state !== 'running') return;
    const i = stepIndex % 32;

    if (i % 4 === 0) softKick(0.22);
    if (i % 2 === 1) softHat(0.065);

    const bass = BASS_PATTERN[i];
    if (bass) tone(bass, 0.21, 'triangle', 0.16, 0, null, 'music');

    const lead = LEAD_PATTERN[i];
    if (lead) tone(lead, 0.17, 'sine', 0.11, 0, null, 'music');

    const chord = CHORD_STABS[i];
    if (chord) {
      chord.forEach((freq) => tone(freq, 0.42, 'triangle', 0.045, 0, null, 'music'));
    }

    stepIndex = (stepIndex + 1) % 32;
  }

  function startMusic() {
    const ctx = ensureCtx();
    if (!ctx) return;
    if (musicPlaying) return;
    musicPlaying = true;
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = setInterval(tickMusic, STEP_MS);
  }

  function stopMusic() {
    musicPlaying = false;
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function syncGains() {
    if (sfxGain) sfxGain.gain.value = sfxMuted ? 0 : 0.85;
    if (musicGain) musicGain.gain.value = musicMuted ? 0 : 0.24;
  }

  app.sfx = {
    tap:   () => tone(520, 0.05, 'triangle', 0.05),
    play:  () => { tone(380, 0.06, 'sine', 0.07); tone(580, 0.08, 'triangle', 0.06, 0.04); },
    flip:  () => tone(280, 0.14, 'sine', 0.06, 0, 560),
    win:   () => { tone(523, 0.09, 'triangle', 0.08); tone(659, 0.14, 'triangle', 0.08, 0.08); },
    lose:  () => { tone(240, 0.11, 'sawtooth', 0.05); tone(155, 0.18, 'sawtooth', 0.05, 0.09); },
    tie:   () => { tone(340, 0.08, 'triangle', 0.05); tone(340, 0.08, 'triangle', 0.05, 0.09); },
    flag:  () => { tone(587, 0.09, 'triangle', 0.09); tone(784, 0.12, 'triangle', 0.09, 0.08); tone(1046, 0.22, 'triangle', 0.09, 0.16); },
    drop:  () => tone(420, 0.12, 'sawtooth', 0.06, 0, 140),
    score: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.15, 'triangle', 0.09, i * 0.075))
  };

  app.audio = {
    unlock() {
      ensureCtx();
      syncGains();
      if (!musicMuted && !musicPlaying) startMusic();
    },
    toggleMute() {
      sfxMuted = !sfxMuted;
      try { localStorage.setItem('flagbluff_sfx_muted', sfxMuted ? '1' : '0'); } catch (_) {}
      syncGains();
      return sfxMuted;
    },
    toggleMusic() {
      musicMuted = !musicMuted;
      try { localStorage.setItem('flagbluff_music_muted', musicMuted ? '1' : '0'); } catch (_) {}
      ensureCtx();
      syncGains();
      if (!musicMuted && !musicPlaying) startMusic();
      return musicMuted;
    },
    stopMusic,
    isSfxMuted: () => sfxMuted,
    isMusicMuted: () => musicMuted
  };

  // Backwards-compatible alias
  app.toggleMute = () => app.audio.toggleMute();
})(window.Flagbluff);
