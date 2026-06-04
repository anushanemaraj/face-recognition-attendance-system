// ===== DATA =====
let employees = [];
let filteredEmps = [];
let empPage = 1;
const EMP_PER_PAGE = 8;

let attendance = [];
let filteredAtt = [];
let attPage = 1;
const ATT_PER_PAGE = 8;

let camStream = null;
let capCount = 0;
let capturedImages = [];

let notifications = [];

let summaryData = {
  total_employees: 0,
  present: 0,
  absent: 0,
  attendance_percentage: 0
};

// ===== INIT =====
function init() {
  console.log("[DEBUG] Initializing page scripts");
  const d = new Date();
  const el = document.getElementById('today-date');
  if (el) {
    el.textContent = d.toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }

  loadSummary();
  loadEmployees();
  loadAttendance();

  initDashboard();
  initTopSearch();
  renderNotifications();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

// ===== LOAD REAL BACKEND DATA =====
async function loadSummary() {
  try {
    const res = await fetch('/api/summary');
    const result = await res.json();

    if (result.success) {
      summaryData = result.data;

      const totalEl = document.getElementById('total-emps');
      const presentEl = document.getElementById('present-today');
      const absentEl = document.getElementById('absent-today');
      const percentEl = document.getElementById('attendance-percent');

      if (totalEl) totalEl.setAttribute('data-target', summaryData.total_employees);
      if (presentEl) presentEl.setAttribute('data-target', summaryData.present);
      if (absentEl) absentEl.setAttribute('data-target', summaryData.absent);
      if (percentEl) percentEl.setAttribute('data-target', Math.round(summaryData.attendance_percentage));
      
      animateNums();
    }
  } catch (error) {
    console.error('[ERROR] Error loading summary:', error);
  }
}

async function loadEmployees() {
  try {
    const res = await fetch('/api/employees');
    const result = await res.json();

    if (result.success) {
      employees = result.data.map(emp => ({
        id: emp.employee_id,
        name: emp.name,
        dept: emp.department,
        email: emp.email || '-',
        phone: emp.phone || '-',
        created_at: emp.created_at || '-'
      }));

      filteredEmps = [...employees];
    }
  } catch (error) {
    console.error('[ERROR] Error loading employees:', error);
  }
}

async function loadAttendance() {
  try {
    const res = await fetch('/api/attendance');
    const result = await res.json();

    if (result.success) {
      attendance = result.data.map(row => ({
        empId: row.employee_id,
        name: row.name,
        dept: row.department,
        date: row.date,
        timeIn: row.login_time || '—',
        timeOut: row.logout_time || '—',
        status: row.status
      }));

      filteredAtt = [...attendance];
    }
  } catch (error) {
    console.error('[ERROR] Error loading attendance:', error);
  }
}

// ===== NAVIGATION =====
function goTo(page, el) {
  console.log(`[DEBUG] goTo called for page: ${page}`);
  
  // Update UI active state
  document.querySelectorAll('.s-item').forEach(i => i.classList.remove('active'));
  if (el) el.classList.add('active');

  // Switch sections
  document.querySelectorAll('.sec').forEach(s => s.classList.remove('active'));
  const sec = document.getElementById('sec-' + page);
  if (sec) {
    sec.classList.add('active');
  } else {
    console.warn(`[WARN] Section sec-${page} not found`);
  }

  // Refresh data for specific pages
  if (page === 'employees') renderEmps();
  if (page === 'attendance') renderAtt();
  if (page === 'analytics') initAnalytics();
  if (page === 'reports') renderReport(employees);

  document.getElementById('sidebar').classList.remove('mob-open');
}

// ===== SIDEBAR =====
let collapsed = false;

function toggleSidebar() {
  collapsed = !collapsed;
  document.getElementById('sidebar').classList.toggle('collapsed', collapsed);
  document.getElementById('main').classList.toggle('expanded', collapsed);
  document.getElementById('toggle-icon').className = collapsed ? 'fas fa-chevron-right' : 'fas fa-chevron-left';
}

function toggleMob() {
  document.getElementById('sidebar').classList.toggle('mob-open');
}

function doLogout() {
  toast('Logging out...', 'info');
  setTimeout(() => {
    window.location.href = "/logout";
  }, 600);
}

// ===== DASHBOARD =====
function initDashboard() {
  console.log("[DEBUG] initDashboard called");
  animateNums();
  drawDashCharts();
  renderRecent();
  renderEmps();
  renderAtt();
  renderReport(employees);
}

function animateNums() {
  document.querySelectorAll('.stat-num[data-target]').forEach(el => {
    const target = parseInt(el.dataset.target) || 0;
    let cur = 0;
    const step = Math.ceil(target / 50) || 1;

    const t = setInterval(() => {
      cur = Math.min(cur + step, target);
      el.textContent = cur;
      if (cur >= target) clearInterval(t);
    }, 25);
  });
}

const CHART_OPTS = (type) => ({
  responsive: true,
  plugins: {
    legend: { display: false },
    tooltip: {
      backgroundColor: '#ffffff',
      titleColor: '#111827',
      bodyColor: '#334155',
      borderColor: '#e5e7eb',
      borderWidth: 1
    }
  },
  scales: type === 'doughnut' ? undefined : {
    x: {
      grid: { color: '#e5e7eb' },
      ticks: { color: '#64748b', font: { family: 'Inter', size: 11 } }
    },
    y: {
      grid: { color: '#e5e7eb' },
      ticks: { color: '#64748b', font: { family: 'Inter', size: 11 } }
    }
  }
});

function drawDashCharts() {
  const last7Days = [];
  const presentCounts = [];
  const absentCounts = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);

    const iso = d.toISOString().split('T')[0];
    const label = d.toLocaleDateString('en', { weekday: 'short' });

    last7Days.push(label);

    const dayRecords = attendance.filter(r => r.date === iso);
    const present = dayRecords.filter(r => r.status === 'Present').length;
    const absent = Math.max(employees.length - present, 0);

    presentCounts.push(present);
    absentCounts.push(absent);
  }

  newChart('weekChart', 'bar', {
    labels: last7Days,
    datasets: [
      {
        label: 'Present',
        data: presentCounts,
        backgroundColor: 'rgba(37,99,235,0.8)',
        borderRadius: 5,
        borderSkipped: false
      },
      {
        label: 'Absent',
        data: absentCounts,
        backgroundColor: 'rgba(220,38,38,0.6)',
        borderRadius: 5,
        borderSkipped: false
      }
    ]
  });

  newChart('pieChart', 'doughnut', {
    labels: ['Present', 'Absent'],
    datasets: [{
      data: [summaryData.present, summaryData.absent],
      backgroundColor: ['#2563eb', '#dc2626'],
      borderWidth: 0,
      hoverOffset: 6
    }]
  }, true);

  const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthPercentages = new Array(12).fill(0);

  for (let m = 0; m < 12; m++) {
    const monthRecords = attendance.filter(r => {
      const dt = new Date(r.date);
      return dt.getMonth() === m && dt.getFullYear() === new Date().getFullYear();
    });

    const present = monthRecords.filter(r => r.status === 'Present').length;
    const absent = monthRecords.filter(r => r.status === 'Absent').length;
    const total = present + absent;

    monthPercentages[m] = total > 0 ? Math.round((present / total) * 100) : 0;
  }

  newChart('monthChart', 'line', {
    labels: monthLabels,
    datasets: [{
      label: 'Attendance %',
      data: monthPercentages,
      borderColor: '#2563eb',
      backgroundColor: 'rgba(37,99,235,0.08)',
      fill: true,
      tension: 0.4,
      pointBackgroundColor: '#2563eb',
      pointRadius: 3
    }]
  });
}

