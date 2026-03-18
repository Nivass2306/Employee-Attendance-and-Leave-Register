/**
 * EmpTrack - Leave Configurations Administration Controller (Epic 4)
 */

let currentUser = null;

// Default seeds if none found in storage
const DEF_POLICIES = {
  Annual: { maxDays: 20, minNoticeDays: 7, requireDocThreshold: 999, description: 'Requires 7 days notice.' },
  Sick:   { maxDays: 12, minNoticeDays: 0, requireDocThreshold: 3, description: 'Medical certificate > 2 Days.' },
  Casual: { maxDays: 8, minNoticeDays: 0, requireDocThreshold: 999, description: 'Max 3 consecutive days.' },
  Compensatory: { maxDays: 10, minNoticeDays: 2, requireDocThreshold: 999, description: 'Given against extra days worked.' },
  Maternity_Paternity: { maxDays: 182, minNoticeDays: 30, requireDocThreshold: 1, description: 'Requires medical documentation.' },
  Unpaid: { maxDays: 365, minNoticeDays: 0, requireDocThreshold: 999, description: 'Loss of pay leave.' }
};

const DEF_HOLS = [
  { date: '2026-01-01', name: 'New Year Day' },
  { date: '2026-01-26', name: 'Republic Day' },
  { date: '2026-05-01', name: 'Labor Day' },
  { date: '2026-08-15', name: 'Independence Day' },
  { date: '2026-10-02', name: 'Gandhi Jayanti' },
  { date: '2026-12-25', name: 'Christmas Day' },
];

document.addEventListener('DOMContentLoaded', () => {
  currentUser = requireRole(['admin']);
  if (!currentUser) return;

  initSessionWatcher();
  renderSidebar(currentUser);
  renderTopbar(currentUser);

  initLeaveAdmin();
});

window.switchTab = function(tabId, btn) {
  document.querySelectorAll('.page-tab').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-pane').forEach(p => p.style.display = 'none');
  
  btn.classList.add('active');
  document.getElementById(`tab-${tabId}`).style.display = 'block';
};

// ─── INIT & LOADING ────────────────────────────────────────────────────────
function initLeaveAdmin() {
  loadPolicies();
  loadHolidays();
  loadFiscal();
}

function loadPolicies() {
  const policies = JSON.parse(localStorage.getItem('emptrack_leave_policies')) || DEF_POLICIES;
  const form = document.getElementById('policiesForm');
  if(!form) return;
  
  let html = '';
  Object.keys(policies).forEach(type => {
    const pol = policies[type];
    const isUnpaid = type === 'Unpaid';
    
    html += `
      <div class="policy-box" data-type="${type}">
        <div class="pb-header">
          <div style="font-weight:700; font-size:1.05rem; color:var(--text-primary);"><i class="fas fa-layer-group" style="color:var(--primary);margin-right:8px;"></i>${type.replace('_','/')}</div>
          <div class="switch-container">
            <label class="switch"><input type="checkbox" checked ${isUnpaid?'disabled':''}><span class="slider"></span></label>
          </div>
        </div>
        <div class="pb-grid">
          <div class="form-group" style="margin:0;">
            <label class="form-label">Max Yearly Allotment (Days)</label>
            <input type="number" class="form-input" name="${type}_max" value="${pol.maxDays}" ${isUnpaid?'readonly':''} style="padding:6px 10px;font-size:0.85rem;">
          </div>
          <div class="form-group" style="margin:0;">
            <label class="form-label">Min Notice Window (Days)</label>
            <input type="number" class="form-input" name="${type}_notice" value="${pol.minNoticeDays}" style="padding:6px 10px;font-size:0.85rem;">
          </div>
          <div class="form-group" style="margin:0;">
            <label class="form-label">Attach threshold > X days</label>
            <input type="number" class="form-input" name="${type}_doc" value="${pol.requireDocThreshold}" style="padding:6px 10px;font-size:0.85rem;">
          </div>
        </div>
        <div style="margin-top:10px;">
          <input type="text" class="form-input" name="${type}_desc" value="${pol.description}" placeholder="Policy description rendered to employees..." style="padding:6px 10px;font-size:0.8rem;background:rgba(255,255,255,0.02);">
        </div>
      </div>
    `;
  });
  
  form.innerHTML = html;
}

