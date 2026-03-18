/**
 * EmpTrack - Leave Management Controller (Epic 3)
 */

// ─── Leave Policies & Configuration ─────────────────────────────────────────
const LEAVE_POLICIES = {
  Annual: { maxDays: 20, accuralRate: 1.66, minNoticeDays: 7, requireDocThreshold: 999, description: 'Requires 7 days notice. Used for planned vacations.' },
  Sick:   { maxDays: 12, minNoticeDays: 0, requireDocThreshold: 3, description: 'Medical certificate required for > 2 consecutive days.' },
  Casual: { maxDays: 8, minNoticeDays: 0, requireDocThreshold: 999, maxConsecutive: 3, description: 'Max 3 consecutive days allowed.' },
  Compensatory: { maxDays: 10, minNoticeDays: 2, requireDocThreshold: 999, description: 'Given against extra days worked.' },
  Maternity_Paternity: { maxDays: 182, minNoticeDays: 30, requireDocThreshold: 1, description: 'Requires medical documentation and 30 days notice.' },
  Unpaid: { maxDays: 365, minNoticeDays: 0, requireDocThreshold: 999, description: 'Loss of pay leave.' }
};

const COMPANY_HOLIDAYS = [
  { date: '2026-01-01', name: 'New Year Day' },
  { date: '2026-01-26', name: 'Republic Day' },
  { date: '2026-05-01', name: 'Labor Day' },
  { date: '2026-08-15', name: 'Independence Day' },
  { date: '2026-10-02', name: 'Gandhi Jayanti' },
  { date: '2026-12-25', name: 'Christmas' },
];

let currentUser = null;
let currentDraft = null;
let currentFile = null;

document.addEventListener('DOMContentLoaded', () => {
  currentUser = requireAuth();
  if (!currentUser) return;

  initSessionWatcher();
  renderSidebar(currentUser);
  renderTopbar(currentUser);

  initLeavesPage();
});

// ─── Page Initialization ───────────────────────────────────────────────────
function initLeavesPage() {
  renderLeaveBalances();
  renderUpcomingHolidays();
  
  // Date setup
  const today = new Date().toISOString().split('T')[0];
  const startEl = document.getElementById('startDate');
  const endEl = document.getElementById('endDate');
  
  startEl.value = today;
  endEl.value = today;
  startEl.setAttribute('min', today);
  
  startEl.addEventListener('change', (e) => {
    endEl.setAttribute('min', e.target.value);
    if (endEl.value < e.target.value) endEl.value = e.target.value;
    calculateDays();
  });
  endEl.addEventListener('change', calculateDays);
  
  // File upload logic
  document.getElementById('fileInput').addEventListener('change', handleFileUpload);
  
  // Form submission
  document.getElementById('applyLeaveForm').addEventListener('submit', (e) => {
    e.preventDefault();
    submitLeaveRequest();
  });

  // Verify URL for edit draft
  loadDraft();
  
  // Trigger initial calculation
  calculateDays();
  renderLeaveHistory();
}

function renderLeaveBalances() {
  // Mock calculate usage from localStorage history
  const history = JSON.parse(localStorage.getItem(`emptrack_leaves_${currentUser.id}`) || '[]');
  
  let usage = { Annual: 0, Sick: 0, Casual: 0, Compensatory: 0, Maternity_Paternity: 0, Unpaid: 0 };
  
  history.forEach(req => {
    if (req.status !== 'Rejected' && usage[req.type] !== undefined) {
      usage[req.type] += parseFloat(req.days);
    }
  });

  const grid = document.getElementById('balanceGrid');
  if(!grid) return;
  
  const typesToRender = ['Annual', 'Sick', 'Casual'];
  
  let html = '';
  typesToRender.forEach(type => {
    const pol = LEAVE_POLICIES[type];
    const used = usage[type];
    const rem = Math.max(0, pol.maxDays - used);
    const pctMsg = pol.maxDays > 0 ? (used / pol.maxDays) * 100 : 0;
    const icon = type==='Annual' ? 'plane' : type==='Sick' ? 'briefcase-medical' : 'mug-hot';
    
    html += `
      <div class="leave-card ${type.toLowerCase()}">
        <div class="lc-header">
          <div class="lc-title">${type} Leave</div>
          <div class="lc-icon"><i class="fas fa-${icon}"></i></div>
        </div>
        <div class="lc-stats"><div class="lc-val">${rem}</div><div class="lc-label">Remaining</div></div>
        <div class="lc-progress-bg"><div class="lc-progress" style="width: ${pctMsg}%;"></div></div>
        <div class="lc-footer"><span>Total: ${pol.maxDays}</span><span>Used: ${used}</span></div>
      </div>
    `;
  });
  grid.innerHTML = html;
}

