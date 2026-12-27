/* =========================================================
   NEXORA 2K27 — SHARED BACKGROUND MUSIC & SOUND ENGINE
   Visible Mute Control persisted across all pages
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
      this.listeners = [];
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.85;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.28;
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
        this.startAnthemLoop();
      }
    }

    setMuted(nextMuted) {
      this.muted = Boolean(nextMuted);
      localStorage.setItem('nexora_muted', this.muted ? '1' : '0');
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.04);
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

    // Uplifting 118 BPM Synth-Anthem Loop (Am -> F -> C -> G)
    startAnthemLoop() {
      if (this.loopTimer) return;
      const stepMs = 254; // 8th notes at ~118 BPM
      const progression = [
        { bass: 110.0, chord: [220.0, 261.63, 329.63], arp: [440, 523.25, 659.25, 523.25] }, // Am
        { bass: 87.31, chord: [174.61, 220.0, 261.63], arp: [349.23, 440, 523.25, 440] },   // F
        { bass: 130.81, chord: [261.63, 329.63, 392.0], arp: [523.25, 659.25, 783.99, 659.25] }, // C
        { bass: 98.0, chord: [196.0, 246.94, 293.66], arp: [392.0, 493.88, 587.33, 493.88] },  // G
      ];

      this.loopTimer = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || this.muted) {
          this.stepIndex = (this.stepIndex + 1) % 32;
          return;
        }
        const bar = Math.floor(this.stepIndex / 8) % 4;
        const beat = this.stepIndex % 8;
        const harmony = progression[bar];
        const now = this.ctx.currentTime;

        // Warm Pad on beat 0 of each bar
        if (beat === 0) {
          harmony.chord.forEach((freq) => {
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, now);
            g.gain.setValueAtTime(0.001, now);
            g.gain.linearRampToValueAtTime(0.08, now + 0.12);
            g.gain.exponentialRampToValueAtTime(0.001, now + 1.9);
            osc.connect(g);
            g.connect(this.musicGain);
            osc.start(now);
            osc.stop(now + 1.95);
          });
        }

        // Kick pulse on beats 0, 2, 4, 6
        if (beat % 2 === 0) {
          const kick = this.ctx.createOscillator();
          const kg = this.ctx.createGain();
          kick.type = 'sine';
          kick.frequency.setValueAtTime(125, now);
          kick.frequency.exponentialRampToValueAtTime(42, now + 0.14);
          kg.gain.setValueAtTime(0.28, now);
          kg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          kick.connect(kg);
          kg.connect(this.musicGain);
          kick.start(now);
          kick.stop(now + 0.19);
        }

        // Driving synth bass on every 8th note
        const bass = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.setValueAtTime(beat % 2 === 0 ? harmony.bass : harmony.bass * 1.5, now);
        bg.gain.setValueAtTime(0.075, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        bass.connect(bg);
        bg.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 0.22);

        // Sparkling arpeggio melody
        const arpFreq = harmony.arp[beat % 4];
        const arp = this.ctx.createOscillator();
        const ag = this.ctx.createGain();
        arp.type = 'sine';
        arp.frequency.setValueAtTime(arpFreq, now);
        ag.gain.setValueAtTime(0.055, now);
        ag.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        arp.connect(ag);
        ag.connect(this.musicGain);
        arp.start(now);
        arp.stop(now + 0.2);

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
        this.playTone(440, 0.45, 'triangle', 0.09);
        this.playTone(554.37, 0.45, 'triangle', 0.08);
        this.playTone(659.25, 0.6, 'triangle', 0.08);
      }, 90);
    }
    playSparkle() {
      this.playTone(587.33, 0.14, 'triangle', 0.11, 880);
      setTimeout(() => this.playTone(880, 0.2, 'sine', 0.09, 1318), 70);
    }
    playBeatNote(lane) {
      const notes = [261.63, 329.63, 392.0, 523.25];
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

    // Start background music on first user interaction anywhere if not muted
    const firstInteract = () => {
      audio.unlockAndStartMusic();
      window.removeEventListener('pointerdown', firstInteract);
      window.removeEventListener('keydown', firstInteract);
    };
    window.addEventListener('pointerdown', firstInteract);
    window.addEventListener('keydown', firstInteract);
  });
})();
