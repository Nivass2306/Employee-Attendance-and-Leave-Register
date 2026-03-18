/**
 * EmpTrack - Administration Settings Controller (Epic 4)
 */

let currentUser = null;

document.addEventListener('DOMContentLoaded', () => {
  currentUser = requireRole(['admin']);
  if (!currentUser) return;

  initSessionWatcher();
  renderSidebar(currentUser);
  renderTopbar(currentUser);

  loadSettingsConfig();
  renderAuditLogs();
});

window.switchSettingTab = function(tabId, btn) {
  document.querySelectorAll('.sn-item').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-pane').forEach(p => p.style.display = 'none');
  
  btn.classList.add('active');
  document.getElementById(`tab-${tabId}`).style.display = 'block';
};

// ─── Attendance Configurations ─────────────────────────────────────────────
function loadSettingsConfig() {
  // Configs are tied to Epic 2 defaults but overrideable
  const attConfig = JSON.parse(localStorage.getItem('emptrack_att_config')) || {
    officeStartTime: '09:00',
    gracePeriodMins: 15,
    halfDayCutoff: '13:00'
  };

  document.getElementById('setStartTime').value = attConfig.officeStartTime;
  document.getElementById('setEndTime').value = attConfig.officeEndTime || '18:00';
  document.getElementById('setGracePeriod').value = attConfig.gracePeriodMins;
  document.getElementById('setHalfDay').value = attConfig.halfDayCutoff;
  
  // Workflow hierarchy defaults
  const wfConfig = JSON.parse(localStorage.getItem('emptrack_wf_config')) || {
    l1MaxDays: "5", slaHrs: "48", sickSkipL1: true 
  };
  
  document.getElementById('setL1Days').value = wfConfig.l1MaxDays;
  document.getElementById('setSlaHrs').value = wfConfig.slaHrs;
  document.getElementById('setSickSkip').checked = wfConfig.sickSkipL1;
  
  const lastBk = localStorage.getItem('emptrack_last_backup_date');
  if(lastBk) document.getElementById('lastBackupDate').textContent = new Date(lastBk).toLocaleString('en-IN');
}

window.saveConfig = function(section) {
  if (section === 'attendance') {
    const config = {
      officeStartTime: document.getElementById('setStartTime').value,
      officeEndTime: document.getElementById('setEndTime').value,
      gracePeriodMins: parseInt(document.getElementById('setGracePeriod').value),
      halfDayCutoff: document.getElementById('setHalfDay').value,
      wkSat: document.getElementById('wkSat').checked,
      wkSun: document.getElementById('wkSun').checked,
      requireGeo: document.getElementById('setGeo').checked
    };
    localStorage.setItem('emptrack_att_config', JSON.stringify(config));
    window.logAdminAudit('Configuration Mutated', `Updated core Attendance tracking algorithms.`);
    showAlert('Attendance & Time Tracking rules saved globally.', 'success');

  } else if (section === 'workflow') {
    const config = {
      l1MaxDays: document.getElementById('setL1Days').value,
      slaHrs: document.getElementById('setSlaHrs').value,
      sickSkipL1: document.getElementById('setSickSkip').checked
    };
    localStorage.setItem('emptrack_wf_config', JSON.stringify(config));
    window.logAdminAudit('Workflow Hierarchy Updated', `Altered L1 Approval depth to ${config.l1MaxDays} days. SLA set to ${config.slaHrs} hrs.`);
    showAlert('Approval Matrix configurations synchronized.', 'success');
  }
};

// ─── Audit Logging Viewer ──────────────────────────────────────────────────
function renderAuditLogs() {
  const logDiv = document.getElementById('auditLogContainer');
  if(!logDiv) return;
  
  const logs = JSON.parse(localStorage.getItem('emptrack_admin_audit') || '[]');
  
  if(logs.length === 0) {
    logDiv.innerHTML = `<div style="padding:16px;text-align:center;color:var(--text-muted);font-style:italic;">No auditable events recorded yet.</div>`;
    return;
  }
  
  logDiv.innerHTML = logs.map(l => {
    const d = new Date(l.time).toLocaleString('en-IN', {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});
    return `
      <div class="audit-log-item">
        <div style="flex:1;">
          <div style="font-weight:600;color:var(--primary);">${l.action}</div>
          <div style="font-size:0.8rem;color:var(--text-muted);margin-top:2px;">${l.details}</div>
        </div>
        <div style="text-align:right;">
          <div style="font-family:monospace;color:var(--text-secondary);">${l.actor}</div>
          <div style="font-size:0.75rem;color:var(--text-muted);">${d}</div>
        </div>
      </div>
    `;
  }).join('');
}