window.savePolicies = function() {
  const policies = JSON.parse(localStorage.getItem('emptrack_leave_policies')) || DEF_POLICIES;
  const form = document.getElementById('policiesForm');
  
  Object.keys(policies).forEach(type => {
    const max = form.querySelector(`input[name="${type}_max"]`).value;
    const notice = form.querySelector(`input[name="${type}_notice"]`).value;
    const doc = form.querySelector(`input[name="${type}_doc"]`).value;
    const desc = form.querySelector(`input[name="${type}_desc"]`).value;
    
    policies[type].maxDays = parseInt(max) || 0;
    policies[type].minNoticeDays = parseInt(notice) || 0;
    policies[type].requireDocThreshold = parseInt(doc) || 999;
    policies[type].description = desc;
  });
  
  localStorage.setItem('emptrack_leave_policies', JSON.stringify(policies));
  window.logAuditIfAvailable('Leave Policies Configured', `Max allotments, notices and thresholds adjusted.`);
  showAlert('Global Policy Matrix updated successfully.', 'success');
};


// ─── HOLIDAYS ──────────────────────────────────────────────────────────────
function getHolidays() {
  return JSON.parse(localStorage.getItem('emptrack_holidays')) || DEF_HOLS;
}

function loadHolidays() {
  const hols = getHolidays().sort((a,b) => new Date(a.date) - new Date(b.date));
  const c = document.getElementById('holidayListContainer');
  if(!c) return;
  
  c.innerHTML = hols.map((h, i) => {
    let dStr = new Date(h.date).toLocaleDateString('en-IN', {weekday:'short', month:'short', day:'2-digit', year:'numeric'});
    return `
      <div class="holiday-row">
        <div>
          <div style="font-weight:600;font-size:0.9rem;">${h.name}</div>
          <div style="font-size:0.75rem;color:var(--text-muted);"><i class="far fa-calendar"></i> ${dStr}</div>
        </div>
        <button class="btn btn-sm" style="background:rgba(239,68,68,0.1);color:#ef4444;border:none;" onclick="removeHoliday(${i})" title="Remove">
          <i class="fas fa-trash"></i>
        </button>
      </div>
    `;
  }).join('');
}

window.addHoliday = function() {
  const name = document.getElementById('newHolName').value.trim();
  const date = document.getElementById('newHolDate').value;
  
  if(!name || !date) {
    showAlert('Please provide both holiday name and valid date.', 'error');
    return;
  }
  
  const hols = getHolidays();
  hols.push({ name, date });
  localStorage.setItem('emptrack_holidays', JSON.stringify(hols));
  
  document.getElementById('newHolName').value = '';
  document.getElementById('newHolDate').value = '';
  
  window.logAuditIfAvailable('Holiday Appended', `Added ${name} on ${date}.`);
  loadHolidays();
  showAlert('Holiday injected into the corporate calendar array.', 'success');
};

window.removeHoliday = function(idx) {
  const hols = getHolidays().sort((a,b) => new Date(a.date) - new Date(b.date));
  const removed = hols.splice(idx, 1);
  localStorage.setItem('emptrack_holidays', JSON.stringify(hols));
  window.logAuditIfAvailable('Holiday Removed', `Removed ${removed[0].name}.`);
  loadHolidays();
};


// ─── FISCAL ────────────────────────────────────────────────────────────────
function loadFiscal() {
  const fis = JSON.parse(localStorage.getItem('emptrack_fiscal_config')) || {
    period: 'calendar', target: 'none', maxCarry: 5, engine: 'frontload'
  };
  
  document.getElementById('fyPeriod').value = fis.period;
  document.getElementById('cfTarget').value = fis.target;
  document.getElementById('cfMax').value = fis.maxCarry;
  document.querySelector(`input[name="accEngine"][value="${fis.engine}"]`).checked = true;
}

window.saveFiscalConfig = function() {
  const fis = {
    period: document.getElementById('fyPeriod').value,
    target: document.getElementById('cfTarget').value,
    maxCarry: parseInt(document.getElementById('cfMax').value) || 0,
    engine: document.querySelector('input[name="accEngine"]:checked').value
  };
  localStorage.setItem('emptrack_fiscal_config', JSON.stringify(fis));
  window.logAuditIfAvailable('Fiscal Properties Rewritten', `Set to ${fis.period}. Accrual mechanism: ${fis.engine}. Rollover Limit: ${fis.maxCarry}.`);
  showAlert('Accrual algorithms and carry-forward protocols saved.', 'success');
};


// ─── UTILS ─────────────────────────────────────────────────────────────────
window.logAuditIfAvailable = function(act, det) {
  const log = JSON.parse(localStorage.getItem('emptrack_admin_audit') || '[]');
  log.unshift({
    time: new Date().toISOString(), actor: currentUser.employeeId, action: act, details: det
  });
  if(log.length > 500) log.pop();
  localStorage.setItem('emptrack_admin_audit', JSON.stringify(log));
};

function showAlert(msg, type='info') {
  const ct = document.getElementById('alertContainer');
  if(!ct) return;
  ct.innerHTML = `<div class="alert alert-${type}"><i class="fas fa-info-circle"></i> ${msg}</div>`;
  ct.style.display = 'block';
  setTimeout(() => ct.style.display='none', 4000);
}
