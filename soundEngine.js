/**
 * soundEngine.js
 * Synthesized Web Audio API chess sound effects (zero external assets).
 * Includes: click, move, capture, check, castle, promote, gameOver, illegal.
 */

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  _ensureContext() {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  isMuted() {
    return this.muted;
  }

  _playTone(freqStart, freqEnd, duration, type = 'triangle', volume = 0.08, delay = 0) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.015);
  }

  _playNoiseBurst(duration, volume = 0.06, filterFreq = 1400, delay = 0) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, start);
    filter.Q.setValueAtTime(1.2, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(start);
    noise.stop(start + duration + 0.01);
  }

  playClick() {
    this._playTone(540, 280, 0.045, 'sine', 0.045);
  }

  playMove() {
    this._playTone(230, 110, 0.065, 'triangle', 0.11);
    this._playNoiseBurst(0.035, 0.045, 900);
  }

  playCapture() {
    this._playTone(190, 72, 0.085, 'sawtooth', 0.09);
    this._playNoiseBurst(0.065, 0.09, 1750);
  }

  playCastle() {
    this._playTone(240, 115, 0.06, 'triangle', 0.1, 0);
    this._playNoiseBurst(0.03, 0.04, 950, 0);
    this._playTone(270, 125, 0.06, 'triangle', 0.1, 0.085);
    this._playNoiseBurst(0.03, 0.04, 1100, 0.085);
  }

  playCheck() {
    this._playTone(620, 480, 0.11, 'sine', 0.09, 0);
    this._playTone(880, 740, 0.14, 'triangle', 0.09, 0.075);
  }

  playPromote() {
    this._playTone(440, 440, 0.09, 'triangle', 0.08, 0);
    this._playTone(554.37, 554.37, 0.09, 'triangle', 0.08, 0.065);
    this._playTone(659.25, 880, 0.18, 'triangle', 0.09, 0.13);
  }

  playGameOver() {
    this._playTone(392.0, 392.0, 0.22, 'triangle', 0.08, 0);
    this._playTone(493.88, 493.88, 0.22, 'triangle', 0.08, 0.1);
    this._playTone(587.33, 587.33, 0.34, 'triangle', 0.09, 0.2);
  }

  playIllegal() {
    this._playTone(145, 110, 0.09, 'sawtooth', 0.045);
  }

  /* ========================================================================
     Universal Shield SFX & Special Piece Techniques SFX
     ======================================================================== */

  playShieldBlock() {
    // Unified crystalline shield absorption / shatter + rebound whoosh
    this._playTone(680, 220, 0.14, 'sawtooth', 0.095, 0);
    this._playTone(980, 480, 0.16, 'triangle', 0.08, 0.02);
    this._playNoiseBurst(0.1, 0.085, 2900, 0.015);
  }

  playDismantle() {
    // Twin razor-sharp metallic slashes
    this._playNoiseBurst(0.085, 0.12, 3200, 0);
    this._playTone(1150, 260, 0.1, 'sawtooth', 0.075, 0);
    this._playNoiseBurst(0.09, 0.11, 2800, 0.07);
    this._playTone(960, 220, 0.11, 'sawtooth', 0.07, 0.07);
  }

  playFuga() {
    // Arrow ignition whoosh + deep flame detonation + crackle
    this._playTone(680, 180, 0.14, 'sine', 0.07, 0);
    this._playTone(135, 42, 0.34, 'sawtooth', 0.13, 0.09);
    this._playNoiseBurst(0.28, 0.12, 720, 0.09);
    this._playNoiseBurst(0.18, 0.06, 2100, 0.2);
  }

  playMalevolentShrine() {
    // Deep ominous domain expansion resonance + rapid barrage of slashes
    this._playTone(92, 58, 0.55, 'sawtooth', 0.11, 0);
    this._playTone(138, 88, 0.5, 'triangle', 0.08, 0.04);
    this._playNoiseBurst(0.07, 0.09, 3100, 0.12);
    this._playNoiseBurst(0.07, 0.09, 2700, 0.21);
    this._playNoiseBurst(0.08, 0.1, 3400, 0.3);
    this._playNoiseBurst(0.09, 0.1, 2900, 0.39);
  }

  /* ========================================================================
     Satoru Gojo Capture Techniques SFX
     ======================================================================== */

  playGojoRed() {
    // Crimson Cursed Technique Reversal: Red repulsive shockwave
    this._playTone(320, 880, 0.09, 'sawtooth', 0.075, 0);
    this._playTone(170, 52, 0.26, 'sawtooth', 0.12, 0.07);
    this._playNoiseBurst(0.2, 0.11, 1300, 0.07);
  }

  playGojoBlue() {
    // Azure Cursed Technique Lapse: Blue gravitational implosion
    this._playTone(640, 140, 0.22, 'sine', 0.1, 0);
    this._playTone(210, 68, 0.28, 'triangle', 0.11, 0.05);
    this._playNoiseBurst(0.22, 0.09, 850, 0.06);
  }

  playGojoPurple() {
    // Hollow Purple: dual harmonic convergence + reality-tearing detonation
    this._playTone(440, 660, 0.16, 'sine', 0.08, 0);
    this._playTone(330, 220, 0.16, 'sawtooth', 0.075, 0);
    this._playTone(110, 36, 0.48, 'sawtooth', 0.14, 0.12);
    this._playNoiseBurst(0.38, 0.13, 1100, 0.12);
    this._playTone(880, 440, 0.3, 'triangle', 0.07, 0.18);
  }

  playGojoRct() {
    // Reverse Cursed Technique: luminous ascending healing arpeggio
    this._playTone(523.25, 523.25, 0.12, 'sine', 0.08, 0);
    this._playTone(659.25, 659.25, 0.12, 'sine', 0.08, 0.07);
    this._playTone(783.99, 783.99, 0.14, 'sine', 0.085, 0.14);
    this._playTone(1046.5, 1046.5, 0.24, 'triangle', 0.09, 0.21);
  }

  /* ========================================================================
     El Nigromante (Necromancy) SFX
     ======================================================================== */

  playNecroSummon() {
    // Spectral rising necromantic chime
    this._playTone(130, 260, 0.22, 'triangle', 0.09, 0);
    this._playTone(392, 523, 0.24, 'sine', 0.07, 0.08);
    this._playNoiseBurst(0.14, 0.06, 900, 0.04);
  }

  playNecroDarkSphere() {
    // Void orb launch + shatter pulse
    this._playTone(280, 74, 0.28, 'sawtooth', 0.1, 0);
    this._playTone(420, 160, 0.2, 'sine', 0.08, 0.05);
    this._playNoiseBurst(0.18, 0.09, 1100, 0.06);
  }

  playNecroLaunch() {
    // Projectile whoosh + 3x3 necromantic detonation
    this._playTone(220, 560, 0.12, 'triangle', 0.08, 0);
    this._playTone(140, 44, 0.36, 'sawtooth', 0.13, 0.1);
    this._playNoiseBurst(0.32, 0.12, 1000, 0.1);
  }

  playNecroShield() {
    // Dual-layer crystalline arcane barrier restore
    this._playTone(392, 587, 0.16, 'sine', 0.08, 0);
    this._playTone(587, 880, 0.22, 'triangle', 0.09, 0.09);
  }

  /* ========================================================================
     El Soberano (Imperial Command) SFX
     ======================================================================== */

  playSovereignAscend() {
    this._playTone(440, 659.25, 0.16, 'triangle', 0.085, 0);
    this._playTone(659.25, 880, 0.24, 'sine', 0.09, 0.09);
  }

  playSovereignAegis() {
    this._playTone(523.25, 783.99, 0.18, 'sine', 0.085, 0);
    this._playTone(783.99, 1046.5, 0.22, 'triangle', 0.085, 0.08);
  }

  playSovereignAssault() {
    this._playTone(293.66, 440, 0.12, 'sawtooth', 0.08, 0);
    this._playTone(440, 587.33, 0.18, 'triangle', 0.09, 0.08);
  }

  playSovereignGlory() {
    this._playTone(261.63, 392, 0.2, 'triangle', 0.09, 0);
    this._playTone(392, 523.25, 0.22, 'triangle', 0.09, 0.08);
    this._playTone(523.25, 783.99, 0.34, 'sine', 0.1, 0.16);
    this._playNoiseBurst(0.24, 0.07, 1600, 0.14);
  }

  /* ========================================================================
     Party Anomaly Mode (SCP Horror / Web Audio Synthetic) SFX
     ======================================================================== */

  playAnomalyShriek(durationSec = 1.25) {
    // Monstruo Tímido: piercing, distorted high-pitched shriek synced to 1300ms phase
    if (this.muted) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = Math.max(0.45, durationSec);

    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = ((3 + 18) * x * 20 * (Math.PI / 180)) / (Math.PI + 18 * Math.abs(x));
    }
    shaper.curve = curve;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1320, now);
    filter.frequency.exponentialRampToValueAtTime(2480, now + dur * 0.45);
    filter.frequency.exponentialRampToValueAtTime(1650, now + dur);
    filter.Q.value = 3.2;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.13, now + 0.08);
    masterGain.gain.setValueAtTime(0.12, now + dur * 0.72);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(680, now);
    osc1.frequency.exponentialRampToValueAtTime(1720, now + dur * 0.32);
    osc1.frequency.exponentialRampToValueAtTime(1240, now + dur);

    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(725, now);
    osc2.frequency.exponentialRampToValueAtTime(1840, now + dur * 0.35);
    osc2.frequency.exponentialRampToValueAtTime(1310, now + dur);

    osc1.connect(shaper);
    osc2.connect(shaper);
    shaper.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
    this._playNoiseBurst(dur * 0.72, 0.06, 2200, 0.05);
  }

  playAnomalyGrowl() {
    // Sabueso Carmesí: deep predatory tracking growl synced to 600ms radar phase
    this._playTone(84, 48, 0.56, 'sawtooth', 0.11, 0);
    this._playTone(60, 36, 0.58, 'triangle', 0.12, 0.03);
    this._playNoiseBurst(0.42, 0.05, 360, 0.05);
  }

  playAnomalyBite() {
    // Sabueso Carmesí: sharp crunch + heavy sub-bass bite
    this._playTone(135, 36, 0.36, 'sawtooth', 0.14, 0);
    this._playNoiseBurst(0.22, 0.14, 1500, 0);
    this._playNoiseBurst(0.16, 0.1, 650, 0.09);
  }

  playAnomalyWhisper() {
    // Heraldo de la Fisura (SCP-4975): 3 dry, rhythmic vertebrae/bone clicks synced to 600ms step
    const clickOffsets = [0, 0.17, 0.34];
    for (let i = 0; i < clickOffsets.length; i++) {
      const t = clickOffsets[i];
      const pitch = i === 1 ? 1480 : 1260;
      this._playTone(pitch, 320, 0.038, 'triangle', 0.13, t);
      this._playTone(460, 140, 0.032, 'square', 0.06, t);
      this._playNoiseBurst(0.03, 0.12, 2400, t);
    }
  }

  playAnomalyCrack() {
    // Heraldo de la Fisura: crystalline fracture snap + seismic pulse synced to 700ms wave
    this._playTone(112, 42, 0.62, 'sawtooth', 0.11, 0);
    this._playTone(960, 260, 0.24, 'triangle', 0.085, 0.03);
    this._playNoiseBurst(0.32, 0.11, 2500, 0.03);
  }

  playAnomalyMove() {
    // Low menacing slide rumble
    this._playTone(92, 54, 0.22, 'sawtooth', 0.09, 0);
    this._playTone(64, 42, 0.26, 'triangle', 0.1, 0.03);
  }

  playAnomalyFracture() {
    this.playAnomalyCrack();
  }

  playAnomalyKill() {
    // Deep dread impact + dissonant screech
    this._playTone(88, 34, 0.42, 'sawtooth', 0.14, 0);
    this._playTone(130, 52, 0.36, 'triangle', 0.12, 0.04);
    this._playNoiseBurst(0.28, 0.12, 750, 0.02);
  }

  /* ========================================================================
     Modo RPG Chess (Real-Time Action-RPG) SFX
     ======================================================================== */

  playRpgDash() {
    this._playTone(260, 480, 0.09, 'triangle', 0.08, 0);
    this._playNoiseBurst(0.06, 0.05, 1800, 0);
  }

  playRpgHit() {
    this._playTone(210, 95, 0.12, 'sawtooth', 0.09, 0);
    this._playNoiseBurst(0.09, 0.08, 1200, 0);
  }

  playRpgKnockback() {
    this._playTone(180, 72, 0.16, 'triangle', 0.11, 0);
    this._playTone(340, 140, 0.11, 'sine', 0.07, 0.03);
    this._playNoiseBurst(0.11, 0.09, 900, 0.02);
  }

  playRpgEnemyKill() {
    this._playTone(320, 640, 0.11, 'triangle', 0.09, 0);
    this._playTone(640, 920, 0.14, 'sine', 0.08, 0.06);
    this._playNoiseBurst(0.12, 0.08, 1600, 0.02);
  }

  playRpgPlayerHurt() {
    this._playTone(150, 55, 0.24, 'sawtooth', 0.13, 0);
    this._playNoiseBurst(0.16, 0.11, 680, 0);
  }

  playRpgVictory() {
    this._playTone(392, 523.25, 0.14, 'triangle', 0.09, 0);
    this._playTone(523.25, 659.25, 0.16, 'triangle', 0.09, 0.1);
    this._playTone(659.25, 783.99, 0.28, 'sine', 0.1, 0.2);
  }

  playRpgBossWarn() {
    this._playTone(170, 260, 0.22, 'sawtooth', 0.08, 0);
    this._playTone(260, 340, 0.18, 'triangle', 0.07, 0.14);
  }

  playRpgBossSlam() {
    this._playTone(95, 36, 0.36, 'sawtooth', 0.14, 0);
    this._playNoiseBurst(0.24, 0.13, 620, 0);
  }

  playRpgShieldDeflect() {
    this._playTone(640, 420, 0.14, 'triangle', 0.1, 0);
    this._playTone(920, 680, 0.1, 'sine', 0.07, 0.02);
  }

  playRpgIceFreeze() {
    this._playTone(880, 1320, 0.18, 'sine', 0.07, 0);
    this._playNoiseBurst(0.18, 0.07, 2600, 0.02);
  }

  playRpgIceBreak() {
    this._playTone(720, 240, 0.14, 'triangle', 0.09, 0);
    this._playNoiseBurst(0.14, 0.1, 2200, 0);
  }

  /* ========================================================================
     RPG Chess Elemental Retro Spell SFX (4 Elemental Families)
     ======================================================================== */

  playRpgSpellFire() {
    // Fire / Earth (Bola de Fuego, Erupción Sísmica): low filtered noise + fast pitch drop
    this._playTone(260, 42, 0.34, 'sawtooth', 0.13, 0);
    this._playTone(140, 36, 0.38, 'square', 0.08, 0.03);
    this._playNoiseBurst(0.32, 0.14, 520, 0.02);
  }

  playRpgSpellIce() {
    // Ice / Crystal (Lanza de Escarcha, Égida Cristalina): bright crystalline chimes
    this._playTone(1046.5, 1318.5, 0.14, 'sine', 0.08, 0);
    this._playTone(1568, 2093, 0.18, 'triangle', 0.075, 0.05);
    this._playTone(880, 1174.6, 0.2, 'sine', 0.06, 0.1);
    this._playNoiseBurst(0.12, 0.05, 3400, 0.02);
  }

  playRpgSpellAegisBreak() {
    // Crystal Aegis shatter + 3x3 counter burst
    this._playTone(1760, 880, 0.14, 'triangle', 0.09, 0);
    this._playTone(1318.5, 523.25, 0.18, 'square', 0.065, 0.04);
    this._playNoiseBurst(0.22, 0.1, 2900, 0);
  }

  playRpgSpellLightning() {
    // Lightning / Dimensional / Light (Tajo Dimensional, Descarga en X, Juicio Solar, Paso Etéreo)
    this._playTone(1240, 260, 0.16, 'square', 0.09, 0);
    this._playTone(1860, 620, 0.18, 'sawtooth', 0.07, 0.04);
    this._playNoiseBurst(0.14, 0.08, 2100, 0.02);
  }

  playRpgSpellChronoGravity(isWater = false) {
    // Chrono / Gravity / Water (Onda Repulsora, Marea del Leviatán, Paradoja Temporal, Singularidad Arcana)
    if (isWater) {
      this._playNoiseBurst(0.36, 0.13, 950, 0);
      this._playTone(180, 72, 0.3, 'triangle', 0.1, 0.04);
      this._playTone(320, 140, 0.22, 'sine', 0.07, 0.08);
    } else {
      // Inverted gravity suction sweep + deep implosion
      this._playTone(54, 290, 0.22, 'triangle', 0.11, 0);
      this._playTone(290, 48, 0.24, 'sawtooth', 0.11, 0.18);
      this._playNoiseBurst(0.22, 0.09, 760, 0.16);
    }
  }
}

export const soundEngine = new SoundEngine();
