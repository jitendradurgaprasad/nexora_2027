/* =========================================================
   NEXORA 2K27 — MNR UNIVERSITY SOET FRESHERS FIESTA
   Cinematic Movie-Entry + Gamified Engine + Secure Passes
========================================================= */

(() => {
  'use strict';

  // -------------------------------------------------------
  // 1. SHARED AUDIO & BACKGROUND MUSIC ENGINE
  // -------------------------------------------------------
  const sfx = window.NexoraAudio;
  sfx.unlock = () => sfx.unlockAndStartMusic();

  // -------------------------------------------------------
  // 2. AMBIENT EMBER & FIREWORK PARTICLE CANVAS
  // -------------------------------------------------------
  const emberCanvas = document.getElementById('emberCanvas');
  const emberCtx = emberCanvas.getContext('2d');
  const embers = [];
  const bursts = [];
  const threadNodes = [];
  const cursorSparkles = [];
  const THREAD_TTL_MS = 2000;
  let lastCursorX = -999;
  let lastCursorY = -999;
  let lastCursorMoveAt = 0;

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
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: Math.random() * 3.5 + 1.5,
        color: colors[i % colors.length],
        life: 1,
        decay: Math.random() * 0.02 + 0.014,
      });
    }
  }

  function drawFireFlake(ctx, sp, age, life) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const shimmer = 0.65 + 0.35 * Math.sin(age * 0.024 + sp.phase);
    const alpha = Math.max(0, life * shimmer);

    if (sp.kind === 'haze') {
      // Soft atmospheric crimson-amber heat haze behind the flakes
      const r = sp.size * (0.7 + 0.5 * (1 - life));
      const g = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r);
      g.addColorStop(0, `rgba(255, 85, 0, ${0.22 * life})`);
      g.addColorStop(0.45, `rgba(220, 38, 38, ${0.14 * life})`);
      g.addColorStop(1, 'rgba(127, 29, 29, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (sp.kind === 'streak') {
      // Fast flying ash/fire flake streak aligned with velocity
      const tailX = sp.x - sp.vx * sp.tail;
      const tailY = sp.y - sp.vy * sp.tail;
      const grad = ctx.createLinearGradient(tailX, tailY, sp.x, sp.y);
      grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
      grad.addColorStop(0.5, `rgba(255, 115, 0, ${0.75 * alpha})`);
      grad.addColorStop(1, `rgba(255, 240, 170, ${alpha})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = sp.size * (0.45 + 0.55 * life);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(sp.x, sp.y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Glowing molten bokeh fire flake
    const r = sp.size * (0.55 + 0.45 * life);
    const halo = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, r * 2.2);
    halo.addColorStop(0, `rgba(255, 244, 184, ${alpha})`);
    halo.addColorStop(0.35, `rgba(255, 162, 0, ${0.9 * alpha})`);
    halo.addColorStop(0.7, `rgba(239, 68, 68, ${0.42 * alpha})`);
    halo.addColorStop(1, 'rgba(185, 28, 28, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, r * 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function renderParticles() {
    const now = performance.now();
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

    // Cursor Web Threads (vanish completely after 2 seconds)
    for (let i = threadNodes.length - 1; i >= 0; i--) {
      const n = threadNodes[i];
      const age = now - n.createdAt;
      if (age >= THREAD_TTL_MS) {
        threadNodes.splice(i, 1);
        continue;
      }
      n.x += n.vx;
      n.y += n.vy;
      n.vx *= 0.985;
      n.vy *= 0.985;
    }

    for (let i = 0; i < threadNodes.length; i++) {
      const a = threadNodes[i];
      const lifeA = Math.max(0, 1 - (now - a.createdAt) / THREAD_TTL_MS);

      for (let j = i + 1; j < threadNodes.length; j++) {
        const b = threadNodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 62) {
          const lifeB = Math.max(0, 1 - (now - b.createdAt) / THREAD_TTL_MS);
          const alpha = Math.min(lifeA, lifeB) * (1 - dist / 62) * 0.72;
          if (alpha > 0.01) {
            emberCtx.beginPath();
            emberCtx.moveTo(a.x, a.y);
            emberCtx.quadraticCurveTo(
              (a.x + b.x) * 0.5 + (a.curve || 0),
              (a.y + b.y) * 0.5 - (a.curve || 0),
              b.x,
              b.y
            );
            emberCtx.strokeStyle = `hsla(${a.hue}, 100%, 54%, ${alpha})`;
            emberCtx.lineWidth = 1.2;
            emberCtx.stroke();
          }
        }
      }

      if (now - lastCursorMoveAt < THREAD_TTL_MS) {
        const dCursor = Math.hypot(lastCursorX - a.x, lastCursorY - a.y);
        if (dCursor < 52) {
          const alpha = lifeA * (1 - dCursor / 52) * 0.85;
          emberCtx.beginPath();
          emberCtx.moveTo(a.x, a.y);
          emberCtx.lineTo(lastCursorX, lastCursorY);
          emberCtx.strokeStyle = `hsla(6, 100%, 56%, ${alpha})`;
          emberCtx.lineWidth = 1.3;
          emberCtx.stroke();
        }
      }
    }

    // Cursor Fire Flakes & Flaming Wake (vanish within 2 seconds)
    for (let i = cursorSparkles.length - 1; i >= 0; i--) {
      const sp = cursorSparkles[i];
      const age = now - sp.createdAt;
      const ttl = sp.ttl || THREAD_TTL_MS;
      if (age >= ttl) {
        cursorSparkles.splice(i, 1);
        continue;
      }
      // Subtle swirling updraft turbulence like real campfire embers
      sp.vx += Math.sin(age * 0.015 + sp.phase) * 0.04;
      sp.vy -= 0.025;
      sp.x += sp.vx;
      sp.y += sp.vy;
      sp.vx *= 0.988;
      sp.vy *= 0.99;
      const life = Math.max(0, 1 - age / ttl);
      drawFireFlake(emberCtx, sp, age, life);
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

  const cursorGlow = document.getElementById('cursorGlow');
  const SPARKLE_COLORS = ['#ffb800', '#ffffff', '#ff5500', '#22d3ee', '#f472b6'];

  function isMainFrontPageActive() {
    if (document.body.classList.contains('intro-active')) return false;
    const modal = document.getElementById('adminModal');
    if (modal && modal.classList.contains('open')) return false;
    return true;
  }

  function spawnPointerWeb(x, y, forceBurst = false) {
    if (!isMainFrontPageActive()) return;

    if (cursorGlow) {
      cursorGlow.style.left = `${x}px`;
      cursorGlow.style.top = `${y}px`;
    }

    const now = performance.now();
    const moveDx = lastCursorX > -900 ? x - lastCursorX : 0;
    const moveDy = lastCursorY > -900 ? y - lastCursorY : 0;
    const dist = Math.hypot(moveDx, moveDy);
    lastCursorX = x;
    lastCursorY = y;
    lastCursorMoveAt = now;

    if (!forceBurst && dist < 5) return;

    // ~1cm (~38px radius) flame-red web spread around pointer/finger
    const radius = 38;
    const nodeCount = forceBurst ? 4 : 2;
    for (let n = 0; n < nodeCount; n++) {
      const angle = Math.random() * Math.PI * 2;
      const r = (0.35 + Math.random() * 0.65) * radius;
      threadNodes.push({
        x: x + Math.cos(angle) * r,
        y: y + Math.sin(angle) * r,
        vx: Math.cos(angle) * 0.35,
        vy: Math.sin(angle) * 0.35,
        curve: (Math.random() - 0.5) * 12,
        hue: Math.floor(Math.random() * 14), // All flame-red hues
        createdAt: now,
      });
    }
    if (threadNodes.length > 84) threadNodes.splice(0, threadNodes.length - 84);

    // Flaming heat wake puff along cursor movement (vanishes within 2s)
    cursorSparkles.push({
      kind: 'haze',
      x: x + (Math.random() - 0.5) * 14,
      y: y + (Math.random() - 0.5) * 14,
      vx: moveDx * 0.04 + (Math.random() - 0.5) * 0.4,
      vy: -0.6 - Math.random() * 0.5,
      size: 18 + Math.random() * 12,
      ttl: 520,
      phase: Math.random() * Math.PI * 2,
      createdAt: now,
    });

    // Swirling fire flakes + ember streaks like cinematic sparks
    const flakeCount = forceBurst ? 9 : 6;
    for (let k = 0; k < flakeCount; k++) {
      const angle = Math.random() * Math.PI * 2;
      const r = Math.random() * radius * 0.95;
      const isStreak = k % 3 === 0;
      const speed = isStreak ? Math.random() * 2.4 + 1.4 : Math.random() * 1.3 + 0.5;
      cursorSparkles.push({
        kind: isStreak ? 'streak' : 'flake',
        x: x + Math.cos(angle) * r,
        y: y + Math.sin(angle) * r,
        vx: Math.cos(angle) * speed * 0.65 + (Math.random() - 0.3) * 0.8 + moveDx * 0.06,
        vy: -(Math.random() * 1.8 + 0.7) + Math.sin(angle) * 0.5,
        size: isStreak ? Math.random() * 1.5 + 1.1 : Math.random() * 2.3 + 1.1,
        tail: isStreak ? Math.random() * 3.8 + 3.2 : 0,
        ttl: 900 + Math.random() * 950,
        phase: Math.random() * Math.PI * 2,
        createdAt: now,
      });
    }
    if (cursorSparkles.length > 210) cursorSparkles.splice(0, cursorSparkles.length - 210);
  }

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    spawnPointerWeb(e.clientX, e.clientY, false);
  });

  window.addEventListener('touchstart', (e) => {
    const t = e.touches && e.touches[0];
    if (t) spawnPointerWeb(t.clientX, t.clientY, true);
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    const t = e.touches && e.touches[0];
    if (t) spawnPointerWeb(t.clientX, t.clientY, true);
  }, { passive: true });

  // -------------------------------------------------------
  // 3. GAMIFIED QUEST & XP STATE
  // -------------------------------------------------------
  const QUEST_XP = { intro: 150, schedule: 100, pass: 150, game: 200 };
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
    }, 3400);
  }

  function updateHud() {
    let xp = 0;
    completedQuests.forEach((q) => { xp += QUEST_XP[q] || 0; });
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
      const done = completedQuests.has(li.dataset.quest);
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

  const questDrawer = document.getElementById('questDrawer');
  document.getElementById('questDrawerBtn').addEventListener('click', () => {
    questDrawer.classList.toggle('open');
  });
  document.getElementById('closeQuestDrawer').addEventListener('click', () => {
    questDrawer.classList.remove('open');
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
  const lightningFlash = document.getElementById('lightningFlash');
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

  function triggerImpactShake(withLightning = false) {
    cinemaIntro.classList.remove('shake');
    void cinemaIntro.offsetWidth;
    cinemaIntro.classList.add('shake');
    if (withLightning && lightningFlash) {
      lightningFlash.classList.remove('strike');
      void lightningFlash.offsetWidth;
      lightningFlash.classList.add('strike');
    }
  }

  function setStage(name) {
    Object.entries(stages).forEach(([key, el]) => el.classList.toggle('active', key === name));
  }

  function scheduleIntro(fn, delay) {
    introTimers.push(setTimeout(fn, delay));
  }

  function finishIntro(watchedFull = false) {
    clearIntroTimers();
    cinemaIntro.classList.add('curtains-open');
    scheduleIntro(() => {
      cinemaIntro.classList.add('hidden');
      document.body.classList.remove('intro-active');
      if (watchedFull) completeQuest('intro', 'Mass Movie Entry Watched');
      else showToast('⚔️ Entered NEXORA 2K27 Fest Portal!');
    }, 550);
  }

  function playMovieEntrySequence() {
    clearIntroTimers();
    sfx.unlock();
    document.body.classList.add('intro-active');
    cinemaIntro.classList.remove('hidden', 'curtains-open', 'shake');
    cinemaIntro.classList.add('started');
    teaserLines.forEach((l) => l.classList.remove('visible'));

    // Stage 1: Heavy Blade Forge Countdown (3 -> 2 -> 1)
    setStage('countdown');
    filmNumber.textContent = '3';
    sfx.playWeaponClash();
    triggerImpactShake(true);
    burstParticles(window.innerWidth / 2, window.innerHeight / 2, 35);

    scheduleIntro(() => {
      filmNumber.textContent = '2';
      sfx.playWeaponClash();
      triggerImpactShake(true);
      burstParticles(window.innerWidth / 2, window.innerHeight / 2, 35);
    }, 750);

    scheduleIntro(() => {
      filmNumber.textContent = '1';
      sfx.playSwordSlash();
      triggerImpactShake(true);
      burstParticles(window.innerWidth / 2, window.innerHeight / 2, 45);
    }, 1500);

    // Stage 2: Crossed Swords Slash + Clash Spark + SOET Crest
    scheduleIntro(() => {
      setStage('studio');
      sfx.playSwordSlash();
      setTimeout(() => {
        sfx.playWeaponClash();
        triggerImpactShake(true);
        burstParticles(window.innerWidth / 2, window.innerHeight / 2, 85);
      }, 360);
    }, 2250);

    // Stage 3: Flying Knives Barrage + Mass Dialogue
    scheduleIntro(() => {
      setStage('teaser');
      teaserLines[0].classList.add('visible');
      sfx.playSwordSlash();
      triggerImpactShake(false);
    }, 4800);
    scheduleIntro(() => {
      teaserLines[1].classList.add('visible');
      sfx.playWeaponClash();
      triggerImpactShake(false);
    }, 5750);
    scheduleIntro(() => {
      teaserLines[2].classList.add('visible');
      sfx.playSwordSlash();
      triggerImpactShake(true);
    }, 6700);

    // Stage 4: Blazing Golden Trident Rise + Blockbuster Title Impact
    scheduleIntro(() => {
      setStage('slam');
      triggerImpactShake(true);
      sfx.playTridentThunder();
      burstParticles(window.innerWidth / 2, window.innerHeight / 2, 140);
    }, 8000);
    scheduleIntro(() => finishIntro(true), 10700);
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
  // 5. LIVE COUNTDOWNS & 3D POSTER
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
  updateClock('payCountdown', payTarget);
  updateClock('festCountdown', festTarget);
  setInterval(() => { updateClock('payCountdown', payTarget); updateClock('festCountdown', festTarget); }, 1000);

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
    flipPosterBtn.textContent = posterFlipped ? '🔄 Flip Back' : '🔄 Flip Poster';
  }
  flipPosterBtn.addEventListener('click', togglePosterFlip);
  posterCard3d.addEventListener('click', togglePosterFlip);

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
    (entries) => entries.forEach((entry) => entry.isIntersecting && entry.target.classList.add('in-view')),
    { threshold: 0.1 }
  );
  document.querySelectorAll('.section-reveal').forEach((sec) => observer.observe(sec));

  // -------------------------------------------------------
  // 6. API HELPERS & APP STATE
  // -------------------------------------------------------
  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || data.message || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  // -------------------------------------------------------
  // 7. TOP ADMIN LOGIN & EXCEL PASS GENERATOR
  // -------------------------------------------------------
  const adminModal = document.getElementById('adminModal');
  const adminModalBtn = document.getElementById('adminModalBtn');
  const closeAdminModal = document.getElementById('closeAdminModal');
  const adminLoginForm = document.getElementById('adminLoginForm');
  const adminDashboard = document.getElementById('adminDashboard');
  const rosterTableBody = document.getElementById('rosterTableBody');
  const rosterSearch = document.getElementById('rosterSearch');

  let isAdminAuthenticated = false;
  let cachedRoster = [];
  let cachedSheets = [];

  function openAdminModal() { adminModal.classList.add('open'); }
  function closeAdminModalFn() { adminModal.classList.remove('open'); }

  adminModalBtn.addEventListener('click', openAdminModal);
  closeAdminModal.addEventListener('click', closeAdminModalFn);
  adminModal.addEventListener('click', (e) => {
    if (e.target === adminModal) closeAdminModalFn();
  });

  function syncAdminUi(loggedIn) {
    isAdminAuthenticated = loggedIn;
    adminModalBtn.classList.toggle('logged-in', loggedIn);
    adminModalBtn.textContent = loggedIn ? '✅ CR Admin Active' : '🔐 Admin Login';
    adminLoginForm.classList.toggle('hidden', loggedIn);
    adminDashboard.classList.toggle('hidden', !loggedIn);
  }

  function renderRosterTable() {
    const query = (rosterSearch.value || '').trim().toLowerCase();
    const filtered = cachedRoster.filter(
      (s) => !query || s.rollNo.includes(query) || s.name.toLowerCase().includes(query) || s.department.toLowerCase().includes(query)
    );
    if (!filtered.length) {
      rosterTableBody.innerHTML = '<tr><td colspan="8" class="empty-cell">No matching students found.</td></tr>';
      return;
    }
    const sorted = filtered.slice().sort((a, b) => {
      const ya = Number(a.year) || 1;
      const yb = Number(b.year) || 1;
      if (ya !== yb) return ya - yb;
      return String(a.rollNo).localeCompare(String(b.rollNo), undefined, { numeric: true, sensitivity: 'base' });
    });

    rosterTableBody.innerHTML = sorted
      .map((s) => {
        let dlBadge = 'NOT DOWNLOADED';
        if (s.passDownloaded) {
          if (s.redownloadStatus === 'PENDING') dlBadge = '<span class="badge-unpaid">REQ PENDING</span>';
          else if (s.redownloadStatus === 'APPROVED') dlBadge = '<span class="badge-scanned">RE-DL APPROVED</span>';
          else dlBadge = '<span class="badge-paid">DOWNLOADED</span>';
        }
        return `
        <tr>
          <td><code>${s.rollNo}</code></td>
          <td>${s.name}</td>
          <td>${s.department}</td>
          <td>Year ${s.year} (₹${s.feeAmount}/-)</td>
          <td><span class="${s.feesStatus === 'PAID' ? 'badge-paid' : 'badge-unpaid'}">${s.feesStatus}</span></td>
          <td>${dlBadge}</td>
          <td>${s.scanned ? '<span class="badge-scanned">SCANNED</span>' : 'NOT SCANNED'}</td>
          <td>
            <div class="row-actions">
              <button class="btn-secondary small toggle-fee-btn" data-roll="${s.rollNo}" type="button">
                ${s.feesStatus === 'PAID' ? 'Unpaid' : 'Paid'}
              </button>
              <button class="btn-secondary small edit-stu-btn" data-roll="${s.rollNo}" type="button">✏ Edit</button>
              <button class="btn-secondary small danger-btn del-stu-btn" data-roll="${s.rollNo}" type="button">🗑 Remove</button>
            </div>
          </td>
        </tr>
      `;
      })
      .join('');

    rosterTableBody.querySelectorAll('.toggle-fee-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiJson('/api/admin/roster', {
            method: 'POST',
            body: JSON.stringify({ action: 'toggleFee', rollNo: btn.dataset.roll }),
          });
          showToast(`Updated fee status for ${btn.dataset.roll}`);
          await loadRoster();
        } catch (err) {
          showToast(`❌ ${err.message}`);
        }
      });
    });

    rosterTableBody.querySelectorAll('.edit-stu-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stu = cachedRoster.find((x) => x.rollNo === btn.dataset.roll);
        if (!stu) return;
        document.getElementById('mRoll').value = stu.rollNo;
        document.getElementById('mEmail').value = stu.email;
        document.getElementById('mYear').value = stu.year;
        document.getElementById('mName').value = stu.name;
        document.getElementById('mDept').value = stu.department;
        document.getElementById('mStatus').value = stu.feesStatus === 'PAID' ? 'PAID' : 'UNPAID';
        document.getElementById('manualStudentForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
        showToast(`✏ Editing ${stu.rollNo} — click Save Student to update.`);
      });
    });

    rosterTableBody.querySelectorAll('.del-stu-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const roll = btn.dataset.roll;
        if (!confirm(`Remove student ${roll} from the database?`)) return;
        try {
          await apiJson('/api/admin/roster', {
            method: 'POST',
            body: JSON.stringify({ action: 'deleteStudent', rollNo: roll }),
          });
          showToast(`🗑 Removed ${roll} from live roster`);
          await loadRoster();
        } catch (err) {
          showToast(`❌ ${err.message}`);
        }
      });
    });
  }

  document.getElementById('clearRosterBtn').addEventListener('click', async () => {
    if (!confirm('Clear ALL students from the live student roster? This cannot be undone.')) return;
    try {
      await apiJson('/api/admin/roster', {
        method: 'POST',
        body: JSON.stringify({ action: 'clearRoster' }),
      });
      showToast('🗑 Cleared all students from live roster.');
      await loadRoster();
    } catch (err) {
      showToast(`❌ ${err.message}`);
    }
  });

  const excelVerifyReport = document.getElementById('excelVerifyReport');
  const volunteerListEl = document.getElementById('volunteerList');

  function renderVolunteers(list) {
    if (!list || !list.length) {
      volunteerListEl.innerHTML = '<span class="small-muted">No volunteer emails added yet.</span>';
      return;
    }
    volunteerListEl.innerHTML = list
      .map((v) => `
        <span class="vol-chip">
          <span>${v.email}</span>
          <button type="button" data-vol-email="${v.email}" title="Revoke access">✕</button>
        </span>
      `)
      .join('');
    volunteerListEl.querySelectorAll('button[data-vol-email]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const res = await apiJson('/api/admin/volunteers', {
            method: 'DELETE',
            body: JSON.stringify({ email: btn.dataset.volEmail }),
          });
          renderVolunteers(res.volunteers);
          showToast(`Revoked volunteer access for ${btn.dataset.volEmail}`);
        } catch (err) {
          showToast(`❌ ${err.message}`);
        }
      });
    });
  }

  async function loadVolunteers() {
    if (!isAdminAuthenticated) return;
    try {
      const res = await apiJson('/api/admin/volunteers');
      renderVolunteers(res.volunteers || []);
    } catch {}
  }

  const redownloadRequestsList = document.getElementById('redownloadRequestsList');

  function renderRedownloadRequests(students) {
    const pending = (students || []).filter((s) => s.redownloadStatus === 'PENDING');
    if (!pending.length) {
      redownloadRequestsList.innerHTML = '<span class="small-muted">No pending re-download requests.</span>';
      return;
    }
    redownloadRequestsList.innerHTML = pending
      .map((s) => `
        <div class="redownload-req-row">
          <div>
            <strong>${s.name}</strong> (<code>${s.rollNo}</code> • ${s.year} • ${s.department})
          </div>
          <div class="redownload-req-actions">
            <button class="btn-primary small approve-dl-btn" data-roll="${s.rollNo}" type="button">✔ Approve Re-Download</button>
            <button class="btn-secondary small reject-dl-btn" data-roll="${s.rollNo}" type="button">✕ Decline</button>
          </div>
        </div>
      `)
      .join('');

    redownloadRequestsList.querySelectorAll('.approve-dl-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiJson('/api/admin/roster', {
            method: 'POST',
            body: JSON.stringify({ action: 'approveRedownload', rollNo: btn.dataset.roll }),
          });
          showToast(`✅ Approved one-time re-download for ${btn.dataset.roll}`);
          await loadRoster();
        } catch (err) {
          showToast(`❌ ${err.message}`);
        }
      });
    });

    redownloadRequestsList.querySelectorAll('.reject-dl-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiJson('/api/admin/roster', {
            method: 'POST',
            body: JSON.stringify({ action: 'rejectRedownload', rollNo: btn.dataset.roll }),
          });
          showToast(`Declined re-download for ${btn.dataset.roll}`);
          await loadRoster();
        } catch (err) {
          showToast(`❌ ${err.message}`);
        }
      });
    });
  }

  const uploadedSheetsSelect = document.getElementById('uploadedSheetsSelect');
  const sheetHistoryPreview = document.getElementById('sheetHistoryPreview');

  function renderSheetsHistory(sheets) {
    cachedSheets = sheets || [];
    if (!cachedSheets.length) {
      uploadedSheetsSelect.innerHTML = '<option value="">-- No sheets uploaded yet --</option>';
      sheetHistoryPreview.classList.add('hidden');
      return;
    }
    uploadedSheetsSelect.innerHTML = [
      '<option value="">-- Select a previously uploaded Excel sheet --</option>',
      ...cachedSheets.map(
        (sh) => `<option value="${sh.sheetId}">${sh.fileName} (${new Date(sh.uploadedAt).toLocaleString()} • ${sh.importedCount} imported)</option>`
      ),
    ].join('');
  }

  uploadedSheetsSelect.addEventListener('change', () => {
    const id = uploadedSheetsSelect.value;
    const sh = cachedSheets.find((s) => s.sheetId === id);
    if (!sh) {
      sheetHistoryPreview.classList.add('hidden');
      return;
    }
    sheetHistoryPreview.classList.remove('hidden');
    const previewRows = (sh.rows || [])
      .map((r) => `<li><code>${r.rollNo}</code> — ${r.name} (Year ${r.year}, ${r.department}, <b>${r.feesStatus}</b>)</li>`)
      .join('');
    sheetHistoryPreview.innerHTML = `
      <div><strong>${sh.fileName}</strong> • Imported: <b>${sh.importedCount}</b> • Duplicates skipped: <b>${sh.duplicatesSkipped || 0}</b> • Errors: <b>${sh.errorCount}</b></div>
      <ul style="margin-top:0.45rem;padding-left:1.2rem;">${previewRows || '<li>No valid rows recorded in this sheet.</li>'}</ul>
    `;
  });

  async function loadRoster() {
    if (!isAdminAuthenticated) return;
    try {
      const data = await apiJson('/api/admin/roster');
      cachedRoster = data.students || [];
      document.getElementById('statTotal').textContent = data.stats.total;
      document.getElementById('statPaid').textContent = data.stats.paid;
      document.getElementById('statUnpaid').textContent = data.stats.unpaid;
      document.getElementById('statScanned').textContent = data.stats.scanned;
      document.getElementById('statRedownloads').textContent = data.stats.pendingRedownloads || 0;
      document.getElementById('storageModeBadge').textContent = `DB: ${data.storageMode}`;
      renderRosterTable();
      renderRedownloadRequests(cachedRoster);
      renderSheetsHistory(data.sheets || []);
      await loadVolunteers();
    } catch (err) {
      showToast(`❌ ${err.message}`);
    }
  }

  rosterSearch.addEventListener('input', renderRosterTable);

  adminLoginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiJson('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({
          username: document.getElementById('adminUsername').value,
          password: document.getElementById('adminPassword').value,
        }),
      });
      syncAdminUi(true);
      showToast('🔓 CR / Admin Dashboard unlocked!');
      await loadRoster();
    } catch (err) {
      sfx.playDenied();
      showToast(`❌ ${err.message}`);
    }
  });

  document.getElementById('adminLogoutBtn').addEventListener('click', async () => {
    await apiJson('/api/admin/login', { method: 'DELETE' }).catch(() => {});
    syncAdminUi(false);
    showToast('Logged out of Admin Dashboard.');
  });

  document.getElementById('uploadExcelBtn').addEventListener('click', async () => {
    const fileInput = document.getElementById('excelFileInput');
    const file = fileInput.files?.[0];
    if (!file) {
      showToast('Please choose an .xlsx, .xls, or .csv file first.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const base64 = String(reader.result).split(',')[1];
        const res = await apiJson('/api/admin/roster', {
          method: 'POST',
          body: JSON.stringify({ fileBase64: base64, fileName: file.name }),
        });
        excelVerifyReport.classList.remove('hidden', 'has-errors');
        if (res.errorCount > 0) {
          excelVerifyReport.classList.add('has-errors');
          excelVerifyReport.innerHTML = `
            <strong>Cross-Verification Report:</strong> Imported <b>${res.imported}</b> verified rows (${res.duplicatesSkipped || 0} duplicates skipped); flagged <b>${res.errorCount}</b> row(s):
            <ul>${res.errors.map((errMsg) => `<li>${errMsg}</li>`).join('')}</ul>
          `;
        } else {
          excelVerifyReport.innerHTML = `✅ <strong>Cross-Verification Passed:</strong> Imported <b>${res.imported}</b> verified students (${res.paid} PAID). Saved to sheet history.`;
        }
        showToast(`📊 Verified & imported ${res.imported} students (${res.errorCount || 0} errors)`);
        await loadRoster();
      } catch (err) {
        showToast(`❌ ${err.message}`);
      }
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('volunteerAccessForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const email = document.getElementById('volunteerEmailInput').value.trim();
      const res = await apiJson('/api/admin/volunteers', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      renderVolunteers(res.volunteers);
      e.target.reset();
      showToast(`🛡️ Granted QR scan permission to ${email}`);
    } catch (err) {
      showToast(`❌ ${err.message}`);
    }
  });

  document.getElementById('manualStudentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiJson('/api/admin/roster', {
        method: 'POST',
        body: JSON.stringify({
          action: 'upsert',
          rollNo: document.getElementById('mRoll').value,
          email: document.getElementById('mEmail').value,
          year: document.getElementById('mYear').value,
          name: document.getElementById('mName').value,
          department: document.getElementById('mDept').value,
          feesStatus: document.getElementById('mStatus').value,
        }),
      });
      showToast('✅ Student cross-verified & saved to roster!');
      e.target.reset();
      document.getElementById('mDept').value = 'SOET';
      await loadRoster();
    } catch (err) {
      sfx.playDenied();
      showToast(`❌ ${err.message}`);
    }
  });

  // -------------------------------------------------------
  // 8. STUDENT GOOGLE LOGIN & PASS CLAIM (ROLL NO + NUMERIC YEAR)
  // -------------------------------------------------------
  const studentSignedOutView = document.getElementById('studentSignedOutView');
  const studentSignedInView = document.getElementById('studentSignedInView');
  const signedInEmail = document.getElementById('signedInEmail');
  const signedInRoll = document.getElementById('signedInRoll');
  const claimRollNo = document.getElementById('claimRollNo');
  const claimYear = document.getElementById('claimYear');

  const cardYearPill = document.getElementById('cardYearPill');
  const cardName = document.getElementById('cardName');
  const cardRollNo = document.getElementById('cardRollNo');
  const cardBranch = document.getElementById('cardBranch');
  const cardPaymentStatus = document.getElementById('cardPaymentStatus');
  const cardFee = document.getElementById('cardFee');
  const cardQrImg = document.getElementById('cardQrImg');
  const cardQrPlaceholder = document.getElementById('cardQrPlaceholder');
  const cardPassId = document.getElementById('cardPassId');
  const cardStatus = document.getElementById('cardStatus');
  const livePassCard = document.getElementById('livePassCard');
  const unlockPassBtn = document.getElementById('unlockPassBtn');
  const redownloadBox = document.getElementById('redownloadBox');
  const redownloadWarningText = document.getElementById('redownloadWarningText');
  const requestRedownloadBtn = document.getElementById('requestRedownloadBtn');

  let issuedPass = null;

  // Enforce digits 1, 2, 3 only on Year input
  claimYear.addEventListener('input', () => {
    claimYear.value = claimYear.value.replace(/[^123]/g, '').slice(0, 1);
  });

  function applyStudentSession(student) {
    if (student) {
      studentSignedOutView.classList.add('hidden');
      studentSignedInView.classList.remove('hidden');
      signedInEmail.textContent = student.email;
      signedInRoll.textContent = student.rollNo;
      claimRollNo.value = student.rollNo;
      if (student.rollNo.startsWith('24')) claimYear.value = '3';
      else if (student.rollNo.startsWith('25')) claimYear.value = '2';
      else claimYear.value = '1';
    } else {
      studentSignedOutView.classList.remove('hidden');
      studentSignedInView.classList.add('hidden');
    }
  }

  document.querySelectorAll('.tier-card').forEach((card) => {
    card.querySelector('.tier-select-btn').addEventListener('click', () => {
      sfx.unlock();
      sfx.playSparkle();
      document.querySelectorAll('.tier-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      const yrNum = card.dataset.year.startsWith('2') ? '2' : card.dataset.year.startsWith('3') ? '3' : '1';
      claimYear.value = yrNum;
      cardYearPill.textContent = card.dataset.year.toUpperCase();
      cardFee.textContent = `₹${card.dataset.fee}/-`;
      document.getElementById('passPortal').scrollIntoView({ behavior: 'smooth' });
      showToast(`🎟️ Selected Year ${yrNum} Tier (₹${card.dataset.fee}/-)`);
    });
  });

  document.getElementById('studentLogoutBtn').addEventListener('click', async () => {
    await apiJson('/api/auth/session', { method: 'DELETE' }).catch(() => {});
    applyStudentSession(null);
    issuedPass = null;
    cardQrImg.classList.add('hidden');
    cardQrPlaceholder.classList.remove('hidden');
    showToast('Signed out of Student Account.');
  });

  function renderIssuedPass(pass) {
    issuedPass = pass;
    cardYearPill.textContent = (pass.yearLabel || `YEAR ${pass.year}`).toUpperCase();
    cardName.textContent = pass.name.toUpperCase();
    cardRollNo.textContent = pass.rollNo.toUpperCase();
    cardBranch.textContent = pass.department.toUpperCase();
    cardPaymentStatus.textContent = pass.feesStatus;
    cardPaymentStatus.className = 'status-paid';
    cardFee.textContent = `₹${pass.feeAmount}/-`;
    cardQrImg.src = pass.qrDataUrl;
    cardQrImg.classList.remove('hidden');
    cardQrPlaceholder.classList.add('hidden');
    cardPassId.textContent = `ID: ${pass.passId}`;
    cardStatus.textContent = pass.scanned ? 'ALREADY SCANNED' : 'DOWNLOADED • ONLY CAN BE USED ONCE';

    livePassCard.classList.remove('forged');
    void livePassCard.offsetWidth;
    livePassCard.classList.add('forged');
  }

  function autoDownloadPassPng(pass) {
    if (!pass) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1040;
    canvas.height = 580;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 1040, 580);
    grad.addColorStop(0, '#12071d');
    grad.addColorStop(0.55, '#2b0917');
    grad.addColorStop(1, '#090612');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1040, 580);

    ctx.strokeStyle = '#ffb800';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, 1004, 544);

    ctx.fillStyle = '#ffb800';
    ctx.font = 'bold 52px Impact, sans-serif';
    ctx.fillText('NEXORA 2K27 — OFFICIAL ENTRY PASS', 50, 88);

    ctx.fillStyle = '#f472b6';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('MNR UNIVERSITY • SOET • BATCH 2026–2030', 50, 122);

    ctx.fillStyle = '#e11d48';
    ctx.fillRect(50, 142, 620, 42);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText('WARNING: ONLY CAN BE USED ONCE (ENCRYPTED SINGLE-USE QR)', 66, 170);

    ctx.fillStyle = '#b7aebc';
    ctx.font = '16px sans-serif';
    ctx.fillText('STUDENT NAME', 50, 222);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText(pass.name.toUpperCase(), 50, 264);

    ctx.fillStyle = '#b7aebc';
    ctx.font = '16px sans-serif';
    ctx.fillText('ROLL NUMBER', 50, 315);
    ctx.fillText('DEPARTMENT', 340, 315);
    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(pass.rollNo.toUpperCase(), 50, 348);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(pass.department.toUpperCase(), 340, 348);

    ctx.fillStyle = '#b7aebc';
    ctx.font = '16px sans-serif';
    ctx.fillText('YEAR TIER', 50, 400);
    ctx.fillText('PAYMENT STATUS', 260, 400);
    ctx.fillText('PASS FEE PRINTED', 480, 400);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText((pass.yearLabel || `Year ${pass.year}`).toUpperCase(), 50, 434);
    ctx.fillStyle = '#6ee7b7';
    ctx.fillText(pass.feesStatus, 260, 434);
    ctx.fillStyle = '#ffb800';
    ctx.fillText(`₹${pass.feeAmount}/-`, 480, 434);

    ctx.fillStyle = 'rgba(255, 184, 0, 0.14)';
    ctx.fillRect(50, 468, 940, 68);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('22 JAN: FLASHMOB & BANNER LAUNCH   |   23 JAN: FRESHERS FIESTA', 70, 498);
    ctx.fillStyle = '#ffb800';
    ctx.font = '16px sans-serif';
    ctx.fillText(`PASS ID: ${pass.passId}   •   PAY TO YOUR RESPECTED CR'S BY 13 JAN 2027`, 70, 524);

    const qrImg = new Image();
    qrImg.onload = () => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(710, 142, 280, 280);
      ctx.drawImage(qrImg, 720, 152, 260, 260);
      ctx.fillStyle = '#ffb800';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('SCAN ONCE AT GATE', 762, 444);

      const link = document.createElement('a');
      link.download = `NEXORA-2K27-PASS-${pass.rollNo}.png`;
      link.href = canvas.toDataURL('image/png');
      document.body.appendChild(link);
      link.click();
      link.remove();
      showToast('⬇ Pass generated and downloaded automatically!');
    };
    qrImg.src = pass.qrDataUrl;
  }

  document.getElementById('claimPassForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    sfx.unlock();
    redownloadBox.classList.add('hidden');
    unlockPassBtn.disabled = true;
    unlockPassBtn.textContent = '⏳ Generating & Downloading...';

    try {
      const res = await apiJson('/api/pass/issue', {
        method: 'POST',
        body: JSON.stringify({
          rollNo: claimRollNo.value.trim(),
          year: claimYear.value,
        }),
      });
      renderIssuedPass(res.pass);
      autoDownloadPassPng(res.pass);
      sfx.playTitleSlam();
      const rect = livePassCard.getBoundingClientRect();
      burstParticles(rect.left + rect.width / 2, rect.top + rect.height / 2, 65);
      completeQuest('pass', 'Generated & Downloaded Single-Use Entry Pass');
    } catch (err) {
      sfx.playDenied();
      const d = err.data || {};
      if (['ALREADY_DOWNLOADED', 'REDOWNLOAD_PENDING', 'REDOWNLOAD_REJECTED'].includes(d.code)) {
        redownloadBox.classList.remove('hidden');
        redownloadWarningText.textContent = err.message;
        const isPending = d.code === 'REDOWNLOAD_PENDING';
        requestRedownloadBtn.disabled = isPending;
        requestRedownloadBtn.textContent = isPending
          ? '⏳ Re-Download Request Pending Admin Approval'
          : '📩 Request Admin to Download Again';
      }
      showToast(`❌ ${err.message}`);
    } finally {
      unlockPassBtn.disabled = false;
      unlockPassBtn.textContent = '🎟️ Generate & Download Entry Pass';
    }
  });

  requestRedownloadBtn.addEventListener('click', async () => {
    try {
      const res = await apiJson('/api/pass/request-redownload', {
        method: 'POST',
        body: JSON.stringify({ rollNo: claimRollNo.value.trim() }),
      });
      redownloadWarningText.textContent = res.message;
      requestRedownloadBtn.disabled = true;
      requestRedownloadBtn.textContent = '⏳ Re-Download Request Pending Admin Approval';
      showToast('📩 Re-download request sent to Admin!');
    } catch (err) {
      sfx.playDenied();
      showToast(`❌ ${err.message}`);
    }
  });

  // -------------------------------------------------------
  // 9. PLAYABLE MINI-GAME: FLASHMOB BEAT & EMBER RUSH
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
    orbs.push({ lane, y: -20, vy: 3.1 + Math.random() * 1.4, label: ['22', '23', '🔥', '★'][lane] });
  }

  function triggerLane(lane) {
    if (!gameRunning) return;
    const btn = laneBtns[lane];
    if (btn) { btn.classList.add('hit'); setTimeout(() => btn.classList.remove('hit'), 110); }
    const idx = orbs.findIndex((o) => o.lane === lane && Math.abs(o.y - TARGET_Y) <= HIT_WINDOW);
    const laneW = gameCanvas.width / 4;
    const cx = lane * laneW + laneW / 2;

    if (idx !== -1) {
      orbs.splice(idx, 1);
      combo += 1;
      score += 20 + Math.min(40, combo * 4);
      sfx.playBeatNote(lane);
      for (let i = 0; i < 12; i++) {
        gameSparks.push({ x: cx, y: TARGET_Y, vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.8) * 6, life: 1, color: LANE_COLORS[lane] });
      }
      if (score >= 150) completeQuest('game', 'Cleared Flashmob Beat Rush (150+ pts)');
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
    gCtx.fillText(score >= 150 ? '🔥 BEAT LEGEND! QUEST COMPLETED!' : 'Reach 150+ points to unlock Quest 4!', gameCanvas.width / 2, 180);
    gCtx.textAlign = 'left';
  }

  function loopGame() {
    if (!gameRunning) return;
    gCtx.clearRect(0, 0, gameCanvas.width, gameCanvas.height);
    const laneW = gameCanvas.width / 4;
    for (let i = 0; i < 4; i++) {
      gCtx.strokeStyle = 'rgba(255,255,255,0.08)';
      gCtx.strokeRect(i * laneW, 0, laneW, gameCanvas.height);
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
      if (s.life <= 0) { gameSparks.splice(i, 1); continue; }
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

  // -------------------------------------------------------
  // 11. BOOTSTRAP CONFIG, SESSIONS & GOOGLE SIGN-IN
  // -------------------------------------------------------
  async function bootstrap() {
    const googleBtn = document.getElementById('googleSelectBtn');
    const googleHelp = document.getElementById('studentGoogleHelpText');
    let tokenClient = null;

    try {
      const [cfg, sess] = await Promise.all([
        apiJson('/api/config'),
        apiJson('/api/auth/session'),
      ]);

      syncAdminUi(Boolean(sess.admin));
      if (sess.admin) await loadRoster();
      if (sess.student) applyStudentSession(sess.student);

      if (cfg.googleClientId) {
        const initOAuth = () => {
          if (!window.google?.accounts?.oauth2) return false;
          tokenClient = window.google.accounts.oauth2.initTokenClient({
            client_id: cfg.googleClientId,
            scope: 'openid email profile',
            prompt: 'select_account',
            callback: async (resp) => {
              if (resp.error) {
                showToast(`❌ Google sign-in cancelled or failed: ${resp.error}`);
                return;
              }
              try {
                const res = await apiJson('/api/auth/google', {
                  method: 'POST',
                  body: JSON.stringify({ accessToken: resp.access_token }),
                });
                applyStudentSession(res.student);
                showToast(`✅ Google verified: ${res.student.email}`);
              } catch (err) {
                sfx.playDenied();
                showToast(`❌ ${err.message}`);
              }
            },
          });
          return true;
        };

        if (!initOAuth()) {
          const timer = setInterval(() => {
            if (initOAuth()) clearInterval(timer);
          }, 250);
          setTimeout(() => clearInterval(timer), 6000);
        }

        googleBtn.addEventListener('click', () => {
          if (!tokenClient && !initOAuth()) {
            showToast('Google Sign-In is still loading, please try again in a second.');
            return;
          }
          tokenClient.requestAccessToken({ prompt: 'select_account' });
        });
      } else {
        googleHelp.textContent = 'Configure GOOGLE_CLIENT_ID in Vercel Environment Variables to enable Google Sign-In.';
        googleHelp.classList.remove('hidden');
        googleBtn.addEventListener('click', () => {
          showToast('Configure GOOGLE_CLIENT_ID in Vercel Environment Variables to enable Google Sign-In.');
        });
      }
    } catch {
      googleHelp.textContent = 'Unable to load server config.';
      googleHelp.classList.remove('hidden');
    }
  }
  bootstrap();
})();
