/**
 * EmpTrack - PWA & Offline Support Controller (Epic 7)
 */

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((reg) => {
        console.log('[PWA] ServiceWorker registered with scope:', reg.scope);
      })
      .catch((err) => {
        console.error('[PWA] SW Registration failed:', err);
      });
  });
}

// ─── Network Status Management ─────────────────────────────────────────────
window.addEventListener('online', updateOnlineStatus);
window.addEventListener('offline', updateOnlineStatus);

function updateOnlineStatus() {
  if (navigator.onLine) {
    document.body.classList.remove('is-offline');
    console.log('[NETWORK] Reconnected to mainframes.');
  } else {
    document.body.classList.add('is-offline');
    console.warn('[NETWORK] Connection lost. Caching actions locally.');
    
    // Add banner dynamically
    if (!document.querySelector('.offline-banner')) {
      const banner = document.createElement('div');
      banner.className = 'offline-banner';
      banner.innerHTML = '<i class="fas fa-wifi" style="margin-right:8px; opacity:0.6;"></i> <strong>No Internet Connection.</strong> You are operating in Offline Mode. Attendance will auto-sync upon reconnection.';
      document.body.prepend(banner);
    }
  }
}

// Initialize state
updateOnlineStatus();


// ─── Native Install Prompts ────────────────────────────────────────────────
let deferredPrompt;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  
  // Show the custom installation banner after 2 seconds
  setTimeout(() => {
    if (!document.getElementById('pwaInstallPrompt')) {
      const promptDiv = document.createElement('div');
      promptDiv.id = 'pwaInstallPrompt';
      promptDiv.className = 'pwa-prompt';
      promptDiv.innerHTML = `
        <div style="width:40px;height:40px;background:var(--primary);border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:1.2rem;box-shadow:0 4px 10px rgba(99,102,241,0.4);"><i class="fas fa-fingerprint"></i></div>
        <div style="flex:1;">
          <div style="font-weight:700;font-size:0.95rem;">Install EmpTrack</div>
          <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px;">Add to home screen for quick offline access & push alerts!</div>
        </div>
        <div>
           <button class="btn btn-primary btn-sm" id="btnPwaYes" style="border-radius:20px;padding:6px 14px;font-size:0.8rem;">Install</button>
           <button class="btn btn-sm btn-outline" id="btnPwaNo" style="border-radius:20px;padding:6px 10px;border-color:transparent;margin-left:4px;"><i class="fas fa-times"></i></button>
        </div>
      `;
      document.body.appendChild(promptDiv);
      
      // Trigger CSS animation entry
      setTimeout(() => promptDiv.classList.add('visible'), 50);

      document.getElementById('btnPwaYes').addEventListener('click', async () => {
        promptDiv.classList.remove('visible');
        if (deferredPrompt) {
          deferredPrompt.prompt();
          const { outcome } = await deferredPrompt.userChoice;
          console.log(`[PWA] Install prompt outcome: ${outcome}`);
          deferredPrompt = null;
        }
      });
      
      document.getElementById('btnPwaNo').addEventListener('click', () => {
        promptDiv.classList.remove('visible');
      });
    }
  }, 2500);
});
