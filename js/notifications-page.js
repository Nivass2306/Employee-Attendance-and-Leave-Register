/**
 * EmpTrack - Notification Center UI Loader (Epic 5)
 */

let currentUser = null;

document.addEventListener('DOMContentLoaded', () => {
  currentUser = requireAuth();
  if(!currentUser) return;

  initSessionWatcher();
  renderSidebar(currentUser);
  renderTopbar(currentUser);
  
  // Set intervals to sync with the background 'engine' running on dashboard.js
  loadPageData();
  setInterval(loadPageData, 3000); 
});

window.switchNav = function(tabName, btn) {
  document.querySelectorAll('.sn-item').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view-pane').forEach(p => p.style.display = 'none');
  
  if(btn) btn.classList.add('active');
  const pane = document.getElementById(`tab-${tabName}`);
  if(pane) pane.style.display = 'block';
  
  loadPageData();
};

function loadPageData() {
  const notifs = JSON.parse(localStorage.getItem('emptrack_notifications') || '[]');
  const myNotifs = notifs.filter(n => n.userId === currentUser.id || n.userId === 'All');
  
  const ancs = JSON.parse(localStorage.getItem('emptrack_announcements') || '[]');
  const myAncs = ancs.filter(a => a.deptId === 'All' || a.deptId === currentUser.department);
  
  const unreadNotifs = myNotifs.filter(n => !n.isRead).length;
  
  const unreadAncs = myAncs.filter(a => !a.readBy.includes(currentUser.id)).length;
  
  // Update UI Badges
  const bAll = document.getElementById('badgeAll');
  if(bAll) bAll.textContent = unreadNotifs;
  
  const bAnc = document.getElementById('badgeAnc');
  if(bAnc) bAnc.textContent = unreadAncs;

  renderMainNotifs(myNotifs);
  renderAnnouncements(myAncs);
}

function renderMainNotifs(data) {
  const container = document.getElementById('mainNotifList');
  if(!container) return;
  
  if(data.length === 0) {
    container.innerHTML = '<div style="padding:40px;text-align:center;color:var(--text-muted);"><i class="fas fa-inbox" style="font-size:3rem;opacity:0.2;margin-bottom:12px;"></i><br/>You have no recent notifications.</div>';
    return;
  }
  
  container.innerHTML = data.map(n => {
    const icon = n.type==='leave'? 'fa-calendar-check': n.type==='alert'?'fa-triangle-exclamation':'fa-info';
    const color = n.type==='alert'?'#f59e0b':n.type==='success'?'#10b981':'#6366f1';
    const bg = n.type==='alert'?'rgba(245,158,11,0.1)':n.type==='success'?'rgba(16,185,129,0.1)':'rgba(99,102,241,0.1)';
    const dStr = new Date(n.timestamp).toLocaleString('en-IN', {month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'});
    
    return `
      <div class="nc-item ${!n.isRead?'unread':''}">
        <div class="notif-icon" style="color:${color}; background:${bg}; width:40px; height:40px; font-size:1.1rem;"><i class="fas ${icon}"></i></div>
        <div style="flex:1;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:6px;">
            <div style="font-weight:600;font-size:0.95rem;color:var(--text-primary);">${n.title}</div>
            <div style="font-size:0.75rem;color:var(--text-muted);">${dStr}</div>
          </div>
          <div style="font-size:0.85rem;color:var(--text-secondary);line-height:1.4;">${n.message}</div>
          
          ${n.actionUrl ? `
            <div style="margin-top:12px;">
              <button class="btn btn-sm btn-outline" style="border-color:var(--primary);color:var(--primary);" onclick="window.location.href='${n.actionUrl}'">View Request Details</button>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }).join('');
}

function renderAnnouncements(data) {
  const container = document.getElementById('announcementList');
  if(!container) return;
  
  if(data.length === 0) {
    container.innerHTML = '<div style="padding:40px;text-align:center;color:var(--text-muted);"><i class="fas fa-bullhorn" style="font-size:3rem;opacity:0.2;margin-bottom:12px;"></i><br/>No announcements to display.</div>';
    return;
  }
  
  container.innerHTML = data.map(a => {
    const isUnread = !a.readBy.includes(currentUser.id);
    const dStr = new Date(a.timestamp).toLocaleString('en-IN', {month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'});
    const badgeColor = a.priority === 'high' ? '#ef4444' : '#10b981';
    
    return `
      <div class="announcement-banner" style="border-color:${badgeColor}; opacity:${isUnread?1:0.75};">
        <div class="anc-header" style="background:rgba(${a.priority==='high'?'239,68,68':'16,185,129'},0.15);color:${badgeColor};">
          <i class="fas ${a.priority==='high'?'fa-triangle-exclamation':'fa-bullhorn'}"></i>
          <span style="flex:1;">${a.title}</span>
          <span style="font-size:0.75rem;font-weight:normal;">${dStr}</span>
        </div>
        <div class="anc-body" style="white-space:pre-wrap;">${a.message}</div>
        
        ${isUnread ? `
          <div style="padding:12px 20px;background:var(--bg-input);border-top:1px solid var(--border);text-align:right;">
             <button class="btn btn-sm" style="background:${badgeColor};color:#fff;border:none;" onclick="markAncRead('${a.id}')"><i class="fas fa-check"></i> I have read this announcement</button>
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

window.markAncRead = function(id) {
  let ancs = JSON.parse(localStorage.getItem('emptrack_announcements') || '[]');
  const idx = ancs.findIndex(x => x.id === id);
  if(idx !== -1 && !ancs[idx].readBy.includes(currentUser.id)) {
    ancs[idx].readBy.push(currentUser.id);
    localStorage.setItem('emptrack_announcements', JSON.stringify(ancs));
    loadPageData();
  }
};

window.clearNotifications = function() {
  if(!confirm("Are you sure you want to permanently clear your notification inbox?")) return;
  let notifs = JSON.parse(localStorage.getItem('emptrack_notifications') || '[]');
  notifs = notifs.filter(n => n.userId !== currentUser.id && n.userId !== 'All');
  localStorage.setItem('emptrack_notifications', JSON.stringify(notifs));
  loadPageData();
};