function newChart(id, type, data, isDoughnut) {
  const el = document.getElementById(id);
  if (!el) return;

  if (el._chart) el._chart.destroy();

  const opts = isDoughnut
    ? {
        responsive: true,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              color: '#64748b',
              padding: 10,
              font: { family: 'Inter', size: 11 }
            }
          },
          tooltip: {
            backgroundColor: '#ffffff',
            titleColor: '#111827',
            bodyColor: '#334155'
          }
        },
        cutout: '68%'
      }
    : CHART_OPTS(type);

  el._chart = new Chart(el, { type, data, options: opts });
}

function renderRecent() {
  const today = new Date().toISOString().split('T')[0];
  const rows = attendance.filter(r => r.date === today && r.status !== 'Absent').slice(0, 6);
  const b = document.getElementById('recent-body');
  if (!b) return;

  b.innerHTML = rows.map(r => `
    <tr>
      <td><strong>${r.name}</strong><br><span style="font-size:11px;color:#64748b">${r.empId}</span></td>
      <td>${r.dept}</td>
      <td>${r.timeIn}</td>
      <td><span class="badge ${r.status.toLowerCase()}">${r.status}</span></td>
    </tr>
  `).join('');
}

// ===== EMPLOYEES =====
function renderEmps() {
  const b = document.getElementById('emp-body');
  if (!b) return;

  const start = (empPage - 1) * EMP_PER_PAGE;
  const data = filteredEmps.slice(start, start + EMP_PER_PAGE);

  if (data.length === 0) {
    b.innerHTML = `
      <tr>
        <td colspan="6" style="text-align:center;padding:25px;color:#64748b;font-weight:600">
          <i class="fas fa-search" style="margin-right:6px"></i>
          No employees found
        </td>
      </tr>
    `;
  } else {
    b.innerHTML = data.map(e => `
      <tr>
        <td><span class="id-badge">${e.id}</span></td>
        <td><strong>${e.name}</strong></td>
        <td>${e.dept}</td>
        <td>${e.email}</td>
        <td>${e.phone}</td>
        <td>
          <div class="act-btns">
            <button class="act-btn" onclick="viewEmp('${e.id}')" title="View Profile"><i class="fas fa-eye"></i></button>
            <button class="act-btn edit" onclick="editEmp('${e.id}')" title="Edit"><i class="fas fa-pen"></i></button>
            <button class="act-btn del" onclick="delEmp('${e.id}')" title="Delete"><i class="fas fa-trash"></i></button>
          </div>
        </td>
      </tr>
    `).join('');
  }

  renderPager('emp-pager', filteredEmps.length, EMP_PER_PAGE, empPage, p => {
    empPage = p;
    renderEmps();
  });
}
function filterEmps() {
  const q = (document.getElementById('emp-search')?.value || '').toLowerCase();
  const d = document.getElementById('dept-filter')?.value || '';

  filteredEmps = employees.filter(e =>
    (e.name.toLowerCase().includes(q) ||
      e.id.toLowerCase().includes(q) ||
      e.email.toLowerCase().includes(q)) &&
    (!d || e.dept === d)
  );

  empPage = 1;
  renderEmps();
}

