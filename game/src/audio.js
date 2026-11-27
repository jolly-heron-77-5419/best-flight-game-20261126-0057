// Skylane Courier — all sound is synthesised with WebAudio. No audio files,
// no network: an engine hum, wind, and a few chimes built from oscillators.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.windGain = null;
    this.windFilter = null;
    this.muted = false;
    this.started = false;
  }

  // Browsers only allow audio after a user gesture; call from a click or key.
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);

      // Engine: two detuned saws through a low-pass, pitch follows throttle.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 55;
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = 'square';
      this.engineOsc2.frequency.value = 28;
      const engineFilter = this.ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(engineFilter);
      this.engineOsc2.connect(engineFilter);
      engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);
      this.engineOsc.start();
      this.engineOsc2.start();

      // Wind: looped noise through a band-pass, loudness follows airspeed.
      const length = this.ctx.sampleRate * 2;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 700;
      this.windFilter.Q.value = 0.6;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      noise.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.master);
      noise.start();
      this.started = true;
    } catch (err) {
      this.ctx = null; // sound is garnish; a silent game still flies
    }
  }

  // Called every frame while flying; throttle 0..1, speed in m/s.
  update(throttle, speed, flying) {
    if (!this.ctx || !this.started) return;
    const t = this.ctx.currentTime;
    const target = flying ? 0.05 + throttle * 0.075 : 0;
    this.engineGain.gain.setTargetAtTime(target, t, 0.12);
    this.engineOsc.frequency.setTargetAtTime(46 + throttle * 62 + speed * 0.35, t, 0.1);
    this.engineOsc2.frequency.setTargetAtTime(23 + throttle * 30, t, 0.1);
    this.windGain.gain.setTargetAtTime(flying ? Math.min(0.12, speed * 0.0013) : 0, t, 0.2);
    this.windFilter.frequency.setTargetAtTime(420 + speed * 9, t, 0.2);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
    }
  }

  // Short melodic blip: a sine note with a quick decay.
  blip(freq, when, duration, volume) {
    if (!this.ctx || !this.started || this.muted) return;
    const t0 = this.ctx.currentTime + (when || 0);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume || 0.22, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + (duration || 0.28));
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + (duration || 0.28) + 0.05);
  }

  ringChime(perfect) {
    this.blip(880, 0, 0.22, 0.2);
    this.blip(1318, 0.07, 0.3, 0.18);
    if (perfect) this.blip(1760, 0.14, 0.35, 0.16);
  }

  successFanfare() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, i) => this.blip(n, i * 0.11, 0.32, 0.2));
  }

  thud() {
    if (!this.ctx || !this.started || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90, t0);
    osc.frequency.exponentialRampToValueAtTime(32, t0 + 0.3);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.5, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.35);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + 0.4);
  }

  click() { this.blip(660, 0, 0.08, 0.12); }
}
