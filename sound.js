// Процедурный звуковой движок (Web Audio API) для Wisconsin Derby 1990
window.SoundFX = (function () {
  let ctx = null;
  let muted = false;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let skidFilter = null;
  let noiseBuffer = null;

  function init() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      ctx = new AudioCtx();
      createNoiseBuffer();
      setupEngine();
      setupSkid();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume();
    }
  }

  function createNoiseBuffer() {
    const bufferSize = ctx.sampleRate * 2;
    noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  function setupEngine() {
    engineOsc1 = ctx.createOscillator();
    engineOsc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    engineGain = ctx.createGain();

    engineOsc1.type = 'sawtooth';
    engineOsc2.type = 'triangle';
    engineOsc1.frequency.value = 42;
    engineOsc2.frequency.value = 21;

    filter.type = 'lowpass';
    filter.frequency.value = 260;

    engineGain.gain.value = 0.0;

    engineOsc1.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);

    engineOsc1.start();
    engineOsc2.start();
  }

  function setupSkid() {
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 950;
    skidFilter.Q.value = 3.2;

    skidGain = ctx.createGain();
    skidGain.gain.value = 0.0;

    noise.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(ctx.destination);

    noise.start();
  }

  function update(speed, isGas, isSkidding, isActive) {
    if (!ctx || !engineGain || !skidGain) return;
    const now = ctx.currentTime;

    if (muted || !isActive) {
      engineGain.gain.setTargetAtTime(0, now, 0.06);
      skidGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    // Обороты V8 зависят от скорости и нажатого газа
    const rpmBase = 36 + Math.min(1, speed / 0.85) * 78 + (isGas ? 14 : 0);
    engineOsc1.frequency.setTargetAtTime(rpmBase, now, 0.08);
    engineOsc2.frequency.setTargetAtTime(rpmBase * 0.5, now, 0.08);

    const targetEngVol = 0.055 + (isGas ? 0.035 : 0) + Math.min(0.03, speed * 0.03);
    engineGain.gain.setTargetAtTime(targetEngVol, now, 0.08);

    // Визг/шум скольжения покрышек по грунту
    const targetSkid = isSkidding ? Math.min(0.11, 0.03 + speed * 0.09) : 0;
    skidGain.gain.setTargetAtTime(targetSkid, now, 0.05);
  }

  function playCrash(intensity) {
    if (muted) return;
    init();
    if (!ctx || !noiseBuffer) return;

    const now = ctx.currentTime;
    const vol = Math.min(0.45, Math.max(0.08, intensity * 0.55));

    // Металлический скрежет (шумовой всплеск)
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520 + Math.random() * 250, now);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.3);

    // Низкий ударный басовый бум кузова
    const boom = ctx.createOscillator();
    const boomGain = ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(115, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.22);

    boomGain.gain.setValueAtTime(vol * 1.1, now);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    boom.connect(boomGain);
    boomGain.connect(ctx.destination);
    boom.start(now);
    boom.stop(now + 0.25);
  }

  function playBeep(isGo) {
    if (muted) return;
    init();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);

    const dur = isGo ? 0.38 : 0.16;
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playWin() {
    if (muted) return;
    init();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }

  function toggleMute() {
    muted = !muted;
    if (!muted) init();
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return { init, update, playCrash, playBeep, playWin, toggleMute, isMuted };
})();
