/**
 * EmpTrack - Dashboard Controller
 * Handles: role-based rendering, mock data, navigation, stats
 */

document.addEventListener('DOMContentLoaded', () => {
  const user = requireAuth();
  if (!user) return;

  initSessionWatcher();
  renderSidebar(user);
  renderTopbar(user);
  renderDashboard(user);
});

// =============================================
// SIDEBAR RENDERING (Role-Based Navigation)
// =============================================
const NAV_ITEMS = {
  common: [
    { icon: 'fa-gauge-high', label: 'Dashboard', href: 'dashboard.html', permission: null },
    { icon: 'fa-clock', label: 'Attendance', href: 'attendance.html', permission: null },
    { icon: 'fa-calendar-check', label: 'Leave Management', href: 'leaves.html', permission: null },
    { icon: 'fa-calendar-days', label: 'Leave Calendar', href: 'leave-calendar.html', permission: null },
    { icon: 'fa-bell', label: 'Notifications', href: 'notifications.html', permission: null, badgeId: 'sidebarNotifBadge' },
    { icon: 'fa-user', label: 'My Profile', href: 'profile.html', permission: null },
  ],
  manager: [
    { icon: 'fa-users-line', label: 'Team Attendance', href: 'team-attendance.html', permission: 'view_team_attendance' },
    { icon: 'fa-clipboard-check', label: 'Leave Approvals', href: 'leave-approvals.html', badge: '3', permission: 'approve_leave' },
    { icon: 'fa-chart-bar', label: 'Reports', href: 'reports.html', permission: 'view_reports' },
  ],
  admin: [
    { icon: 'fa-users-gear', label: 'Employee Admin', href: 'employees.html', permission: 'manage_employees' },
    { icon: 'fa-calendar-gear', label: 'Leave Config', href: 'admin-leaves.html', permission: 'edit_settings' },
    { icon: 'fa-bullhorn', label: 'Announcements', href: 'admin-announcements.html', permission: 'manage_communications' },
    { icon: 'fa-sliders', label: 'System Settings', href: 'admin-settings.html', permission: 'edit_settings' },
    { icon: 'fa-chart-pie', label: 'Analytics Hub', href: 'admin-reports.html', permission: 'view_reports' },
    { icon: 'fa-shield-halved', label: 'Roles Matrix', href: 'roles.html', permission: 'manage_roles' },
  ]
};

function renderSidebar(user) {
  const nav = document.getElementById('sidebarNav');
  if (!nav) return;

  let html = `<div class="nav-section-label">Main</div>`;
  NAV_ITEMS.common.forEach(item => {
    const isActive = window.location.pathname.endsWith(item.href);
    html += `<a href="${item.href}" class="nav-item ${isActive ? 'active' : ''}">
      <i class="fas ${item.icon} nav-icon"></i>
      <span>${item.label}</span>
      ${item.badge ? `<span class="nav-badge">${item.badge}</span>` : ''}
      ${item.badgeId ? `<span class="nav-badge" id="${item.badgeId}" style="display:none;margin-left:auto;">0</span>` : ''}
    </a>`;
  });

  if (user.systemRole === 'manager' || user.systemRole === 'admin') {
    html += `<div class="nav-section-label" style="margin-top:8px;">Management</div>`;
    const items = user.systemRole === 'admin'
      ? [...NAV_ITEMS.manager, ...NAV_ITEMS.admin]
      : NAV_ITEMS.manager;
    items.forEach(item => {
      html += `<a href="${item.href}" class="nav-item">
        <i class="fas ${item.icon} nav-icon"></i>
        <span>${item.label}</span>
        ${item.badge ? `<span class="nav-badge">${item.badge}</span>` : ''}
        ${item.badgeId ? `<span class="nav-badge" id="${item.badgeId}" style="display:none;margin-left:auto;">0</span>` : ''}
      </a>`;
    });
  }

  html += `<div style="margin-top:auto;"></div>
    <a class="nav-item" href="#" onclick="logoutUser();return false;" style="margin-top:8px;color:var(--danger);">
      <i class="fas fa-right-from-bracket nav-icon"></i>
      <span>Sign Out</span>
    </a>`;

  nav.innerHTML = html;

  // User info
  const initials = getInitials(user.firstName, user.lastName);
  const avatarEl = document.getElementById('sidebarAvatar');
  if (avatarEl) {
    if (user.avatar) {
      avatarEl.innerHTML = `<img src="${user.avatar}" alt="Avatar" />`;
    } else {
      avatarEl.textContent = initials;
    }
  }
  setTextContent('sidebarName', `${user.firstName} ${user.lastName}`);
  setTextContent('sidebarRole', user.designation || user.jobRole);

  const badge = document.getElementById('sidebarRoleBadge');
  if (badge) {
    badge.textContent = user.systemRole === 'admin' ? 'Admin' : user.systemRole === 'manager' ? 'Mgr' : 'Emp';
    badge.className = `role-badge ${user.systemRole}`;
  }
}

