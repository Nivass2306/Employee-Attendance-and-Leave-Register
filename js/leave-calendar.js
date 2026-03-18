/**
 * EmpTrack - Full Leave Calendar Controller (Epic 3)
 */

const COMPANY_HOLIDAYS = [
  { date: '2026-01-01', name: 'New Year Day' },
  { date: '2026-01-26', name: 'Republic Day' },
  { date: '2026-05-01', name: 'Labor Day' },
  { date: '2026-08-15', name: 'Independence' },
  { date: '2026-10-02', name: 'Gandhi Jayanti' },
  { date: '2026-12-25', name: 'Christmas Day' },
];

let currentUser = null;
let currentMonthOffset = 0;

// Mock team cache for dept filtering & names if missing in DB
const TEAM_CACHE = {
  'EMP001': 'Human Resources', 'EMP002': 'Engineering', 'EMP003': 'Engineering',
  'EMP004': 'Marketing', 'EMP005': 'Finance', 'EMP006': 'Operations'
};

document.addEventListener('DOMContentLoaded', () => {
  currentUser = requireAuth();
  if (!currentUser) return;

  initSessionWatcher();
  renderSidebar(currentUser);
  renderTopbar(currentUser);

  renderFullCalendar();
});

window.changeCalMonth = function(delta) {
  currentMonthOffset += delta;
  renderFullCalendar();
};

window.renderFullCalendar = function() {
  const filterDept = document.getElementById('deptFilter')?.value || 'All';
  const grid = document.getElementById('fullCalendarGrid');
  if (!grid) return;

  const today = new Date();
  const calDate = new Date(today.getFullYear(), today.getMonth() + currentMonthOffset, 1);
  const year = calDate.getFullYear();
  const month = calDate.getMonth();
  
  document.getElementById('calMonthTitle').textContent = calDate.toLocaleDateString('en-IN', {year:'numeric',month:'long'});

  const firstDay = new Date(year, month, 1);
  const startDayOfWeek = firstDay.getDay(); // 0 is Sun
  const daysInMonth = new Date(year, month+1, 0).getDate();
  const prevMonthDays = new Date(year, month, 0).getDate();

  const daysArr = [];

  // Pad previous month days
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    daysArr.push({ d: prevMonthDays - i, m: month - 1, y: month===0?year-1:year, isOther: true });
  }

  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    daysArr.push({ d, m: month, y: year, isOther: false });
  }

  // Pad next month
  const totalCells = Math.ceil(daysArr.length / 7) * 7;
  let nextD = 1;
  while (daysArr.length < totalCells) {
    daysArr.push({ d: nextD++, m: month + 1, y: month===11?year+1:year, isOther: true });
  }

  // Load active leaves
  const globalQ = JSON.parse(localStorage.getItem('emptrack_global_leaves') || '[]');
  // Include mock data for demonstration purposes
  const mockLeaves = [
    { start: '2026-03-05', end: '2026-03-06', name: 'Deepa Nair', type: 'Annual', status: 'Approved', dept: 'Engineering' },
    { start: '2026-03-12', end: '2026-03-12', name: 'Aakash Singh', type: 'Sick', status: 'Approved', dept: 'Engineering' },
    { start: '2026-03-20', end: '2026-03-24', name: 'Rohit Mehta', type: 'Annual', status: 'Approved', dept: 'Marketing' }
  ];
  
  // Combine & filter approved leaves
  let activeLeaves = globalQ.filter(r => r.status === 'Approved').map(r => ({
    start: r.start, end: r.end, name: r.name, type: r.type, dept: TEAM_CACHE[r.userId] || 'Engineering'
  })).concat(mockLeaves);

  // Apply dept filter
  if (filterDept !== 'All') {
    activeLeaves = activeLeaves.filter(lv => lv.dept === filterDept);
  }

  // Header row
  const headers = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  let html = headers.map(h => `<div class="lc-day-header">${h}</div>`).join('');

  // ─── Build Cells ──────────────────────────────────────────────────────────
  daysArr.forEach(cell => {
    const curDateStr = `${cell.y}-${String(cell.m+1).padStart(2,'0')}-${String(cell.d).padStart(2,'0')}`;
    const jsDate = new Date(cell.y, cell.m, cell.d);
    const isWeekend = jsDate.getDay()===0 || jsDate.getDay()===6;
    const isToday = curDateStr === new Date().toISOString().split('T')[0];

    const hol = COMPANY_HOLIDAYS.find(h => h.date === curDateStr);
    
    // Find leaves overlapping this day
    const dayLeaves = activeLeaves.filter(lv => {
      return curDateStr >= lv.start && curDateStr <= lv.end;
    });

    let bkgdStyle = 'background:var(--bg-card);';
    if (isWeekend) bkgdStyle = 'background:rgba(255,255,255,0.01);';
    if (isToday) bkgdStyle += 'border:2px solid var(--primary);';
    
    html += `<div class="lc-day-cell ${cell.isOther ? 'other-month' : ''}" style="${bkgdStyle}">
      <div class="lc-date-number ${isToday ? 'text-primary' : ''}">${cell.d}</div>`;
      
    if (hol) {
      html += `<div class="lc-leave-strip holiday"><i class="fas fa-star"></i> ${hol.name}</div>`;
    }

    if (!isWeekend) {
      dayLeaves.forEach(lv => {
        let sc = lv.type === 'Sick' ? 'sick' : lv.type === 'Casual' ? 'casual' : 'annual';
        html += `<div class="lc-leave-strip ${sc}" title="${lv.name} - ${lv.type}">
          <div style="width:14px;height:14px;background:rgba(255,255,255,0.2);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:0.55rem;color:inherit;flex-shrink:0;">
            ${lv.name.split(' ').map(n=>n[0]).join('').substring(0,2)}
          </div>
          ${lv.name.split(' ')[0]}
        </div>`;
      });
    }

    html += `</div>`;
  });

  grid.innerHTML = html;
};

// Simple pseudo-ICS export
window.exportCalendar = function() {
  let ics = 'BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//EmpTrack//Leave Calendar//EN\n';
  COMPANY_HOLIDAYS.forEach(h => {
    let y = h.date.replace(/-/g, '');
    ics += `BEGIN:VEVENT\nDTSTART;VALUE=DATE:${y}\nSUMMARY:[Holiday] ${h.name}\nEND:VEVENT\n`;
  });
  ics += 'END:VCALENDAR';
  
  const blob = new Blob([ics],{type:'text/calendar'});
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href=url; a.download='EmpTrack_Team_Leaves.ics'; a.click();
  URL.revokeObjectURL(url);
};