async function addEmp() {
  console.log("[DEBUG] addEmp triggered");
  const id = document.getElementById('ne-id').value.trim();
  const name = document.getElementById('ne-name').value.trim();
  const dept = document.getElementById('ne-dept').value;
  const email = document.getElementById('ne-email').value.trim();
  const phone = document.getElementById('ne-phone').value.trim();

  if (!id || !name || !dept) {
    toast('Fill in required fields', 'error');
    return;
  }

  try {
    const res = await fetch('/api/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employee_id: id,
        name: name,
        department: dept,
        email: email,
        phone: phone
      })
    });

    const result = await res.json();

    if (result.success) {
      console.log("[DEBUG] Employee added successfully via modal");
      await loadEmployees();
      await loadSummary();
      filteredEmps = [...employees];
      renderEmps();
      closeModal('emp-modal');
      
      // Clear fields
      document.getElementById('ne-id').value = '';
      document.getElementById('ne-name').value = '';
      document.getElementById('ne-email').value = '';
      document.getElementById('ne-phone').value = '';

      addNotification('green', 'fa-user-plus', `${name} added successfully`, 'Just now');
      toast(`${name} added successfully`, 'success');
    } else {
      addNotification('amber', 'fa-exclamation-triangle', result.message || 'Add employee failed', 'Just now');
      toast(result.message || 'Failed to add employee', 'error');
    }
  } catch (error) {
    console.error('[ERROR] Error adding employee:', error);
    toast('Server error while adding employee', 'error');
  }
}

async function delEmp(id) {
  if (!confirm('Delete this employee?')) return;

  try {
    const res = await fetch(`/api/employees/${id}`, {
      method: 'DELETE'
    });

    const result = await res.json();

    if (result.success) {
      await loadEmployees();
      await loadSummary();
      await loadAttendance();
      filteredEmps = [...employees];
      filteredAtt = [...attendance];
      renderEmps();
      renderAtt();
      drawDashCharts();
      initAnalytics();
      renderReport(employees);
      addNotification('red', 'fa-trash', `Employee ${id} deleted`, 'Just now');
      toast('Employee deleted successfully', 'success');
    } else {
      toast(result.message || 'Failed to delete employee', 'error');
    }
  } catch (error) {
    console.error('[ERROR] Error deleting employee:', error);
    toast('Server error while deleting employee', 'error');
  }
}

async function editEmp(id) {
  const emp = employees.find(e => e.id === id);

  if (!emp) {
    toast('Employee not found', 'error');
    return;
  }

  const name = prompt('Enter employee name:', emp.name);
  if (name === null) return;

  const dept = prompt('Enter department:', emp.dept);
  if (dept === null) return;

  const email = prompt('Enter email:', emp.email === '-' ? '' : emp.email);
  if (email === null) return;

  const phone = prompt('Enter phone:', emp.phone === '-' ? '' : emp.phone);
  if (phone === null) return;

  if (!name.trim() || !dept.trim()) {
    toast('Name and department are required', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/employees/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        department: dept.trim(),
        email: email.trim(),
        phone: phone.trim()
      })
    });

    const result = await res.json();

    if (result.success) {
      await loadEmployees();
      filteredEmps = [...employees];
      renderEmps();
      renderReport(employees);
      initAnalytics();
      addNotification('blue', 'fa-pen', `Employee ${id} updated`, 'Just now');
      toast('Employee updated successfully', 'success');
    } else {
      toast(result.message || 'Failed to update employee', 'error');
    }
  } catch (error) {
    console.error('[ERROR] Error updating employee:', error);
    toast('Server error while updating employee', 'error');
  }
}

