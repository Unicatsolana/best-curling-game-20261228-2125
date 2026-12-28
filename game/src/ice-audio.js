// Sound from oscillators and filtered noise, built on the first user
// gesture: granite rumble while a stone runs, the crack of a hit, brush
// scrub while sweeping, and a short two-note call when an end is scored.

export function createIceAudio() {
  let ctx = null;
  let rumbleGain = null;
  let scrubGain = null;

  function ensureContext() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const loop = (type, freq, q) => {
      const src = ctx.createBufferSource();
      src.buffer = noise; src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
      const gain = ctx.createGain(); gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start();
      return gain;
    };
    rumbleGain = loop("lowpass", 240, 0.6);
    scrubGain = loop("bandpass", 2100, 0.8);
    return ctx;
  }

  function setLevels(stoneSpeed, sweeping) {
    if (!ctx) return;
    const t = ctx.currentTime;
    rumbleGain.gain.setTargetAtTime(Math.min(0.16, stoneSpeed * 0.022), t, 0.08);
    scrubGain.gain.setTargetAtTime(sweeping ? 0.05 : 0, t, 0.05);
  }

  function stoneHit(strength) {
    if (!ensureContext()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(190 + strength * 40, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    gain.gain.setValueAtTime(Math.min(0.5, 0.12 + strength * 0.09), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + 0.18);
  }

  function releaseClick() {
    if (!ensureContext()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, t);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + 0.08);
  }

  function endScored(points) {
    if (!ensureContext()) return;
    const t = ctx.currentTime;
    [392, 523, 659].slice(0, points >= 2 ? 3 : 2).forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine"; osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, t + i * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + i * 0.14 + 0.34);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t + i * 0.14); osc.stop(t + i * 0.14 + 0.36);
    });
  }

  return { ensureContext, setLevels, stoneHit, releaseClick, endScored };
}
