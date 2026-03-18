/**
 * EmpTrack - Leave Approvals Controller (Epic 3 Workflow Engine)
 */

let currentUser = null;
let currentFilter = 'Pending';

document.addEventListener('DOMContentLoaded', () => {
  currentUser = requireRole(['manager', 'admin']);
  if (!currentUser) return;

  initSessionWatcher();
  renderSidebar(currentUser);
  renderTopbar(currentUser);

  escalateStaleRequests();
  renderTabs();
  renderApprovalRequests();
});

// ─── Escalation Engine ─────────────────────────────────────────────────────
// Checks if pending requests have been waiting for > 48 hours and auto-escalates them.
function escalateStaleRequests() {
  const globalQ = JSON.parse(localStorage.getItem('emptrack_global_leaves') || '[]');
  let updated = false;

  const now = new Date();
  
  globalQ.forEach(req => {
    if (req.status.includes('Pending')) {
      const waitTimeHr = (now - new Date(req.appliedOn)) / (1000 * 60 * 60);
      if (waitTimeHr > 48 && !req.isEscalated) {
        req.isEscalated = true;
        req.auditTrail.push({
          time: new Date().toISOString(),
          actor: 'System Escalation',
          action: 'SLA Breached (>48hrs). Escalated to next level.',
          comment: '',
          state: 'pending'
        });
        updated = true;
        
        // Push update to the user's specific history sync
        syncToUserHistory(req.userId, req.id, {
          isEscalated: true,
          auditTrail: req.auditTrail
        });
      }
    }
  });

  if (updated) localStorage.setItem('emptrack_global_leaves', JSON.stringify(globalQ));
}

// Helper to keep global DB and user local history in sync
function syncToUserHistory(userId, reqId, diffObj) {
  const uKey = `emptrack_leaves_${userId}`;
  const uHist = JSON.parse(localStorage.getItem(uKey) || '[]');
  const match = uHist.find(r => r.id === reqId);
  if (match) {
    Object.assign(match, diffObj);
    localStorage.setItem(uKey, JSON.stringify(uHist));
  }
}

// ─── State Management ──────────────────────────────────────────────────────
function getQueue() {
  return JSON.parse(localStorage.getItem('emptrack_global_leaves') || '[]');
}

function renderTabs() {
  const q = getQueue();
  let myRoleTarget = currentUser.systemRole === 'manager' ? 'Pending L1' : 'Pending L2';
  
  // Pending metric depends on the user's level
  let pendCount = q.filter(r => r.status === myRoleTarget || (currentUser.systemRole==='admin' && r.status==='Pending L1' && r.isEscalated)).length;
  
  const cont = document.getElementById('tabContainer');
  if(!cont) return;
  
  cont.innerHTML = `
    <button class="page-tab ${currentFilter==='Pending'?'active':''}" onclick="setFilter('Pending')">Action Required (${pendCount})</button>
    <button class="page-tab ${currentFilter==='Approved'?'active':''}" onclick="setFilter('Approved')">Approved</button>
    <button class="page-tab ${currentFilter==='Rejected'?'active':''}" onclick="setFilter('Rejected')">Rejected</button>
  `;
}

window.setFilter = function(filter) {
  currentFilter = filter;
  renderTabs();
  renderApprovalRequests();
};

