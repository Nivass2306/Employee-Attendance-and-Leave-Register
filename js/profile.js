/**
 * EmpTrack - Profile Page Controller
 */

document.addEventListener('DOMContentLoaded', () => {
  const user = requireAuth();
  if (!user) return;

  initSessionWatcher();
  renderSidebar(user);
  renderTopbar(user);
  loadProfileData(user);
  updateSessionTimerLoop();
});

function loadProfileData(user) {
  // Get fresh data from "db"
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  const fresh = users.find(u => u.email === user.email) || user;

  // Profile card
  const initials = getInitials(fresh.firstName, fresh.lastName);
  const avatarEl = document.getElementById('profileAvatar');
  if (avatarEl) {
    if (fresh.avatar) {
      avatarEl.innerHTML = `<img src="${fresh.avatar}" alt="Avatar" />`;
    } else {
      avatarEl.textContent = initials;
    }
  }

  setEl('profileName', `${fresh.firstName} ${fresh.lastName}`);
  setEl('profileDept', fresh.department);
  setEl('profileDesig', fresh.designation || fresh.jobRole);
  setEl('profileEmpId', fresh.employeeId);
  setEl('profileJoined', formatDate(fresh.joiningDate));

  const badge = document.getElementById('profileRoleBadge');
  if (badge) {
    badge.className = `role-badge ${fresh.systemRole}`;
    badge.textContent = fresh.systemRole === 'admin' ? 'HR Admin' : fresh.systemRole === 'manager' ? 'Manager' : 'Employee';
  }

  // MFA status
  const mfaEl = document.getElementById('mfaStatus');
  if (mfaEl) {
    mfaEl.className = `status-badge ${fresh.mfaEnabled ? 'active' : 'inactive'}`;
    mfaEl.textContent = fresh.mfaEnabled ? 'Enabled' : 'Disabled';
  }
  const mfaText = document.getElementById('mfaStatusText');
  if (mfaText) mfaText.textContent = fresh.mfaEnabled ? 'Enabled and active' : 'Not enabled — click to enable';
  const mfaBtn = document.getElementById('mfaToggleBtn');
  if (mfaBtn) {
    mfaBtn.className = `btn btn-sm ${fresh.mfaEnabled ? 'btn-danger' : 'btn-success'}`;
    mfaBtn.innerHTML = fresh.mfaEnabled ? '<i class="fas fa-times"></i> Disable' : '<i class="fas fa-check"></i> Enable';
  }

  // Info view
  setEl('viewFullName', `${fresh.firstName} ${fresh.lastName}`);
  setEl('viewEmail', fresh.email);
  setEl('viewPhone', fresh.phone || '—');
  setEl('viewDept', fresh.department);
  setEl('viewDesig', fresh.designation || '—');
  setEl('viewJoining', formatDate(fresh.joiningDate));

  // Edit form pre-fill
  setVal('editFirstName', fresh.firstName);
  setVal('editLastName', fresh.lastName);
  setVal('editPhone', fresh.phone || '');
  setVal('editDesig', fresh.designation || '');

  // Emergency contact
  const ec = fresh.emergencyContact || {};
  setEl('emName', ec.name || '—');
  setEl('emRelation', ec.relation || '—');
  setEl('emPhone', ec.phone || '—');
  setVal('editEmName', ec.name || '');
  setVal('editEmRelation', ec.relation || 'Spouse');
  setVal('editEmPhone', ec.phone || '');

  // Permissions
  renderPermissions(fresh.systemRole);

  // Activity log
  renderActivityLog(fresh);

  // Update topbar
  const topbarAvatar = document.getElementById('topbarAvatar');
  if (topbarAvatar) {
    if (fresh.avatar) {
      topbarAvatar.innerHTML = `<img src="${fresh.avatar}" alt="Avatar" />`;
    } else {
      topbarAvatar.textContent = initials;
    }
  }
  setEl('topbarName', fresh.firstName);

  // Permissions role label
  const roleNames = { admin: 'HR Admin', manager: 'Manager / Team Lead', employee: 'Employee' };
  setEl('permRoleName', roleNames[fresh.systemRole] || fresh.systemRole);
}

// =============================================
// TABS
// =============================================
function showTab(tab) {
  ['info','security','emergency','permissions','activity'].forEach(t => {
    const tab_el = document.getElementById(`tabContent-${t}`);
    const btn_el = document.getElementById(`tab${t.charAt(0).toUpperCase() + t.slice(1)}`);
    if (tab_el) tab_el.style.display = t === tab ? 'block' : 'none';
    if (btn_el) btn_el.classList.toggle('active', t === tab);
  });
}

// =============================================
// PERSONAL INFO EDIT
// =============================================
let editingInfo = false;
function toggleEditInfo() {
  editingInfo = !editingInfo;
  document.getElementById('infoView').style.display = editingInfo ? 'none' : 'block';
  document.getElementById('infoEdit').style.display = editingInfo ? 'block' : 'none';
  const btn = document.getElementById('editInfoBtn');
  if (btn) btn.innerHTML = editingInfo ? '<i class="fas fa-times"></i> Cancel' : '<i class="fas fa-pen"></i> Edit';
}

