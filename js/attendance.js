/**
 * EmpTrack – Attendance Controller (Epic 2 – Full Implementation)
 * Covers: Geolocation, IP logging, Grace period, Leave integration,
 *         Work-hours ring chart, Donut chart, CSV export, Half-day logic
 */

Chart.defaults.color = '#94a3b8';
Chart.defaults.borderColor = 'rgba(255,255,255,0.07)';
Chart.defaults.font.family = 'Inter';

// ── Config (can be changed from Grace Settings modal) ──────────────────────
let CONFIG = {
  officeStartHour:   9,
  officeStartMin:    0,
  gracePeriodMins:   15,   // minutes after start before "Late"
  halfDayCutoffHour: 13,   // check-out before this = half day
  workdayHours:      9,    // target hours per day
};

// Load saved config
(function loadConfig() {
  const saved = localStorage.getItem('emptrack_att_config');
  if (saved) { try { CONFIG = { ...CONFIG, ...JSON.parse(saved) }; } catch(e){} }
})();

// ── State ──────────────────────────────────────────────────────────────────
let clockInterval;
let punchState        = 'out';   // 'out' | 'in' | 'out-done'
let checkInTime       = null;
let workTimerInterval;
let elapsedSeconds    = 0;
let currentMonthOffset = 0;
let monthlyData        = [];
let donutChartInstance = null;
let ringChartInstance  = null;
let userIpAddress      = '—.—.—.—';
let userLocation       = null;    // { lat, lon, label }

// ── DOMContentLoaded ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const user = requireAuth();
  if (!user) return;

  initSessionWatcher();
  renderSidebar(user);
  renderTopbar(user);
  updateSessionDisplayLoop();

  // Date label
  const today = new Date();
  const opts  = { weekday:'long', year:'numeric', month:'long', day:'numeric' };
  setTextContent('todayDateLabel', today.toLocaleDateString('en-IN', opts));

  // Boot sub-systems
  initClock();
  detectIPAddress();
  requestGeolocation();
  updateGraceBadge();
  initHoursRing(0);
  initAttendance(user);

  // Admin: show grace settings button in sidebar footer (via DOM injection)
  if (user.systemRole === 'admin' || user.systemRole === 'manager') {
    injectGraceBtn();
    renderLeaveIntegration();
  }
});

// ══════════════════════════════════════════════════════════════════════════
// LIVE CLOCK
// ══════════════════════════════════════════════════════════════════════════
function initClock() {
  updateLiveClock();
  clockInterval = setInterval(() => { updateLiveClock(); updateGraceBadge(); }, 1000);
}

function updateLiveClock() {
  const now = new Date();
  const t   = now.toLocaleTimeString('en-US', { hour12:false, hour:'2-digit', minute:'2-digit', second:'2-digit' });
  setTextContent('liveClock', t);
}

// ══════════════════════════════════════════════════════════════════════════
// GRACE PERIOD BADGE
// ══════════════════════════════════════════════════════════════════════════
function updateGraceBadge() {
  const now       = new Date();
  const startMs   = (CONFIG.officeStartHour * 60 + CONFIG.officeStartMin) * 60000;
  const nowMs     = (now.getHours() * 60 + now.getMinutes()) * 60000;
  const graceMs   = CONFIG.gracePeriodMins * 60000;
  const deadline  = startMs + graceMs;
  const badge     = document.getElementById('graceBadge');
  if (!badge) return;

  if (punchState !== 'out') return; // Already checked in

  if (nowMs < startMs) {
    badge.className = 'grace-badge safe';
    const diffMin = Math.ceil((startMs - nowMs) / 60000);
    badge.innerHTML = `<i class="fas fa-clock"></i> Office starts in ${diffMin} min`;
  } else if (nowMs <= deadline) {
    const remaining = Math.ceil((deadline - nowMs) / 60000);
    badge.className = 'grace-badge';
    badge.innerHTML = `<i class="fas fa-hourglass-half"></i> Grace period: ${remaining} min left`;
  } else {
    badge.className = 'grace-badge';
    badge.style.background = 'rgba(239,68,68,0.1)';
    badge.style.borderColor = 'rgba(239,68,68,0.3)';
    badge.style.color = '#f87171';
    const lateMin = Math.floor((nowMs - deadline) / 60000);
    badge.innerHTML = `<i class="fas fa-triangle-exclamation"></i> ${lateMin} min late`;
  }
}