function viewEmp(id) {
  const emp = employees.find(e => e.id === id);
  if (!emp) {
    toast('Employee not found', 'error');
    return;
  }

  const empAttendance = attendance.filter(a => a.empId === id);
  const presentCount = empAttendance.filter(a => a.status === 'Present').length;
  const absentCount = empAttendance.filter(a => a.status === 'Absent').length;
  const latest = empAttendance[empAttendance.length - 1];

  const content = document.getElementById('emp-profile-content');
  if (!content) return;

  content.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px">
      <div class="profile-item">
        <span>Employee ID</span>
        <strong>${emp.id}</strong>
      </div>
      <div class="profile-item">
        <span>Full Name</span>
        <strong>${emp.name}</strong>
      </div>
      <div class="profile-item">
        <span>Department</span>
        <strong>${emp.dept}</strong>
      </div>
      <div class="profile-item">
        <span>Email</span>
        <strong>${emp.email}</strong>
      </div>
      <div class="profile-item">
        <span>Phone</span>
        <strong>${emp.phone}</strong>
      </div>
      <div class="profile-item">
        <span>Created At</span>
        <strong>${emp.created_at}</strong>
      </div>
      <div class="profile-item">
        <span>Present Days</span>
        <strong>${presentCount}</strong>
      </div>
      <div class="profile-item">
        <span>Absent Days</span>
        <strong>${absentCount}</strong>
      </div>
      <div class="profile-item">
        <span>Last Login</span>
        <strong>${latest ? latest.timeIn : '—'}</strong>
      </div>
      <div class="profile-item">
        <span>Last Logout</span>
        <strong>${latest ? latest.timeOut : '—'}</strong>
      </div>
    </div>
    <div style="margin-top:16px">
      <h3 style="margin-bottom:10px">Recent Attendance</h3>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead>
            <tr>
              <th>Date</th>
              <th>Login Time</th>
              <th>Logout Time</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${
              empAttendance.length
                ? empAttendance.slice(-5).reverse().map(r => `
                  <tr>
                    <td>${r.date}</td>
                    <td>${r.timeIn}</td>
                    <td>${r.timeOut}</td>
                    <td><span class="badge ${r.status.toLowerCase()}">${r.status}</span></td>
                  </tr>
                `).join('')
                : `<tr><td colspan="4">No attendance records found</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;

  openModal('emp-profile-modal');
}

// ===== ATTENDANCE =====
function renderAtt() {
  const b = document.getElementById('att-body');
  if (!b) return;

  const start = (attPage - 1) * ATT_PER_PAGE;
  const data = filteredAtt.slice(start, start + ATT_PER_PAGE);

  b.innerHTML = data.map(r => `
    <tr>
      <td><span class="id-badge">${r.empId}</span></td>
      <td><strong>${r.name}</strong></td>
      <td>${r.dept}</td>
      <td>${r.date}</td>
      <td>${r.timeIn}</td>
      <td>${r.timeOut}</td>
      <td><span class="badge ${r.status.toLowerCase()}">${r.status}</span></td>
    </tr>
  `).join('');

  renderPager('att-pager', filteredAtt.length, ATT_PER_PAGE, attPage, p => {
    attPage = p;
    renderAtt();
  });
}

function filterAtt() {
  const date = document.getElementById('att-date')?.value || '';
  const dept = document.getElementById('att-dept')?.value || '';
  const status = document.getElementById('att-status')?.value || '';
  const search = (document.getElementById('att-search')?.value || '').toLowerCase();

  filteredAtt = attendance.filter(r =>
    (!date || r.date === date) &&
    (!dept || r.dept === dept) &&
    (!status || r.status === status) &&
    (!search || r.name.toLowerCase().includes(search) || r.empId.toLowerCase().includes(search))
  );

  attPage = 1;
  renderAtt();
  toast(filteredAtt.length + ' records found', 'info');
}

function clearAtt() {
  ['att-date', 'att-dept', 'att-status', 'att-search'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });

  filteredAtt = [...attendance];
  attPage = 1;
  renderAtt();
}

// ===== PAGINATION =====
function renderPager(id, total, per, cur, cb) {
  const el = document.getElementById(id);
  if (!el) return;

  const pages = Math.ceil(total / per);
  if (pages <= 1) {
    el.innerHTML = '';
    return;
  }

  let html = `<span style="font-size:12px;color:#64748b;margin-right:8px">Page ${cur} of ${pages}</span>`;
  html += `<button class="pg-btn" onclick="(${cb.toString()})(${Math.max(1, cur - 1)})" ${cur === 1 ? 'disabled' : ''}><i class="fas fa-chevron-left"></i></button>`;

  for (let p = Math.max(1, cur - 2); p <= Math.min(pages, cur + 2); p++) {
    html += `<button class="pg-btn ${p === cur ? 'active' : ''}" onclick="(${cb.toString()})(${p})">${p}</button>`;
  }

  html += `<button class="pg-btn" onclick="(${cb.toString()})(${Math.min(pages, cur + 1)})" ${cur === pages ? 'disabled' : ''}><i class="fas fa-chevron-right"></i></button>`;
  el.innerHTML = html;
}

// ===== FACE REGISTRATION =====
async function registerEmployee() {
  console.log("[DEBUG] registerEmployee (face-reg section) triggered");
  const id = document.getElementById('reg-id')?.value.trim();
  const name = document.getElementById('reg-name')?.value.trim();
  const dept = document.getElementById('reg-dept')?.value.trim();
  const email = document.getElementById('reg-email')?.value.trim();
  const phone = document.getElementById('reg-phone')?.value.trim();

  if (!id || !name || !dept) {
    toast('Please fill required employee details', 'error');
    return;
  }

  try {
    const res = await fetch('/api/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employee_id: id,
        name: name,
        department: dept,
        email: email,
        phone: phone
      })
    });

    const result = await res.json();

    if (result.success) {
      toast('Employee info added. Now capture and save face data.', 'success');
      addNotification('green', 'fa-user-plus', `${name} registered. Awaiting face data.`, 'Just now');
      
      // DO NOT clear form or stop camera yet. Let the user capture face data for this ID.
      await loadEmployees();
      await loadSummary();
      filteredEmps = [...employees];
    } else {
      addNotification('amber', 'fa-exclamation-triangle', result.message || 'Registration failed', 'Just now');
      toast(result.message || 'Employee registration failed', 'error');
    }

  } catch (error) {
    console.error('[ERROR] Error registering employee:', error);
    toast('Server error while registering employee', 'error');
  }
}

async function openCam() {
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ 
      video: { 
        width: { ideal: 1280 }, 
        height: { ideal: 720 } 
      } 
    });
    const v = document.getElementById('cam-feed');
    v.srcObject = camStream;
    v.onloadedmetadata = () => {
      v.play();
      v.style.display = 'block';
    };
    
    document.getElementById('cam-idle').style.display = 'none';
    document.getElementById('cap-btn').disabled = false;
    document.getElementById('stop-cam').disabled = false;
    document.getElementById('open-cam').disabled = true;
    setCapStatus('rgba(37,99,235,0.12)', '#2563eb', 'Camera active — ready to capture');
    toast('Camera opened', 'success');
  } catch (e) {
    console.error('[ERROR] Camera access denied:', e);
    toast('Camera access denied', 'error');
  }
}

function stopCam() {
  if (camStream) {
    camStream.getTracks().forEach(t => t.stop());
    camStream = null;
  }

  const v = document.getElementById('cam-feed');
  if (v) {
    v.srcObject = null;
    v.style.display = 'none';
  }
  const idle = document.getElementById('cam-idle');
  if (idle) idle.style.display = 'flex';
  
  document.getElementById('cap-btn').disabled = true;
  document.getElementById('stop-cam').disabled = true;
  document.getElementById('open-cam').disabled = false;
  setCapStatus('#f1f5f9', '#64748b', 'Camera stopped');
}

function captureImg() {
  if (capCount >= 5) {
    toast('Max 5 images', 'error');
    return;
  }

  const v = document.getElementById('cam-feed');
  const c = document.getElementById('snap-canvas');
  
  // Use full video resolution
  c.width = v.videoWidth || 640;
  c.height = v.videoHeight || 480;

  console.log(`[DEBUG] Capturing image at ${c.width}x${c.height}`);

  const ctx = c.getContext('2d');
  ctx.drawImage(v, 0, 0, c.width, c.height);

  // Use high quality JPEG (0.95)
  const url = c.toDataURL('image/jpeg', 0.95);
  capturedImages.push(url);

  capCount++;
  const slots = document.querySelectorAll('.prev-slot');
  if (slots[capCount - 1]) {
    slots[capCount - 1].innerHTML = `<img src="${url}"/>`;
    slots[capCount - 1].classList.add('filled');
  }

  document.getElementById('cap-count').textContent = capCount;
  document.getElementById('cap-bar').style.width = (capCount / 5 * 100) + '%';
  setCapStatus('rgba(5,150,105,0.12)', '#059669', capCount + ' image(s) captured');
  toast('Image ' + capCount + ' captured', 'success');

  if (capCount >= 5) document.getElementById('cap-btn').disabled = true;
}

function setCapStatus(bg, color, text) {
  const el = document.getElementById('cap-status');
  if (el) {
    el.innerHTML = `<span style="background:${bg};color:${color};padding:5px 10px;border-radius:5px;font-size:12px;font-weight:600">${text}</span>`;
  }
}

async function saveFace() {
  const id = document.getElementById('reg-id')?.value.trim();

  if (!id) {
    toast('Enter Employee ID first', 'error');
    return;
  }

  if (capturedImages.length === 0) {
    toast('Capture at least 1 image', 'error');
    return;
  }

  try {
    console.log(`[DEBUG] Saving ${capturedImages.length} images for employee ${id}`);
    const res = await fetch('/api/save-face', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        employee_id: id,
        images: capturedImages
      })
    });

    const result = await res.json();

    if (result.success) {
      toast(result.message || 'Face data saved successfully', 'success');
      addNotification('green', 'fa-user-check', `Face data saved for ${id}`, 'Just now');
      
      // Now that everything is saved, we can clear the form
      clearCaps();
      document.getElementById('reg-id').value = '';
      document.getElementById('reg-name').value = '';
      document.getElementById('reg-dept').value = '';
      document.getElementById('reg-email').value = '';
      document.getElementById('reg-phone').value = '';
      stopCam();
      
      // Go to employees list to see the new entry
      goTo('employees');
    } else {
      toast(result.message || 'Failed to save face data', 'error');
    }
  } catch (error) {
    console.error('[ERROR] Error saving face data:', error);
    toast('Server error while saving face data', 'error');
  }
}

function genEncoding() {
  if (capCount === 0) {
    toast('No images to encode', 'error');
    return;
  }

  setCapStatus('rgba(37,99,235,0.12)', '#2563eb', 'Generating encoding...');
  setTimeout(() => {
    setCapStatus('rgba(5,150,105,0.12)', '#059669', 'Encoding generated successfully');
    addNotification('blue', 'fa-microchip', 'Face encoding generated', 'Just now');
    toast('Encoding generated', 'success');
  }, 1200);
}

function clearCaps() {
  capCount = 0;
  capturedImages = [];
  const countEl = document.getElementById('cap-count');
  if (countEl) countEl.textContent = '0';
  const barEl = document.getElementById('cap-bar');
  if (barEl) barEl.style.width = '0%';

  document.querySelectorAll('.prev-slot').forEach(s => {
    s.innerHTML = '<i class="fas fa-image"></i>';
    s.classList.remove('filled');
  });

  if (camStream) document.getElementById('cap-btn').disabled = false;
  setCapStatus('#f1f5f9', '#64748b', 'Awaiting capture');
  toast('Captured images cleared', 'info');
}

function uploadImg(e) {
  const file = e?.target?.files?.[0];
  if (!file) return;

  if (capCount >= 5) {
    toast('Max 5 images', 'error');
    e.target.value = '';
    return;
  }

  const img = new Image();
  img.onload = function() {
    const c = document.getElementById('snap-canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');

    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);

    const url = c.toDataURL('image/jpeg', 0.95);
    capturedImages.push(url);
    capCount++;

    const slots = document.querySelectorAll('.prev-slot');
    if (slots[capCount - 1]) {
      slots[capCount - 1].innerHTML = `<img src="${url}"/>`;
      slots[capCount - 1].classList.add('filled');
    }

    document.getElementById('cap-count').textContent = capCount;
    document.getElementById('cap-bar').style.width = (capCount / 5 * 100) + '%';
    setCapStatus('rgba(5,150,105,0.12)', '#059669', 'Image uploaded');
    toast('Image uploaded', 'success');

    if (capCount >= 5) document.getElementById('cap-btn').disabled = true;
    e.target.value = '';
  };

  img.onerror = function() {
    toast('Invalid image file', 'error');
    e.target.value = '';
  };

  img.src = URL.createObjectURL(file);
}

// ===== ANALYTICS =====
function initAnalytics() {
  console.log("[DEBUG] initAnalytics called");
  setTimeout(() => {
    const last30Days = [];
    const dailyPresent = [];

    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);

      const iso = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('en', { month: 'short', day: 'numeric' });

      last30Days.push(label);

      const dayRecords = attendance.filter(r => r.date === iso);
      const present = dayRecords.filter(r => r.status === 'Present').length;
      dailyPresent.push(present);
    }

    const totalEl = document.getElementById('analytics-total');
    const presentEl = document.getElementById('analytics-present');
    const absentEl = document.getElementById('analytics-absent');
    const percentEl = document.getElementById('analytics-percent');

    if (totalEl) totalEl.textContent = summaryData.total_employees;
    if (presentEl) presentEl.textContent = summaryData.present;
    if (absentEl) absentEl.textContent = summaryData.absent;
    if (percentEl) percentEl.textContent = `${Math.round(summaryData.attendance_percentage)}%`;

    newChart('a-daily', 'line', {
      labels: last30Days,
      datasets: [{
        label: 'Present',
        data: dailyPresent,
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37,99,235,0.07)',
        fill: true,
        tension: 0.4,
        pointRadius: 2,
        pointBackgroundColor: '#2563eb'
      }]
    });

    newChart('a-pie', 'doughnut', {
      labels: ['Present', 'Absent'],
      datasets: [{
        data: [summaryData.present, summaryData.absent],
        backgroundColor: ['#2563eb', '#dc2626'],
        borderWidth: 0,
        hoverOffset: 6
      }]
    }, true);

    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyPresent = new Array(12).fill(0);
    const monthlyAbsent = new Array(12).fill(0);

    attendance.forEach(r => {
      const dt = new Date(r.date);
      if (dt.getFullYear() === new Date().getFullYear()) {
        const monthIndex = dt.getMonth();
        if (r.status === 'Present') monthlyPresent[monthIndex]++;
        if (r.status === 'Absent') monthlyAbsent[monthIndex]++;
      }
    });

    newChart('a-month', 'bar', {
      labels: monthLabels,
      datasets: [
        {
          label: 'Present',
          data: monthlyPresent,
          backgroundColor: 'rgba(37,99,235,0.8)',
          borderRadius: 4
        },
        {
          label: 'Absent',
          data: monthlyAbsent,
          backgroundColor: 'rgba(220,38,38,0.6)',
          borderRadius: 4
        }
      ]
    });

    const deptMap = {};
    employees.forEach(e => {
      if (!deptMap[e.dept]) {
        deptMap[e.dept] = { total: 0, present: 0 };
      }
      deptMap[e.dept].total += 1;
    });

    const today = new Date().toISOString().split('T')[0];
    const todayRecords = attendance.filter(r => r.date === today && r.status === 'Present');

    todayRecords.forEach(r => {
      if (!deptMap[r.dept]) {
        deptMap[r.dept] = { total: 0, present: 0 };
      }
      deptMap[r.dept].present += 1;
    });

    const deptLabels = Object.keys(deptMap);
    const deptPercentages = deptLabels.map(dept => {
      const total = deptMap[dept].total;
      const present = deptMap[dept].present;
      return total > 0 ? Math.round((present / total) * 100) : 0;
    });

    const deptOpts = { ...CHART_OPTS('bar'), indexAxis: 'y' };
    const el = document.getElementById('a-dept');
    if (el) {
      if (el._chart) el._chart.destroy();
      el._chart = new Chart(el, {
        type: 'bar',
        data: {
          labels: deptLabels.length ? deptLabels : ['No Data'],
          datasets: [{
            label: '%',
            data: deptPercentages.length ? deptPercentages : [0],
            backgroundColor: ['#2563eb', '#7c3aed', '#059669', '#d97706', '#dc2626'],
            borderRadius: 5
          }]
        },
        options: deptOpts
      });
    }
  }, 100);
}

// ===== REPORTS =====
function renderReport(data) {
  const b = document.getElementById('rep-body');
  if (!b) return;

  b.innerHTML = data.map(emp => {
    const recs = attendance.filter(r => r.empId === emp.id);
    const p = recs.filter(r => r.status === 'Present').length;
    const a = recs.filter(r => r.status === 'Absent').length;
    const pct = Math.round(p / Math.max(p + a, 1) * 100);

    return `<tr>
      <td><span class="id-badge">${emp.id}</span></td>
      <td><strong>${emp.name}</strong></td>
      <td>${emp.dept}</td>
      <td style="color:#059669;font-weight:600">${p}</td>
      <td style="color:#dc2626;font-weight:600">${a}</td>
      <td><strong>${pct}%</strong></td>
    </tr>`;
  }).join('');
}

function genReport() {
  const dept = document.getElementById('rep-dept')?.value || '';
  const data = dept ? employees.filter(e => e.dept === dept) : employees;
  renderReport(data);

  const b = document.getElementById('rep-badge');
  if (b) {
    b.textContent = data.length + ' records';
    b.style.cssText = 'background:rgba(5,150,105,0.12);color:#059669;padding:3px 10px;border-radius:5px;font-size:11px;font-weight:600';
  }

  addNotification('blue', 'fa-file-alt', 'Report generated', 'Just now');
  toast('Report generated', 'success');
}

function exportCSV() {
  const fromDate = document.getElementById('rep-from')?.value || '';
  const toDate = document.getElementById('rep-to')?.value || '';

  const params = new URLSearchParams();
  if (fromDate) params.append('from_date', fromDate);
  if (toDate) params.append('to_date', toDate);

  window.open(`/api/report/csv?${params.toString()}`, '_blank');
  addNotification('green', 'fa-file-csv', 'CSV export started', 'Just now');
  toast('CSV export started', 'success');
}

// ===== MODALS =====
function openModal(id) {
  console.log(`[DEBUG] openModal: ${id}`);
  const m = document.getElementById(id);
  if (m) m.style.display = 'flex';
}

function closeModal(id) {
  console.log(`[DEBUG] closeModal: ${id}`);
  const m = document.getElementById(id);
  if (m) m.style.display = 'none';
}

// ===== TOP SEARCH =====
function initTopSearch() {
  const searchInput = document.getElementById('top-search');
  const empSearch = document.getElementById('emp-search');
  const statusBox = document.getElementById('top-search-status');

  if (!searchInput) return;

  searchInput.addEventListener('input', function() {
    const q = this.value.trim().toLowerCase();

    // Switch to employees section when searching
    document.querySelectorAll('.s-item').forEach(i => i.classList.remove('active'));
    document.querySelectorAll('.sec').forEach(s => s.classList.remove('active'));

    const sec = document.getElementById('sec-employees');
    if (sec) sec.classList.add('active');

    const menuItems = document.querySelectorAll('.s-item');
    if (menuItems[1]) menuItems[1].classList.add('active');

    if (empSearch) empSearch.value = this.value;

    if (!q) {
      filteredEmps = [...employees];
      empPage = 1;
      renderEmps();

      if (statusBox) {
        statusBox.style.display = 'none';
        statusBox.textContent = '';
      }
      return;
    }

    filteredEmps = employees.filter(e =>
      e.name.toLowerCase().includes(q) ||
      e.id.toLowerCase().includes(q) ||
      e.email.toLowerCase().includes(q) ||
      e.dept.toLowerCase().includes(q)
    );

    empPage = 1;
    renderEmps();

    if (statusBox) {
      statusBox.style.display = 'block';

      if (filteredEmps.length === 0) {
        statusBox.style.color = '#dc2626';
        statusBox.textContent = `No employees found for "${this.value}"`;
      } else if (filteredEmps.length === 1) {
        statusBox.style.color = '#059669';
        statusBox.textContent = `1 employee found for "${this.value}"`;
      } else {
        statusBox.style.color = '#2563eb';
        statusBox.textContent = `${filteredEmps.length} employees found for "${this.value}"`;
      }
    }
  });
}

// ===== NOTIFICATIONS =====
function addNotification(colorClass, iconClass, message, timeText) {
  notifications.unshift({
    colorClass,
    iconClass,
    message,
    timeText
  });

  if (notifications.length > 10) notifications = notifications.slice(0, 10);
  renderNotifications();
}

function renderNotifications() {
  const notifList = document.getElementById('notif-list');
  const notifDot = document.getElementById('notif-dot');
  const notifCount = document.getElementById('notif-count');

  if (!notifList || !notifDot || !notifCount) return;

  if (!notifications.length) {
    notifList.innerHTML = `
      <div class="notif-row unread">
        <div class="n-ico blue"><i class="fas fa-bell"></i></div>
        <div><p style="font-size:12px;margin-bottom:2px">No new notifications</p><small style="color:#6b7280">Just now</small></div>
      </div>
    `;
    notifDot.textContent = '0';
    notifCount.textContent = '0 new';
    return;
  }

  notifList.innerHTML = notifications.map(n => `
    <div class="notif-row unread">
      <div class="n-ico ${n.colorClass}"><i class="fas ${n.iconClass}"></i></div>
      <div>
        <p style="font-size:12px;margin-bottom:2px">${n.message}</p>
        <small style="color:#6b7280">${n.timeText}</small>
      </div>
    </div>
  `).join('');

  notifDot.textContent = String(notifications.length);
  notifCount.textContent = `${notifications.length} new`;
}

function toggleNotif() {
  const n = document.getElementById('notif-box');
  const s = document.getElementById('settings-box');
  if (s) s.style.display = 'none';
  if (n) n.style.display = n.style.display === 'block' ? 'none' : 'block';
}

// ===== SETTINGS =====
function toggleSettings() {
  const s = document.getElementById('settings-box');
  const n = document.getElementById('notif-box');
  if (n) n.style.display = 'none';
  if (s) s.style.display = s.style.display === 'block' ? 'none' : 'block';
}

function openAdminProfileModal() {
  const content = document.getElementById('admin-profile-content');
  if (!content) return;

  content.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px">
      <div class="profile-item">
        <span>Full Name</span>
        <strong>Admin User</strong>
      </div>
      <div class="profile-item">
        <span>Role</span>
        <strong>Super Admin</strong>
      </div>
      <div class="profile-item">
        <span>Email</span>
        <strong>admin@facetrack.io</strong>
      </div>
      <div class="profile-item">
        <span>Phone Number</span>
        <strong>+91 9876543210</strong>
      </div>
      <div class="profile-item">
        <span>Status</span>
        <strong><span class="badge active">Active</span></strong>
      </div>
      <div class="profile-item">
        <span>Department</span>
        <strong>Administration</strong>
      </div>
    </div>
  `;

  openModal('admin-profile-modal');

  const s = document.getElementById('settings-box');
  if (s) s.style.display = 'none';
}

async function openResetSystem() {
  const yes = confirm('Do you want to reset the system? This will clear all data.');
  if (!yes) return;

  try {
    const res = await fetch('/api/reset-system', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clear_dataset: true })
    });

    const result = await res.json();

    if (result.success) {
      addNotification('red', 'fa-rotate-left', 'System reset completed', 'Just now');
      toast('System reset successful', 'success');
      await loadSummary();
      await loadEmployees();
      await loadAttendance();
      filteredEmps = [...employees];
      filteredAtt = [...attendance];
      initDashboard();
    } else {
      toast(result.message || 'System reset failed', 'error');
    }
  } catch (error) {
    console.error(error);
    toast('Server error while resetting system', 'error');
  }

  const s = document.getElementById('settings-box');
  if (s) s.style.display = 'none';
}

