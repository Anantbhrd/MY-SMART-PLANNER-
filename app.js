/* ============================
   ULTIMATE STUDENT PLANNER - JS v2
   Features: Assignments, Exams, Courses, Planner,
             Habits, Workout (Gym+Badminton+Plans+Machines),
             Budget (₹), Notes, Semester Progress
============================ */

// ==================== STATE ====================
const STATE = {
  assignments: [],
  exams: [],
  courses: [],
  sessions: [],
  habits: [],
  habitLogs: {},
  budget: { limit: 0, expenses: [] },
  notes: [],
  photos: [],
  notesSubTab: 'notes-text',
  categories: {
    budget: ['Food', 'Study', 'Transport', 'Entertainment', 'Other'],
    machines: ['Strength', 'Cardio', 'Flexibility', 'Free Weights', 'Other']
  },
  semester: { startDate: '', endDate: '', name: 'Semester 1', marksLastInternals: '', marksLastSemester: '' },
  semesters: [], // archived semesters: [{name, startDate, endDate, courses:[], completedExams:[], marksInternals, marksSemester}]
  futureSemesters: [], // planned future semesters
  workout: {
    machines: [],
    plans: [],
    activePlanId: null,
    gymLogs: [],
    badmintonLogs: [],
    customActivities: [], // [{id, name, emoji}] e.g. Cricket, Running, Jogging
    activityLogs: [],     // [{id, date, activityId, activityName, duration, calories}]
  },
  studyLogs: [],  // [{date, hours, tasks}]
  timezone: 'Asia/Kolkata',
  currency: { symbol: '₹', code: 'INR' },
  currentView: 'dashboard',
  dayOffset: 0,
  weekOffset: 0,
  habitMonthOffset: 0,
  theme: 'dark',
  workoutDateOffset: 0,
  workoutSubTab: 'today',
  machineFilter: 'all',
  historyFilter: 'all',
  activityFilter: 'all',
  todos: [],
  completedExams: [],
  completedAssignments: [],
  lastTodoResetDate: '',
  lastStudyPromptDate: '',
  todoNotificationInterval: 6,
  dashboardTiles: [
    { id: 'randomTopic', title: '🎲 Random Study Topic', visible: true, order: 0 },
    { id: 'deadlines', title: '⏰ Upcoming Deadlines', visible: true, order: 1 },
    { id: 'exams', title: '📋 Exam Countdown', visible: true, order: 2 },
    { id: 'todos', title: "📝 Today's To-Do List", visible: true, order: 3 },
    { id: 'workout', title: "💪 Today's Workout", visible: true, order: 4 },
    { id: 'notes', title: '🗒️ Quick Note', visible: true, order: 5 },
    { id: 'habits', title: "🎯 Today's Habits", visible: true, order: 6 },
    { id: 'budget', title: '💰 Budget Summary', visible: false, order: 7 }
  ]
};

// ==================== FIREBASE CONFIG ====================
const firebaseConfig = {
  apiKey: "AIzaSyBV909j9ypRynF2ZO7BMXp90r6gPRfGUQk",
  authDomain: "my-study-planner-98e4d.firebaseapp.com",
  projectId: "my-study-planner-98e4d",
  storageBucket: "my-study-planner-98e4d.appspot.com",
  messagingSenderId: "848797377236",
  appId: "1:848797377236:web:7d641a2a083594a1bb5141",
  measurementId: "G-BHB986PSP6"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const auth = firebase.auth();
const storage = firebase.storage();
const provider = new firebase.auth.GoogleAuthProvider();

async function uploadFile(file) {
  return new Promise((resolve, reject) => {
    const uploadToStorage = async (dataUrl, fileObj) => {
      if (currentUser) {
        try {
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          const cleanName = fileObj.name ? fileObj.name.replace(/[^a-zA-Z0-9.\-]/g, '') : 'image.jpg';
          const storageRef = storage.ref(`users/${currentUser.uid}/uploads/${Date.now()}_${cleanName}`);
          const snapshot = await storageRef.put(blob);
          const downloadURL = await snapshot.ref.getDownloadURL();
          resolve(downloadURL);
        } catch (err) {
          console.error("Storage upload failed, falling back to base64", err);
          resolve(dataUrl);
        }
      } else {
        resolve(dataUrl);
      }
    };

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          const MAX_WIDTH = 800; // Compress large images
          if (width > MAX_WIDTH) {
            height = Math.round(height * (MAX_WIDTH / width));
            width = MAX_WIDTH;
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          uploadToStorage(canvas.toDataURL('image/jpeg', 0.6), file);
        };
        img.onerror = () => reject(new Error("Failed to process image"));
        img.src = e.target.result;
      };
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    } else {
      // For PDFs, docs etc.
      if (file.size > 500 * 1024) return reject(new Error("File too large for free sync. Please keep non-image files under 500KB."));
      const reader = new FileReader();
      reader.onload = (e) => uploadToStorage(e.target.result, file);
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    }
  });
}

let currentUser = null;
let unsubscribeSnapshot = null;
let isCloudDataLoaded = false;

// ==================== PERSISTENCE ====================
function save() {
  try { 
    STATE.lastModified = Date.now();
    const stateStr = JSON.stringify(STATE);
    localStorage.setItem('studentPlanner_v3', stateStr); 
    
    if (currentUser && isCloudDataLoaded) {
      // Prevent silent failures from Firestore's 1MB document limit
      if (stateStr.length > 950000) {
        showToast('Storage Full: Your data is too large to sync to the cloud. Please delete some large photos or files.', 'error');
        return;
      }
      db.collection('users').doc(currentUser.uid).set(STATE, { merge: true })
        .catch(err => console.error("Firebase save error:", err));
    }
  } catch(e) { console.error(e); }
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem('studentPlanner_v3'));
    if (d) {
      if (d.workout) STATE.workout = Object.assign({}, STATE.workout, d.workout);
      if (d.semester) STATE.semester = Object.assign({}, STATE.semester, d.semester);
      if (d.categories) STATE.categories = Object.assign({}, STATE.categories, d.categories);
      Object.assign(STATE, d);
      STATE.workout = d.workout || STATE.workout;
      STATE.semester = d.semester || STATE.semester;
      STATE.categories = d.categories || STATE.categories;
      STATE.todos = d.todos || [];
      STATE.completedExams = d.completedExams || [];
      STATE.completedAssignments = d.completedAssignments || [];
      STATE.photos = d.photos || [];
      STATE.studyLogs = d.studyLogs || [];
      STATE.semesters = d.semesters || [];
      STATE.timezone = d.timezone || 'Asia/Kolkata';
      STATE.currency = d.currency || { symbol: '₹', code: 'INR' };
      if (!STATE.budget) STATE.budget = { limit: 0, expenses: [] };
      if (!STATE.budget.expenses) STATE.budget.expenses = [];
      STATE.activityFilter = d.activityFilter || 'all';
      if (!STATE.workout.customActivities) STATE.workout.customActivities = [];
      if (!STATE.workout.activityLogs) STATE.workout.activityLogs = [];
      if (d.lastTodoResetDate) STATE.lastTodoResetDate = d.lastTodoResetDate;
      if (d.lastStudyPromptDate) STATE.lastStudyPromptDate = d.lastStudyPromptDate;
      if (d.todoNotificationInterval) STATE.todoNotificationInterval = d.todoNotificationInterval;
      if (d.dashboardTiles) STATE.dashboardTiles = d.dashboardTiles;
      STATE.statsConfig = d.statsConfig || { type: 'bar', range: 'month' };
      // Ensure randomTopic tile exists
      if (!STATE.dashboardTiles.find(t => t.id === 'randomTopic')) {
        STATE.dashboardTiles.unshift({ id: 'randomTopic', title: '🎲 Random Study Topic', visible: true, order: 0 });
      }
      checkTodoReset();
    }
  } catch(e) {}
}

function genId() { return `id_${Date.now()}_${Math.random().toString(36).slice(2,7)}`; }

function categoryMatch(cat1, cat2) {
  if (!cat1 || !cat2) return false;
  if (cat1 === cat2) return true;
  const c1 = String(cat1).toLowerCase();
  const c2 = String(cat2).toLowerCase();
  return c1.includes(c2) || c2.includes(c1);
}

// ==================== COLORS ====================
const COURSE_COLORS = ['#7c5cbf','#4a90e2','#4caf7d','#f0965a','#e05c5c','#e8c44a','#20b2aa','#9b59b6'];
function getCourseColor(name) {
  const c = STATE.courses.find(c => c.name === name);
  return c ? c.color : '#7c5cbf';
}

// ==================== TOAST ====================
function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast ${type} show`;
  setTimeout(() => t.classList.remove('show'), 3000);
}

// ==================== DATE UTILS ====================
function today() {
  const tz = STATE.timezone || 'Asia/Kolkata';
  const now = new Date();
  const parts = now.toLocaleDateString('en-CA', { timeZone: tz }); // en-CA gives YYYY-MM-DD
  return parts;
}
function formatDate(d) {
  if (!d) return '';
  const dt = new Date(d + 'T00:00:00');
  return dt.toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });
}
function daysUntil(d) {
  if (!d) return null;
  const now = new Date(); now.setHours(0,0,0,0);
  const target = new Date(d + 'T00:00:00');
  return Math.round((target - now) / 86400000);
}
function getCurrencySymbol() { return (STATE.currency && STATE.currency.symbol) || '₹'; }
function getWeekDates(offset = 0) {
  const now = new Date();
  const day = now.getDay();
  const mon = new Date(now);
  mon.setDate(now.getDate() - ((day === 0 ? 7 : day) - 1) + offset * 7);
  return Array.from({length:7}, (_, i) => {
    const d = new Date(mon); d.setDate(mon.getDate() + i);
    return d.toISOString().split('T')[0];
  });
}
function getMonthDays(offset = 0) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const days = [];
  const targetMonth = d.getMonth();
  while (d.getMonth() === targetMonth) {
    days.push(d.toISOString().split('T')[0]);
    d.setDate(d.getDate() + 1);
  }
  return days;
}
function monthLabel(offset) {
  const d = new Date(); d.setMonth(d.getMonth() + offset);
  return d.toLocaleDateString('en-IN', { month:'long', year:'numeric' });
}
function dayOfWeek(dateStr) {
  return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(dateStr + 'T00:00:00').getDay()];
}

// ==================== SEMESTER PROGRESS ====================
function calcSemesterProgress() {
  const { startDate, endDate } = STATE.semester;
  if (!startDate || !endDate) return null;
  const start = new Date(startDate + 'T00:00:00');
  const end = new Date(endDate + 'T00:00:00');
  const now = new Date(); now.setHours(0,0,0,0);
  if (now < start) return 0;
  if (now > end) return 100;
  return Math.round((now - start) / (end - start) * 100);
}

function updateSemesterUI() {
  const pct = calcSemesterProgress();
  const pctEl = document.getElementById('semesterPct');
  const fillEl = document.getElementById('semesterProgress');
  const bannerEl = document.getElementById('semesterBanner');

  if (pct === null) {
    pctEl.textContent = '—';
    fillEl.style.width = '0%';
    if (bannerEl) bannerEl.style.display = 'none';
  } else {
    pctEl.textContent = `${pct}%`;
    fillEl.style.width = `${pct}%`;
    if (bannerEl) {
      bannerEl.style.display = 'flex';
      document.getElementById('sbLabel').textContent = STATE.semester.name || 'Semester';
      document.getElementById('sbDates').textContent = `${formatDate(STATE.semester.startDate)} → ${formatDate(STATE.semester.endDate)}`;
      document.getElementById('sbFill').style.width = `${pct}%`;
      document.getElementById('sbPct').textContent = `${pct}%`;
    }
  }
  const labelEl = document.getElementById('semesterLabel');
  if (labelEl && STATE.semester.name) labelEl.textContent = STATE.semester.name;
}

function openSemesterSettings() {
  openModal('⚙️ Semester Settings', `
    <div class="form-group">
      <label class="form-label">Semester Name</label>
      <input class="form-input" id="f_semName" placeholder="e.g. Semester 1 2025-26" value="${escHtml(STATE.semester.name||'')}"/>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label">Internal Marks</label>
        <input class="form-input" id="f_semInt" placeholder="e.g. 85%" value="${escHtml(STATE.semester.marksLastInternals||'')}"/>
      </div>
      <div class="form-group">
        <label class="form-label">End Sem / Grade</label>
        <input class="form-input" id="f_semEndM" placeholder="e.g. 9.2 SGPA" value="${escHtml(STATE.semester.marksLastSemester||'')}"/>
      </div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label">Start Date</label>
        <input class="form-input" type="date" id="f_semStart" value="${STATE.semester.startDate||''}"/>
      </div>
      <div class="form-group">
        <label class="form-label">End Date</label>
        <input class="form-input" type="date" id="f_semEnd" value="${STATE.semester.endDate||''}"/>
      </div>
    </div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveSemesterSettings()">Save</button>
    </div>
  `);
}
function saveSemesterSettings() {
  STATE.semester.name = document.getElementById('f_semName')?.value?.trim() || 'Semester';
  STATE.semester.startDate = document.getElementById('f_semStart')?.value || '';
  STATE.semester.endDate = document.getElementById('f_semEnd')?.value || '';
  STATE.semester.marksLastInternals = document.getElementById('f_semInt')?.value || '';
  STATE.semester.marksLastSemester = document.getElementById('f_semEndM')?.value || '';
  save(); closeModal(); updateSemesterUI();
  if (STATE.currentView === 'stats') renderStats();
  showToast('Semester settings saved!', 'success');
}

// ==================== NAVIGATION ====================
function navigate(view, e) {
  if (e) e.preventDefault();
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const target = document.getElementById(`view-${view}`);
  const navItem = document.querySelector(`.nav-item[data-view="${view}"]`);
  if (target) target.classList.add('active');
  if (navItem) navItem.classList.add('active');
  STATE.currentView = view;
  const labels = {
    dashboard:'🏠 Dashboard', assignments:'📝 Assignments', exams:'📋 Exams',
    courses:'📚 Courses', planner:'🗓️ Daily Planner', habits:'🎯 Habit Tracker',
    workout:'💪 Workout', stats:'📊 Stats & Progress', budget:'💰 Budget Tracker', notes:'🗒️ Notes',
    completed:'✅ Completed',
  };
  document.getElementById('topbarBreadcrumb').textContent = labels[view] || view;

  // Auto-close sidebar on mobile
  if (window.innerWidth <= 768) {
    document.getElementById('sidebar')?.classList.remove('mobile-open');
    document.getElementById('sidebarOverlay')?.classList.remove('show');
  }

  renderView(view);
}

function renderView(view) {
  switch(view) {
    case 'dashboard': renderDashboard(); break;
    case 'assignments': renderAssignments(); break;
    case 'exams': renderExams(); break;
    case 'courses': renderCourses(); break;
    case 'planner': 
      renderPlanner(); 
      renderTodos(); 
      if (STATE.plannerSubTab) {
        document.querySelector(`#plannerSubTabs [data-subtab="${STATE.plannerSubTab}"]`)?.click();
      }
      break;
    case 'habits': renderHabits(); break;
    case 'workout': setWorkoutSubTab(STATE.workoutSubTab || 'today'); break;
    case 'stats': 
      renderStats(); 
      if (STATE.statsSubTab) {
        document.querySelector(`#statsSubTabs [data-subtab="${STATE.statsSubTab}"]`)?.click();
      }
      break;
    case 'budget': renderBudget(); break;
    case 'notes': 
      renderNotes(''); 
      if (STATE.notesSubTab) {
        document.querySelector(`#notesSubTabs [data-subtab="${STATE.notesSubTab}"]`)?.click();
      }
      break;
  }
}

// ==================== DASHBOARD ====================
function renderDashboard() {
  const td = today();
  const pending = STATE.assignments.filter(a => a.status !== 'done').length;
  const totalTodos = (STATE.todos || []).length;
  const doneTodos = (STATE.todos || []).filter(t => t.done).length;
  const todoPct = totalTodos ? Math.round((doneTodos / totalTodos) * 100) : 0;
  const upcomingExams = STATE.exams.filter(e => daysUntil(e.date) >= 0).length;
  document.getElementById('stat-pending').textContent = pending;
  document.getElementById('stat-exams').textContent = upcomingExams;
  document.getElementById('stat-done').textContent = `${todoPct}%`;
  const habitsDone = STATE.habits.filter(h => STATE.habitLogs[`${h.id}_${td}`] === 'done' || STATE.habitLogs[`${h.id}_${td}`] === true).length;
  const habitPct = STATE.habits.length ? Math.round(habitsDone / STATE.habits.length * 100) : 0;
  document.getElementById('stat-habits').textContent = `${habitPct}%`;

  // Next Exam Logic — show the absolute closest upcoming exam regardless of type
  const futureExams = STATE.exams.filter(e => daysUntil(e.date) >= 0).sort((a,b) => new Date(a.date) - new Date(b.date));
  const nextExamBanner = document.getElementById('nextExamBanner');
  if (futureExams.length > 0) {
    const nextExam = futureExams[0];
    const typeLabel = nextExam.type === 'external' ? '🔴 External' : nextExam.type === 'practical' ? '🧪 Practical' : '🟠 Internal';
    document.getElementById('nextExamName').textContent = `${nextExam.name || 'Exam'}`;
    document.getElementById('nextExamType').textContent = typeLabel;
    document.getElementById('nextExamDays').textContent = daysUntil(nextExam.date);
    const gradients = {
      external: 'linear-gradient(135deg, var(--danger) 0%, #ff4d4d 100%)',
      internal: 'linear-gradient(135deg, var(--warning) 0%, #ffb74d 100%)',
      practical: 'linear-gradient(135deg, var(--accent) 0%, #64b5f6 100%)'
    };
    nextExamBanner.style.background = gradients[nextExam.type] || gradients.internal;
    nextExamBanner.style.display = 'flex';
  } else {
    nextExamBanner.style.display = 'none';
  }

  const pb = document.getElementById('badge-assignments');
  pb.textContent = pending > 0 ? pending : ''; pb.style.display = pending > 0 ? 'block' : 'none';
  const eb = document.getElementById('badge-exams');
  eb.textContent = upcomingExams > 0 ? upcomingExams : ''; eb.style.display = upcomingExams > 0 ? 'block' : 'none';

  updateSemesterUI();

  // Generate dashboard tiles dynamically
  const dGrid = document.getElementById('dashboardGrid');
  if (dGrid) {
    const visibleTiles = [...STATE.dashboardTiles].filter(t => t.visible).sort((a,b) => a.order - b.order);
    dGrid.innerHTML = visibleTiles.map(t => getTileHTML(t.id)).join('');
  }

  // Daily Quote
  const qEl = document.getElementById('dailyQuote');
  if (qEl) {
    const td = today();
    const cachedDate = localStorage.getItem('dailyQuoteDate');
    const cachedQuote = localStorage.getItem('dailyQuoteText');

    if (cachedDate === td && cachedQuote) {
      qEl.textContent = cachedQuote;
    } else {
      qEl.textContent = "Loading quote...";
      fetch('https://api.quotable.io/random')
        .then(res => res.json())
        .then(data => {
          const quoteObj = Array.isArray(data) ? data[0] : data;
          const text = `“${quoteObj.content}” – ${quoteObj.author}`;
          qEl.textContent = text;
          localStorage.setItem('dailyQuoteDate', td);
          localStorage.setItem('dailyQuoteText', text);
        })
        .catch(err => {
          const fallback = "“Push yourself, because no one else is going to do it for you.”";
          qEl.textContent = fallback;
        });
    }
  }

  // Deadlines
  const dlList = document.getElementById('deadlineList');
  const upcoming = STATE.assignments.filter(a => a.status !== 'done' && a.dueDate).sort((a,b) => a.dueDate.localeCompare(b.dueDate)).slice(0,5);
  if (dlList) {
    const upcoming = STATE.assignments.filter(a => a.status !== 'done' && a.dueDate).sort((a,b) => a.dueDate.localeCompare(b.dueDate)).slice(0,5);
    dlList.innerHTML = upcoming.length === 0
      ? `<div class="empty-state"><span>📭</span><p>No upcoming deadlines.</p></div>`
      : upcoming.map(a => {
          const days = daysUntil(a.dueDate);
          const color = getCourseColor(a.course);
          const daysLabel = days === null ? '' : days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? 'Due today' : `${days}d left`;
          const cls = days !== null && days <= 2 ? 'overdue' : '';
          return `<div class="deadline-item"><div class="deadline-dot" style="background:${color}"></div><div class="dl-info"><div class="dl-title">${escHtml(a.title)}</div><div class="dl-course">${escHtml(a.course||'No course')}</div></div><div class="dl-date ${cls}">${daysLabel}</div></div>`;
        }).join('');
  }

  // Exam countdown
  const ecList = document.getElementById('examCountdownList');
  if (ecList) {
    const upExams = STATE.exams.filter(e => daysUntil(e.date) >= 0).sort((a,b) => a.date.localeCompare(b.date)).slice(0,4);
    ecList.innerHTML = upExams.length === 0
      ? `<div class="empty-state"><span>📭</span><p>No exams scheduled.</p></div>`
      : upExams.map(e => {
          const days = daysUntil(e.date);
          return `<div class="exam-item"><div class="exam-info"><div class="exam-name">${escHtml(e.name)}</div><div class="exam-course">${escHtml(e.course||'')}</div></div><div class="exam-countdown ${days<=3?'soon':''}">${days===0?'Today!':days+'d'}</div></div>`;
        }).join('');
  }

  // Today's To-Dos (only show incomplete ones)
  const tl = document.getElementById('dashboardTodoList');
  if (tl) {
    const pendingTodos = (STATE.todos || []).filter(t => !t.done);
    if (pendingTodos.length === 0) {
      tl.innerHTML = `<div class="empty-state"><span>✅</span><p>All to-dos completed!</p></div>`;
    } else {
      tl.innerHTML = pendingTodos.map(t => `
        <div class="exercise-row" style="margin-bottom:8px;">
          <div class="ex-name">${escHtml(t.text)}</div>
          <div style="flex-grow:1;"></div>
          <div class="exercise-done-check" onclick="toggleTodo('${t.id}')"></div>
        </div>
      `).join('');
    }
  }

  // Workout today
  const dws = document.getElementById('dashWorkoutSummary');
  if (dws) {
    const gymToday = STATE.workout.gymLogs.filter(g => g.date === td);
    const badToday = STATE.workout.badmintonLogs.filter(b => b.date === td);
    if (gymToday.length === 0 && badToday.length === 0) {
      dws.innerHTML = `<div class="empty-state"><span>🏋️</span><p>No workout logged today.</p></div>`;
    } else {
      const items = [];
      gymToday.forEach(g => items.push(`<div class="deadline-item"><div class="deadline-dot" style="background:#4a90e2"></div><div class="dl-info"><div class="dl-title">🏋️ Gym Session</div><div class="dl-course">${g.exercises?.length||0} exercises</div></div><div class="dl-date">${g.duration||'?'} min</div></div>`));
      badToday.forEach(b => items.push(`<div class="deadline-item"><div class="deadline-dot" style="background:#4caf7d"></div><div class="dl-info"><div class="dl-title">🏸 Badminton</div><div class="dl-course">${b.partner?`vs ${escHtml(b.partner)}`:''}</div></div><div class="dl-date">${b.duration||'?'} min</div></div>`));
      dws.innerHTML = items.join('');
    }
  }

  // Habits mini
  const hm = document.getElementById('habitMiniGrid');
  if (hm) {
    hm.innerHTML = STATE.habits.length === 0
      ? `<div class="empty-state"><span>🌱</span><p>No habits added yet.</p></div>`
      : STATE.habits.map(h => {
          const logVal = STATE.habitLogs[`${h.id}_${td}`];
          const checked = logVal === 'done' || logVal === true;
          const skipped = logVal === 'skipped';
          const cls = checked ? 'checked' : skipped ? 'skipped' : '';
          const icon = checked ? '✓' : skipped ? '✗' : '';
          return `<div class="habit-mini-item"><span style="font-size:18px">${h.emoji||'✅'}</span><span class="habit-mini-name">${escHtml(h.name)}</span><div class="habit-mini-check ${cls}" onclick="toggleHabitLog('${h.id}','${td}')">${icon}</div></div>`;
        }).join('');
  }

  // Quick note
  const qn = document.getElementById('quickNote');
  if (qn) qn.value = localStorage.getItem('quickNote') || '';

  // Budget
  const dashBudgetRemaining = document.getElementById('dashBudgetRemaining');
  if (dashBudgetRemaining) {
    const currentMonth = window.currentBudgetMonth || new Date().toISOString().substring(0, 7);
    const expenses = (STATE.budget.expenses || []).filter(e => e.date && e.date.substring(0, 7) === currentMonth);
    const total = expenses.reduce((s,e)=>s+parseFloat(e.amount||0),0);
    const limit = parseFloat(STATE.budget.limit||0);
    const remaining = limit - total;
    const pct = limit > 0 ? Math.min(100, Math.round(total/limit*100)) : 0;
    dashBudgetRemaining.textContent = `${getCurrencySymbol()}${remaining.toFixed(2)}`;
    dashBudgetRemaining.className = `budget-value ${remaining>=0?'green':'red'}`;
    document.getElementById('dashBudgetFill').style.width = `${pct}%`;
    document.getElementById('dashBudgetPct').textContent = `${pct}% used`;
  }
}

function toggleHabitLog(hid, date) {
  const key = `${hid}_${date}`;
  const current = STATE.habitLogs[key];
  if (!current || current === false) {
    STATE.habitLogs[key] = 'done';
  } else if (current === 'done') {
    STATE.habitLogs[key] = 'skipped';
  } else {
    STATE.habitLogs[key] = false;
  }
  save();
  if (STATE.currentView === 'dashboard') renderDashboard();
  if (STATE.currentView === 'habits') renderHabits();
}

// ==================== ASSIGNMENTS ====================
let assignmentFilter = 'all', assignmentCourseFilter = '';

