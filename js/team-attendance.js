/**
 * EmpTrack – Team Attendance Controller (Epic 2 – Manager View)
 * Covers: Real-time team status, bulk operations, mini calendar, live presence, manual entry
 */

Chart.defaults.color = '#94a3b8';
Chart.defaults.borderColor = 'rgba(255,255,255,0.07)';
Chart.defaults.font.family = 'Inter';

// ─── Mock Team Pool ─────────────────────────────────────────────────────────
const TEAM_EMPLOYEES = [
  { id:'U001', name:'Priya Sharma',   dept:'Human Resources', emp:'EMP001', role:'HR Admin',       avatar:null },
  { id:'U002', name:'Arjun Kumar',    dept:'Engineering',     emp:'EMP002', role:'Team Lead',       avatar:null },
  { id:'U003', name:'Deepa Nair',     dept:'Engineering',     emp:'EMP003', role:'Engineer',        avatar:null },
  { id:'U004', name:'Rohit Mehta',    dept:'Marketing',       emp:'EMP004', role:'Manager',         avatar:null },
  { id:'U005', name:'Sneha Pillai',   dept:'Finance',         emp:'EMP005', role:'Analyst',         avatar:null },
  { id:'U006', name:'Vikram Singh',   dept:'Operations',      emp:'EMP006', role:'Lead',            avatar:null },
  { id:'U007', name:'Anita Rao',      dept:'Engineering',     emp:'EMP007', role:'Engineer',        avatar:null },
  { id:'U008', name:'Karan Patel',    dept:'Marketing',       emp:'EMP008', role:'Designer',        avatar:null },
  { id:'U009', name:'Meena Joshi',    dept:'Human Resources', emp:'EMP009', role:'HR Executive',    avatar:null },
  { id:'U010', name:'Dev Mathur',     dept:'Finance',         emp:'EMP010', role:'CFO',             avatar:null },
  { id:'U011', name:'Lalitha Reddy',  dept:'Operations',      emp:'EMP011', role:'Analyst',         avatar:null },
  { id:'U012', name:'Suresh Babu',    dept:'Engineering',     emp:'EMP012', role:'Engineer',        avatar:null },
];

let selectedRows = new Set();
let teamData = [];
let donutChart = null;
let calOffset  = 0; // months from today

// ─── Init ──────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const user = requireAuth();
  if (!user) return;

  // Only managers and admins
  if (user.systemRole === 'employee') {
    window.location.href = 'dashboard.html';
    return;
  }

  initSessionWatcher();
  renderSidebar(user);
  renderTopbar(user);
  updateSessionDisplay();
  setInterval(updateSessionDisplay, 1000);

  // Set today's date in filter
  const dateFilter = document.getElementById('teamDateFilter');
  if (dateFilter) dateFilter.value = new Date().toISOString().split('T')[0];

  // Populate employee selects in manual modal
  populateTeamEmpSelect();

  buildTeamData();
  renderTeamStats();
  applyTeamFilters();
  renderPresenceList();
  renderDonut();
  renderMiniCalendar();

  // Update subtitle
  const today = new Date();
  setTextContent('teamTableSubtitle',
    today.toLocaleDateString('en-IN', { weekday:'long', year:'numeric', month:'long', day:'numeric' })
  );

  // Set cal month label
  updateCalMonthLabel();
});

// ─── Helpers ───────────────────────────────────────────────────────────────
function seededRand(seed, min, max) {
  const x = Math.sin(seed + 17) * 10000;
  return min + Math.floor((x - Math.floor(x)) * (max - min + 1));
}

function getInitialsStr(name) {
  return name.split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase();
}

function setTextContent(id, txt) {
  const el = document.getElementById(id);
  if (el) el.textContent = txt;
}

function statusBadge(status) {
  const map = { Present:'active', Absent:'inactive', Late:'pending', 'Half Day':'pending', Leave:'approved' };
  return `<span class="status-badge ${map[status]||'pending'}">${status}</span>`;
}

