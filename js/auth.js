/**
 * EmpTrack - Core Authentication & Utility Library
 * Handles: JWT simulation, RBAC, session management, form utilities
 */

// =============================================
// SEED DATA (In-Memory "Database" - localStorage)
// =============================================
const SEED_USERS = [
  {
    id: 'U001',
    firstName: 'Priya',
    lastName: 'Sharma',
    email: 'admin@emptrack.com',
    employeeId: 'EMP001',
    department: 'Human Resources',
    jobRole: 'HR Admin',
    designation: 'Head of HR',
    phone: '+91 9876543210',
    joiningDate: '2020-01-15',
    systemRole: 'admin',
    password: 'cGFzc3dvcmQ6QWRtaW5AMTIz', // Admin@123 btoa
    avatar: null,
    emergencyContact: { name: 'Rahul Sharma', relation: 'Spouse', phone: '+91 9876543211' },
    mfaEnabled: true,
    status: 'active'
  },
  {
    id: 'U002',
    firstName: 'Arjun',
    lastName: 'Kumar',
    email: 'manager@emptrack.com',
    employeeId: 'EMP002',
    department: 'Engineering',
    jobRole: 'Team Lead / Manager',
    designation: 'Engineering Manager',
    phone: '+91 9876543220',
    joiningDate: '2021-03-10',
    systemRole: 'manager',
    password: 'cGFzc3dvcmQ6TWFuYWdlckAxMjM=', // Manager@123 btoa
    avatar: null,
    emergencyContact: { name: 'Sunita Kumar', relation: 'Mother', phone: '+91 9876543221' },
    mfaEnabled: false,
    status: 'active'
  },
  {
    id: 'U003',
    firstName: 'Deepa',
    lastName: 'Nair',
    email: 'emp@emptrack.com',
    employeeId: 'EMP003',
    department: 'Engineering',
    jobRole: 'Employee',
    designation: 'Software Engineer',
    phone: '+91 9876543230',
    joiningDate: '2022-07-01',
    systemRole: 'employee',
    password: 'cGFzc3dvcmQ6RW1wQDEyMw==', // Emp@123 btoa
    avatar: null,
    emergencyContact: { name: 'Suresh Nair', relation: 'Father', phone: '+91 9876543231' },
    mfaEnabled: false,
    status: 'active'
  }
];

// Initialize seed users
(function initDB() {
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  SEED_USERS.forEach(seed => {
    if (!users.find(u => u.email === seed.email)) {
      users.push(seed);
    }
  });
  localStorage.setItem('emptrack_users', JSON.stringify(users));
})();

// =============================================
// JWT SIMULATION (Client-Side)
// =============================================
const JWT = {
  secret: 'emptrack-jwt-secret-key-2024',

  // Base64 encode
  b64: (str) => btoa(unescape(encodeURIComponent(str))),
  b64d: (str) => decodeURIComponent(escape(atob(str))),

  // Generate token
  sign(payload) {
    const header = this.b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const body = this.b64(JSON.stringify({
      ...payload,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + (60 * 60 * 8) // 8 hours
    }));
    const sig = this.b64(this.secret + header + body);
    return `${header}.${body}.${sig}`;
  },

  // Verify and decode token
  verify(token) {
    try {
      const [header, body, sig] = token.split('.');
      const expectedSig = this.b64(this.secret + header + body);
      if (sig !== expectedSig) return null;
      const payload = JSON.parse(this.b64d(body));
      if (payload.exp < Math.floor(Date.now() / 1000)) return null; // expired
      return payload;
    } catch {
      return null;
    }
  }
};

// =============================================
// PASSWORD HASHING (bcrypt simulation)
// =============================================
function hashPassword(pwd) {
  return btoa('password:' + pwd);
}

function verifyPassword(pwd, hash) {
  return hashPassword(pwd) === hash;
}

// =============================================
// AUTH FUNCTIONS
// =============================================
function loginUser(identifier, password, remember) {
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  const user = users.find(u =>
    u.email.toLowerCase() === identifier.toLowerCase() ||
    u.employeeId.toLowerCase() === identifier.toLowerCase()
  );
  if (!user) return { success: false, error: 'No account found with this email or employee ID.' };
  if (!verifyPassword(password, user.password)) return { success: false, error: 'Incorrect password. Please try again.' };
  if (user.status !== 'active') return { success: false, error: 'Your account has been deactivated. Contact HR.' };
  return { success: true, user, requiresMFA: user.mfaEnabled };
}

function createSession(user, remember) {
  const token = JWT.sign({
    sub: user.id,
    email: user.email,
    role: user.systemRole,
    name: user.firstName + ' ' + user.lastName
  });

  const sessionData = {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    employeeId: user.employeeId,
    department: user.department,
    jobRole: user.jobRole,
    designation: user.designation,
    systemRole: user.systemRole,
    avatar: user.avatar,
    joiningDate: user.joiningDate,
    phone: user.phone,
    mfaEnabled: user.mfaEnabled
  };

  const storage = remember ? localStorage : sessionStorage;
  localStorage.setItem('emptrack_token', token);
  localStorage.setItem('emptrack_user', JSON.stringify(sessionData));
  localStorage.setItem('emptrack_last_active', Date.now().toString());
  if (remember) localStorage.setItem('emptrack_remember', 'true');
}

