/* =========================================================
   NEXORA 2K27 — ANIMAL MOVIE STYLE DARK CINEMA THEME & AUDIO
   Always-visible Mute Control persisted across all pages
========================================================= */
(() => {
  'use strict';

  class NexoraAudio {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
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
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.88;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.34;
        this.musicGain.connect(this.masterGain);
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
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.88, this.ctx.currentTime, 0.04);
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
        floatBtn.textContent = this.muted ? '🔇 Music Muted' : '🔊 Music ON';
        floatBtn.classList.toggle('muted', this.muted);
      }
      if (hudBtn) {
        hudBtn.textContent = this.muted ? '🔇' : '🔊';
      }
    }

    // Animal Movie Style Dark Action / War-Drum & Brass Theme (D Phrygian Dominant, ~106 BPM)
    startAnimalThemeLoop() {
      if (this.loopTimer) return;
      const stepMs = 283; // 8th-note grid at ~106 BPM

      // Haunting D Phrygian motif (D - Eb - F# - G - A - Bb - C - D)
      const leadMotif = [
        293.66, 0, 311.13, 369.99, 293.66, 0, 440.0, 392.0,
        369.99, 0, 311.13, 293.66, 261.63, 293.66, 0, 0,
        293.66, 0, 440.0, 466.16, 440.0, 392.0, 369.99, 311.13,
        293.66, 311.13, 293.66, 0, 220.0, 293.66, 0, 0,
      ];

      const bassNotes = [
        73.42, 73.42, 77.78, 73.42, 73.42, 73.42, 87.31, 82.41,
        73.42, 73.42, 77.78, 73.42, 65.41, 73.42, 73.42, 55.0,
      ];

      this.loopTimer = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || this.muted) {
          this.stepIndex = (this.stepIndex + 1) % 32;
          return;
        }
        const now = this.ctx.currentTime;
        const step = this.stepIndex % 32;

        // 1. Heavy War-Drum / Taiko Kick on strong cinema accents
        if (step % 4 === 0 || step % 16 === 6 || step % 16 === 14) {
          const drum = this.ctx.createOscillator();
          const dg = this.ctx.createGain();
          drum.type = 'sine';
          drum.frequency.setValueAtTime(115, now);
          drum.frequency.exponentialRampToValueAtTime(34, now + 0.22);
          dg.gain.setValueAtTime(0.42, now);
          dg.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
          drum.connect(dg);
          dg.connect(this.musicGain);
          drum.start(now);
          drum.stop(now + 0.26);
        }

        // 2. Brooding Low Strings / Drone Pad every 8 steps
        if (step % 8 === 0) {
          [146.83, 220.0, 293.66].forEach((f) => {
            const pad = this.ctx.createOscillator();
            const pg = this.ctx.createGain();
            pad.type = 'sawtooth';
            pad.frequency.setValueAtTime(f, now);
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(620, now);
            pg.gain.setValueAtTime(0.001, now);
            pg.gain.linearRampToValueAtTime(0.055, now + 0.25);
            pg.gain.exponentialRampToValueAtTime(0.001, now + 2.15);
            pad.connect(filter);
            filter.connect(pg);
            pg.connect(this.musicGain);
            pad.start(now);
            pad.stop(now + 2.2);
          });
        }

        // 3. Growling Sub-Bass Pulse
        const bassFreq = bassNotes[step % bassNotes.length];
        const bass = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.setValueAtTime(bassFreq, now);
        const bFilter = this.ctx.createBiquadFilter();
        bFilter.type = 'lowpass';
        bFilter.frequency.setValueAtTime(280, now);
        bg.gain.setValueAtTime(0.16, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        bass.connect(bFilter);
        bFilter.connect(bg);
        bg.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 0.25);

        // 4. Cinematic Brass / Whistle Lead Motif
        const leadFreq = leadMotif[step];
        if (leadFreq > 0) {
          const lead = this.ctx.createOscillator();
          const lg = this.ctx.createGain();
          lead.type = 'triangle';
          lead.frequency.setValueAtTime(leadFreq, now);
          lg.gain.setValueAtTime(0.001, now);
          lg.gain.linearRampToValueAtTime(0.13, now + 0.03);
          lg.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
          lead.connect(lg);
          lg.connect(this.musicGain);
          lead.start(now);
          lead.stop(now + 0.44);
        }

        this.stepIndex = (this.stepIndex + 1) % 32;
      }, stepMs);
    }

    playTone(freq, duration = 0.15, type = 'sine', gainVal = 0.14, endFreq = null) {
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

    playProjectorTick() { this.playTone(950, 0.06, 'square', 0.07, 320); }
    playCinemaRiser() {
      if (this.muted || !this.ensureContext()) return;
      this.playTone(55, 2.2, 'sawtooth', 0.08, 165);
      this.playTone(110, 2.2, 'triangle', 0.07, 330);
    }
    playTitleSlam() {
      if (this.muted || !this.ensureContext()) return;
      this.playTone(140, 1.3, 'sine', 0.28, 32);
      this.playTone(220, 0.85, 'sawtooth', 0.1, 110);
      setTimeout(() => {
        this.playTone(293.66, 0.45, 'triangle', 0.1);
        this.playTone(369.99, 0.45, 'triangle', 0.09);
        this.playTone(440.0, 0.6, 'triangle', 0.09);
      }, 90);
    }
    playSparkle() {
      this.playTone(587.33, 0.14, 'triangle', 0.11, 880);
      setTimeout(() => this.playTone(880, 0.2, 'sine', 0.09, 1318), 70);
    }
    playBeatNote(lane) {
      const notes = [293.66, 369.99, 440.0, 587.33];
      this.playTone(notes[lane % 4], 0.16, 'triangle', 0.16);
    }
    playQuestUnlock() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        setTimeout(() => this.playTone(freq, 0.22, 'triangle', 0.1), i * 75);
      });
    }
    playDenied() {
      this.playTone(190, 0.25, 'sawtooth', 0.16, 110);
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