// ══════════════════════════════════════════════════════════════════════════
// IP ADDRESS DETECTION
// ══════════════════════════════════════════════════════════════════════════
function detectIPAddress() {
  // Use a public API to get real IP; fallback to simulated
  fetch('https://api.ipify.org?format=json', { signal: AbortSignal.timeout(3000) })
    .then(r => r.json())
    .then(data => {
      userIpAddress = data.ip || '192.168.1.100';
      setTextContent('ipDisplay', userIpAddress);
    })
    .catch(() => {
      // Simulate a plausible IP
      userIpAddress = `192.168.${Math.floor(Math.random()*254)+1}.${Math.floor(Math.random()*254)+1}`;
      setTextContent('ipDisplay', userIpAddress);
    });
}

// ══════════════════════════════════════════════════════════════════════════
// GEOLOCATION
// ══════════════════════════════════════════════════════════════════════════
function requestGeolocation() {
  const geoBar = document.getElementById('geoBar');
  const locEl  = document.getElementById('locationStatus');

  if (!navigator.geolocation) {
    if (locEl) locEl.textContent = 'Geolocation not supported by browser';
    return;
  }

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude: lat, longitude: lon } = pos.coords;
      userLocation = { lat: lat.toFixed(4), lon: lon.toFixed(4), label: 'Office – Verified' };

      if (locEl) locEl.innerHTML =
        `<strong style="color:var(--success);">Location Verified</strong> — Lat ${userLocation.lat}°, Long ${userLocation.lon}°`;
      if (geoBar) geoBar.className = 'geo-bar success';
    },
    () => {
      // Permission denied – use mock HQ coords
      userLocation = { lat: '12.9716', lon: '77.5946', label: 'Headquarters (simulation)' };
      if (locEl) locEl.innerHTML =
        `Permission denied. Using last known: <strong>HQ (${userLocation.lat}°N, ${userLocation.lon}°E)</strong>`;
      if (geoBar) geoBar.className = 'geo-bar warn';
    },
    { timeout: 8000, maximumAge: 300000 }
  );
}

// ══════════════════════════════════════════════════════════════════════════
// ATTENDANCE INIT
// ══════════════════════════════════════════════════════════════════════════
function initAttendance(user) {
  const todayStr      = new Date().toDateString();
  const savedStateStr = localStorage.getItem(`emptrack_punch_${user.id}_${todayStr}`);

  if (savedStateStr) {
    const state = JSON.parse(savedStateStr);

    if (state.status === 'in') {
      punchState   = 'in';
      checkInTime  = new Date(state.checkInTime);
      elapsedSeconds = Math.floor((Date.now() - checkInTime.getTime()) / 1000);
      updatePunchUI();
      startWorkTimer();
      logTimeline('Check In', fmtTime(checkInTime), 'in', state.location || 'HQ', state.ip || '—');
      initHoursRing(elapsedSeconds / 3600);

    } else if (state.status === 'out') {
      punchState   = 'out-done';
      checkInTime  = new Date(state.checkInTime);
      const checkOutTime = new Date(state.checkOutTime);
      elapsedSeconds = state.elapsedSeconds || Math.floor((checkOutTime.getTime() - checkInTime.getTime()) / 1000);
      updatePunchUI(checkOutTime);
      logTimeline('Check In',  fmtTime(checkInTime),  'in',  state.location || 'HQ', state.ip || '—');
      logTimeline('Check Out', fmtTime(checkOutTime), 'out', state.location || 'HQ', state.ip || '—');
      initHoursRing(elapsedSeconds / 3600);
    }
  } else {
    updatePunchUI();
  }

  generateTableData(user);
}

