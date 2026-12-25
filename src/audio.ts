export class RainAudio {
  private context: AudioContext | undefined;
  private master: GainNode | undefined;
  private rain: GainNode | undefined;
  private enabled = false;
  private intensity = 0.65;
  private chimeTimer: ReturnType<typeof setInterval> | undefined;

  async setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (enabled && !this.context) this.create();
    if (this.context && this.master) this.master.gain.setTargetAtTime(enabled ? 0.38 : 0, this.context.currentTime, 0.6);
    if (enabled && !this.chimeTimer) this.chimeTimer = setInterval(() => { if (!document.hidden) this.chime(); }, 8500);
    if (!enabled && this.chimeTimer) { clearInterval(this.chimeTimer); this.chimeTimer = undefined; }
    if (enabled) await this.context?.resume();
  }

  setRain(intensity: number) {
    this.intensity = intensity;
    if (this.context && this.rain) this.rain.gain.setTargetAtTime(intensity * 0.75, this.context.currentTime, 0.4);
  }

  private create() {
    const context = new AudioContext();
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = 0;
    this.master.connect(context.destination);
    const buffer = context.createBuffer(2, context.sampleRate * 4, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      let smooth = 0;
      for (let i = 0; i < data.length; i++) { smooth = (smooth + (Math.random() * 2 - 1) * 0.12) / 1.12; data[i] = smooth * 2.8; }
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2600;
    this.rain = context.createGain();
    this.rain.gain.value = this.intensity * 0.75;
    source.connect(filter).connect(this.rain).connect(this.master);
    source.start();
  }

  chime(celebration = false) {
    if (!this.context || !this.master || !this.enabled) return;
    const notes = celebration ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
    const context = this.context;
    notes.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      const at = context.currentTime + index * (celebration ? 0.16 : 0.52);
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(0.065, at + 0.02);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + 3);
      oscillator.connect(envelope).connect(this.master!);
      oscillator.start(at);
      oscillator.stop(at + 3.1);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
    });
  }

  async suspend() { if (this.context?.state === 'running') await this.context.suspend(); }
  async resume() { if (this.enabled && this.context?.state === 'suspended') await this.context.resume(); }
  dispose() { clearInterval(this.chimeTimer); void this.context?.close(); }
}