// ─── UI Rendering ──────────────────────────────────────────────────────────
function renderApprovalRequests() {
  const grid = document.getElementById('approvalGrid');
  if (!grid) return;

  const q = getQueue();
  let displayList = [];
  
  if (currentFilter === 'Pending') {
    if (currentUser.systemRole === 'manager') {
      displayList = q.filter(r => r.status === 'Pending L1' && r.userId !== currentUser.id);
    } else { // HR Admin
      // HR sees L2, or L1 if escalated
      displayList = q.filter(r => (r.status === 'Pending L2' || (r.status === 'Pending L1' && r.isEscalated)) && r.userId !== currentUser.id);
    }
  } else {
    displayList = q.filter(r => r.status === currentFilter && r.userId !== currentUser.id);
  }

  if (displayList.length === 0) {
    grid.innerHTML = `<div style="text-align:center;padding:40px;color:var(--text-muted);background:var(--bg-card);border:1px dashed var(--border);border-radius:var(--radius-lg);">
      <i class="fas fa-clipboard-check" style="font-size:3rem;margin-bottom:16px;opacity:0.2;"></i>
      <p>No ${currentFilter.toLowerCase()} requests matching your workflow tier.</p>
    </div>`;
    return;
  }

  grid.innerHTML = displayList.map(req => {
    let typeColor = '';
    if (req.type === 'Annual') typeColor = '#818cf8';
    if (req.type === 'Sick') typeColor = '#34d399';
    if (req.type === 'Casual') typeColor = '#fbbf24';
    if (req.type === 'Maternity_Paternity') typeColor = '#ec4899';
    if (req.type === 'Compensatory') typeColor = '#22d3ee';

    const pName = req.name || 'Employee';
    const init = pName.split(' ').map(w=>w[0]).join('').substring(0,2).toUpperCase();
    
    let actionButtons = '';
    if (currentFilter === 'Pending') {
      actionButtons = `
        <button class="btn btn-sm" style="background:var(--primary);color:var(--text-primary);border:1px solid var(--primary-light);" onclick="openReviewModal('${req.id}')">
          <i class="fas fa-file-signature"></i> Review
        </button>
      `;
    } else {
      let stClass = req.status === 'Approved' ? 'approved' : 'rejected';
      actionButtons = `<div style="text-align:right;"><span class="status-badge ${stClass}">${req.status}</span></div>`;
    }
    
    const escBadge = req.isEscalated ? `<div class="escalation-alert"><i class="fas fa-arrow-up-right-dots"></i> Escalated (SLA Breached)</div>` : '';
    const attBadge = req.hasAttachment ? `<i class="fas fa-paperclip" style="color:var(--text-muted);font-size:0.8rem;margin-left:8px;" title="Has Attachment"></i>` : '';

    return `
      <div class="req-item ${req.isEscalated?'escalated':''}" id="item-${req.id}">
        <div class="req-avatar">${init}</div>
        <div class="req-content">
          <div class="req-header">
            <div>
              <div class="req-name">${pName} ${attBadge}</div>
              <div class="req-role">ID: ${req.userId}</div>
            </div>
            <div style="font-size:0.75rem;color:var(--text-muted);text-align:right;">
             Req ID: ${req.id}<br/>${new Date(req.appliedOn).toLocaleDateString('en-IN', {day:'numeric',month:'short'})}
            </div>
          </div>
          <div class="req-meta">
            <div class="req-meta-item" style="color:${typeColor || '#f87171'}">
              <i class="fas fa-calendar" style="color:inherit"></i> 
              <span style="font-weight:600;">${req.type.replace('_','/')}</span>
            </div>
            <div class="req-meta-item"><i class="fas fa-clock"></i> ${req.days} Day(s)</div>
            <div class="req-meta-item"><i class="fas fa-calendar-alt"></i> ${req.durationLabel}</div>
          </div>
          <div class="req-reason">"${req.reason}"</div>
          ${escBadge ? `<div style="margin-top:10px;">${escBadge}</div>` : ''}
        </div>
        <div class="req-actions">
          ${actionButtons}
        </div>
      </div>
    `;
  }).join('');
}