function renderAssignments() {
  const sel = document.getElementById('filterCourse');
  const prev = sel.value;
  sel.innerHTML = '<option value="">All Courses</option>' + STATE.courses.map(c => `<option value="${escHtml(c.name)}">${escHtml(c.name)}</option>`).join('');
  sel.value = prev;
  let rows = [];
  if (assignmentFilter === 'done') {
    rows = [...(STATE.completedAssignments || [])].sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
  } else {
    rows = STATE.assignments;
    if (assignmentFilter !== 'all') rows = rows.filter(a => a.status === assignmentFilter);
    if (assignmentCourseFilter) rows = rows.filter(a => a.course === assignmentCourseFilter);
    rows = rows.sort((a,b) => (!a.dueDate?1:!b.dueDate?-1:a.dueDate.localeCompare(b.dueDate)));
  }

  const tbody = document.getElementById('assignmentTbody');
  if (!rows.length) { tbody.innerHTML = `<tr class="empty-row"><td colspan="6"><div class="empty-state"><span>📭</span><p>No assignments found.</p></div></td></tr>`; return; }
  tbody.innerHTML = rows.map(a => {
    const pc = {'high':'tag-high','medium':'tag-medium','low':'tag-low'}[a.priority]||'tag-low';
    const color = getCourseColor(a.course);
    
    if (assignmentFilter === 'done') {
      const completedDate = a.completedAt ? formatDate(a.completedAt.split('T')[0]) : '—';
      return `<tr>
        <td><span style="display:flex;align-items:center;gap:8px"><span class="color-dot" style="background:${color}"></span>${escHtml(a.title)}</span></td>
        <td>${escHtml(a.course||'—')}</td>
        <td>${a.dueDate ? formatDate(a.dueDate) : '—'}</td>
        <td><span class="tag ${pc}">${capitalize(a.priority||'low')}</span></td>
        <td><span class="tag tag-done">✅ ${completedDate}</span></td>
        <td><div class="table-actions">
          <button class="icon-btn" onclick="restoreAssignment('${a.id}')" title="Restore">♻️</button>
          <button class="icon-btn del" onclick="deleteCompletedAssignment('${a.id}')" title="Delete permanently">🗑️</button>
        </div></td>
      </tr>`;
    } else {
      const days = daysUntil(a.dueDate);
      const dueTxt = a.dueDate ? formatDate(a.dueDate) : '—';
      const extra = days !== null ? (days < 0 ? `<span class="overdue">(${Math.abs(days)}d ago)</span>` : days === 0 ? '<span style="color:var(--orange)">(today)</span>' : '') : '';
      return `<tr><td><span style="display:flex;align-items:center;gap:8px"><span class="color-dot" style="background:${color}"></span>${escHtml(a.title)}</span></td><td>${escHtml(a.course||'—')}</td><td>${dueTxt} ${extra}</td><td><span class="tag ${pc}">${capitalize(a.priority||'low')}</span></td><td><select class="filter-select" style="padding:2px 6px;font-size:11px;" onchange="changeAssignmentStatus('${a.id}',this.value)"><option value="not-started" ${a.status==='not-started'?'selected':''}>Not Started</option><option value="in-progress" ${a.status==='in-progress'?'selected':''}>In Progress</option><option value="done" ${a.status==='done'?'selected':''}>Done</option></select></td><td><div class="table-actions"><button class="icon-btn" onclick="editAssignment('${a.id}')">✏️</button><button class="icon-btn del" onclick="deleteAssignment('${a.id}')">🗑️</button></div></td></tr>`;
    }
  }).join('');
}

function changeAssignmentStatus(id, status) {
  const a = STATE.assignments.find(x => x.id === id);
  if (a) {
    if (status === 'done') {
      // Remove completed assignment from active list, archive it
      if (!STATE.completedAssignments) STATE.completedAssignments = [];
      a.status = 'done';
      a.completedAt = new Date().toISOString();
      STATE.completedAssignments.push(a);
      STATE.assignments = STATE.assignments.filter(x => x.id !== id);
      save(); renderDashboard(); renderAssignments();
      showToast('Assignment completed & archived! 🎉', 'success');
    } else {
      a.status = status; save(); renderDashboard(); renderAssignments(); showToast('Status updated','success');
    }
  }
}
function deleteAssignment(id) {
  STATE.assignments = STATE.assignments.filter(a => a.id !== id);
  save(); renderDashboard(); renderAssignments(); showToast('Deleted','info');
}
function editAssignment(id) {
  const a = STATE.assignments.find(x => x.id === id);
  openModal('Edit Assignment', buildAssignmentForm(a), () => saveAssignment(id));
}
function buildAssignmentForm(a = {}) {
  const co = STATE.courses.map(c => `<option value="${escHtml(c.name)}" ${a.course===c.name?'selected':''}>${escHtml(c.name)}</option>`).join('');
  return `<div class="form-group"><label class="form-label">Title *</label><input class="form-input" id="f_title" value="${escHtml(a.title||'')}" placeholder="Assignment title"/></div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Course</label><select class="form-select" id="f_course"><option value="">No course</option>${co}</select></div>
      <div class="form-group"><label class="form-label">Due Date</label><input class="form-input" type="date" id="f_due" value="${a.dueDate||''}"/></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Priority</label><select class="form-select" id="f_priority"><option value="low" ${a.priority==='low'?'selected':''}>Low</option><option value="medium" ${a.priority==='medium'?'selected':''}>Medium</option><option value="high" ${a.priority==='high'?'selected':''}>High</option></select></div>
      <div class="form-group"><label class="form-label">Status</label><select class="form-select" id="f_status"><option value="not-started" ${a.status==='not-started'?'selected':''}>Not Started</option><option value="in-progress" ${a.status==='in-progress'?'selected':''}>In Progress</option><option value="done" ${a.status==='done'?'selected':''}>Done</option></select></div>
    </div>
    <div class="form-group"><label class="form-label">Notes</label><textarea class="form-textarea" id="f_notes">${escHtml(a.notes||'')}</textarea></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveAssignment('${a.id||''}')">Save</button></div>`;
}
function saveAssignment(id = '') {
  const title = document.getElementById('f_title')?.value?.trim();
  if (!title) { showToast('Title required','error'); return; }
  const data = { id: id||genId(), title, course: document.getElementById('f_course')?.value||'', dueDate: document.getElementById('f_due')?.value||'', priority: document.getElementById('f_priority')?.value||'low', status: document.getElementById('f_status')?.value||'not-started', notes: document.getElementById('f_notes')?.value||'' };
  if (data.status === 'done') {
    // Archive completed assignment
    if (!STATE.completedAssignments) STATE.completedAssignments = [];
    data.completedAt = new Date().toISOString();
    STATE.completedAssignments.push(data);
    if (id) STATE.assignments = STATE.assignments.filter(a => a.id !== id);
    save(); closeModal(); renderDashboard(); renderAssignments();
    showToast('Assignment completed & archived! 🎉', 'success');
  } else {
    if (id) { const idx = STATE.assignments.findIndex(a => a.id===id); if (idx>=0) STATE.assignments[idx]=data; } else STATE.assignments.push(data);
    save(); closeModal(); renderDashboard(); renderAssignments(); showToast(id?'Updated!':'Added!','success');
  }
}

// ==================== EXAMS ====================
let examFilter = 'all';
let courseFilter = 'active';
function renderExams() {
  const externalGrid = document.getElementById('externalExamsGrid');
  const internalGrid = document.getElementById('internalExamsGrid');
  const practicalGrid = document.getElementById('practicalExamsGrid');
  
  if (examFilter === 'completed') {
    const renderCompletedList = (list, grid, emptyMsg) => {
      if (!grid) return;
      if (!list.length) { grid.innerHTML=`<div class="empty-state full-empty"><span>📭</span><p>${emptyMsg}</p></div>`; return; }
      const sorted = [...list].sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
      grid.innerHTML = sorted.map(e => {
        const typeEmoji = e.type === 'external' ? '🔴' : e.type === 'practical' ? '🧪' : '🟠';
        const typeLabel = capitalize(e.type || 'internal');
        const stars = e.rating ? '⭐'.repeat(e.rating) + '☆'.repeat(5 - e.rating) : 'No rating';
        const completedDate = e.completedAt ? formatDate(e.completedAt.split('T')[0]) : '—';
        return `<div class="exam-card completed-exam-card">
          <div class="exam-card-header">
            <div>
              <div class="exam-card-name">${escHtml(e.name)}</div>
              <div class="exam-card-course">${typeEmoji} ${typeLabel} • ${escHtml(e.course || '—')}</div>
            </div>
            <div class="tag tag-done" style="font-size:11px;">✅ Done</div>
          </div>
          <div style="padding:0 16px;">
            <div style="font-size:12px; color:var(--text-muted); margin-bottom:8px;">📅 ${formatDate(e.date)} • Completed ${completedDate}</div>
            <div style="margin-bottom:6px; font-size:13px;">${stars}</div>
            ${e.review ? `<div style="background:var(--bg-tertiary); padding:10px; border-radius:8px; margin-bottom:8px; font-size:13px;">
              <div style="font-weight:600; font-size:11px; color:var(--accent); text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">📝 Review</div>
              <div style="color:var(--text-secondary); white-space:pre-wrap;">${escHtml(e.review)}</div>
            </div>` : ''}
            ${e.improvement ? `<div style="background:var(--orange-bg); padding:10px; border-radius:8px; margin-bottom:8px; font-size:13px;">
              <div style="font-weight:600; font-size:11px; color:var(--orange); text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">🎯 Improvement Notes</div>
              <div style="color:var(--text-secondary); white-space:pre-wrap;">${escHtml(e.improvement)}</div>
            </div>` : ''}
          </div>
          <div class="exam-card-actions">
            <button class="btn btn-sm btn-outline" onclick="restoreExam('${e.id}')">♻️ Restore</button>
            <button class="btn btn-sm btn-danger" onclick="deleteCompletedExam('${e.id}')">🗑️ Delete</button>
          </div>
        </div>`;
      }).join('');
    };

    const completed = STATE.completedExams || [];
    renderCompletedList(completed.filter(e => e.type === 'external'), externalGrid, 'No completed external exams.');
    renderCompletedList(completed.filter(e => e.type !== 'external' && e.type !== 'practical'), internalGrid, 'No completed internal exams.');
    renderCompletedList(completed.filter(e => e.type === 'practical'), practicalGrid, 'No completed practical exams.');
    return;
  }

  let exams = STATE.exams;
  if (examFilter==='upcoming') exams=exams.filter(e=>daysUntil(e.date)>=0);
  if (examFilter==='passed') exams=exams.filter(e=>daysUntil(e.date)<0);
  exams=exams.sort((a,b)=>a.date.localeCompare(b.date));
  
  const externals = exams.filter(e => e.type === 'external');
  const practicals = exams.filter(e => e.type === 'practical');
  const internals = exams.filter(e => e.type !== 'external' && e.type !== 'practical'); // Default to internal if unset
  
  const renderList = (list, grid, emptyMsg) => {
    if (!grid) return;
    if (!list.length) { grid.innerHTML=`<div class="empty-state full-empty"><span>📭</span><p>${emptyMsg}</p></div>`; return; }
    grid.innerHTML=list.map(e=>{
      const days=daysUntil(e.date);
      const cc=days!=null?(days<=1?'urgent':days<=5?'soon':''):'';
      const cl=days===null?'':days<0?'Passed':days===0?'Today!':String(days);
      const sl=days>0?'days to go':'';
      const completeBtn = days !== null && days <= 0 ? `<button class="btn btn-sm btn-success" onclick="openExamCompletionPopup('${e.id}')">✅ Complete</button>` : '';
      return `<div class="exam-card"><div class="exam-card-header"><div><div class="exam-card-name">${escHtml(e.name)}</div><div class="exam-card-course">${escHtml(e.course||'—')}</div></div></div><div><div class="exam-card-countdown ${cc}">${cl}</div><div class="exam-card-countdown-label">${sl}</div><div class="exam-card-date">📅 ${formatDate(e.date)}${e.time?` at ${e.time}`:''}</div>${e.location?`<div class="exam-card-date">📍 ${escHtml(e.location)}</div>`:''}</div><div class="exam-card-actions">${completeBtn}<button class="btn btn-sm btn-outline" onclick="editExam('${e.id}')">✏️ Edit</button><button class="btn btn-sm btn-danger" onclick="deleteExam('${e.id}')">🗑️ Delete</button></div></div>`;
    }).join('');
  };
  
  renderList(externals, externalGrid, 'No external exams.');
  renderList(internals, internalGrid, 'No internal exams.');
  renderList(practicals, practicalGrid, 'No practical exams.');
}
function deleteExam(id) { STATE.exams=STATE.exams.filter(e=>e.id!==id); save(); renderDashboard(); renderExams(); showToast('Deleted','info'); }
function editExam(id) { const e=STATE.exams.find(x=>x.id===id); openModal('Edit Exam',buildExamForm(e),()=>saveExam(id)); }

// Exam Completion Popup — notes about how the exam went + improvement areas
function openExamCompletionPopup(id) {
  const exam = STATE.exams.find(e => e.id === id);
  if (!exam) return;
  const typeEmoji = exam.type === 'external' ? '🔴' : exam.type === 'practical' ? '🧪' : '🟠';
  openModal('✅ Exam Completed!', `
    <div style="text-align:center; margin-bottom:20px;">
      <div style="font-size:48px; margin-bottom:8px;">🎉</div>
      <div style="font-size:18px; font-weight:600; color:var(--text-primary);">${escHtml(exam.name)}</div>
      <div style="font-size:13px; color:var(--text-muted); margin-top:4px;">${typeEmoji} ${capitalize(exam.type||'internal')} • ${escHtml(exam.course||'No course')} • ${formatDate(exam.date)}</div>
    </div>
    <div class="form-group">
      <label class="form-label">📝 How was the exam? (Overall experience)</label>
      <textarea class="form-textarea" id="f_examReview" rows="3" placeholder="How did the exam go? What topics were covered? How well did you perform?"></textarea>
    </div>
    <div class="form-group">
      <label class="form-label">🎯 What should you improve for future exams?</label>
      <textarea class="form-textarea" id="f_examImprovement" rows="3" placeholder="Areas to improve, topics to revise more, time management tips, etc."></textarea>
    </div>
    <div class="form-group">
      <label class="form-label">⭐ Self Rating</label>
      <div class="exam-rating-bar" id="examRatingBar">
        <button type="button" class="rating-star" onclick="setExamRating(1)">⭐</button>
        <button type="button" class="rating-star" onclick="setExamRating(2)">⭐</button>
        <button type="button" class="rating-star" onclick="setExamRating(3)">⭐</button>
        <button type="button" class="rating-star" onclick="setExamRating(4)">⭐</button>
        <button type="button" class="rating-star" onclick="setExamRating(5)">⭐</button>
      </div>
      <input type="hidden" id="f_examRating" value="0" />
    </div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="completeExam('${exam.id}')">Save & Complete</button>
    </div>
  `);
}

window._examRating = 0;
function setExamRating(rating) {
  window._examRating = rating;
  document.getElementById('f_examRating').value = rating;
  const stars = document.querySelectorAll('#examRatingBar .rating-star');
  stars.forEach((s, i) => {
    s.style.opacity = i < rating ? '1' : '0.3';
    s.style.transform = i < rating ? 'scale(1.2)' : 'scale(1)';
  });
}

function completeExam(id) {
  const exam = STATE.exams.find(e => e.id === id);
  if (!exam) return;
  const review = document.getElementById('f_examReview')?.value?.trim() || '';
  const improvement = document.getElementById('f_examImprovement')?.value?.trim() || '';
  const rating = window._examRating || 0;

  // Archive the exam with feedback
  if (!STATE.completedExams) STATE.completedExams = [];
  STATE.completedExams.push({
    ...exam,
    completedAt: new Date().toISOString(),
    review,
    improvement,
    rating
  });

  // Remove from active exams
  STATE.exams = STATE.exams.filter(e => e.id !== id);
  window._examRating = 0;
  save(); closeModal(); renderDashboard(); renderExams();
  showToast(`${exam.name} completed & archived! 🎉`, 'success');
}

function buildExamForm(e={}) {
  const co=STATE.courses.map(c=>`<option value="${escHtml(c.name)}" ${e.course===c.name?'selected':''}>${escHtml(c.name)}</option>`).join('');
  return `<div class="form-row"><div class="form-group"><label class="form-label">Exam Name *</label><input class="form-input" id="f_name" value="${escHtml(e.name||'')}"/></div>
    <div class="form-group"><label class="form-label">Exam Type</label><select class="form-select" id="f_type"><option value="internal" ${e.type==='internal'?'selected':''}>Internal (Mid Priority)</option><option value="external" ${e.type==='external'?'selected':''}>External (High Priority)</option><option value="practical" ${e.type==='practical'?'selected':''}>Practical (Skill/Lab)</option></select></div></div>
    <div class="form-row"><div class="form-group"><label class="form-label">Course</label><select class="form-select" id="f_course"><option value="">No course</option>${co}</select></div><div class="form-group"><label class="form-label">Date *</label><input class="form-input" type="date" id="f_date" value="${e.date||''}"/></div></div>
    <div class="form-row"><div class="form-group"><label class="form-label">Time</label><input class="form-input" type="time" id="f_time" value="${e.time||''}"/></div><div class="form-group"><label class="form-label">Location</label><input class="form-input" id="f_location" value="${escHtml(e.location||'')}"/></div></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveExam('${e.id||''}')">Save</button></div>`;
}
function saveExam(id='') {
  const name=document.getElementById('f_name')?.value?.trim(), date=document.getElementById('f_date')?.value;
  if (!name||!date) { showToast('Name & Date required','error'); return; }
  const data={id:id||genId(),name,type:document.getElementById('f_type')?.value||'internal',course:document.getElementById('f_course')?.value||'',date,time:document.getElementById('f_time')?.value||'',location:document.getElementById('f_location')?.value||''};
  if (id) { const idx=STATE.exams.findIndex(e=>e.id===id); if(idx>=0) STATE.exams[idx]=data; } else STATE.exams.push(data);
  save(); closeModal(); renderDashboard(); renderExams(); showToast(id?'Updated!':'Added!','success');
}

// ==================== COURSES ====================
function renderCourses() {
  const activeGrid = document.getElementById('activeCoursesGrid');
  const completedGrid = document.getElementById('completedCoursesGrid');
  const upcomingGrid = document.getElementById('upcomingCoursesGrid');
  const gateGrid = document.getElementById('gateCoursesGrid');
  const activeHeader = document.getElementById('activeCourseHeader');
  const completedHeader = document.getElementById('completedCourseHeader');
  const upcomingHeader = document.getElementById('upcomingCourseHeader');
  const gateHeader = document.getElementById('gateCourseHeader');
  if (!activeGrid || !completedGrid || !upcomingGrid || !gateGrid) return;
  
  activeGrid.innerHTML = ''; completedGrid.innerHTML = ''; upcomingGrid.innerHTML = ''; gateGrid.innerHTML = '';
  
  let activeCourses = STATE.courses.filter(c => c.status !== 'completed' && c.status !== 'upcoming');
  let completedCourses = STATE.courses.filter(c => c.status === 'completed');
  let upcomingCourses = STATE.courses.filter(c => c.status === 'upcoming');
  let gateCourses = STATE.courses.filter(c => c.category === 'gate');

  // Sort courses by code (indexing)
  activeCourses.sort((a,b) => (a.code||'').localeCompare(b.code||''));
  completedCourses.sort((a,b) => (a.code||'').localeCompare(b.code||''));
  upcomingCourses.sort((a,b) => (a.code||'').localeCompare(b.code||''));
  gateCourses.sort((a,b) => (a.code||'').localeCompare(b.code||''));

  if (courseFilter === 'gate') { activeCourses = []; upcomingCourses = []; completedCourses = []; }
  else if (courseFilter === 'active') { completedCourses = []; upcomingCourses = []; gateCourses = []; }
  else if (courseFilter === 'completed') { activeCourses = []; upcomingCourses = []; gateCourses = []; }
  else if (courseFilter === 'upcoming') { activeCourses = []; completedCourses = []; gateCourses = []; }

  activeHeader.style.display = activeCourses.length || courseFilter === 'all' || courseFilter === 'active' ? 'flex' : 'none';
  completedHeader.style.display = completedCourses.length || courseFilter === 'all' || courseFilter === 'completed' ? 'flex' : 'none';
  upcomingHeader.style.display = upcomingCourses.length || courseFilter === 'all' || courseFilter === 'upcoming' ? 'flex' : 'none';
  gateHeader.style.display = gateCourses.length || courseFilter === 'gate' ? 'flex' : 'none';
  
  activeGrid.style.display = activeHeader.style.display === 'none' ? 'none' : 'grid';
  completedGrid.style.display = completedHeader.style.display === 'none' ? 'none' : 'grid';
  upcomingGrid.style.display = upcomingHeader.style.display === 'none' ? 'none' : 'grid';
  gateGrid.style.display = gateHeader.style.display === 'none' ? 'none' : 'grid';

  function renderList(list, gridEl, emptyMsg) {
    if (!list.length) { gridEl.innerHTML=`<div class="empty-state full-empty"><span>📭</span><p>${emptyMsg}</p></div>`; return; }
    gridEl.innerHTML = list.map(c => {
      const ta = STATE.assignments.filter(a => a.course === c.name).length;
      const da = STATE.assignments.filter(a => a.course === c.name && a.status === 'done').length;
      const checkboxHtml = window.isBulkEditMode ? `<input type="checkbox" class="course-checkbox" value="${c.id}" style="position:absolute; top:12px; right:12px; width:18px; height:18px; z-index:10; cursor:pointer;" onclick="event.stopPropagation(); updateBulkSelectedCount()" />` : '';
      return `<div class="course-card" style="border-top:3px solid ${c.color}; cursor:pointer; position:relative;" onclick="openSyllabus('${c.id}')">
        ${checkboxHtml}
        <div class="course-code">${escHtml(c.code||'')}</div>
        <div class="course-name">${escHtml(c.name)}</div>
        <div class="course-prof">${escHtml(c.prof||'')}</div>
        ${c.attachment ? `<div style="margin-top:8px;"><a href="${escHtml(c.attachment)}" target="_blank" onclick="event.stopPropagation()" style="font-size:12px; color:var(--accent);">📎 View Material</a></div>` : ''}
        <div class="course-card-stats">
          <div class="course-stat"><div class="course-stat-val" style="color:${c.color}">${ta}</div><div class="course-stat-label">Tasks</div></div>
          <div class="course-stat"><div class="course-stat-val" style="color:var(--green)">${da}</div><div class="course-stat-label">Done</div></div>
          ${c.grade?`<div class="course-stat"><div class="course-stat-val">${escHtml(c.grade)}</div><div class="course-stat-label">Grade</div></div>`:''}
        </div>
        <div class="course-card-actions">
          <button class="btn btn-sm btn-outline" onclick="event.stopPropagation(); editCourse('${c.id}')">✏️ Edit</button>
          <button class="btn btn-sm btn-outline" onclick="event.stopPropagation(); toggleCourseStatus('${c.id}')">${c.status === 'completed' ? '🔄 Re-open' : '✅ Complete'}</button>
          <button class="btn btn-sm btn-danger" onclick="event.stopPropagation(); deleteCourse('${c.id}')">🗑️ Delete</button>
        </div>
      </div>`;
    }).join('');
  }

  renderList(activeCourses, activeGrid, 'No active courses.');
  renderList(completedCourses, completedGrid, 'No completed courses.');
  renderList(upcomingCourses, upcomingGrid, 'No upcoming courses.');
  renderList(gateCourses, gateGrid, 'No GATE courses.');
}
function deleteCourse(id) { STATE.courses=STATE.courses.filter(c=>c.id!==id); save(); renderCourses(); showToast('Deleted','info'); }
function toggleCourseStatus(id) {
  const c = STATE.courses.find(x => x.id === id);
  if (!c) return;
  if (c.status === 'completed') {
    // Re-open: instant toggle
    c.status = 'active';
    save();
    renderCourses();
    showToast('Course re-opened', 'success');
  } else {
    // Complete: open modal to enter grade
    openModal('🎓 Complete Course', `
      <div style="text-align:center; margin-bottom:20px;">
        <div style="font-size:48px; margin-bottom:8px;">🎉</div>
        <div style="font-size:18px; font-weight:600; color:var(--text-primary);">${escHtml(c.name)}</div>
        <div style="font-size:13px; color:var(--text-muted); margin-top:4px;">${escHtml(c.code || '')} • ${escHtml(c.prof || '')}</div>
      </div>
      <div class="form-group">
        <label class="form-label">📊 Grade Achieved</label>
        <select class="form-input" id="f_courseGrade">
          <option value="">— Select Grade —</option>
          <option value="O">O (Outstanding)</option>
          <option value="A+">A+</option>
          <option value="A">A</option>
          <option value="B+">B+</option>
          <option value="B">B</option>
          <option value="C+">C+</option>
          <option value="C">C</option>
          <option value="D">D</option>
          <option value="F">F (Fail)</option>
          <option value="P">P (Pass)</option>
        </select>
      </div>
      <div class="form-actions">
        <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="completeCourse('${c.id}')">Save & Complete</button>
      </div>
    `);
  }
}

window.isBulkEditMode = false;
function toggleBulkEditMode() {
  window.isBulkEditMode = !window.isBulkEditMode;
  const bar = document.getElementById('bulkActionsBar');
  const btn = document.getElementById('bulkEditToggleBtn');
  if (bar) bar.style.display = window.isBulkEditMode ? 'flex' : 'none';
  if (btn) {
    btn.textContent = window.isBulkEditMode ? 'Cancel Bulk Edit' : 'Bulk Edit';
    btn.classList.toggle('btn-primary', window.isBulkEditMode);
    btn.classList.toggle('btn-outline', !window.isBulkEditMode);
  }
  
  // Populate semester dropdown
  if (window.isBulkEditMode) {
    const sel = document.getElementById('bulkSemesterSelect');
    if (sel) {
      const semesters = [{name: STATE.semester.name||'Current Semester'}, ...(STATE.semesters||[]), ...(STATE.futureSemesters||[])];
      sel.innerHTML = '<option value="">-- Select Semester --</option>' + semesters.map(s => `<option value="${escHtml(s.name)}">${escHtml(s.name)}</option>`).join('');
    }
  }
  
  renderCourses();
  updateBulkSelectedCount();
}