function getStatusForEmployee(emp, dateObj) {
  const seed = emp.id.charCodeAt(emp.id.length-1) + dateObj.getDate() + dateObj.getMonth()*3;
  const dow = dateObj.getDay();
  if (dow===0||dow===6) return { status:'Weekend', checkIn:'—', checkOut:'—', hours:0, lateBy:'—', ip:'—' };
  const r = seededRand(seed, 0, 100);
  const ipSeed = emp.id.charCodeAt(emp.id.length-1) + 5;
  const ip = `192.168.${seededRand(ipSeed,1,254)}.${seededRand(ipSeed+1,1,254)}`;

  if (r<8)  return { status:'Absent',   checkIn:'—',         checkOut:'—',         hours:0,   lateBy:'—',  ip:'—' };
  if (r<14) return { status:'Leave',    checkIn:'—',         checkOut:'—',         hours:0,   lateBy:'—',  ip:'—' };
  if (r<20) return { status:'Half Day', checkIn:'09:10 AM',  checkOut:'01:30 PM',  hours:4.5, lateBy:'—',  ip };
  const lateMin = seededRand(seed+5, 0, 50);
  const h = 9, m = lateMin;
  const checkIn  = `${h}:${String(m).padStart(2,'0')} AM`;
  const outH     = 18;
  const outM     = seededRand(seed+3, 0, 45);
  const checkOut = `${outH}:${String(outM).padStart(2,'0')} PM`;
  const status   = lateMin > 15 ? 'Late' : 'Present';
  return { status, checkIn, checkOut, hours: parseFloat((outH - 9 + outM/60).toFixed(1)), lateBy: lateMin>15 ? `${lateMin} min` : '—', ip };
}

function buildTeamData() {
  const today = new Date();
  teamData = TEAM_EMPLOYEES.map(emp => ({
    ...emp,
    ...getStatusForEmployee(emp, today)
  }));
}

// ─── Team Stats Row ────────────────────────────────────────────────────────
function renderTeamStats() {
  const total   = teamData.length;
  const present = teamData.filter(d => d.status==='Present').length;
  const late    = teamData.filter(d => d.status==='Late').length;
  const absent  = teamData.filter(d => d.status==='Absent').length;
  const leave   = teamData.filter(d => d.status==='Leave').length;
  const pct     = Math.round(((present+late)/total)*100);

  const stats = [
    { icon:'fa-users',         color:'blue',   val:total,   label:'Total Team' },
    { icon:'fa-user-check',    color:'green',  val:present, label:'Present Today' },
    { icon:'fa-clock',         color:'orange', val:late,    label:'Late Arrivals' },
    { icon:'fa-user-xmark',    color:'red',    val:absent,  label:'Absent' },
    { icon:'fa-umbrella-beach',color:'cyan',   val:leave,   label:'On Leave' },
    { icon:'fa-chart-simple',  color:'blue',   val:`${pct}%`, label:'Attendance Rate' },
  ];

  const colorMap = { blue:'rgba(99,102,241,0.15)',green:'rgba(16,185,129,0.15)',orange:'rgba(245,158,11,0.15)',red:'rgba(239,68,68,0.15)',cyan:'rgba(6,182,212,0.15)' };
  const iconColor = { blue:'#818cf8',green:'#34d399',orange:'#fbbf24',red:'#f87171',cyan:'#22d3ee' };

  const el = document.getElementById('teamStats');
  if (el) el.innerHTML = stats.map(s=>`
    <div class="team-stat">
      <div class="team-stat-icon" style="background:${colorMap[s.color]};color:${iconColor[s.color]};">
        <i class="fas ${s.icon}"></i>
      </div>
      <div>
        <div class="team-stat-val">${s.val}</div>
        <div class="team-stat-label">${s.label}</div>
      </div>
    </div>`).join('');
}

// ─── Table Filtering & Rendering ───────────────────────────────────────────
window.applyTeamFilters = function() {
  const search = (document.getElementById('teamSearch')?.value||'').toLowerCase();
  const dept   = document.getElementById('teamDeptFilter')?.value||'';
  const status = document.getElementById('teamStatusFilter')?.value||'';

  const filtered = teamData.filter(d =>
    (search === '' || d.name.toLowerCase().includes(search) || d.emp.toLowerCase().includes(search)) &&
    (dept   === '' || d.dept === dept) &&
    (status === '' || d.status === status)
  );
  renderTeamTable(filtered);
};

