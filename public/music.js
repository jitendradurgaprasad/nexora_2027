/* =========================================================
   NEXORA 2K27 — ANIMAL MOVIE MASS BGM & WEAPON SFX ENGINE
   Full-volume compressed cinema audio + persistent mute
========================================================= */
(() => {
  'use strict';

  class NexoraAudio {
    constructor() {
      this.ctx = null;
      this.compressor = null;
      this.masterGain = null;
      this.musicGain = null;
      this.noiseBuffer = null;
      this.muted = localStorage.getItem('nexora_muted') === '1';
      this.musicStarted = false;
      this.stepIndex = 0;
      this.loopTimer = null;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();

        // Theatre limiter/compressor for full, punchy, zero-clipping sound
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(8, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.15, this.ctx.currentTime);
        this.compressor.connect(this.ctx.destination);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 1.0;
        this.masterGain.connect(this.compressor);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.72;
        this.musicGain.connect(this.masterGain);

        // Precompute white noise buffer for snare hits, sword slashes & thunder
        const len = this.ctx.sampleRate * 1.5;
        this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    unlockAndStartMusic() {
      if (!this.ensureContext()) return;
      if (!this.musicStarted) {
        this.musicStarted = true;
        this.startAnimalThemeLoop();
      }
    }

    setMuted(nextMuted) {
      this.muted = Boolean(nextMuted);
      localStorage.setItem('nexora_muted', this.muted ? '1' : '0');
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1.0, this.ctx.currentTime, 0.03);
      }
      this.syncButtons();
      return this.muted;
    }

    toggleMute() {
      this.ensureContext();
      if (!this.musicStarted && this.muted) {
        this.setMuted(false);
        this.unlockAndStartMusic();
        return false;
      }
      return this.setMuted(!this.muted);
    }

    syncButtons() {
      const floatBtn = document.getElementById('floatingMuteBtn');
      const hudBtn = document.getElementById('soundToggleBtn');
      if (floatBtn) {
        floatBtn.textContent = this.muted ? '🔇' : '🔊';
        floatBtn.classList.toggle('muted', this.muted);
      }
      if (hudBtn) {
        hudBtn.textContent = this.muted ? '🔇' : '🔊';
      }
    }

    // ANIMAL MOVIE MASS THEME — Heavy War-Dhol, Aggressive Bass & Heroic Brass Cadence (~124 BPM)
    startAnimalThemeLoop() {
      if (this.loopTimer) return;
      const stepMs = 240; // 8th-note grid (~125 BPM mass war rhythm)

      // Fierce Animal / Warrior brass & choir melody (D Minor / Phrygian power)
      const leadMotif = [
        293.66, 293.66, 349.23, 392.0, 440.0, 440.0, 466.16, 440.0,
        392.0, 349.23, 329.63, 293.66, 261.63, 293.66, 0, 220.0,
        293.66, 293.66, 440.0, 466.16, 523.25, 466.16, 440.0, 392.0,
        349.23, 392.0, 349.23, 311.13, 293.66, 293.66, 220.0, 293.66,
      ];

      const bassLine = [
        73.42, 73.42, 73.42, 87.31, 98.0, 73.42, 110.0, 98.0,
        73.42, 73.42, 65.41, 73.42, 58.27, 65.41, 73.42, 55.0,
      ];

      this.loopTimer = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || this.muted) {
          this.stepIndex = (this.stepIndex + 1) % 32;
          return;
        }
        const now = this.ctx.currentTime;
        const step = this.stepIndex % 32;

        // 1. Massive Dhol / War Kick on punchy mass beats
        if (step % 2 === 0 || step % 8 === 3 || step % 16 === 15) {
          const dhol = this.ctx.createOscillator();
          const dg = this.ctx.createGain();
          dhol.type = 'sine';
          dhol.frequency.setValueAtTime(145, now);
          dhol.frequency.exponentialRampToValueAtTime(36, now + 0.19);
          dg.gain.setValueAtTime(step % 4 === 0 ? 0.65 : 0.4, now);
          dg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
          dhol.connect(dg);
          dg.connect(this.musicGain);
          dhol.start(now);
          dhol.stop(now + 0.23);
        }

        // 2. Crisp Dholak / Snare Crack on backbeats (steps 2, 6, 10, 14...)
        if (step % 4 === 2 && this.noiseBuffer) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'bandpass';
          hp.frequency.setValueAtTime(1900, now);
          hp.Q.setValueAtTime(1.2, now);
          const sg = this.ctx.createGain();
          sg.gain.setValueAtTime(0.32, now);
          sg.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
          src.connect(hp);
          hp.connect(sg);
          sg.connect(this.musicGain);
          src.start(now);
          src.stop(now + 0.14);
        }

        // 3. Heavy Choir / Brass Power-Chord Drone every 8 steps
        if (step % 8 === 0) {
          [146.83, 220.0, 293.66].forEach((f) => {
            const pad = this.ctx.createOscillator();
            const pg = this.ctx.createGain();
            const filter = this.ctx.createBiquadFilter();
            pad.type = 'sawtooth';
            pad.frequency.setValueAtTime(f, now);
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(980, now);
            pg.gain.setValueAtTime(0.001, now);
            pg.gain.linearRampToValueAtTime(0.11, now + 0.08);
            pg.gain.exponentialRampToValueAtTime(0.001, now + 1.85);
            pad.connect(filter);
            filter.connect(pg);
            pg.connect(this.musicGain);
            pad.start(now);
            pad.stop(now + 1.9);
          });
        }

        // 4. Driving Aggressive Sub-Bass
        const bFreq = bassLine[step % bassLine.length];
        const bass = this.ctx.createOscillator();
        const bFilter = this.ctx.createBiquadFilter();
        const bg = this.ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.setValueAtTime(bFreq, now);
        bFilter.type = 'lowpass';
        bFilter.frequency.setValueAtTime(420, now);
        bg.gain.setValueAtTime(0.28, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
        bass.connect(bFilter);
        bFilter.connect(bg);
        bg.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 0.22);

        // 5. Heroic Aggressive Brass Lead (doubled octave for mass power)
        const leadFreq = leadMotif[step];
        if (leadFreq > 0) {
          [leadFreq, leadFreq * 0.5].forEach((f, idx) => {
            const lead = this.ctx.createOscillator();
            const lg = this.ctx.createGain();
            const lFilter = this.ctx.createBiquadFilter();
            lead.type = idx === 0 ? 'sawtooth' : 'triangle';
            lead.frequency.setValueAtTime(f, now);
            lFilter.type = 'lowpass';
            lFilter.frequency.setValueAtTime(2200, now);
            lg.gain.setValueAtTime(0.001, now);
            lg.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.12, now + 0.02);
            lg.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
            lead.connect(lFilter);
            lFilter.connect(lg);
            lg.connect(this.musicGain);
            lead.start(now);
            lead.stop(now + 0.24);
          });
        }

        this.stepIndex = (this.stepIndex + 1) % 32;
      }, stepMs);
    }

    playTone(freq, duration = 0.15, type = 'sine', gainVal = 0.18, endFreq = null) {
      if (this.muted || !this.ensureContext()) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + duration);
    }

    // Steel Sword Unsheath / Slash ("SHHHING!")
    playSwordSlash() {
      if (this.muted || !this.ensureContext()) return;
      const now = this.ctx.currentTime;
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.setValueAtTime(6, now);
        bp.frequency.setValueAtTime(1200, now);
        bp.frequency.exponentialRampToValueAtTime(5800, now + 0.26);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.55, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        src.connect(bp);
        bp.connect(g);
        g.connect(this.masterGain);
        src.start(now);
        src.stop(now + 0.36);
      }
      this.playTone(1760, 0.28, 'triangle', 0.14, 2400);
    }

    // Heavy Blade / Anvil Clash ("CLANG!")
    playWeaponClash() {
      if (this.muted || !this.ensureContext()) return;
      [620, 987, 1480, 2110].forEach((f, i) => {
        this.playTone(f, 0.42 - i * 0.06, i % 2 === 0 ? 'square' : 'sawtooth', 0.13);
      });
      this.playTone(155, 0.35, 'sine', 0.45, 38);
    }

    // Massive Trident / Thunder Title Impact
    playTridentThunder() {
      if (this.muted || !this.ensureContext()) return;
      const now = this.ctx.currentTime;
      this.playTone(170, 1.4, 'sine', 0.65, 28);
      this.playTone(220, 1.0, 'sawtooth', 0.22, 55);
      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(950, now);
        lp.frequency.exponentialRampToValueAtTime(140, now + 1.2);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.55, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
        src.connect(lp);
        lp.connect(g);
        g.connect(this.masterGain);
        src.start(now);
        src.stop(now + 1.35);
      }
      setTimeout(() => {
        this.playTone(293.66, 0.7, 'sawtooth', 0.15);
        this.playTone(440.0, 0.7, 'triangle', 0.15);
        this.playTone(587.33, 0.8, 'triangle', 0.14);
      }, 80);
    }

    playProjectorTick() { this.playWeaponClash(); }
    playCinemaRiser() {
      if (this.muted || !this.ensureContext()) return;
      this.playTone(55, 2.2, 'sawtooth', 0.18, 220);
      this.playTone(110, 2.2, 'triangle', 0.16, 440);
    }
    playTitleSlam() { this.playTridentThunder(); }
    playSparkle() {
      this.playTone(587.33, 0.14, 'triangle', 0.14, 880);
      setTimeout(() => this.playTone(880, 0.2, 'sine', 0.12, 1318), 70);
    }
    playBeatNote(lane) {
      const notes = [293.66, 369.99, 440.0, 587.33];
      this.playTone(notes[lane % 4], 0.16, 'triangle', 0.18);
    }
    playQuestUnlock() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        setTimeout(() => this.playTone(freq, 0.22, 'triangle', 0.12), i * 75);
      });
    }
    playDenied() {
      this.playTone(190, 0.25, 'sawtooth', 0.18, 110);
    }
  }

  const audio = new NexoraAudio();
  window.NexoraAudio = audio;

  window.addEventListener('DOMContentLoaded', () => {
    audio.syncButtons();
    const floatBtn = document.getElementById('floatingMuteBtn');
    const hudBtn = document.getElementById('soundToggleBtn');
    if (floatBtn) floatBtn.addEventListener('click', (e) => { e.stopPropagation(); audio.toggleMute(); });
    if (hudBtn) hudBtn.addEventListener('click', () => audio.toggleMute());

    const firstInteract = () => {
      audio.unlockAndStartMusic();
      window.removeEventListener('pointerdown', firstInteract);
      window.removeEventListener('keydown', firstInteract);
    };
    window.addEventListener('pointerdown', firstInteract);
    window.addEventListener('keydown', firstInteract);
  });
})();