function renderTopbar(user) {
  const topbarRight = document.querySelector('.topbar-right');
  if (topbarRight && !document.getElementById('notifBellContainer')) {
    const sessionTimer = document.getElementById('sessionTimer');
    const notifHtml = `
      <div id="notifBellContainer" class="topbar-btn" style="position:relative; margin-right:15px;" onclick="toggleNotifDropdown(event)">
        <i class="fas fa-bell"></i>
        <span id="notifBadge" class="nav-badge" style="position:absolute; top:-5px; right:-5px; font-size:0.6rem; padding:2px 4px; display:none; background:var(--danger);">0</span>
        <div id="notifDropdown" class="notif-dropdown" style="display:none;" onclick="event.stopPropagation()">
           <div class="notif-header">
              <span>Notifications</span>
              <a href="#" onclick="markAllRead(event)" style="font-size:0.75rem; color:var(--primary); font-weight:normal;">Mark all read</a>
           </div>
           <div class="notif-body" id="notifDropdownBody"></div>
           <div class="notif-footer"><a href="notifications.html">View All Notifications</a></div>
        </div>
      </div>
    `;
    if (sessionTimer) {
      sessionTimer.insertAdjacentHTML('beforebegin', notifHtml);
    } else {
      topbarRight.insertAdjacentHTML('afterbegin', notifHtml);
    }
  }

  const initials = getInitials(user.firstName, user.lastName);
  const avatarEl = document.getElementById('topbarAvatar');
  if (avatarEl) {
    if (user.avatar) {
      avatarEl.innerHTML = `<img src="${user.avatar}" alt="Avatar" />`;
    } else {
      avatarEl.textContent = initials;
    }
  }
  setTextContent('topbarName', user.firstName);
}

// =============================================
// DASHBOARD RENDERING
// =============================================
function renderDashboard(user) {
  // Welcome banner
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const dayStr = now.toLocaleDateString('en-IN', { weekday:'long', year:'numeric', month:'long', day:'numeric'});

  setTextContent('welcomeDate', dayStr);
  setTextContent('welcomeMsg', `${greeting}, ${user.firstName}! 👋`);
  const sub = {
    admin: "You have 5 pending leave approvals and 3 new employee registrations.",
    manager: "You have 3 pending leave approvals from your team.",
    employee: "You have 12 days of leave remaining for this year."
  };
  setTextContent('welcomeSub', sub[user.systemRole] || sub.employee);

  // Stats
  renderStats(user);

  // Attendance Table
  renderAttendanceTable(user);

  // Quick Actions
  renderQuickActions(user);

  // Leave Balance
  renderLeaveBalance(user);

  // Admin employee table
  if (user.systemRole === 'admin') {
    const adminSection = document.getElementById('adminSection');
    if (adminSection) adminSection.style.display = 'block';
    renderEmployeeTable();
  }

  // Load Charts natively mapping user.systemRole
  renderCharts(user);

  // Session timer display
  updateSessionDisplay();
  
  // ─── PREMIUM UI BUNDLE INJECTIONS (GSAP, FLAT-PICKR, DATATABLES) ───
  setTimeout(() => {
    // 1. GSAP Layout Entrance Animations
    if (typeof gsap !== 'undefined') {
      gsap.from('.card', { 
        duration: 0.6, 
        y: 40, 
        opacity: 0, 
        stagger: 0.1, 
        ease: 'power3.out',
        clearProps: 'all' // prevents conflict with CSS transforms/opacities on resize
      });
      gsap.from('.stats-card', {
        duration: 0.5,
        scale: 0.9,
        opacity: 0,
        stagger: 0.05,
        ease: 'back.out(1.7)'
      });
    }

    // 2. DataTables Configuration (Targets all .data-table on Dashboards)
    if (typeof $ !== 'undefined' && $.fn.DataTable) {
      $('.data-table').each(function() {
        if (!$.fn.DataTable.isDataTable(this)) {
           $(this).DataTable({
             pageLength: 5,
             lengthChange: false,
             info: false,
             searching: false,
             language: { emptyTable: "No data available in table" }
           });
        }
      });
    }

    // 3. Flatpickr Configuration (Replaces generic HTML5 Date Inputs)
    if (typeof flatpickr !== 'undefined') {
      flatpickr('input[type="date"]', {
        dateFormat: 'Y-m-d',
        altInput: true,
        altFormat: 'F j, Y',
        theme: 'dark' // Seamlessly matches the EmpTrack CSS Palette
      });
    }
  }, 100);
  setInterval(updateSessionDisplay, 1000);
}