function renderTeamTable(rows) {
  const tbody = document.getElementById('teamTableBody');
  if (!tbody) return;

  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:32px;">No records match your filters.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(r => {
    const checked = selectedRows.has(r.id);
    return `<tr id="row-${r.id}" style="${checked?'background:rgba(99,102,241,0.06);':''}">
      <td><input type="checkbox" class="row-check" data-id="${r.id}" ${checked?'checked':''} onchange="toggleRowSelect('${r.id}',this.checked)" /></td>
      <td>
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="user-avatar" style="width:32px;height:32px;font-size:0.75rem;flex-shrink:0;">${getInitialsStr(r.name)}</div>
          <div>
            <div style="font-weight:600;font-size:0.87rem;">${r.name}</div>
            <div style="font-size:0.74rem;color:var(--text-muted);">${r.emp}</div>
          </div>
        </div>
      </td>
      <td style="font-size:0.82rem;color:var(--text-muted);">${r.dept}</td>
      <td style="color:var(--success);font-weight:500;">${r.checkIn}</td>
      <td style="color:var(--text-secondary);">${r.checkOut}</td>
      <td>${r.hours>0?r.hours.toFixed(1)+'h':'—'}</td>
      <td>${statusBadge(r.status)}</td>
      <td>
        <button class="btn btn-outline btn-sm" style="padding:4px 10px;font-size:0.75rem;" onclick="quickEditStatus('${r.id}')">
          <i class="fas fa-pen"></i> Edit
        </button>
      </td>
    </tr>`;
  }).join('');
}

// ─── Bulk Select ───────────────────────────────────────────────────────────
window.toggleSelectAll = function(checkbox) {
  const checks = document.querySelectorAll('.row-check');
  checks.forEach(c => {
    const id = c.dataset.id;
    if (checkbox.checked) selectedRows.add(id);
    else selectedRows.delete(id);
    c.checked = checkbox.checked;
  });
  updateBulkBar();
};

window.toggleRowSelect = function(id, checked) {
  if (checked) selectedRows.add(id);
  else selectedRows.delete(id);
  document.getElementById('selectAll').indeterminate = selectedRows.size > 0 && selectedRows.size < teamData.length;
  document.getElementById('selectAll').checked = selectedRows.size === teamData.length;
  updateBulkBar();
};

function updateBulkBar() {
  const bar = document.getElementById('bulkBar');
  const cnt = document.getElementById('bulkCountDisplay');
  if (!bar) return;
  bar.classList.toggle('visible', selectedRows.size > 0);
  setTextContent('bulkCountDisplay', `${selectedRows.size} selected`);
}

window.bulkMarkStatus = function(status) {
  selectedRows.forEach(id => {
    const emp = teamData.find(d => d.id===id);
    if (!emp) return;
    if (status === 'Present') { emp.status='Present'; emp.checkIn='09:00 AM'; emp.checkOut='18:00 PM'; emp.hours=9; }
    else if (status === 'Absent') { emp.status='Absent'; emp.checkIn='—'; emp.checkOut='—'; emp.hours=0; }
    else if (status === 'Leave') { emp.status='Leave'; emp.checkIn='—'; emp.checkOut='—'; emp.hours=0; }
  });
  selectedRows.clear();
  document.getElementById('selectAll').checked = false;
  updateBulkBar();
  applyTeamFilters();
  renderTeamStats();
  renderPresenceList();
  renderDonut();
};

window.clearBulkSelection = function() {
  selectedRows.clear();
  document.querySelectorAll('.row-check').forEach(c => c.checked = false);
  document.getElementById('selectAll').checked = false;
  updateBulkBar();
};

// ─── Quick Edit ────────────────────────────────────────────────────────────
window.quickEditStatus = function(id) {
  const emp = teamData.find(d => d.id===id);
  if (!emp) return;
  const statusOptions = ['Present','Late','Half Day','Absent','Leave'];
  const newStatus = prompt(`Change status for ${emp.name}:\n(${statusOptions.join(', ')})`, emp.status);
  if (!newStatus || !statusOptions.includes(newStatus)) return;
  emp.status = newStatus;
  if (newStatus === 'Present' || newStatus === 'Late') {
    emp.checkIn = emp.checkIn === '—' ? '09:00 AM' : emp.checkIn;
    emp.checkOut = emp.checkOut === '—' ? '18:00 PM' : emp.checkOut;
  } else {
    emp.checkIn = '—'; emp.checkOut = '—'; emp.hours = 0;
  }
  applyTeamFilters();
  renderTeamStats();
  renderPresenceList();
  renderDonut();
};

