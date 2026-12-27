/* =========================================================
   NEXORA 2K27 — MNR UNIVERSITY SOET FRESHERS FIESTA
   Cinematic Movie-Entry + Gamified Interactive Engine
========================================================= */

(() => {
  'use strict';

  // -------------------------------------------------------
  // 1. WEB AUDIO SYNTHESIS ENGINE (Zero external audio files)
  // -------------------------------------------------------
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    playTone(freq, duration = 0.15, type = 'sine', gainVal = 0.14, endFreq = null) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    playProjectorTick() {
      this.playTone(950, 0.06, 'square', 0.07, 320);
    }

    playCinemaRiser() {
      if (this.muted || !this.ctx) return;
      this.playTone(55, 2.2, 'sawtooth', 0.08, 165);
      this.playTone(110, 2.2, 'triangle', 0.07, 330);
    }

    playTitleSlam() {
      if (this.muted || !this.ctx) return;
      // Deep cinema sub-drop + bright brassy chord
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
      this.playTone(notes[lane % 4], 0.16, 'triangle', 0.14);
    }

    playQuestUnlock() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        setTimeout(() => this.playTone(freq, 0.22, 'triangle', 0.1), i * 75);
      });
    }
  }

  const sfx = new SoundEngine();

  // -------------------------------------------------------
  // 2. AMBIENT EMBER & FIREWORK PARTICLE CANVAS
  // -------------------------------------------------------
  const emberCanvas = document.getElementById('emberCanvas');
  const emberCtx = emberCanvas.getContext('2d');
  const embers = [];
  const bursts = [];

  function resizeEmberCanvas() {
    emberCanvas.width = window.innerWidth;
    emberCanvas.height = window.innerHeight;
  }
  resizeEmberCanvas();
  window.addEventListener('resize', resizeEmberCanvas);

  for (let i = 0; i < 65; i++) {
    embers.push({
      x: Math.random() * emberCanvas.width,
      y: Math.random() * emberCanvas.height,
      r: Math.random() * 2.4 + 0.8,
      vy: -(Math.random() * 0.9 + 0.35),
      vx: (Math.random() - 0.5) * 0.4,
      alpha: Math.random() * 0.65 + 0.2,
      hue: Math.random() > 0.35 ? 28 : 345,
    });
  }

  function burstParticles(x, y, count = 48, colors = ['#ffb800', '#ff5500', '#e11d48', '#22d3ee', '#ffffff']) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 7 + 2;
      bursts.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: Math.random() * 3.5 + 1.5,
        color: colors[i % colors.length],
        life: 1,
        decay: Math.random() * 0.02 + 0.014,
      });
    }
  }

  function renderParticles() {
    emberCtx.clearRect(0, 0, emberCanvas.width, emberCanvas.height);

    for (const e of embers) {
      e.x += e.vx + Math.sin(e.y * 0.01) * 0.2;
      e.y += e.vy;
      if (e.y < -10) {
        e.y = emberCanvas.height + 10;
        e.x = Math.random() * emberCanvas.width;
      }
      emberCtx.beginPath();
      emberCtx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      emberCtx.fillStyle = `hsla(${e.hue}, 100%, 60%, ${e.alpha})`;
      emberCtx.fill();
    }

    for (let i = bursts.length - 1; i >= 0; i--) {
      const p = bursts[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14;
      p.life -= p.decay;
      if (p.life <= 0) {
        bursts.splice(i, 1);
        continue;
      }
      emberCtx.globalAlpha = p.life;
      emberCtx.beginPath();
      emberCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      emberCtx.fillStyle = p.color;
      emberCtx.fill();
    }
    emberCtx.globalAlpha = 1;
    requestAnimationFrame(renderParticles);
  }
  requestAnimationFrame(renderParticles);

  // Desktop glowing cursor follower
  const cursorGlow = document.getElementById('cursorGlow');
  window.addEventListener('pointermove', (e) => {
    if (cursorGlow) {
      cursorGlow.style.left = `${e.clientX}px`;
      cursorGlow.style.top = `${e.clientY}px`;
    }
  });

  // -------------------------------------------------------
  // 3. GAMIFIED QUEST & XP STATE
  // -------------------------------------------------------
  const QUEST_XP = {
    intro: 150,
    schedule: 100,
    pass: 150,
    game: 200,
  };
  const MAX_XP = 600;
  const completedQuests = new Set();

  const xpBarFill = document.getElementById('xpBarFill');
  const xpText = document.getElementById('xpText');
  const playerRank = document.getElementById('playerRank');
  const questCountBadge = document.getElementById('questCountBadge');
  const questList = document.getElementById('questList');
  const toastContainer = document.getElementById('toastContainer');

  function showToast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(20px)';
      el.style.transition = 'all 0.3s ease';
      setTimeout(() => el.remove(), 320);
    }, 3200);
  }

  function updateHud() {
    let xp = 0;
    completedQuests.forEach((q) => {
      xp += QUEST_XP[q] || 0;
    });

    const pct = Math.min(100, Math.round((xp / MAX_XP) * 100));
    xpBarFill.style.width = `${pct}%`;
    xpText.textContent = `${xp} / ${MAX_XP} XP`;
    questCountBadge.textContent = `${completedQuests.size}/4`;

    let rank = 'LVL 1 • FRESHIE';
    if (xp >= 600) rank = 'MAX • FIESTA LEGEND';
    else if (xp >= 300) rank = 'LVL 3 • VIP CONTENDER';
    else if (xp >= 150) rank = 'LVL 2 • HYPE SCOUT';
    playerRank.textContent = rank;

    questList.querySelectorAll('li').forEach((li) => {
      const key = li.dataset.quest;
      const done = completedQuests.has(key);
      li.classList.toggle('done', done);
      li.querySelector('.q-icon').textContent = done ? '✅' : '⬜';
    });
  }

  function completeQuest(key, label) {
    if (completedQuests.has(key)) return;
    completedQuests.add(key);
    updateHud();
    sfx.playQuestUnlock();
    showToast(`🏆 Quest Complete: ${label} (+${QUEST_XP[key]} XP)`);
    burstParticles(window.innerWidth / 2, 120, 55);

    if (completedQuests.size === 4) {
      setTimeout(() => {
        showToast('👑 MAX RANK UNLOCKED: FIESTA LEGEND! See you on 22–23 Jan!');
        burstParticles(window.innerWidth * 0.25, window.innerHeight * 0.4, 70);
        burstParticles(window.innerWidth * 0.75, window.innerHeight * 0.4, 70);
      }, 650);
    }
  }

  // Quest Drawer Toggle
  const questDrawer = document.getElementById('questDrawer');
  document.getElementById('questDrawerBtn').addEventListener('click', () => {
    questDrawer.classList.toggle('open');
  });
  document.getElementById('closeQuestDrawer').addEventListener('click', () => {
    questDrawer.classList.remove('open');
  });

  // Sound Mute Toggle
  const soundToggleBtn = document.getElementById('soundToggleBtn');
  soundToggleBtn.addEventListener('click', () => {
    sfx.unlock();
    const muted = sfx.toggleMute();
    soundToggleBtn.textContent = muted ? '🔇' : '🔊';
  });

  // -------------------------------------------------------
  // 4. MOVIE-ENTRY CINEMA INTRO SEQUENCER
  // -------------------------------------------------------
  const cinemaIntro = document.getElementById('cinemaIntro');
  const stages = {
    gate: document.getElementById('introGate'),
    countdown: document.getElementById('introCountdown'),
    studio: document.getElementById('introStudio'),
    teaser: document.getElementById('introTeaser'),
    slam: document.getElementById('introTitleSlam'),
  };
  const filmNumber = document.getElementById('filmNumber');
  const teaserLines = [
    document.getElementById('teaserLine1'),
    document.getElementById('teaserLine2'),
    document.getElementById('teaserLine3'),
  ];
  let introTimers = [];

  function clearIntroTimers() {
    introTimers.forEach((id) => clearTimeout(id));
    introTimers = [];
  }

  function setStage(name) {
    Object.entries(stages).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });
  }

  function scheduleIntro(fn, delay) {
    const id = setTimeout(fn, delay);
    introTimers.push(id);
  }

  function finishIntro(watchedFull = false) {
    clearIntroTimers();
    cinemaIntro.classList.add('curtains-open');
    scheduleIntro(() => {
      cinemaIntro.classList.add('hidden');
      document.body.classList.remove('intro-active');
      if (watchedFull) {
        completeQuest('intro', 'Movie Premiere Entry Watched');
      } else {
        showToast('🎬 Entered NEXORA 2K27 Fest Portal!');
      }
    }, 550);
  }

  function playMovieEntrySequence() {
    clearIntroTimers();
    sfx.unlock();

    // Reset state
    document.body.classList.add('intro-active');
    cinemaIntro.classList.remove('hidden', 'curtains-open', 'shake');
    cinemaIntro.classList.add('started');
    teaserLines.forEach((l) => l.classList.remove('visible'));

    // Stage 1: 3-2-1 Film Reel Countdown
    setStage('countdown');
    filmNumber.textContent = '3';
    sfx.playProjectorTick();

    scheduleIntro(() => {
      filmNumber.textContent = '2';
      sfx.playProjectorTick();
    }, 750);

    scheduleIntro(() => {
      filmNumber.textContent = '1';
      sfx.playProjectorTick();
    }, 1500);

    // Stage 2: MNR University & SOET Studio Card
    scheduleIntro(() => {
      setStage('studio');
      sfx.playCinemaRiser();
    }, 2250);

    // Stage 3: Trailer Kinetic Teaser Lines
    scheduleIntro(() => {
      setStage('teaser');
      teaserLines[0].classList.add('visible');
      sfx.playProjectorTick();
    }, 4700);

    scheduleIntro(() => {
      teaserLines[1].classList.add('visible');
      sfx.playProjectorTick();
    }, 5650);

    scheduleIntro(() => {
      teaserLines[2].classList.add('visible');
      sfx.playSparkle();
    }, 6600);

    // Stage 4: Blockbuster Title Slam + Shake + Embers
    scheduleIntro(() => {
      setStage('slam');
      cinemaIntro.classList.add('shake');
      sfx.playTitleSlam();
      burstParticles(window.innerWidth / 2, window.innerHeight / 2, 95);
    }, 7900);

    // Reveal Main Website
    scheduleIntro(() => {
      finishIntro(true);
    }, 10300);
  }

  function resetToIntroGate() {
    clearIntroTimers();
    document.body.classList.add('intro-active');
    cinemaIntro.classList.remove('hidden', 'curtains-open', 'started', 'shake');
    setStage('gate');
  }

  document.getElementById('startMovieBtn').addEventListener('click', playMovieEntrySequence);
  document.getElementById('skipIntroGateBtn').addEventListener('click', () => finishIntro(false));
  document.getElementById('skipIntroBtn').addEventListener('click', () => finishIntro(false));
  document.getElementById('replayIntroBtn').addEventListener('click', resetToIntroGate);

  // -------------------------------------------------------
  // 5. LIVE COUNTDOWNS (13 Jan 2027 & 22 Jan 2027)
  // -------------------------------------------------------
  const payTarget = new Date('2027-01-13T23:59:59+05:30').getTime();
  const festTarget = new Date('2027-01-22T09:00:00+05:30').getTime();

  function updateClock(elId, targetMs) {
    const container = document.getElementById(elId);
    if (!container) return;
    const diff = Math.max(0, targetMs - Date.now());
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);

    container.querySelector('[data-unit="d"]').textContent = String(d).padStart(2, '0');
    container.querySelector('[data-unit="h"]').textContent = String(h).padStart(2, '0');
    container.querySelector('[data-unit="m"]').textContent = String(m).padStart(2, '0');
    container.querySelector('[data-unit="s"]').textContent = String(s).padStart(2, '0');
  }

  function tickCountdowns() {
    updateClock('payCountdown', payTarget);
    updateClock('festCountdown', festTarget);
  }
  tickCountdowns();
  setInterval(tickCountdowns, 1000);

  // -------------------------------------------------------
  // 6. 3D POSTER TILT & FLIP SHOWCASE
  // -------------------------------------------------------
  const posterStage = document.getElementById('posterStage');
  const posterCard3d = document.getElementById('posterCard3d');
  const flipPosterBtn = document.getElementById('flipPosterBtn');
  let posterFlipped = false;

  posterStage.addEventListener('mousemove', (e) => {
    const rect = posterStage.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    const baseRotY = posterFlipped ? 180 : 0;
    posterCard3d.style.transform = `rotateY(${baseRotY + x * 22}deg) rotateX(${-y * 18}deg)`;
  });

  posterStage.addEventListener('mouseleave', () => {
    posterCard3d.style.transform = posterFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)';
  });

  function togglePosterFlip() {
    sfx.unlock();
    sfx.playSparkle();
    posterFlipped = !posterFlipped;
    posterCard3d.classList.toggle('flipped', posterFlipped);
    posterCard3d.style.transform = posterFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)';
    flipPosterBtn.textContent = posterFlipped ? '🔄 Flip to Event Poster' : '🔄 Flip to Official Crest';
  }

  flipPosterBtn.addEventListener('click', togglePosterFlip);
  posterCard3d.addEventListener('click', togglePosterFlip);

  // -------------------------------------------------------
  // 7. EVENT CHAPTERS HYPE FLARES & SCROLL REVEAL
  // -------------------------------------------------------
  document.querySelectorAll('.chapter-action-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      sfx.unlock();
      sfx.playSparkle();
      const rect = e.currentTarget.getBoundingClientRect();
      burstParticles(rect.left + rect.width / 2, rect.top, 60);

      if (btn.dataset.flare === 'day2') {
        document.body.classList.remove('stage-flash');
        void document.body.offsetWidth;
        document.body.classList.add('stage-flash');
      }
      completeQuest('schedule', 'Activated Event Hype Flare');
    });
  });

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
        }
      });
    },
    { threshold: 0.12 }
  );
  document.querySelectorAll('.section-reveal').forEach((sec) => observer.observe(sec));

  // -------------------------------------------------------
  // 8. FEE TIER SELECTION & DIGITAL VIP PASS FORGE + PNG EXPORT
  // -------------------------------------------------------
  const studentYear = document.getElementById('studentYear');
  const studentName = document.getElementById('studentName');
  const studentBranch = document.getElementById('studentBranch');
  const cardYearPill = document.getElementById('cardYearPill');
  const cardName = document.getElementById('cardName');
  const cardBranch = document.getElementById('cardBranch');
  const cardFee = document.getElementById('cardFee');
  const cardStatus = document.getElementById('cardStatus');
  const livePassCard = document.getElementById('livePassCard');
  const downloadPassBtn = document.getElementById('downloadPassBtn');

  function getSelectedFee() {
    const opt = studentYear.options[studentYear.selectedIndex];
    return opt ? opt.dataset.fee : '800';
  }

  document.querySelectorAll('.tier-card').forEach((card) => {
    const btn = card.querySelector('.tier-select-btn');
    btn.addEventListener('click', () => {
      sfx.unlock();
      sfx.playSparkle();
      document.querySelectorAll('.tier-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      studentYear.value = card.dataset.year;
      cardYearPill.textContent = card.dataset.year.toUpperCase();
      cardFee.textContent = `₹${card.dataset.fee}/-`;
      document.getElementById('passForge').scrollIntoView({ behavior: 'smooth' });
      showToast(`🎟️ Selected ${card.dataset.year} Tier (₹${card.dataset.fee}/-)`);
    });
  });

  document.getElementById('passForm').addEventListener('submit', (e) => {
    e.preventDefault();
    sfx.unlock();
    sfx.playTitleSlam();

    const nameVal = (studentName.value || 'FRESHER HERO').trim().toUpperCase();
    const yearVal = studentYear.value;
    const feeVal = getSelectedFee();
    const branchVal = (studentBranch.value || 'SOET').trim().toUpperCase();

    cardName.textContent = nameVal;
    cardYearPill.textContent = yearVal.toUpperCase();
    cardBranch.textContent = branchVal;
    cardFee.textContent = `₹${feeVal}/-`;
    cardStatus.textContent = `READY • PAY ₹${feeVal}/- TO SENIORS`;

    livePassCard.classList.remove('forged');
    void livePassCard.offsetWidth;
    livePassCard.classList.add('forged');

    downloadPassBtn.disabled = false;
    const rect = livePassCard.getBoundingClientRect();
    burstParticles(rect.left + rect.width / 2, rect.top + rect.height / 2, 65);
    completeQuest('pass', 'Forged NEXORA 2K27 Preview Pass');
  });

  downloadPassBtn.addEventListener('click', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, 960, 540);
    grad.addColorStop(0, '#12071d');
    grad.addColorStop(0.55, '#2b0917');
    grad.addColorStop(1, '#090612');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 540);

    // Gold border
    ctx.strokeStyle = '#ffb800';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, 924, 504);

    // Header
    ctx.fillStyle = '#ffb800';
    ctx.font = 'bold 54px Impact, sans-serif';
    ctx.fillText('NEXORA 2K27 — PREVIEW PASS', 55, 95);

    ctx.fillStyle = '#f472b6';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('MNR UNIVERSITY • SOET • BATCH 2026–2030', 55, 132);

    // Divider
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(55, 160);
    ctx.lineTo(905, 160);
    ctx.stroke();

    // Student details
    ctx.fillStyle = '#b7aebc';
    ctx.font = '18px sans-serif';
    ctx.fillText('STUDENT NAME', 55, 210);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(cardName.textContent, 55, 258);

    ctx.fillStyle = '#b7aebc';
    ctx.font = '18px sans-serif';
    ctx.fillText('YEAR TIER', 55, 325);
    ctx.fillText('DEPARTMENT', 360, 325);
    ctx.fillText('ENTRY FEE DUE', 650, 325);

    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText(cardYearPill.textContent, 55, 368);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(cardBranch.textContent, 360, 368);
    ctx.fillStyle = '#ffb800';
    ctx.fillText(cardFee.textContent, 650, 368);

    // Footer notice
    ctx.fillStyle = 'rgba(225, 29, 72, 0.25)';
    ctx.fillRect(55, 412, 850, 74);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('22 JAN: FLASHMOB & BANNER LAUNCH   |   23 JAN: FRESHERS FIESTA', 75, 444);
    ctx.fillStyle = '#ffb800';
    ctx.font = '18px sans-serif';
    ctx.fillText('ONLY PAID STUDENTS GET OFFICIAL PASSES • PAY TO SENIORS BY 13 JAN 2027', 75, 472);

    const link = document.createElement('a');
    link.download = `NEXORA-2K27-Pass-${cardName.textContent.replace(/\s+/g, '_')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('⬇ Downloaded your NEXORA 2K27 Pass Preview PNG!');
  });

  // -------------------------------------------------------
  // 9. PLAYABLE ARCADE MINI-GAME: FLASHMOB BEAT & EMBER RUSH
  // -------------------------------------------------------
  const gameCanvas = document.getElementById('beatGameCanvas');
  const gCtx = gameCanvas.getContext('2d');
  const scoreEl = document.getElementById('gameScore');
  const comboEl = document.getElementById('gameCombo');
  const timeEl = document.getElementById('gameTime');
  const startGameBtn = document.getElementById('startGameBtn');
  const laneBtns = Array.from(document.querySelectorAll('#laneButtons button'));

  const LANE_COLORS = ['#ff5500', '#ffb800', '#f472b6', '#22d3ee'];
  const KEY_TO_LANE = { d: 0, f: 1, j: 2, k: 3 };
  const TARGET_Y = 268;
  const HIT_WINDOW = 38;

  let gameRunning = false;
  let score = 0;
  let combo = 0;
  let timeLeft = 20;
  let orbs = [];
  let gameSparks = [];
  let spawnTimer = null;
  let clockTimer = null;
  let animId = null;

  function drawGameIdle() {
    gCtx.clearRect(0, 0, gameCanvas.width, gameCanvas.height);
    const laneW = gameCanvas.width / 4;
    for (let i = 0; i < 4; i++) {
      gCtx.strokeStyle = 'rgba(255,255,255,0.08)';
      gCtx.strokeRect(i * laneW, 0, laneW, gameCanvas.height);
      gCtx.fillStyle = 'rgba(255, 184, 0, 0.14)';
      gCtx.fillRect(i * laneW + 8, TARGET_Y - 14, laneW - 16, 28);
    }
    gCtx.fillStyle = '#ffffff';
    gCtx.font = 'bold 20px Orbitron, sans-serif';
    gCtx.textAlign = 'center';
    gCtx.fillText('PRESS START TO DROP THE FLASHMOB BEAT!', gameCanvas.width / 2, 150);
    gCtx.textAlign = 'left';
  }
  drawGameIdle();

  function spawnOrb() {
    const lane = Math.floor(Math.random() * 4);
    orbs.push({
      lane,
      y: -20,
      vy: 3.1 + Math.random() * 1.4,
      label: ['22', '23', '🔥', '★'][lane],
    });
  }

  function triggerLane(lane) {
    if (!gameRunning) return;
    const btn = laneBtns[lane];
    if (btn) {
      btn.classList.add('hit');
      setTimeout(() => btn.classList.remove('hit'), 110);
    }

    const idx = orbs.findIndex((o) => o.lane === lane && Math.abs(o.y - TARGET_Y) <= HIT_WINDOW);
    const laneW = gameCanvas.width / 4;
    const cx = lane * laneW + laneW / 2;

    if (idx !== -1) {
      orbs.splice(idx, 1);
      combo += 1;
      const points = 20 + Math.min(40, combo * 4);
      score += points;
      sfx.playBeatNote(lane);
      for (let i = 0; i < 12; i++) {
        gameSparks.push({
          x: cx,
          y: TARGET_Y,
          vx: (Math.random() - 0.5) * 6,
          vy: (Math.random() - 0.8) * 6,
          life: 1,
          color: LANE_COLORS[lane],
        });
      }
      if (score >= 150) {
        completeQuest('game', 'Cleared Flashmob Beat Rush (150+ pts)');
      }
    } else {
      combo = 0;
    }

    scoreEl.textContent = String(score);
    comboEl.textContent = `${combo}x`;
  }

  function endGame() {
    gameRunning = false;
    clearInterval(spawnTimer);
    clearInterval(clockTimer);
    cancelAnimationFrame(animId);
    startGameBtn.disabled = false;
    startGameBtn.textContent = '▶ PLAY AGAIN';

    gCtx.fillStyle = 'rgba(7, 5, 10, 0.78)';
    gCtx.fillRect(0, 0, gameCanvas.width, gameCanvas.height);
    gCtx.fillStyle = '#ffb800';
    gCtx.font = 'bold 26px Orbitron, sans-serif';
    gCtx.textAlign = 'center';
    gCtx.fillText(`FINAL SCORE: ${score}`, gameCanvas.width / 2, 145);
    gCtx.fillStyle = '#ffffff';
    gCtx.font = '16px Outfit, sans-serif';
    gCtx.fillText(
      score >= 150 ? '🔥 BEAT LEGEND! QUEST COMPLETED!' : 'Reach 150+ points to unlock Quest 4!',
      gameCanvas.width / 2,
      180
    );
    gCtx.textAlign = 'left';
  }

  function loopGame() {
    if (!gameRunning) return;
    gCtx.clearRect(0, 0, gameCanvas.width, gameCanvas.height);

    const laneW = gameCanvas.width / 4;
    for (let i = 0; i < 4; i++) {
      gCtx.strokeStyle = 'rgba(255,255,255,0.08)';
      gCtx.strokeRect(i * laneW, 0, laneW, gameCanvas.height);

      // Fire hit zone
      gCtx.fillStyle = 'rgba(255, 184, 0, 0.14)';
      gCtx.fillRect(i * laneW + 8, TARGET_Y - 14, laneW - 16, 28);
      gCtx.strokeStyle = LANE_COLORS[i];
      gCtx.strokeRect(i * laneW + 8, TARGET_Y - 14, laneW - 16, 28);
    }

    for (let i = orbs.length - 1; i >= 0; i--) {
      const o = orbs[i];
      o.y += o.vy;
      if (o.y > gameCanvas.height + 24) {
        orbs.splice(i, 1);
        combo = 0;
        comboEl.textContent = '0x';
        continue;
      }
      const cx = o.lane * laneW + laneW / 2;
      gCtx.beginPath();
      gCtx.arc(cx, o.y, 18, 0, Math.PI * 2);
      gCtx.fillStyle = LANE_COLORS[o.lane];
      gCtx.fill();
      gCtx.fillStyle = '#07050a';
      gCtx.font = 'bold 14px Orbitron, sans-serif';
      gCtx.textAlign = 'center';
      gCtx.fillText(o.label, cx, o.y + 5);
      gCtx.textAlign = 'left';
    }

    for (let i = gameSparks.length - 1; i >= 0; i--) {
      const s = gameSparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.life -= 0.05;
      if (s.life <= 0) {
        gameSparks.splice(i, 1);
        continue;
      }
      gCtx.globalAlpha = s.life;
      gCtx.fillStyle = s.color;
      gCtx.fillRect(s.x - 3, s.y - 3, 6, 6);
    }
    gCtx.globalAlpha = 1;

    animId = requestAnimationFrame(loopGame);
  }

  startGameBtn.addEventListener('click', () => {
    sfx.unlock();
    clearInterval(spawnTimer);
    clearInterval(clockTimer);
    cancelAnimationFrame(animId);

    gameRunning = true;
    score = 0;
    combo = 0;
    timeLeft = 20;
    orbs = [];
    gameSparks = [];
    scoreEl.textContent = '0';
    comboEl.textContent = '0x';
    timeEl.textContent = '20s';
    startGameBtn.disabled = true;
    startGameBtn.textContent = '🔥 RUSH ACTIVE';

    spawnOrb();
    spawnTimer = setInterval(spawnOrb, 430);
    clockTimer = setInterval(() => {
      timeLeft -= 1;
      timeEl.textContent = `${timeLeft}s`;
      if (timeLeft <= 0) endGame();
    }, 1000);

    loopGame();
  });

  laneBtns.forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sfx.unlock();
      triggerLane(Number(btn.dataset.lane));
    });
  });

  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    const lane = KEY_TO_LANE[e.key.toLowerCase()];
    if (lane !== undefined && gameRunning) {
      sfx.unlock();
      triggerLane(lane);
    }
  });
})();