function renderStats(user) {
  const grid = document.getElementById('statsGrid');
  if (!grid) return;

  const commonStats = [
    { icon: 'fa-clock', color: 'blue', value: '22', label: 'Days Present', change: '+2 this month', dir: 'up' },
    { icon: 'fa-calendar-xmark', color: 'orange', value: '3', label: 'Days Absent', change: '-1 vs last month', dir: 'up' },
    { icon: 'fa-plane', color: 'green', value: '12', label: 'Leave Balance', change: 'of 24 days', dir: '' },
    { icon: 'fa-hourglass-half', color: 'cyan', value: '164h', label: 'Hours This Month', change: '+8h overtime', dir: 'up' },
  ];

  const adminStats = [
    { icon: 'fa-users', color: 'blue', value: '128', label: 'Total Employees', change: '+3 this month', dir: 'up' },
    { icon: 'fa-user-check', color: 'green', value: '114', label: 'Present Today', change: '89% attendance', dir: 'up' },
    { icon: 'fa-user-clock', color: 'orange', value: '8', label: 'On Leave', change: '6.25% of staff', dir: '' },
    { icon: 'fa-clipboard-list', color: 'red', value: '5', label: 'Pending Approvals', change: 'Needs review', dir: 'down' },
    { icon: 'fa-arrow-right-to-bracket', color: 'cyan', value: '6', label: 'Late Today', change: '4.7% of present', dir: 'down' },
  ];

  const stats = user.systemRole === 'admin' || user.systemRole === 'manager' ? adminStats : commonStats;
  grid.innerHTML = stats.map(s => `
    <div class="stat-card">
      <div class="stat-icon ${s.color}"><i class="fas ${s.icon}"></i></div>
      <div>
        <div class="stat-value">${s.value}</div>
        <div class="stat-label">${s.label}</div>
        ${s.change ? `<div class="stat-change ${s.dir}">${s.dir === 'up' ? '▲' : s.dir === 'down' ? '▼' : '•'} ${s.change}</div>` : ''}
      </div>
    </div>
  `).join('');
}