// ─── Live Presence List ────────────────────────────────────────────────────
function renderPresenceList() {
  const online = teamData.filter(d => d.status==='Present'||d.status==='Late');
  const el = document.getElementById('presenceList');
  if (!el) return;

  setTextContent('presentCount', `${online.length} Online`);

  if (online.length===0) {
    el.innerHTML = `<div style="text-align:center;color:var(--text-muted);padding:20px;font-size:0.85rem;">No one checked in yet.</div>`;
    return;
  }

  el.innerHTML = online.map(e => {
    const dotClass = e.status==='Present' ? 'online' : 'away';
    return `<div class="presence-item">
      <span class="presence-dot ${dotClass}"></span>
      <div class="user-avatar" style="width:28px;height:28px;font-size:0.68rem;flex-shrink:0;">${getInitialsStr(e.name)}</div>
      <div style="flex:1;min-width:0;">
        <div class="presence-name" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${e.name}</div>
        <div class="presence-time">${e.checkIn}</div>
      </div>
      ${statusBadge(e.status)}
    </div>`;
  }).join('');
}

// ─── Team Donut Chart ──────────────────────────────────────────────────────
function renderDonut() {
  const present  = teamData.filter(d=>d.status==='Present').length;
  const late     = teamData.filter(d=>d.status==='Late').length;
  const absent   = teamData.filter(d=>d.status==='Absent').length;
  const leave    = teamData.filter(d=>d.status==='Leave').length;
  const halfDay  = teamData.filter(d=>d.status==='Half Day').length;

  if (donutChart) { donutChart.destroy(); donutChart = null; }
  const ctx = document.getElementById('teamDonutChart');
  if (!ctx) return;

  donutChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: ['Present','Late','Absent','Leave','Half Day'],
      datasets:[{ data:[present,late,absent,leave,halfDay],
        backgroundColor:['#34d399','#fbbf24','#f87171','#818cf8','#fb923c'],
        borderWidth:0, hoverOffset:6 }]
    },
    options: {
      cutout:'68%',
      plugins:{ legend:{ position:'bottom', labels:{ padding:12, boxWidth:10 } } }
    }
  });
}

// ─── Mini Calendar ─────────────────────────────────────────────────────────
window.changeCalMonth = function(delta) {
  calOffset += delta;
  if (calOffset > 0) calOffset = 0;
  renderMiniCalendar();
  updateCalMonthLabel();
};

function updateCalMonthLabel() {
  const d = new Date();
  d.setMonth(d.getMonth() + calOffset);
  setTextContent('calMonthTitle', d.toLocaleDateString('en-IN',{year:'numeric',month:'long'}));
  setTextContent('calMonthLabel', 'Team attendance rate by day');
}

function renderMiniCalendar() {
  const today = new Date();
  const refDate = new Date(today.getFullYear(), today.getMonth() + calOffset, 1);
  const year = refDate.getFullYear();
  const month = refDate.getMonth();
  const daysInMonth = new Date(year, month+1, 0).getDate();
  const firstDow = new Date(year, month, 1).getDay(); // 0=Sun

  const el = document.getElementById('miniCalendar');
  if (!el) return;

  const headers = ['Su','Mo','Tu','We','Th','Fr','Sa'];
  let html = headers.map(h=>`<div class="cal-header">${h}</div>`).join('');

  // Empty cells
  for (let i=0; i<firstDow; i++) html += `<div class="cal-day empty"></div>`;

  for (let d=1; d<=daysInMonth; d++) {
    const date = new Date(year, month, d);
    const dow  = date.getDay();
    const isWeekend = dow===0||dow===6;
    const isFuture  = date > today;
    const isToday   = date.toDateString() === today.toDateString();

    let cls = 'cal-day';
    if (isWeekend) cls += ' weekend';
    if (isToday)   cls += ' today';
    else if (!isFuture && !isWeekend) {
      // Generate synthetic attendance rate
      const seed = d * 7 + month * 31 + year;
      const rate = 60 + ((seed * 137) % 40); // 60-100%
      if (rate >= 90) cls += ' high';
      else if (rate >= 70) cls += ' medium';
      else cls += ' low';
    }

    html += `<div class="${cls}" title="${isWeekend?'Weekend':isFuture?'Future':''}">${d}</div>`;
  }

  el.innerHTML = html;
}

