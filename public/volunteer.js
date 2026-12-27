(() => {
  'use strict';
  const sfx = window.NexoraAudio;

  const volLoginBox = document.getElementById('volLoginBox');
  const volScannerBox = document.getElementById('volScannerBox');
  const volSignedEmail = document.getElementById('volSignedEmail');
  const volLogoutBtn = document.getElementById('volLogoutBtn');
  const volEmailForm = document.getElementById('volEmailForm');
  const volOtpForm = document.getElementById('volOtpForm');
  const volOtpNotice = document.getElementById('volOtpNotice');
  const toastContainer = document.getElementById('toastContainer');

  let challengeToken = '';
  let challengeEmail = '';

  function showToast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 3400);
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

  volEmailForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const email = document.getElementById('volEmailInput').value.trim();
      const res = await apiJson('/api/auth/volunteer', {
        method: 'POST',
        body: JSON.stringify({ action: 'request-otp', email }),
      });
      challengeToken = res.challengeToken;
      challengeEmail = email;
      volOtpNotice.textContent = res.message;
      volOtpForm.classList.remove('hidden');
      if (res.demoOtp) document.getElementById('volOtpInput').value = res.demoOtp;
      showToast('✉ Verification code ready');
    } catch (err) {
      sfx.playDenied();
      showToast(`❌ ${err.message}`);
    }
  });

  volOtpForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await apiJson('/api/auth/volunteer', {
        method: 'POST',
        body: JSON.stringify({
          action: 'verify-otp',
          email: challengeEmail,
          otp: document.getElementById('volOtpInput').value.trim(),
          challengeToken,
        }),
      });
      applyVolunteerSession(res.volunteer);
      volOtpForm.classList.add('hidden');
      showToast('✅ Gate Volunteer scanner unlocked!');
    } catch (err) {
      sfx.playDenied();
      showToast(`❌ ${err.message}`);
    }
  });

  volLogoutBtn.addEventListener('click', async () => {
    await apiJson('/api/auth/volunteer', { method: 'DELETE' }).catch(() => {});
    stopCamera();
    applyVolunteerSession(null);
    showToast('Signed out of Volunteer Scanner.');
  });

  // QR Scanning Logic (Camera + Image + Manual Token)
  const qrVideo = document.getElementById('qrVideo');
  const cameraPlaceholder = document.getElementById('cameraPlaceholder');
  const startCamScanBtn = document.getElementById('startCamScanBtn');
  const stopCamScanBtn = document.getElementById('stopCamScanBtn');
  const qrTokenInput = document.getElementById('qrTokenInput');
  const scanResultCard = document.getElementById('scanResultCard');
  const scanResultBadge = document.getElementById('scanResultBadge');
  const scanResultHeadline = document.getElementById('scanResultHeadline');
  const scanResultDetails = document.getElementById('scanResultDetails');

  let camStream = null;
  let camLoopId = null;
  let lastToken = '';
  let cooldownUntil = 0;

  function showScanResult(ok, badge, headline, details) {
    scanResultCard.classList.remove('hidden', 'granted', 'denied');
    scanResultCard.classList.add(ok ? 'granted' : 'denied');
    scanResultBadge.textContent = badge;
    scanResultHeadline.textContent = headline;
    scanResultDetails.textContent = details;
  }

  async function verifyQrToken(token) {
    const clean = String(token || '').trim();
    if (!clean) return;
    qrTokenInput.value = clean;
    try {
      const res = await apiJson('/api/pass/verify', {
        method: 'POST',
        body: JSON.stringify({ qrToken: clean }),
      });
      sfx.playQuestUnlock();
      const s = res.student;
      showScanResult(
        true,
        '✅ ENTRY GRANTED',
        `${s.name.toUpperCase()} — ${s.year}`,
        `${s.department} • ₹${s.feeAmount}/- (${s.feesStatus}) • Marked Scanned at ${new Date(res.scannedAt).toLocaleString()}`
      );
    } catch (err) {
      sfx.playDenied();
      const d = err.data || {};
      const extra = d.scannedAt ? `Already scanned at: ${new Date(d.scannedAt).toLocaleString()}` : '';
      showScanResult(false, d.status === 'ALREADY_SCANNED' ? '🚫 ALREADY SCANNED' : '❌ ENTRY DENIED', err.message, extra);
    }
  }

  document.getElementById('manualVerifyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await verifyQrToken(qrTokenInput.value);
  });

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
    if (camStream) {
      camStream.getTracks().forEach((t) => t.stop());
      camStream = null;
    }
    qrVideo.classList.add('hidden');
    cameraPlaceholder.classList.remove('hidden');
    stopCamScanBtn.classList.add('hidden');
    startCamScanBtn.classList.remove('hidden');
  }

  startCamScanBtn.addEventListener('click', async () => {
    try {
      camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      qrVideo.srcObject = camStream;
      await qrVideo.play();
      qrVideo.classList.remove('hidden');
      cameraPlaceholder.classList.add('hidden');
      startCamScanBtn.classList.add('hidden');
      stopCamScanBtn.classList.remove('hidden');

      const offCanvas = document.createElement('canvas');
      const detector = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;

      const scanFrame = async () => {
        if (!camStream) return;
        if (qrVideo.readyState === qrVideo.HAVE_ENOUGH_DATA) {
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
          if (found && (found !== lastToken || Date.now() > cooldownUntil)) {
            lastToken = found;
            cooldownUntil = Date.now() + 3000;
            await verifyQrToken(found);
          }
        }
        camLoopId = requestAnimationFrame(scanFrame);
      };
      camLoopId = requestAnimationFrame(scanFrame);
    } catch (err) {
      showToast(`📷 Camera unavailable: ${err.message}`);
    }
  });

  stopCamScanBtn.addEventListener('click', stopCamera);

  document.getElementById('qrImageInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    img.onload = async () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      const token = decodeFrameFromCanvas(c);
      if (token) await verifyQrToken(token);
      else showToast('❌ Could not detect a QR code in that image.');
    };
    img.src = URL.createObjectURL(file);
  });

  async function init() {
    try {
      const [cfg, sess] = await Promise.all([apiJson('/api/config'), apiJson('/api/auth/session')]);
      applyVolunteerSession(sess.volunteer);
      if (cfg.googleClientId) {
        const timer = setInterval(() => {
          if (!window.google?.accounts?.id) return;
          clearInterval(timer);
          window.google.accounts.id.initialize({
            client_id: cfg.googleClientId,
            callback: async (resp) => {
              try {
                const res = await apiJson('/api/auth/volunteer', {
                  method: 'POST',
                  body: JSON.stringify({ action: 'google', credential: resp.credential }),
                });
                applyVolunteerSession(res.volunteer);
                showToast('✅ Volunteer verified via Google!');
              } catch (err) {
                sfx.playDenied();
                showToast(`❌ ${err.message}`);
              }
            },
          });
          window.google.accounts.id.renderButton(document.getElementById('volGoogleBtnContainer'), {
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            width: 340,
          });
        }, 300);
      } else {
        document.getElementById('volGoogleFallback').classList.remove('hidden');
      }
    } catch {
      document.getElementById('volGoogleFallback').classList.remove('hidden');
    }
  }
  init();
})();