function renderAttendanceTable(user) {
  const tbody = document.getElementById('attendanceTbody');
  if (!tbody) return;

  const today = new Date();
  const rows = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const isWeekend = d.getDay() === 0 || d.getDay() === 6;
    const dateStr = d.toLocaleDateString('en-IN', { weekday:'short', day:'2-digit', month:'short' });
    if (isWeekend) {
      rows.push(`<tr>
        <td>${dateStr}</td>
        <td style="color:var(--text-muted);font-style:italic;">Weekend</td>
        <td style="color:var(--text-muted);">—</td>
        <td style="color:var(--text-muted);">—</td>
        <td style="color:var(--text-muted);">—</td>
      </tr>`);
    } else {
      const checkIns = ['09:02','08:55','09:15','09:08','08:50','09:22','09:05'];
      const checkOuts = ['18:05','18:20','18:00','15:30','18:10','18:15','18:00'];
      const hrs = [9.0, 9.4, 8.7, 6.4, 9.3, 8.9, 9.0];
      const statuses = ['active','active','active','pending','active','active','active'];
      const labels = ['Present','Present','Present','Half Day','Present','Present','Present'];
      const ci = checkIns[i] || '09:00';
      const co = checkOuts[i] || '18:00';
      const h = hrs[i] || 9;
      const st = statuses[i] || 'active';
      const lb = labels[i] || 'Present';
      rows.push(`<tr>
        <td style="font-weight:500;">${dateStr}</td>
        <td><span style="color:var(--success);">${ci}</span></td>
        <td><span style="color:var(--text-secondary);">${co}</span></td>
        <td>${h}h</td>
        <td><span class="status-badge ${st}">${lb}</span></td>
      </tr>`);
    }
  }
  tbody.innerHTML = rows.join('');
}

function renderQuickActions(user) {
  const el = document.getElementById('quickActions');
  if (!el) return;

  const actions = {
    employee: [
      { icon: 'fa-clock', label: 'Mark Attendance', href: 'attendance.html', color: 'blue' },
      { icon: 'fa-calendar-plus', label: 'Apply for Leave', href: 'leaves.html', color: 'green' },
      { icon: 'fa-file-alt', label: 'View Payslip', href: '#', color: 'orange' },
      { icon: 'fa-user-pen', label: 'Edit Profile', href: 'profile.html', color: 'cyan' },
    ],
    manager: [
      { icon: 'fa-clipboard-check', label: 'Approve Leaves', href: 'leave-approvals.html', color: 'green', badge: '3' },
      { icon: 'fa-users', label: 'Team Attendance', href: 'team-attendance.html', color: 'blue' },
      { icon: 'fa-chart-pie', label: 'View Reports', href: 'reports.html', color: 'orange' },
      { icon: 'fa-user-pen', label: 'Edit Profile', href: 'profile.html', color: 'cyan' },
    ],
    admin: [
      { icon: 'fa-user-plus', label: 'Add Employee', href: 'employees.html', color: 'green' },
      { icon: 'fa-clipboard-check', label: 'Pending Approvals', href: 'leave-approvals.html', color: 'orange', badge: '5' },
      { icon: 'fa-chart-line', label: 'Reports', href: 'reports.html', color: 'blue' },
      { icon: 'fa-gear', label: 'Settings', href: 'settings.html', color: 'cyan' },
    ],
  };

  const items = actions[user.systemRole] || actions.employee;
  el.innerHTML = items.map(a => `
    <a href="${a.href}" style="display:flex;align-items:center;gap:12px;padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-md);transition:var(--trans-fast);text-decoration:none;color:var(--text-primary);"
       onmouseover="this.style.borderColor='var(--primary-light)'" onmouseout="this.style.borderColor='var(--border)'">
      <div style="width:36px;height:36px;border-radius:var(--radius-md);background:rgba(99,102,241,0.1);display:flex;align-items:center;justify-content:center;font-size:0.95rem;flex-shrink:0;" class="stat-icon ${a.color}">
        <i class="fas ${a.icon}"></i>
      </div>
      <span style="font-size:0.87rem;font-weight:500;">${a.label}</span>
      ${a.badge ? `<span class="nav-badge" style="margin-left:auto;">${a.badge}</span>` : '<i class="fas fa-chevron-right" style="margin-left:auto;font-size:0.7rem;color:var(--text-muted);"></i>'}
    </a>
  `).join('');
}