// ─── Manual Team Entry Modal ───────────────────────────────────────────────
function populateTeamEmpSelect() {
  const el = document.getElementById('teamManualEmp');
  if (!el) return;
  TEAM_EMPLOYEES.forEach(e => {
    const opt = document.createElement('option');
    opt.value = e.id;
    opt.textContent = `${e.name} (${e.emp})`;
    el.appendChild(opt);
  });

  const dateEl = document.getElementById('teamManualDate');
  if (dateEl) dateEl.value = new Date().toISOString().split('T')[0];
}

window.openManualTeamEntry = function() {
  openModal('manualTeamModal');
};

window.saveTeamManualEntry = function() {
  const empId  = document.getElementById('teamManualEmp')?.value;
  const date   = document.getElementById('teamManualDate')?.value;
  const status = document.getElementById('teamManualStatus')?.value;
  const checkIn  = document.getElementById('teamManualIn')?.value;
  const checkOut = document.getElementById('teamManualOut')?.value;

  if (!empId || !date) {
    showAlert('teamManualAlert','Please select employee and date.','error');
    return;
  }

  const emp = TEAM_EMPLOYEES.find(e=>e.id===empId);
  const key = `emptrack_manual_${empId}_${date}`;
  localStorage.setItem(key, JSON.stringify({ status,checkIn,checkOut,savedAt:Date.now() }));

  // Update in-memory data if today
  const todayStr = new Date().toISOString().split('T')[0];
  if (date === todayStr) {
    const rec = teamData.find(d=>d.id===empId);
    if (rec) {
      rec.status = status;
      rec.checkIn = status==='Absent'||status==='Leave' ? '—' : `${checkIn} AM`;
      rec.checkOut= status==='Absent'||status==='Leave' ? '—' : `${checkOut} PM`;
    }
  }

  showAlert('teamManualAlert', `✔ Attendance saved for ${emp?.name}.`, 'success');
  setTimeout(() => {
    closeModal('manualTeamModal');
    applyTeamFilters();
    renderTeamStats();
    renderPresenceList();
    renderDonut();
  }, 1000);
};

// ─── Export ────────────────────────────────────────────────────────────────
window.exportTeamAttendance = function() {
  let csv = 'Employee,ID,Department,Check In,Check Out,Hours,Status\n';
  teamData.forEach(d => {
    csv += `"${d.name}","${d.emp}","${d.dept}","${d.checkIn}","${d.checkOut}","${d.hours}","${d.status}"\n`;
  });
  const blob = new Blob([csv],{type:'text/csv'});
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href=url; a.download='Team_Attendance.csv'; a.click();
  URL.revokeObjectURL(url);
};

// ─── Session Timer ─────────────────────────────────────────────────────────
function updateSessionDisplay() {
  const lastActive = parseInt(localStorage.getItem('emptrack_last_active')||Date.now().toString());
  const elapsed    = Date.now() - lastActive;
  const remaining  = Math.max(0, 30*60*1000-elapsed);
  const mins = Math.floor(remaining/60000);
  const secs = Math.floor((remaining%60000)/1000);
  const el = document.getElementById('sessionTimerDisplay');
  if (el) el.textContent = `${mins}:${secs.toString().padStart(2,'0')}`;
  const timer = document.getElementById('sessionTimer');
  if (timer && remaining < 2*60*1000) timer.classList.add('warning');
}

// ─── Alert helper ─────────────────────────────────────────────────────────
function showAlert(containerId, message, type='info') {
  const ct = document.getElementById(containerId);
  if (!ct) return;
  const icon = type==='success'?'circle-check':type==='error'?'circle-exclamation':'triangle-exclamation';
  ct.innerHTML = `<div class="alert alert-${type==='success'?'success':type==='error'?'error':'warning'}" style="margin-top:12px;">
    <i class="fas fa-${icon}"></i>${message}</div>`;
}
