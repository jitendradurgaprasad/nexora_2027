/* =========================================================
   NEXORA 2K27 — BACKGROUND MOVIE THEME & WEAPON SFX ENGINE
   Plays /assets/animal-theme.mp3 if present; falls back to
   cinematic whistle + choir + war-drum Web Audio theme.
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
      this.bgAudioEl = null;
      this.usingExternalTrack = false;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();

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

    async unlockAndStartMusic() {
      this.ensureContext();
      if (this.musicStarted) return true;
      if (this.startingMusic) return false;
      this.startingMusic = true;

      // Play uploaded background track continuously in an infinite loop
      const trackUrl = '/assets/animal-theme.mp3?v=2';
      try {
        if (!this.bgAudioEl) {
          const head = await fetch(trackUrl, { method: 'HEAD' });
          if (head.ok) {
            const el = new Audio(trackUrl);
            el.loop = true;
            el.preload = 'auto';
            el.volume = 0.95;
            el.muted = this.muted;
            el.addEventListener('ended', () => {
              el.currentTime = 0;
              el.play().catch(() => {});
            });
            this.bgAudioEl = el;
          }
        }

        if (this.bgAudioEl) {
          this.bgAudioEl.loop = true;
          this.bgAudioEl.muted = this.muted;
          await this.bgAudioEl.play();
          this.usingExternalTrack = true;
          this.musicStarted = true;
          return true;
        }
      } catch {
        // Autoplay may be blocked until first user gesture; keep track ready for retry
        if (this.bgAudioEl) {
          return false;
        }
      } finally {
        this.startingMusic = false;
      }

      this.musicStarted = true;
      this.startAnimalThemeLoop();
      return true;
    }

    setMuted(nextMuted) {
      this.muted = Boolean(nextMuted);
      localStorage.setItem('nexora_muted', this.muted ? '1' : '0');
      if (this.bgAudioEl) {
        this.bgAudioEl.muted = this.muted;
        if (!this.muted && this.bgAudioEl.paused) {
          this.bgAudioEl.play().catch(() => {});
        }
      }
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

    // Fallback Cinematic Movie Theme: Haunting Whistle + Deep Choir Drone + Heavy Stomp
    startAnimalThemeLoop() {
      if (this.loopTimer || this.usingExternalTrack) return;
      const stepMs = 340; // ~88 BPM heavy menacing movie stomp

      // Haunting whistle melody (slow, cinematic, dramatic vibrato)
      const whistleNotes = [
        587.33, 0, 659.25, 698.46, 659.25, 0, 587.33, 523.25,
        587.33, 0, 440.0, 0, 523.25, 587.33, 0, 0,
        587.33, 0, 698.46, 783.99, 698.46, 659.25, 587.33, 523.25,
        440.0, 466.16, 440.0, 0, 293.66, 0, 0, 0,
      ];

      const bassRoot = [
        73.42, 73.42, 73.42, 73.42, 65.41, 65.41, 58.27, 65.41,
        73.42, 73.42, 55.0, 55.0, 58.27, 65.41, 73.42, 55.0,
      ];

      this.loopTimer = setInterval(() => {
        if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.usingExternalTrack) {
          this.stepIndex = (this.stepIndex + 1) % 32;
          return;
        }
        const now = this.ctx.currentTime;
        const step = this.stepIndex % 32;

        // 1. Heavy Theatre Stomp Kick
        if (step % 4 === 0 || step % 16 === 10) {
          const dhol = this.ctx.createOscillator();
          const dg = this.ctx.createGain();
          dhol.type = 'sine';
          dhol.frequency.setValueAtTime(125, now);
          dhol.frequency.exponentialRampToValueAtTime(34, now + 0.25);
          dg.gain.setValueAtTime(0.68, now);
          dg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
          dhol.connect(dg);
          dg.connect(this.musicGain);
          dhol.start(now);
          dhol.stop(now + 0.3);
        }

        // 2. Metallic Chain / Clack on step 2 & 6
        if (step % 4 === 2 && this.noiseBuffer) {
          const src = this.ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'bandpass';
          hp.frequency.setValueAtTime(2100, now);
          hp.Q.setValueAtTime(2.0, now);
          const sg = this.ctx.createGain();
          sg.gain.setValueAtTime(0.24, now);
          sg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          src.connect(hp);
          hp.connect(sg);
          sg.connect(this.musicGain);
          src.start(now);
          src.stop(now + 0.14);
        }

        // 3. Dark Male-Choir Style Low Pad every 8 steps
        if (step % 8 === 0) {
          [146.83, 220.0, 293.66].forEach((f) => {
            const pad = this.ctx.createOscillator();
            const pg = this.ctx.createGain();
            const filter = this.ctx.createBiquadFilter();
            pad.type = 'sawtooth';
            pad.frequency.setValueAtTime(f, now);
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(680, now);
            pg.gain.setValueAtTime(0.001, now);
            pg.gain.linearRampToValueAtTime(0.11, now + 0.25);
            pg.gain.exponentialRampToValueAtTime(0.001, now + 2.6);
            pad.connect(filter);
            filter.connect(pg);
            pg.connect(this.musicGain);
            pad.start(now);
            pad.stop(now + 2.65);
          });
        }

        // 4. Growling Sub-Bass Drone
        const bFreq = bassRoot[step % bassRoot.length];
        const bass = this.ctx.createOscillator();
        const bFilter = this.ctx.createBiquadFilter();
        const bg = this.ctx.createGain();
        bass.type = 'sawtooth';
        bass.frequency.setValueAtTime(bFreq, now);
        bFilter.type = 'lowpass';
        bFilter.frequency.setValueAtTime(340, now);
        bg.gain.setValueAtTime(0.26, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.31);
        bass.connect(bFilter);
        bFilter.connect(bg);
        bg.connect(this.musicGain);
        bass.start(now);
        bass.stop(now + 0.32);

        // 5. Haunting Movie Whistle Lead with subtle vibrato
        const wFreq = whistleNotes[step];
        if (wFreq > 0) {
          const osc = this.ctx.createOscillator();
          const vib = this.ctx.createOscillator();
          const vibGain = this.ctx.createGain();
          const wg = this.ctx.createGain();

          osc.type = 'sine';
          osc.frequency.setValueAtTime(wFreq, now);

          vib.frequency.setValueAtTime(5.2, now);
          vibGain.gain.setValueAtTime(6, now);
          vib.connect(vibGain);
          vibGain.connect(osc.frequency);

          wg.gain.setValueAtTime(0.001, now);
          wg.gain.linearRampToValueAtTime(0.24, now + 0.06);
          wg.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

          osc.connect(wg);
          wg.connect(this.musicGain);
          osc.start(now);
          vib.start(now);
          osc.stop(now + 0.65);
          vib.stop(now + 0.65);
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

    playWeaponClash() {
      if (this.muted || !this.ensureContext()) return;
      [620, 987, 1480, 2110].forEach((f, i) => {
        this.playTone(f, 0.42 - i * 0.06, i % 2 === 0 ? 'square' : 'sawtooth', 0.13);
      });
      this.playTone(155, 0.35, 'sine', 0.45, 38);
    }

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

    const removeInteractListeners = () => {
      window.removeEventListener('pointerdown', firstInteract);
      window.removeEventListener('touchstart', firstInteract);
      window.removeEventListener('keydown', firstInteract);
    };

    const firstInteract = async () => {
      const started = await audio.unlockAndStartMusic();
      if (started) {
        removeInteractListeners();
      }
    };

    // Try immediate autoplay; if blocked by browser policy, start on first tap/click/key
    audio.unlockAndStartMusic().then((started) => {
      if (started) removeInteractListeners();
    });

    window.addEventListener('pointerdown', firstInteract);
    window.addEventListener('touchstart', firstInteract, { passive: true });
    window.addEventListener('keydown', firstInteract);
  });
})();