window.updateBulkSelectedCount = function() {
  const checkboxes = document.querySelectorAll('.course-checkbox:checked');
  const countSpan = document.getElementById('bulkSelectedCount');
  if (countSpan) countSpan.textContent = checkboxes.length;
}

window.applyBulkSemesterAssignment = function() {
  const sel = document.getElementById('bulkSemesterSelect');
  const targetSem = sel ? sel.value : '';
  if (!targetSem) { showToast('Please select a semester', 'warning'); return; }
  
  const checkboxes = document.querySelectorAll('.course-checkbox:checked');
  if (checkboxes.length === 0) { showToast('No courses selected', 'warning'); return; }
  
  let count = 0;
  checkboxes.forEach(cb => {
    const c = STATE.courses.find(x => x.id === cb.value);
    if (c) {
      c.semester = targetSem;
      count++;
    }
  });
  
  if (count > 0) {
    save();
    toggleBulkEditMode(); // turn it off after apply
    showToast(`Assigned ${count} course(s) to ${targetSem}`, 'success');
  }
}

function completeCourse(id) {
  const c = STATE.courses.find(x => x.id === id);
  if (!c) return;
  const grade = document.getElementById('f_courseGrade')?.value || '';
  c.status = 'completed';
  c.grade = grade;
  save();
  closeModal();
  renderCourses();
  showToast(`${c.name} completed! 🎉`, 'success');
}
function editCourse(id) { const c=STATE.courses.find(x=>x.id===id); openModal('Edit Course', buildCourseForm(c)); }
function buildCourseForm(c={}) {
  const attHtml = c.attachment ? `<div style="margin-top:8px;"><a href="${escHtml(c.attachment)}" target="_blank" style="font-size:12px; color:var(--accent);">🔗 View current attachment</a></div>` : '';
  const semesters = [{name: STATE.semester.name||'Current Semester'}, ...(STATE.semesters||[]), ...(STATE.futureSemesters||[])];
  const semOpts = semesters.map(s => `<option value="${escHtml(s.name)}" ${c.semester===s.name?'selected':''}>${escHtml(s.name)}</option>`).join('');
  return `
    <div class="form-group"><label class="form-label">Course Code</label><input type="text" id="f_courseCode" class="form-input" value="${escHtml(c.code||'')}" placeholder="e.g. CS101"/></div>
    <div class="form-group"><label class="form-label">Course Name</label><input type="text" id="f_courseName" class="form-input" value="${escHtml(c.name||'')}" placeholder="e.g. Intro to Computer Science"/></div>
    <div class="form-group"><label class="form-label">Professor/Instructor</label><input type="text" id="f_courseProf" class="form-input" value="${escHtml(c.prof||'')}" placeholder="e.g. Dr. Smith"/></div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Color</label><input type="color" id="f_courseColor" class="form-input" value="${c.color||'#3b82f6'}" style="height:40px;padding:2px;"/></div>
      <div class="form-group"><label class="form-label">Semester</label><select id="f_courseSemester" class="form-select"><option value="">No Semester</option>${semOpts}</select></div>
    </div>
    <div class="form-group">
      <label class="form-label">Status</label>
      <select id="f_courseStatus" class="form-select">
        <option value="active" ${c.status !== 'completed' && c.status !== 'upcoming' ? 'selected' : ''}>Active</option>
        <option value="upcoming" ${c.status === 'upcoming' ? 'selected' : ''}>Upcoming</option>
        <option value="completed" ${c.status === 'completed' ? 'selected' : ''}>Completed</option>
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">Course Syllabus / Material (PDF)</label>
      <input type="file" id="f_courseFile" accept=".pdf,.ppt,.pptx" class="form-input" style="padding: 6px;" />
      ${attHtml}
    </div>
    <div class="form-group">
      <label class="form-label" style="display:flex; align-items:center; gap:8px;">
        <input type="checkbox" id="f_courseGate" style="width:16px; height:16px;" ${c.category === 'gate' ? 'checked' : ''} />
        This is a GATE Course
      </label>
    </div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" id="saveCourseBtn" onclick="handleSaveCourse('${c.id||''}')">Save Course</button></div>`;
}
async function handleSaveCourse(id) {
  const btn = document.getElementById('saveCourseBtn');
  btn.disabled = true; btn.textContent = "Saving...";
  try {
    const fileInput = document.getElementById('f_courseFile');
    let attachment = null;
    if (fileInput && fileInput.files.length > 0) attachment = await uploadFile(fileInput.files[0]);
    
    const code=document.getElementById('f_courseCode')?.value||'';
    const name=document.getElementById('f_courseName')?.value||'';
    const prof=document.getElementById('f_courseProf')?.value||'';
    const color=document.getElementById('f_courseColor')?.value||'#3b82f6';
    const status=document.getElementById('f_courseStatus')?.value||'active';
    const semester=document.getElementById('f_courseSemester')?.value||'';
    const category=document.getElementById('f_courseGate')?.checked ? 'gate' : '';
    if (!id) STATE.courses.push({ id: genId(), code, name, prof, color, status, semester, category, attachment });
    else { const c=STATE.courses.find(x=>x.id===id); if(c) { c.code=code; c.name=name; c.prof=prof; c.color=color; c.status=status; c.semester=semester; c.category=category; if(attachment) c.attachment=attachment; } }
    save(); renderCourses(); closeModal(); showToast('Course saved','success');
  } catch(e) {
    showToast('Failed: ' + e.message, 'error');
    btn.disabled = false; btn.textContent = "Save Course";
  }
}

// ==================== SYLLABUS ====================
function openSyllabus(id) {
  const c = STATE.courses.find(x => x.id === id);
  if(!c) return;
  if(!c.syllabus) c.syllabus = [];
  openModal(`📚 Syllabus — ${escHtml(c.name)}`, buildSyllabusModal(c));
}

function buildSyllabusModal(c) {
  const total = c.syllabus.length;
  const done = c.syllabus.filter(s => s.done).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  return `
    <div class="syl-header">
      <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:0;">
        <div class="syl-progress-bar-wrap"><div class="syl-progress-bar" style="width:${pct}%"></div></div>
        <span class="syl-progress-label">${done}/${total} Done</span>
      </div>
      <button class="btn btn-primary btn-sm" onclick="addSyllabusItem('${c.id}')">+ Add Topic</button>
    </div>
    <div id="syllabusList">
      ${renderSyllabusItems(c)}
    </div>
  `;
}