function renderLeaveBalance(user) {
  const el = document.getElementById('leaveBalance');
  if (!el) return;

  const leaves = [
    { type: 'Annual Leave', total: 20, used: 8, color: '#818cf8' },
    { type: 'Sick Leave', total: 12, used: 2, color: '#34d399' },
    { type: 'Casual Leave', total: 8, used: 3, color: '#fbbf24' },
    { type: 'Maternity/Paternity', total: 90, used: 0, color: '#f87171' },
  ];

  el.innerHTML = leaves.map(lv => {
    const remaining = lv.total - lv.used;
    const pct = Math.round((lv.used / lv.total) * 100);
    return `
      <div>
        <div style="display:flex;justify-content:space-between;margin-bottom:5px;">
          <span style="font-size:0.82rem;font-weight:500;">${lv.type}</span>
          <span style="font-size:0.78rem;color:var(--text-muted);">${remaining}/${lv.total} left</span>
        </div>
        <div style="height:5px;background:rgba(255,255,255,0.08);border-radius:var(--radius-full);overflow:hidden;">
          <div style="height:100%;width:${pct}%;background:${lv.color};border-radius:var(--radius-full);transition:width 0.8s ease;"></div>
        </div>
      </div>
    `;
  }).join('');
}

function renderEmployeeTable() {
  const tbody = document.getElementById('empTableBody');
  if (!tbody) return;
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  tbody.innerHTML = users.slice(0, 8).map(u => `
    <tr>
      <td>
        <div style="display:flex;align-items:center;gap:10px;">
          <div class="user-avatar" style="width:32px;height:32px;font-size:0.75rem;flex-shrink:0;">${getInitials(u.firstName, u.lastName)}</div>
          <div>
            <div style="font-weight:600;font-size:0.88rem;">${u.firstName} ${u.lastName}</div>
            <div style="font-size:0.76rem;color:var(--text-muted);">${u.email}</div>
          </div>
        </div>
      </td>
      <td style="color:var(--text-muted);font-family:monospace;">${u.employeeId}</td>
      <td>${u.department}</td>
      <td><span class="role-badge ${u.systemRole}">${u.jobRole}</span></td>
      <td><span class="status-badge ${u.status || 'active'}">${u.status || 'Active'}</span></td>
      <td style="color:var(--text-muted);">${formatDate(u.joiningDate)}</td>
    </tr>
  `).join('');
}

