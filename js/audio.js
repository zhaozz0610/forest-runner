// audio.js
// Web Audio API 合成式音效，零外部资源。

class AudioSystem {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._unlocked = false;
  }

  /** 必须在用户首次交互后调用，解锁 AudioContext。 */
  unlock() {
    if (this._unlocked) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.42;
      this.master.connect(this.ctx.destination);
      this._unlocked = true;
    } catch (e) {
      this._unlocked = false;
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  toggle() {
    this.muted = !this.muted;
    return this.muted;
  }

  /** 基础合成单元：振荡器 + 包络。 */
  _tone({ freq = 440, type = 'sine', dur = 0.15, gain = 0.3, slideTo = null, delay = 0, attack = 0.008 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  /** 短促的噪声爆破（用于撞击）。 */
  _noise({ dur = 0.18, gain = 0.25, delay = 0, filterFreq = 1200 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur);
  }

  coin() {
    this._tone({ freq: 880, type: 'triangle', dur: 0.08, gain: 0.22 });
    this._tone({ freq: 1320, type: 'triangle', dur: 0.12, gain: 0.20, delay: 0.06 });
  }

  crystal() {
    this._tone({ freq: 660, type: 'sine', dur: 0.22, gain: 0.28, slideTo: 1100 });
    this._tone({ freq: 990, type: 'sine', dur: 0.20, gain: 0.18, delay: 0.04 });
  }

  heart() {
    this._tone({ freq: 523, type: 'sine', dur: 0.14, gain: 0.30 });
    this._tone({ freq: 784, type: 'sine', dur: 0.20, gain: 0.25, delay: 0.10 });
    this._tone({ freq: 1047, type: 'sine', dur: 0.18, gain: 0.18, delay: 0.20 });
  }

  hurt() {
    this._noise({ dur: 0.20, gain: 0.28, filterFreq: 800 });
    this._tone({ freq: 220, type: 'sawtooth', dur: 0.26, gain: 0.26, slideTo: 110 });
  }

  gameover() {
    [523, 392, 311, 233].forEach((f, i) =>
      this._tone({ freq: f, type: 'triangle', dur: 0.28, gain: 0.28, delay: i * 0.16 })
    );
  }

  click() {
    this._tone({ freq: 600, type: 'square', dur: 0.04, gain: 0.14 });
    this._tone({ freq: 900, type: 'square', dur: 0.04, gain: 0.10, delay: 0.02 });
  }

  start() {
    this._tone({ freq: 392, type: 'triangle', dur: 0.12, gain: 0.22 });
    this._tone({ freq: 523, type: 'triangle', dur: 0.12, gain: 0.22, delay: 0.10 });
    this._tone({ freq: 784, type: 'triangle', dur: 0.18, gain: 0.22, delay: 0.20 });
  }
}