function renderUpcomingHolidays() {
  const list = document.getElementById('holidayList');
  if (!list) return;
  
  const today = new Date();
  const futureHolidays = COMPANY_HOLIDAYS.filter(h => new Date(h.date) >= today).slice(0, 3);
  
  if (futureHolidays.length === 0) {
    list.innerHTML = `<div style="padding:15px;color:var(--text-muted);font-size:0.85rem;text-align:center;">No upcoming holidays found for this year.</div>`;
    return;
  }
  
  list.innerHTML = futureHolidays.map(h => {
    const d = new Date(h.date);
    const month = d.toLocaleDateString('en-US', { month: 'short' });
    const day = d.getDate().toString().padStart(2, '0');
    const weekday = d.toLocaleDateString('en-US', { weekday: 'long' });
    
    return `
      <div style="display:flex;gap:16px;padding:12px;background:var(--bg-input);border-radius:var(--radius-md);border:1px solid var(--border);">
        <div style="width:48px;height:48px;border-radius:var(--radius-sm);background:rgba(99,102,241,0.1);display:flex;flex-direction:column;align-items:center;justify-content:center;color:var(--text-accent);border:1px solid rgba(99,102,241,0.2);">
          <div style="font-size:0.7rem;text-transform:uppercase;font-weight:700;">${month}</div>
          <div style="font-size:1.1rem;font-weight:800;line-height:1;">${day}</div>
        </div>
        <div style="display:flex;flex-direction:column;justify-content:center;">
          <div style="font-weight:600;font-size:0.9rem;">${h.name}</div>
          <div style="font-size:0.75rem;color:var(--text-muted);">${weekday}</div>
        </div>
      </div>
    `;
  }).join('');
}

// ─── Interaction & Logic ───────────────────────────────────────────────────
window.handleLeaveTypeChange = function() {
  const type = document.getElementById('leaveType').value;
  const banner = document.getElementById('policyBanner');
  const txt = document.getElementById('policyText');
  const balDisp = document.getElementById('currentBalanceDisplay');
  
  if (!type) {
    banner.style.display = 'none';
    balDisp.textContent = '—';
    return;
  }
  
  const pol = LEAVE_POLICIES[type];
  if (pol) {
    banner.style.display = 'flex';
    txt.innerHTML = `<strong>${type} Policy:</strong> ${pol.description}`;
    
    if (type !== 'Unpaid') {
      const history = JSON.parse(localStorage.getItem(`emptrack_leaves_${currentUser.id}`) || '[]');
      let used = 0;
      history.forEach(r => { if(r.status!=='Rejected' && r.type===type) used+=parseFloat(r.days); });
      balDisp.textContent = Math.max(0, pol.maxDays - used) + ' Days';
    } else {
      balDisp.textContent = 'Unlimited';
    }
  }
};