// =============================================
// EPIC 6: DASHBOARD & REPORTING CHARTS
// =============================================
function renderCharts(user) {
  const container = document.getElementById('dashboardCharts');
  if(!container || typeof Chart === 'undefined') return;
  
  container.style.display = 'grid';
  container.style.gridTemplateColumns = '1fr 1fr';
  container.style.gap = '24px';

  let html = '';
  
  if(user.systemRole === 'admin') {
    html = `
      <div class="chart-box">
        <h3 style="font-size:1.05rem;margin-bottom:16px;">Corporate Attendance Health</h3>
        <canvas id="chartAdminAtt"></canvas>
      </div>
      <div class="chart-box">
        <h3 style="font-size:1.05rem;margin-bottom:16px;">Department Leave Saturation</h3>
        <canvas id="chartAdminDept"></canvas>
      </div>
    `;
    container.innerHTML = html;
    
    new Chart(document.getElementById('chartAdminAtt'), {
      type: 'line',
      data: {
        labels: ['Mon','Tue','Wed','Thu','Fri'],
        datasets: [{ label: 'Check-In %', data: [98, 95, 96, 99, 92], borderColor: '#6366f1', tension: 0.3 }]
      },
      options: { responsive: true, plugins: { legend: { display:false } }, scales: { y: { min: 80, max: 100 } } }
    });
    
    new Chart(document.getElementById('chartAdminDept'), {
      type: 'doughnut',
      data: {
        labels: ['Engineering', 'Marketing', 'HR', 'Finance'],
        datasets: [{ data: [12, 5, 2, 6], backgroundColor: ['#3b82f6', '#10b981', '#f59e0b', '#ec4899'] }]
      },
      options: { responsive: true, cutout: '70%', plugins: { legend: { position: 'right' } } }
    });
    
  } else if (user.systemRole === 'manager') {
    html = `
      <div class="chart-box">
        <h3 style="font-size:1.05rem;margin-bottom:16px;">Team Availability This Week</h3>
        <canvas id="chartMgrAvail"></canvas>
      </div>
      <div class="chart-box">
        <h3 style="font-size:1.05rem;margin-bottom:16px;">Scheduled vs Actual Hours</h3>
        <canvas id="chartMgrHours"></canvas>
      </div>
    `;
    container.innerHTML = html;
    
    new Chart(document.getElementById('chartMgrAvail'), {
      type: 'bar',
      data: {
        labels: ['Mon','Tue','Wed','Thu','Fri'],
        datasets: [
          { label: 'Present', data: [15,14,15,13,12], backgroundColor: '#10b981' },
          { label: 'On Leave', data: [0,1,0,2,3], backgroundColor: '#f87171' }
        ]
      },
      options: { responsive: true, scales: { x: { stacked: true }, y: { stacked: true } } }
    });
    
    new Chart(document.getElementById('chartMgrHours'), {
      type: 'radar',
      data: {
        labels: ['Productivity', 'Punctuality', 'Overtime', 'Accuracy', 'Meetings'],
        datasets: [{ label: 'Team Metrics', data: [85, 90, 40, 95, 80], backgroundColor: 'rgba(99,102,241,0.2)', borderColor: '#6366f1' }]
      },
      options: { responsive: true }
    });
    
  } else {
    // Employee Role
    html = `
      <div class="chart-box">
        <h3 style="font-size:1.05rem;margin-bottom:16px;">Monthly Punch Patterns</h3>
        <canvas id="chartEmpPunch"></canvas>
      </div>
    `;
    container.style.gridTemplateColumns = '1fr'; // Full width
    container.innerHTML = html;
    
    new Chart(document.getElementById('chartEmpPunch'), {
      type: 'bar',
      data: {
        labels: ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4'],
        datasets: [{ label: 'Avg Hrs/Day', data: [8.5, 9.2, 8.8, 8.0], backgroundColor: 'rgba(56,189,248,0.7)', borderRadius: 4 }]
      },
      options: { responsive: true, maintainAspectRatio: false }
    });
    document.getElementById('chartEmpPunch').style.maxHeight = '250px';
  }
}

// =============================================
// SESSION TIMER DISPLAY
// =============================================
function updateSessionDisplay() {
  const lastActive = parseInt(localStorage.getItem('emptrack_last_active') || Date.now().toString());
  const elapsed = Date.now() - lastActive;
  const remaining = Math.max(0, 30 * 60 * 1000 - elapsed);
  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  setTextContent('sessionTimerDisplay', `${mins}:${secs.toString().padStart(2,'0')}`);

  const timer = document.getElementById('sessionTimer');
  if (timer && remaining < 2 * 60 * 1000) {
    timer.classList.add('warning');
  }
}

// =============================================
// HELPERS
// =============================================
function setTextContent(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (sidebar) sidebar.classList.toggle('open');
}

// Responsive sidebar button
if (window.innerWidth <= 768) {
  const btn = document.getElementById('mobileMenuBtn');
  if (btn) btn.style.display = 'flex';
}

// =============================================
// EPIC 5: NOTIFICATIONS ENGINE
// =============================================

window.toggleNotifDropdown = function(e) {
  e.stopPropagation();
  const d = document.getElementById('notifDropdown');
  if(d) {
    if(d.style.display === 'none') {
      d.style.display = 'block';
      renderNotificationDropdown();
    } else {
      d.style.display = 'none';
    }
  }
};

document.addEventListener('click', () => {
  const d = document.getElementById('notifDropdown');
  if(d && d.style.display === 'block') d.style.display = 'none';
});

// Mock notification delivery engine. Includes email & push simulation.
window.sendNotification = function(userId, title, message, type, actionUrl, simulateEmail=true) {
  const notifs = JSON.parse(localStorage.getItem('emptrack_notifications') || '[]');
  const newNotif = {
    id: 'ntf' + Date.now(),
    userId, title, message, type, actionUrl,
    timestamp: new Date().toISOString(),
    isRead: false
  };
  notifs.unshift(newNotif);
  localStorage.setItem('emptrack_notifications', JSON.stringify(notifs));
  
  if(simulateEmail) {
    const q = JSON.parse(localStorage.getItem('emptrack_email_queue') || '[]');
    q.unshift({ to: userId, subject: title, body: message, time: new Date().toISOString() });
    localStorage.setItem('emptrack_email_queue', JSON.stringify(q));
    console.log(`[EMAIL DISPATCHED] To: ${userId} | Subj: ${title}`);
  }
};

