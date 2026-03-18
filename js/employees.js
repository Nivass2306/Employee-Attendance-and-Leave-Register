/**
  EmpTrack - Admin Employee Configurations Controller (Epic 4)
 */

let currentUser = null;
let targetTermId = null;

// Mock Departments list
let DEPARTMENTS = JSON.parse(localStorage.getItem('emptrack_departments') || JSON.stringify([
  { id: 'D01', name: 'Engineering', head: 'John Manager', hc: 45 },
  { id: 'D02', name: 'Human Resources', head: 'Admin User', hc: 5 },
  { id: 'D03', name: 'Marketing', head: 'Jane Marketer', hc: 12 },
  { id: 'D04', name: 'Finance', head: 'John CFO', hc: 8 },
]));

document.addEventListener('DOMContentLoaded', () => {
  currentUser = requireRole(['admin']);
  if (!currentUser) return;

  initSessionWatcher();
  renderSidebar(currentUser);
  renderTopbar(currentUser);

  initAdmin();
});

function initAdmin() {
  populateDeptDropdowns();
  renderDirectory();
  renderDepartments();
  
  // Single Onboarding Handlers
  document.getElementById('onboardForm').addEventListener('submit', e => {
    e.preventDefault();
    handleSingleOnboard();
  });
  
  document.getElementById('termDate').value = new Date().toISOString().split('T')[0];
}

window.switchTab = function(tabId, btnObj) {
  document.querySelectorAll('.page-tab').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-pane').forEach(p => p.style.display = 'none');
  
  btnObj.classList.add('active');
  document.getElementById(`tab-${tabId}`).style.display = 'block';
};

// ─── Directory Management ──────────────────────────────────────────────────
function renderDirectory() {
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  const tbody = document.getElementById('directoryTableBody');
  const search = document.getElementById('searchEmp').value.toLowerCase();
  const dept = document.getElementById('filterDept').value;

  const filtered = users.filter(u => {
    const matchSearch = (u.firstName + ' ' + u.lastName).toLowerCase().includes(search) ||
      u.email.toLowerCase().includes(search) ||
      u.employeeId.toLowerCase().includes(search);
    const matchDept = dept === '' || u.department === dept;
    return matchSearch && matchDept;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:24px;">No employees match configuration criteria.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(u => {
    const pName = u.firstName + ' ' + u.lastName;
    const init = pName.split(' ').map(n=>n[0]).join('').substring(0,2).toUpperCase();
    const isAct = u.status === 'active';
    
    // Status color
    let badgeClass = 'active';
    let statText = 'Active';
    if (!isAct) { badgeClass = 'inactive'; statText = u.offboardReason ? `Terminated (${u.offboardReason})` : 'Inactive'; }

    return `
      <tr>
        <td>
          <div style="display:flex;align-items:center;gap:10px;">
            <div class="user-avatar" style="width:36px;height:36px;font-size:0.8rem;flex-shrink:0;">${init}</div>
            <div>
              <div style="font-weight:600;font-size:0.9rem;">${pName}</div>
              <div style="font-size:0.75rem;color:var(--text-muted);"><i class="fas fa-envelope"></i> ${u.email}</div>
            </div>
          </div>
        </td>
        <td style="color:var(--text-muted);font-family:monospace;font-size:0.85rem;">${u.employeeId}</td>
        <td>
          <div style="font-size:0.88rem;">${u.department}</div>
          <div style="font-size:0.7rem;color:var(--primary);text-transform:uppercase;">${u.systemRole}</div>
        </td>
        <td><span class="status-badge ${badgeClass}" style="max-width:120px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${statText}</span></td>
        <td>
          <button class="btn btn-sm btn-outline" style="padding:6px 10px;" onclick="viewEmployee('${u.id}')" title="Edit Profile Config"><i class="fas fa-edit"></i></button>
          ${isAct ? 
            `<button class="btn btn-sm btn-outline" style="padding:6px 10px;color:#ef4444;border-color:rgba(239,68,68,0.3);" onclick="prepareTermination('${u.id}')" title="Start Termination Workflow"><i class="fas fa-user-minus"></i> Offboard</button>` 
            : 
            `<button class="btn btn-sm btn-outline" style="padding:6px 10px;color:#10b981;border-color:rgba(16,185,129,0.3);" onclick="reactivateEmployee('${u.id}')" title="Reactivate Access"><i class="fas fa-user-check"></i> Reactivate</button>`
          }
        </td>
      </tr>
    `;
  }).join('');
}

