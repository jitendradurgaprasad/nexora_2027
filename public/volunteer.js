(() => {
  'use strict';
  const sfx = window.NexoraAudio;

  const volLoginBox = document.getElementById('volLoginBox');
  const volScannerBox = document.getElementById('volScannerBox');
  const volSignedEmail = document.getElementById('volSignedEmail');
  const volLogoutBtn = document.getElementById('volLogoutBtn');
  const toastContainer = document.getElementById('toastContainer');

  const qrVideo = document.getElementById('qrVideo');
  const cameraPlaceholder = document.getElementById('cameraPlaceholder');
  const toggleCameraBtn = document.getElementById('toggleCameraBtn');
  const scanResultCard = document.getElementById('scanResultCard');
  const scanResultBadge = document.getElementById('scanResultBadge');
  const scanResultHeadline = document.getElementById('scanResultHeadline');
  const scanResultDetails = document.getElementById('scanResultDetails');
  const scanCountdownText = document.getElementById('scanCountdownText');

  let camStream = null;
  let camLoopId = null;
  let scannerPaused = false;
  let pauseCountdownTimer = null;

  function showToast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }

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

  function applyVolunteerSession(vol) {
    const active = Boolean(vol && vol.email);
    volLoginBox.classList.toggle('hidden', active);
    volScannerBox.classList.toggle('hidden', !active);
    volLogoutBtn.classList.toggle('hidden', !active);
    if (active) volSignedEmail.textContent = vol.email;
  }

  volLogoutBtn.addEventListener('click', async () => {
    await apiJson('/api/auth/volunteer', { method: 'DELETE' }).catch(() => {});
    stopCamera();
    applyVolunteerSession(null);
    showToast('Signed out of Volunteer Scanner.');
  });

  function pauseAndShowResult(ok, badge, headline, details, holdMs) {
    scannerPaused = true;
    clearInterval(pauseCountdownTimer);

    scanResultCard.classList.remove('hidden', 'granted', 'denied');
    scanResultCard.classList.add(ok ? 'granted' : 'denied');
    scanResultBadge.textContent = badge;
    scanResultHeadline.textContent = headline;
    scanResultDetails.textContent = details;

    let remainingSec = Math.ceil(holdMs / 1000);
    scanCountdownText.textContent = `Scanner paused — next scan ready in ${remainingSec}s...`;
    pauseCountdownTimer = setInterval(() => {
      remainingSec -= 1;
      if (remainingSec > 0) {
        scanCountdownText.textContent = `Scanner paused — next scan ready in ${remainingSec}s...`;
      } else {
        clearInterval(pauseCountdownTimer);
      }
    }, 1000);

    setTimeout(() => {
      clearInterval(pauseCountdownTimer);
      scanResultCard.classList.add('hidden');
      scannerPaused = false;
    }, holdMs);
  }

  async function verifyQrToken(token) {
    const clean = String(token || '').trim();
    if (!clean || scannerPaused) return;
    scannerPaused = true; // lock immediately while API verifies

    try {
      const res = await apiJson('/api/pass/verify', {
        method: 'POST',
        body: JSON.stringify({ qrToken: clean }),
      });
      sfx.playQuestUnlock();
      const s = res.student;
      // Approved screen held for 3 full seconds with scanner paused
      pauseAndShowResult(
        true,
        '✅ PASS APPROVED — ENTRY GRANTED',
        `${s.name.toUpperCase()} — ${s.year}`,
        `${s.department} • ₹${s.feeAmount}/- (${s.feesStatus})`,
        3000
      );
    } catch (err) {
      sfx.playDenied();
      const d = err.data || {};
      const extra = d.scannedAt ? `Already scanned at: ${new Date(d.scannedAt).toLocaleString()}` : '';
      pauseAndShowResult(
        false,
        d.status === 'ALREADY_SCANNED' ? '🚫 ALREADY SCANNED' : '❌ ENTRY DENIED',
        err.message,
        extra,
        3000
      );
    }
  }

  function decodeFrameFromCanvas(canvas) {
    if (window.jsQR) {
      const ctx = canvas.getContext('2d');
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = window.jsQR(imgData.data, imgData.width, imgData.height);
      if (code && code.data) return code.data;
    }
    return null;
  }

  function stopCamera() {
    cancelAnimationFrame(camLoopId);
    clearInterval(pauseCountdownTimer);
    scannerPaused = false;
    scanResultCard.classList.add('hidden');
    if (camStream) {
      camStream.getTracks().forEach((t) => t.stop());
      camStream = null;
    }
    qrVideo.classList.add('hidden');
    cameraPlaceholder.classList.remove('hidden');
    toggleCameraBtn.textContent = '📷 Turn On Camera';
    toggleCameraBtn.classList.remove('danger-btn');
  }

  async function startCamera() {
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      qrVideo.srcObject = camStream;
      await qrVideo.play();
      qrVideo.classList.remove('hidden');
      cameraPlaceholder.classList.add('hidden');
      toggleCameraBtn.textContent = '⏹ Turn Off Camera';
      toggleCameraBtn.classList.add('danger-btn');

      const offCanvas = document.createElement('canvas');
      const detector = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;

      const scanFrame = async () => {
        if (!camStream) return;
        if (!scannerPaused && qrVideo.readyState === qrVideo.HAVE_ENOUGH_DATA) {
          let found = null;
          if (detector) {
            try {
              const codes = await detector.detect(qrVideo);
              if (codes.length) found = codes[0].rawValue;
            } catch {}
          }
          if (!found) {
            offCanvas.width = qrVideo.videoWidth;
            offCanvas.height = qrVideo.videoHeight;
            offCanvas.getContext('2d').drawImage(qrVideo, 0, 0);
            found = decodeFrameFromCanvas(offCanvas);
          }
          if (found) {
            await verifyQrToken(found);
          }
        }
        camLoopId = requestAnimationFrame(scanFrame);
      };
      camLoopId = requestAnimationFrame(scanFrame);
    } catch (err) {
      showToast(`📷 Camera unavailable: ${err.message}`);
    }
  }

  toggleCameraBtn.addEventListener('click', () => {
    if (camStream) stopCamera();
    else startCamera();
  });

  async function init() {
    const volGoogleBtn = document.getElementById('volGoogleSelectBtn');
    const helpText = document.getElementById('volGoogleHelpText');
    let tokenClient = null;

    try {
      const [cfg, sess] = await Promise.all([apiJson('/api/config'), apiJson('/api/auth/session')]);
      applyVolunteerSession(sess.volunteer);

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
                const res = await apiJson('/api/auth/volunteer', {
                  method: 'POST',
                  body: JSON.stringify({ accessToken: resp.access_token }),
                });
                applyVolunteerSession(res.volunteer);
                showToast('✅ Volunteer verified via Google! Tap Turn On Camera.');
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

        volGoogleBtn.addEventListener('click', () => {
          if (!tokenClient && !initOAuth()) {
            showToast('Google Sign-In is still loading, please try again in a second.');
            return;
          }
          tokenClient.requestAccessToken({ prompt: 'select_account' });
        });
      } else {
        helpText.textContent = 'Google OAuth requires GOOGLE_CLIENT_ID in Vercel Environment Variables.';
        helpText.classList.remove('hidden');
        volGoogleBtn.addEventListener('click', () => {
          showToast('Configure GOOGLE_CLIENT_ID in Vercel Environment Variables to activate Google Sign-In.');
        });
      }
    } catch {
      helpText.textContent = 'Unable to load server config.';
      helpText.classList.remove('hidden');
    }
  }
  init();
})();