window.broadcastAnnouncement = function(deptId, title, message, priority) {
  const ancs = JSON.parse(localStorage.getItem('emptrack_announcements') || '[]');
  ancs.unshift({
    id: 'anc' + Date.now(),
    deptId, title, message, priority,
    timestamp: new Date().toISOString(),
    readBy: []
  });
  localStorage.setItem('emptrack_announcements', JSON.stringify(ancs));
};

function pollNotifications() {
  const user = JSON.parse(localStorage.getItem('emptrack_user'));
  if(!user) return;
  const notifs = JSON.parse(localStorage.getItem('emptrack_notifications') || '[]');
  
  const myNotifs = notifs.filter(n => n.userId === user.id || n.userId === 'All');
  const unreadCount = myNotifs.filter(n => !n.isRead).length;
  
  const badge = document.getElementById('notifBadge');
  const sideBadge = document.getElementById('sidebarNotifBadge');
  
  if(unreadCount > 0) {
    if(badge) { badge.textContent = unreadCount; badge.style.display = 'inline-flex'; }
    if(sideBadge) { sideBadge.textContent = unreadCount; sideBadge.style.display = 'inline-flex'; }
  } else {
    if(badge) badge.style.display = 'none';
    if(sideBadge) sideBadge.style.display = 'none';
  }
}

function renderNotificationDropdown() {
  const user = JSON.parse(localStorage.getItem('emptrack_user'));
  if(!user) return;
  const notifs = JSON.parse(localStorage.getItem('emptrack_notifications') || '[]')
    .filter(n => n.userId === user.id || n.userId === 'All');
    
  const body = document.getElementById('notifDropdownBody');
  if(!body) return;
  
  if(notifs.length === 0) {
    body.innerHTML = '<div style="padding:16px;text-align:center;color:var(--text-muted);font-size:0.8rem;">No new notifications.</div>';
    return;
  }
  
  body.innerHTML = notifs.slice(0, 5).map(n => {
    const icon = n.type==='leave'? 'fa-calendar-check': n.type==='alert'?'fa-triangle-exclamation':'fa-info';
    const color = n.type==='alert'?'#f59e0b':n.type==='success'?'#10b981':'#6366f1';
    const bg = n.type==='alert'?'rgba(245,158,11,0.1)':n.type==='success'?'rgba(16,185,129,0.1)':'rgba(99,102,241,0.1)';
    const dStr = new Date(n.timestamp).toLocaleString('en-IN', {month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
    
    return `
      <div class="notif-item ${!n.isRead?'unread':''}" onclick="if('${n.actionUrl}') window.location.href='${n.actionUrl}';">
        <div class="notif-icon" style="color:${color}; background:${bg};"><i class="fas ${icon}"></i></div>
        <div class="notif-content">
          <div class="notif-title">${n.title}</div>
          <div class="notif-msg">${n.message}</div>
          <div class="notif-time">${dStr}</div>
        </div>
      </div>
    `;
  }).join('');
}

window.markAllRead = function(e) {
  if(e) e.preventDefault();
  const user = JSON.parse(localStorage.getItem('emptrack_user'));
  if(!user) return;
  let notifs = JSON.parse(localStorage.getItem('emptrack_notifications') || '[]');
  notifs = notifs.map(n => {
    if(n.userId === user.id || n.userId === 'All') n.isRead = true;
    return n;
  });
  localStorage.setItem('emptrack_notifications', JSON.stringify(notifs));
  pollNotifications();
  renderNotificationDropdown();
};

// Start websocket-polling simulation loop
setInterval(pollNotifications, 3000);
setTimeout(pollNotifications, 500);