window.filterDirectory = function() { renderDirectory(); };

// ─── Offboarding Workflow ──────────────────────────────────────────────────
window.prepareTermination = function(id) {
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  const u = users.find(x => x.id === id);
  if(!u) return;

  if (u.id === currentUser.id) {
    alert("System Administration Rule: You cannot terminate your own account.");
    return;
  }
  
  targetTermId = id;
  const pName = u.firstName + ' ' + u.lastName;
  const init = pName.split(' ').map(n=>n[0]).join('').substring(0,2).toUpperCase();
  
  document.getElementById('termAvatar').textContent = init;
  document.getElementById('termName').textContent = pName;
  document.getElementById('termRole').textContent = `${u.employeeId} • ${u.designation || u.systemRole}`;
  
  // reset state
  document.getElementById('termReasonVal').value = '';
  document.querySelectorAll('.term-reason-box').forEach(b => b.classList.remove('selected'));
  document.getElementById('termNotes').value = '';

  openModal('termModal');
};

window.selectTermReason = function(reason, el) {
  document.getElementById('termReasonVal').value = reason;
  document.querySelectorAll('.term-reason-box').forEach(b => b.classList.remove('selected'));
  el.classList.add('selected');
};

window.executeTermination = function() {
  const reason = document.getElementById('termReasonVal').value;
  const date = document.getElementById('termDate').value;
  const notes = document.getElementById('termNotes').value;
  
  if (!reason || !date) {
    alert('Please select an effective date and a classification rationale.');
    return;
  }

  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  const idx = users.findIndex(u => u.id === targetTermId);
  
  if (idx !== -1) {
    users[idx].status = 'inactive';
    users[idx].offboardReason = reason;
    users[idx].offboardDate = date;
    users[idx].offboardNotes = notes;
    
    // Auth Token revocation mechanic
    if(localStorage.getItem('emptrack_token') && JSON.parse(localStorage.getItem('emptrack_user')).id === targetTermId) {
       // Should never happen due to check, but standard practice
       localStorage.removeItem('emptrack_token');
    }
    
    localStorage.setItem('emptrack_users', JSON.stringify(users));
    
    // Log Audit
    window.logAdminAudit('Termination Workflow Executed', `User ${users[idx].employeeId} deactivated. Reason: ${reason}.`);
    
    closeModal('termModal');
    renderDirectory();
    showAlert('User access revoked and offboarding initiated.', 'success');
  }
};

window.reactivateEmployee = function(id) {
  if(!confirm("Are you sure you want to reactivate this account? They will regain portal access immediately.")) return;
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  const idx = users.findIndex(u => u.id === id);
  if (idx !== -1) {
    users[idx].status = 'active';
    delete users[idx].offboardReason;
    localStorage.setItem('emptrack_users', JSON.stringify(users));
    window.logAdminAudit('Account Reactivation', `User ${users[idx].employeeId} reactivated.`);
    renderDirectory();
    showAlert('Account successfully reactivated.', 'success');
  }
};