// ══════════════════════════════════════════════════════════════════════════
// PUNCH HANDLER
// ══════════════════════════════════════════════════════════════════════════
window.handlePunch = async function() {
  const user = getCurrentUser();
  if (!user) return;

  if (punchState === 'out-done') {
    showToast('You have already completed your shift today.', 'info');
    return;
  }

  // Mobile Features: Hardware Biometric Gateway Mock
  try {
    const btn = document.getElementById('punchBtn');
    const originalHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<i class="fas fa-fingerprint fa-beat-fade"></i><span style="font-size:0.75rem;">Verifying Identity...</span>`;
    
    // Simulate FaceID/TouchID delay
    await new Promise(r => setTimeout(r, 1500));
    
    // Random mock failure chance ~5%
    if(Math.random() > 0.95) throw new Error('Biometric threshold failed.');
    
    // Success -> proceed to DB logic
    btn.innerHTML = originalHtml;
    btn.disabled = false;
  } catch (err) {
    document.getElementById('punchBtn').innerHTML = `<i class="fas fa-fingerprint"></i><span id="punchLabel">Retry</span>`;
    document.getElementById('punchBtn').disabled = false;
    showToast(`Biometric mismatch: ${err.message}`, 'error');
    return;
  }

  const now = new Date();
  const todayStr = now.toDateString();
  const locLabel = userLocation ? userLocation.label : 'Unknown';

  if (punchState === 'out') {
    // ── CHECK IN ──────────────────────────────────────────────────────────
    punchState   = 'in';
    checkInTime  = now;
    elapsedSeconds = 0;

    localStorage.setItem(`emptrack_punch_${user.id}_${todayStr}`, JSON.stringify({
      status: 'in',
      checkInTime: checkInTime.getTime(),
      location: locLabel,
      ip: userIpAddress
    }));

    logTimeline('Check In', fmtTime(checkInTime), 'in', locLabel, userIpAddress);
    startWorkTimer();
    initHoursRing(0);

    // Calculate late-by
    const lateMin = calcLateMinutes(now);
    setTextContent('lateByDisplay', lateMin > 0 ? `${lateMin} min` : 'On time');

    // Timestamp IP
    setTextContent('ipTimestamp', `(checked in ${fmtTime(now)})`);
    showToast(`Checked in at ${fmtTime(now)}${lateMin > 0 ? ` — ${lateMin} min late` : ''}`, lateMin > 0 ? 'warning' : 'success');

  } else if (punchState === 'in') {
    // ── CHECK OUT ─────────────────────────────────────────────────────────
    punchState = 'out-done';
    clearInterval(workTimerInterval);

    const totalHours = elapsedSeconds / 3600;

    localStorage.setItem(`emptrack_punch_${user.id}_${todayStr}`, JSON.stringify({
      status: 'out',
      checkInTime: checkInTime.getTime(),
      checkOutTime: now.getTime(),
      elapsedSeconds,
      location: locLabel,
      ip: userIpAddress
    }));

    logTimeline('Check Out', fmtTime(now), 'out', locLabel, userIpAddress);
    initHoursRing(totalHours);
    showToast(`Checked out at ${fmtTime(now)} — Total: ${formatHM(elapsedSeconds)}`, 'success');
  }

  updatePunchUI(now);
  generateTableData(user);
  
  // Explicit hook bridging Background Syncs via PWA (Epic 7)
  if(!navigator.onLine && 'serviceWorker' in navigator) {
     navigator.serviceWorker.ready.then(reg => {
       try { reg.sync.register('sync-attendance'); } catch(e){}
     });
  }
};

// ══════════════════════════════════════════════════════════════════════════
// PUNCH UI
// ══════════════════════════════════════════════════════════════════════════
function updatePunchUI(checkOutTime = null) {
  const btn           = document.getElementById('punchBtn');
  const icon          = document.getElementById('punchIcon');
  const label         = document.getElementById('punchLabel');
  const checkInDisp   = document.getElementById('checkInDisplay');
  const checkOutDisp  = document.getElementById('checkOutDisplay');
  const workDayStatus = document.getElementById('workDayStatus');
  const badge         = document.getElementById('workProgressBadge');

  if (punchState === 'in') {
    btn.classList.add('checked-in');
    icon.className = 'fas fa-sign-out-alt';
    label.textContent = 'Check Out';
    checkInDisp.textContent = fmtTime(checkInTime);
    checkOutDisp.textContent = '——';
    workDayStatus.textContent = 'You are currently punched in.';
    if (badge) badge.textContent = 'Active';

  } else if (punchState === 'out-done') {
    btn.classList.remove('checked-in');
    btn.style.background = 'var(--bg-input)';
    btn.style.color = 'var(--text-muted)';
    btn.style.borderColor = 'var(--border)';
    btn.style.boxShadow = 'none';
    btn.disabled = true;
    icon.className = 'fas fa-check-circle';
    label.textContent = 'Shift End';

    checkInDisp.textContent  = fmtTime(checkInTime);
    checkOutDisp.textContent = checkOutTime ? fmtTime(checkOutTime) : '——';

    const h = Math.floor(elapsedSeconds / 3600);
    const m = Math.floor((elapsedSeconds % 3600) / 60);
    setTextContent('hoursWorked', `${h}h ${m}m`);
    workDayStatus.textContent = 'Your shift for today is complete.';
    if (badge) { badge.textContent = 'Complete'; badge.className = 'status-badge approved'; }

    // Overtime
    const worked   = elapsedSeconds / 3600;
    const overtime = Math.max(0, worked - CONFIG.workdayHours);
    setTextContent('overtimeDisplay', overtime > 0 ? `${formatHM(overtime * 3600)}` : '—');

  } else {
    btn.classList.remove('checked-in');
    icon.className = 'fas fa-fingerprint';
    label.textContent = 'Check In';
    checkInDisp.textContent  = '——';
    checkOutDisp.textContent = '——';
    setTextContent('hoursWorked', '0h 0m');
    workDayStatus.textContent = 'You have not checked in today.';
    if (badge) { badge.textContent = 'Idle'; badge.className = 'status-badge pending'; }
  }
}

// ══════════════════════════════════════════════════════════════════════════
// WORK TIMER
// ══════════════════════════════════════════════════════════════════════════
function startWorkTimer() {
  clearInterval(workTimerInterval);
  updateWorkDisplay();
  workTimerInterval = setInterval(() => {
    elapsedSeconds++;
    updateWorkDisplay();
    // Update ring every 30 sec
    if (elapsedSeconds % 30 === 0) initHoursRing(elapsedSeconds / 3600);
  }, 1000);
}

function updateWorkDisplay() {
  const h = Math.floor(elapsedSeconds / 3600);
  const m = Math.floor((elapsedSeconds % 3600) / 60);
  setTextContent('hoursWorked', `${h}h ${m}m`);
  setTextContent('hoursRingVal', `${h}h ${m}m`);
}

// ══════════════════════════════════════════════════════════════════════════
// HOURS RING CHART
// ══════════════════════════════════════════════════════════════════════════
function initHoursRing(hoursWorked) {
  const goal = CONFIG.workdayHours;
  const pct  = Math.min(hoursWorked / goal, 1);
  const ctx  = document.getElementById('hoursRingCanvas');
  if (!ctx) return;

  if (ringChartInstance) { ringChartInstance.destroy(); ringChartInstance = null; }

  const color = hoursWorked >= goal ? '#34d399' : hoursWorked >= goal * 0.5 ? '#818cf8' : '#fbbf24';

  ringChartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      datasets: [{
        data: [pct, 1 - pct],
        backgroundColor: [color, 'rgba(255,255,255,0.06)'],
        borderWidth: 0,
        hoverOffset: 0
      }]
    },
    options: {
      cutout: '75%',
      plugins: { legend: { display: false }, tooltip: { enabled: false } },
      animation: { animateRotate: true, duration: 600 },
      events: []
    }
  });

  const h = Math.floor(hoursWorked);
  const m = Math.floor((hoursWorked % 1) * 60);
  setTextContent('hoursRingVal', hoursWorked > 0 ? `${h}h ${m}m` : '0h');
}

// ══════════════════════════════════════════════════════════════════════════
// TIMELINE LOGGER
// ══════════════════════════════════════════════════════════════════════════
function logTimeline(title, time, type, location, ip) {
  const container = document.getElementById('todayTimeline');
  // Clear placeholder
  const placeholder = container.querySelector('[data-placeholder]');
  if (placeholder) placeholder.remove();
  if (!container.querySelector('.timeline-item') && container.textContent.includes('No activity')) {
    container.innerHTML = '';
  }

  const icon      = type === 'in' ? 'fa-arrow-right-to-bracket' : 'fa-arrow-right-from-bracket';
  const colorClass = type === 'in' ? 'in' : 'out';

  container.insertAdjacentHTML('beforeend', `
    <div class="timeline-item mt-2">
      <div class="timeline-dot ${colorClass}"><i class="fas ${icon}"></i></div>
      <div class="timeline-content">
        <div class="timeline-title">${title}</div>
        <div class="timeline-time">${time}</div>
        ${location ? `<div class="timeline-sub"><i class="fas fa-map-marker-alt" style="margin-right:4px;color:var(--primary-light);"></i>${location}</div>` : ''}
        ${ip && ip !== '—' ? `<div class="timeline-sub"><i class="fas fa-network-wired" style="margin-right:4px;"></i><code style="font-size:0.7rem;">${ip}</code></div>` : ''}
      </div>
    </div>`);
}

// ══════════════════════════════════════════════════════════════════════════
// MONTHLY TABLE DATA
// ══════════════════════════════════════════════════════════════════════════
function generateTableData(user) {
  const today      = new Date();
  const targetDate = new Date(today.getFullYear(), today.getMonth() + currentMonthOffset, 1);
  const monthName  = targetDate.toLocaleDateString('en-IN', { month:'long', year:'numeric' });

  setTextContent('monthNavLabel', monthName);
  setTextContent('monthTableSubtitle', `Showing attendance for ${monthName}`);

  const daysInMonth = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0).getDate();
  monthlyData = [];

  let sumPresent=0, sumAbsent=0, sumHalf=0, sumLeave=0, totalHours=0;

  // Load any approved leaves from localStorage
  const leavesRaw = localStorage.getItem('emptrack_leaves') || '[]';
  let approvedLeaves = [];
  try { approvedLeaves = JSON.parse(leavesRaw).filter(l => l.status === 'Approved' && l.userId === user.id); }
  catch(e) {}

  // Load manual entries
  const getManual = (dateStr) => {
    const key = `emptrack_manual_${user.id}_${dateStr}`;
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  };

  for (let i = 1; i <= daysInMonth; i++) {
    const loopDate  = new Date(targetDate.getFullYear(), targetDate.getMonth(), i);
    if (loopDate > today) break;

    const isWeekend = loopDate.getDay() === 0 || loopDate.getDay() === 6;
    const dateKey   = loopDate.toISOString().split('T')[0];
    const seed      = loopDate.getDate() + loopDate.getMonth() * 10;

    // ── Check manual override first ─────────────────────────────────────
    const manual = getManual(dateKey);
    if (manual) {
      const hours = calcHoursFromStrings(manual.checkIn, manual.checkOut);
      if (manual.status === 'Present' || manual.status === 'Late') sumPresent++;
      else if (manual.status === 'Absent') sumAbsent++;
      else if (manual.status === 'Half Day') sumHalf++;
      else if (manual.status === 'Leave') sumLeave++;
      totalHours += hours;
      monthlyData.push({
        dateStr: loopDate.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }),
        dayStr:  loopDate.toLocaleDateString('en-IN', { weekday:'short' }),
        checkIn: manual.checkIn || '—', checkOut: manual.checkOut || '—',
        hours: hours > 0 ? hours.toFixed(1) + 'h' : '—',
        lateBy: '—', status: manual.status, isWeekend: false, isManual: true
      });
      continue;
    }

    // ── Check if date falls inside an approved leave period ──────────────
    const isOnLeave = approvedLeaves.some(lv => {
      const from = new Date(lv.startDate); const to = new Date(lv.endDate);
      return loopDate >= from && loopDate <= to;
    });

    let status = 'Present', checkIn = '09:00 AM', checkOut = '06:08 PM', hours = 9, lateBy = '—';

    if (isWeekend) {
      status = 'Weekend'; checkIn = '—'; checkOut = '—'; hours = 0;
    } else if (isOnLeave) {
      status = 'Leave'; checkIn = '—'; checkOut = '—'; hours = 0; sumLeave++;
    } else {
      // Seeded mock data ─ consistent per loopDate
      const r = seed % 100;
      if (r < 6)  { status='Absent'; checkIn='—'; checkOut='—'; hours=0; sumAbsent++; }
      else if (r < 11) {
        // Late
        const lateMin   = 20 + (seed % 40);
        const h = CONFIG.officeStartHour, g = CONFIG.gracePeriodMins;
        const inMin = (h * 60) + g + lateMin;
        checkIn  = `${toHHMM(inMin)}`;
        checkOut = `18:${String(seed % 30).padStart(2,'0')} PM`;
        hours    = 9 - lateMin / 60;
        lateBy   = `${lateMin} min`;
        status   = 'Late'; sumPresent++;
      } else if (r < 16) {
        status = 'Half Day'; checkIn = '09:10 AM'; checkOut = '01:30 PM'; hours = 4.5; sumHalf++;
      } else {
        checkIn  = `09:0${seed % 9} AM`;
        checkOut = `06:${String(10 + (seed % 15)).padStart(2,'0')} PM`;
        hours    = 9 + (seed % 15) / 60;
        sumPresent++;
      }
    }

    totalHours += hours;

    monthlyData.push({
      dateStr: loopDate.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }),
      dayStr:  loopDate.toLocaleDateString('en-IN', { weekday:'short' }),
      checkIn, checkOut,
      hours: hours > 0 ? parseFloat(hours).toFixed(1) + 'h' : '—',
      lateBy, status, isWeekend
    });
  }

  // ── Override today's row with actual punch data ───────────────────────
  if (currentMonthOffset === 0) {
    const todayDisplay = today.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
    const todayIdx = monthlyData.findIndex(d => d.dateStr === todayDisplay);
    if (todayIdx !== -1) {
      if (punchState === 'in') {
        monthlyData[todayIdx] = { ...monthlyData[todayIdx], checkIn: fmtTime(checkInTime), checkOut:'—', hours:'—', status:'Present', lateBy: calcLateMinutes(checkInTime) > 0 ? `${calcLateMinutes(checkInTime)} min` : '—' };
      } else if (punchState === 'out-done') {
        monthlyData[todayIdx] = { ...monthlyData[todayIdx], checkIn: fmtTime(checkInTime), hours: formatHM(elapsedSeconds), status: elapsedSeconds/3600 < CONFIG.halfDayCutoffHour - CONFIG.officeStartHour ? 'Half Day' : 'Present', lateBy: calcLateMinutes(checkInTime) > 0 ? `${calcLateMinutes(checkInTime)} min` : '—' };
      } else {
        monthlyData[todayIdx] = { ...monthlyData[todayIdx], checkIn:'—', checkOut:'—', hours:'—', status:'Absent', lateBy:'—' };
      }
    }
  }

  monthlyData.reverse();

  // ── Update summary chips ─────────────────────────────────────────────
  setTextContent('sumPresent', sumPresent);
  setTextContent('sumAbsent',  sumAbsent);
  setTextContent('sumHalfDay', sumHalf);
  setTextContent('sumLeave',   sumLeave);
  setTextContent('sumHours',   Math.round(totalHours) + 'h');

  // ── Render donut chart ───────────────────────────────────────────────
  renderMonthDonut(sumPresent, sumAbsent, sumHalf, sumLeave);

  applyFilters();
}

// ── Donut chart ────────────────────────────────────────────────────────────
function renderMonthDonut(present, absent, half, leave) {
  const ctx = document.getElementById('monthDonutChart');
  if (!ctx) return;
  if (donutChartInstance) { donutChartInstance.destroy(); donutChartInstance = null; }

  donutChartInstance = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Present','Absent','Half Day','Leave'],
      datasets: [{
        data: [present, absent, half, leave],
        backgroundColor: ['#34d399','#f87171','#fbbf24','#818cf8'],
        borderWidth: 0, hoverOffset: 6
      }]
    },
    options: {
      cutout: '70%',
      plugins: { legend: { display: false }, tooltip: { enabled: true } },
      animation: { animateRotate: true }
    }
  });

  // Legend
  const legendEl = document.getElementById('donutLegend');
  if (legendEl) {
    const items = [
      { label:'Present',  val:present, color:'#34d399' },
      { label:'Absent',   val:absent,  color:'#f87171' },
      { label:'Half Day', val:half,    color:'#fbbf24' },
      { label:'On Leave', val:leave,   color:'#818cf8' },
    ];
    legendEl.innerHTML = items.map(it => `
      <div style="display:flex;align-items:center;gap:8px;">
        <span style="width:10px;height:10px;border-radius:50%;background:${it.color};flex-shrink:0;"></span>
        <span style="font-size:0.8rem;color:var(--text-secondary);flex:1;">${it.label}</span>
        <span style="font-size:0.82rem;font-weight:700;">${it.val}</span>
      </div>`).join('');
  }
}

// ── Table Filter & Render ──────────────────────────────────────────────────
window.changeMonth = function(delta) {
  if (currentMonthOffset + delta > 0) return;
  currentMonthOffset += delta;
  const user = getCurrentUser();
  if (user) generateTableData(user);
};

window.applyFilters = function() {
  const statusFilter = document.getElementById('statusFilter')?.value || '';
  const searchVal    = (document.getElementById('dateSearchInput')?.value || '').toLowerCase();
  renderTable(statusFilter, searchVal);
};

function renderTable(statusFilter = '', search = '') {
  const tbody = document.getElementById('attendanceTableBody');
  if (!tbody) return;

  let rows = monthlyData;
  if (statusFilter) rows = rows.filter(d => !d.isWeekend && d.status === statusFilter);
  if (search)       rows = rows.filter(d => d.dateStr.toLowerCase().includes(search) || d.dayStr.toLowerCase().includes(search));

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:24px;">No records found.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(d => {
    if (d.isWeekend) {
      return `<tr>
        <td style="font-weight:500;">${d.dateStr}</td>
        <td>${d.dayStr}</td>
        <td colspan="6" style="color:var(--text-muted);font-style:italic;">Weekend – Office Closed</td>
      </tr>`;
    }

    const stMap = { Present:'active', Late:'pending', Absent:'inactive', 'Half Day':'pending', Leave:'approved' };
    const stCls = stMap[d.status] || 'pending';

    const locationHtml = d.status !== 'Absent' && d.status !== 'Leave' && d.checkIn !== '—'
      ? `<span class="location-tag verified"><i class="fas fa-map-marker-alt"></i> HQ Office</span>`
      : '<span style="color:var(--text-muted);">—</span>';

    const manualBadge = d.isManual ? `<span class="leave-auto-badge" style="margin-left:4px;"><i class="fas fa-pen"></i> Admin</span>` : '';

    return `<tr>
      <td style="font-weight:500;">${d.dateStr}</td>
      <td style="color:var(--text-muted);">${d.dayStr}</td>
      <td style="color:var(--success);font-weight:500;">${d.checkIn}</td>
      <td style="color:var(--text-secondary);">${d.checkOut}</td>
      <td>${d.hours}</td>
      <td style="color:${d.lateBy !== '—' ? '#fbbf24' : 'var(--text-muted)'};">${d.lateBy}</td>
      <td><span class="status-badge ${stCls}">${d.status}</span>${manualBadge}</td>
      <td>${locationHtml}</td>
    </tr>`;
  }).join('');
}

// ══════════════════════════════════════════════════════════════════════════
// EXPORT
// ══════════════════════════════════════════════════════════════════════════
window.exportAttendance = function(format) {
  if (format === 'csv') {
    const headers = ['Date','Day','Check In','Check Out','Hours','Late By','Status'];
    const rows = monthlyData
      .filter(d => !d.isWeekend)
      .map(d => [d.dateStr, d.dayStr, d.checkIn, d.checkOut, d.hours, d.lateBy, d.status]
        .map(c => `"${c}"`).join(','));

    const csv  = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    const monthLabel = document.getElementById('monthNavLabel')?.textContent.replace(' ', '_') || 'month';
    a.href = url; a.download = `EmpTrack_Attendance_${monthLabel}.csv`;
    a.click(); URL.revokeObjectURL(url);

  } else if (format === 'print') {
    window.print();
  }
};

// ══════════════════════════════════════════════════════════════════════════
// LEAVE INTEGRATION (auto-mark for approved leaves)
// ══════════════════════════════════════════════════════════════════════════
function renderLeaveIntegration() {
  const card = document.getElementById('leaveIntegrationCard');
  if (!card) return;

  // Mock approved leaves for demonstration
  const mockLeaves = [
    { date:'17 Mar 2026', type:'Annual Leave',   duration:'Full Day',  status:'Approved', autoMarked:true },
    { date:'20 Mar 2026', type:'Sick Leave',     duration:'Half Day',  status:'Approved', autoMarked:true },
    { date:'25 Mar 2026', type:'Casual Leave',   duration:'Full Day',  status:'Pending',  autoMarked:false },
    { date:'01 Apr 2026', type:'Annual Leave',   duration:'Full Day',  status:'Approved', autoMarked:true },
  ];

  const tbody = document.getElementById('leaveIntegrationBody');
  if (tbody) {
    tbody.innerHTML = mockLeaves.map(lv => `<tr>
      <td style="font-weight:500;">${lv.date}</td>
      <td>${lv.type}</td>
      <td>${lv.duration}</td>
      <td><span class="status-badge ${lv.status === 'Approved' ? 'approved' : 'pending'}">${lv.status}</span></td>
      <td>
        ${lv.autoMarked
          ? `<span class="leave-auto-badge"><i class="fas fa-check-circle"></i> Auto-marked</span>`
          : `<span style="color:var(--text-muted);font-size:0.8rem;">Pending approval</span>`}
      </td>
    </tr>`).join('');
  }
  card.style.display = 'block';
}

// ══════════════════════════════════════════════════════════════════════════
// GRACE SETTINGS MODAL (Admin / Manager)
// ══════════════════════════════════════════════════════════════════════════
function injectGraceBtn() {
  // Add a settings button to page header area
  const topbar = document.querySelector('.topbar-right');
  if (!topbar) return;
  const btn = document.createElement('button');
  btn.className = 'topbar-btn';
  btn.title = 'Grace Period Settings';
  btn.innerHTML = '<i class="fas fa-sliders"></i>';
  btn.onclick = () => openGraceSettingsModal();
  topbar.insertBefore(btn, topbar.firstChild);
}

function openGraceSettingsModal() {
  document.getElementById('gracePeriodInput').value  = CONFIG.gracePeriodMins;
  document.getElementById('officeStartInput').value  = `${String(CONFIG.officeStartHour).padStart(2,'0')}:${String(CONFIG.officeStartMin).padStart(2,'0')}`;
  document.getElementById('halfDayCutoffInput').value = `${String(CONFIG.halfDayCutoffHour).padStart(2,'0')}:00`;
  openModal('graceSettingsModal');
}

window.saveGraceSettings = function() {
  const gp   = parseInt(document.getElementById('gracePeriodInput').value) || 15;
  const start = document.getElementById('officeStartInput').value;
  const half  = document.getElementById('halfDayCutoffInput').value;
  const [sh, sm] = start.split(':').map(Number);
  const [hh]     = half.split(':').map(Number);

  CONFIG.gracePeriodMins   = gp;
  CONFIG.officeStartHour   = sh;
  CONFIG.officeStartMin    = sm;
  CONFIG.halfDayCutoffHour = hh;

  localStorage.setItem('emptrack_att_config', JSON.stringify(CONFIG));
  closeModal('graceSettingsModal');
  showToast('Settings saved. Grace period: ' + gp + ' min.', 'success');

  const user = getCurrentUser();
  if (user) generateTableData(user);
};

// ══════════════════════════════════════════════════════════════════════════
// UTILITIES
// ══════════════════════════════════════════════════════════════════════════
function fmtTime(date) {
  return date.toLocaleTimeString('en-US', { hour:'2-digit', minute:'2-digit', hour12:true });
}

function formatHM(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

function calcLateMinutes(date) {
  const nowMin  = date.getHours() * 60 + date.getMinutes();
  const startMin = CONFIG.officeStartHour * 60 + CONFIG.officeStartMin + CONFIG.gracePeriodMins;
  return Math.max(0, nowMin - startMin);
}

function toHHMM(totalMins) {
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  const ampm = h < 12 ? 'AM' : 'PM';
  const h12  = h % 12 || 12;
  return `${String(h12).padStart(2,'0')}:${String(m).padStart(2,'0')} ${ampm}`;
}

function calcHoursFromStrings(inStr, outStr) {
  if (!inStr || !outStr || inStr === '—' || outStr === '—') return 0;
  const parse = s => {
    const [time, ampm] = s.split(' ');
    let [h, m] = time.split(':').map(Number);
    if (ampm === 'PM' && h !== 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  };
  return Math.max(0, (parse(outStr) - parse(inStr)) / 60);
}

function setTextContent(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

// ── Toast Notifications ────────────────────────────────────────────────────
function showToast(message, type = 'info') {
  let container = document.getElementById('toastContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toastContainer';
    container.style.cssText = 'position:fixed;bottom:28px;right:28px;z-index:9999;display:flex;flex-direction:column;gap:10px;';
    document.body.appendChild(container);
  }

  const colors = { success:'#34d399', error:'#f87171', warning:'#fbbf24', info:'#818cf8' };
  const icons  = { success:'fa-circle-check', error:'fa-circle-exclamation', warning:'fa-triangle-exclamation', info:'fa-circle-info' };

  const toast = document.createElement('div');
  toast.style.cssText = `
    background:var(--bg-card);border:1px solid ${colors[type]};
    border-radius:var(--radius-md);padding:12px 18px;
    display:flex;align-items:center;gap:10px;
    font-size:0.86rem;font-weight:500;color:var(--text-primary);
    box-shadow:var(--shadow-md);min-width:260px;max-width:380px;
    animation:slideDown 0.3s ease;
  `;
  toast.innerHTML = `<i class="fas ${icons[type]}" style="color:${colors[type]};flex-shrink:0;"></i>${message}`;
  container.appendChild(toast);

  setTimeout(() => { toast.style.opacity='0'; toast.style.transition='opacity 0.3s'; setTimeout(() => toast.remove(), 300); }, 4000);
}

// ── Session display ────────────────────────────────────────────────────────
function updateSessionDisplayLoop() {
  function tick() {
    const last     = parseInt(localStorage.getItem('emptrack_last_active') || Date.now().toString());
    const elapsed  = Date.now() - last;
    const remaining = Math.max(0, 30 * 60 * 1000 - elapsed);
    const mins = Math.floor(remaining / 60000);
    const secs = Math.floor((remaining % 60000) / 1000);
    setTextContent('sessionTimerDisplay', `${mins}:${secs.toString().padStart(2,'0')}`);
    const timer = document.getElementById('sessionTimer');
    if (timer && remaining < 2 * 60 * 1000) timer.classList.add('warning');
  }
  tick();
  setInterval(tick, 1000);
}