document.addEventListener('click', e => {
  const n = document.getElementById('notif-box');
  const s = document.getElementById('settings-box');

  if (n && !n.contains(e.target) && !e.target.closest('#notif-btn')) {
    n.style.display = 'none';
  }

  if (s && !s.contains(e.target) && !e.target.closest('#settings-btn')) {
    s.style.display = 'none';
  }
});

// ===== TOAST =====
function toast(msg, type = 'info') {
  const box = document.getElementById('toast-box');
  const t = document.createElement('div');
  const icons = { success: '✓', error: '✗', info: 'ℹ' };
  t.className = `t-msg ${type}`;
  t.textContent = (icons[type] || '•') + ' ' + msg;
  box.appendChild(t);

  setTimeout(() => {
    t.style.opacity = '0';
    t.style.transform = 'translateY(10px)';
    t.style.transition = 'all 0.25s';
    setTimeout(() => t.remove(), 300);
  }, 2800);
}

function openEmployeesFromSettings() {
  const s = document.getElementById('settings-box');
  if (s) s.style.display = 'none';

  document.querySelectorAll('.s-item').forEach(i => i.classList.remove('active'));
  document.querySelectorAll('.sec').forEach(sec => sec.classList.remove('active'));

  const empSection = document.getElementById('sec-employees');
  if (empSection) empSection.classList.add('active');

  const menuItems = document.querySelectorAll('.s-item');
  if (menuItems[1]) menuItems[1].classList.add('active');

  filteredEmps = [...employees];
  empPage = 1;
  renderEmps();
}


function highlightEmployee(empId) {
  const rows = document.querySelectorAll('#emp-body tr');

  rows.forEach(r => {
    if (r.innerText.includes(empId)) {
      r.style.background = '#e0f2fe';
      r.style.transition = '0.5s';

      setTimeout(() => {
        r.style.background = '';
      }, 3000);
    }
  });
}
