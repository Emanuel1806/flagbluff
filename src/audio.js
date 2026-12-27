window.Flagbluff = window.Flagbluff || {};

(function (app) {
  let audioCtx = null;
  let muted = false;

  function tone(freq, dur, type = 'triangle', vol = 0.075, delay = 0, slideTo = null) {
    if (muted) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.01);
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

  app.toggleMute = () => {
    muted = !muted;
    return muted;
  };
})(window.Flagbluff);