function getCurrentUser() {
  const token = localStorage.getItem('emptrack_token');
  if (!token) return null;
  const payload = JWT.verify(token);
  if (!payload) { logoutUser(); return null; }
  return JSON.parse(localStorage.getItem('emptrack_user') || 'null');
}

function logoutUser() {
  localStorage.removeItem('emptrack_token');
  localStorage.removeItem('emptrack_user');
  localStorage.removeItem('emptrack_last_active');
  sessionStorage.removeItem('emptrack_token');
  sessionStorage.removeItem('emptrack_user');
  window.location.href = 'login.html';
}

function requireAuth() {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = 'login.html';
    return null;
  }
  return user;
}

function requireRole(roles) {
  const user = requireAuth();
  if (!user) return null;
  if (!roles.includes(user.systemRole)) {
    window.location.href = 'dashboard.html';
    return null;
  }
  return user;
}

// =============================================
// ROLE-BASED ACCESS CONTROL (RBAC)
// =============================================
const PERMISSIONS = {
  admin: [
    'view_dashboard', 'manage_employees', 'approve_leave', 'view_reports',
    'manage_roles', 'view_attendance', 'edit_settings', 'manage_payroll',
    'view_all_profiles', 'edit_all_profiles', 'delete_employees', 'export_data'
  ],
  manager: [
    'view_dashboard', 'approve_leave', 'view_reports',
    'view_attendance', 'view_team_profiles', 'edit_own_profile',
    'mark_attendance', 'view_team_attendance'
  ],
  employee: [
    'view_dashboard', 'apply_leave', 'view_own_attendance',
    'view_own_profile', 'edit_own_profile', 'mark_attendance'
  ]
};

function hasPermission(permission) {
  const user = getCurrentUser();
  if (!user) return false;
  return PERMISSIONS[user.systemRole]?.includes(permission) ?? false;
}

function mapJobRole(jobRole) {
  const map = {
    'HR Admin': 'admin',
    'Team Lead / Manager': 'manager',
    'Employee': 'employee',
    'Senior Employee': 'employee'
  };
  return map[jobRole] || 'employee';
}

// =============================================
// SESSION MANAGEMENT (Auto logout on inactivity)
// =============================================
let sessionTimer;
const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
const SESSION_WARNING_MS = 2 * 60 * 1000;  // 2 min warning

function resetSessionTimer() {
  localStorage.setItem('emptrack_last_active', Date.now().toString());
}

function checkSessionTimeout() {
  const lastActive = parseInt(localStorage.getItem('emptrack_last_active') || '0');
  const elapsed = Date.now() - lastActive;

  if (elapsed > SESSION_TIMEOUT_MS) {
    showSessionExpiredModal();
  } else if (elapsed > SESSION_TIMEOUT_MS - SESSION_WARNING_MS) {
    showSessionWarning(Math.ceil((SESSION_TIMEOUT_MS - elapsed) / 1000));
  }
}

function showSessionWarning(secondsLeft) {
  const el = document.getElementById('sessionTimerDisplay');
  if (el) {
    const mins = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    el.textContent = `${mins}:${secs.toString().padStart(2,'0')}`;
    const timer = document.getElementById('sessionTimer');
    if (timer) timer.classList.add('warning');
  }
}

function showSessionExpiredModal() {
  const modal = document.getElementById('sessionExpiredModal');
  if (modal) { modal.classList.add('open'); return; }
  logoutUser();
}

function extendSession() {
  resetSessionTimer();
  const timer = document.getElementById('sessionTimer');
  if (timer) timer.classList.remove('warning');
  closeModal('sessionExpiredModal');
}

function initSessionWatcher() {
  resetSessionTimer();
  ['click','keydown','scroll','mousemove'].forEach(evt => {
    document.addEventListener(evt, resetSessionTimer, { passive: true });
  });
  setInterval(checkSessionTimeout, 10000); // check every 10 seconds
}

// =============================================
// UI UTILITIES
// =============================================
function isValidEmail(email) {
  return /^[^\s@<>'"]+@[^\s@<>'"]+\.[^\s@<>'"]+$/.test(email);
}

function showFieldError(inputId, errorId) {
  if (inputId) {
    const el = document.getElementById(inputId);
    if (el) el.classList.add('error');
  }
  const err = document.getElementById(errorId);
  if (err) err.style.display = 'block';
}

function clearFieldError(inputId, errorId) {
  if (inputId) {
    const el = document.getElementById(inputId);
    if (el) el.classList.remove('error');
  }
  const err = document.getElementById(errorId);
  if (err) err.style.display = 'none';
}