function renderSyllabusItems(c) {
  if(!c.syllabus || c.syllabus.length === 0) {
    return `<div class="empty-state"><span>📚</span><p>No topics yet — add one above!</p></div>`;
  }

  const rows = c.syllabus.map(s => {
    const diffs = ['easy','medium','hard'];
    const nextDiff = diffs[(diffs.indexOf(s.difficulty)+1) % 3];
    const topicCell = s._editing
      ? `<div class="syl-topic-name"><input class="syl-edit-input" id="editInput_${s.id}" value="${escHtml(s.topic||'')}" onkeydown="if(event.key==='Enter')saveSyllabusTopicEdit('${c.id}','${s.id}')" placeholder="Topic name..." /><button class="icon-btn" onclick="saveSyllabusTopicEdit('${c.id}','${s.id}')">✔️</button></div>`
      : `<div class="syl-topic-name"><span>${escHtml(s.topic||'Untitled')}</span></div>`;

    return `
      <tr class="${s.done?'syl-row-done':''}">
        <td class="syl-td-topic">${topicCell}</td>
        <td><div class="syl-pill theory ${s.theory?'on':''}" onclick="toggleSyl('${c.id}','${s.id}','theory')">✓</div></td>
        <td><div class="syl-pill pyq ${s.pyq?'on':''}" onclick="toggleSyl('${c.id}','${s.id}','pyq')">✓</div></td>
        <td><div class="syl-pill revision ${s.revision?'on':''}" onclick="toggleSyl('${c.id}','${s.id}','revision')">✓</div></td>
        <td>
          <select class="syl-diff-select diff-${s.difficulty}" onchange="updateSyllabusItem('${c.id}', '${s.id}', 'difficulty', this.value)">
            <option value="easy" ${s.difficulty==='easy'?'selected':''}>Easy</option>
            <option value="medium" ${s.difficulty==='medium'?'selected':''}>Medium</option>
            <option value="hard" ${s.difficulty==='hard'?'selected':''}>Hard</option>
          </select>
        </td>
        <td><div class="syl-done-btn ${s.done?'on':''}" onclick="toggleSyl('${c.id}','${s.id}','done')" title="${s.done?'Mark Incomplete':'Mark Complete'}">✓</div></td>
        <td>
          <div class="syl-actions">
            <button class="icon-btn" onclick="editSyllabusItem('${c.id}','${s.id}')" title="Edit">✏️</button>
            <button class="icon-btn del" onclick="deleteSyllabusItem('${c.id}','${s.id}')" title="Delete">🗑️</button>
          </div>
        </td>
      </tr>`;
  }).join('');

  return `
    <div class="syl-tracker-wrap">
      <table class="syl-tracker-table">
        <thead>
          <tr>
            <th class="syl-th-topic">Topic</th>
            <th class="syl-th-theory">Theory</th>
            <th class="syl-th-pyq">PYQ</th>
            <th class="syl-th-rev">Revision</th>
            <th>Difficulty</th>
            <th>Done</th>
            <th></th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function refreshSyllabus(c) {
  document.getElementById('syllabusList').innerHTML = renderSyllabusItems(c);
  // refresh progress bar
  const total = c.syllabus.length;
  const done = c.syllabus.filter(s => s.done).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const bar = document.querySelector('.syl-progress-bar');
  const lbl = document.querySelector('.syl-progress-label');
  if (bar) bar.style.width = pct + '%';
  if (lbl) lbl.textContent = `${done}/${total} Done`;
}

function addSyllabusItem(courseId) {
  const c = STATE.courses.find(x => x.id === courseId);
  if(!c) return;
  if(!c.syllabus) c.syllabus = [];
  const newItem = { id: genId(), topic: '', theory: false, pyq: false, revision: false, difficulty: 'medium', done: false, _editing: true };
  c.syllabus.push(newItem);
  save();
  refreshSyllabus(c);
  // focus the new input
  setTimeout(() => { const el = document.getElementById(`editInput_${newItem.id}`); if(el) el.focus(); }, 50);
}

function editSyllabusItem(courseId, itemId) {
  const c = STATE.courses.find(x => x.id === courseId);
  if(!c) return;
  const s = c.syllabus.find(x => x.id === itemId);
  if(!s) return;
  s._editing = !s._editing;
  refreshSyllabus(c);
  if (s._editing) setTimeout(() => { const el = document.getElementById(`editInput_${itemId}`); if(el) { el.focus(); el.select(); } }, 50);
}

function saveSyllabusTopicEdit(courseId, itemId) {
  const c = STATE.courses.find(x => x.id === courseId);
  if(!c) return;
  const s = c.syllabus.find(x => x.id === itemId);
  if(!s) return;
  const el = document.getElementById(`editInput_${itemId}`);
  if (el) s.topic = el.value.trim();
  s._editing = false;
  save();
  refreshSyllabus(c);
}

function toggleSyl(courseId, itemId, field) {
  const c = STATE.courses.find(x => x.id === courseId);
  if(!c) return;
  const s = c.syllabus.find(x => x.id === itemId);
  if(!s) return;
  s[field] = !s[field];
  save();
  refreshSyllabus(c);
}

function updateSyllabusItem(courseId, itemId, field, value) {
  const c = STATE.courses.find(x => x.id === courseId);
  if(!c) return;
  const s = c.syllabus.find(x => x.id === itemId);
  if(!s) return;
  s[field] = value;
  save();
  refreshSyllabus(c);
}

function deleteSyllabusItem(courseId, itemId) {
  const c = STATE.courses.find(x => x.id === courseId);
  if(!c) return;
  c.syllabus = c.syllabus.filter(x => x.id !== itemId);
  save();
  document.getElementById('syllabusList').innerHTML = renderSyllabusItems(c);
}
// ==================== TO-DO LIST ====================
function renderTodos() {
  const list = document.getElementById('todoList');
  if (!list) return;
  if (!STATE.todos) STATE.todos = [];
  const pendingTodos = STATE.todos.filter(t => !t.done);
  if (pendingTodos.length === 0) {
    list.innerHTML = STATE.todos.length > 0 
      ? '<div class="empty-state"><span>✅</span><p>All to-dos completed! Great job!</p></div>'
      : '<div class="empty-state"><span>📝</span><p>No to-dos yet. Add one above!</p></div>';
    return;
  }
  list.innerHTML = pendingTodos.map(t => `
    <div class="exercise-row todo-item" id="todo-${t.id}">
      <div class="ex-name">${escHtml(t.text)}</div>
      <div style="flex-grow:1;"></div>
      <div class="exercise-done-check" onclick="toggleTodo('${t.id}')"></div>
      <button class="btn btn-sm btn-danger" style="margin-left:12px; padding:4px 8px; font-size:14px;" onclick="deleteTodo('${t.id}')">🗑️</button>
    </div>
  `).join('');
}

function addTodo(text) {
  text = text.trim();
  if (!text) return;
  if (!STATE.todos) STATE.todos = [];
  STATE.todos.push({ id: genId(), text, done: false, dateCreated: new Date().toISOString() });
  save();
  renderTodos();
  renderDashboard();
}

function toggleTodo(id) {
  const todo = STATE.todos.find(t => t.id === id);
  if (todo) {
    todo.done = !todo.done;
    todo.completedAt = todo.done ? new Date().toISOString() : null;
    
    const el = document.getElementById(`todo-${id}`);
    if (todo.done && el) {
      el.classList.add('todo-completing');
      setTimeout(() => {
        save();
        renderTodos();
        renderDashboard();
        showToast('To-do completed! ✅', 'success');
      }, 400);
    } else {
      save();
      renderTodos();
      renderDashboard();
      if (todo.done) {
        showToast('To-do completed! ✅', 'success');
      }
    }
  }
}

function deleteTodo(id) {
  STATE.todos = STATE.todos.filter(t => t.id !== id);
  save();
  renderTodos();
  renderDashboard();
}

function checkTodoNotifications() {
  if (!STATE.todos) return;
  const pendingTodos = STATE.todos.filter(t => !t.done).length;
  if (pendingTodos === 0) return;

  const intervalMins = STATE.todoNotificationInterval || 360;
  const intervalMs = intervalMins * 60 * 1000;
  
  const lastNotification = localStorage.getItem('lastTodoNotification');
  const now = Date.now();
  
  if (!lastNotification || (now - parseInt(lastNotification) >= intervalMs)) {
    const text = `You have ${pendingTodos} pending To-Do items left to complete!`;
    document.getElementById('reminderModalText').textContent = text;
    // Set timestamp
    const tsEl = document.getElementById('reminderTimestamp');
    if (tsEl) {
      tsEl.textContent = new Date().toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST';
    }
    document.getElementById('reminderOverlay').classList.add('open');
    const audio = document.getElementById('notificationSound');
    if (audio) {
      audio.volume = STATE.notificationVolume !== undefined ? STATE.notificationVolume : 1.0;
      audio.currentTime = 0;
      audio.play().catch(e => console.log('Audio play prevented', e));
    }
    
    // Fallback to browser notification if tab is in background (optional, but requested windowed popup so we skip browser notifications for now to avoid double notifications if they don't work well anyway)
    
    localStorage.setItem('lastTodoNotification', now.toString());
  }
}

function checkTodoReset() {
  const td = today();
  if (STATE.lastTodoResetDate && STATE.lastTodoResetDate !== td) {
    STATE.todos = STATE.todos.filter(t => !t.done);
    STATE.lastTodoResetDate = td;
    save();
    return true;
  } else if (!STATE.lastTodoResetDate) {
    STATE.lastTodoResetDate = td;
    save();
  }
  return false;
}

// ==================== DAILY PLANNER ====================
function renderPlanner() {
  const d1 = new Date(); d1.setDate(d1.getDate() + (STATE.dayOffset || 0));
  const d2 = new Date(); d2.setDate(d2.getDate() + (STATE.dayOffset || 0) + 1);
  
  const dateStr1 = d1.toISOString().split('T')[0];
  const dateStr2 = d2.toISOString().split('T')[0];
  
  const dayNames = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  
  const dayLabelEl = document.getElementById('dayLabel');
  if (dayLabelEl) dayLabelEl.textContent = `${formatDate(dateStr1)} – ${formatDate(dateStr2)}`;
  
  const sessions1 = STATE.sessions.filter(s => s.date === dateStr1).sort((a,b) => (a.time||'').localeCompare(b.time||''));
  const sessions2 = STATE.sessions.filter(s => s.date === dateStr2).sort((a,b) => (a.time||'').localeCompare(b.time||''));
  
  const renderDay = (sessions, dateStr, dayName) => {
    return `<div class="planner-day-col">
      <h3 style="margin-bottom:12px; text-align:center; color: var(--text-primary); font-size:16px;">${dayName} <span style="font-size:12px; color:var(--text-muted); font-weight:normal; margin-left:4px;">${formatDate(dateStr)}</span></h3>
      <div style="display:flex; flex-direction:column; gap:12px;">
      ${sessions.length === 0 
        ? `<div class="empty-state"><span>🗓️</span><p>No tasks scheduled.</p></div>`
        : sessions.map(s => {
          const isDone = (s.done === 'done' || s.done === true) ? 'done' : s.done === 'failed' ? 'failed' : '';
          const color = s.color || '#7c5cbf';
          
          let iconHtml = '';
          if (isDone === 'done') {
             iconHtml = `<svg viewBox="0 0 24 24" width="24" height="24" stroke="#4caf50" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>`;
          } else if (isDone === 'failed') {
             iconHtml = `<svg viewBox="0 0 24 24" width="24" height="24" stroke="#f44336" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
          }

          return `<div class="daily-task-row ${isDone}" style="border-left-color: ${color};">
            <div class="daily-time">${escHtml(s.time || 'All Day')}</div>
            <div class="daily-title">${escHtml(s.title)}</div>
            <div class="daily-check" onclick="toggleSessionDone('${s.id}')">
              ${iconHtml}
            </div>
            <button class="session-del" onclick="deleteSession('${s.id}')" title="Delete Task">✕</button>
          </div>`;
      }).join('')}
      </div>
      <button class="btn btn-outline" style="width:100%; margin-top:12px; font-size:12px; padding:6px;" onclick="addSessionForDate('${dateStr}')">+ Add Task for ${dayName}</button>
    </div>`;
  };

  document.getElementById('dailyGrid').innerHTML = renderDay(sessions1, dateStr1, dayNames[d1.getDay()]) + renderDay(sessions2, dateStr2, dayNames[d2.getDay()]);
}

window.toggleSessionDone = function(id) {
  const s = STATE.sessions.find(x => x.id === id);
  if (s) {
    if (s.done === 'done' || s.done === true) {
      s.done = 'failed';
    } else if (s.done === 'failed') {
      s.done = null;
    } else {
      s.done = 'done';
    }
    save();
    renderPlanner();
  }
};
function deleteSession(id) { STATE.sessions=STATE.sessions.filter(s=>s.id!==id); save(); renderPlanner(); renderDashboard(); showToast('Removed','info'); }
function addSessionForDate(date) { openModal('Add Study Session',buildSessionForm({date}),()=>saveSession('')); }
function buildSessionForm(s={}) {
  const co=STATE.courses.map(c=>`<option value="${escHtml(c.name)}" ${s.subject===c.name?'selected':''}>${escHtml(c.name)}</option>`).join('');
  return `<div class="form-group"><label class="form-label">Title *</label><input class="form-input" id="f_title" value="${escHtml(s.title||'')}" placeholder="e.g. Study Calculus"/></div>
    <div class="form-row"><div class="form-group"><label class="form-label">Date</label><input class="form-input" type="date" id="f_date" value="${s.date||today()}"/></div><div class="form-group"><label class="form-label">Time (e.g. 7:30 - 8:30)</label><input class="form-input" type="text" id="f_time" placeholder="e.g. 7.30-8.30" value="${s.time||''}"/></div></div>
    <div class="form-row"><div class="form-group"><label class="form-label">Subject</label><select class="form-select" id="f_subject"><option value="">No subject</option>${co}</select></div><div class="form-group"><label class="form-label">Color</label><input class="form-input" type="color" id="f_color" value="${s.color||'#7c5cbf'}"/></div></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveSession('${s.id||''}')">Save</button></div>`;
}
function saveSession(id='') {
  const title=document.getElementById('f_title')?.value?.trim(), date=document.getElementById('f_date')?.value;
  if (!title||!date) { showToast('Title & date required','error'); return; }
  let doneState = null;
  if (id) {
    const existing = STATE.sessions.find(s => s.id === id);
    if (existing) doneState = existing.done;
  }
  const data={id:id||genId(),title,date,time:document.getElementById('f_time')?.value||'',subject:document.getElementById('f_subject')?.value||'',color:document.getElementById('f_color')?.value||'#7c5cbf', done: doneState};
  if (id) { const idx=STATE.sessions.findIndex(s=>s.id===id); if(idx>=0) STATE.sessions[idx]=data; } else STATE.sessions.push(data);
  save(); closeModal(); renderPlanner(); renderDashboard(); showToast('Saved!','success');
}

// ==================== HABITS ====================
function calculateHabitStreak(habitId) {
  let streak = 0;
  let d = new Date();
  const td = d.toISOString().split('T')[0];
  
  const todayLog = STATE.habitLogs[`${habitId}_${td}`];
  if (todayLog === 'done' || todayLog === true) {
    streak++;
  } else if (todayLog === 'skipped') {
    return 0; // Skipped today breaks streak
  }
  
  d.setDate(d.getDate() - 1);
  let yd = d.toISOString().split('T')[0];
  
  const ydLog = STATE.habitLogs[`${habitId}_${yd}`];
  if (!todayLog && !ydLog) {
    return 0;
  }
  if (todayLog === 'skipped' || ydLog === 'skipped') {
    return streak;
  }
  
  while (true) {
    let currStr = d.toISOString().split('T')[0];
    const logVal = STATE.habitLogs[`${habitId}_${currStr}`];
    if (logVal === 'done' || logVal === true) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else {
      break; // false, null, or 'skipped' all break streak
    }
  }
  
  return streak;
}

function renderHabits() {
  const days=getMonthDays(STATE.habitMonthOffset);
  document.getElementById('habitMonthLabel').textContent=monthLabel(STATE.habitMonthOffset);
  const td=today();
  const container=document.getElementById('habitTrackerTable');
  if (!STATE.habits.length) { container.innerHTML=`<div class="empty-state"><span>🌱</span><p>No habits added yet.</p></div>`; return; }
  const dayHeaders=days.map(d=>{const dt=new Date(d+'T00:00:00');const n=dt.getDate();const isT=d===td;return `<th style="${isT?'color:var(--accent-light);':''}">${n}</th>`;}).join('');
  const rows=STATE.habits.map(h=>{
    const streak = calculateHabitStreak(h.id);
    const dayCells=days.map(d=>{
      const key=`${h.id}_${d}`;const logVal=STATE.habitLogs[key];const future=d>td;
      const checked = logVal === 'done' || logVal === true;
      const skipped = logVal === 'skipped';
      const cls = checked ? 'checked' : skipped ? 'skipped' : '';
      const icon = checked ? '✓' : skipped ? '✗' : '';
      return `<td><div class="habit-check ${cls} ${future?'future':''}" ${future?'':'onclick="toggleHabitLog(\''+h.id+'\',\''+d+'\')"'}>${icon}</div></td>`;
    }).join('');
    return `<tr><td class="habit-name-cell"><span style="font-size:16px;margin-right:6px">${h.emoji||'✅'}</span>${escHtml(h.name)}</td>${dayCells}<td class="habit-streak-cell">🔥 ${streak}</td><td><div class="habit-actions"><button class="icon-btn" onclick="editHabit('${h.id}')">✏️</button><button class="icon-btn" onclick="deleteHabit('${h.id}')">🗑️</button></div></td></tr>`;
  }).join('');
  container.innerHTML=`<table class="habit-table"><thead><tr><th style="text-align:left;padding-left:14px;">Habit</th>${dayHeaders}<th>Streak</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
}
function deleteHabit(id) {
  STATE.habits=STATE.habits.filter(h=>h.id!==id);
  Object.keys(STATE.habitLogs).filter(k=>k.startsWith(id+'_')).forEach(k=>delete STATE.habitLogs[k]);
  save(); renderHabits(); renderDashboard(); showToast('Removed','info');
}
function editHabit(id) {
  const h = STATE.habits.find(x => x.id === id);
  if (h) openModal('Edit Habit', buildHabitForm(h));
}
function buildHabitForm(h={}) {
  if (!STATE.customEmojis) STATE.customEmojis = ['✅','📚','💪','🧘','💧','🏃','🥗','😴','✍️','🎯','🧠','🎵','🌿','☀️','🚴','🍔','🚌','🎮','📦','🏋️','❤️','🏸','✈️','👗','🛒','💊','🎉','💸'];
  
  const emojiHtml = STATE.customEmojis.map((e,i)=>`<button type="button" style="font-size:20px;padding:4px;border-radius:6px;border:2px solid ${h.emoji===e?'var(--accent)':'transparent'};background:var(--bg-tertiary);cursor:pointer;" onclick="selectEmoji(this,'${e}')" oncontextmenu="removeHabitEmoji(${i}, '${h.id||''}'); return false;" data-emoji="${e}" title="Right-click to remove">${e}</button>`).join('');

  return `<div class="form-group"><label class="form-label">Habit Name *</label><input class="form-input" id="f_name" value="${escHtml(h.name||'')}" placeholder="e.g. Read for 30 mins"/></div>
    <div class="form-group"><label class="form-label">Emoji</label>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;font-size:12px;color:var(--text-muted);">
        <span>Select an emoji (Right-click to remove):</span>
        <div style="display:flex;gap:4px;">
          <input type="text" id="f_newHabitEmoji" placeholder="😀" style="width:36px;padding:2px;font-size:14px;border:1px solid var(--border);border-radius:4px;background:var(--bg-primary);color:var(--text-primary);text-align:center;" />
          <button type="button" class="btn btn-sm btn-outline" style="padding:2px 8px;" onclick="addHabitEmoji('${h.id||''}')">+</button>
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;" id="emojiPicker">${emojiHtml}</div>
      <input type="hidden" id="f_emoji" value="${h.emoji||'✅'}"/>
    </div>
    <div class="form-actions" style="justify-content: ${h.id ? 'space-between' : 'flex-end'}">
      ${h.id ? `<button type="button" class="btn btn-danger" onclick="deleteHabit('${h.id}'); closeModal();">🗑️ Delete</button>` : ''}
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancel</button>
        <button type="button" class="btn btn-primary" onclick="saveHabit('${h.id||''}')">Save</button>
      </div>
    </div>`;
}

function addHabitEmoji(hid) {
  const input = document.getElementById('f_newHabitEmoji');
  if (!input) return;
  const val = input.value.trim();
  if (val) {
    if (!STATE.customEmojis) STATE.customEmojis = [];
    if (!STATE.customEmojis.includes(val)) {
      STATE.customEmojis.push(val);
      save();
    }
    const h = { id: hid, name: document.getElementById('f_name').value, emoji: document.getElementById('f_emoji').value };
    openModal(hid ? 'Edit Habit' : 'Add Habit', buildHabitForm(h));
  }
}

function removeHabitEmoji(index, hid) {
  if (STATE.customEmojis && STATE.customEmojis.length > index) {
    STATE.customEmojis.splice(index, 1);
    save();
    const h = { id: hid, name: document.getElementById('f_name').value, emoji: document.getElementById('f_emoji').value };
    openModal(hid ? 'Edit Habit' : 'Add Habit', buildHabitForm(h));
  }
}
function selectEmoji(btn,emoji) {
  document.querySelectorAll('#emojiPicker button').forEach(b=>b.style.borderColor='transparent');
  btn.style.borderColor='var(--accent)';
  document.getElementById('f_emoji').value=emoji;
}
function saveHabit(id='') {
  const name=document.getElementById('f_name')?.value?.trim();
  if (!name) { showToast('Name required','error'); return; }
  const data={id:id||genId(),name,emoji:document.getElementById('f_emoji')?.value||'✅'};
  if (id) { const idx=STATE.habits.findIndex(h=>h.id===id); if(idx>=0) STATE.habits[idx]=data; } else STATE.habits.push(data);
  save(); closeModal(); renderHabits(); renderDashboard(); showToast('Saved!','success');
}

// ==================== WORKOUT ====================
let workoutSubTab = 'today';

function renderWorkout() {
  renderWorkoutSubTab(STATE.workoutSubTab || 'today');
}

function setWorkoutSubTab(tab) {
  STATE.workoutSubTab = tab;
  document.querySelectorAll('.sub-tab').forEach(b => b.classList.toggle('active', b.dataset.subtab === tab));
  document.querySelectorAll('.subtab-panel').forEach(p => p.classList.toggle('active', p.id === `subtab-${tab}`));
  renderWorkoutSubTab(tab);
}

function renderWorkoutSubTab(tab) {
  switch(tab) {
    case 'today': renderWorkoutToday(); break;
    case 'plan': renderWorkoutPlan(); break;
    case 'machines': renderMachines(); break;
    case 'activities': renderActivities(); break;
    case 'history': renderWorkoutHistory(); break;
  }
}

// ---- TODAY ----
function renderWorkoutToday() {
  const d = new Date();
  d.setDate(d.getDate() + (STATE.workoutDateOffset || 0));
  const td = d.toISOString().split('T')[0];
  const dow = dayOfWeek(td);

  const dayLabelEl = document.getElementById('workoutDayLabel');
  if (dayLabelEl) {
    dayLabelEl.textContent = (td === today() ? 'Today (' : '') + formatDate(td) + (td === today() ? ')' : '');
  }

  // Gym log today
  const gymEl = document.getElementById('todayGymLog');
  const gymLog = STATE.workout.gymLogs.filter(g => g.date === td);
  if (gymLog.length === 0) {
    gymEl.innerHTML = `<div class="empty-state"><span>🏋️</span><p>No gym session logged today.</p></div>`;
  } else {
    gymEl.innerHTML = gymLog.map(g => `
      <div class="gym-log-entry">
        <div class="gym-log-header">
          <div class="gym-log-title">🏋️ Gym Session</div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-sm btn-outline" onclick="editGymLog('${g.id}')">✏️</button>
            <button class="btn btn-sm btn-danger" onclick="deleteGymLog('${g.id}')">🗑️</button>
          </div>
        </div>
        <div class="gym-log-meta">
          <span>⏱️ ${g.duration||'?'} min</span>
          ${g.calories ? `<span>🔥 ${g.calories} cal</span>` : ''}
          ${g.notes ? `<span>📝 ${escHtml(g.notes)}</span>` : ''}
        </div>
        <div class="exercise-list">
          ${(g.exercises||[]).map((ex,idx) => `
            <div class="exercise-row ${ex.done?'done-row':''}">
              <div class="ex-name">${escHtml(ex.machineName||ex.name||'Exercise')}</div>
              <div>${ex.sets||'?'} sets</div>
              <div>${ex.reps||'?'} reps</div>
              <div>${ex.weight||'—'} kg</div>
              <div class="exercise-done-check ${ex.done?'done':''}" onclick="toggleExDone('${g.id}',${idx})">${ex.done?'✓':''}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');
  }

  // Activity checklist
  renderTodayActivityChecklist(td);

  // Today's planned exercises from active plan
  const planEl = document.getElementById('todayPlanExercises');
  const labelEl = document.getElementById('todayPlanDayLabel');
  labelEl.textContent = td === today() ? `Today is ${dow}` : `${dow} (${formatDate(td)})`;

  const activePlan = STATE.workout.plans.find(p => p.id === STATE.workout.activePlanId);
  if (!activePlan) {
    planEl.innerHTML = `<div class="empty-state"><span>📋</span><p>No active workout plan. Go to "Workout Plan" tab to create one.</p></div>`;
    return;
  }

  const todayExercises = activePlan.days[dow] || [];
  if (todayExercises.length === 0) {
    planEl.innerHTML = `<div class="empty-state"><span>😴</span><p>Rest day! No exercises planned for ${dow}.</p></div>`;
    return;
  }

  // Check which exercises are done in today's gym log
  const todayGym = STATE.workout.gymLogs.find(g => g.date === td);
  planEl.innerHTML = todayExercises.map((ex, idx) => {
    const uniqueKey = `${ex.machineName||ex.name}_${idx}`;
    const loggedEx = todayGym?.exercises?.find(e => e._planKey === uniqueKey);
    const done = loggedEx?.done || false;
    return `<div class="plan-today-exercise ${done?'done-ex':''}">
      <div class="exercise-done-check ${done?'done':''}" onclick="markPlanExerciseDone('${activePlan.id}','${dow}',${idx})">
        ${done?'✓':''}
      </div>
      <div style="flex:1;">
        <div class="plan-today-ex-name">${escHtml(ex.machineName||ex.name||'Exercise')}</div>
        <div class="plan-today-ex-machine">${ex.targetSets||'?'} sets × ${ex.targetReps||'?'} reps ${ex.targetWeight?`@ ${ex.targetWeight}kg`:''}</div>
      </div>
    </div>`;
  }).join('');
}

function toggleExDone(gymLogId, exIdx) {
  const g = STATE.workout.gymLogs.find(x => x.id === gymLogId);
  if (g && g.exercises[exIdx]) { g.exercises[exIdx].done = !g.exercises[exIdx].done; save(); renderWorkoutToday(); renderDashboard(); }
}

function markPlanExerciseDone(planId, dow, exIdx) {
  const d = new Date();
  d.setDate(d.getDate() + (STATE.workoutDateOffset || 0));
  const td = d.toISOString().split('T')[0];
  const plan = STATE.workout.plans.find(p => p.id === planId);
  if (!plan) return;
  const ex = plan.days[dow]?.[exIdx];
  if (!ex) return;

  let gymLog = STATE.workout.gymLogs.find(g => g.date === td);
  if (!gymLog) {
    gymLog = { id: genId(), date: td, duration: 0, exercises: [], notes: '', calories: 0 };
    STATE.workout.gymLogs.push(gymLog);
  }
  // Use a unique key combining name + index to prevent matching multiple exercises with the same name
  const uniqueKey = `${ex.machineName||ex.name}_${exIdx}`;
  const existing = gymLog.exercises.findIndex(e => e._planKey === uniqueKey);
  if (existing >= 0) {
    gymLog.exercises[existing].done = !gymLog.exercises[existing].done;
  } else {
    gymLog.exercises.push({ machineName: ex.machineName||ex.name||'Exercise', sets: ex.targetSets||0, reps: ex.targetReps||0, weight: ex.targetWeight||0, done: true, _planKey: uniqueKey });
  }
  save(); renderWorkoutToday(); renderDashboard();
  showToast('Exercise marked!', 'success');
}

function deleteGymLog(id) { STATE.workout.gymLogs=STATE.workout.gymLogs.filter(g=>g.id!==id); save(); renderWorkoutToday(); renderDashboard(); showToast('Deleted','info'); }
function deleteBadmintonLog(id) { STATE.workout.badmintonLogs=STATE.workout.badmintonLogs.filter(b=>b.id!==id); save(); renderWorkoutToday(); renderBadminton(); renderDashboard(); showToast('Deleted','info'); }

function openLogGym(existingId = '') {
  const d = new Date();
  d.setDate(d.getDate() + (STATE.workoutDateOffset || 0));
  const selDate = d.toISOString().split('T')[0];

  const existing = existingId ? STATE.workout.gymLogs.find(g => g.id === existingId) : null;
  const machineOpts = STATE.workout.machines.map(m => `<option value="${m.id}" data-name="${escHtml(m.name)}">${escHtml(m.name)} (${m.category})</option>`).join('');
  const exRows = (existing?.exercises || []).map((ex, i) => buildExerciseInputRow(i, ex)).join('');

  openModal(existingId ? 'Edit Gym Log' : '🏋️ Log Gym Session', `
    <div class="form-row">
      <div class="form-group"><label class="form-label">Date</label><input class="form-input" type="date" id="f_gymDate" value="${existing?.date||selDate}"/></div>
      <div class="form-group"><label class="form-label">Duration (min)</label><input class="form-input" type="number" min="1" id="f_gymDuration" value="${existing?.duration||''}"/></div>
    </div>
    <div class="form-group"><label class="form-label">Calories Burned</label><input class="form-input" type="number" min="0" id="f_gymCalories" value="${existing?.calories||''}" placeholder="e.g. 350"/></div>
    <div class="form-group"><label class="form-label">Exercises</label>
      <div id="exerciseInputList" style="display:flex;flex-direction:column;gap:8px;">${exRows}</div>
      <button class="btn btn-sm btn-outline" style="margin-top:8px;width:100%;" onclick="addExerciseInputRow()">+ Add Exercise</button>
    </div>
    <div class="form-group"><label class="form-label">Notes</label><textarea class="form-textarea" id="f_gymNotes" style="min-height:60px;">${escHtml(existing?.notes||'')}</textarea></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveGymLog('${existingId}')">Save Log</button></div>
  `);
}
function editGymLog(id) { openLogGym(id); }

function buildExerciseInputRow(i, ex = {}) {
  const machineOpts = STATE.workout.machines.map(m => `<option value="${m.id}" data-name="${escHtml(m.name)}" ${ex.machineName===m.name?'selected':''}>${escHtml(m.name)}</option>`).join('');
  return `<div class="exercise-input-row" style="background:var(--bg-tertiary);padding:10px;border-radius:8px;display:grid;grid-template-columns:2fr 1fr 1fr 1fr 28px;gap:6px;align-items:center;">
    <select class="form-select" name="ex_machine" style="padding:5px;font-size:12px;"><option value="">Select machine/exercise</option>${machineOpts}</select>
    <input class="form-input" name="ex_sets" type="number" min="1" placeholder="Sets" value="${ex.sets||''}" style="padding:5px;font-size:12px;"/>
    <input class="form-input" name="ex_reps" type="number" min="1" placeholder="Reps" value="${ex.reps||''}" style="padding:5px;font-size:12px;"/>
    <input class="form-input" name="ex_weight" type="number" min="0" step="0.5" placeholder="kg" value="${ex.weight||''}" style="padding:5px;font-size:12px;"/>
    <button onclick="this.closest('.exercise-input-row').remove()" style="color:var(--red);font-size:16px;padding:2px;">✕</button>
  </div>`;
}

function addExerciseInputRow() {
  const list = document.getElementById('exerciseInputList');
  if (!list) return;
  const i = list.children.length;
  const div = document.createElement('div');
  div.innerHTML = buildExerciseInputRow(i);
  list.appendChild(div.firstElementChild);
}

function saveGymLog(id = '') {
  const date = document.getElementById('f_gymDate')?.value || today();
  const duration = parseInt(document.getElementById('f_gymDuration')?.value) || 0;
  const calories = parseInt(document.getElementById('f_gymCalories')?.value) || 0;
  const notes = document.getElementById('f_gymNotes')?.value || '';
  const rows = document.querySelectorAll('.exercise-input-row');
  const exercises = [];
  rows.forEach(row => {
    const sel = row.querySelector('select[name="ex_machine"]');
    const sets = parseInt(row.querySelector('input[name="ex_sets"]')?.value) || 0;
    const reps = parseInt(row.querySelector('input[name="ex_reps"]')?.value) || 0;
    const weight = parseFloat(row.querySelector('input[name="ex_weight"]')?.value) || 0;
    const opt = sel?.selectedOptions?.[0];
    const machineName = opt?.dataset?.name || sel?.value || '';
    if (machineName || sets || reps) exercises.push({ machineName, sets, reps, weight, done: false });
  });
  const data = { id: id||genId(), date, duration, calories, exercises, notes };
  if (id) { const idx = STATE.workout.gymLogs.findIndex(g=>g.id===id); if(idx>=0) STATE.workout.gymLogs[idx]=data; } else STATE.workout.gymLogs.push(data);
  save(); closeModal(); renderWorkoutToday(); renderWorkoutHistory(); renderDashboard();
  showToast('Gym session saved!', 'success');
}

// ---- WORKOUT PLAN ----
function renderWorkoutPlan() {
  const sel = document.getElementById('activePlanSelect');
  const prev = sel.value;
  sel.innerHTML = '<option value="">— Select plan —</option>' + STATE.workout.plans.map(p => `<option value="${p.id}" ${p.id===STATE.workout.activePlanId?'selected':''}>${escHtml(p.name)}</option>`).join('');
  sel.value = prev || (STATE.workout.activePlanId || '');

  const planId = sel.value;
  const plan = STATE.workout.plans.find(p => p.id === planId);
  const editor = document.getElementById('planEditor');

  if (!plan) {
    editor.innerHTML = `<div class="empty-state full-empty"><span>📋</span><p>No plan selected. Create a new plan or select one.</p></div>`;
    return;
  }

  const dows = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const cols = dows.map(dow => {
    const exs = plan.days[dow] || [];
    const exHtml = exs.map((ex, i) => `<div class="plan-exercise-tag">${escHtml(ex.machineName||ex.name||'')}<button class="del-ex" onclick="removePlanExercise('${plan.id}','${dow}',${i})">✕</button></div>`).join('');
    return `<div class="plan-day-col">
      <div class="plan-day-name">${dow}</div>
      ${exHtml}
      <div class="plan-add-ex" onclick="addExToPlanDay('${plan.id}','${dow}')">+ Add</div>
    </div>`;
  }).join('');

  editor.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <h3 style="font-size:16px;font-weight:700;">${escHtml(plan.name)}</h3>
      <button class="btn btn-sm btn-danger" onclick="deleteWorkoutPlan('${plan.id}')">🗑️ Delete Plan</button>
    </div>
    <p style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">Click "+ Add" on a day to add exercises. This plan ${plan.id===STATE.workout.activePlanId?'<strong style="color:var(--green)">is currently ACTIVE ✅</strong>':'is not active'}.</p>
    <div class="plan-days-scroll"><div class="plan-days-grid">${cols}</div></div>
  `;
}

function addExToPlanDay(planId, dow) {
  const plan = STATE.workout.plans.find(p => p.id === planId);
  if (!plan) return;
  const machineOpts = STATE.workout.machines.map(m => `<option value="${m.id}" data-name="${escHtml(m.name)}">${escHtml(m.name)} (${m.category})</option>`).join('');
  openModal(`Add Exercise — ${dow}`, `
    <div class="form-group">
      <label class="form-label">Machine / Exercise *</label>
      <select class="form-select" id="f_planMachine"><option value="">Select...</option>${machineOpts}<option value="_custom">✏️ Custom exercise name</option></select>
    </div>
    <div class="form-group" id="customExWrap" style="display:none;">
      <label class="form-label">Custom Exercise Name</label>
      <input class="form-input" id="f_customEx" placeholder="e.g. Push-ups"/>
    </div>
    <div class="form-row-3">
      <div class="form-group"><label class="form-label">Target Sets</label><input class="form-input" type="number" min="1" id="f_planSets" placeholder="3"/></div>
      <div class="form-group"><label class="form-label">Target Reps</label><input class="form-input" type="number" min="1" id="f_planReps" placeholder="12"/></div>
      <div class="form-group"><label class="form-label">Target Weight (kg)</label><input class="form-input" type="number" min="0" step="0.5" id="f_planWeight" placeholder="0"/></div>
    </div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="savePlanExercise('${planId}','${dow}')">Add</button>
    </div>
  `);
  document.getElementById('f_planMachine').addEventListener('change', function() {
    document.getElementById('customExWrap').style.display = this.value === '_custom' ? 'flex' : 'none';
  });
}

function savePlanExercise(planId, dow) {
  const plan = STATE.workout.plans.find(p => p.id === planId);
  if (!plan) return;
  const sel = document.getElementById('f_planMachine');
  let machineName = '';
  if (sel.value === '_custom') machineName = document.getElementById('f_customEx')?.value?.trim();
  else machineName = sel.selectedOptions[0]?.dataset?.name || '';
  if (!machineName) { showToast('Select or enter an exercise','error'); return; }
  if (!plan.days[dow]) plan.days[dow] = [];
  plan.days[dow].push({
    machineName,
    targetSets: parseInt(document.getElementById('f_planSets')?.value) || 3,
    targetReps: parseInt(document.getElementById('f_planReps')?.value) || 12,
    targetWeight: parseFloat(document.getElementById('f_planWeight')?.value) || 0,
  });
  save(); closeModal(); renderWorkoutPlan();
  showToast('Exercise added to plan!', 'success');
}

function removePlanExercise(planId, dow, idx) {
  const plan = STATE.workout.plans.find(p => p.id === planId);
  if (plan?.days[dow]) { plan.days[dow].splice(idx, 1); save(); renderWorkoutPlan(); }
}

function deleteWorkoutPlan(id) {
  STATE.workout.plans = STATE.workout.plans.filter(p => p.id !== id);
  if (STATE.workout.activePlanId === id) STATE.workout.activePlanId = null;
  save(); renderWorkoutPlan(); renderWorkoutToday();
  showToast('Plan deleted', 'info');
}

function addWorkoutPlan() {
  openModal('New Workout Plan', `
    <div class="form-group"><label class="form-label">Plan Name *</label><input class="form-input" id="f_planName" placeholder="e.g. Push-Pull-Legs, 5-Day Split"/></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveNewPlan()">Create Plan</button></div>
  `);
}
function saveNewPlan() {
  const name = document.getElementById('f_planName')?.value?.trim();
  if (!name) { showToast('Name required','error'); return; }
  const plan = { id: genId(), name, days: {Mon:[],Tue:[],Wed:[],Thu:[],Fri:[],Sat:[],Sun:[]} };
  STATE.workout.plans.push(plan);
  save(); closeModal();
  document.getElementById('activePlanSelect').value = plan.id;
  renderWorkoutPlan();
  showToast('Plan created!', 'success');
}

function setActivePlan() {
  const id = document.getElementById('activePlanSelect').value;
  if (!id) { showToast('Select a plan first','error'); return; }
  STATE.workout.activePlanId = id;
  save(); renderWorkoutPlan(); renderWorkoutToday();
  showToast('Active plan set!', 'success');
}

// ---- MACHINES ----
function renderMachines() {
  const mFilterGroup = document.getElementById('machineFilterGroup');
  if (mFilterGroup) {
    mFilterGroup.innerHTML = `<button class="filter-btn ${STATE.machineFilter==='all'?'active':''}" data-machine-filter="all">All</button>` +
      STATE.categories.machines.map(c => `<button class="filter-btn ${STATE.machineFilter===c?'active':''}" data-machine-filter="${escHtml(c)}">${escHtml(c)}</button>`).join('');
  }
  const grid = document.getElementById('machinesGrid');
  let machines = STATE.workout.machines;
  if (STATE.machineFilter !== 'all') machines = machines.filter(m => categoryMatch(m.category, STATE.machineFilter));
  if (!machines.length) { grid.innerHTML = `<div class="empty-state full-empty"><span>🏋️</span><p>No machines found. Add one!</p></div>`; return; }
  const catColor = { Cardio:'var(--red)', Strength:'var(--blue)', Flexibility:'var(--teal)', 'Free Weights':'var(--orange)', Other:'var(--text-muted)' };
  grid.innerHTML = machines.map(m => `
    <div class="machine-card" style="border-left:3px solid ${catColor[m.category]||'var(--accent)'}">
      <div class="machine-card-name">${escHtml(m.name)}</div>
      <div class="machine-card-cat"><span class="tag" style="background:${catColor[m.category]||'var(--accent)'}22;color:${catColor[m.category]||'var(--accent)'}">${m.category}</span></div>
      ${m.muscles ? `<div class="machine-card-muscles">💪 ${escHtml(m.muscles)}</div>` : ''}
      ${m.notes ? `<div class="machine-card-notes">"${escHtml(m.notes)}"</div>` : ''}
      <div class="machine-card-actions">
        <button class="btn btn-sm btn-outline" onclick="editMachine('${m.id}')">✏️ Edit</button>
        <button class="btn btn-sm btn-danger" onclick="deleteMachine('${m.id}')">🗑️</button>
      </div>
    </div>`).join('');
}
function deleteMachine(id) { STATE.workout.machines=STATE.workout.machines.filter(m=>m.id!==id); save(); renderMachines(); showToast('Removed','info'); }
function editMachine(id) { const m=STATE.workout.machines.find(x=>x.id===id); openModal('Edit Machine',buildMachineForm(m)); }
function buildMachineForm(m={}) {
  const catOpts = STATE.categories.machines.map(c => `<option value="${escHtml(c)}" ${m.category===c?'selected':''}>${escHtml(c)}</option>`).join('');
  return `
    <div class="form-group"><label class="form-label">Machine / Exercise Name *</label><input class="form-input" id="f_machineName" value="${escHtml(m.name||'')}" placeholder="e.g. Treadmill, Bench Press, Pull-ups"/></div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Category</label>
        <select class="form-select" id="f_machCat">${catOpts}</select>
      </div>
      <div class="form-group"><label class="form-label">Muscles Targeted</label><input class="form-input" id="f_muscles" value="${escHtml(m.muscles||'')}" placeholder="e.g. Chest, Biceps"/></div>
    </div>
    <div class="form-group"><label class="form-label">Notes / Instructions</label><textarea class="form-textarea" id="f_machNotes" style="min-height:60px;">${escHtml(m.notes||'')}</textarea></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveMachine('${m.id||''}')">Save</button></div>`;
}
function saveMachine(id='') {
  const name=document.getElementById('f_machineName')?.value?.trim();
  if (!name) { showToast('Name required','error'); return; }
  const data={id:id||genId(),name,category:document.getElementById('f_machCat')?.value||'Other',muscles:document.getElementById('f_muscles')?.value||'',notes:document.getElementById('f_machNotes')?.value||''};
  if (id) { const idx=STATE.workout.machines.findIndex(m=>m.id===id); if(idx>=0) STATE.workout.machines[idx]=data; } else STATE.workout.machines.push(data);
  save(); closeModal(); renderMachines(); showToast(id?'Updated!':'Machine added!','success');
}

// ---- BADMINTON / ACTIVITIES ----
function renderActivities() {
  // Render custom activities management cards
  const custList = document.getElementById('customActivitiesList');
  if (custList) {
    const activities = STATE.workout.customActivities || [];
    if (activities.length === 0) {
      custList.innerHTML = `<div class="empty-state"><span>🏃</span><p>No custom sports added. Click "+ Add Sport" to add cricket, running, etc.</p></div>`;
    } else {
      custList.innerHTML = `<div style="display:flex;flex-wrap:wrap;gap:8px;">${activities.map(a => `
        <div class="machine-card" style="min-width:auto; padding:12px; display:inline-flex; align-items:center; gap:8px; border-left:3px solid var(--accent);">
          <span style="font-size:20px;">${a.emoji || '🏃'}</span>
          <span style="font-weight:600;">${escHtml(a.name)}</span>
          <button class="icon-btn del" onclick="deleteCustomActivity('${a.id}')" style="margin-left:8px;">🗑️</button>
        </div>
      `).join('')}</div>`;
    }
  }

  // Render combined activity logs (badminton + custom)
  const allLogs = [];
  STATE.workout.badmintonLogs.forEach(b => allLogs.push({type:'badminton', name:'🏸 Badminton', date:b.date, duration:b.duration, calories:b.calories||0, id:b.id, source:'badminton'}));
  (STATE.workout.activityLogs||[]).forEach(a => allLogs.push({type:'custom', name:a.activityName, date:a.date, duration:a.duration, calories:a.calories||0, id:a.id, source:'activity'}));
  
  let filtered = allLogs;
  if (STATE.activityFilter === 'badminton') filtered = allLogs.filter(l => l.source === 'badminton');
  if (STATE.activityFilter === 'custom') filtered = allLogs.filter(l => l.source === 'activity');
  filtered.sort((a,b) => b.date.localeCompare(a.date));

  // Stats
  const totalMin = filtered.reduce((s,l) => s+(parseInt(l.duration)||0), 0);
  const totalCal = filtered.reduce((s,l) => s+(parseInt(l.calories)||0), 0);
  document.getElementById('badmintonStats').innerHTML = `
    <div class="badminton-stat"><div class="badminton-stat-val">${filtered.length}</div><div class="badminton-stat-label">Total Sessions</div></div>
    <div class="badminton-stat"><div class="badminton-stat-val">${Math.round(totalMin/60*10)/10}h</div><div class="badminton-stat-label">Total Duration</div></div>
    <div class="badminton-stat"><div class="badminton-stat-val" style="color:var(--orange)">${totalCal}</div><div class="badminton-stat-label">Calories Burned</div></div>
  `;

  const tbody = document.getElementById('badmintonTbody');
  if (!filtered.length) { tbody.innerHTML=`<tr class="empty-row"><td colspan="5"><div class="empty-state"><span>🏸</span><p>No activity sessions logged yet.</p></div></td></tr>`; return; }
  tbody.innerHTML = filtered.map(l => `<tr>
    <td>${formatDate(l.date)}</td>
    <td>${escHtml(l.name)}</td>
    <td><strong>${l.duration||'—'}</strong> min</td>
    <td>🔥 ${l.calories||0} cal</td>
    <td><button class="icon-btn del" onclick="deleteActivityLog('${l.id}','${l.source}')">🗑️</button></td>
  </tr>`).join('');
}

function openLogBadminton(activityName = 'Badminton', activityId = '') {
  const d = new Date();
  d.setDate(d.getDate() + (STATE.workoutDateOffset || 0));
  const selDate = d.toISOString().split('T')[0];
  const isCustom = activityId !== '';
  const title = isCustom ? `🏃 Log ${escHtml(activityName)}` : '🏸 Log Badminton';

  openModal(title, `
    <div class="form-row">
      <div class="form-group"><label class="form-label">Date</label><input class="form-input" type="date" id="f_badDate" value="${selDate}"/></div>
      <div class="form-group"><label class="form-label">Duration (min) *</label><input class="form-input" type="number" min="1" id="f_badDuration" placeholder="45"/></div>
    </div>
    <div class="form-group"><label class="form-label">Calories Burned</label><input class="form-input" type="number" min="0" id="f_badCalories" placeholder="e.g. 200"/></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveActivityLog('${activityId}','${escHtml(activityName)}')">Save</button></div>
  `);
}

function saveActivityLog(activityId = '', activityName = 'Badminton') {
  const duration = document.getElementById('f_badDuration')?.value;
  if (!duration) { showToast('Duration required','error'); return; }
  const data = {
    id: genId(),
    date: document.getElementById('f_badDate')?.value || today(),
    duration: parseInt(duration),
    calories: parseInt(document.getElementById('f_badCalories')?.value) || 0,
  };
  if (!activityId) {
    // Badminton log
    STATE.workout.badmintonLogs.push(data);
  } else {
    // Custom activity log
    if (!STATE.workout.activityLogs) STATE.workout.activityLogs = [];
    STATE.workout.activityLogs.push({...data, activityId, activityName});
  }
  save(); closeModal(); renderWorkoutToday(); renderActivities(); renderWorkoutHistory(); renderDashboard();
  showToast(`${activityName} session logged!`, 'success');
}

function deleteActivityLog(id, source) {
  if (source === 'badminton') {
    STATE.workout.badmintonLogs = STATE.workout.badmintonLogs.filter(b => b.id !== id);
  } else {
    STATE.workout.activityLogs = (STATE.workout.activityLogs||[]).filter(a => a.id !== id);
  }
  save(); renderActivities(); renderWorkoutToday(); renderDashboard();
  showToast('Deleted', 'info');
}

function openAddCustomActivity() {
  openModal('🏃 Add Custom Sport/Activity', `
    <div class="form-group"><label class="form-label">Activity Name *</label><input class="form-input" id="f_actName" placeholder="e.g. Cricket, Running, Jogging, Football"/></div>
    <div class="form-group"><label class="form-label">Emoji</label><input class="form-input" id="f_actEmoji" value="🏃" style="width:60px;"/></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveCustomActivity()">Add</button></div>
  `);
}

function saveCustomActivity() {
  const name = document.getElementById('f_actName')?.value?.trim();
  if (!name) { showToast('Name required','error'); return; }
  if (!STATE.workout.customActivities) STATE.workout.customActivities = [];
  STATE.workout.customActivities.push({ id: genId(), name, emoji: document.getElementById('f_actEmoji')?.value || '🏃' });
  save(); closeModal(); renderActivities(); renderWorkoutToday();
  showToast('Activity added!', 'success');
}

function deleteCustomActivity(id) {
  STATE.workout.customActivities = (STATE.workout.customActivities||[]).filter(a => a.id !== id);
  save(); renderActivities(); renderWorkoutToday();
  showToast('Removed', 'info');
}

// Activity checklist for daily tab
function renderTodayActivityChecklist(td) {
  const el = document.getElementById('todayActivityChecklist');
  if (!el) return;
  
  // Build list: Badminton (always) + custom activities
  const activities = [
    { id: '_badminton', name: 'Badminton', emoji: '🏸', type: 'badminton' },
    ...(STATE.workout.customActivities||[]).map(a => ({...a, type: 'custom'}))
  ];
  
  if (activities.length === 0) {
    el.innerHTML = `<div class="empty-state"><span>🏃</span><p>No activities configured.</p></div>`;
    return;
  }
  
  el.innerHTML = activities.map(act => {
    let logged = false;
    if (act.type === 'badminton') {
      logged = STATE.workout.badmintonLogs.some(b => b.date === td);
    } else {
      logged = (STATE.workout.activityLogs||[]).some(a => a.activityId === act.id && a.date === td);
    }
    return `<div class="exercise-row ${logged?'done-row':''}" style="cursor:pointer;" onclick="${logged ? `unlogActivity('${act.id}','${act.type}','${td}')` : `logActivityFromDaily('${act.id}','${escHtml(act.name)}','${act.type}')` }">
      <span style="font-size:18px;">${act.emoji}</span>
      <div class="ex-name">${escHtml(act.name)}</div>
      <div style="flex-grow:1;"></div>
      ${logged ? `<span style="color:var(--green);font-weight:600;font-size:12px;">Logged ✓</span>` : `<span style="color:var(--text-muted);font-size:12px;">Tap to log</span>`}
      <div class="exercise-done-check ${logged?'done':''}" style="pointer-events:none;">${logged?'✓':''}</div>
    </div>`;
  }).join('');
}

function logActivityFromDaily(actId, actName, type) {
  if (type === 'badminton') {
    openLogBadminton('Badminton', '');
  } else {
    openLogBadminton(actName, actId);
  }
}

function unlogActivity(actId, type, td) {
  if (type === 'badminton') {
    const log = STATE.workout.badmintonLogs.find(b => b.date === td);
    if (log) {
      STATE.workout.badmintonLogs = STATE.workout.badmintonLogs.filter(b => b.id !== log.id);
    }
  } else {
    STATE.workout.activityLogs = (STATE.workout.activityLogs||[]).filter(a => !(a.activityId === actId && a.date === td));
  }
  save(); renderWorkoutToday(); renderDashboard();
  showToast('Activity unlogged', 'info');
}

// ---- HISTORY ----
function renderWorkoutHistory() {
  const hFilter = STATE.historyFilter;
  let entries = [];
  STATE.workout.gymLogs.forEach(g => entries.push({type:'gym', date:g.date, data:g}));
  STATE.workout.badmintonLogs.forEach(b => entries.push({type:'badminton', date:b.date, data:b}));
  if (hFilter !== 'all') entries = entries.filter(e => e.type === hFilter);
  entries.sort((a,b) => b.date.localeCompare(a.date));

  const totalGym = STATE.workout.gymLogs.length;
  const totalBad = STATE.workout.badmintonLogs.length;
  document.getElementById('historyStats').textContent = `${totalGym} gym · ${totalBad} badminton sessions total`;

  const container = document.getElementById('workoutHistory');
  if (!entries.length) { container.innerHTML = `<div class="empty-state full-empty"><span>🗂️</span><p>No workout history yet.</p></div>`; return; }
  container.innerHTML = entries.map(e => {
    if (e.type === 'gym') {
      const g = e.data;
      const exStr = (g.exercises||[]).map(ex => ex.machineName||ex.name||'').filter(Boolean).join(', ');
      const doneCnt = (g.exercises||[]).filter(x=>x.done).length;
      return `<div class="history-entry">
        <div class="history-type-badge">🏋️</div>
        <div class="history-info">
          <div class="history-title">Gym Session</div>
          <div class="history-meta">
            <span>📅 ${formatDate(g.date)}</span>
            <span>⏱️ ${g.duration||'?'} min</span>
            <span>✅ ${doneCnt}/${(g.exercises||[]).length} done</span>
          </div>
          ${exStr ? `<div class="history-exercises">💪 ${escHtml(exStr)}</div>` : ''}
        </div>
        <button class="history-del" onclick="deleteGymLog('${g.id}')">🗑️</button>
      </div>`;
    } else {
      const b = e.data;
      return `<div class="history-entry">
        <div class="history-type-badge">🏸</div>
        <div class="history-info">
          <div class="history-title">Badminton Session</div>
          <div class="history-meta">
            <span>📅 ${formatDate(b.date)}</span>
            <span>⏱️ ${b.duration||'?'} min</span>
            ${b.partner ? `<span>👤 vs ${escHtml(b.partner)}</span>` : ''}
            ${(b.setsWon||b.setsLost) ? `<span>🏆 ${b.setsWon||0}–${b.setsLost||0}</span>` : ''}
          </div>
        </div>
        <button class="history-del" onclick="deleteBadmintonLog('${b.id}')">🗑️</button>
      </div>`;
    }
  }).join('');
}

// ==================== BUDGET ====================
let budgetFilter = 'all';
window.currentBudgetMonth = null;

function renderBudget() {
  const cur = STATE.currency?.symbol || '₹';
  if (!window.currentBudgetMonth) window.currentBudgetMonth = today().substring(0, 7);
  const isCurrentMonth = window.currentBudgetMonth === today().substring(0, 7);
  
  const bFilterGroup = document.getElementById('budgetFilterGroup');
  if (bFilterGroup) {
    bFilterGroup.innerHTML = `<button class="filter-btn ${budgetFilter==='all'?'active':''}" data-budget-filter="all">All</button>` +
      STATE.categories.budget.map(c => `<button class="filter-btn ${budgetFilter===c?'active':''}" data-budget-filter="${escHtml(c)}">${escHtml(c)}</button>`).join('');
  }
  
  const monthName = new Date(window.currentBudgetMonth + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const lbl = document.getElementById('budgetMonthLabel');
  if (lbl) lbl.innerHTML = monthName + (isCurrentMonth ? ' <span style="font-size:11px; background:var(--accent); color:#fff; padding:2px 6px; border-radius:99px; margin-left:4px; vertical-align:middle;">Current</span>' : '');

  const expenses = STATE.budget.expenses.filter(e => e.date && e.date.substring(0, 7) === window.currentBudgetMonth);
  const total = expenses.reduce((s,e)=>s+parseFloat(e.amount||0),0);
  const limit = parseFloat(STATE.budget.limit||0);
  const remaining = limit - total;
  const pct = limit > 0 ? Math.min(100, Math.round(total/limit*100)) : 0;
  
  document.getElementById('budgetLimit').textContent = `${cur}${limit.toFixed(2)}`;
  document.getElementById('budgetSpent').textContent = `${cur}${total.toFixed(2)}`;
  document.getElementById('budgetRemaining').textContent = `${cur}${remaining.toFixed(2)}`;
  document.getElementById('budgetRemaining').className = `budget-value ${remaining>=0?'green':'red'}`;
  document.getElementById('budgetProgressFill').style.width = `${pct}%`;
  document.getElementById('budgetPct').textContent = `${pct}% used`;
  
  const [year, month] = window.currentBudgetMonth.split('-');
  const totalDaysInMonth = new Date(year, month, 0).getDate();

  let daysForAvg = isCurrentMonth ? new Date().getDate() : totalDaysInMonth;
  const dailyAvg = total / daysForAvg;
  const avgEl = document.getElementById('budgetDailyAvg');
  if (avgEl) avgEl.textContent = `${cur}${dailyAvg.toFixed(2)}`;
  
  let safeDaily = 0;
  if (isCurrentMonth && remaining > 0) {
    const daysLeft = totalDaysInMonth - new Date().getDate() + 1;
    safeDaily = remaining / daysLeft;
  }
  const safeEl = document.getElementById('budgetSafeDaily');
  if (safeEl) {
    safeEl.textContent = `${cur}${safeDaily.toFixed(2)}`;
    safeEl.className = `budget-value ${remaining >= 0 ? 'green' : 'red'}`;
  }
  
  let rows = expenses;
  if (budgetFilter !== 'all') rows = rows.filter(e=>categoryMatch(e.category, budgetFilter));
  rows = rows.sort((a,b)=>b.date.localeCompare(a.date));
  const catEmoji = {Food:'🍔',Study:'📚',Transport:'🚌',Entertainment:'🎮',Other:'📦'};
  const tbody = document.getElementById('budgetTbody');
  
  if (!rows.length) { tbody.innerHTML=`<tr class="empty-row"><td colspan="5"><div class="empty-state"><span>💸</span><p>No expenses found for this month. Click "Past Months" to view earlier records.</p></div></td></tr>`; return; }
  tbody.innerHTML = rows.map(e=>{
    let catText = escHtml(e.category);
    let displayCat = catEmoji[e.category] ? `${catEmoji[e.category]} ${catText}` : catText;
    return `<tr><td>${escHtml(e.desc)}</td><td><span class="tag tag-in-progress">${displayCat}</span></td><td><strong>${cur}${parseFloat(e.amount).toFixed(2)}</strong></td><td>${formatDate(e.date)}</td><td><div class="table-actions"><button class="icon-btn" onclick="editExpense('${e.id}')">✏️</button><button class="icon-btn del" onclick="deleteExpense('${e.id}')">🗑️</button></div></td></tr>`;
  }).join('');
}
function deleteExpense(id) { STATE.budget.expenses=STATE.budget.expenses.filter(e=>e.id!==id); save(); renderBudget(); showToast('Removed','info'); }
function editExpense(id) { const e = STATE.budget.expenses.find(x=>x.id===id); openModal('Edit Expense', buildExpenseForm(e)); }
function buildExpenseForm(e = {}) {
  const cur = STATE.currency?.symbol || '₹';
  const catOpts = STATE.categories.budget.map(c => `<option value="${escHtml(c)}" ${e.category===c?'selected':''}>${escHtml(c)}</option>`).join('');
  return `
    <div class="form-group"><label class="form-label">Description *</label><input class="form-input" id="f_desc" value="${escHtml(e.desc||'')}" placeholder="What did you spend on?"/></div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Amount (${cur}) *</label><input class="form-input" type="number" step="0.01" min="0" id="f_amount" value="${e.amount||''}" placeholder="0.00"/></div>
      <div class="form-group"><label class="form-label">Category</label><select class="form-select" id="f_cat">${catOpts}</select></div>
    </div>
    <div class="form-group"><label class="form-label">Date</label><input class="form-input" type="date" id="f_date" value="${e.date||today()}"/></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveExpense('${e.id||''}')">Save Expense</button></div>`;
}
function saveExpense(id = '') {
  const desc=document.getElementById('f_desc')?.value?.trim(), amount=parseFloat(document.getElementById('f_amount')?.value);
  if (!desc||isNaN(amount)||amount<=0) { showToast('Description & valid amount required','error'); return; }
  const data = {id:id||genId(),desc,amount:amount.toFixed(2),category:document.getElementById('f_cat')?.value||'Other',date:document.getElementById('f_date')?.value||today()};
  if (id) { const idx = STATE.budget.expenses.findIndex(e=>e.id===id); if(idx>=0) STATE.budget.expenses[idx]=data; } else STATE.budget.expenses.push(data);
  save(); closeModal(); renderBudget(); renderDashboard(); showToast(id?'Updated!':'Expense added!','success');
}
function buildBudgetLimitForm() {
  const cur = STATE.currency?.symbol || '₹';
  return `<div class="form-group"><label class="form-label">Monthly Budget (${cur})</label><input class="form-input" type="number" step="100" min="0" id="f_limit" placeholder="e.g. 15000" value="${STATE.budget.limit||''}"/></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveBudgetLimit()">Save</button></div>`;
}
function saveBudgetLimit() {
  const val=parseFloat(document.getElementById('f_limit')?.value);
  if (!isNaN(val)&&val>=0) { STATE.budget.limit=val; save(); closeModal(); renderBudget(); renderDashboard(); showToast('Budget set!','success'); }
  else showToast('Enter valid amount','error');
}

function openBudgetHistoryModal() {
  const months = [...new Set(STATE.budget.expenses.map(e => e.date?.substring(0, 7)).filter(Boolean))];
  const curr = today().substring(0, 7);
  if (!months.includes(curr)) months.push(curr);
  months.sort((a,b)=>b.localeCompare(a));
  
  const limit = parseFloat(STATE.budget.limit||0);
  const cur = STATE.currency?.symbol || '₹';
  
  const html = `
    <div style="display:flex; flex-direction:column; gap:8px; max-height: 400px; overflow-y:auto;">
      ${months.map(m => {
        const exs = STATE.budget.expenses.filter(e => e.date?.substring(0, 7) === m);
        const spent = exs.reduce((s,e)=>s+parseFloat(e.amount||0),0);
        const pct = limit > 0 ? Math.round(spent/limit*100) : 0;
        const monthName = new Date(m + '-01').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
        const isCurrent = m === curr;
        return `
          <div class="note-card" style="min-height:auto; padding:12px 16px; cursor:pointer;" onclick="setBudgetMonth('${m}')">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-weight:700;">${monthName} ${isCurrent ? '<span class="tag tag-done" style="margin-left:8px; font-size:10px; padding:2px 6px;">Current</span>' : ''}</span>
              <span style="font-size:14px; font-weight:600; color: ${spent>limit?'var(--red)':'var(--green)'}">${cur}${spent.toFixed(2)}</span>
            </div>
            <div style="margin-top:8px; display:flex; align-items:center; gap:12px;">
              <div class="budget-progress-wrap" style="flex:1; margin:0; height:6px;">
                <div class="budget-progress-fill" style="width:${Math.min(100, pct)}%; background: ${spent>limit?'var(--red)':'var(--green)'}"></div>
              </div>
              <span style="font-size:11px; color:var(--text-muted);">${pct}% used</span>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
  openModal('📅 Past Months', html);
}

function setBudgetMonth(month) {
  window.currentBudgetMonth = month;
  closeModal();
  renderBudget();
}

// ==================== NOTES ====================
function renderNotes(search='') {
  const grid=document.getElementById('notesGrid');
  let notes=STATE.notes;
  if (search) notes=notes.filter(n=>n.title.toLowerCase().includes(search.toLowerCase())||n.content.toLowerCase().includes(search.toLowerCase()));
  notes=notes.sort((a,b)=>(b.updatedAt || b.date || '').localeCompare(a.updatedAt || a.date || ''));
  const colors=['#7c5cbf22','#4a90e222','#4caf7d22','#f0965a22','#e8c44a22'];
  grid.innerHTML = !notes.length
    ? `<div class="empty-state full-empty"><span>📭</span><p>${search?'No matching notes.':'No notes yet.'}</p></div>`
    : notes.map((n,i)=>`<div class="note-card" style="background:${colors[i%colors.length]}" onclick="editNote('${n.id}')">
      <div class="note-card-title">${escHtml(n.title||'Untitled')}</div>
      <div style="font-size:12px; color:var(--text-muted); margin-bottom: 8px;">${formatDate(n.date)}</div>
      <p style="white-space:pre-wrap; font-size:13px;">${escHtml(n.content)}</p>
      ${n.attachment ? `<div style="margin-top:12px;"><a href="${escHtml(n.attachment)}" target="_blank" style="font-size:12px; color:var(--accent); background:var(--accent-alpha); padding:4px 8px; border-radius:4px; text-decoration:none;">🔗 View Attachment</a></div>` : ''}
      <div class="note-card-footer"><span class="note-card-del" onclick="event.stopPropagation();deleteNote('${n.id}')">🗑️</span></div>
    </div>`).join('');
}
function deleteNote(id) { STATE.notes=STATE.notes.filter(x=>x.id!==id); save(); renderNotes(); showToast('Removed','info'); }
function editNote(id) { const n=STATE.notes.find(x=>x.id===id); openModal('Edit Note', buildNoteForm(n)); }
function buildNoteForm(n={}) {
  const attHtml = n.attachment ? `<div style="margin-top:8px;"><a href="${escHtml(n.attachment)}" target="_blank" style="font-size:12px; color:var(--accent);">🔗 View current attachment</a></div>` : '';
  return `
    <div class="form-group"><label class="form-label">Title</label><input class="form-input" id="f_noteTitle" value="${escHtml(n.title||'')}"/></div>
    <div class="form-group"><label class="form-label">Content</label><textarea class="form-input" id="f_noteContent" rows="5">${escHtml(n.content||'')}</textarea></div>
    <div class="form-group">
      <label class="form-label">Attachment (PDF/PPT)</label>
      <input type="file" id="f_noteFile" accept=".pdf,.ppt,.pptx" class="form-input" style="padding: 6px;" />
      ${attHtml}
    </div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" id="saveNoteBtn" onclick="handleSaveNote('${n.id||''}')">Save Note</button></div>`;
}
async function handleSaveNote(id) {
  const btn = document.getElementById('saveNoteBtn');
  btn.disabled = true; btn.textContent = "Saving...";
  try {
    const fileInput = document.getElementById('f_noteFile');
    let attachment = null;
    if (fileInput && fileInput.files.length > 0) attachment = await uploadFile(fileInput.files[0]);
    
    const title=document.getElementById('f_noteTitle')?.value||'Untitled';
    const content=document.getElementById('f_noteContent')?.value||'';
    const now = new Date().toISOString();
    if (!id) STATE.notes.push({ id: genId(), title, content, attachment, date: today(), updatedAt: now });
    else { const n=STATE.notes.find(x=>x.id===id); if(n) { n.title=title; n.content=content; n.updatedAt=now; if(attachment) n.attachment=attachment; } }
    save(); renderNotes(); closeModal(); showToast('Note saved','success');
  } catch(e) {
    showToast('Failed: ' + e.message, 'error');
    btn.disabled = false; btn.textContent = "Save Note";
  }
}

function setNotesSubTab(tab) {
  STATE.notesSubTab = tab;
  document.querySelectorAll('#notesSubTabs .sub-tab').forEach(b => b.classList.toggle('active', b.dataset.subtab === tab));
  document.getElementById('subtab-notes-text')?.classList.toggle('active', tab === 'notes-text');
  document.getElementById('subtab-notes-photos')?.classList.toggle('active', tab === 'notes-photos');
  if (tab === 'notes-photos') renderPhotos(document.getElementById('photosSearch')?.value || '');
  else renderNotes(document.getElementById('notesSearch')?.value || '');
}

function renderPhotos(search='') {
  const grid = document.getElementById('photosGrid');
  if (!grid) return;
  let photos = STATE.photos || [];
  if (search) photos = photos.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
  photos = photos.sort((a,b) => (b.date||'').localeCompare(a.date||''));
  
  if (!photos.length) {
    grid.innerHTML = `<div class="empty-state full-empty" style="grid-column: 1 / -1;"><span>📸</span><p>${search?'No matching photos.':'No photos yet. Upload your first photo!'}</p></div>`;
    return;
  }
  
  grid.innerHTML = photos.map(p => `
    <div class="note-card" style="padding: 8px; cursor: pointer; display: flex; flex-direction: column; gap: 8px;" onclick="openImageViewer('${escHtml(p.url)}')">
      <div style="width: 100%; height: 120px; border-radius: 6px; overflow: hidden; background: var(--bg-tertiary); display: flex; justify-content: center; align-items: center;">
        <img src="${escHtml(p.url)}" style="width: 100%; height: 100%; object-fit: cover;" alt="${escHtml(p.name)}" loading="lazy" />
      </div>
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <div style="font-size: 12px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 120px;" title="${escHtml(p.name)}">${escHtml(p.name)}</div>
        <div style="display:flex; gap:4px;">
          <button class="icon-btn" onclick="event.stopPropagation(); renamePhoto('${p.id}')" style="padding: 2px;">✏️</button>
          <button class="icon-btn del" onclick="event.stopPropagation(); deletePhoto('${p.id}')" style="padding: 2px;">🗑️</button>
        </div>
      </div>
    </div>
  `).join('');
}

function deletePhoto(id) {
  STATE.photos = STATE.photos.filter(x => x.id !== id);
  save(); renderPhotos(); showToast('Photo deleted', 'info');
}

function renamePhoto(id) {
  const p = STATE.photos.find(x => x.id === id);
  if (!p) return;
  openModal('Rename Photo', `
    <div class="form-group">
      <label class="form-label">Photo Name</label>
      <input type="text" class="form-input" id="f_photoName" value="${escHtml(p.name)}" />
    </div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="savePhotoName('${p.id}')">Save</button>
    </div>
  `);
}

function savePhotoName(id) {
  const p = STATE.photos.find(x => x.id === id);
  if (!p) return;
  const newName = document.getElementById('f_photoName')?.value?.trim();
  if (newName) {
    p.name = newName;
    save();
    renderPhotos(document.getElementById('photosSearch')?.value || '');
    closeModal();
    showToast('Photo renamed!', 'success');
  } else {
    showToast('Name cannot be empty', 'error');
  }
}

async function handlePhotoUploadEvent(e) {
  const file = e.target.files[0];
  if (!file) return;
  
  // Clear input
  e.target.value = '';
  
  try {
    showToast('Uploading photo...', 'info');
    let url = "";
    if (currentUser) {
      url = await uploadFile(file);
    } else {
      // Local object URL fallback
      url = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = ev => resolve(ev.target.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }
    if (!STATE.photos) STATE.photos = [];
    STATE.photos.push({ id: genId(), url: url, name: file.name, date: new Date().toISOString() });
    save();
    if (STATE.notesSubTab === 'notes-photos') renderPhotos();
    showToast('Photo uploaded successfully!', 'success');
  } catch (err) {
    showToast('Upload failed: ' + err.message, 'error');
  }
}

function openImageViewer(url) {
  document.getElementById('viewerImage').src = url;
  document.getElementById('imageViewerOverlay').classList.add('open');
}

function closeImageViewer() {
  document.getElementById('imageViewerOverlay').classList.remove('open');
  document.getElementById('viewerImage').src = '';
}


function restoreAssignment(id) {
  const idx = STATE.completedAssignments.findIndex(a => a.id === id);
  if (idx >= 0) {
    const a = STATE.completedAssignments.splice(idx, 1)[0];
    a.status = 'in-progress';
    delete a.completedAt;
    STATE.assignments.push(a);
    save(); renderAssignments(); renderDashboard();
    showToast('Assignment restored!', 'success');
  }
}

function deleteCompletedAssignment(id) {
  STATE.completedAssignments = STATE.completedAssignments.filter(a => a.id !== id);
  save(); renderAssignments();
  showToast('Permanently deleted', 'info');
}

function restoreExam(id) {
  const idx = STATE.completedExams.findIndex(e => e.id === id);
  if (idx >= 0) {
    const e = STATE.completedExams.splice(idx, 1)[0];
    delete e.completedAt; delete e.review; delete e.improvement; delete e.rating;
    STATE.exams.push(e);
    save(); renderExams(); renderDashboard();
    showToast('Exam restored!', 'success');
  }
}

function deleteCompletedExam(id) {
  STATE.completedExams = STATE.completedExams.filter(e => e.id !== id);
  save(); renderExams();
  showToast('Permanently deleted', 'info');
}

// ==================== MODAL ====================
function openModal(title, bodyHtml) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHtml;
  document.getElementById('modalOverlay').classList.add('open');
  setTimeout(() => { const f=document.querySelector('#modalBody input,#modalBody textarea'); if(f) f.focus(); }, 80);
}
function closeModal() { document.getElementById('modalOverlay').classList.remove('open'); }

// ==================== HELPERS ====================
// ==================== PROFILE ====================
function openProfileModal() {
  const isGuest = !currentUser;
  const authAction = isGuest 
    ? `<button class="btn btn-primary" style="width:100%;" onclick="logIn()">Sign In</button>`
    : `<button class="btn btn-danger" style="width:100%;" onclick="logOut()">Log Out</button>`;
    
  const html = `
    <div class="form-group" style="margin-bottom:16px;">
      <label class="form-label">Profile Name</label>
      <input type="text" id="f_profileName" class="form-input" value="${escHtml(currentUser?.displayName || 'Guest')}" ${isGuest ? 'disabled' : ''} />
    </div>
    ${isGuest ? `<p style="font-size:12px;color:var(--text-muted);margin-bottom:16px;">You must sign in to change your profile name.</p>` : `
    <div class="form-actions" style="justify-content: flex-start; gap: 8px; margin-bottom: 24px;">
      <button class="btn btn-primary" onclick="saveProfile()">Save Changes</button>
    </div>`}
    
    <div class="divider"></div>
      <div class="form-group" style="margin-top:16px; margin-bottom: 16px;">
      <label class="form-label">Data Management</label>
      <div style="display:flex;gap:8px;margin-top:4px;">
        <button class="btn btn-outline" style="flex:1" onclick="exportData()">📤 Download Backup</button>
        <button class="btn btn-outline" style="flex:1" onclick="importData()">📥 Restore Backup</button>
      </div>
      <button class="btn btn-outline" style="width:100%; margin-top:8px;" onclick="openCategoriesModal()">🏷️ Manage Categories</button>
      <button class="btn btn-outline" style="width:100%; margin-top:8px;" onclick="optimizeStorage()">🔧 Fix Sync (Optimize Storage)</button>
      <button class="btn btn-outline" style="width:100%; margin-top:8px;" onclick="openModal('Add Course', buildCourseForm())">📚 Add Course</button>
    </div>

    <div class="divider"></div>
      <div class="form-group" style="margin-top:16px; margin-bottom: 16px;">
      <label class="form-label">Preferences</label>
      <div style="display:flex; align-items:center; gap:12px; margin-top:8px;">
        <span style="font-size:14px; color:var(--text-secondary);">Notification Volume:</span>
        <input type="range" min="0" max="1" step="0.1" value="${STATE.notificationVolume !== undefined ? STATE.notificationVolume : 1.0}" 
               oninput="updateNotificationVolume(this.value)" style="flex-grow:1; cursor:pointer;" />
      </div>
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-outline" style="flex:1" onclick="closeModal(); openTimezoneModal();">🌐 Timezone</button>
        <button class="btn btn-outline" style="flex:1" onclick="closeModal(); openCurrencyModal();">💱 Currency</button>
      </div>
    </div>

    <div class="divider"></div>
    <div style="margin-top:16px;">
      ${authAction}
    </div>
  `;
  openModal('My Profile', html);
}

function updateNotificationVolume(val) {
  STATE.notificationVolume = parseFloat(val);
  save();
}

function saveProfile() {
  const newName = document.getElementById('f_profileName')?.value.trim();
  if (newName && currentUser) {
    currentUser.updateProfile({ displayName: newName }).then(() => {
      document.getElementById('userName').textContent = newName;
      showToast('Profile updated!', 'success');
      closeModal();
    }).catch(err => {
      showToast('Failed to update profile: ' + err.message, 'error');
    });
  }
}

function logOut() {
  if (confirm("Sign out of Student Planner?")) {
    closeModal();
    auth.signOut();
  }
}

function logIn() {
  closeModal();
  document.getElementById('loginOverlay').style.display = 'flex';
}

function openCategoriesModal() {
  if (!STATE.customEmojis) {
    STATE.customEmojis = ['🍔','📚','🚌','🎮','📦','🏋️','❤️','💪','🧘','🏸','✈️','👗','🛒','💊','🎉','💸'];
  }
  const emojiHtml = STATE.customEmojis.map((e, index) => `<button type="button" style="font-size:20px;padding:4px;border-radius:6px;border:none;background:transparent;cursor:pointer;" onclick="insertEmojiCategory('${e}')" title="Add ${e}" oncontextmenu="removeCustomEmoji(${index}); return false;">${e}</button>`).join('');
  
  const html = `
    <div style="margin-bottom:12px;display:flex;gap:4px;flex-wrap:wrap;background:var(--bg-tertiary);padding:8px;border-radius:8px;">
      <div style="width:100%;font-size:12px;color:var(--text-muted);margin-bottom:4px;display:flex;justify-content:space-between;align-items:center;">
        <span>Click to insert (Right-click to remove):</span>
        <div style="display:flex;gap:4px;">
          <input type="text" id="f_newEmoji" placeholder="😀" style="width:36px;padding:2px;font-size:14px;border:1px solid var(--border);border-radius:4px;background:var(--bg-primary);color:var(--text-primary);text-align:center;" />
          <button type="button" class="btn btn-sm btn-outline" style="padding:2px 8px;" onclick="addCustomEmoji()">+</button>
        </div>
      </div>
      ${emojiHtml}
    </div>
    <div class="form-group">
      <label class="form-label">Budget Categories (Comma separated)</label>
      <input type="text" id="f_catBudget" class="form-input" value="${escHtml(STATE.categories.budget.join(', '))}" onfocus="window.lastFocusedCategoryInput = this" />
    </div>
    <div class="form-group" style="margin-top:12px;">
      <label class="form-label">Machine Categories (Comma separated)</label>
      <input type="text" id="f_catMachines" class="form-input" value="${escHtml(STATE.categories.machines.join(', '))}" onfocus="window.lastFocusedCategoryInput = this" />
    </div>
    <div class="form-actions" style="margin-top:20px;">
      <button class="btn btn-outline" onclick="openProfileModal()">Back</button>
      <button class="btn btn-primary" onclick="saveCategories()">Save Categories</button>
    </div>
  `;
  openModal('Manage Categories', html);
}

function insertEmojiCategory(e) {
  const input = window.lastFocusedCategoryInput || document.getElementById('f_catBudget');
  if (input) {
    const start = input.selectionStart || input.value.length;
    const end = input.selectionEnd || input.value.length;
    input.value = input.value.substring(0, start) + e + input.value.substring(end);
    input.focus();
    input.selectionStart = input.selectionEnd = start + e.length;
  }
}

window.addCustomEmoji = function() {
  const input = document.getElementById('f_newEmoji');
  if (!input) return;
  const val = input.value.trim();
  if (val) {
    if (!STATE.customEmojis) STATE.customEmojis = [];
    if (!STATE.customEmojis.includes(val)) {
      STATE.customEmojis.push(val);
      save();
    }
    openCategoriesModal();
  }
}

window.removeCustomEmoji = function(index) {
  if (STATE.customEmojis && STATE.customEmojis.length > index) {
    STATE.customEmojis.splice(index, 1);
    save();
    openCategoriesModal();
  }
}

function saveCategories() {
  const b = document.getElementById('f_catBudget')?.value.split(',').map(s=>s.trim()).filter(Boolean) || [];
  const m = document.getElementById('f_catMachines')?.value.split(',').map(s=>s.trim()).filter(Boolean) || [];
  STATE.categories.budget = b.length ? b : STATE.categories.budget;
  STATE.categories.machines = m.length ? m : STATE.categories.machines;
  save();
  renderAll();
  showToast('Categories saved!', 'success');
  openProfileModal();
}

function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function capitalize(s) { return s ? s.charAt(0).toUpperCase()+s.slice(1) : ''; }

// ==================== DATA MIGRATION ====================
async function optimizeStorage() {
  if (!currentUser) {
    showToast('You must be signed in to optimize storage.', 'error');
    return;
  }
  
  showToast('Optimizing storage... Please wait.', 'info');
  let migrated = 0;
  
  // Migrate photos
  if (STATE.photos && STATE.photos.length > 0) {
    for (let i = 0; i < STATE.photos.length; i++) {
      if (STATE.photos[i].url && STATE.photos[i].url.startsWith('data:')) {
        try {
          const res = await fetch(STATE.photos[i].url);
          const blob = await res.blob();
          const storageRef = storage.ref(`users/${currentUser.uid}/uploads/migrated_${Date.now()}_img.jpg`);
          const snapshot = await storageRef.put(blob);
          const downloadURL = await snapshot.ref.getDownloadURL();
          STATE.photos[i].url = downloadURL;
          migrated++;
        } catch(e) {
          console.error("Failed to migrate photo", e);
        }
      }
    }
  }
  
  if (migrated > 0) {
    save();
    showToast(`Successfully optimized ${migrated} photos! Sync should now work perfectly.`, 'success');
    if (typeof renderPhotos === 'function') renderPhotos(); 
  } else {
    showToast('Storage is already optimized! No heavy files found.', 'info');
  }
}

function exportData() {
  const data = localStorage.getItem('studentPlanner_v3') || JSON.stringify(STATE);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const dateStr = new Date().toISOString().split('T')[0];
  a.download = `StudyPlanner_Backup_${dateStr}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Backup downloaded successfully!', 'success');
  localStorage.setItem('lastBackupDate', Date.now().toString());
}
function importData() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const d = JSON.parse(ev.target.result);
        if (d && typeof d === 'object') {
          if (d.workout) STATE.workout = Object.assign({}, STATE.workout, d.workout);
          if (d.semester) STATE.semester = Object.assign({}, STATE.semester, d.semester);
          if (d.categories) STATE.categories = Object.assign({}, STATE.categories, d.categories);
          Object.assign(STATE, d);
          STATE.workout = d.workout || STATE.workout;
          STATE.semester = d.semester || STATE.semester;
          STATE.categories = d.categories || STATE.categories;
          if (!STATE.budget) STATE.budget = { limit: 0, expenses: [] };
          if (!STATE.budget.expenses) STATE.budget.expenses = [];
          localStorage.setItem('studentPlanner_v3', JSON.stringify(STATE));
          isCloudDataLoaded = true;
          save(); // Push to Firebase if logged in
          renderAll();
          showToast('Data imported successfully!', 'success');
        }
      } catch(err) {
        showToast('Invalid backup file format', 'error');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

// ==================== FIREBASE SYNC & AUTH ====================
function renderAll() {
  renderDashboard();
  renderAssignments();
  renderExams();
  renderCourses();
  renderPlanner();
  renderHabits();
  renderWorkoutToday();
  renderWorkoutPlan();
  renderMachines();
  renderActivities();
  renderWorkoutHistory();
  renderBudget();
  renderNotes();
  updateSemesterUI();
  if (STATE.theme==='light') document.body.classList.add('light'); else document.body.classList.remove('light');
}

function initAuth() {
  auth.onAuthStateChanged(user => {
    if (user) {
      currentUser = user;
      document.getElementById('loginOverlay').style.display = 'none';
      document.getElementById('userBadge').style.display = 'flex';
      document.getElementById('userAvatar').src = user.photoURL || '';
      document.getElementById('userName').textContent = user.displayName?.split(' ')[0] || 'User';
      
      // Render local data immediately so the dashboard doesn't look stuck while downloading the large document.
      renderAll();

      if (unsubscribeSnapshot) unsubscribeSnapshot();
      unsubscribeSnapshot = db.collection('users').doc(user.uid).onSnapshot(doc => {
        console.log(auth.currentUser);
        console.log(auth.currentUser?.uid);
        console.log(auth.currentUser?.email);
        console.log("Current UID:", user.uid);
        console.log("Reading document:", `users/${user.uid}`);
        console.log("Document exists:", doc.exists);
        if (doc.exists) {
          console.log("Document data:", doc.data());
          const d = doc.data();
          if (d.workout) STATE.workout = Object.assign({}, STATE.workout, d.workout);
          if (d.semester) STATE.semester = Object.assign({}, STATE.semester, d.semester);
          if (d.categories) STATE.categories = Object.assign({}, STATE.categories, d.categories);
          Object.assign(STATE, d);
          STATE.workout = d.workout || STATE.workout;
          STATE.semester = d.semester || STATE.semester;
          STATE.categories = d.categories || STATE.categories;
          if (!STATE.budget) STATE.budget = { limit: 0, expenses: [] };
          if (!STATE.budget.expenses) STATE.budget.expenses = [];
          localStorage.setItem('studentPlanner_v3', JSON.stringify(STATE));
          isCloudDataLoaded = true;
          renderAll();
        } else {
          isCloudDataLoaded = true;
          save(); // Push local state up if new cloud doc
          renderAll();
        }
      }, error => {
        console.error("Firestore read failed:", error);
      });
    } else {
      currentUser = null;
      isCloudDataLoaded = false;
      if (!window.isOfflineMode) {
        document.getElementById('loginOverlay').style.display = 'flex';
      }
      document.getElementById('userBadge').style.display = 'flex';
      document.getElementById('userName').textContent = 'Guest';
      document.getElementById('userAvatar').src = 'https://ui-avatars.com/api/?name=G&background=ff9800&color=fff';
      if (unsubscribeSnapshot) unsubscribeSnapshot();
      load();
      renderAll();
    }
  });

  document.getElementById('loginBtn')?.addEventListener('click', () => {
    auth.signInWithPopup(provider).catch(err => {
      console.error(err);
      showToast("Login failed: " + err.message, 'error');
    });
  });

  // Open Profile Menu on badge click instead of direct logout
  document.getElementById('userBadge')?.addEventListener('click', openProfileModal);
}

// ==================== INIT ====================
function init() {
  load();
  if (STATE.theme==='light') document.body.classList.add('light');

  // Current date — timezone aware
  function updateISTClock() {
    const tz = STATE.timezone || 'Asia/Kolkata';
    const now = new Date();
    document.getElementById('currentDate').textContent = now.toLocaleDateString('en-IN', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    document.getElementById('liveClock').textContent = now.toLocaleTimeString('en-IN', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  }
  updateISTClock();
  setInterval(updateISTClock, 1000);

  // Theme toggle
  document.getElementById('themeToggle').addEventListener('click',()=>{
    document.body.classList.toggle('light');
    STATE.theme = document.body.classList.contains('light')?'light':'dark';
    document.getElementById('themeToggle').textContent = STATE.theme==='light'?'🌙':'☀️';
    save();
  });
  document.getElementById('themeToggle').textContent = STATE.theme==='light'?'🌙':'☀️';

  // Sidebar toggle
  document.getElementById('sidebarToggle').addEventListener('click',()=>document.getElementById('sidebar').classList.toggle('collapsed'));
  document.getElementById('menuBtn').addEventListener('click',()=>{
    const sb=document.getElementById('sidebar');
    if (window.innerWidth<=768) {
      sb.classList.toggle('mobile-open');
      document.getElementById('sidebarOverlay')?.classList.toggle('show');
    } else sb.classList.toggle('collapsed');
  });

  // Sidebar overlay click
  document.getElementById('sidebarOverlay')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.remove('mobile-open');
    document.getElementById('sidebarOverlay')?.classList.remove('show');
  });

  // Nav items
  document.querySelectorAll('.nav-item[data-view]').forEach(item=>item.addEventListener('click',e=>navigate(item.dataset.view,e)));

  // Card action buttons
  document.querySelectorAll('.card-action[data-view]').forEach(btn=>btn.addEventListener('click',()=>navigate(btn.dataset.view)));

  // Modal close
  document.getElementById('modalClose').addEventListener('click',closeModal);
  document.getElementById('modalOverlay').addEventListener('click',e=>{if(e.target===document.getElementById('modalOverlay'))closeModal();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal();});

  // Semester settings
  document.getElementById('semesterSettingsBtn').addEventListener('click',openSemesterSettings);

  // Quick note logic is now handled via inline onclick/oninput in getTileHTML

  // Top Add Btn
  document.getElementById('topAddBtn').addEventListener('click',()=>{
    const v=STATE.currentView;
    if (v==='assignments') openModal('Add Assignment',buildAssignmentForm(),()=>saveAssignment(''));
    else if (v==='exams') openModal('Add Exam',buildExamForm(),()=>saveExam(''));
    else if (v==='courses') openModal('Add Course',buildCourseForm(),()=>saveCourse(''));
    else if (v==='habits') openModal('Add Habit',buildHabitForm(),()=>saveHabit(''));
    else if (v==='budget') openModal('Add Expense',buildExpenseForm(),()=>saveExpense());
    else if (v==='notes') openModal('New Note',buildNoteForm(),()=>saveNote(''));
    else if (v==='planner') openModal('Add Study Session',buildSessionForm(),()=>saveSession(''));
    else if (v==='workout') {
      if (STATE.workoutSubTab==='machines') openModal('Add Machine',buildMachineForm(),()=>saveMachine(''));
      else if (STATE.workoutSubTab==='activities') openLogBadminton();
      else if (STATE.workoutSubTab==='plan') addWorkoutPlan();
      else openLogGym('');
    } else openModal('Add Assignment',buildAssignmentForm(),()=>saveAssignment(''));
  });

  // Quick add
  document.getElementById('quickAddAssignment').addEventListener('click',()=>openModal('Add Assignment',buildAssignmentForm(),()=>saveAssignment('')));
  document.getElementById('quickAddExam').addEventListener('click',()=>openModal('Add Exam',buildExamForm(),()=>saveExam('')));

  // Assignment filters
  document.getElementById('addAssignmentBtn').addEventListener('click',()=>openModal('Add Assignment',buildAssignmentForm(),()=>saveAssignment('')));
  document.getElementById('assignmentFilterGroup').addEventListener('click',e=>{
    const btn=e.target.closest('.filter-btn'); if (!btn) return;
    document.querySelectorAll('#assignmentFilterGroup .filter-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active'); assignmentFilter=btn.dataset.filter; renderAssignments();
  });
  document.getElementById('filterCourse').addEventListener('change',e=>{assignmentCourseFilter=e.target.value; renderAssignments();});

  // Exams
  document.getElementById('addExamBtn').addEventListener('click',()=>openModal('Add Exam',buildExamForm(),()=>saveExam('')));
  document.getElementById('examFilterGroup').addEventListener('click',e=>{
    const btn=e.target.closest('.filter-btn'); if (!btn||!btn.dataset.examFilter) return;
    document.querySelectorAll('#examFilterGroup .filter-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active'); examFilter=btn.dataset.examFilter; renderExams();
  });

  // Courses
  document.getElementById('addCourseBtn').addEventListener('click',()=>openModal('Add Course',buildCourseForm(),()=>saveCourse('')));
  const cfg = document.getElementById('courseFilterGroup');
  if (cfg) {
    cfg.addEventListener('click', e => {
      const btn = e.target.closest('.filter-btn');
      if (!btn || !btn.dataset.courseFilter) return;
      document.querySelectorAll('#courseFilterGroup .filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      courseFilter = btn.dataset.courseFilter;
      renderCourses();
    });
  }

  // Planner
  document.getElementById('prevDay')?.addEventListener('click', () => { STATE.dayOffset = (STATE.dayOffset||0) - 2; renderPlanner(); });
  document.getElementById('nextDay')?.addEventListener('click', () => { STATE.dayOffset = (STATE.dayOffset||0) + 2; renderPlanner(); });
  document.getElementById('addSessionBtn')?.addEventListener('click', () => {
    const d = new Date(); d.setDate(d.getDate() + (STATE.dayOffset||0));
    const dateStr = d.toISOString().split('T')[0];
    openModal('Add Task', buildSessionForm({date: dateStr}), () => saveSession(''));
  });
  document.getElementById('randomizeTopicBtn')?.addEventListener('click', () => {
    const activeCourses = STATE.courses.filter(c => c.status === 'active');
    let incompleteTopics = [];
    activeCourses.forEach(c => {
      (c.syllabus || []).forEach(s => {
        if (!s.done) incompleteTopics.push({ course: c, topic: s });
      });
    });
    if (incompleteTopics.length === 0) {
      showToast('No incomplete topics found in active courses!', 'warning');
      return;
    }
    const rand = incompleteTopics[Math.floor(Math.random() * incompleteTopics.length)];
    const taskName = `[Random] ${rand.course.name} - ${rand.topic.name}`;
    STATE.todos.push({ id: genId(), text: taskName, done: false, priority: 'high' });
    save(); renderTodos(); renderDashboard();
    document.querySelector('#plannerSubTabs [data-subtab="planner-todo"]')?.click();
    showToast(`Added to To-Do: ${rand.topic.name}`, 'success');
  });

  // Planner Tabs
  const plannerTabs = document.getElementById('plannerSubTabs');
  if (plannerTabs) {
    plannerTabs.addEventListener('click', e => {
      const btn = e.target.closest('.sub-tab');
      if (!btn) return;
      plannerTabs.querySelectorAll('.sub-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const tabId = btn.dataset.subtab;
      document.querySelectorAll('#view-planner .subtab-panel').forEach(p => p.classList.remove('active'));
      const panel = document.getElementById(`subtab-${tabId}`);
      if (panel) panel.classList.add('active');
    });
  }

  // To-Do List
  document.getElementById('addTodoBtn')?.addEventListener('click', () => {
    const input = document.getElementById('todoInput');
    addTodo(input.value);
    input.value = '';
  });
  document.getElementById('todoInput')?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      addTodo(e.target.value);
      e.target.value = '';
    }
  });
  const hrInput = document.getElementById('todoIntervalHours');
  const minInput = document.getElementById('todoIntervalMins');
  const saveIntervalBtn = document.getElementById('saveTodoIntervalBtn');
  if (hrInput && minInput && saveIntervalBtn) {
    const totalMins = STATE.todoNotificationInterval || 360; // default 6 hrs
    hrInput.value = Math.floor(totalMins / 60);
    minInput.value = totalMins % 60;
    saveIntervalBtn.addEventListener('click', () => {
      const h = parseInt(hrInput.value) || 0;
      const m = parseInt(minInput.value) || 0;
      if (h === 0 && m === 0) {
        showToast('Interval must be > 0', 'error');
        return;
      }
      STATE.todoNotificationInterval = (h * 60) + m;
      save();
      showToast(`Reminder set to ${h}h ${m}m`, 'success');
    });
  }

  // To-Do Notifications logic
  const testBtn = document.getElementById('testReminderBtn');
  if (testBtn) {
    testBtn.addEventListener('click', () => {
      document.getElementById('reminderModalText').textContent = 'This is a test reminder!';
      document.getElementById('reminderOverlay').classList.add('open');
      const audio = document.getElementById('notificationSound');
      if (audio) {
        audio.volume = STATE.notificationVolume !== undefined ? STATE.notificationVolume : 1.0;
        audio.currentTime = 0;
        audio.play().catch(e => console.log('Audio play prevented', e));
      }
    });
  }

  setInterval(() => {
    checkTodoNotifications();
    if (checkTodoReset()) {
      if (STATE.currentView === 'dashboard') renderDashboard();
      if (STATE.currentView === 'planner') { renderTodos(); renderDashboard(); }
    }
  }, 60000); // Check every minute
  checkTodoNotifications(); // Check immediately on load

  // Habits
  document.getElementById('prevHabitMonth').addEventListener('click',()=>{STATE.habitMonthOffset--; renderHabits();});
  document.getElementById('nextHabitMonth').addEventListener('click',()=>{STATE.habitMonthOffset++; renderHabits();});
  document.getElementById('addHabitBtn').addEventListener('click',()=>openModal('Add Habit',buildHabitForm(),()=>saveHabit('')));

  // WORKOUT sub-tabs
  document.getElementById('prevWorkoutDay')?.addEventListener('click', () => { STATE.workoutDateOffset = (STATE.workoutDateOffset || 0) - 1; renderWorkoutToday(); });
  document.getElementById('nextWorkoutDay')?.addEventListener('click', () => { STATE.workoutDateOffset = (STATE.workoutDateOffset || 0) + 1; renderWorkoutToday(); });
  document.getElementById('todayWorkoutBtn')?.addEventListener('click', () => { STATE.workoutDateOffset = 0; renderWorkoutToday(); });

  document.getElementById('workoutSubTabs').addEventListener('click',e=>{
    const btn=e.target.closest('.sub-tab'); if (!btn) return;
    setWorkoutSubTab(btn.dataset.subtab);
  });
  document.getElementById('logGymBtn').addEventListener('click',()=>openLogGym(''));
  document.getElementById('addMachineBtn').addEventListener('click',()=>openModal('Add Machine',buildMachineForm(),()=>saveMachine('')));
  document.getElementById('addBadmintonBtn').addEventListener('click',()=>openLogBadminton());
  document.getElementById('addCustomActivityBtn')?.addEventListener('click',openAddCustomActivity);
  document.getElementById('addPlanBtn').addEventListener('click',addWorkoutPlan);
  document.getElementById('setActivePlanBtn').addEventListener('click',setActivePlan);
  document.getElementById('activePlanSelect').addEventListener('change',()=>renderWorkoutPlan());

  document.getElementById('machineFilterGroup').addEventListener('click',e=>{
    const btn=e.target.closest('.filter-btn[data-machine-filter]'); if (!btn) return;
    document.querySelectorAll('#machineFilterGroup .filter-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active'); STATE.machineFilter=btn.dataset.machineFilter; renderMachines();
  });
  document.getElementById('historyFilterGroup').addEventListener('click',e=>{
    const btn=e.target.closest('.filter-btn[data-history-filter]'); if (!btn) return;
    document.querySelectorAll('#historyFilterGroup .filter-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active'); STATE.historyFilter=btn.dataset.historyFilter; renderWorkoutHistory();
  });
  document.getElementById('activityFilterGroup')?.addEventListener('click',e=>{
    const btn=e.target.closest('.filter-btn[data-activity-filter]'); if (!btn) return;
    document.querySelectorAll('#activityFilterGroup .filter-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active'); STATE.activityFilter=btn.dataset.activityFilter; renderActivities();
  });

  // Budget
  document.getElementById('addExpenseBtn').addEventListener('click',()=>openModal('Add Expense',buildExpenseForm(),()=>saveExpense()));
  document.getElementById('setBudgetBtn').addEventListener('click',()=>openModal('Set Monthly Budget',buildBudgetLimitForm(),()=>saveBudgetLimit()));
  document.getElementById('viewPastMonthsBtn')?.addEventListener('click', openBudgetHistoryModal);
  document.getElementById('budgetFilterGroup').addEventListener('click',e=>{
    const btn=e.target.closest('.filter-btn[data-budget-filter]'); if (!btn) return;
    document.querySelectorAll('#budgetFilterGroup .filter-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active'); budgetFilter=btn.dataset.budgetFilter; renderBudget();
  });

  // Notes
  document.getElementById('notesSubTabs')?.addEventListener('click',e=>{
    const btn=e.target.closest('.sub-tab'); if (!btn) return;
    setNotesSubTab(btn.dataset.subtab);
  });
  document.getElementById('addNoteBtn').addEventListener('click',()=>openModal('New Note',buildNoteForm(),()=>saveNote('')));
  document.getElementById('notesSearch').addEventListener('input',e=>renderNotes(e.target.value));
  document.getElementById('photosSearch')?.addEventListener('input',e=>renderPhotos(e.target.value));

  // Export / Import
  document.getElementById('exportDataBtn')?.addEventListener('click', exportData);
  document.getElementById('importDataBtn')?.addEventListener('click', importData);
  document.getElementById('offlineBtn')?.addEventListener('click', () => {
    window.isOfflineMode = true; // Prevent auth listener from re-opening
    document.getElementById('loginOverlay').style.display = 'none';
  });

  // Semester Stats Click — open semester menu instead of stats modal
  document.getElementById('semesterStatsCard')?.addEventListener('click', openSemesterMenu);

  // Daily study prompt and midnight detection
  checkDailyStudyPrompt();
  _lastKnownDay = today();
  setInterval(checkMidnightReset, 60000);

  // Init Auth & Render
  initAuth();
}

// ==================== DASHBOARD CUSTOMIZATION ====================
function getTileHTML(tileId) {
  switch(tileId) {
    case 'randomTopic':
      return `<div class="card">
          <div class="card-header">
            <h2>🎲 Random Study Topic</h2>
          </div>
          <div id="randomTopicArea" style="padding:16px; text-align:center;">
            <div id="randomTopicResult" style="font-size:14px; color:var(--text-muted); margin-bottom:12px;">Click the button to get a random topic to study!</div>
            <button class="btn btn-primary" onclick="getRandomStudyTopic()" style="padding:10px 24px;">🎲 Randomise Topic</button>
          </div>
        </div>`;
    case 'deadlines':
      return `<div class="card">
          <div class="card-header">
            <h2>⏰ Upcoming Deadlines</h2>
            <button class="card-action" onclick="navigate('assignments')">View all →</button>
          </div>
          <div class="deadline-list" id="deadlineList"></div>
        </div>`;
    case 'exams':
      return `<div class="card">
          <div class="card-header">
            <h2>📋 Exam Countdown</h2>
            <button class="card-action" onclick="navigate('exams')">View all →</button>
          </div>
          <div class="exam-list" id="examCountdownList"></div>
        </div>`;
    case 'todos':
      return `<div class="card">
          <div class="card-header">
            <h2>📝 Today's To-Do List</h2>
            <button class="card-action" onclick="navigate('planner'); setTimeout(()=>document.querySelector('[data-subtab=\\'planner-todo\\']')?.click(), 10)">Open To-Dos →</button>
          </div>
          <div id="dashboardTodoList" class="exercise-list" style="margin-top: 12px;"></div>
        </div>`;
    case 'workout':
      return `<div class="card">
          <div class="card-header">
            <h2>💪 Today's Workout</h2>
            <button class="card-action" onclick="navigate('workout')">Full tracker →</button>
          </div>
          <div id="dashWorkoutSummary" class="deadline-list"></div>
        </div>`;
    case 'notes':
      return `<div class="card">
          <div class="card-header">
            <h2>🗒️ Quick Note</h2>
            <button class="card-action" onclick="navigate('notes')">All notes →</button>
          </div>
          <div id="dailyQuote" style="margin-bottom: 10px; font-style: italic; color: var(--accent); font-size: 13px; text-align: center; background: var(--accent-alpha); padding: 8px; border-radius: 6px;"></div>
          <textarea class="quick-note-area" id="quickNote" placeholder="Jot down a quick thought..." oninput="localStorage.setItem('quickNote', this.value)"></textarea>
          <div class="quick-note-actions" style="margin-top:8px">
            <button class="btn btn-sm btn-outline" onclick="document.getElementById('quickNote').value=''; localStorage.removeItem('quickNote')">Clear</button>
            <button class="btn btn-sm btn-primary" onclick="saveDashboardQuickNote()">Save Note →</button>
          </div>
        </div>`;
    case 'habits':
      return `<div class="card">
          <div class="card-header">
            <h2>🎯 Today's Habits</h2>
            <button class="card-action" onclick="navigate('habits')">Full tracker →</button>
          </div>
          <div class="habit-mini-grid" id="habitMiniGrid"></div>
        </div>`;
    case 'budget':
      return `<div class="card">
          <div class="card-header">
            <h2>💰 Budget Summary</h2>
            <button class="card-action" onclick="navigate('budget')">Full budget →</button>
          </div>
          <div class="budget-stat-card" style="margin-top: 10px; flex-grow: 1;">
            <div class="budget-label">Remaining this month</div>
            <div class="budget-value" id="dashBudgetRemaining">₹0.00</div>
            <div class="budget-progress-wrap" style="margin-top:12px;">
              <div class="budget-progress-fill" id="dashBudgetFill" style="width:0%"></div>
            </div>
            <div class="budget-pct" id="dashBudgetPct" style="margin-top:4px;">0% used</div>
          </div>
        </div>`;
  }
  return '';
}

function saveDashboardQuickNote() {
  const txt = document.getElementById('quickNote')?.value?.trim();
  if (!txt) return;
  STATE.notes.push({id:genId(),title:'Quick Note',content:txt,updatedAt:new Date().toISOString(),createdAt:new Date().toISOString()});
  localStorage.setItem('quickNote',txt); save(); showToast('Saved to Notes!','success');
}

let tempDashboardTiles = [];
function openDashboardCustomization() {
  tempDashboardTiles = JSON.parse(JSON.stringify(STATE.dashboardTiles));
  tempDashboardTiles.sort((a,b) => a.order - b.order);
  renderCustomizationModal();
}

function renderCustomizationModal() {
  const html = `
    <div style="margin-bottom: 16px; font-size: 13px; color: var(--text-muted);">Drag or use arrows to reorder tiles. Check/uncheck to show or hide tiles.</div>
    <div class="customization-list" id="customizationList" style="display:flex; flex-direction:column; gap:8px;">
      ${tempDashboardTiles.map((t, i) => `
        <div class="customization-item" style="display:flex; align-items:center; gap:12px; padding:10px; background:var(--bg-tertiary); border-radius:var(--radius-sm); border:1px solid var(--border);">
          <div style="display:flex; flex-direction:column; gap:2px;">
            <button class="icon-btn" style="width:20px; height:20px;" onclick="moveTileUp(${i})" ${i===0?'disabled':''}>▲</button>
            <button class="icon-btn" style="width:20px; height:20px;" onclick="moveTileDown(${i})" ${i===tempDashboardTiles.length-1?'disabled':''}>▼</button>
          </div>
          <div class="checkbox-row" style="flex:1;">
            <input type="checkbox" id="tile_${t.id}" ${t.visible ? 'checked' : ''} onchange="toggleTileVis(${i}, this.checked)" />
            <label for="tile_${t.id}" style="font-weight:600; font-size:14px; cursor:pointer;">${t.title}</label>
          </div>
        </div>
      `).join('')}
    </div>
    <div class="form-actions" style="margin-top:20px;">
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="confirmSaveDashboard()">Save Changes</button>
    </div>
  `;
  openModal('⚙️ Customize Dashboard', html);
}

function moveTileUp(index) {
  if (index <= 0) return;
  const temp = tempDashboardTiles[index - 1];
  tempDashboardTiles[index - 1] = tempDashboardTiles[index];
  tempDashboardTiles[index] = temp;
  tempDashboardTiles.forEach((t, i) => t.order = i + 1);
  renderCustomizationModal();
}

function moveTileDown(index) {
  if (index >= tempDashboardTiles.length - 1) return;
  const temp = tempDashboardTiles[index + 1];
  tempDashboardTiles[index + 1] = tempDashboardTiles[index];
  tempDashboardTiles[index] = temp;
  tempDashboardTiles.forEach((t, i) => t.order = i + 1);
  renderCustomizationModal();
}

function toggleTileVis(index, isVisible) {
  tempDashboardTiles[index].visible = isVisible;
}

function confirmSaveDashboard() {
  const html = `
    <div style="text-align:center; padding: 20px 0;">
      <div style="font-size: 48px; margin-bottom: 12px;">⚠️</div>
      <h3 style="margin-bottom: 8px;">Are you sure?</h3>
      <p style="color:var(--text-muted); font-size: 14px; margin-bottom: 24px;">Do you want to save these changes to your dashboard layout?</p>
      <div style="display:flex; gap: 12px; justify-content: center;">
        <button class="btn btn-outline" onclick="renderCustomizationModal()">No, go back</button>
        <button class="btn btn-primary" onclick="executeSaveDashboard()">Yes, save it!</button>
      </div>
    </div>
  `;
  openModal('Confirm Changes', html);
}

function executeSaveDashboard() {
  STATE.dashboardTiles = tempDashboardTiles;
  save();
  renderDashboard();
  
  // Show successful popup
  const html = `
    <div style="text-align:center; padding: 20px 0;">
      <div style="font-size: 48px; margin-bottom: 12px; animation: bounceIn 0.5s;">✅</div>
      <h3 style="margin-bottom: 8px;">Saved successfully!</h3>
      <p style="color:var(--text-muted); font-size: 14px; margin-bottom: 24px;">Your dashboard has been updated.</p>
      <button class="btn btn-primary" onclick="closeModal()">Awesome!</button>
    </div>
  `;
  openModal('Success', html);
  showToast('Dashboard layout saved successfully', 'success');
}


// ==================== SEMESTER STATS ====================
function openSemesterStatsModal() {
  const completedAssignments = STATE.assignments.filter(a => a.completed).length;
  const totalAssignments = STATE.assignments.length;
  const html = `
    <div style="text-align: center; margin-bottom: 20px;">
      <div style="font-size: 32px; font-weight: 700; color: var(--accent);">${completedAssignments} <span style="font-size:16px;color:var(--text-muted)">/ ${totalAssignments}</span></div>
      <div style="font-size: 14px; color: var(--text-muted);">Assignments Completed</div>
    </div>
    
    <div class="form-group">
      <label class="form-label">Marks/Grade in Last Internals</label>
      <input type="text" id="f_marksInternals" class="form-input" placeholder="e.g. 85% or A-" value="${escHtml(STATE.semester.marksLastInternals || '')}" />
    </div>
    
    <div class="form-group" style="margin-top: 12px;">
      <label class="form-label">Marks/Grade in Last Semester</label>
      <input type="text" id="f_marksSemester" class="form-input" placeholder="e.g. 9.2 CGPA" value="${escHtml(STATE.semester.marksLastSemester || '')}" />
    </div>

    <div class="form-actions" style="margin-top: 24px;">
      <button class="btn btn-primary" style="width: 100%;" onclick="saveSemesterStats()">Save Stats</button>
    </div>
  `;
  openModal('Semester Statistics', html);
}

function saveSemesterStats() {
  STATE.semester.marksLastInternals = document.getElementById('f_marksInternals')?.value || '';
  STATE.semester.marksLastSemester = document.getElementById('f_marksSemester')?.value || '';
  save();
  showToast('Stats saved!', 'success');
  closeModal();
}

// ==================== RANDOM STUDY TOPIC ====================
function getRandomStudyTopic() {
  const activeCourses = STATE.courses.filter(c => c.status !== 'completed' && c.status !== 'upcoming');
  if (activeCourses.length === 0) {
    document.getElementById('randomTopicResult').innerHTML = `<div style="color:var(--orange);">No active courses found. Add some courses first!</div>`;
    return;
  }
  const course = activeCourses[Math.floor(Math.random() * activeCourses.length)];
  let topic = null;
  if (course.syllabus && course.syllabus.length > 0) {
    const undone = course.syllabus.filter(s => !s.done);
    const pool = undone.length > 0 ? undone : course.syllabus;
    topic = pool[Math.floor(Math.random() * pool.length)];
  }
  const el = document.getElementById('randomTopicResult');
  el.innerHTML = `
    <div style="background:var(--bg-tertiary); padding:16px; border-radius:12px; border-left:4px solid ${course.color||'var(--accent)'}; text-align:left;">
      <div style="font-size:11px; text-transform:uppercase; letter-spacing:1px; color:var(--text-muted); margin-bottom:4px;">Course</div>
      <div style="font-size:16px; font-weight:700; color:var(--text-primary); margin-bottom:8px;">${escHtml(course.name)}</div>
      ${topic ? `<div style="font-size:11px; text-transform:uppercase; letter-spacing:1px; color:var(--text-muted); margin-bottom:4px;">Topic</div>
      <div style="font-size:15px; font-weight:600; color:var(--accent);">${escHtml(topic.topic||'Untitled')}</div>
      <div style="margin-top:6px; font-size:12px; color:var(--text-muted);">Difficulty: ${topic.difficulty||'medium'} ${topic.done ? '| ✅ Done' : '| ⏳ Pending'}</div>` : `<div style="font-size:13px; color:var(--text-muted);">No syllabus topics added for this course.</div>`}
    </div>`;
  el.style.animation = 'none'; el.offsetHeight; el.style.animation = 'fadeIn 0.3s ease';
}

// ==================== STATS ====================
function renderStats() {
  const statsSubTabs = document.getElementById('statsSubTabs');
  if (statsSubTabs && !statsSubTabs._bound) {
    statsSubTabs._bound = true;
    statsSubTabs.addEventListener('click', e => {
      const btn = e.target.closest('.sub-tab');
      if (!btn) return;
      statsSubTabs.querySelectorAll('.sub-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('#view-stats .subtab-panel').forEach(p => p.classList.remove('active'));
      document.getElementById(`subtab-${btn.dataset.subtab}`)?.classList.add('active');
      STATE.statsSubTab = btn.dataset.subtab;
      save();
      renderStatsTab(btn.dataset.subtab);
    });
  }
  const activeTab = STATE.statsSubTab || 'stats-study';
  renderStatsTab(activeTab);
}

function renderStatsTab(tab) {
  switch(tab) {
    case 'stats-study': renderStudyStats(); break;
    case 'stats-assignments': renderAssignmentStats(); break;
    case 'stats-workout': renderWorkoutStats(); break;
    case 'stats-semester': renderSemesterStats(); break;
  }
}

function drawBarChart(canvasId, labels, data, color, label) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.parentElement.clientWidth || 600;
  const h = 250;
  canvas.width = w * dpr; canvas.height = h * dpr;
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const maxVal = Math.max(...data, 1);
  const barW = Math.max(8, Math.min(30, (w - 60) / data.length - 4));
  const startX = 40;
  const chartH = h - 50;

  // Grid lines
  ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--border') || '#333';
  ctx.lineWidth = 0.5;
  for (let i = 0; i <= 4; i++) {
    const y = 10 + (chartH / 4) * i;
    ctx.beginPath(); ctx.moveTo(startX, y); ctx.lineTo(w - 10, y); ctx.stroke();
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-muted') || '#666';
    ctx.font = '10px Inter';
    ctx.fillText(Math.round(maxVal * (4 - i) / 4), 2, y + 4);
  }

  // Bars
  data.forEach((val, i) => {
    const barH = (val / maxVal) * chartH;
    const x = startX + i * (barW + 4);
    const y = 10 + chartH - barH;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, barW, barH, 3);
    ctx.fill();
    // Label
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-muted') || '#666';
    ctx.font = '9px Inter';
    ctx.save(); ctx.translate(x + barW/2, h - 4); ctx.rotate(-Math.PI/4);
    ctx.fillText(labels[i] || '', 0, 0);
    ctx.restore();
  });
}

function drawLineChart(canvasId, labels, data, color, label) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.parentElement.clientWidth || 600;
  const h = 250;
  canvas.width = w * dpr; canvas.height = h * dpr;
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  if (data.length === 0) return;

  const maxVal = Math.max(...data, 1);
  const startX = 40;
  const chartW = w - 50;
  const chartH = h - 50;
  const stepX = chartW / Math.max(1, data.length - 1);

  // Grid lines
  ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--border') || '#333';
  ctx.lineWidth = 0.5;
  for (let i = 0; i <= 4; i++) {
    const y = 10 + (chartH / 4) * i;
    ctx.beginPath(); ctx.moveTo(startX, y); ctx.lineTo(w - 10, y); ctx.stroke();
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-muted') || '#666';
    ctx.font = '10px Inter';
    ctx.fillText(Math.round(maxVal * (4 - i) / 4), 2, y + 4);
  }

  // Line
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  data.forEach((val, i) => {
    const x = startX + i * stepX;
    const y = 10 + chartH - ((val / maxVal) * chartH);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // Points and Labels
  data.forEach((val, i) => {
    const x = startX + i * stepX;
    const y = 10 + chartH - ((val / maxVal) * chartH);
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--bg-card') || '#fff';
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI*2); ctx.fill(); ctx.stroke();

    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-muted') || '#666';
    ctx.font = '9px Inter';
    ctx.save(); ctx.translate(x, h - 4); ctx.rotate(-Math.PI/4);
    ctx.fillText(labels[i] || '', 0, 0);
    ctx.restore();
  });
}

function drawPieChart(canvasId, labels, data, color, label) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.parentElement.clientWidth || 600;
  const h = 250;
  canvas.width = w * dpr; canvas.height = h * dpr;
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const total = data.reduce((a,b) => a+b, 0);
  if (total === 0) {
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-muted') || '#666';
    ctx.font = '14px Inter';
    ctx.fillText('No data', w/2 - 25, h/2);
    return;
  }

  const cx = w/2;
  const cy = h/2;
  const r = Math.min(w, h)/2 - 30;
  let startAngle = -Math.PI/2;

  // Colors (generate slightly different shades of the base color if needed, or use a palette)
  const colors = [color, '#4a90e2', '#4caf7d', '#f0965a', '#e8c44a', '#e05c5c', '#20b2aa', '#9b59b6'];

  data.forEach((val, i) => {
    if (val === 0) return;
    const sliceAngle = (val / total) * 2 * Math.PI;
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, startAngle, startAngle + sliceAngle);
    ctx.closePath();
    ctx.fill();

    // Draw label
    if (val / total > 0.05) { // Only label slices > 5%
      const midAngle = startAngle + sliceAngle / 2;
      const lx = cx + Math.cos(midAngle) * (r * 0.7);
      const ly = cy + Math.sin(midAngle) * (r * 0.7);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px Inter';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${labels[i]} (${Math.round((val/total)*100)}%)`, lx, ly);
    }
    
    startAngle += sliceAngle;
  });
}

function updateStatsConfig(key, value) {
  if (!STATE.statsConfig) STATE.statsConfig = { type: 'bar', range: 'month' };
  STATE.statsConfig[key] = value;
  save();
  renderStatsTab(STATE.statsSubTab || 'stats-study');
}

function getStatsDateRange(rangeStr) {
  const now = new Date();
  if (rangeStr === 'today') {
    return 1;
  } else if (rangeStr === 'week') {
    return 7;
  } else if (rangeStr === 'month') {
    return 30;
  } else if (rangeStr === 'year') {
    return 365;
  }
  return 365; // 'all' roughly 1 year for performance
}

function drawConfiguredChart(canvasId, labels, data, defaultColor, label) {
  const type = STATE.statsConfig?.type || 'bar';
  if (type === 'pie') drawPieChart(canvasId, labels, data, defaultColor, label);
  else if (type === 'line') drawLineChart(canvasId, labels, data, defaultColor, label);
  else drawBarChart(canvasId, labels, data, defaultColor, label);
}

function renderStudyStats() {
  const logs = STATE.studyLogs || [];
  const range = getStatsDateRange(STATE.statsConfig?.range);
  const dataPoints = [];
  
  for (let i = range - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const ds = d.toISOString().split('T')[0];
    const log = logs.find(l => l.date === ds);
    const todosCompleted = STATE.todos.filter(t => t.completedAt && t.completedAt.split('T')[0] === ds).length;
    dataPoints.push({ date: ds, hours: log ? log.hours : 0, todos: todosCompleted });
  }

  const totalHours = dataPoints.reduce((s,l) => s + l.hours, 0);
  const avgHours = totalHours / Math.max(1, range);
  const maxDay = dataPoints.reduce((m,l) => l.hours > m.hours ? l : m, {hours:0});

  document.getElementById('studyStatsCards').innerHTML = `
    <div class="stat-card stat-purple"><div class="stat-icon">📚</div><div class="stat-content"><div class="stat-value">${totalHours.toFixed(1)}h</div><div class="stat-label">Total (${range} days)</div></div></div>
    <div class="stat-card stat-blue"><div class="stat-icon">📈</div><div class="stat-content"><div class="stat-value">${avgHours.toFixed(1)}h</div><div class="stat-label">Daily Average</div></div></div>
    <div class="stat-card stat-green"><div class="stat-icon">🔥</div><div class="stat-content"><div class="stat-value">${maxDay.hours}h</div><div class="stat-label">Best Day</div></div></div>
    <div class="stat-card stat-orange"><div class="stat-icon">📅</div><div class="stat-content"><div class="stat-value">${dataPoints.filter(l=>l.hours>0).length}</div><div class="stat-label">Days Studied</div></div></div>
  `;
  
  drawConfiguredChart('studyHoursChart', dataPoints.map(l => l.date.slice(5)), dataPoints.map(l => l.hours), '#7c5cbf', 'Hours');
  drawConfiguredChart('todoStatsChart', dataPoints.map(l => l.date.slice(5)), dataPoints.map(l => l.todos), '#4caf7d', 'To-Dos');
}

function renderAssignmentStats() {
  const total = STATE.assignments.length + (STATE.completedAssignments||[]).length;
  const done = (STATE.completedAssignments||[]).length;
  const pending = STATE.assignments.filter(a => a.status !== 'done').length;
  const inProg = STATE.assignments.filter(a => a.status === 'in-progress').length;

  document.getElementById('assignmentStatsCards').innerHTML = `
    <div class="stat-card stat-purple"><div class="stat-icon">📝</div><div class="stat-content"><div class="stat-value">${total}</div><div class="stat-label">Total Assignments</div></div></div>
    <div class="stat-card stat-green"><div class="stat-icon">✅</div><div class="stat-content"><div class="stat-value">${done}</div><div class="stat-label">Completed</div></div></div>
    <div class="stat-card stat-orange"><div class="stat-icon">⏳</div><div class="stat-content"><div class="stat-value">${pending}</div><div class="stat-label">Pending</div></div></div>
    <div class="stat-card stat-blue"><div class="stat-icon">🛠️</div><div class="stat-content"><div class="stat-value">${inProg}</div><div class="stat-label">In Progress</div></div></div>
  `;

  // Completion over time (by completion date)
  const completed = (STATE.completedAssignments||[]).filter(a => a.completedAt).sort((a,b) => a.completedAt.localeCompare(b.completedAt));
  const range = getStatsDateRange(STATE.statsConfig?.range);
  const dataPoints = [];
  for (let i = range - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const ds = d.toISOString().split('T')[0];
    dataPoints.push({ date: ds, count: completed.filter(a => a.completedAt && a.completedAt.split('T')[0] === ds).length });
  }
  drawConfiguredChart('assignmentChart', dataPoints.map(l => l.date.slice(5)), dataPoints.map(l => l.count), '#4caf7d', 'Completed');
}

function renderWorkoutStats() {
  const gymLogs = STATE.workout.gymLogs || [];
  const badLogs = STATE.workout.badmintonLogs || [];
  const actLogs = STATE.workout.activityLogs || [];
  const totalGym = gymLogs.length;
  const totalBad = badLogs.length;
  const totalAct = actLogs.length;
  const totalCal = gymLogs.reduce((s,g)=>s+(g.calories||0),0) + badLogs.reduce((s,b)=>s+(b.calories||0),0) + actLogs.reduce((s,a)=>s+(a.calories||0),0);

  document.getElementById('workoutStatsCards').innerHTML = `
    <div class="stat-card stat-blue"><div class="stat-icon">🏋️</div><div class="stat-content"><div class="stat-value">${totalGym}</div><div class="stat-label">Gym Sessions</div></div></div>
    <div class="stat-card stat-green"><div class="stat-icon">🏸</div><div class="stat-content"><div class="stat-value">${totalBad}</div><div class="stat-label">Badminton</div></div></div>
    <div class="stat-card stat-purple"><div class="stat-icon">🏃</div><div class="stat-content"><div class="stat-value">${totalAct}</div><div class="stat-label">Other Activities</div></div></div>
    <div class="stat-card stat-orange"><div class="stat-icon">🔥</div><div class="stat-content"><div class="stat-value">${totalCal}</div><div class="stat-label">Total Calories</div></div></div>
  `;

  const range = getStatsDateRange(STATE.statsConfig?.range);
  const dataPoints = [];
  for (let i = range - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const ds = d.toISOString().split('T')[0];
    const gymMin = gymLogs.filter(g => g.date === ds).reduce((s,g) => s+(g.duration||0), 0);
    const badMin = badLogs.filter(b => b.date === ds).reduce((s,b) => s+(b.duration||0), 0);
    const actMin = actLogs.filter(a => a.date === ds).reduce((s,a) => s+(a.duration||0), 0);
    dataPoints.push({ date: ds, mins: gymMin + badMin + actMin });
  }
  drawConfiguredChart('workoutChart', dataPoints.map(l => l.date.slice(5)), dataPoints.map(l => l.mins), '#4a90e2', 'Minutes');
}

function renderSemesterStats() {
  const current = STATE.semester;
  const prev = STATE.semesters || [];

  document.getElementById('semesterStatsCards').innerHTML = `
    <div class="stat-card stat-purple"><div class="stat-icon">🎓</div><div class="stat-content"><div class="stat-value">${escHtml(current.name||'Current')}</div><div class="stat-label">Current Semester</div></div></div>
    <div class="stat-card stat-blue"><div class="stat-icon">📊</div><div class="stat-content"><div class="stat-value">${escHtml(current.marksLastInternals||'—')}</div><div class="stat-label">Internal Marks</div></div></div>
    <div class="stat-card stat-green"><div class="stat-icon">🏆</div><div class="stat-content"><div class="stat-value">${escHtml(current.marksLastSemester||'—')}</div><div class="stat-label">Semester Grade</div></div></div>
    <div class="stat-card stat-orange"><div class="stat-icon">📁</div><div class="stat-content"><div class="stat-value">${prev.length}</div><div class="stat-label">Past Semesters</div></div></div>
  `;

  // Draw comparison chart if we have previous semesters
  const canvas = document.getElementById('semesterCompareChart');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (prev.length === 0) {
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.parentElement.clientWidth || 600;
    canvas.width = w * dpr; canvas.height = 250 * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = '250px';
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, 250);
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-muted') || '#666';
    ctx.font = '14px Inter';
    ctx.textAlign = 'center';
    ctx.fillText('No previous semesters to compare. Archive your current semester to see comparisons.', w/2, 125);
    return;
  }
  const sems = [...prev, {name: current.name, marksLastSemester: current.marksLastSemester}];
  const labels = sems.map(s => s.name || 'Sem');
  const values = sems.map(s => parseFloat(s.marksLastSemester) || 0);
  drawConfiguredChart('semesterCompareChart', labels, values, '#f0965a', 'Score');
}

// ==================== DAILY STUDY HOURS POPUP ====================
function checkDailyStudyPrompt() {
  const td = today();
  if (STATE.lastStudyPromptDate === td) return;
  // Check if yesterday's study hours are logged
  const d = new Date(); d.setDate(d.getDate() - 1);
  const yesterday = d.toISOString().split('T')[0];
  const logged = (STATE.studyLogs||[]).find(l => l.date === yesterday);
  if (!logged) {
    // Show popup
    setTimeout(() => {
      openModal('📚 How much did you study yesterday?', `
        <div style="text-align:center; margin-bottom:20px;">
          <div style="font-size:48px; margin-bottom:8px;">📚</div>
          <div style="font-size:14px; color:var(--text-muted);">Log your study hours for ${formatDate(yesterday)}</div>
        </div>
        <div class="form-group"><label class="form-label">Hours Studied *</label><input class="form-input" type="number" min="0" max="24" step="0.5" id="f_studyHours" placeholder="e.g. 4"/></div>
        <div class="form-actions">
          <button class="btn btn-outline" onclick="skipStudyPrompt()">Skip</button>
          <button class="btn btn-primary" onclick="saveStudyLog('${yesterday}')">Save</button>
        </div>
      `);
    }, 1500);
  }
  STATE.lastStudyPromptDate = td;
  save();
}

function skipStudyPrompt() { closeModal(); }

function openStudyLogsModal() {
  const logs = [...(STATE.studyLogs || [])].sort((a,b) => b.date.localeCompare(a.date));
  const html = `
    <div style="display:flex; flex-direction:column; gap:8px; max-height:400px; overflow-y:auto;">
      ${logs.length === 0 ? '<div class="empty-state"><span>📭</span><p>No study logs found.</p></div>' : 
        logs.map(l => `
          <div class="note-card" style="min-height:auto; padding:12px 16px; display:flex; align-items:center; justify-content:space-between;">
            <div>
              <div style="font-weight:600;">${formatDate(l.date)}</div>
              <div style="font-size:12px; color:var(--text-muted);">${l.hours} hours</div>
            </div>
            <div class="table-actions">
              <button class="icon-btn" onclick="editStudyLog('${l.date}', ${l.hours})">✏️</button>
              <button class="icon-btn del" onclick="deleteStudyLog('${l.date}')">🗑️</button>
            </div>
          </div>
        `).join('')}
    </div>
  `;
  openModal('📚 Edit Study Logs', html);
}

function editStudyLog(date, hours) {
  openModal(`✏️ Edit Log: ${formatDate(date)}`, `
    <div class="form-group"><label class="form-label">Hours Studied *</label><input class="form-input" type="number" min="0" max="24" step="0.5" id="f_editStudyHours" value="${hours}"/></div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="openStudyLogsModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveEditedStudyLog('${date}')">Save</button>
    </div>
  `);
}

function openLogStudyHoursModal() {
  const d = new Date(); d.setDate(d.getDate() + (STATE.dayOffset||0));
  const dateStr = d.toISOString().split('T')[0];
  openModal('📚 Log Study Hours', `
    <div class="form-group"><label class="form-label">Select Date</label><input class="form-input" type="date" id="f_studyDate" value="${dateStr}" max="${new Date().toISOString().split('T')[0]}"/></div>
    <div class="form-group"><label class="form-label">Hours Studied *</label><input class="form-input" type="number" min="0" max="24" step="0.5" id="f_studyHoursInput" placeholder="e.g. 4.5"/></div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveCustomStudyLog()">Save</button>
    </div>
  `);
}

function saveCustomStudyLog() {
  const date = document.getElementById('f_studyDate')?.value;
  const hours = parseFloat(document.getElementById('f_studyHoursInput')?.value) || 0;
  if (!date || hours <= 0) { showToast('Enter valid date and hours', 'error'); return; }
  
  if (!STATE.studyLogs) STATE.studyLogs = [];
  const existing = STATE.studyLogs.findIndex(l => l.date === date);
  if (existing >= 0) STATE.studyLogs[existing].hours = hours;
  else STATE.studyLogs.push({ date, hours });
  
  save();
  closeModal();
  if (STATE.currentView === 'planner') renderPlanner();
  if (STATE.currentView === 'stats') renderStats();
  renderDashboard();
  showToast('Study hours logged!', 'success');
}

function saveEditedStudyLog(date) {
  const hours = parseFloat(document.getElementById('f_editStudyHours')?.value) || 0;
  const existing = STATE.studyLogs.findIndex(l => l.date === date);
  if (existing >= 0) STATE.studyLogs[existing].hours = hours;
  save(); 
  if (STATE.currentView === 'stats') renderStats();
  openStudyLogsModal();
  showToast('Log updated', 'success');
}

function deleteStudyLog(date) {
  STATE.studyLogs = STATE.studyLogs.filter(l => l.date !== date);
  save();
  if (STATE.currentView === 'stats') renderStats();
  openStudyLogsModal();
  showToast('Log deleted', 'info');
}

function saveStudyLog(date) {
  const hours = parseFloat(document.getElementById('f_studyHours')?.value) || 0;
  if (!STATE.studyLogs) STATE.studyLogs = [];
  const existing = STATE.studyLogs.findIndex(l => l.date === date);
  if (existing >= 0) STATE.studyLogs[existing] = { date, hours };
  else STATE.studyLogs.push({ date, hours });
  save(); closeModal();
  showToast('Study hours logged!', 'success');
  if (STATE.currentView === 'stats') renderStats();
}

function skipStudyPrompt() {
  closeModal();
}

// ==================== SEMESTER MENU (CURRENT + PREVIOUS) ====================
function openSemesterMenu() {
  const current = STATE.semester;
  const prev = STATE.semesters || [];

  const future = STATE.futureSemesters || [];

  const prevHtml = prev.length === 0 ? '<div class="empty-state"><span>📚</span><p>No previous semesters archived.</p></div>'
    : prev.map((s, i) => `
      <div class="note-card" style="min-height:auto; padding:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div><strong>${escHtml(s.name||'Semester')}</strong></div>
          <div>
            <button class="icon-btn" onclick="editPreviousSemester(${i})">✏️</button>
            <button class="icon-btn del" onclick="deletePreviousSemester(${i})">🗑️</button>
          </div>
        </div>
        <div style="font-size:12px; color:var(--text-muted); margin-top:4px;">${formatDate(s.startDate)} → ${formatDate(s.endDate)}</div>
        ${s.marksInternals ? `<div style="font-size:13px; margin-top:6px;">Internal Marks: <strong>${escHtml(s.marksInternals)}</strong></div>` : ''}
        ${s.marksSemester ? `<div style="font-size:13px;">Semester Grade: <strong>${escHtml(s.marksSemester)}</strong></div>` : ''}
        ${(s.completedExams||[]).length ? `<div style="font-size:12px; color:var(--text-muted); margin-top:4px;">📝 ${s.completedExams.length} exams completed</div>` : ''}
      </div>
    `).join('');

  const futureHtml = future.length === 0 ? '<div class="empty-state"><span>🔮</span><p>No future semesters planned.</p></div>'
    : future.map((s, i) => `
      <div class="note-card" style="min-height:auto; padding:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div><strong>${escHtml(s.name||'Semester')}</strong></div>
          <div>
            <button class="icon-btn" onclick="editFutureSemester(${i})">✏️</button>
            <button class="icon-btn del" onclick="deleteFutureSemester(${i})">🗑️</button>
          </div>
        </div>
        <div style="font-size:12px; color:var(--text-muted); margin-top:4px;">${formatDate(s.startDate)} → ${formatDate(s.endDate)}</div>
      </div>
    `).join('');

  openModal('🎓 Semester Manager', `
    <div class="sub-tabs" style="margin-bottom:16px;">
      <button class="sub-tab active" onclick="this.parentElement.querySelectorAll('.sub-tab').forEach(b=>b.classList.remove('active')); this.classList.add('active'); document.getElementById('semCurrentPanel').style.display='block'; document.getElementById('semPrevPanel').style.display='none'; document.getElementById('semFuturePanel').style.display='none';">Current</button>
      <button class="sub-tab" onclick="this.parentElement.querySelectorAll('.sub-tab').forEach(b=>b.classList.remove('active')); this.classList.add('active'); document.getElementById('semCurrentPanel').style.display='none'; document.getElementById('semPrevPanel').style.display='block'; document.getElementById('semFuturePanel').style.display='none';">Previous</button>
      <button class="sub-tab" onclick="this.parentElement.querySelectorAll('.sub-tab').forEach(b=>b.classList.remove('active')); this.classList.add('active'); document.getElementById('semCurrentPanel').style.display='none'; document.getElementById('semPrevPanel').style.display='none'; document.getElementById('semFuturePanel').style.display='block';">Future</button>
    </div>
    <div id="semCurrentPanel">
      <div style="background:var(--bg-tertiary); padding:16px; border-radius:10px; margin-bottom:16px;">
        <div style="font-size:18px; font-weight:700;">${escHtml(current.name||'Semester')}</div>
        <div style="font-size:13px; color:var(--text-muted); margin-top:4px;">${formatDate(current.startDate)} → ${formatDate(current.endDate)}</div>
        <div style="margin-top:8px; font-size:13px;">Internal Marks: <strong>${escHtml(current.marksLastInternals||'—')}</strong></div>
        <div style="font-size:13px;">Semester Grade: <strong>${escHtml(current.marksLastSemester||'—')}</strong></div>
      </div>
      <button class="btn btn-outline" style="width:100%;" onclick="openSemesterSettings()">Edit Current Semester</button>
      <button class="btn btn-primary" style="width:100%; margin-top:8px;" onclick="archiveCurrentSemester()">Archive & Start New Semester</button>
    </div>
    <div id="semPrevPanel" style="display:none;">
      ${prevHtml}
    </div>
    <div id="semFuturePanel" style="display:none;">
      ${futureHtml}
      <button class="btn btn-primary" style="width:100%; margin-top:8px;" onclick="addFutureSemester()">+ Add Future Semester</button>
    </div>
  `);
}

function archiveCurrentSemester() {
  if (!STATE.semesters) STATE.semesters = [];
  STATE.semesters.push({
    name: STATE.semester.name,
    startDate: STATE.semester.startDate,
    endDate: STATE.semester.endDate,
    marksInternals: STATE.semester.marksLastInternals,
    marksSemester: STATE.semester.marksLastSemester,
    completedExams: [...(STATE.completedExams||[])],
    courses: STATE.courses.filter(c => c.status === 'completed').map(c => ({name:c.name, code:c.code, grade:c.grade})),
  });
  // Reset current semester
  STATE.semester = { startDate: '', endDate: '', name: 'Semester ' + (STATE.semesters.length + 1), marksLastInternals: '', marksLastSemester: '' };
  STATE.completedExams = [];
  save(); 
  
  // Show celebration popup
  openModal('🎉 Congratulations!', `
    <div style="text-align:center; padding: 20px;">
      <div style="font-size:64px; animation: bounce 1s infinite alternate;">✨🎓✨</div>
      <h2 style="color:var(--text-primary); margin:16px 0;">Semester Archived!</h2>
      <p style="color:var(--text-muted); font-size:15px; margin-bottom:24px;">Congratulations on finishing the semester and best of luck for the next sem!</p>
      <button class="btn btn-primary" style="width:100%;" onclick="closeModal(); updateSemesterUI(); if (STATE.currentView === 'stats') renderStats();">Start New Semester</button>
    </div>
  `);
}

function editPreviousSemester(index) {
  const s = STATE.semesters[index];
  if (!s) return;
  openModal('✏️ Edit Past Semester', `
    <div class="form-group">
      <label class="form-label">Semester Name</label>
      <input class="form-input" id="f_prevSemName" value="${escHtml(s.name||'')}"/>
    </div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Internal Marks</label><input class="form-input" id="f_prevSemInt" value="${escHtml(s.marksInternals||'')}"/></div>
      <div class="form-group"><label class="form-label">End Sem / Grade</label><input class="form-input" id="f_prevSemEndM" value="${escHtml(s.marksSemester||'')}"/></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Start Date</label><input class="form-input" type="date" id="f_prevSemStart" value="${s.startDate||''}"/></div>
      <div class="form-group"><label class="form-label">End Date</label><input class="form-input" type="date" id="f_prevSemEnd" value="${s.endDate||''}"/></div>
    </div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="openSemesterMenu()">Cancel</button>
      <button class="btn btn-primary" onclick="savePreviousSemester(${index})">Save</button>
    </div>
  `);
}

function savePreviousSemester(index) {
  STATE.semesters[index].name = document.getElementById('f_prevSemName')?.value?.trim() || 'Semester';
  STATE.semesters[index].marksInternals = document.getElementById('f_prevSemInt')?.value || '';
  STATE.semesters[index].marksSemester = document.getElementById('f_prevSemEndM')?.value || '';
  STATE.semesters[index].startDate = document.getElementById('f_prevSemStart')?.value || '';
  STATE.semesters[index].endDate = document.getElementById('f_prevSemEnd')?.value || '';
  save();
  openSemesterMenu();
  if (STATE.currentView === 'stats') renderStats();
}

function deletePreviousSemester(index) {
  STATE.semesters.splice(index, 1);
  save(); openSemesterMenu();
  showToast('Previous semester deleted', 'info');
}

function addFutureSemester() {
  openModal('🔮 Add Future Semester', `
    <div class="form-group">
      <label class="form-label">Semester Name</label>
      <input class="form-input" id="f_futureSemName" value="" placeholder="e.g. Fall 2026"/>
    </div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Start Date</label><input class="form-input" type="date" id="f_futureSemStart" /></div>
      <div class="form-group"><label class="form-label">End Date</label><input class="form-input" type="date" id="f_futureSemEnd" /></div>
    </div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="openSemesterMenu()">Cancel</button>
      <button class="btn btn-primary" onclick="saveFutureSemester(-1)">Add Semester</button>
    </div>
  `);
}

function editFutureSemester(index) {
  const s = STATE.futureSemesters[index];
  if (!s) return;
  openModal('✏️ Edit Future Semester', `
    <div class="form-group">
      <label class="form-label">Semester Name</label>
      <input class="form-input" id="f_futureSemName" value="${escHtml(s.name||'')}"/>
    </div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Start Date</label><input class="form-input" type="date" id="f_futureSemStart" value="${s.startDate||''}"/></div>
      <div class="form-group"><label class="form-label">End Date</label><input class="form-input" type="date" id="f_futureSemEnd" value="${s.endDate||''}"/></div>
    </div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="openSemesterMenu()">Cancel</button>
      <button class="btn btn-primary" onclick="saveFutureSemester(${index})">Save</button>
    </div>
  `);
}

function saveFutureSemester(index) {
  if (!STATE.futureSemesters) STATE.futureSemesters = [];
  const name = document.getElementById('f_futureSemName')?.value?.trim() || 'Future Semester';
  const startDate = document.getElementById('f_futureSemStart')?.value || '';
  const endDate = document.getElementById('f_futureSemEnd')?.value || '';
  
  if (index === -1) {
    STATE.futureSemesters.push({ name, startDate, endDate });
    showToast('Future semester added', 'success');
  } else {
    STATE.futureSemesters[index].name = name;
    STATE.futureSemesters[index].startDate = startDate;
    STATE.futureSemesters[index].endDate = endDate;
    showToast('Future semester updated', 'success');
  }
  
  save();
  openSemesterMenu();
}

function deleteFutureSemester(index) {
  STATE.futureSemesters.splice(index, 1);
  save(); openSemesterMenu();
  showToast('Future semester deleted', 'info');
}

// ==================== TIMEZONE ====================
function openTimezoneModal() {
  const timezones = [
    {value:'Asia/Kolkata', label:'IST (India, Delhi) - Default'},
    {value:'America/New_York', label:'EST (New York)'},
    {value:'America/Chicago', label:'CST (Chicago)'},
    {value:'America/Denver', label:'MST (Denver)'},
    {value:'America/Los_Angeles', label:'PST (Los Angeles)'},
    {value:'Europe/London', label:'GMT (London)'},
    {value:'Europe/Paris', label:'CET (Paris)'},
    {value:'Europe/Berlin', label:'CET (Berlin)'},
    {value:'Asia/Dubai', label:'GST (Dubai)'},
    {value:'Asia/Singapore', label:'SGT (Singapore)'},
    {value:'Asia/Tokyo', label:'JST (Tokyo)'},
    {value:'Australia/Sydney', label:'AEST (Sydney)'},
    {value:'Pacific/Auckland', label:'NZST (Auckland)'},
    {value:'custom', label:'Custom...'}
  ];
  const isCustom = !timezones.find(tz => tz.value === STATE.timezone) && STATE.timezone;
  const opts = timezones.map(tz => `<option value="${tz.value}" ${(STATE.timezone===tz.value || (tz.value==='custom' && isCustom))?'selected':''}>${tz.label}</option>`).join('');
  openModal('🌐 Timezone Settings', `
    <div class="form-group">
      <label class="form-label">Your Timezone</label>
      <select class="form-select" id="f_timezone" onchange="document.getElementById('customTzGroup').style.display = this.value === 'custom' ? 'block' : 'none'">
        ${opts}
      </select>
    </div>
    <div class="form-group" id="customTzGroup" style="display:${isCustom ? 'block' : 'none'}; margin-top:8px;">
      <label class="form-label">Custom Timezone (e.g., UTC)</label>
      <input type="text" class="form-input" id="f_customTimezone" placeholder="Enter timezone" value="${isCustom ? STATE.timezone : ''}" />
    </div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveTimezone()">Save</button></div>
  `);
}

function saveTimezone() {
  const sel = document.getElementById('f_timezone')?.value;
  STATE.timezone = sel === 'custom' ? (document.getElementById('f_customTimezone')?.value.trim() || 'Asia/Kolkata') : sel;
  save(); closeModal();
  showToast('Timezone updated! All dates will reflect this.', 'success');
}

// ==================== CURRENCY ====================
function openCurrencyModal() {
  const currencies = [
    {symbol:'₹', code:'INR', label:'Indian Rupee (₹) - Default'},
    {symbol:'$', code:'USD', label:'US Dollar ($)'},
    {symbol:'€', code:'EUR', label:'Euro (€)'},
    {symbol:'£', code:'GBP', label:'British Pound (£)'},
    {symbol:'¥', code:'JPY', label:'Japanese Yen (¥)'},
    {symbol:'A$', code:'AUD', label:'Australian Dollar (A$)'},
    {symbol:'C$', code:'CAD', label:'Canadian Dollar (C$)'},
    {symbol:'CHF', code:'CHF', label:'Swiss Franc (CHF)'},
    {symbol:'₹', code:'NPR', label:'Nepalese Rupee (₹)'},
    {symbol:'฿', code:'THB', label:'Thai Baht (฿)'},
    {symbol:'custom', code:'custom', label:'Custom...'}
  ];
  const isCustom = !currencies.find(c => c.code === STATE.currency?.code) && STATE.currency?.code;
  const opts = currencies.map(c => `<option value="${c.code}" data-symbol="${c.symbol}" ${(STATE.currency?.code===c.code || (c.code==='custom' && isCustom))?'selected':''}>${c.label}</option>`).join('');
  
  openModal('💱 Currency Settings', `
    <div class="form-group">
      <label class="form-label">Budget Currency</label>
      <select class="form-select" id="f_currency" onchange="document.getElementById('customCurGroup').style.display = this.value === 'custom' ? 'block' : 'none'">
        ${opts}
      </select>
    </div>
    <div id="customCurGroup" style="display:${isCustom ? 'block' : 'none'}; margin-top:8px;">
      <div class="form-row">
        <div class="form-group"><label class="form-label">Symbol</label><input type="text" class="form-input" id="f_customSymbol" placeholder="e.g. R" value="${isCustom ? STATE.currency?.symbol : ''}" /></div>
        <div class="form-group"><label class="form-label">Code</label><input type="text" class="form-input" id="f_customCode" placeholder="e.g. ZAR" value="${isCustom ? STATE.currency?.code : ''}" /></div>
      </div>
    </div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveCurrency()">Save</button></div>
  `);
}

function saveCurrency() {
  const sel = document.getElementById('f_currency');
  if (sel?.value === 'custom') {
    STATE.currency = { 
      symbol: document.getElementById('f_customSymbol')?.value.trim() || '$', 
      code: document.getElementById('f_customCode')?.value.trim() || 'USD' 
    };
  } else {
    const opt = sel?.selectedOptions?.[0];
    STATE.currency = { symbol: opt?.dataset?.symbol || '₹', code: sel?.value || 'INR' };
  }
  save(); closeModal(); renderBudget(); renderDashboard();
  showToast('Currency updated!', 'success');
}

// ==================== COURSE SEMESTER FIELD ====================
// (Handled inline in buildCourseForm — see updates there)

// ==================== MIDNIGHT DAY CHANGE DETECTION ====================
let _lastKnownDay = '';
function checkMidnightReset() {
  const td = today();
  if (_lastKnownDay && _lastKnownDay !== td) {
    // Day changed! Refresh everything
    checkTodoReset();
    checkDailyStudyPrompt();
    renderAll();
    showToast('🌅 New day! All daily data refreshed.', 'info');
  }
  _lastKnownDay = td;
}

document.addEventListener('DOMContentLoaded', () => {
  init();
  
  const restoreBtn = document.getElementById('restoreDataBtn');
  if (restoreBtn) {
    restoreBtn.addEventListener('click', (e) => {
      e.preventDefault();
      
      const confirmRestore = confirm("This will attempt to fetch your old data from Firebase. Ensure you have published the Firebase Rules first. Proceed?");
      if (!confirmRestore) return;
      
      db.collection('users').doc('jwmFFeSaHqPSlQiCylPc6j9Fzp53').get().then(doc => {
        if (doc.exists) {
          const d = doc.data();
          
          if (d.workout) STATE.workout = Object.assign({}, STATE.workout, d.workout);
          if (d.semester) STATE.semester = Object.assign({}, STATE.semester, d.semester);
          if (d.categories) STATE.categories = Object.assign({}, STATE.categories, d.categories);
          Object.assign(STATE, d);
          STATE.workout = d.workout || STATE.workout;
          STATE.semester = d.semester || STATE.semester;
          STATE.categories = d.categories || STATE.categories;
          
          localStorage.setItem('studentPlanner_v3', JSON.stringify(STATE));
          save(); // This saves it to your NEW Firebase account!
          renderAll();
          
          alert("SUCCESS! Your old data has been restored and saved to your new account. You can now revert your Firebase Rules to secure your database.");
          restoreBtn.style.display = 'none'; // Hide button after success
        } else {
          alert("Error: Could not find the old document. Make sure you updated the Firebase Rules.");
        }
      }).catch(err => {
        console.error("Error fetching old data: ", err);
        alert("Error fetching data. Did you publish the Firebase Rules?");
      });
    });
  }
});
