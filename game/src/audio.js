// audio.js: every sound is synthesized with WebAudio — no audio files.
// A kick thump, a referee whistle, a goal horn and a crowd that swells
// when the ball crosses the line. The context starts on the first input
// (browsers block audio before a gesture) and M mutes everything.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  // Call from any user gesture. Safe to call repeatedly.
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  _noiseBuffer(seconds) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  // A boot or a pass: short low thump.
  kick(power = 0.5) {
    if (!this.ctx || this.muted) return;
    this._tone(130, 0.09, 'sine', 0.35 + 0.4 * power, 48);
  }

  // A click for menus and kickoff.
  click() {
    this._tone(660, 0.06, 'triangle', 0.25);
  }

  // Referee whistle. blasts: 1 short, 3 for full time.
  whistle(blasts = 1) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    for (let b = 0; b < blasts; b++) {
      const start = t0 + b * 0.45;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      lfo.type = 'sine';
      lfo.frequency.value = 28;
      lfoGain.gain.value = 120;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.03);
      gain.gain.setValueAtTime(0.16, start + 0.28);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.38);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(start);
      lfo.start(start);
      osc.stop(start + 0.4);
      lfo.stop(start + 0.4);
    }
  }

  // Goal horn: a rising chord, then the crowd.
  horn() {
    if (!this.ctx || this.muted) return;
    [220, 277, 330].forEach((f) => this._tone(f, 0.9, 'sawtooth', 0.12, f * 1.01));
    this._tone(440, 0.9, 'sawtooth', 0.07, 440);
  }

  // The crowd: filtered noise that swells and fades over ~2 seconds.
  cheer(big = true) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const dur = big ? 2.2 : 1.0;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(dur);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(big ? 0.5 : 0.22, t0 + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur);
  }
}