window.exportAuditLog = function() {
  const logs = JSON.parse(localStorage.getItem('emptrack_admin_audit') || '[]');
  let csv = 'Timestamp,Actor,Action,Details\n';
  logs.forEach(l => {
    let t = new Date(l.time).toISOString();
    let d = l.details.replace(/"/g, '""');
    csv += `"${t}","${l.actor}","${l.action}","${d}"\n`;
  });
  const blob = new Blob([csv],{type:'text/csv'});
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href=url; a.download='EmpTrack_Security_Audit.csv'; a.click();
  URL.revokeObjectURL(url);
};

// Exposed for other modules
window.logAdminAudit = function(action, detail) {
  const log = JSON.parse(localStorage.getItem('emptrack_admin_audit') || '[]');
  log.unshift({
    time: new Date().toISOString(), actor: currentUser.employeeId,
    action: action, details: detail
  });
  // Maintain top 500 max
  if(log.length > 500) log.pop();
  
  localStorage.setItem('emptrack_admin_audit', JSON.stringify(log));
  renderAuditLogs(); // auto-refresh if looking at it
};

// ─── Database Backup & Restore ─────────────────────────────────────────────
window.createBackup = function() {
  let dbSnap = {};
  for(let i=0; i<localStorage.length; i++) {
    const key = localStorage.key(i);
    if(key.startsWith('emptrack_')) {
      dbSnap[key] = localStorage.getItem(key);
    }
  }
  
  const blob = new Blob([JSON.stringify(dbSnap, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `EmpTrack_DB_Backup_${new Date().toISOString().split('T')[0]}.json`;
  a.click();
  URL.revokeObjectURL(url);
  
  const ts = new Date().toISOString();
  localStorage.setItem('emptrack_last_backup_date', ts);
  document.getElementById('lastBackupDate').textContent = new Date(ts).toLocaleString('en-IN');
  window.logAdminAudit('Database Export Executed', 'Generated JSON snapshot of properties.');
  showAlert('Database Snapshot created and downloaded successfully.', 'success');
};

window.executeRestore = function() {
  const fileInput = document.getElementById('restoreFile');
  const file = fileInput.files[0];
  if(!file) {
    showAlert('Please select a valid EmpTrack JSON backup file to overwrite.', 'error');
    return;
  }
  
  if(!confirm("CRITICAL WARNING: This will immediately delete ALL current internal states and overwrite them. Are you completely sure?")) return;
  
  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const dbSnap = JSON.parse(e.target.result);
      let validKeysFound = 0;
      
      // Wipe only emptrack keys first
      const keysToClear = [];
      for(let i=0; i<localStorage.length; i++) {
        const k = localStorage.key(i);
        if(k.startsWith('emptrack_')) keysToClear.push(k);
      }
      keysToClear.forEach(k => localStorage.removeItem(k));
      
      // Populate new
      Object.keys(dbSnap).forEach(k => {
        if(k.startsWith('emptrack_')) {
          localStorage.setItem(k, dbSnap[k]);
          validKeysFound++;
        }
      });
      
      if(validKeysFound > 0) {
        window.logAdminAudit('Database Overwrite', `Restored ${validKeysFound} data arrays from backup file.`);
        showAlert(`Database fully restored (${validKeysFound} registries). Rebooting portal in 3s...`, 'success');
        setTimeout(() => window.location.reload(), 3000);
      } else {
         showAlert('The supplied JSON file was invalid or contained no EmpTrack data segments.', 'error');
         window.location.reload();
      }
    } catch(err) {
      showAlert('JSON Parsing Error. File is corrupted or strictly incorrectly formatted.', 'error');
    }
  };
  reader.readAsText(file);
};

function showAlert(msg, type='info') {
  const ct = document.getElementById('alertContainer');
  if(!ct) return;
  ct.innerHTML = `<div class="alert alert-${type}"><i class="fas fa-info-circle"></i> ${msg}</div>`;
  ct.style.display = 'block';
  setTimeout(() => ct.style.display='none', 5000);
}