window.toggleHalfDay = function() {
  const duration = document.getElementById('leaveDuration').value;
  const endDateGrp = document.getElementById('endDate').parentElement;
  const hdSec = document.getElementById('halfDaySection');
  
  if (duration === 'Half') {
    endDateGrp.style.display = 'none';
    hdSec.style.display = 'block';
    document.getElementById('endDate').value = document.getElementById('startDate').value;
  } else {
    endDateGrp.style.display = 'block';
    hdSec.style.display = 'none';
  }
  calculateDays();
};

window.updateCharCount = function() {
  const val = document.getElementById('leaveReason').value;
  document.getElementById('reasonCharCount').textContent = `${val.length}/200`;
};

function isWeekendOrHoliday(dateObj) {
  const day = dateObj.getDay();
  if (day === 0 || day === 6) return true; // Sun or Sat
  const dateStr = dateObj.toISOString().split('T')[0];
  return COMPANY_HOLIDAYS.some(h => h.date === dateStr);
}

function calculateDays() {
  const duration = document.getElementById('leaveDuration').value;
  const start = document.getElementById('startDate').value;
  let end = document.getElementById('endDate').value;
  
  if (duration === 'Half') end = start;
  if (!start || !end) { setCalcDays(0); return 0; }
  
  let d1 = new Date(start);
  let d2 = new Date(end);
  if (d2 < d1) { document.getElementById('calcDays').textContent = 'Invalid dates'; return 0; }
  
  let actualDays = 0;
  let current = new Date(d1);
  
  // Loop through days, exclude weekends/holidays
  while(current <= d2) {
    if (!isWeekendOrHoliday(current)) {
      actualDays++;
    }
    current.setDate(current.getDate() + 1);
  }
  
  if (duration === 'Half') actualDays = actualDays > 0 ? 0.5 : 0;
  
  setCalcDays(actualDays);
  return actualDays;
}

function setCalcDays(val) {
  const el = document.getElementById('calcDays');
  el.textContent = `${val} Day${val !== 1 ? 's' : ''}`;
  el.style.color = val === 0 ? 'var(--danger)' : 'var(--text-accent)';
}

function handleFileUpload(e) {
  const file = e.target.files[0];
  if(!file) return;
  
  if(file.size > 5 * 1024 * 1024) {
    showAlert('leaveAlert', 'File exceeds 5MB limit.', 'error');
    return;
  }
  
  currentFile = { name: file.name, type: file.type, size: file.size };
  const list = document.getElementById('fileList');
  list.innerHTML = `
    <div class="uploaded-file">
      <div><i class="fas fa-file-alt" style="color:var(--primary);margin-right:8px;"></i> ${file.name}</div>
      <button type="button" class="btn btn-sm btn-draft" style="border:none;color:var(--text-muted);width:auto;padding:4px;" onclick="removeFile()">
        <i class="fas fa-times"></i>
      </button>
    </div>
  `;
}

window.removeFile = function() {
  currentFile = null;
  document.getElementById('fileInput').value = '';
  document.getElementById('fileList').innerHTML = '';
};

// ─── Draft Functionality ───────────────────────────────────────────────────
window.saveDraft = function() {
  const draft = {
    type: document.getElementById('leaveType').value,
    duration: document.getElementById('leaveDuration').value,
    start: document.getElementById('startDate').value,
    end: document.getElementById('endDate').value,
    halfType: document.getElementById('halfDayType').value,
    reason: document.getElementById('leaveReason').value
  };
  localStorage.setItem(`emptrack_leave_draft_${currentUser.id}`, JSON.stringify(draft));
  document.getElementById('draftBadge').style.display = 'inline-flex';
  setTimeout(() => document.getElementById('draftBadge').style.display = 'none', 3000);
};

