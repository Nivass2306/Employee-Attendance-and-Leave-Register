/**
 * EmpTrack - Analytics Hub & Custom Reports Controller (Epic 4)
 */

let currentUser = null;

document.addEventListener('DOMContentLoaded', () => {
  currentUser = requireRole(['admin']);
  if (!currentUser) return;

  initSessionWatcher();
  renderSidebar(currentUser);
  renderTopbar(currentUser);
});

window.switchTab = function(tabId, btn) {
  document.querySelectorAll('.page-tab').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-pane').forEach(p => p.style.display = 'none');
  
  btn.classList.add('active');
  document.getElementById(`tab-${tabId}`).style.display = 'block';
};

// ─── Custom Report Builder ───────────────────────────────────────────────
window.generateCustomReport = function() {
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  
  // Toggled metadata points
  const chx = document.querySelectorAll('.field-checkbox input[type="checkbox"]:checked');
  const headers = [];
  const props = [];
  
  chx.forEach(chk => {
    headers.push(chk.parentElement.textContent.trim());
    props.push(chk.value);
  });
  
  if(headers.length === 0) {
    showAlert('Please select at least one data dimension for export.', 'warning');
    return;
  }
  
  const format = document.getElementById('exportFormat').value; // csv or json
  const reportData = [];
  
  // Loop data set & synthesize row matrix
  users.forEach(u => {
    const row = {};
    props.forEach((p, idx) => {
      // Direct prop mapping
      if(p==='employeeId') row[headers[idx]] = u.employeeId;
      else if(p==='name') row[headers[idx]] = u.firstName + ' ' + u.lastName;
      else if(p==='department') row[headers[idx]] = u.department || 'Unassigned';
      else if(p==='status') row[headers[idx]] = u.status || 'active';
      // Simulated analytical props (would be queries in heavy DB)
      else if(p==='attPercent') row[headers[idx]] = String(Math.floor(Math.random() * 15) + 85) + '%';
      else if(p==='presentDays') row[headers[idx]] = Math.floor(Math.random() * 5) + 20;
      else if(p==='lateCount') row[headers[idx]] = Math.floor(Math.random() * 4);
      else if(p==='avgPunchIn') row[headers[idx]] = `0${Math.floor(Math.random()*2)+8}:${Math.floor(Math.random()*50).toString().padStart(2,'0')} AM`;
      else if(p==='leaveTaken') row[headers[idx]] = Math.floor(Math.random()*6);
      else if(p==='annBal') row[headers[idx]] = Math.floor(Math.random() * 10) + 10;
    });
    reportData.push(row);
  });
  
  if (format === 'csv') {
    let csvStr = headers.map(h => `"${h}"`).join(',') + '\n';
    reportData.forEach(r => {
      csvStr += Object.values(r).map(v => `"${v}"`).join(',') + '\n';
    });
    triggerDownload(csvStr, 'text/csv', `EmpTrack_CustomReport_${Date.now()}.csv`);
  } else {
    // JSON
    const jsonStr = JSON.stringify(reportData, null, 2);
    triggerDownload(jsonStr, 'application/json', `EmpTrack_CustomReport_${Date.now()}.json`);
  }
  
  logAdminAudit('Custom Report Generated', `Compiled data with ${headers.length} dimensions into ${format.toUpperCase()} format.`);
};

// ─── Helpers ───────────────────────────────────────────────────────────────
function triggerDownload(content, mime, filename) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  showAlert(`Custom Dataset mapping to ${filename} dispatched.`, 'success');
}

window.logAdminAudit = function(action, detail) {
  const log = JSON.parse(localStorage.getItem('emptrack_admin_audit') || '[]');
  log.unshift({
    time: new Date().toISOString(), actor: currentUser.employeeId, action: action, details: detail
  });
  if(log.length > 500) log.pop();
  localStorage.setItem('emptrack_admin_audit', JSON.stringify(log));
};

window.showAlert = function(msg, type='info') {
  const ct = document.getElementById('alertContainer');
  if(!ct) return;
  const ic = type==='success'?'check':type==='warning'?'triangle-exclamation':'info-circle';
  ct.innerHTML = `<div class="alert alert-${type}"><i class="fas fa-${ic}"></i> ${msg}</div>`;
  ct.style.display = 'block';
  setTimeout(() => ct.style.display='none', 4500);
}
