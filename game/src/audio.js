// All sound is synthesised with WebAudio: no audio files, no network.
// Kick thumps, whistles, UI blips and a crowd that murmurs, swells and roars.
export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let crowdSrc = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      master.connect(ctx.destination);
      startCrowd();
      started = true;
      return true;
    } catch {
      return false;
    }
  }

  function noiseBuffer(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  // The crowd: looped filtered noise at a low murmur, swelling with excitement.
  function startCrowd() {
    crowdSrc = ctx.createBufferSource();
    crowdSrc.buffer = noiseBuffer(2.5);
    crowdSrc.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.6;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.035;
    crowdSrc.connect(filter);
    filter.connect(crowdGain);
    crowdGain.connect(master);
    crowdSrc.start();
    // A slow swell so the murmur breathes.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.13;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain);
    lfoGain.connect(crowdGain.gain);
    lfo.start();
  }

  function setCrowd(level) {
    if (!ctx || !crowdGain) return;
    const target = 0.03 + level * 0.09;
    crowdGain.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
  }

  function cheer(big) {
    if (!ctx) return;
    const t = ctx.currentTime;
    // A burst of bright noise, then a slow decay: the roar after a goal.
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(1.4);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(700, t);
    filter.frequency.linearRampToValueAtTime(1400, t + 0.25);
    filter.frequency.linearRampToValueAtTime(600, t + 1.2);
    filter.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(big ? 0.5 : 0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + 1.4);
    setCrowd(big ? 1 : 0.6);
    window.setTimeout(() => setCrowd(0.15), 2600);
  }

  function thump(power) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150 + power * 60, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.25 + power * 0.4, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + 0.15);
    // A click of boot on ball.
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(0.05);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.16 + power * 0.2, t);
    g2.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    src.connect(hp);
    hp.connect(g2);
    g2.connect(master);
    src.start(t);
    src.stop(t + 0.06);
  }

  function whistle(long) {
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const notes = long ? [0, 0.28, 0.56] : [0];
    const dur = long ? 0.24 : 0.55;
    notes.forEach((off) => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 2350;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + off);
      g.gain.exponentialRampToValueAtTime(0.11, t0 + off + 0.02);
      g.gain.setValueAtTime(0.11, t0 + off + dur - 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + off + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(t0 + off);
      osc.stop(t0 + off + dur + 0.02);
    });
  }

  function blip(freq, dur, vol) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function powerup() {
    blip(520, 0.09, 0.2);
    window.setTimeout(() => blip(780, 0.12, 0.2), 80);
    window.setTimeout(() => blip(1040, 0.16, 0.18), 160);
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); },
    get ready() { return started; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    get isMuted() { return muted; },
    kick(power) { if (ensure()) thump(power); },
    goal(big) { if (ensure()) cheer(big); },
    whistle(long) { if (ensure()) whistle(long); },
    click() { if (ensure()) blip(660, 0.06, 0.14); },
    powerup() { if (ensure()) powerup(); },
    tackle() { if (ensure()) thump(0.4); },
    crowd(level) { if (ctx) setCrowd(level); },
  };
}