function loadDraft() {
  const stored = localStorage.getItem(`emptrack_leave_draft_${currentUser.id}`);
  if (stored) {
    try {
      const d = JSON.parse(stored);
      if(d.type) document.getElementById('leaveType').value = d.type;
      if(d.duration) { document.getElementById('leaveDuration').value = d.duration; toggleHalfDay(); }
      if(d.start) document.getElementById('startDate').value = d.start;
      if(d.end) document.getElementById('endDate').value = d.end;
      if(d.halfType) document.getElementById('halfDayType').value = d.halfType;
      if(d.reason) { document.getElementById('leaveReason').value = d.reason; updateCharCount(); }
      handleLeaveTypeChange();
      document.getElementById('draftBadge').style.display = 'inline-flex';
    } catch(e) {}
  }
}

// ─── Submission Workflow ───────────────────────────────────────────────────
function submitLeaveRequest() {
  const type = document.getElementById('leaveType').value;
  const reason = document.getElementById('leaveReason').value.trim();
  const calcDays = calculateDays();
  
  if (calcDays <= 0) {
    showAlert('leaveAlert', 'Selected date range contains 0 working days.', 'error');
    return;
  }
  
  if (reason.length < 10) {
    showAlert('leaveAlert', 'Please provide a more detailed reason (min 10 chars).', 'error');
    return;
  }

  // Policy validation
  const pol = LEAVE_POLICIES[type] || LEAVE_POLICIES['Unpaid'];
  
  // 1. Balance check
  const history = JSON.parse(localStorage.getItem(`emptrack_leaves_${currentUser.id}`) || '[]');
  let used = 0;
  history.forEach(r => { if(r.status!=='Rejected' && r.type===type) used+=parseFloat(r.days); });
  if (type !== 'Unpaid' && (used + calcDays) > pol.maxDays) {
    showAlert('leaveAlert', `Insufficient balance. Request exceeds max allowed ${pol.maxDays} days for ${type} leave.`, 'error');
    return;
  }

  // 2. Doc requirement check
  if (calcDays > pol.requireDocThreshold && !currentFile) {
    showAlert('leaveAlert', `Supporting documentation is mandatory for ${type} leave exceeding ${pol.requireDocThreshold} days.`, 'error');
    return;
  }

  // 3. Notice period check
  const start = new Date(document.getElementById('startDate').value);
  const diffDays = Math.ceil((start - new Date()) / (1000 * 60 * 60 * 24));
  if (diffDays < pol.minNoticeDays) {
    showAlert('leaveAlert', `Policy violation: ${type} leave requires minimum ${pol.minNoticeDays} days notice.`, 'warning');
    // We allow submission but mark as warning/escalated in audit trail
  }

  // Process submission
  const btn = document.getElementById('submitLeaveBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner spin"></i> Submitting...';

  setTimeout(() => {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-paper-plane"></i> Submit';
    
    // Auto-approval logic for 1-day sick leave
    let finalStatus = 'Pending L1'; // L1 = Manager, L2 = HR
    if (type === 'Sick' && calcDays <= 1) {
      finalStatus = 'Approved';
    }

    const newRequest = {
      id: 'LV-' + Math.floor(1000 + Math.random() * 9000),
      userId: currentUser.id,
      name: currentUser.name,
      type: type,
      durationLabel: document.getElementById('leaveDuration').value === 'Half' ? 'Half Day' : `${document.getElementById('startDate').value} to ${document.getElementById('endDate').value}`,
      start: document.getElementById('startDate').value,
      end: document.getElementById('leaveDuration').value === 'Half' ? document.getElementById('startDate').value : document.getElementById('endDate').value,
      appliedOn: new Date().toISOString(),
      days: calcDays,
      reason: reason,
      hasAttachment: !!currentFile,
      status: finalStatus,
      auditTrail: [
        { time: new Date().toISOString(), actor: currentUser.name, action: 'Submitted request', comment: '', state: 'done' }
      ]
    };

    if (finalStatus === 'Approved') {
      newRequest.auditTrail.push({ time: new Date().toISOString(), actor: 'System Auto-Approve', action: 'Met auto-approval criteria (<2 days Sick leave).', comment: '', state: 'done' });
    }

    // Save to local storage representing DB
    history.unshift(newRequest);
    localStorage.setItem(`emptrack_leaves_${currentUser.id}`, JSON.stringify(history));
    
    // Also save to global list for Manager/HR
    const globalQ = JSON.parse(localStorage.getItem('emptrack_global_leaves') || '[]');
    globalQ.unshift(newRequest);
    localStorage.setItem('emptrack_global_leaves', JSON.stringify(globalQ));

    // Clear Draft
    localStorage.removeItem(`emptrack_leave_draft_${currentUser.id}`);
    
    // Notifications trigger (Epic 5)
    if(window.sendNotification) {
      if(finalStatus === 'Approved') {
        window.sendNotification(currentUser.id, 'Leave Auto-Approved', `Your ${type} leave request for ${calcDays} day(s) was automatically approved.`, 'success', 'leaves.html');
      } else {
        // Broadcasts to all Managers dynamically via global inbox arrays
        window.sendNotification('All', 'Action Required: Pending Request', `New ${type} leave request from ${currentUser.name} requires approval.`, 'alert', 'leave-approvals.html');
      }
    }
    
    showAlert('leaveAlert', finalStatus === 'Approved' ? 'Leave auto-approved successfully!' : 'Leave request submitted to workflow successfully.', 'success');
    
    // Reset Form
    document.getElementById('applyLeaveForm').reset();
    document.getElementById('leaveType').value = '';
    handleLeaveTypeChange();
    removeFile();
    updateCharCount();
    
    const todayStr = new Date().toISOString().split('T')[0];
    document.getElementById('startDate').value = todayStr;
    document.getElementById('endDate').value = todayStr;
    calculateDays();
    
    renderLeaveHistory();
    renderLeaveBalances();
  }, 1200);
}

// ─── History & Details ─────────────────────────────────────────────────────
window.renderLeaveHistory = function() {
  const tbody = document.getElementById('leaveHistoryBody');
  if (!tbody) return;

  const history = JSON.parse(localStorage.getItem(`emptrack_leaves_${currentUser.id}`) || '[]');
  
  if (history.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">No leave history found.</td></tr>';
    return;
  }

  tbody.innerHTML = history.map(lv => {
    let stClass = 'pending';
    if (lv.status === 'Approved') stClass = 'approved';
    if (lv.status === 'Rejected') stClass = 'rejected';
    
    // Check if it's pending L1 vs L2
    let displayStatus = lv.status;
    if (displayStatus.includes('Pending L')) displayStatus = 'Under Review';

    let typeColor = '';
    if (lv.type === 'Annual') typeColor = 'color:#818cf8;';
    if (lv.type === 'Sick') typeColor = 'color:#34d399;';
    if (lv.type === 'Casual') typeColor = 'color:#fbbf24;';
    if (lv.type === 'Unpaid') typeColor = 'color:#f87171;';

    const dateStr = new Date(lv.appliedOn).toLocaleDateString('en-IN', {day:'2-digit', month:'short', year:'numeric'});

    return `
      <tr style="cursor:pointer;" onclick="viewLeaveDetails('${lv.id}')">
        <td style="font-weight:600;${typeColor}">${lv.type}</td>
        <td style="font-family:monospace;font-size:0.85rem;color:var(--text-secondary);">${lv.durationLabel}</td>
        <td>${dateStr}</td>
        <td style="font-weight:600;">${lv.days}</td>
        <td><span style="font-size:0.8rem;color:var(--text-muted);max-width:200px;display:inline-block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${lv.reason}</span></td>
        <td><span class="status-badge ${stClass}">${displayStatus}</span></td>
      </tr>
    `;
  }).join('');
};

window.viewLeaveDetails = function(id) {
  const history = JSON.parse(localStorage.getItem(`emptrack_leaves_${currentUser.id}`) || '[]');
  const req = history.find(r => r.id === id);
  if (!req) return;

  const body = document.getElementById('leaveDetailBody');
  
  const tlHtml = req.auditTrail.map((log, i) => {
    const isLast = i === req.auditTrail.length -1;
    let st = log.state;
    if (req.status.includes('Pending') && isLast) st = 'pending';
    const tStr = new Date(log.time).toLocaleString('en-IN', {day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'});
    return `
      <div class="timeline-item ${st}">
        <div style="font-weight:600;">${log.action} <span style="font-weight:normal;color:var(--text-muted);font-size:0.8rem;">by ${log.actor}</span></div>
        ${log.comment ? `<div style="font-style:italic;color:var(--text-secondary);font-size:0.8rem;margin-top:4px;">"${log.comment}"</div>` : ''}
        <div class="tl-time">${tStr}</div>
      </div>
    `;
  }).join('');

  let attachBadge = req.hasAttachment ? `<div style="margin-top:10px;font-size:0.8rem;color:var(--text-muted);"><i class="fas fa-paperclip"></i> 1 Document attached</div>` : '';

  body.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:20px;padding-bottom:16px;border-bottom:1px solid var(--border);">
      <div>
        <div style="font-size:1.2rem;font-weight:700;">${req.type} Leave</div>
        <div style="font-size:0.85rem;color:var(--text-muted);">${req.id} • ${req.days} Day(s)</div>
      </div>
      <div><span class="status-badge ${req.status.includes('Pending')?'pending':req.status==='Approved'?'approved':'rejected'}">${req.status.includes('Pending')?'Reviewing':req.status}</span></div>
    </div>
    
    <div style="margin-bottom:20px;">
      <div style="font-size:0.8rem;color:var(--text-muted);text-transform:uppercase;margin-bottom:4px;font-weight:700;">Reason for Leave</div>
      <div style="background:var(--bg-input);padding:12px;border-radius:var(--radius-md);color:var(--text-secondary);font-size:0.9rem;">
        "${req.reason}"
      </div>
      ${attachBadge}
    </div>

    <div>
      <div style="font-size:0.8rem;color:var(--text-muted);text-transform:uppercase;margin-bottom:10px;font-weight:700;">Workflow Status</div>
      <div class="timeline">
        ${tlHtml}
      </div>
    </div>
  `;
  openModal('leaveDetailModal');
};

window.exportMyLeaves = function() {
  const history = JSON.parse(localStorage.getItem(`emptrack_leaves_${currentUser.id}`) || '[]');
  let csv = 'ID,Type,Duration,Days,Applied On,Status,Reason\n';
  history.forEach(d => {
    csv += `"${d.id}","${d.type}","${d.durationLabel}","${d.days}","${new Date(d.appliedOn).toLocaleDateString('en-IN')}","${d.status}","${d.reason.replace(/"/g, '""')}"\n`;
  });
  const blob = new Blob([csv],{type:'text/csv'});
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href=url; a.download='My_Leave_History.csv'; a.click();
  URL.revokeObjectURL(url);
};

function showAlert(containerId, message, type='info') {
  if (typeof Swal !== 'undefined') {
    return Swal.fire({
      icon: type === 'error' ? 'error' : type === 'success' ? 'success' : 'warning',
      text: message,
      background: 'var(--bg-card)',
      color: 'var(--text-primary)',
      confirmButtonColor: 'var(--primary)',
      timer: type === 'success' ? 2500 : undefined,
      showConfirmButton: type !== 'success'
    });
  }
  const ct = document.getElementById(containerId);
  if (!ct) return;
  const icon = type==='success'?'circle-check':type==='error'?'circle-exclamation':'triangle-exclamation';
  ct.innerHTML = `<div class="alert alert-${type==='success'?'success':type==='error'?'error':'warning'}" style="margin-bottom:16px;">
    <i class="fas fa-${icon}"></i>${message}</div>`;
  ct.style.display = 'flex';
}
