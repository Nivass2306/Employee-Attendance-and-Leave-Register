/**
 * EmpTrack - Administrator Communications & Announcements logic JS (Epic 5)
 */

let currentUser = null;

document.addEventListener('DOMContentLoaded', () => {
  currentUser = requireRole(['admin']);
  if (!currentUser) return;

  initSessionWatcher();
  renderSidebar(currentUser);
  renderTopbar(currentUser);
  
  initAnnouncements();
});

function initAnnouncements() {
  document.getElementById('ancForm').addEventListener('submit', (e) => {
    e.preventDefault();
    dispatchAnnouncement();
  });
  
  // Basic Character count watcher
  const tId = document.getElementById('ancTitle');
  tId.addEventListener('input', () => {
     document.getElementById('titleChars').textContent = tId.value.length;
  });
  
  renderBroadcastHistory();
  setInterval(renderBroadcastHistory, 5000); // Polling for live-receipts!
}

function dispatchAnnouncement() {
  const t = document.getElementById('ancTitle').value.trim();
  const b = document.getElementById('ancBody').value.trim();
  const dept = document.getElementById('ancDept').value;
  const pri = document.getElementById('ancPriority').value;
  
  if(!t || !b) {
    showAlert('Failed to dispatch. Title and Message bodies are strictly required fields.', 'error');
    return;
  }
  
  // Utilise the globally bound broadcast object engine found implicitly via `dashboard.js`
  window.broadcastAnnouncement(dept, t, b, pri);
  
  // Clear forms
  document.getElementById('ancForm').reset();
  document.getElementById('titleChars').textContent = 0;
  
  showAlert('Corporate Broadcast Announcement sent directly to target systems.', 'success');
  renderBroadcastHistory(); // Immediate reload UI queue
}

function renderBroadcastHistory() {
  const container = document.getElementById('readReceiptList');
  if(!container) return;
  
  const ancs = JSON.parse(localStorage.getItem('emptrack_announcements') || '[]');
  
  if(ancs.length === 0) {
    container.innerHTML = '<div style="background:var(--bg-input);border-radius:var(--radius-md);height:150px;display:flex;align-items:center;justify-content:center;color:var(--text-muted);font-size:0.85rem;"><i class="fas fa-satellite-dish" style="margin-right:8px;opacity:0.3;"></i> No historical transmissions.</div>';
    return;
  }
  
  container.innerHTML = ancs.map(a => {
    const dStr = new Date(a.timestamp).toLocaleString('en-IN', {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
    
    // Extrapolate targeted audience metrics
    const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
    let targetUniverseCount = users.filter(u => u.status === 'active').length;
    
    if(a.deptId !== 'All') {
      targetUniverseCount = users.filter(u => u.status === 'active' && u.department === a.deptId).length;
    }
    
    // Simulate target limits if local users array is empty (e.g., standard mock behavior)
    if(targetUniverseCount === 0) targetUniverseCount = 8; 
    
    const readCount = a.readBy ? a.readBy.length : 0;
    const progressLimit = Math.min(100, Math.round((readCount / targetUniverseCount) * 100));
    
    const priColor = a.priority === 'high' ? '#ef4444' : '#10b981';
    
    return `
      <div style="border-bottom:1px solid var(--border);padding:14px 0;">
         <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <div style="font-weight:600;font-size:0.85rem;color:var(--text-primary);max-width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${a.title}">${a.title}</div>
            <div style="font-size:0.65rem;border:1px solid ${priColor};color:${priColor};padding:2px 4px;border-radius:4px;text-transform:uppercase;">${a.deptId}</div>
         </div>
         <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:12px;">${dStr}</div>
         
         <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;font-size:0.75rem;">
            <span>Acknowledge Ratio</span>
            <span style="font-weight:600;">${readCount} / ${targetUniverseCount}</span>
         </div>
         <div style="height:4px;background:rgba(255,255,255,0.05);border-radius:2px;overflow:hidden;">
            <div style="height:100%;width:${progressLimit}%;background:${priColor};transition:width 1s;"></div>
         </div>
      </div>
    `;
  }).join('');
}

function showAlert(msg, type='info') {
  const ct = document.getElementById('alertContainer');
  if(!ct) return;
  const ic = type==='success'?'check':type==='warning'?'triangle-exclamation':'info-circle';
  ct.innerHTML = `<div class="alert alert-\${type}"><i class="fas fa-\${ic}"></i> \${msg}</div>`;
  ct.style.display = 'block';
  setTimeout(() => ct.style.display='none', 4500);
}