function saveProfileInfo() {
  const user = getCurrentUser();
  if (!user) return;

  const fn = document.getElementById('editFirstName').value.trim();
  const ln = document.getElementById('editLastName').value.trim();
  const phone = document.getElementById('editPhone').value.trim();
  const desig = document.getElementById('editDesig').value.trim();

  if (!fn || !ln) { showAlert('infoEditAlert','Name fields are required.','error'); return; }

  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  const idx = users.findIndex(u => u.email === user.email);
  if (idx === -1) { showAlert('infoEditAlert','User not found.','error'); return; }

  users[idx].firstName = fn;
  users[idx].lastName = ln;
  users[idx].phone = phone;
  users[idx].designation = desig;
  localStorage.setItem('emptrack_users', JSON.stringify(users));

  // Update session
  const sessionUser = { ...user, firstName: fn, lastName: ln, phone, designation: desig };
  localStorage.setItem('emptrack_user', JSON.stringify(sessionUser));

  showAlert('infoEditAlert','Profile updated successfully!','success');
  setTimeout(() => {
    toggleEditInfo();
    loadProfileData(sessionUser);
  }, 900);
}

// =============================================
// AVATAR UPLOAD
// =============================================
function handleAvatarUpload(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (!file.type.startsWith('image/')) { alert('Please select an image file.'); return; }
  if (file.size > 5 * 1024 * 1024) { alert('Image size must be less than 5MB.'); return; }

  const reader = new FileReader();
  reader.onload = (e) => {
    const dataUrl = e.target.result;
    const user = getCurrentUser();
    if (!user) return;

    // Save to localStorage
    const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
    const idx = users.findIndex(u => u.email === user.email);
    if (idx !== -1) {
      users[idx].avatar = dataUrl;
      localStorage.setItem('emptrack_users', JSON.stringify(users));
    }
    user.avatar = dataUrl;
    localStorage.setItem('emptrack_user', JSON.stringify(user));

    // Update UI
    const avatarEl = document.getElementById('profileAvatar');
    if (avatarEl) avatarEl.innerHTML = `<img src="${dataUrl}" alt="Avatar" />`;
    const topbarEl = document.getElementById('topbarAvatar');
    if (topbarEl) topbarEl.innerHTML = `<img src="${dataUrl}" alt="Avatar" />`;
    const sidebarEl = document.getElementById('sidebarAvatar');
    if (sidebarEl) sidebarEl.innerHTML = `<img src="${dataUrl}" alt="Avatar" />`;
  };
  reader.readAsDataURL(file);
}

// =============================================
// PASSWORD CHANGE
// =============================================
document.addEventListener('DOMContentLoaded', () => {
  const pwdForm = document.getElementById('changePwdForm');
  if (!pwdForm) return;
  pwdForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user) return;

    const curr = document.getElementById('currentPwd').value;
    const newP = document.getElementById('newPwd').value;
    const conf = document.getElementById('confirmPwd').value;

    if (!curr || !newP || !conf) { showAlert('pwdAlert','All fields are required.','error'); return; }
    if (newP.length < 8) { showAlert('pwdAlert','New password must be at least 8 characters.','error'); return; }
    if (newP !== conf) { showAlert('pwdAlert','Passwords do not match.','error'); return; }

    const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
    const idx = users.findIndex(u => u.email === user.email);
    if (idx === -1) { showAlert('pwdAlert','User not found.','error'); return; }

    if (!verifyPassword(curr, users[idx].password)) {
      showAlert('pwdAlert','Current password is incorrect.','error'); return;
    }

    users[idx].password = hashPassword(newP);
    localStorage.setItem('emptrack_users', JSON.stringify(users));
    showAlert('pwdAlert','Password updated successfully! You will be signed out.','success');
    setTimeout(logoutUser, 2000);
  });
});

function checkProfilePwdStrength() {
  const pwd = document.getElementById('newPwd').value;
  const bars = ['pb1','pb2','pb3','pb4'].map(id => document.getElementById(id));
  const label = document.getElementById('profileStrengthLabel');
  bars.forEach(b => { if (b) b.className = 'strength-bar'; });
  let score = 0;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^A-Za-z0-9]/.test(pwd)) score++;
  const classes = ['weak','fair','good','strong'];
  const labels = ['Weak','Fair','Good','Strong 🔒'];
  for (let i = 0; i < score; i++) { if (bars[i]) bars[i].className = `strength-bar ${classes[score-1]}`; }
  if (label) label.textContent = pwd.length ? `Strength: ${labels[score-1] || 'Weak'}` : 'Enter a password';
}

// =============================================
// MFA TOGGLE
// =============================================
function toggleMFA() {
  const user = getCurrentUser();
  if (!user) return;
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  const idx = users.findIndex(u => u.email === user.email);
  if (idx === -1) return;
  users[idx].mfaEnabled = !users[idx].mfaEnabled;
  localStorage.setItem('emptrack_users', JSON.stringify(users));

  user.mfaEnabled = users[idx].mfaEnabled;
  localStorage.setItem('emptrack_user', JSON.stringify(user));

  loadProfileData(user);
  showAlert('pwdAlert', `Two-Factor Authentication ${user.mfaEnabled ? 'enabled' : 'disabled'} successfully.`, 'success');
}