function showAlert(containerId, message, type = 'error') {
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
  const icon = type === 'error' ? 'circle-exclamation' : type === 'success' ? 'circle-check' : 'triangle-exclamation';
  ct.innerHTML = `<div class="alert alert-${type}"><i class="fas fa-${icon}"></i>${message}</div>`;
  ct.style.display = 'block';
}

function togglePwd(inputId, btnId) {
  const input = document.getElementById(inputId);
  const btn = document.getElementById(btnId);
  if (!input || !btn) return;
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  btn.querySelector('i').className = show ? 'fas fa-eye-slash' : 'fas fa-eye';
}

function setupOTPInputs(ids) {
  ids.forEach((id, idx) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', (e) => {
      e.target.value = e.target.value.replace(/\D/,'');
      if (e.target.value && idx < ids.length - 1) document.getElementById(ids[idx+1]).focus();
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !e.target.value && idx > 0) document.getElementById(ids[idx-1]).focus();
    });
    el.addEventListener('paste', (e) => {
      e.preventDefault();
      const pasted = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g,'').slice(0,6);
      pasted.split('').forEach((ch, i) => {
        const target = document.getElementById(ids[i]);
        if (target) target.value = ch;
      });
      const last = document.getElementById(ids[Math.min(pasted.length, ids.length-1)]);
      if (last) last.focus();
    });
  });
}

function openModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.add('open');
}

function closeModal(id) {
  const modal = document.getElementById(id);
  if (modal) modal.classList.remove('open');
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', { year:'numeric', month:'long', day:'numeric' });
}

function getInitials(firstName, lastName) {
  return ((firstName?.[0] || '') + (lastName?.[0] || '')).toUpperCase();
}

function timeAgo(ts) {
  const diff = Date.now() - new Date(ts);
  const m = Math.floor(diff/60000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m/60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h/24)}d ago`;
}

// =============================================
// LOGIN PAGE CONTROLLER
// =============================================
(function initLoginPage() {
  const loginForm = document.getElementById('loginForm');
  if (!loginForm) return;

  // Redirect if already logged in
  if (getCurrentUser()) { window.location.href = 'dashboard.html'; return; }

  // Password toggle
  const toggleBtn = document.getElementById('toggleLoginPwd');
  if (toggleBtn) toggleBtn.addEventListener('click', () => togglePwd('loginPassword', 'toggleLoginPwd'));

  // MFA state
  let pendingUser = null;
  let mfaTimer;
  let mfaCountdown = 30;

  window.showLogin = function() {
    document.getElementById('mfaCard').style.display = 'none';
    document.getElementById('loginCard').style.display = 'block';
    clearInterval(mfaTimer);
  };

  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    let valid = true;
    const identifier = document.getElementById('loginIdentifier').value.trim();
    const password = document.getElementById('loginPassword').value;
    const remember = document.getElementById('rememberMe').checked;

    if (!identifier) { showFieldError('loginIdentifier','errIdentifier'); valid = false; } else clearFieldError('loginIdentifier','errIdentifier');
    if (!password) { showFieldError('loginPassword','errPassword'); valid = false; } else clearFieldError('loginPassword','errPassword');
    if (!valid) return;

    const btn = document.getElementById('loginBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fas fa-spinner spin"></i> Signing in...';

    setTimeout(() => {
      const result = loginUser(identifier, password, remember);
      btn.disabled = false;
      btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Sign In';

      if (!result.success) {
        showAlert('loginAlert', result.error, 'error');
        return;
      }

      pendingUser = { user: result.user, remember };

      if (result.requiresMFA) {
        // Show MFA card
        document.getElementById('loginCard').style.display = 'none';
        document.getElementById('mfaCard').style.display = 'block';
        setupOTPInputs(['mfa0','mfa1','mfa2','mfa3','mfa4','mfa5']);
        document.getElementById('mfa0').focus();
        startMFATimer();
      } else {
        createSession(result.user, remember);
        showAlert('loginAlert', 'Login successful! Redirecting...', 'success');
        setTimeout(() => window.location.href = 'dashboard.html', 900);
      }
    }, 900);
  });

  function startMFATimer() {
    mfaCountdown = 30;
    clearInterval(mfaTimer);
    mfaTimer = setInterval(() => {
      mfaCountdown--;
      const el = document.getElementById('mfaTimer');
      if (el) el.textContent = mfaCountdown + 's';
      if (mfaCountdown <= 0) clearInterval(mfaTimer);
    }, 1000);
  }

  window.verifyMFA = function() {
    const code = ['mfa0','mfa1','mfa2','mfa3','mfa4','mfa5'].map(id => document.getElementById(id)?.value || '').join('');
    if (code.length < 6) { showAlert('mfaAlert','Please enter all 6 digits.','error'); return; }
    if (code.length === 6) { // Any 6 digits accepted in demo
      clearInterval(mfaTimer);
      createSession(pendingUser.user, pendingUser.remember);
      showAlert('mfaAlert','Verified! Redirecting...','success');
      setTimeout(() => window.location.href = 'dashboard.html', 900);
    }
  };
})();
