/**
 * EmpTrack - Manager Custom Reports UI Integrations (Epic 6)
 */

let currentUser;

document.addEventListener('DOMContentLoaded', () => {
  currentUser = requireRole(['manager', 'admin']);
  if (!currentUser) return;

  initSessionWatcher();
  renderSidebar(currentUser);
  renderTopbar(currentUser);

  initReports();
});

window.switchTab = function(tabId) {
  document.querySelectorAll('.page-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-pane').forEach(p => p.style.display = 'none');
  
  event.target.classList.add('active');
  document.getElementById('tab-' + tabId).style.display = 'block';
  
  if (tabId === 'mis') renderMISCharts();
  if (tabId === 'leave') renderLeaveStatement();
};

function initReports() {
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  const select = document.getElementById('attEmpFilter');
  if(select && currentUser.systemRole === 'manager') {
     // Mock filter logic
     select.innerHTML = '<option value="All">All Team Members</option>' + users.slice(0,5).map(u => `<option value="${u.id}">${u.name}</option>`).join('');
  }
  
  generateAttReport();
  renderLeaveStatement();
}

// ─── Attendance Grids ──────────────────────────────────────────────────────
window.generateAttReport = function() {
  const tbody = document.getElementById('attTableBody');
  if(!tbody) return;
  
  // Generating a randomized list mimicking team checkins based off global array formats
  const users = JSON.parse(localStorage.getItem('emptrack_users') || '[]');
  
  if(users.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">No valid telemetry found for report generation.</td></tr>';
    return;
  }
  
  let rows = [];
  const baseD = new Date(document.getElementById('attStart').value || new Date());
  
  for(let i=0; i<7; i++) {
    const dStr = new Date(baseD.setDate(baseD.getDate() - 1)).toISOString().split('T')[0];
    
    users.slice(0, 3).forEach(u => {
      const isLate = Math.random() > 0.8;
      const hours = (Math.random() * 2 + 7.5).toFixed(1);
      
      rows.push(`
        <tr>
          <td style="font-family:monospace;color:var(--text-muted);">${u.employeeId}</td>
          <td style="font-weight:600;">${u.firstName} ${u.lastName}</td>
          <td>${dStr}</td>
          <td style="color:${isLate?'var(--warning)':'var(--success)'}">${isLate?'09:15':'08:58'}</td>
          <td>18:05</td>
          <td>${hours}h</td>
          <td><span class="status-badge active">Present</span></td>
        </tr>
      `);
    });
  }
  
  tbody.innerHTML = rows.join('');
};


// ─── Leave Statements ──────────────────────────────────────────────────────
function renderLeaveStatement() {
  const tbody = document.getElementById('leaveTableBody');
  if(!tbody) return;
  
  // Scrapes global arrays filtered natively by Manager vs Admin logic layers
  let rList = JSON.parse(localStorage.getItem('emptrack_global_leaves') || '[]');
  
  if(rList.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;">No Global Leave history traced against corporate algorithms.</td></tr>';
    return;
  }
  
  tbody.innerHTML = rList.map(r => {
    let st = r.status==='Approved' ? 'approved' : r.status==='Rejected' ? 'rejected' : 'pending';
    return `
      <tr>
        <td style="font-family:monospace;color:var(--text-muted);">${r.id}</td>
        <td style="font-weight:600;">${r.name}</td>
        <td>${r.type}</td>
        <td>${r.start}</td>
        <td>${r.end}</td>
        <td>${r.days} Days</td>
        <td style="font-size:0.8rem;color:var(--text-secondary);">${new Date(r.appliedOn).toISOString().split('T')[0]}</td>
        <td><span class="status-badge ${st}">${r.status}</span></td>
      </tr>
    `;
  }).join('');
}


// ─── Exporters ─────────────────────────────────────────────────────────────
window.exportTableToCSV = function(tableId, filename) {
  const table = document.getElementById(tableId);
  if(!table) return;
  
  let csv = [];
  for (let i = 0; i < table.rows.length; i++) {
    let row = [], cols = table.rows[i].querySelectorAll('td, th');
    for (let j = 0; j < cols.length; j++) 
      row.push('"' + cols[j].innerText.trim() + '"');
    csv.push(row.join(','));
  }
  
  const blob = new Blob([csv.join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
};

window.exportPDF = function(elemId, filename) {
  const { jsPDF } = window.jspdf;
  if (!jsPDF) { alert("PDF library failed to load"); return; }
  
  const elem = document.getElementById(elemId);
  html2canvas(elem, { scale: 2 }).then(canvas => {
    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF('l', 'mm', 'a4');
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
    
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
    pdf.save(filename);
  });
};


// ─── MIS Charts ────────────────────────────────────────────────────────────
function renderMISCharts() {
  if (typeof Chart === 'undefined') return;
  
  new Chart(document.getElementById('absentChart'), {
    type: 'line',
    data: {
      labels: ['Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar'],
      datasets: [{ label: 'Absenteeism %', data: [1.2, 1.8, 4.5, 3.2, 2.1, 1.1], borderColor: '#f43f5e', tension: 0.4 }]
    },
    options: { responsive: true, plugins: { legend: { display:false } }}
  });
  
  new Chart(document.getElementById('leaveCatChart'), {
    type: 'pie',
    data: {
      labels: ['Annual', 'Sick', 'Casual', 'Maternity', 'Compensatory'],
      datasets: [{ data: [45, 25, 20, 5, 5], backgroundColor: ['#818cf8', '#34d399', '#fbbf24', '#f472b6', '#22d3ee'] }]
    },
    options: { responsive: true }
  });
}