// ─── Modal Review Logic ────────────────────────────────────────────────────
window.openReviewModal = function(id) {
  const q = getQueue();
  const req = q.find(r => r.id === id);
  if (!req) return;

  const tlHtml = req.auditTrail.map((log, i) => {
    const isLast = i === req.auditTrail.length -1;
    let st = log.state || 'done';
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
  
  // Conflict warning simulation
  const conflictSim = req.type==='Annual' && req.days>3 ? `<div style="background:rgba(239,68,68,0.1);color:#f87171;padding:10px;border-radius:var(--radius-md);margin-bottom:16px;font-size:0.85rem;border:1px solid rgba(239,68,68,0.3);"><i class="fas fa-triangle-exclamation"></i> <strong>Conflict Alert:</strong> 2 other team members are on leave during this period.</div>` : '';

  const body = document.getElementById('reviewBody');
  body.innerHTML = `
    <div class="detail-section" style="display:flex; justify-content:space-between; align-items:flex-start;">
      <div>
        <div style="font-size:1.1rem;font-weight:700;">${req.name} <span style="font-weight:500;color:var(--text-muted);font-size:0.9rem;">(${req.userId})</span></div>
        <div style="color:var(--text-secondary);font-size:0.85rem;margin-top:4px;">Request ${req.id}</div>
      </div>
      <div style="text-align:right;">
        <span class="status-badge ${req.isEscalated?'pending':'pending'}">${req.status === 'Pending L1' ? 'L1 Manager Review' : 'L2 HR Review'}</span>
      </div>
    </div>
    
    ${conflictSim}

    <div class="detail-section" style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
      <div>
        <div class="ds-title">Leave Details</div>
        <div style="font-weight:600;margin-bottom:4px;">${req.type.replace('_','/')}</div>
        <div style="font-size:0.85rem;color:var(--text-secondary);"><i class="fas fa-calendar-day" style="opacity:0.6;width:16px;"></i> ${req.durationLabel}</div>
        <div style="font-size:0.85rem;color:var(--text-secondary);"><i class="fas fa-clock" style="opacity:0.6;width:16px;"></i> ${req.days} Working Day(s)</div>
      </div>
      <div>
        <div class="ds-title">Reason Provided</div>
        <div class="reason-box">"${req.reason}"</div>
        ${req.hasAttachment ? `<div style="margin-top:10px;font-size:0.75rem;color:#38bdf8;cursor:pointer;"><i class="fas fa-download"></i> View Medical Certificate.pdf</div>` : ''}
      </div>
    </div>

    <div class="detail-section">
      <div class="ds-title">Workflow Trail</div>
      <div class="timeline">${tlHtml}</div>
    </div>

    <div class="detail-section" style="border:none;margin-bottom:0;padding-bottom:0;">
      <div class="ds-title">Your Action</div>
      <textarea id="actionComment" placeholder="Add a mandatory comment for the employee or next approver..."></textarea>
      
      <div class="action-row">
        ${currentUser.systemRole === 'manager' ? `<button class="btn btn-outline" style="border-color:var(--text-muted);color:var(--text-muted);" onclick="processWorkflow('${req.id}', 'escalate')"><i class="fas fa-angle-double-up"></i> Send to L2 (HR)</button>` : ''}
        <button class="btn btn-reject" onclick="processWorkflow('${req.id}', 'reject')"><i class="fas fa-times"></i> Reject</button>
        <button class="btn btn-approve" onclick="processWorkflow('${req.id}', 'approve')"><i class="fas fa-check"></i> ${currentUser.systemRole === 'manager' && req.days>5 ? 'Approve & Send to L2' : 'Final Approve'}</button>
      </div>
    </div>
  `;
  
  openModal('reviewModal');
};

window.processWorkflow = function(id, actionCode) {
  const comment = document.getElementById('actionComment').value.trim();
  if (!comment) {
    alert("Please provide a comment before taking action.");
    return;
  }
  
  const q = getQueue();
  const req = q.find(r => r.id === id);
  if(!req) return;
  
  let newStatus = req.status;
  let actionText = '';
  const myTier = currentUser.systemRole === 'manager' ? 'L1 Manager' : 'L2 HR';

  if (actionCode === 'reject') {
    newStatus = 'Rejected';
    actionText = `Rejected by ${myTier}`;
  } else if (actionCode === 'escalate') {
    newStatus = 'Pending L2';
    actionText = `Escalated to L2 HR by ${myTier}`;
    req.isEscalated = false; // reset flag for L2
  } else if (actionCode === 'approve') {
    // Multi-level logic: L1 can final approve if days <= 5. Otherwise routes to L2.
    if (currentUser.systemRole === 'manager' && req.days > 5) {
      newStatus = 'Pending L2';
      actionText = `L1 Approved. Forwarded to L2 for large duration.`;
    } else {
      newStatus = 'Approved';
      actionText = `Final Approved by ${myTier}`;
    }
  }

  // Update object
  req.status = newStatus;
  req.auditTrail.push({
    time: new Date().toISOString(),
    actor: currentUser.name,
    action: actionText,
    comment: comment,
    state: newStatus.includes('Pending') ? 'pending' : (newStatus === 'Rejected' ? 'reject' : 'done')
  });

  // DB Syncs
  localStorage.setItem('emptrack_global_leaves', JSON.stringify(q));
  syncToUserHistory(req.userId, req.id, {
    status: req.status,
    isEscalated: req.isEscalated,
    auditTrail: req.auditTrail
  });

  // Dynamic Trigger -> Deliver notifications (Epic 5)
  if(window.sendNotification) {
    const nType = actionCode === 'reject' ? 'alert' : actionCode === 'escalate' ? 'info' : 'success';
    let title = `Leave Request Update: ${newStatus}`;
    if (actionCode === 'reject') title = `Leave Request Rejected`;
    if (newStatus === 'Approved') title = `Leave Request Approved!`;
    
    window.sendNotification(req.userId, title, `Your ${req.type} leave request (${req.durationLabel}) has been updated to ${newStatus}. Manager Comments: "${comment}"`, nType, 'leaves.html');
  }

  closeModal('reviewModal');
  
  const ct = document.getElementById('actionAlert');
  if(ct) {
    ct.style.display = 'block';
    ct.innerHTML = `<div class="alert alert-success"><i class="fas fa-check-circle"></i> Request ${id} updated to ${newStatus}.</div>`;
    setTimeout(() => ct.style.display='none', 4000);
  }

  renderTabs();
  renderApprovalRequests();
};

window.exportQueue = function() {
  const q = getQueue();
  let displayList = q;
  if (currentFilter === 'Pending') {
    if(currentUser.systemRole==='manager') displayList = q.filter(r=>r.status==='Pending L1');
    else displayList = q.filter(r=>r.status==='Pending L2' || r.isEscalated);
  } else {
    displayList = q.filter(r=>r.status===currentFilter);
  }

  let csv = 'ID,Employee ID,Employee Name,Type,Start,End,Days,Applied On,Status,Escalated\n';
  displayList.forEach(d => {
    csv += `"${d.id}","${d.userId}","${d.name}","${d.type}","${d.start}","${d.end}","${d.days}","${new Date(d.appliedOn).toISOString().split('T')[0]}","${d.status}","${d.isEscalated?'Yes':'No'}"\n`;
  });
  
  const blob = new Blob([csv],{type:'text/csv'});
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href=url; a.download=`Leave_Approvals_${currentFilter}_Queue.csv`; a.click();
  URL.revokeObjectURL(url);
};