// ─── Adding / Bulk Modifying ───────────────────────────────────────────────
function handleSingleOnboard() {
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  const newEmail = document.getElementById('obEmail').value.trim();
  
  if (users.find(u => u.email === newEmail)) {
    showAlert('An account with this email already exists in the registry.', 'error');
    return;
  }
  
  const nextId = users.length + 1;
  const newUser = {
    id: 'u' + Date.now().toString(),
    employeeId: 'EMP' + nextId.toString().padStart(3, '0'),
    firstName: document.getElementById('obFName').value.trim(),
    lastName: document.getElementById('obLName').value.trim(),
    email: newEmail,
    department: document.getElementById('obDept').value,
    systemRole: document.getElementById('obRole').value,
    joiningDate: document.getElementById('obDate').value,
    password: btoa('TempPassword123!'), // Auth standard dummy
    status: 'active'
  };
  
  users.push(newUser);
  localStorage.setItem('emptrack_users', JSON.stringify(users));
  window.logAdminAudit('Single Employee Onboarding', `Created user ${newUser.employeeId} (${newUser.email}).`);
  
  document.getElementById('onboardForm').reset();
  renderDirectory();
  showAlert(`Successfully registered ${newUser.firstName}. Standard configuration invites sent (Simulated).`, 'success');
}

window.handleBulkImport = function(e) {
  const file = e.target.files[0];
  if(!file) return;
  
  // Simulate reading and parsing
  setTimeout(() => {
    document.getElementById('importStats').style.display = 'block';
    document.getElementById('impValid').textContent = Math.floor(Math.random() * 20) + 10; // fake count
  }, 600);
};

window.confirmImport = function() {
  const added = parseInt(document.getElementById('impValid').textContent);
  showAlert(`Bulk upload simulation complete. ${added} accounts provisioned.`, 'success');
  document.getElementById('importStats').style.display = 'none';
  window.logAdminAudit('Bulk Import Run', `${added} rows processed.`);
};

// ─── Department Administration ─────────────────────────────────────────────
function populateDeptDropdowns() {
  const els = [document.getElementById('filterDept'), document.getElementById('obDept')];
  
  els.forEach(el => {
    if (!el) return;
    let html = el.id === 'filterDept' ? '<option value="">All Departments</option>' : '';
    html += DEPARTMENTS.map(d => `<option value="${d.name}">${d.name}</option>`).join('');
    el.innerHTML = html;
  });
}

function renderDepartments() {
  const tbody = document.getElementById('deptTableBody');
  if(!tbody) return;
  
  // Sync Headcounts dynamically
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  
  tbody.innerHTML = DEPARTMENTS.map(d => {
    const act = users.filter(u => u.department === d.name && u.status === 'active').length;
    const countDisplay = act > 0 ? act : d.hc; // use real or mock
    
    return `
      <tr>
        <td style="font-weight:600;"><i class="fas fa-network-wired" style="color:var(--text-muted);margin-right:8px;"></i> ${d.name}</td>
        <td>${d.head}</td>
        <td><span class="status-badge active" style="background:var(--bg-card);border:1px solid var(--border);color:var(--text-secondary);">${countDisplay} Active</span></td>
        <td>
          <button class="btn btn-sm btn-outline"><i class="fas fa-edit"></i> Configure</button>
        </td>
      </tr>
    `;
  }).join('');
}

window.addDept = function() {
  const name = prompt("Enter new Department Name:");
  if(name && name.trim()) {
    DEPARTMENTS.push({ id: 'D0'+(DEPARTMENTS.length+1), name: name.trim(), head: 'Unassigned', hc: 0 });
    localStorage.setItem('emptrack_departments', JSON.stringify(DEPARTMENTS));
    populateDeptDropdowns();
    renderDepartments();
    window.logAdminAudit('Department Created', `Added ${name} department.`);
  }
};

// ─── UTILITIES ─────────────────────────────────────────────────────────────
window.logAdminAudit = function(action, detail) {
  const log = JSON.parse(localStorage.getItem('emptrack_admin_audit') || '[]');
  log.unshift({
    time: new Date().toISOString(), actor: currentUser.employeeId,
    action: action, details: detail
  });
  localStorage.setItem('emptrack_admin_audit', JSON.stringify(log));
};

function showAlert(msg, type='info') {
  const ct = document.getElementById('alertContainer');
  if(!ct) return;
  ct.innerHTML = `<div class="alert alert-${type}"><i class="fas fa-info-circle"></i> ${msg}</div>`;
  ct.style.display = 'block';
  setTimeout(() => ct.style.display='none', 4000);
}