// =============================================
// EMERGENCY CONTACT
// =============================================
let editingEmergency = false;
function toggleEditEmergency() {
  editingEmergency = !editingEmergency;
  document.getElementById('emergencyView').style.display = editingEmergency ? 'none' : 'block';
  document.getElementById('emergencyEdit').style.display = editingEmergency ? 'block' : 'none';
}

function saveEmergencyContact() {
  const user = getCurrentUser();
  if (!user) return;
  const name = document.getElementById('editEmName').value.trim();
  const relation = document.getElementById('editEmRelation').value;
  const phone = document.getElementById('editEmPhone').value.trim();
  if (!name || !phone) { showAlert('emergencyAlert','Name and phone are required.','error'); return; }

  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  const idx = users.findIndex(u => u.email === user.email);
  if (idx !== -1) {
    users[idx].emergencyContact = { name, relation, phone };
    localStorage.setItem('emptrack_users', JSON.stringify(users));
  }
  showAlert('emergencyAlert','Emergency contact saved!','success');
  setTimeout(() => { toggleEditEmergency(); loadProfileData(user); }, 900);
}

// =============================================
// PERMISSIONS
// =============================================
function renderPermissions(role) {
  const grid = document.getElementById('permissionGrid');
  if (!grid) return;
  const allPerms = [
    'view_dashboard','manage_employees','approve_leave','view_reports',
    'manage_roles','view_attendance','edit_settings','manage_payroll',
    'view_all_profiles','edit_all_profiles','delete_employees','export_data',
    'view_team_profiles','edit_own_profile','mark_attendance','view_team_attendance',
    'apply_leave','view_own_attendance','view_own_profile'
  ];
  const userPerms = PERMISSIONS[role] || [];
  grid.innerHTML = allPerms.map(p => {
    const has = userPerms.includes(p);
    const label = p.replace(/_/g,' ').replace(/\b\w/g, c => c.toUpperCase());
    return `<div class="permission-item ${has ? 'has' : 'no'}">
      <i class="fas ${has ? 'fa-check-circle' : 'fa-times-circle'}"></i>
      <span>${label}</span>
    </div>`;
  }).join('');
}

// =============================================
// ACTIVITY LOG
// =============================================
function renderActivityLog(user) {
  const el = document.getElementById('activityLog');
  if (!el) return;
  const activities = [
    { text: 'Logged in from Chrome browser', time: '2026-03-15T11:45:00', icon: 'fa-sign-in-alt', color: 'var(--success)' },
    { text: 'Profile information updated', time: '2026-03-14T15:22:00', icon: 'fa-user-pen', color: 'var(--primary-light)' },
    { text: 'Leave application submitted', time: '2026-03-13T09:10:00', icon: 'fa-calendar-plus', color: 'var(--warning)' },
    { text: 'Attendance marked – Present', time: '2026-03-13T09:01:00', icon: 'fa-clock', color: 'var(--success)' },
    { text: 'Password changed', time: '2026-03-10T14:30:00', icon: 'fa-key', color: 'var(--danger)' },
    { text: 'Emergency contact updated', time: '2026-03-08T11:12:00', icon: 'fa-heart-pulse', color: 'var(--accent)' },
    { text: 'Logged in from Chrome browser', time: '2026-03-08T08:55:00', icon: 'fa-sign-in-alt', color: 'var(--success)' },
  ];
  el.innerHTML = activities.map(a => `
    <div class="activity-item">
      <div style="width:30px;height:30px;border-radius:50%;background:rgba(99,102,241,0.1);display:flex;align-items:center;justify-content:center;flex-shrink:0;color:${a.color};">
        <i class="fas ${a.icon}" style="font-size:0.8rem;"></i>
      </div>
      <div style="flex:1;">
        <div style="font-size:0.87rem;font-weight:500;">${a.text}</div>
        <div style="font-size:0.76rem;color:var(--text-muted);">${formatDate(a.time)} · ${new Date(a.time).toLocaleTimeString('en-IN', {hour:'2-digit',minute:'2-digit'})}</div>
      </div>
    </div>
  `).join('');
}

// =============================================
// SESSION TIMER
// =============================================
function updateSessionTimerLoop() {
  function update() {
    const lastActive = parseInt(localStorage.getItem('emptrack_last_active') || Date.now().toString());
    const elapsed = Date.now() - lastActive;
    const remaining = Math.max(0, 30 * 60 * 1000 - elapsed);
    const mins = Math.floor(remaining / 60000);
    const secs = Math.floor((remaining % 60000) / 1000);
    const el = document.getElementById('sessionTimerDisplay');
    if (el) el.textContent = `${mins}:${secs.toString().padStart(2,'0')}`;
  }
  update();
  setInterval(update, 1000);
}

// =============================================
// HELPERS
// =============================================
function setEl(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

function setVal(id, val) {
  const el = document.getElementById(id);
  if (el) el.value = val;
}
