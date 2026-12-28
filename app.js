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
    weightUnit: 'kg',
    bodyweightLogs: [],   // [{id, date, weight, unit}]
    split: null,          // { name, days: { Mon: { label, exercises: [{id,name,muscle,targetSets,targetReps,targetWeight}] }, ... } }
    liftLogs: [],         // [{id, date, splitDay, exerciseName, sets:[{weight,reps}], best1RM, volume, unit, status, feedback}]
  },
  studyLogs: [],  // [{date, hours, tasks}]
  timezone: 'Asia/Kolkata',
  currency: { symbol: '₹', code: 'INR' },
  currentView: 'dashboard',
  dayOffset: 0,
  weekOffset: 0,
  plannerMode: 'week',
  somedayTasks: [],
  journal: {},
  journalDate: '',
  journalSound: true,
  habitMonthOffset: 0,
  habitSubTab: 'habit-calendar',
  habitGamification: {
    xp: 0,
    level: 1,
    levelGoals: { 1: 100 },
    rewardedKeys: {},
    rewardsUnlocked: [],
    totalChecks: 0,
  },
  theme: 'dark',
  siteTheme: 'new',
  workoutDateOffset: 0,
  workoutSubTab: 'today',
  machineFilter: 'all',
  historyFilter: 'all',
  activityFilter: 'all',
  todos: [],
  todoStickyNotes: [],
  activeStickyId: '',
  todoHistory: {},
  todoRemindersEnabled: true,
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
const hasFirebase = typeof firebase !== 'undefined';
if (hasFirebase) {
  firebase.initializeApp(firebaseConfig);
}
const db = hasFirebase ? firebase.firestore() : null;
const auth = hasFirebase ? firebase.auth() : null;
const storage = hasFirebase ? firebase.storage() : null;
const provider = hasFirebase ? new firebase.auth.GoogleAuthProvider() : null;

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
    try {
      localStorage.setItem('studentPlanner_journal_backup_v1', JSON.stringify(STATE.journal || {}));
    } catch (e) {}

    if (currentUser && isCloudDataLoaded) {
      // Prevent silent failures from Firestore's 1MB document limit
      if (stateStr.length > 950000) {
        showToast('Storage Full: Your data is too large to sync to the cloud. Please delete some large photos or files.', 'error');
        return;
      }
      db.collection('users').doc(currentUser.uid).set(STATE, { merge: true })
        .catch(err => console.error("Firebase save error:", err));
    }
  } catch (e) { console.error(e); }
}
function ensureStateMigrations() {
  if (!STATE.budget) STATE.budget = { limit: 0, expenses: [] };
  if (!STATE.budget.expenses) STATE.budget.expenses = [];
  if (!STATE.budget.monthlyLimits) STATE.budget.monthlyLimits = {};
  if (STATE.budget.lastExpenseDate === undefined) STATE.budget.lastExpenseDate = '';
  if (!STATE.somedayTasks) STATE.somedayTasks = [];
  if (!STATE.plannerMode) STATE.plannerMode = 'week';
  if (!STATE.journal || typeof STATE.journal !== 'object') {
    try {
      STATE.journal = JSON.parse(localStorage.getItem('studentPlanner_journal_backup_v1') || '{}') || {};
    } catch (e) { STATE.journal = {}; }
  }
  if (STATE.journalSound === undefined) STATE.journalSound = true;
  if (!STATE.workout) STATE.workout = {};
  if (!STATE.workout.machines) STATE.workout.machines = [];
  if (!STATE.workout.plans) STATE.workout.plans = [];
  if (!STATE.workout.gymLogs) STATE.workout.gymLogs = [];
  if (!STATE.workout.badmintonLogs) STATE.workout.badmintonLogs = [];
  if (!STATE.workout.customActivities) STATE.workout.customActivities = [];
  if (!STATE.workout.activityLogs) STATE.workout.activityLogs = [];
  if (!STATE.workout.bodyweightLogs) STATE.workout.bodyweightLogs = [];
  if (!STATE.workout.liftLogs) STATE.workout.liftLogs = [];
  if (!STATE.workout.splits) STATE.workout.splits = [];
  if (!STATE.workout.dailyNotes) STATE.workout.dailyNotes = {};
  if (!STATE.workout.weightUnit) STATE.workout.weightUnit = 'kg';
  if (!STATE.habitGamification) {
    STATE.habitGamification = { xp: 0, level: 1, levelGoals: { 1: 100 }, rewardedKeys: {}, rewardsUnlocked: [], totalChecks: 0, featuredRewardId: '' };
  }
  if (!STATE.habitGamification.levelGoals) STATE.habitGamification.levelGoals = { 1: 100 };
  if (!STATE.habitGamification.rewardedKeys) STATE.habitGamification.rewardedKeys = {};
  if (!STATE.habitGamification.rewardsUnlocked) STATE.habitGamification.rewardsUnlocked = [];
  if (STATE.habitGamification.featuredRewardId === undefined) STATE.habitGamification.featuredRewardId = '';
  if (!STATE.habitGamification.totalChecks && STATE.habitLogs) {
    STATE.habitGamification.totalChecks = Object.values(STATE.habitLogs).filter(v => v === 'done' || v === true).length;
  }
  if (!STATE.habitSubTab) STATE.habitSubTab = 'habit-calendar';
  if (!STATE.todoHistory) STATE.todoHistory = {};
  if (STATE.todoRemindersEnabled === undefined) STATE.todoRemindersEnabled = true;
  if (!STATE.todoStickyNotes) STATE.todoStickyNotes = [];
  // Backfill any already completed todos into todoHistory so Stats stays accurate
  (STATE.todos || []).forEach(t => {
    if (t.done && !t._historyCounted) {
      const ds = t.completedDate || (t.completedAt ? localDateStr(new Date(t.completedAt)) : today());
      STATE.todoHistory[ds] = (STATE.todoHistory[ds] || 0) + 1;
      t._historyCounted = true;
    }
  });
}

function load() {
  try {
    const d = JSON.parse(localStorage.getItem('studentPlanner_v3'));
    if (d) {
      if (d.workout) STATE.workout = Object.assign({}, STATE.workout, d.workout);
      if (d.semester) STATE.semester = Object.assign({}, STATE.semester, d.semester);
      if (d.categories) STATE.categories = Object.assign({}, STATE.categories, d.categories);
      Object.assign(STATE, d);
      STATE.workout = Object.assign({
        machines: [], plans: [], activePlanId: null, gymLogs: [], badmintonLogs: [],
        customActivities: [], activityLogs: [], weightUnit: 'kg', bodyweightLogs: [], split: null, liftLogs: []
      }, d.workout || {});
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
      STATE.activityFilter = d.activityFilter || 'all';
      if (d.lastTodoResetDate) STATE.lastTodoResetDate = d.lastTodoResetDate;
      if (d.lastStudyPromptDate) STATE.lastStudyPromptDate = d.lastStudyPromptDate;
      if (d.todoNotificationInterval) STATE.todoNotificationInterval = d.todoNotificationInterval;
      if (d.dashboardTiles) STATE.dashboardTiles = d.dashboardTiles;
      STATE.siteTheme = d.siteTheme || 'new';
      STATE.statsConfig = d.statsConfig || { type: 'bar', range: 'month' };
      if (!STATE.dashboardTiles.find(t => t.id === 'randomTopic')) {
        STATE.dashboardTiles.unshift({ id: 'randomTopic', title: '🎲 Random Study Topic', visible: true, order: 0 });
      }
      ensureStateMigrations();
      checkTodoReset();
    } else {
      ensureStateMigrations();
    }
  } catch (e) { ensureStateMigrations(); }
}

function genId() { return `id_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`; }

function categoryMatch(cat1, cat2) {
  if (!cat1 || !cat2) return false;
  if (cat1 === cat2) return true;
  const c1 = String(cat1).toLowerCase();
  const c2 = String(cat2).toLowerCase();
  return c1.includes(c2) || c2.includes(c1);
}

// ==================== COLORS & THEME ====================
const COURSE_COLORS = ['#D9541E', '#7c5cbf', '#4a90e2', '#4caf7d', '#f0965a', '#e05c5c', '#e8c44a', '#20b2aa'];
function getThemeAccent() {
  return STATE.siteTheme === 'new' ? '#D9541E' : '#7c5cbf';
}
function getCourseColor(name) {
  const c = STATE.courses.find(c => c.name === name);
  return c ? c.color : getThemeAccent();
}

function getGuestAvatarUrl() {
  return STATE.siteTheme === 'new'
    ? 'https://ui-avatars.com/api/?name=G&background=111111&color=F3EEE3'
    : 'https://ui-avatars.com/api/?name=G&background=ff9800&color=fff';
}

function triggerThemeMaskReveal(triggerEl) {
  const overlay = document.getElementById('themeMaskOverlay');
  if (!overlay) return;
  let x = '90%';
  let y = '4%';
  if (triggerEl && triggerEl.getBoundingClientRect) {
    const r = triggerEl.getBoundingClientRect();
    x = `${Math.round(r.left + r.width / 2)}px`;
    y = `${Math.round(r.top + r.height / 2)}px`;
  }
  overlay.style.setProperty('--mask-x', x);
  overlay.style.setProperty('--mask-y', y);
  overlay.style.background = STATE.siteTheme === 'new' ? '#F3EEE3' : (STATE.theme === 'light' ? '#f7f7f5' : '#191919');
  overlay.classList.remove('animating');
  void overlay.offsetWidth;
  overlay.classList.add('animating');
  clearTimeout(overlay._timer);
  overlay._timer = setTimeout(() => overlay.classList.remove('animating'), 500);
}

function applyTheme(withMask = false, triggerEl = null) {
  const isNew = (STATE.siteTheme || 'new') === 'new';
  if (withMask) triggerThemeMaskReveal(triggerEl);

  document.body.classList.toggle('theme-new', isNew);
  document.body.classList.toggle('theme-original', !isNew);
  document.body.classList.toggle('light', !isNew && STATE.theme === 'light');

  const toggleBtn = document.getElementById('themeToggle');
  if (toggleBtn) {
    const icon = isNew ? '🎨' : (STATE.theme === 'light' ? '🌙' : '☀️');
    crossfadeIcon(toggleBtn, icon);
    toggleSquash(toggleBtn);
    toggleBtn.title = isNew
      ? 'Theme: New (Click to switch to Original)'
      : `Theme: Original ${STATE.theme === 'light' ? 'Light' : 'Dark'} (Click to switch to New)`;
  }

  if (!currentUser) {
    const av = document.getElementById('userAvatar');
    if (av) av.src = getGuestAvatarUrl();
  }

  requestAnimationFrame(() => refreshAllPillGliders());
}

window.setSiteTheme = function (themeName, triggerEl) {
  const next = themeName === 'original' ? 'original' : 'new';
  if (STATE.siteTheme === next) return;
  STATE.siteTheme = next;
  applyTheme(true, triggerEl);
  save();

  // Smoothly expand/collapse Original Light/Dark sub-row in Settings
  const modeWrap = document.getElementById('originalModeExpandWrap');
  if (modeWrap) modeWrap.classList.toggle('expanded', next === 'original');

  // Update active class on theme glide buttons
  document.querySelectorAll('#settingsThemeGlide .theme-glide-option').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.themeChoice === next);
  });
  refreshAllPillGliders();

  if (STATE.currentView === 'dashboard') renderDashboard();
  if (STATE.currentView === 'notes') renderNotes(document.getElementById('notesSearch')?.value || '');
  if (STATE.currentView === 'stats') renderStats();
  pulseConfirm(triggerEl);
  showToast(`Switched to ${next === 'new' ? 'New' : 'Original'} theme`, 'success');
};

window.setOriginalThemeMode = function (mode, triggerEl) {
  STATE.theme = mode === 'light' ? 'light' : 'dark';
  if (STATE.siteTheme !== 'original') STATE.siteTheme = 'original';
  applyTheme(true, triggerEl);
  save();
  if (STATE.currentView === 'stats') renderStats();
  pulseConfirm(triggerEl);
  showToast(`Original theme: ${capitalize(STATE.theme)} mode`, 'info');
};

// ==================== UX MICRO-INTERACTION ENGINE ====================
window._lastTriggerRect = null;
document.addEventListener('pointerdown', e => {
  const target = e.target.closest('button, a, .course-card, .note-card, .user-badge, .live-clock, #semesterStatsCard, .plan-add-ex, .card-action');
  if (target && !target.closest('.modal-overlay')) {
    window._lastTriggerRect = { rect: target.getBoundingClientRect(), time: Date.now() };
  }
}, { passive: true });

function pulseConfirm(el) {
  if (!el || !el.classList) return;
  el.classList.remove('pulse-confirm');
  void el.offsetWidth;
  el.classList.add('pulse-confirm');
  clearTimeout(el._pulseTimer);
  el._pulseTimer = setTimeout(() => el.classList.remove('pulse-confirm'), 450);
}

function toggleSquash(el) {
  if (!el || !el.classList) return;
  el.classList.remove('toggle-squash');
  void el.offsetWidth;
  el.classList.add('toggle-squash');
  clearTimeout(el._squashTimer);
  el._squashTimer = setTimeout(() => el.classList.remove('toggle-squash'), 380);
}

function crossfadeIcon(hostEl, nextContent) {
  if (!hostEl) return;
  const glyph = hostEl.querySelector('.icon-glyph') || hostEl;
  if (glyph.innerHTML === nextContent) return;
  glyph.innerHTML = nextContent;
  glyph.classList.remove('icon-blur-crossfade');
  void glyph.offsetWidth;
  glyph.classList.add('icon-blur-crossfade');
}

function expandFromTrigger(targetEl, triggerRectInfo = window._lastTriggerRect) {
  if (!targetEl || !triggerRectInfo || Date.now() - triggerRectInfo.time > 500) return;
  const origin = triggerRectInfo.rect;
  if (!origin || !origin.width || !origin.height) return;
  requestAnimationFrame(() => {
    const dest = targetEl.getBoundingClientRect();
    if (!dest.width || !dest.height) return;
    const dx = (origin.left + origin.width / 2) - (dest.left + dest.width / 2);
    const dy = (origin.top + origin.height / 2) - (dest.top + dest.height / 2);
    const sx = Math.max(0.22, Math.min(0.95, origin.width / dest.width));
    const sy = Math.max(0.22, Math.min(0.95, origin.height / dest.height));
    targetEl.style.transition = 'none';
    targetEl.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
    targetEl.style.opacity = '0.45';
    void targetEl.offsetWidth;
    targetEl.style.transition = 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease';
    targetEl.style.transform = 'translate(0, 0) scale(1, 1)';
    targetEl.style.opacity = '1';
    setTimeout(() => {
      targetEl.style.transition = '';
      targetEl.style.transform = '';
      targetEl.style.opacity = '';
    }, 300);
  });
}

window.toggleExpandPanel = function (panelId, triggerBtn) {
  const panel = document.getElementById(panelId);
  if (!panel) return;
  const isOpen = panel.classList.toggle('expanded');
  if (triggerBtn) {
    const txt = triggerBtn.textContent;
    if (txt.includes('▾') || txt.includes('▴')) {
      crossfadeIcon(triggerBtn, txt.replace(/[▾▴]/, isOpen ? '▴' : '▾'));
    }
    pulseConfirm(triggerBtn);
  }
};

function runButtonProgress(btn, workOrMs = 200, doneLabel = '✓ Done') {
  if (!btn) return Promise.resolve();
  const originalHtml = btn.dataset.origHtml || btn.innerHTML;
  btn.dataset.origHtml = originalHtml;
  btn.classList.add('is-progressing');
  btn.innerHTML = `<span class="btn-spinner"></span><span>Saving...</span><span class="btn-progress-bar"></span>`;
  const bar = btn.querySelector('.btn-progress-bar');
  requestAnimationFrame(() => { if (bar) bar.style.width = '82%'; });

  const task = typeof workOrMs === 'number'
    ? new Promise(res => setTimeout(res, workOrMs))
    : Promise.resolve(workOrMs);

  return task.then(result => {
    if (bar) bar.style.width = '100%';
    btn.classList.remove('is-progressing');
    btn.innerHTML = `<span class="icon-glyph icon-blur-crossfade">${doneLabel}</span>`;
    pulseConfirm(btn);
    setTimeout(() => {
      if (document.body.contains(btn)) {
        btn.innerHTML = originalHtml;
      }
    }, 650);
    return result;
  }).catch(err => {
    btn.classList.remove('is-progressing');
    btn.innerHTML = originalHtml;
    throw err;
  });
}

// ---- HOLD TO DELETE ----
function holdDeleteAttrs(fnName, ...args) {
  return `data-hold-fn="${fnName}" data-hold-args="${escHtml(JSON.stringify(args))}" title="Hold to delete"`;
}

const HOLD_DELETE_HANDLERS = {
  deleteCompletedAssignment: (id) => deleteCompletedAssignment(id),
  deleteAssignment: (id) => deleteAssignment(id),
  deleteCompletedExam: (id) => deleteCompletedExam(id),
  deleteExam: (id) => deleteExam(id),
  deleteCourse: (id) => deleteCourse(id),
  deleteSyllabusItem: (courseId, itemId) => deleteSyllabusItem(courseId, itemId),
  deleteTodo: (id) => deleteTodo(id),
  deleteSession: (id) => deleteSession(id),
  deleteHabit: (id) => deleteHabit(id),
  deleteHabitAndClose: (id) => { deleteHabit(id); closeModal(); },
  deleteGymLog: (id) => deleteGymLog(id),
  deleteBadmintonLog: (id) => deleteBadmintonLog(id),
  removePlanExercise: (planId, dow, idx) => removePlanExercise(planId, dow, idx),
  deleteWorkoutPlan: (id) => deleteWorkoutPlan(id),
  deleteMachine: (id) => deleteMachine(id),
  deleteCustomActivity: (id) => deleteCustomActivity(id),
  deleteActivityLog: (id, source) => deleteActivityLog(id, source),
  deleteExpense: (id) => deleteExpense(id),
  deleteNote: (id) => deleteNote(id),
  deletePhoto: (id) => deletePhoto(id),
  deleteStudyLog: (date) => deleteStudyLog(date),
  deletePreviousSemester: (index) => deletePreviousSemester(index),
  deleteFutureSemester: (index) => deleteFutureSemester(index),
  deleteSomedayTask: (id) => deleteSomedayTask(id),
  removeSplitExercise: (dow, idx) => removeSplitExercise(dow, idx),
  deleteBodyweightLog: (id) => deleteBodyweightLog(id),
  deleteLiftLog: (id) => deleteLiftLog(id),
  deleteStickyNote: (id) => deleteStickyNote(id),
  deleteSavedSplit: (id) => deleteSavedSplit(id),
};

function initHoldToDelete() {
  if (window._holdDeleteBound) return;
  window._holdDeleteBound = true;
  const HOLD_DURATION = 650;
  let activeHold = null;
  let lastHintToast = 0;

  function cancelHold(showHint) {
    if (!activeHold) return;
    const { btn, rafId, completed } = activeHold;
    cancelAnimationFrame(rafId);
    btn.classList.remove('is-holding');
    btn.style.setProperty('--hold-progress', '0');
    activeHold = null;
    if (showHint && !completed) {
      btn.classList.remove('hold-hint-shake');
      void btn.offsetWidth;
      btn.classList.add('hold-hint-shake');
      setTimeout(() => btn.classList.remove('hold-hint-shake'), 300);
      const now = Date.now();
      if (now - lastHintToast > 1800) {
        lastHintToast = now;
        showToast('Hold briefly to delete', 'warning');
      }
    }
  }

  function startHold(btn) {
    cancelHold(false);
    const start = performance.now();
    btn.classList.add('is-holding');
    const state = { btn, rafId: 0, completed: false };
    activeHold = state;

    function tick(now) {
      if (!activeHold || activeHold !== state) return;
      const pct = Math.min(1, (now - start) / HOLD_DURATION);
      btn.style.setProperty('--hold-progress', pct.toFixed(3));
      if (pct >= 1) {
        state.completed = true;
        cancelAnimationFrame(state.rafId);
        btn.classList.remove('is-holding');
        btn.style.setProperty('--hold-progress', '0');
        activeHold = null;
        const fnName = btn.dataset.holdFn;
        let args = [];
        try { args = JSON.parse(btn.dataset.holdArgs || '[]'); } catch (err) { }
        const fn = HOLD_DELETE_HANDLERS[fnName];
        if (typeof fn === 'function') fn(...args);
        return;
      }
      state.rafId = requestAnimationFrame(tick);
    }
    state.rafId = requestAnimationFrame(tick);
  }

  document.addEventListener('pointerdown', e => {
    const btn = e.target.closest('[data-hold-fn]');
    if (!btn || e.button > 0) return;
    e.stopPropagation();
    e.preventDefault();
    startHold(btn);
  });

  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-hold-fn]');
    if (btn) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);

  ['pointerup', 'pointercancel', 'pointerleave'].forEach(evt => {
    document.addEventListener(evt, e => {
      if (!activeHold) return;
      if (evt === 'pointerleave' && e.target !== activeHold.btn && !activeHold.btn.contains(e.target)) return;
      cancelHold(evt === 'pointerup');
    }, true);
  });

  document.addEventListener('keydown', e => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      const btn = e.target.closest('[data-hold-fn]');
      if (btn) {
        e.preventDefault();
        startHold(btn);
      }
    }
  });
  document.addEventListener('keyup', e => {
    if ((e.key === ' ' || e.key === 'Enter') && activeHold) {
      cancelHold(true);
    }
  });
}

// ---- TAP PILL GLIDE ----
function syncPillGlider(container, itemSelector) {
  if (!container) return;
  const active = container.querySelector(`${itemSelector}.active`);
  let glider = container.querySelector(':scope > .pill-glider');
  if (!active) {
    if (glider) glider.style.opacity = '0';
    return;
  }
  if (!glider) {
    glider = document.createElement('div');
    glider.className = 'pill-glider';
    container.prepend(glider);
    container.classList.add('pill-glide-ready');
  }
  const w = active.offsetWidth;
  const h = active.offsetHeight;
  if (!w || !h) {
    glider.style.opacity = '0';
    return;
  }
  const x = active.offsetLeft;
  const y = active.offsetTop;
  const br = getComputedStyle(active).borderRadius;
  glider.style.opacity = '1';
  glider.style.width = `${w}px`;
  glider.style.height = `${h}px`;
  glider.style.borderRadius = br || '99px';
  glider.style.transform = `translate3d(${x}px, ${y}px, 0)`;
}

function refreshAllPillGliders() {
  const specs = [
    ['#assignmentFilterGroup', '.filter-btn'],
    ['#examFilterGroup', '.filter-btn'],
    ['#courseFilterGroup', '.filter-btn'],
    ['#plannerSubTabs', '.sub-tab'],
    ['#plannerModeGroup', '.filter-btn'],
    ['#habitSubTabs', '.sub-tab'],
    ['#workoutSubTabs', '.sub-tab'],
    ['#workoutUnitGroup', '.filter-btn'],
    ['#machineFilterGroup', '.filter-btn'],
    ['#activityFilterGroup', '.filter-btn'],
    ['#historyFilterGroup', '.filter-btn'],
    ['#budgetFilterGroup', '.filter-btn'],
    ['#notesSubTabs', '.sub-tab'],
    ['#statsSubTabs', '.sub-tab'],
    ['.sidebar-nav', '.nav-item'],
    ['#settingsThemeGlide', '.theme-glide-option'],
    ['#semesterModalTabs', '.sub-tab'],
  ];
  specs.forEach(([sel, itemSel]) => {
    document.querySelectorAll(sel).forEach(c => syncPillGlider(c, itemSel));
  });
}

function initPillGliders() {
  refreshAllPillGliders();
  if (!window._pillGlideResizeBound) {
    window._pillGlideResizeBound = true;
    window.addEventListener('resize', () => requestAnimationFrame(refreshAllPillGliders));
  }
}

// ---- RUBBER BAND PAST THE EDGE ----
function initRubberBandScroll() {
  const selectors = '.view, .modal-body, .sidebar-nav, .table-wrapper, .habit-tracker-table, .plan-days-scroll, .syl-tracker-wrap, .sub-tabs';
  document.querySelectorAll(selectors).forEach(el => {
    if (el._rubberBound) return;
    el._rubberBound = true;
    let ox = 0;
    let oy = 0;
    let resetTimer = null;

    const applyTransform = () => {
      el.classList.remove('rubber-band-release');
      el.classList.add('rubber-band-active');
      el.style.transform = `translate3d(${ox.toFixed(1)}px, ${oy.toFixed(1)}px, 0)`;
    };
    const release = () => {
      if (ox === 0 && oy === 0) return;
      ox = 0;
      oy = 0;
      el.classList.remove('rubber-band-active');
      el.classList.add('rubber-band-release');
      el.style.transform = 'translate3d(0, 0, 0)';
      setTimeout(() => el.classList.remove('rubber-band-release'), 430);
    };

    el.addEventListener('wheel', e => {
      const atTop = el.scrollTop <= 0;
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      const atLeft = el.scrollLeft <= 0;
      const atRight = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;

      let stretched = false;
      if (Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        if (atTop && e.deltaY < 0) {
          oy = Math.min(34, oy + Math.abs(e.deltaY) * 0.22 / (1 + Math.abs(oy) / 28));
          stretched = true;
        } else if (atBottom && e.deltaY > 0) {
          oy = Math.max(-34, oy - Math.abs(e.deltaY) * 0.22 / (1 + Math.abs(oy) / 28));
          stretched = true;
        }
      } else {
        if (atLeft && e.deltaX < 0) {
          ox = Math.min(32, ox + Math.abs(e.deltaX) * 0.22 / (1 + Math.abs(ox) / 26));
          stretched = true;
        } else if (atRight && e.deltaX > 0) {
          ox = Math.max(-32, ox - Math.abs(e.deltaX) * 0.22 / (1 + Math.abs(ox) / 26));
          stretched = true;
        }
      }
      if (stretched) {
        applyTransform();
        clearTimeout(resetTimer);
        resetTimer = setTimeout(release, 110);
      }
    }, { passive: true });

    let touchStartY = 0;
    let touchStartX = 0;
    el.addEventListener('touchstart', e => {
      if (e.touches.length !== 1) return;
      touchStartY = e.touches[0].clientY;
      touchStartX = e.touches[0].clientX;
    }, { passive: true });

    el.addEventListener('touchmove', e => {
      if (e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - touchStartY;
      const dx = e.touches[0].clientX - touchStartX;
      const atTop = el.scrollTop <= 0;
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
      const atLeft = el.scrollLeft <= 0;
      const atRight = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;

      let stretched = false;
      if (Math.abs(dy) >= Math.abs(dx)) {
        if ((atTop && dy > 0) || (atBottom && dy < 0)) {
          oy = Math.sign(dy) * Math.min(42, Math.abs(dy) * 0.3);
          stretched = true;
        }
      } else {
        if ((atLeft && dx > 0) || (atRight && dx < 0)) {
          ox = Math.sign(dx) * Math.min(38, Math.abs(dx) * 0.3);
          stretched = true;
        }
      }
      if (stretched) applyTransform();
    }, { passive: true });

    el.addEventListener('touchend', release, { passive: true });
    el.addEventListener('touchcancel', release, { passive: true });
  });
}

function nudgeEdge(el, dir = 'left') {
  if (!el) return;
  const cls = dir === 'right' ? 'edge-nudge-right' : 'edge-nudge-left';
  el.classList.remove('edge-nudge-left', 'edge-nudge-right');
  void el.offsetWidth;
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 320);
}

// ---- SEARCH EXPAND & GLOBAL SEARCH ----
function buildGlobalSearchResults(query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results = [];
  (STATE.assignments || []).forEach(a => {
    if ((a.title || '').toLowerCase().includes(q) || (a.course || '').toLowerCase().includes(q)) {
      results.push({ type: 'Assignment', icon: '📝', title: a.title, sub: a.course || 'No course', view: 'assignments' });
    }
  });
  (STATE.exams || []).forEach(ex => {
    if ((ex.name || '').toLowerCase().includes(q) || (ex.course || '').toLowerCase().includes(q)) {
      results.push({ type: 'Exam', icon: '📋', title: ex.name, sub: `${ex.course || ''} ${ex.date ? '• ' + formatDate(ex.date) : ''}`.trim(), view: 'exams' });
    }
  });
  (STATE.courses || []).forEach(c => {
    if ((c.name || '').toLowerCase().includes(q) || (c.code || '').toLowerCase().includes(q)) {
      results.push({ type: 'Course', icon: '📚', title: c.name, sub: c.code || 'Course', view: 'courses', action: () => openSyllabus(c.id) });
    }
  });
  (STATE.todos || []).forEach(t => {
    if ((t.text || '').toLowerCase().includes(q)) {
      results.push({ type: 'To-Do', icon: '✅', title: t.text, sub: t.done ? 'Completed' : 'Pending', view: 'planner', action: () => document.querySelector('#plannerSubTabs [data-subtab="planner-todo"]')?.click() });
    }
  });
  (STATE.habits || []).forEach(h => {
    if ((h.name || '').toLowerCase().includes(q)) {
      results.push({ type: 'Habit', icon: h.emoji || '🎯', title: h.name, sub: 'Habit Tracker', view: 'habits' });
    }
  });
  (STATE.notes || []).forEach(n => {
    if ((n.title || '').toLowerCase().includes(q) || (n.content || '').toLowerCase().includes(q)) {
      results.push({ type: 'Note', icon: '🗒️', title: n.title || 'Untitled', sub: formatDate(n.date), view: 'notes', action: () => editNote(n.id) });
    }
  });
  (STATE.budget?.expenses || []).forEach(e => {
    if ((e.desc || '').toLowerCase().includes(q) || (e.category || '').toLowerCase().includes(q)) {
      results.push({ type: 'Expense', icon: '💰', title: e.desc, sub: `${getCurrencySymbol()}${e.amount} • ${e.category}`, view: 'budget' });
    }
  });
  Object.keys(STATE.journal || {}).sort((a, b) => b.localeCompare(a)).forEach(ds => {
    const entry = STATE.journal[ds];
    const txt = (typeof entry === 'string' ? entry : entry?.text || '');
    if (txt && (txt.toLowerCase().includes(q) || ds.includes(q))) {
      results.push({ type: 'Journal', icon: '📖', title: ds, sub: txt.trim().slice(0, 60), view: 'journal', action: () => jumpJournalDate(ds) });
    }
  });
  return results.slice(0, 8);
}

function renderSearchPopover(popoverEl, query, onClose) {
  if (!popoverEl) return;
  const q = query.trim();
  if (!q) {
    popoverEl.classList.remove('open');
    popoverEl.innerHTML = '';
    return;
  }
  const items = buildGlobalSearchResults(q);
  if (!items.length) {
    popoverEl.innerHTML = `<div style="padding:14px; text-align:center; font-size:12.5px; color:var(--text-muted);">No matches for "${escHtml(q)}"</div>`;
    popoverEl.classList.add('open');
    return;
  }
  popoverEl._items = items;
  popoverEl.innerHTML = items.map((item, idx) => `
    <button type="button" class="search-result-item" data-sr-idx="${idx}">
      <span style="font-size:16px;">${item.icon}</span>
      <div style="min-width:0; flex:1;">
        <div style="font-size:13px; font-weight:600; color:var(--text-primary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escHtml(item.title)}</div>
        <div style="font-size:11px; color:var(--text-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escHtml(item.sub || '')}</div>
      </div>
      <span class="search-result-badge">${item.type}</span>
    </button>
  `).join('');
  popoverEl.classList.add('open');
  popoverEl.querySelectorAll('.search-result-item').forEach(btn => {
    btn.addEventListener('click', () => {
      const item = items[parseInt(btn.dataset.srIdx, 10)];
      if (!item) return;
      navigate(item.view);
      if (typeof item.action === 'function') setTimeout(item.action, 40);
      if (onClose) onClose();
    });
  });
}

function initSearchExpand() {
  // 1. Topbar Search Expand
  const wrap = document.getElementById('topbarSearchWrap');
  const trigger = document.getElementById('topbarSearchBtn');
  const input = document.getElementById('topbarSearchInput');
  const clearBtn = document.getElementById('topbarSearchClear');
  const popover = document.getElementById('topbarSearchResults');
  const stageBackdrop = document.getElementById('searchStageBackdrop');

  function closeTopbarSearch(clearVal = false) {
    if (clearVal && input) input.value = '';
    if (clearBtn) clearBtn.classList.toggle('visible', !!(input && input.value));
    if (popover) popover.classList.remove('open');
    if (wrap && (!input || !input.value.trim())) {
      wrap.classList.remove('expanded');
      crossfadeIcon(trigger, '🔍');
    }
    document.body.classList.remove('has-search-focus');
  }

  function openTopbarSearch() {
    if (!wrap || !input) return;
    wrap.classList.add('expanded');
    document.body.classList.add('has-search-focus');
    crossfadeIcon(trigger, '🔎');
    setTimeout(() => input.focus(), 40);
    if (input.value.trim()) renderSearchPopover(popover, input.value, () => closeTopbarSearch(true));
  }

  if (trigger && wrap && input) {
    trigger.addEventListener('click', () => {
      if (wrap.classList.contains('expanded') && !input.value.trim()) closeTopbarSearch(true);
      else openTopbarSearch();
    });
    input.addEventListener('focus', () => {
      wrap.classList.add('expanded');
      document.body.classList.add('has-search-focus');
      if (input.value.trim()) renderSearchPopover(popover, input.value, () => closeTopbarSearch(true));
    });
    input.addEventListener('input', () => {
      if (clearBtn) clearBtn.classList.toggle('visible', !!input.value);
      renderSearchPopover(popover, input.value, () => closeTopbarSearch(true));
    });
    clearBtn?.addEventListener('click', () => {
      closeTopbarSearch(true);
      input.focus();
    });
    stageBackdrop?.addEventListener('click', () => closeTopbarSearch(false));
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openTopbarSearch();
      } else if (e.key === 'Escape' && document.body.classList.contains('has-search-focus')) {
        closeTopbarSearch(false);
        input.blur();
      }
    });
  }

  // 2. Sidebar Search Expand
  const sbBox = document.getElementById('sidebarSearchBox');
  const sbInput = document.getElementById('searchInput');
  const sbClear = document.getElementById('sidebarSearchClear');
  const sbPopover = document.getElementById('sidebarSearchResults');
  if (sbBox && sbInput) {
    const syncSb = () => {
      const q = sbInput.value.trim().toLowerCase();
      sbClear?.classList.toggle('visible', !!sbInput.value);
      document.querySelectorAll('.sidebar-nav .nav-item').forEach(item => {
        const match = !q || item.textContent.toLowerCase().includes(q);
        item.style.opacity = match ? '1' : '0.35';
      });
      renderSearchPopover(sbPopover, sbInput.value, () => {
        sbInput.value = '';
        syncSb();
        sbBox.classList.remove('expanded');
      });
    };
    sbInput.addEventListener('focus', () => sbBox.classList.add('expanded'));
    sbInput.addEventListener('blur', () => {
      setTimeout(() => {
        if (!sbBox.contains(document.activeElement) && !sbInput.value.trim()) {
          sbBox.classList.remove('expanded');
          sbPopover?.classList.remove('open');
        }
      }, 150);
    });
    sbInput.addEventListener('input', syncSb);
    sbClear?.addEventListener('click', () => {
      sbInput.value = '';
      syncSb();
      sbInput.focus();
    });
  }

  // 3. Notes & Photos Search Expand
  [
    ['notesSearchBox', 'notesSearch', 'notesSearchClear', (v) => renderNotes(v)],
    ['photosSearchBox', 'photosSearch', 'photosSearchClear', (v) => renderPhotos(v)]
  ].forEach(([boxId, inpId, clrId, onChange]) => {
    const box = document.getElementById(boxId);
    const inp = document.getElementById(inpId);
    const clr = document.getElementById(clrId);
    if (!box || !inp) return;
    const syncBox = () => {
      box.classList.toggle('has-query', !!inp.value.trim());
      clr?.classList.toggle('visible', !!inp.value);
    };
    inp.addEventListener('input', () => { syncBox(); onChange(inp.value); });
    clr?.addEventListener('click', () => {
      inp.value = '';
      syncBox();
      onChange('');
      inp.focus();
    });
  });
}

// ==================== TOAST ====================
function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.className = `toast ${type} show`;
  pulseConfirm(t);
  clearTimeout(t._hideTimer);
  t._hideTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

// ==================== DATE UTILS ====================
function localDateStr(dateObj = new Date()) {
  const tz = STATE.timezone || 'Asia/Kolkata';
  return dateObj.toLocaleDateString('en-CA', { timeZone: tz });
}
function today() {
  return localDateStr(new Date());
}
function addDaysToDateStr(dateStr, deltaDays) {
  const dt = new Date(dateStr + 'T12:00:00');
  dt.setDate(dt.getDate() + deltaDays);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
function formatDate(d) {
  if (!d) return '';
  const dt = new Date(d + 'T00:00:00');
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
function daysUntil(d) {
  if (!d) return null;
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const target = new Date(d + 'T00:00:00');
  return Math.round((target - now) / 86400000);
}
function getCurrencySymbol() { return (STATE.currency && STATE.currency.symbol) || '₹'; }
function getWeekDates(offset = 0) {
  const now = new Date(today() + 'T12:00:00');
  const day = now.getDay();
  const mon = new Date(now);
  mon.setDate(now.getDate() - ((day === 0 ? 7 : day) - 1) + offset * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mon); d.setDate(mon.getDate() + i);
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  });
}
function getMonthDays(offset = 0) {
  const now = new Date(today() + 'T12:00:00');
  const d = new Date(now.getFullYear(), now.getMonth() + offset, 1, 12);
  const days = [];
  const targetMonth = d.getMonth();
  while (d.getMonth() === targetMonth) {
    const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
    days.push(`${y}-${m}-${dd}`);
    d.setDate(d.getDate() + 1);
  }
  return days;
}
function monthLabel(offset) {
  const d = new Date(); d.setMonth(d.getMonth() + offset);
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}
function dayOfWeek(dateStr) {
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(dateStr + 'T00:00:00').getDay()];
}

// ==================== SEMESTER PROGRESS ====================
function calcSemesterProgress() {
  const { startDate, endDate } = STATE.semester;
  if (!startDate || !endDate) return null;
  const start = new Date(startDate + 'T00:00:00');
  const end = new Date(endDate + 'T00:00:00');
  const now = new Date(); now.setHours(0, 0, 0, 0);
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
      <input class="form-input" id="f_semName" placeholder="e.g. Semester 1 2025-26" value="${escHtml(STATE.semester.name || '')}"/>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label">Internal Marks</label>
        <input class="form-input" id="f_semInt" placeholder="e.g. 85%" value="${escHtml(STATE.semester.marksLastInternals || '')}"/>
      </div>
      <div class="form-group">
        <label class="form-label">End Sem / Grade</label>
        <input class="form-input" id="f_semEndM" placeholder="e.g. 9.2 SGPA" value="${escHtml(STATE.semester.marksLastSemester || '')}"/>
      </div>
    </div>
    <div class="form-row">
      <div class="form-group">
        <label class="form-label">Start Date</label>
        <input class="form-input" type="date" id="f_semStart" value="${STATE.semester.startDate || ''}"/>
      </div>
      <div class="form-group">
        <label class="form-label">End Date</label>
        <input class="form-input" type="date" id="f_semEnd" value="${STATE.semester.endDate || ''}"/>
      </div>
    </div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveSemesterSettings(this)">Save</button>
    </div>
  `);
}
function saveSemesterSettings(btn = null) {
  const apply = () => {
    STATE.semester.name = document.getElementById('f_semName')?.value?.trim() || 'Semester';
    STATE.semester.startDate = document.getElementById('f_semStart')?.value || '';
    STATE.semester.endDate = document.getElementById('f_semEnd')?.value || '';
    STATE.semester.marksLastInternals = document.getElementById('f_semInt')?.value || '';
    STATE.semester.marksLastSemester = document.getElementById('f_semEndM')?.value || '';
    save(); closeModal(); updateSemesterUI();
    if (STATE.currentView === 'stats') renderStats();
    showToast('Semester settings saved!', 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Saved').then(apply);
  else apply();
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
    dashboard: '🏠 Dashboard', assignments: '📝 Assignments', exams: '📋 Exams',
    courses: '📚 Courses', planner: '🗓️ Daily Planner', journal: '📖 Journal', habits: '🎯 Habit Tracker',
    workout: '💪 Workout Lab', stats: '📊 Stats & Progress', budget: '💰 Budget Tracker', notes: '🗒️ Notes',
    completed: '✅ Completed',
  };
  document.getElementById('topbarBreadcrumb').textContent = labels[view] || view;

  // Auto-close sidebar on mobile
  if (window.innerWidth <= 768) {
    document.getElementById('sidebar')?.classList.remove('mobile-open');
    document.getElementById('sidebarOverlay')?.classList.remove('show');
  }

  renderView(view);
  requestAnimationFrame(() => {
    refreshAllPillGliders();
    initRubberBandScroll();
  });
}

function renderView(view) {
  switch (view) {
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
    case 'journal': renderJournal(); break;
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
  const futureExams = STATE.exams.filter(e => daysUntil(e.date) >= 0).sort((a, b) => new Date(a.date) - new Date(b.date));
  const nextExamBanner = document.getElementById('nextExamBanner');
  if (futureExams.length > 0) {
    const nextExam = futureExams[0];
    const typeLabel = nextExam.type === 'external' ? '🔴 External' : nextExam.type === 'practical' ? '🧪 Practical' : '🟠 Internal';
    document.getElementById('nextExamName').textContent = `${nextExam.name || 'Exam'}`;
    document.getElementById('nextExamType').textContent = typeLabel;
    document.getElementById('nextExamDays').textContent = daysUntil(nextExam.date);
    const isNew = (STATE.siteTheme || 'new') === 'new';
    const gradients = isNew ? {
      external: 'linear-gradient(135deg, #1E1C1A 0%, #111111 100%)',
      internal: 'linear-gradient(135deg, #2B2824 0%, #181614 100%)',
      practical: 'linear-gradient(135deg, #23211E 0%, #111111 100%)'
    } : {
      external: 'linear-gradient(135deg, var(--danger) 0%, #ff4d4d 100%)',
      internal: 'linear-gradient(135deg, var(--warning) 0%, #ffb74d 100%)',
      practical: 'linear-gradient(135deg, var(--accent) 0%, #64b5f6 100%)'
    };
    nextExamBanner.style.background = gradients[nextExam.type] || gradients.internal;
    nextExamBanner.style.borderLeft = isNew ? '4px solid #D9541E' : 'none';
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
    const visibleTiles = [...STATE.dashboardTiles].filter(t => t.visible).sort((a, b) => a.order - b.order);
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
      qEl.innerHTML = `<div class="skeleton-line"></div><div class="skeleton-line short"></div>`;
      fetch('https://api.quotable.io/random')
        .then(res => res.json())
        .then(data => {
          const quoteObj = Array.isArray(data) ? data[0] : data;
          const text = `“${quoteObj.content}” – ${quoteObj.author}`;
          qEl.textContent = text;
          qEl.classList.add('skeleton-handoff-in');
          localStorage.setItem('dailyQuoteDate', td);
          localStorage.setItem('dailyQuoteText', text);
        })
        .catch(() => {
          const fallback = "“Push yourself, because no one else is going to do it for you.”";
          qEl.textContent = fallback;
          qEl.classList.add('skeleton-handoff-in');
        });
    }
  }

  // Deadlines
  const dlList = document.getElementById('deadlineList');
  const upcoming = STATE.assignments.filter(a => a.status !== 'done' && a.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 5);
  if (dlList) {
    const upcoming = STATE.assignments.filter(a => a.status !== 'done' && a.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 5);
    dlList.innerHTML = upcoming.length === 0
      ? `<div class="empty-state"><span>📭</span><p>No upcoming deadlines.</p></div>`
      : upcoming.map(a => {
        const days = daysUntil(a.dueDate);
        const color = getCourseColor(a.course);
        const daysLabel = days === null ? '' : days < 0 ? `${Math.abs(days)}d overdue` : days === 0 ? 'Due today' : `${days}d left`;
        const cls = days !== null && days <= 2 ? 'overdue' : '';
        return `<div class="deadline-item"><div class="deadline-dot" style="background:${color}"></div><div class="dl-info"><div class="dl-title">${escHtml(a.title)}</div><div class="dl-course">${escHtml(a.course || 'No course')}</div></div><div class="dl-date ${cls}">${daysLabel}</div></div>`;
      }).join('');
  }

  // Exam countdown
  const ecList = document.getElementById('examCountdownList');
  if (ecList) {
    const upExams = STATE.exams.filter(e => daysUntil(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
    ecList.innerHTML = upExams.length === 0
      ? `<div class="empty-state"><span>📭</span><p>No exams scheduled.</p></div>`
      : upExams.map(e => {
        const days = daysUntil(e.date);
        return `<div class="exam-item"><div class="exam-info"><div class="exam-name">${escHtml(e.name)}</div><div class="exam-course">${escHtml(e.course || '')}</div></div><div class="exam-countdown ${days <= 3 ? 'soon' : ''}">${days === 0 ? 'Today!' : days + 'd'}</div></div>`;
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
          <div class="exercise-done-check" onclick="toggleTodo('${t.id}', this)"><span class="icon-glyph"></span></div>
        </div>
      `).join('');
    }
  }

  // Workout today
  const dws = document.getElementById('dashWorkoutSummary');
  if (dws) {
    const gymToday = STATE.workout.gymLogs.filter(g => g.date === td);
    const badToday = STATE.workout.badmintonLogs.filter(b => b.date === td);
    const liftsToday = (STATE.workout.liftLogs || []).filter(l => l.date === td);
    if (gymToday.length === 0 && badToday.length === 0 && liftsToday.length === 0) {
      dws.innerHTML = `<div class="empty-state"><span>🏋️</span><p>No workout logged today.</p></div>`;
    } else {
      const items = [];
      liftsToday.forEach(l => items.push(`<div class="deadline-item"><div class="deadline-dot" style="background:var(--accent)"></div><div class="dl-info"><div class="dl-title">🏋️ ${escHtml(l.exerciseName)}</div><div class="dl-course">${l.sets?.length || 0} sets • ${escHtml(l.splitDay || 'Strength')}</div></div><div class="dl-date">${l.volume || 0} ${l.unit || 'kg'}</div></div>`));
      gymToday.forEach(g => items.push(`<div class="deadline-item"><div class="deadline-dot" style="background:#4a90e2"></div><div class="dl-info"><div class="dl-title">🏋️ Gym Session</div><div class="dl-course">${g.exercises?.length || 0} exercises</div></div><div class="dl-date">${g.duration || '?'} min</div></div>`));
      badToday.forEach(b => items.push(`<div class="deadline-item"><div class="deadline-dot" style="background:#4caf7d"></div><div class="dl-info"><div class="dl-title">🏸 Badminton</div><div class="dl-course">${b.partner ? `vs ${escHtml(b.partner)}` : ''}</div></div><div class="dl-date">${b.duration || '?'} min</div></div>`));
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
        return `<div class="habit-mini-item"><span style="font-size:18px">${h.emoji || '✅'}</span><span class="habit-mini-name">${escHtml(h.name)}</span><div class="habit-mini-check ${cls}" onclick="toggleHabitLog('${h.id}','${td}', this)"><span class="icon-glyph">${icon}</span></div></div>`;
      }).join('');
  }

  // Quick note
  const qn = document.getElementById('quickNote');
  if (qn) qn.value = localStorage.getItem('quickNote') || '';

  // Budget
  const dashBudgetRemaining = document.getElementById('dashBudgetRemaining');
  if (dashBudgetRemaining) {
    const currentMonth = window.currentBudgetMonth || today().substring(0, 7);
    const expenses = (STATE.budget.expenses || []).filter(e => e.date && e.date.substring(0, 7) === currentMonth);
    const total = expenses.reduce((s, e) => s + parseFloat(e.amount || 0), 0);
    const limit = typeof getMonthBudgetLimit === 'function' ? getMonthBudgetLimit(currentMonth) : parseFloat(STATE.budget.limit || 0);
    const remaining = limit - total;
    const pct = limit > 0 ? Math.min(100, Math.round(total / limit * 100)) : 0;
    dashBudgetRemaining.textContent = `${getCurrencySymbol()}${remaining.toFixed(2)}`;
    dashBudgetRemaining.className = `budget-value ${remaining >= 0 ? 'green' : 'red'}`;
    document.getElementById('dashBudgetFill').style.width = `${pct}%`;
    document.getElementById('dashBudgetPct').textContent = `${pct}% used`;
  }
}

// ==================== GAMIFIED HABIT TRACKER (Habi.app 3 Menus + RPG + Leaderboard) ====================
const HABIT_REWARD_CATALOG = [
  // Medals (at Level / Check milestones)
  { id: 'medal_1',  category: 'medal', label: 'First Spark Medal',     icon: '🎖️', reqChecks: 1,   bonusXp: 10, desc: 'Complete your 1st habit check-in' },
  { id: 'medal_2',  category: 'medal', label: 'Bronze Focus Medal',    icon: '🥉', reqLevel: 2,    bonusXp: 0,  desc: 'Reach Habit Level 2' },
  { id: 'medal_4',  category: 'medal', label: 'Silver Rhythm Medal',   icon: '🥈', reqLevel: 4,    bonusXp: 0,  desc: 'Reach Habit Level 4' },
  { id: 'medal_6',  category: 'medal', label: 'Gold Discipline Medal', icon: '🥇', reqLevel: 6,    bonusXp: 0,  desc: 'Reach Habit Level 6' },
  { id: 'medal_8',  category: 'medal', label: 'Platinum Grind Medal',  icon: '🏅', reqLevel: 8,    bonusXp: 0,  desc: 'Reach Habit Level 8' },
  { id: 'medal_10', category: 'medal', label: 'Veteran Crest Medal',   icon: '🛡️', reqLevel: 10,   bonusXp: 0,  desc: 'Reach Habit Level 10' },
  { id: 'medal_15', category: 'medal', label: 'Grandmaster Laurel',    icon: '👑', reqLevel: 15,   bonusXp: 0,  desc: 'Reach Habit Level 15' },
  { id: 'medal_20', category: 'medal', label: 'Mythic Diamond Medal',  icon: '💠', reqLevel: 20,   bonusXp: 0,  desc: 'Reach Habit Level 20' },

  // Coffee Rewards (Espresso, Latte, etc. across levels)
  { id: 'coffee_1',  category: 'coffee', label: 'Espresso Shot',     icon: '☕', reqChecks: 1, bonusXp: 0, desc: 'Starter brew — unlock on 1st check-in' },
  { id: 'coffee_2',  category: 'coffee', label: 'Americano',         icon: '☕', reqLevel: 2,  bonusXp: 0, desc: 'Level 2 reward brew' },
  { id: 'coffee_3',  category: 'coffee', label: 'Caramel Macchiato', icon: '🥛', reqLevel: 3,  bonusXp: 0, desc: 'Level 3 reward brew' },
  { id: 'coffee_5',  category: 'coffee', label: 'Velvet Cappuccino', icon: '☕', reqLevel: 5,  bonusXp: 0, desc: 'Level 5 reward brew' },
  { id: 'coffee_7',  category: 'coffee', label: 'Vanilla Latte',     icon: '🥛', reqLevel: 7,  bonusXp: 0, desc: 'Level 7 reward brew' },
  { id: 'coffee_9',  category: 'coffee', label: 'Iced Cold Brew',    icon: '🧊', reqLevel: 9,  bonusXp: 0, desc: 'Level 9 reward brew' },
  { id: 'coffee_12', category: 'coffee', label: 'Mocha Reserve',     icon: '🍫', reqLevel: 12, bonusXp: 0, desc: 'Level 12 reward brew' },
  { id: 'coffee_16', category: 'coffee', label: 'Barista Flat White',icon: '🍵', reqLevel: 16, bonusXp: 0, desc: 'Level 16 master brew' },

  // Streak Milestones
  { id: 'streak_3',   category: 'streak', label: '3-Day Spark',     icon: '🌱', reqStreak: 3,   bonusXp: 25,  desc: '3-day consecutive streak' },
  { id: 'streak_7',   category: 'streak', label: '7-Day Flame',     icon: '🔥', reqStreak: 7,   bonusXp: 55,  desc: '7-day consecutive streak' },
  { id: 'streak_14',  category: 'streak', label: '14-Day Momentum', icon: '⚡', reqStreak: 14,  bonusXp: 95,  desc: '14-day consecutive streak' },
  { id: 'streak_30',  category: 'streak', label: '30-Day Iron Will',icon: '💎', reqStreak: 30,  bonusXp: 180, desc: '30-day consecutive streak' },
  { id: 'streak_60',  category: 'streak', label: '60-Day Titan',    icon: '⚔️', reqStreak: 60,  bonusXp: 320, desc: '60-day consecutive streak' },
  { id: 'streak_100', category: 'streak', label: '100-Day Legend',  icon: '🏆', reqStreak: 100, bonusXp: 600, desc: '100-day consecutive streak' },
];

function getHabitLevelGoal(level) {
  const g = STATE.habitGamification;
  if (!g.levelGoals) g.levelGoals = {};
  if (!g.levelGoals[level]) {
    const base = 100 * Math.pow(1.38, level - 1);
    const jitter = 0.85 + Math.random() * 0.35;
    g.levelGoals[level] = Math.max(80, Math.round(base * jitter));
  }
  return g.levelGoals[level];
}

function getHabitRankTitle(level) {
  if (level >= 25) return 'Mythic Architect';
  if (level >= 15) return 'Grandmaster';
  if (level >= 10) return 'Consistency Veteran';
  if (level >= 6) return 'Habit Forge';
  if (level >= 3) return 'Momentum Builder';
  return 'Apprentice';
}

function calculateLongestHabitStreak(habitId) {
  if (!STATE.habitLogs) return 0;
  const prefix = `${habitId}_`;
  const dates = Object.keys(STATE.habitLogs)
    .filter(k => k.startsWith(prefix) && (STATE.habitLogs[k] === 'done' || STATE.habitLogs[k] === true))
    .map(k => k.slice(prefix.length))
    .filter(ds => /^\d{4}-\d{2}-\d{2}$/.test(ds))
    .sort();
  if (!dates.length) return 0;
  let maxRun = 1;
  let curRun = 1;
  for (let i = 1; i < dates.length; i++) {
    if (addDaysToDateStr(dates[i - 1], 1) === dates[i]) {
      curRun++;
      if (curRun > maxRun) maxRun = curRun;
    } else if (dates[i] !== dates[i - 1]) {
      curRun = 1;
    }
  }
  return maxRun;
}

function getOverallTopStreak() {
  return (STATE.habits || []).reduce((m, h) => {
    return Math.max(m, calculateHabitStreak(h.id), calculateLongestHabitStreak(h.id));
  }, 0);
}

function syncHabitRewards() {
  if (!STATE.habitGamification) {
    STATE.habitGamification = { xp: 0, level: 1, levelGoals: { 1: 100 }, rewardedKeys: {}, rewardsUnlocked: [], totalChecks: 0, featuredRewardId: '' };
  }
  const g = STATE.habitGamification;
  if (!g.rewardsUnlocked) g.rewardsUnlocked = [];
  const totalDoneLogs = Object.values(STATE.habitLogs || {}).filter(v => v === 'done' || v === true).length;
  const effectiveChecks = Math.max(g.totalChecks || 0, totalDoneLogs);
  if (effectiveChecks > (g.totalChecks || 0)) g.totalChecks = effectiveChecks;

  const topStreak = getOverallTopStreak();
  const newlyUnlocked = [];
  let leveledUp = false;

  const checkPass = () => {
    let changed = false;
    HABIT_REWARD_CATALOG.forEach(r => {
      if (g.rewardsUnlocked.includes(r.id)) return;
      const hitStreak = r.reqStreak && topStreak >= r.reqStreak;
      const hitLevel = r.reqLevel && (g.level || 1) >= r.reqLevel;
      const hitChecks = r.reqChecks && effectiveChecks >= r.reqChecks;
      if (hitStreak || hitLevel || hitChecks) {
        g.rewardsUnlocked.push(r.id);
        if (r.bonusXp) g.xp = (g.xp || 0) + r.bonusXp;
        newlyUnlocked.push(r);
        changed = true;
      }
    });
    while ((g.xp || 0) >= getHabitLevelGoal(g.level || 1)) {
      g.xp -= getHabitLevelGoal(g.level || 1);
      g.level = (g.level || 1) + 1;
      leveledUp = true;
      changed = true;
    }
    return changed;
  };

  while (checkPass()) {}
  return { newlyUnlocked, leveledUp };
}

function awardHabitXp(hid, date) {
  const g = STATE.habitGamification;
  const key = `${hid}_${date}`;
  if (g.rewardedKeys[key]) {
    const syncRes = syncHabitRewards();
    return { gained: 0, leveledUp: syncRes.leveledUp, unlocked: syncRes.newlyUnlocked };
  }

  g.rewardedKeys[key] = true;
  g.totalChecks = (g.totalChecks || 0) + 1;

  // Random EXP daily, decreasing after each level so leveling gets progressively tougher
  const rawRoll = 18 + Math.random() * 20; // 18..38 base roll
  const levelDecay = 1 + ((g.level || 1) - 1) * 0.28;
  const streak = Math.max(calculateHabitStreak(hid), calculateLongestHabitStreak(hid));
  const streakMult = 1 + Math.min(0.45, streak * 0.03);
  const gained = Math.max(4, Math.round((rawRoll / levelDecay) * streakMult));

  g.xp = (g.xp || 0) + gained;
  let leveledUp = false;
  while (g.xp >= getHabitLevelGoal(g.level || 1)) {
    g.xp -= getHabitLevelGoal(g.level || 1);
    g.level = (g.level || 1) + 1;
    leveledUp = true;
  }

  const syncRes = syncHabitRewards();
  return {
    gained,
    leveledUp: leveledUp || syncRes.leveledUp,
    unlocked: syncRes.newlyUnlocked,
  };
}

function toggleHabitLog(hid, date, el = null) {
  const key = `${hid}_${date}`;
  const current = STATE.habitLogs[key];
  let xpNotice = '';
  if (!current || current === false) {
    STATE.habitLogs[key] = 'done';
    const res = awardHabitXp(hid, date);
    if (res.leveledUp && res.unlocked.length) {
      xpNotice = `🎉 LEVEL ${STATE.habitGamification.level}! Unlocked ${res.unlocked[0].icon} ${res.unlocked[0].label}${res.gained ? ` (+${res.gained} EXP)` : ''}`;
    } else if (res.leveledUp) {
      xpNotice = `🎉 LEVEL UP! Now Level ${STATE.habitGamification.level} (+${res.gained} EXP)`;
    } else if (res.unlocked.length) {
      xpNotice = `🏅 Unlocked ${res.unlocked[0].icon} "${res.unlocked[0].label}"${res.gained ? ` (+${res.gained} EXP)` : ''}`;
    } else if (res.gained > 0) {
      xpNotice = `+${res.gained} EXP`;
    }
  } else if (current === 'done' || current === true) {
    STATE.habitLogs[key] = 'skipped';
  } else {
    STATE.habitLogs[key] = false;
  }
  if (el) {
    toggleSquash(el);
    pulseConfirm(el);
  }
  save();
  if (xpNotice) showToast(xpNotice, 'success');
  if (STATE.currentView === 'dashboard') renderDashboard();
  if (STATE.currentView === 'habits') renderHabits();
  requestAnimationFrame(() => {
    const updated = document.querySelector(`[onclick*="toggleHabitLog('${hid}','${date}'"]`) || document.querySelector(`[onclick*="toggleHabitLog('${hid}', '${date}'"]`);
    if (updated) {
      toggleSquash(updated);
      pulseConfirm(updated);
      const glyph = updated.querySelector('.icon-glyph');
      if (glyph) glyph.classList.add('icon-blur-crossfade');
    }
  });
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
    rows = rows.sort((a, b) => (!a.dueDate ? 1 : !b.dueDate ? -1 : a.dueDate.localeCompare(b.dueDate)));
  }

  const tbody = document.getElementById('assignmentTbody');
  if (!rows.length) { tbody.innerHTML = `<tr class="empty-row"><td colspan="6"><div class="empty-state"><span>📭</span><p>No assignments found.</p></div></td></tr>`; return; }
  tbody.innerHTML = rows.map(a => {
    const pc = { 'high': 'tag-high', 'medium': 'tag-medium', 'low': 'tag-low' }[a.priority] || 'tag-low';
    const color = getCourseColor(a.course);

    if (assignmentFilter === 'done') {
      const completedDate = a.completedAt ? formatDate(a.completedAt.split('T')[0]) : '—';
      return `<tr>
        <td><span style="display:flex;align-items:center;gap:8px"><span class="color-dot" style="background:${color}"></span>${escHtml(a.title)}</span></td>
        <td>${escHtml(a.course || '—')}</td>
        <td>${a.dueDate ? formatDate(a.dueDate) : '—'}</td>
        <td><span class="tag ${pc}">${capitalize(a.priority || 'low')}</span></td>
        <td><span class="tag tag-done">✅ ${completedDate}</span></td>
        <td><div class="table-actions">
          <button class="icon-btn" onclick="restoreAssignment('${a.id}')" title="Restore">♻️</button>
          <button class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deleteCompletedAssignment', a.id)}>🗑️</button>
        </div></td>
      </tr>`;
    } else {
      const days = daysUntil(a.dueDate);
      const dueTxt = a.dueDate ? formatDate(a.dueDate) : '—';
      const extra = days !== null ? (days < 0 ? `<span class="overdue">(${Math.abs(days)}d ago)</span>` : days === 0 ? '<span style="color:var(--orange)">(today)</span>' : '') : '';
      const hasNotes = !!(a.notes && a.notes.trim());
      const noteToggle = hasNotes ? `<button type="button" class="icon-btn" style="width:28px;height:28px;min-width:28px;min-height:28px;font-size:12px;" onclick="toggleExpandPanel('assignNote_${a.id}', this)" title="Expand notes">📝 ▾</button>` : '';
      const noteRow = hasNotes ? `<tr class="inline-expand-row"><td colspan="6"><div class="expand-collapse" id="assignNote_${a.id}"><div class="expand-collapse-inner"><div class="inline-note-box"><strong>Notes:</strong> ${escHtml(a.notes)}</div></div></div></td></tr>` : '';
      return `<tr><td><span style="display:flex;align-items:center;gap:8px"><span class="color-dot" style="background:${color}"></span><span>${escHtml(a.title)}</span>${noteToggle}</span></td><td>${escHtml(a.course || '—')}</td><td>${dueTxt} ${extra}</td><td><span class="tag ${pc}">${capitalize(a.priority || 'low')}</span></td><td><select class="filter-select" style="padding:2px 6px;font-size:11px;" onchange="changeAssignmentStatus('${a.id}',this.value)"><option value="not-started" ${a.status === 'not-started' ? 'selected' : ''}>Not Started</option><option value="in-progress" ${a.status === 'in-progress' ? 'selected' : ''}>In Progress</option><option value="done" ${a.status === 'done' ? 'selected' : ''}>Done</option></select></td><td><div class="table-actions"><button class="icon-btn" onclick="editAssignment('${a.id}')">✏️</button><button class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deleteAssignment', a.id)}>🗑️</button></div></td></tr>${noteRow}`;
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
      a.status = status; save(); renderDashboard(); renderAssignments(); showToast('Status updated', 'success');
    }
  }
}
function deleteAssignment(id) {
  STATE.assignments = STATE.assignments.filter(a => a.id !== id);
  save(); renderDashboard(); renderAssignments(); showToast('Deleted', 'info');
}
function editAssignment(id) {
  const a = STATE.assignments.find(x => x.id === id);
  openModal('Edit Assignment', buildAssignmentForm(a), () => saveAssignment(id));
}
function buildAssignmentForm(a = {}) {
  const co = STATE.courses.map(c => `<option value="${escHtml(c.name)}" ${a.course === c.name ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('');
  return `<div class="form-group"><label class="form-label">Title *</label><input class="form-input" id="f_title" value="${escHtml(a.title || '')}" placeholder="Assignment title"/></div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Course</label><select class="form-select" id="f_course"><option value="">No course</option>${co}</select></div>
      <div class="form-group"><label class="form-label">Due Date</label><input class="form-input" type="date" id="f_due" value="${a.dueDate || ''}"/></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Priority</label><select class="form-select" id="f_priority"><option value="low" ${a.priority === 'low' ? 'selected' : ''}>Low</option><option value="medium" ${a.priority === 'medium' ? 'selected' : ''}>Medium</option><option value="high" ${a.priority === 'high' ? 'selected' : ''}>High</option></select></div>
      <div class="form-group"><label class="form-label">Status</label><select class="form-select" id="f_status"><option value="not-started" ${a.status === 'not-started' ? 'selected' : ''}>Not Started</option><option value="in-progress" ${a.status === 'in-progress' ? 'selected' : ''}>In Progress</option><option value="done" ${a.status === 'done' ? 'selected' : ''}>Done</option></select></div>
    </div>
    <div class="form-group"><label class="form-label">Notes</label><textarea class="form-textarea" id="f_notes">${escHtml(a.notes || '')}</textarea></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveAssignment('${a.id || ''}', this)">Save</button></div>`;
}
function saveAssignment(id = '', btn = null) {
  const title = document.getElementById('f_title')?.value?.trim();
  if (!title) { showToast('Title required', 'error'); return; }
  const data = { id: id || genId(), title, course: document.getElementById('f_course')?.value || '', dueDate: document.getElementById('f_due')?.value || '', priority: document.getElementById('f_priority')?.value || 'low', status: document.getElementById('f_status')?.value || 'not-started', notes: document.getElementById('f_notes')?.value || '' };
  const finish = () => {
    if (data.status === 'done') {
      if (!STATE.completedAssignments) STATE.completedAssignments = [];
      data.completedAt = new Date().toISOString();
      STATE.completedAssignments.push(data);
      if (id) STATE.assignments = STATE.assignments.filter(a => a.id !== id);
      save(); closeModal(); renderDashboard(); renderAssignments();
      showToast('Assignment completed & archived! 🎉', 'success');
    } else {
      if (id) { const idx = STATE.assignments.findIndex(a => a.id === id); if (idx >= 0) STATE.assignments[idx] = data; } else STATE.assignments.push(data);
      save(); closeModal(); renderDashboard(); renderAssignments(); showToast(id ? 'Updated!' : 'Added!', 'success');
    }
  };
  if (btn) runButtonProgress(btn, 180, '✓ Saved').then(finish);
  else finish();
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
      if (!list.length) { grid.innerHTML = `<div class="empty-state full-empty"><span>📭</span><p>${emptyMsg}</p></div>`; return; }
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
            <button class="btn btn-sm btn-danger hold-delete-btn" ${holdDeleteAttrs('deleteCompletedExam', e.id)}>🗑️ Delete</button>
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
  if (examFilter === 'upcoming') exams = exams.filter(e => daysUntil(e.date) >= 0);
  if (examFilter === 'passed') exams = exams.filter(e => daysUntil(e.date) < 0);
  exams = exams.sort((a, b) => a.date.localeCompare(b.date));

  const externals = exams.filter(e => e.type === 'external');
  const practicals = exams.filter(e => e.type === 'practical');
  const internals = exams.filter(e => e.type !== 'external' && e.type !== 'practical'); // Default to internal if unset

  const renderList = (list, grid, emptyMsg) => {
    if (!grid) return;
    if (!list.length) { grid.innerHTML = `<div class="empty-state full-empty"><span>📭</span><p>${emptyMsg}</p></div>`; return; }
    grid.innerHTML = list.map(e => {
      const days = daysUntil(e.date);
      const cc = days != null ? (days <= 1 ? 'urgent' : days <= 5 ? 'soon' : '') : '';
      const cl = days === null ? '' : days < 0 ? 'Passed' : days === 0 ? 'Today!' : String(days);
      const sl = days > 0 ? 'days to go' : '';
      const completeBtn = days !== null && days <= 0 ? `<button class="btn btn-sm btn-success" onclick="openExamCompletionPopup('${e.id}')">✅ Complete</button>` : '';
      return `<div class="exam-card"><div class="exam-card-header"><div><div class="exam-card-name">${escHtml(e.name)}</div><div class="exam-card-course">${escHtml(e.course || '—')}</div></div></div><div><div class="exam-card-countdown ${cc}">${cl}</div><div class="exam-card-countdown-label">${sl}</div><div class="exam-card-date">📅 ${formatDate(e.date)}${e.time ? ` at ${e.time}` : ''}</div>${e.location ? `<div class="exam-card-date">📍 ${escHtml(e.location)}</div>` : ''}</div><div class="exam-card-actions">${completeBtn}<button class="btn btn-sm btn-outline" onclick="editExam('${e.id}')">✏️ Edit</button><button class="btn btn-sm btn-danger hold-delete-btn" ${holdDeleteAttrs('deleteExam', e.id)}>🗑️ Delete</button></div></div>`;
    }).join('');
  };

  renderList(externals, externalGrid, 'No external exams.');
  renderList(internals, internalGrid, 'No internal exams.');
  renderList(practicals, practicalGrid, 'No practical exams.');
}
function deleteExam(id) { STATE.exams = STATE.exams.filter(e => e.id !== id); save(); renderDashboard(); renderExams(); showToast('Deleted', 'info'); }
function editExam(id) { const e = STATE.exams.find(x => x.id === id); openModal('Edit Exam', buildExamForm(e), () => saveExam(id)); }

// Exam Completion Popup — notes about how the exam went + improvement areas
function openExamCompletionPopup(id) {
  const exam = STATE.exams.find(e => e.id === id);
  if (!exam) return;
  const typeEmoji = exam.type === 'external' ? '🔴' : exam.type === 'practical' ? '🧪' : '🟠';
  openModal('✅ Exam Completed!', `
    <div style="text-align:center; margin-bottom:20px;">
      <div style="font-size:48px; margin-bottom:8px;">🎉</div>
      <div style="font-size:18px; font-weight:600; color:var(--text-primary);">${escHtml(exam.name)}</div>
      <div style="font-size:13px; color:var(--text-muted); margin-top:4px;">${typeEmoji} ${capitalize(exam.type || 'internal')} • ${escHtml(exam.course || 'No course')} • ${formatDate(exam.date)}</div>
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
      <button class="btn btn-primary" onclick="completeExam('${exam.id}', this)">Save & Complete</button>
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

function completeExam(id, btn = null) {
  const exam = STATE.exams.find(e => e.id === id);
  if (!exam) return;
  const review = document.getElementById('f_examReview')?.value?.trim() || '';
  const improvement = document.getElementById('f_examImprovement')?.value?.trim() || '';
  const rating = window._examRating || 0;
  const finish = () => {
    if (!STATE.completedExams) STATE.completedExams = [];
    STATE.completedExams.push({
      ...exam,
      completedAt: new Date().toISOString(),
      review,
      improvement,
      rating
    });
    STATE.exams = STATE.exams.filter(e => e.id !== id);
    window._examRating = 0;
    save(); closeModal(); renderDashboard(); renderExams();
    showToast(`${exam.name} completed & archived! 🎉`, 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Completed').then(finish);
  else finish();
}

function buildExamForm(e = {}) {
  const co = STATE.courses.map(c => `<option value="${escHtml(c.name)}" ${e.course === c.name ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('');
  return `<div class="form-row"><div class="form-group"><label class="form-label">Exam Name *</label><input class="form-input" id="f_name" value="${escHtml(e.name || '')}"/></div>
    <div class="form-group"><label class="form-label">Exam Type</label><select class="form-select" id="f_type"><option value="internal" ${e.type === 'internal' ? 'selected' : ''}>Internal (Mid Priority)</option><option value="external" ${e.type === 'external' ? 'selected' : ''}>External (High Priority)</option><option value="practical" ${e.type === 'practical' ? 'selected' : ''}>Practical (Skill/Lab)</option></select></div></div>
    <div class="form-row"><div class="form-group"><label class="form-label">Course</label><select class="form-select" id="f_course"><option value="">No course</option>${co}</select></div><div class="form-group"><label class="form-label">Date *</label><input class="form-input" type="date" id="f_date" value="${e.date || ''}"/></div></div>
    <div class="form-row"><div class="form-group"><label class="form-label">Time</label><input class="form-input" type="time" id="f_time" value="${e.time || ''}"/></div><div class="form-group"><label class="form-label">Location</label><input class="form-input" id="f_location" value="${escHtml(e.location || '')}"/></div></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveExam('${e.id || ''}', this)">Save</button></div>`;
}
function saveExam(id = '', btn = null) {
  const name = document.getElementById('f_name')?.value?.trim(), date = document.getElementById('f_date')?.value;
  if (!name || !date) { showToast('Name & Date required', 'error'); return; }
  const data = { id: id || genId(), name, type: document.getElementById('f_type')?.value || 'internal', course: document.getElementById('f_course')?.value || '', date, time: document.getElementById('f_time')?.value || '', location: document.getElementById('f_location')?.value || '' };
  const finish = () => {
    if (id) { const idx = STATE.exams.findIndex(e => e.id === id); if (idx >= 0) STATE.exams[idx] = data; } else STATE.exams.push(data);
    save(); closeModal(); renderDashboard(); renderExams(); showToast(id ? 'Updated!' : 'Added!', 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Saved').then(finish);
  else finish();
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
  activeCourses.sort((a, b) => (a.code || '').localeCompare(b.code || ''));
  completedCourses.sort((a, b) => (a.code || '').localeCompare(b.code || ''));
  upcomingCourses.sort((a, b) => (a.code || '').localeCompare(b.code || ''));
  gateCourses.sort((a, b) => (a.code || '').localeCompare(b.code || ''));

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
    if (!list.length) { gridEl.innerHTML = `<div class="empty-state full-empty"><span>📭</span><p>${emptyMsg}</p></div>`; return; }
    gridEl.innerHTML = list.map(c => {
      const ta = STATE.assignments.filter(a => a.course === c.name).length;
      const da = STATE.assignments.filter(a => a.course === c.name && a.status === 'done').length;
      const checkboxHtml = window.isBulkEditMode ? `<input type="checkbox" class="course-checkbox" value="${c.id}" style="position:absolute; top:12px; right:12px; width:18px; height:18px; z-index:10; cursor:pointer;" onclick="event.stopPropagation(); updateBulkSelectedCount()" />` : '';
      return `<div class="course-card" style="border-top:3px solid ${c.color}; cursor:pointer; position:relative;" onclick="openSyllabus('${c.id}')">
        ${checkboxHtml}
        <div class="course-code">${escHtml(c.code || '')}</div>
        <div class="course-name">${escHtml(c.name)}</div>
        <div class="course-prof">${escHtml(c.prof || '')}</div>
        ${c.attachment ? `<div style="margin-top:8px;"><a href="${escHtml(c.attachment)}" target="_blank" onclick="event.stopPropagation()" style="font-size:12px; color:var(--accent);">📎 View Material</a></div>` : ''}
        <div class="course-card-stats">
          <div class="course-stat"><div class="course-stat-val" style="color:${c.color}">${ta}</div><div class="course-stat-label">Tasks</div></div>
          <div class="course-stat"><div class="course-stat-val" style="color:var(--green)">${da}</div><div class="course-stat-label">Done</div></div>
          ${c.grade ? `<div class="course-stat"><div class="course-stat-val">${escHtml(c.grade)}</div><div class="course-stat-label">Grade</div></div>` : ''}
        </div>
        <div class="course-card-actions">
          <button class="btn btn-sm btn-outline" onclick="event.stopPropagation(); editCourse('${c.id}')">✏️ Edit</button>
          <button class="btn btn-sm btn-outline" onclick="event.stopPropagation(); toggleCourseStatus('${c.id}')">${c.status === 'completed' ? '🔄 Re-open' : '✅ Complete'}</button>
          <button class="btn btn-sm btn-danger hold-delete-btn" ${holdDeleteAttrs('deleteCourse', c.id)}>🗑️ Delete</button>
        </div>
      </div>`;
    }).join('');
  }

  renderList(activeCourses, activeGrid, 'No active courses.');
  renderList(completedCourses, completedGrid, 'No completed courses.');
  renderList(upcomingCourses, upcomingGrid, 'No upcoming courses.');
  renderList(gateCourses, gateGrid, 'No GATE courses.');
}
function deleteCourse(id) { STATE.courses = STATE.courses.filter(c => c.id !== id); save(); renderCourses(); showToast('Deleted', 'info'); }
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
        <button class="btn btn-primary" onclick="completeCourse('${c.id}', this)">Save & Complete</button>
      </div>
    `);
  }
}

window.isBulkEditMode = false;
function toggleBulkEditMode() {
  window.isBulkEditMode = !window.isBulkEditMode;
  const wrap = document.getElementById('bulkActionsWrap');
  const btn = document.getElementById('bulkEditToggleBtn');
  if (wrap) wrap.classList.toggle('expanded', window.isBulkEditMode);
  if (btn) {
    crossfadeIcon(btn, window.isBulkEditMode ? 'Cancel Bulk Edit' : 'Bulk Edit');
    btn.classList.toggle('btn-primary', window.isBulkEditMode);
    btn.classList.toggle('btn-outline', !window.isBulkEditMode);
    pulseConfirm(btn);
  }

  // Populate semester dropdown
  if (window.isBulkEditMode) {
    const sel = document.getElementById('bulkSemesterSelect');
    if (sel) {
      const semesters = [{ name: STATE.semester.name || 'Current Semester' }, ...(STATE.semesters || []), ...(STATE.futureSemesters || [])];
      sel.innerHTML = '<option value="">-- Select Semester --</option>' + semesters.map(s => `<option value="${escHtml(s.name)}">${escHtml(s.name)}</option>`).join('');
    }
  }

  renderCourses();
  updateBulkSelectedCount();
}

window.updateBulkSelectedCount = function () {
  const checkboxes = document.querySelectorAll('.course-checkbox:checked');
  const countSpan = document.getElementById('bulkSelectedCount');
  if (countSpan) countSpan.textContent = checkboxes.length;
}

window.applyBulkSemesterAssignment = function (btn = null) {
  const sel = document.getElementById('bulkSemesterSelect');
  const targetSem = sel ? sel.value : '';
  if (!targetSem) { showToast('Please select a semester', 'warning'); return; }

  const checkboxes = document.querySelectorAll('.course-checkbox:checked');
  if (checkboxes.length === 0) { showToast('No courses selected', 'warning'); return; }

  const apply = () => {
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
      toggleBulkEditMode();
      showToast(`Assigned ${count} course(s) to ${targetSem}`, 'success');
    }
  };
  if (btn) runButtonProgress(btn, 180, '✓ Assigned').then(apply);
  else apply();
}

function completeCourse(id, btn = null) {
  const c = STATE.courses.find(x => x.id === id);
  if (!c) return;
  const grade = document.getElementById('f_courseGrade')?.value || '';
  const finish = () => {
    c.status = 'completed';
    c.grade = grade;
    save();
    closeModal();
    renderCourses();
    showToast(`${c.name} completed! 🎉`, 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Completed').then(finish);
  else finish();
}
function editCourse(id) { const c = STATE.courses.find(x => x.id === id); openModal('Edit Course', buildCourseForm(c)); }
function buildCourseForm(c = {}) {
  const attHtml = c.attachment ? `<div style="margin-top:8px;"><a href="${escHtml(c.attachment)}" target="_blank" style="font-size:12px; color:var(--accent);">🔗 View current attachment</a></div>` : '';
  const semesters = [{ name: STATE.semester.name || 'Current Semester' }, ...(STATE.semesters || []), ...(STATE.futureSemesters || [])];
  const semOpts = semesters.map(s => `<option value="${escHtml(s.name)}" ${c.semester === s.name ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('');
  return `
    <div class="form-group"><label class="form-label">Course Code</label><input type="text" id="f_courseCode" class="form-input" value="${escHtml(c.code || '')}" placeholder="e.g. CS101"/></div>
    <div class="form-group"><label class="form-label">Course Name</label><input type="text" id="f_courseName" class="form-input" value="${escHtml(c.name || '')}" placeholder="e.g. Intro to Computer Science"/></div>
    <div class="form-group"><label class="form-label">Professor/Instructor</label><input type="text" id="f_courseProf" class="form-input" value="${escHtml(c.prof || '')}" placeholder="e.g. Dr. Smith"/></div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Color</label><input type="color" id="f_courseColor" class="form-input" value="${c.color || '#3b82f6'}" style="height:40px;padding:2px;"/></div>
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
      <div style="display:flex; align-items:center; justify-content:space-between; padding:10px 12px; background:var(--bg-tertiary); border-radius:var(--radius); border:1px solid var(--border);">
        <span style="font-size:13px; font-weight:600;">This is a GATE Course</span>
        <button type="button" class="ui-switch ${c.category === 'gate' ? 'is-on' : ''}" role="switch" aria-checked="${c.category === 'gate' ? 'true' : 'false'}" onclick="const cb=document.getElementById('f_courseGate'); cb.checked=!cb.checked; this.classList.toggle('is-on', cb.checked); this.setAttribute('aria-checked', cb.checked); toggleSquash(this);"><span class="ui-switch-thumb"></span></button>
        <input type="checkbox" id="f_courseGate" style="display:none;" ${c.category === 'gate' ? 'checked' : ''} />
      </div>
    </div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" id="saveCourseBtn" onclick="handleSaveCourse('${c.id || ''}')">Save Course</button></div>`;
}
async function handleSaveCourse(id) {
  const btn = document.getElementById('saveCourseBtn');
  const work = (async () => {
    const fileInput = document.getElementById('f_courseFile');
    let attachment = null;
    if (fileInput && fileInput.files.length > 0) attachment = await uploadFile(fileInput.files[0]);
    const code = document.getElementById('f_courseCode')?.value || '';
    const name = document.getElementById('f_courseName')?.value || '';
    const prof = document.getElementById('f_courseProf')?.value || '';
    const color = document.getElementById('f_courseColor')?.value || getThemeAccent();
    const status = document.getElementById('f_courseStatus')?.value || 'active';
    const semester = document.getElementById('f_courseSemester')?.value || '';
    const category = document.getElementById('f_courseGate')?.checked ? 'gate' : '';
    if (!id) STATE.courses.push({ id: genId(), code, name, prof, color, status, semester, category, attachment });
    else { const c = STATE.courses.find(x => x.id === id); if (c) { c.code = code; c.name = name; c.prof = prof; c.color = color; c.status = status; c.semester = semester; c.category = category; if (attachment) c.attachment = attachment; } }
    save();
  })();
  try {
    await runButtonProgress(btn, work, '✓ Saved');
    renderCourses();
    closeModal();
    showToast('Course saved', 'success');
  } catch (e) {
    showToast('Failed: ' + e.message, 'error');
  }
}

// ==================== SYLLABUS ====================
function openSyllabus(id) {
  const c = STATE.courses.find(x => x.id === id);
  if (!c) return;
  if (!c.syllabus) c.syllabus = [];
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
  if (!c.syllabus || c.syllabus.length === 0) {
    return `<div class="empty-state"><span>📚</span><p>No topics yet — add one above!</p></div>`;
  }

  const rows = c.syllabus.map(s => {
    const diffs = ['easy', 'medium', 'hard'];
    const nextDiff = diffs[(diffs.indexOf(s.difficulty) + 1) % 3];
    const topicCell = s._editing
      ? `<div class="syl-topic-name"><input class="syl-edit-input" id="editInput_${s.id}" value="${escHtml(s.topic || '')}" onkeydown="if(event.key==='Enter')saveSyllabusTopicEdit('${c.id}','${s.id}')" placeholder="Topic name..." /><button class="icon-btn" onclick="saveSyllabusTopicEdit('${c.id}','${s.id}')">✔️</button></div>`
      : `<div class="syl-topic-name"><span>${escHtml(s.topic || 'Untitled')}</span></div>`;

    return `
      <tr class="${s.done ? 'syl-row-done' : ''}">
        <td class="syl-td-topic">${topicCell}</td>
        <td><div class="syl-pill theory ${s.theory ? 'on' : ''}" onclick="toggleSyl('${c.id}','${s.id}','theory')">✓</div></td>
        <td><div class="syl-pill pyq ${s.pyq ? 'on' : ''}" onclick="toggleSyl('${c.id}','${s.id}','pyq')">✓</div></td>
        <td><div class="syl-pill revision ${s.revision ? 'on' : ''}" onclick="toggleSyl('${c.id}','${s.id}','revision')">✓</div></td>
        <td>
          <select class="syl-diff-select diff-${s.difficulty}" onchange="updateSyllabusItem('${c.id}', '${s.id}', 'difficulty', this.value)">
            <option value="easy" ${s.difficulty === 'easy' ? 'selected' : ''}>Easy</option>
            <option value="medium" ${s.difficulty === 'medium' ? 'selected' : ''}>Medium</option>
            <option value="hard" ${s.difficulty === 'hard' ? 'selected' : ''}>Hard</option>
          </select>
        </td>
        <td><div class="syl-done-btn ${s.done ? 'on' : ''}" onclick="toggleSyl('${c.id}','${s.id}','done')" title="${s.done ? 'Mark Incomplete' : 'Mark Complete'}">✓</div></td>
        <td>
          <div class="syl-actions">
            <button class="icon-btn" onclick="editSyllabusItem('${c.id}','${s.id}')" title="Edit">✏️</button>
            <button class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deleteSyllabusItem', c.id, s.id)}>🗑️</button>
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
  if (!c) return;
  if (!c.syllabus) c.syllabus = [];
  const newItem = { id: genId(), topic: '', theory: false, pyq: false, revision: false, difficulty: 'medium', done: false, _editing: true };
  c.syllabus.push(newItem);
  save();
  refreshSyllabus(c);
  // focus the new input
  setTimeout(() => { const el = document.getElementById(`editInput_${newItem.id}`); if (el) el.focus(); }, 50);
}

function editSyllabusItem(courseId, itemId) {
  const c = STATE.courses.find(x => x.id === courseId);
  if (!c) return;
  const s = c.syllabus.find(x => x.id === itemId);
  if (!s) return;
  s._editing = !s._editing;
  refreshSyllabus(c);
  if (s._editing) setTimeout(() => { const el = document.getElementById(`editInput_${itemId}`); if (el) { el.focus(); el.select(); } }, 50);
}

function saveSyllabusTopicEdit(courseId, itemId) {
  const c = STATE.courses.find(x => x.id === courseId);
  if (!c) return;
  const s = c.syllabus.find(x => x.id === itemId);
  if (!s) return;
  const el = document.getElementById(`editInput_${itemId}`);
  if (el) s.topic = el.value.trim();
  s._editing = false;
  save();
  refreshSyllabus(c);
}

function toggleSyl(courseId, itemId, field) {
  const c = STATE.courses.find(x => x.id === courseId);
  if (!c) return;
  const s = c.syllabus.find(x => x.id === itemId);
  if (!s) return;
  s[field] = !s[field];
  save();
  refreshSyllabus(c);
  requestAnimationFrame(() => {
    const pill = document.querySelector(`[onclick*="toggleSyl('${courseId}','${itemId}','${field}')"]`);
    if (pill) { toggleSquash(pill); pulseConfirm(pill); }
  });
}

function updateSyllabusItem(courseId, itemId, field, value) {
  const c = STATE.courses.find(x => x.id === courseId);
  if (!c) return;
  const s = c.syllabus.find(x => x.id === itemId);
  if (!s) return;
  s[field] = value;
  save();
  refreshSyllabus(c);
}

function deleteSyllabusItem(courseId, itemId) {
  const c = STATE.courses.find(x => x.id === courseId);
  if (!c) return;
  c.syllabus = c.syllabus.filter(x => x.id !== itemId);
  save();
  refreshSyllabus(c);
}
// ==================== TO-DO LIST (STICKY NOTES + PEN SLICE + CRUMPLE) ====================
const STICKY_COLORS = ['butter', 'cream', 'mint', 'peach', 'sky'];

function ensureTodoStickies() {
  if (!STATE.todoStickyNotes) STATE.todoStickyNotes = [];
  if (!STATE.todoHistory) STATE.todoHistory = {};
  if (!STATE.todos) STATE.todos = [];
  // Ensure existing todos point to a valid sticky note
  const orphanTodos = STATE.todos.filter(t => !t.stickyId || !STATE.todoStickyNotes.some(n => n.id === t.stickyId));
  if (orphanTodos.length > 0 && STATE.todoStickyNotes.length === 0) {
    STATE.todoStickyNotes.push({ id: 'sticky_default', title: '📌 Quick Tasks', color: 'butter' });
  }
  if (STATE.todoStickyNotes.length === 0 && !STATE._stickyCleared) {
    STATE.todoStickyNotes.push({ id: genId(), title: 'Quick Tasks', color: 'butter' });
  }
  if (STATE.todoStickyNotes.length > 0) {
    orphanTodos.forEach(t => { t.stickyId = STATE.todoStickyNotes[0].id; });
    if (!STATE.activeStickyId || !STATE.todoStickyNotes.some(n => n.id === STATE.activeStickyId)) {
      STATE.activeStickyId = STATE.todoStickyNotes[0].id;
    }
  } else {
    STATE.activeStickyId = '';
  }
}

function syncActiveStickySelect() {
  const sel = document.getElementById('activeStickySelect');
  if (!sel) return;
  const notes = STATE.todoStickyNotes || [];
  if (!notes.length) {
    sel.innerHTML = '<option value="">New Sticky Note</option>';
    return;
  }
  sel.innerHTML = notes.map(n => `<option value="${n.id}" ${n.id === STATE.activeStickyId ? 'selected' : ''}>${escHtml(n.title || 'Sticky Note')}</option>`).join('');
  sel.onchange = () => {
    STATE.activeStickyId = sel.value;
    save();
  };
}

function createStickyNote(title = '', color = '') {
  if (!STATE.todoStickyNotes) STATE.todoStickyNotes = [];
  const idx = STATE.todoStickyNotes.length;
  const note = {
    id: genId(),
    title: title || `Note #${idx + 1}`,
    color: color || STICKY_COLORS[idx % STICKY_COLORS.length],
  };
  STATE._stickyCleared = false;
  STATE.todoStickyNotes.push(note);
  STATE.activeStickyId = note.id;
  save();
  renderTodos();
  setTimeout(() => {
    const inp = document.getElementById(`sticky-input-${note.id}`);
    if (inp) inp.focus();
  }, 40);
  return note;
}

function renameStickyNote(stickyId, newTitle) {
  const note = (STATE.todoStickyNotes || []).find(n => n.id === stickyId);
  if (!note) return;
  note.title = (newTitle || '').trim() || 'Sticky Note';
  save();
  syncActiveStickySelect();
}

function cycleStickyColor(stickyId) {
  const note = (STATE.todoStickyNotes || []).find(n => n.id === stickyId);
  if (!note) return;
  const curIdx = STICKY_COLORS.indexOf(note.color || 'butter');
  note.color = STICKY_COLORS[(curIdx + 1) % STICKY_COLORS.length];
  save();
  renderTodos();
}

function deleteStickyNote(stickyId) {
  STATE.todoStickyNotes = (STATE.todoStickyNotes || []).filter(n => n.id !== stickyId);
  STATE.todos = (STATE.todos || []).filter(t => t.stickyId !== stickyId);
  if (STATE.todoStickyNotes.length === 0) STATE._stickyCleared = true;
  if (STATE.activeStickyId === stickyId) {
    STATE.activeStickyId = STATE.todoStickyNotes[0]?.id || '';
  }
  save();
  renderTodos();
  renderDashboard();
}

function renderTodos() {
  ensureTodoStickies();
  syncActiveStickySelect();
  const board = document.getElementById('todoList');
  if (!board) return;
  const notes = STATE.todoStickyNotes || [];
  if (!notes.length) {
    board.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><span>🗒️</span><p>No sticky notes pinned! Click "+ New Sticky Note" or type a task above.</p></div>`;
    return;
  }
  board.innerHTML = notes.map(note => {
    const items = (STATE.todos || []).filter(t => t.stickyId === note.id);
    const pendingCount = items.filter(t => !t.done).length;
    return `
      <div class="sticky-note color-${escHtml(note.color || 'butter')}" id="sticky-${note.id}">
        <div class="sticky-tape"></div>
        <div class="sticky-note-header">
          <input type="text" class="sticky-note-title" value="${escHtml(note.title || 'Sticky Note')}" onchange="renameStickyNote('${note.id}', this.value)" title="Click to rename sticky note" />
          <button type="button" class="icon-btn" onclick="cycleStickyColor('${note.id}')" title="Change note color" style="font-size:13px; flex-shrink:0;">🎨</button>
          <button type="button" class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deleteStickyNote', note.id)} title="Hold to remove note" style="font-size:13px; flex-shrink:0;">🗑️</button>
        </div>
        <div class="sticky-items-list">
          ${items.length === 0
            ? `<div style="font-size:14.5px; color:rgba(17,17,17,0.45); padding:8px 2px;">Jot down tasks below...</div>`
            : items.map(t => `
              <div class="sticky-item ${t.done ? 'is-sliced' : ''}" id="todo-${t.id}">
                <button type="button" class="sticky-check ${t.done ? 'is-done' : ''}" onclick="toggleTodo('${t.id}', this)" aria-label="Complete task">${t.done ? '✓' : ''}</button>
                <div class="sticky-text-wrap" onclick="toggleTodo('${t.id}', this.previousElementSibling)">
                  <span>${escHtml(t.text)}</span>
                  <svg class="pen-slice-svg" viewBox="0 0 240 14" preserveAspectRatio="none" aria-hidden="true">
                    <path class="pen-slice-path" d="M 2 8 Q 62 3, 120 7 T 238 6" pathLength="420"></path>
                  </svg>
                </div>
                <button type="button" class="icon-btn del hold-delete-btn" style="font-size:12px; opacity:0.65; flex-shrink:0;" ${holdDeleteAttrs('deleteTodo', t.id)} title="Hold to delete item">✕</button>
              </div>
            `).join('')
          }
        </div>
        <div class="sticky-inline-add">
          <input type="text" class="sticky-inline-input" id="sticky-input-${note.id}" placeholder="+ Jot a task..." onkeydown="if(event.key==='Enter'){ event.preventDefault(); addTodo(this.value, '${note.id}'); this.value=''; }" />
          <button type="button" class="btn btn-sm btn-outline" style="padding:4px 10px; font-family:var(--font-hand);" onclick="const inp=document.getElementById('sticky-input-${note.id}'); if(inp&&inp.value.trim()){ addTodo(inp.value, '${note.id}'); inp.value=''; }">+</button>
        </div>
        ${items.length > 0 ? `<div style="font-size:12px; color:rgba(17,17,17,0.52); display:flex; justify-content:space-between;"><span>${pendingCount} left</span><span>${pendingCount === 0 ? 'Crumpling...' : 'Finish all to toss ✨'}</span></div>` : ''}
      </div>
    `;
  }).join('');
}

function addTodo(text, targetStickyId = null) {
  text = (text || '').trim();
  if (!text) return;
  if (!STATE.todos) STATE.todos = [];
  if (!STATE.todoStickyNotes) STATE.todoStickyNotes = [];
  let sid = targetStickyId || STATE.activeStickyId;
  if (!sid || !STATE.todoStickyNotes.some(n => n.id === sid)) {
    const created = createStickyNote('Quick Tasks', 'butter');
    sid = created.id;
  }
  STATE.activeStickyId = sid;
  STATE._stickyCleared = false;
  STATE.todos.push({
    id: genId(),
    text,
    done: false,
    stickyId: sid,
    dateCreated: today(),
    createdAt: new Date().toISOString(),
  });
  save();
  renderTodos();
  renderDashboard();
}

function toggleTodo(id, checkEl = null) {
  const todo = (STATE.todos || []).find(t => t.id === id);
  if (!todo) return;
  if (!STATE.todoHistory) STATE.todoHistory = {};

  todo.done = !todo.done;
  if (todo.done) {
    const ds = today();
    todo.completedDate = ds;
    todo.completedAt = new Date().toISOString();
    if (!todo._historyCounted) {
      STATE.todoHistory[ds] = (STATE.todoHistory[ds] || 0) + 1;
      todo._historyCounted = true;
    }
  } else {
    const ds = todo.completedDate || (todo.completedAt ? localDateStr(new Date(todo.completedAt)) : today());
    if (todo._historyCounted) {
      STATE.todoHistory[ds] = Math.max(0, (STATE.todoHistory[ds] || 0) - 1);
      todo._historyCounted = false;
    }
    todo.completedDate = null;
    todo.completedAt = null;
  }

  if (checkEl) {
    checkEl.classList.toggle('is-done', todo.done);
    checkEl.classList.toggle('done', todo.done);
    if (checkEl.querySelector('.icon-glyph')) crossfadeIcon(checkEl, todo.done ? '✓' : '');
    else checkEl.textContent = todo.done ? '✓' : '';
    toggleSquash(checkEl);
    pulseConfirm(checkEl);
  }

  const itemEl = document.getElementById(`todo-${id}`);
  if (itemEl) {
    itemEl.classList.toggle('is-sliced', todo.done);
  }

  const sid = todo.stickyId;
  const stickyItems = (STATE.todos || []).filter(t => t.stickyId === sid);
  const allOnStickyDone = todo.done && stickyItems.length > 0 && stickyItems.every(t => t.done);

  save();
  renderDashboard();
  if (STATE.currentView === 'stats') renderStats();

  if (allOnStickyDone) {
    setTimeout(() => {
      const card = document.getElementById(`sticky-${sid}`);
      if (card) {
        const angle = Math.random() * Math.PI * 2;
        const dist = Math.max(window.innerWidth, window.innerHeight) * 0.95 + 260;
        const tx = Math.round(Math.cos(angle) * dist);
        const ty = Math.round(Math.sin(angle) * dist);
        const rot = Math.round((Math.random() > 0.5 ? 1 : -1) * (420 + Math.random() * 520));
        card.style.setProperty('--throw-x', `${tx}px`);
        card.style.setProperty('--throw-y', `${ty}px`);
        card.style.setProperty('--throw-rot', `${rot}deg`);
        card.classList.add('is-crumpling');
        showToast('Sticky note finished & tossed! 🗒️💨', 'success');
      }
      setTimeout(() => {
        STATE.todos = (STATE.todos || []).filter(t => t.stickyId !== sid);
        STATE.todoStickyNotes = (STATE.todoStickyNotes || []).filter(n => n.id !== sid);
        if (STATE.todoStickyNotes.length === 0) STATE._stickyCleared = true;
        if (STATE.activeStickyId === sid) STATE.activeStickyId = STATE.todoStickyNotes[0]?.id || '';
        save();
        renderTodos();
        renderDashboard();
        if (STATE.currentView === 'stats') renderStats();
      }, 840);
    }, 370);
  } else {
    if (!itemEl) renderTodos();
    if (todo.done) showToast('Task sliced! ✒️', 'success');
  }
}

function deleteTodo(id) {
  STATE.todos = (STATE.todos || []).filter(t => t.id !== id);
  save();
  renderTodos();
  renderDashboard();
}

function syncTodoRemindersUI() {
  const enabled = STATE.todoRemindersEnabled !== false;
  const sw = document.getElementById('todoRemindersEnabledSwitch');
  if (sw) {
    sw.classList.toggle('is-on', enabled);
    sw.setAttribute('aria-checked', enabled ? 'true' : 'false');
  }
  const lbl = document.getElementById('reminderStatusLabel');
  if (lbl) lbl.textContent = enabled ? 'Reminders Active' : 'Reminders Paused 🔕';
  const stopBtn = document.getElementById('stopReminderNowBtn');
  if (stopBtn) stopBtn.disabled = !enabled;
}

function toggleTodoReminders(el = null) {
  STATE.todoRemindersEnabled = !(STATE.todoRemindersEnabled !== false);
  if (el) toggleSquash(el);
  save();
  syncTodoRemindersUI();
  showToast(STATE.todoRemindersEnabled ? 'To-Do reminders enabled 🔔' : 'To-Do reminders paused 🔕', 'info');
}

function stopTodoReminders(btn = null) {
  STATE.todoRemindersEnabled = false;
  save();
  syncTodoRemindersUI();
  document.getElementById('reminderOverlay')?.classList.remove('open');
  const audio = document.getElementById('notificationSound');
  if (audio) { try { audio.pause(); audio.currentTime = 0; } catch (e) {} }
  if (btn) pulseConfirm(btn);
  showToast('To-Do reminders stopped 🔕', 'info');
}

function checkTodoNotifications() {
  if (STATE.todoRemindersEnabled === false) return;
  if (!STATE.todos) return;
  const pendingTodos = STATE.todos.filter(t => !t.done).length;
  if (pendingTodos === 0) return;

  const intervalMins = STATE.todoNotificationInterval || 360;
  const intervalMs = intervalMins * 60 * 1000;

  const lastNotification = localStorage.getItem('lastTodoNotification');
  const now = Date.now();

  if (!lastNotification || (now - parseInt(lastNotification) >= intervalMs)) {
    const text = `You have ${pendingTodos} pending To-Do items left to complete!`;
    const rmText = document.getElementById('reminderModalText');
    if (rmText) rmText.textContent = text;
    const tsEl = document.getElementById('reminderTimestamp');
    if (tsEl) {
      tsEl.textContent = new Date().toLocaleTimeString('en-IN', { timeZone: STATE.timezone || 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }) + ' IST';
    }
    document.getElementById('reminderOverlay')?.classList.add('open');
    const audio = document.getElementById('notificationSound');
    if (audio) {
      audio.volume = STATE.notificationVolume !== undefined ? STATE.notificationVolume : 1.0;
      audio.currentTime = 0;
      audio.play().catch(e => console.log('Audio play prevented', e));
    }
    localStorage.setItem('lastTodoNotification', now.toString());
  }
}

function checkTodoReset() {
  const td = today();
  if (!STATE.todoHistory) STATE.todoHistory = {};
  if (STATE.lastTodoResetDate && STATE.lastTodoResetDate !== td) {
    // Archive completed todos permanently into todoHistory before clearing finished items
    (STATE.todos || []).forEach(t => {
      if (t.done && !t._historyCounted) {
        const ds = t.completedDate || (t.completedAt ? localDateStr(new Date(t.completedAt)) : STATE.lastTodoResetDate);
        STATE.todoHistory[ds] = (STATE.todoHistory[ds] || 0) + 1;
        t._historyCounted = true;
      }
    });
    STATE.todos = (STATE.todos || []).filter(t => !t.done);
    STATE.lastTodoResetDate = td;
    save();
    return true;
  } else if (!STATE.lastTodoResetDate) {
    STATE.lastTodoResetDate = td;
    save();
  }
  return false;
}

// ==================== DAILY PLANNER (Tweek.so Inspired) ====================
window._plannerDragPayload = null;

function setPlannerMode(mode, btn = null) {
  STATE.plannerMode = mode === 'day' ? 'day' : 'week';
  document.querySelectorAll('#plannerModeGroup .filter-btn').forEach(b => b.classList.toggle('active', b.dataset.plannerMode === STATE.plannerMode));
  if (btn) pulseConfirm(btn);
  save();
  renderPlanner();
  requestAnimationFrame(() => refreshAllPillGliders());
}

function parsePlannerNaturalTime(rawText) {
  const m = rawText.match(/^\s*(\d{1,2}(?::|\.)\d{2}\s*(?:am|pm)?|\d{1,2}\s*(?:am|pm))\s+(.+)$/i);
  if (m) return { time: m[1].trim(), title: m[2].trim() };
  return { time: '', title: rawText.trim() };
}

function renderPlanner() {
  const grid = document.getElementById('dailyGrid');
  if (!grid) return;
  const mode = STATE.plannerMode || 'week';
  const td = today();
  grid.classList.toggle('mode-day', mode === 'day');

  let dates = [];
  if (mode === 'day') {
    const d1 = addDaysToDateStr(td, STATE.dayOffset || 0);
    const d2 = addDaysToDateStr(td, (STATE.dayOffset || 0) + 1);
    dates = [d1, d2];
  } else {
    dates = getWeekDates(STATE.weekOffset || 0);
  }

  const rangeLbl = document.getElementById('plannerRangeLabel');
  if (rangeLbl && dates.length) {
    rangeLbl.textContent = `${formatDate(dates[0])} — ${formatDate(dates[dates.length - 1])}`;
  }
  document.querySelectorAll('#plannerModeGroup .filter-btn').forEach(b => b.classList.toggle('active', b.dataset.plannerMode === mode));

  const dayNamesShort = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  grid.innerHTML = dates.map(dateStr => {
    const dt = new Date(dateStr + 'T12:00:00');
    const dayNum = dt.getDate();
    const dName = dayNamesShort[dt.getDay()];
    const isToday = dateStr === td;
    const daySessions = (STATE.sessions || [])
      .filter(s => s.date === dateStr)
      .sort((a, b) => (a.time ? 0 : 1) - (b.time ? 0 : 1) || (a.time || '').localeCompare(b.time || ''));

    const rowsHtml = daySessions.map(s => {
      const doneCls = (s.done === 'done' || s.done === true) ? 'done' : s.done === 'failed' ? 'failed' : '';
      const chkCls = doneCls === 'done' ? 'is-done' : doneCls === 'failed' ? 'is-failed' : '';
      const icon = doneCls === 'done' ? '✓' : doneCls === 'failed' ? '✕' : '';
      const dotColor = s.color || getThemeAccent();
      return `<div class="tweek-task ${doneCls}" draggable="true" ondragstart="onPlannerDragStart(event, 'session', '${s.id}')" ondblclick="openEditSession('${s.id}')">
        <div class="tweek-task-check ${chkCls}" onclick="event.stopPropagation(); toggleSessionDone('${s.id}', this)"><span class="icon-glyph">${icon}</span></div>
        <span class="tweek-task-dot" style="background:${dotColor};"></span>
        <div class="tweek-task-body">
          ${s.time ? `<span class="tweek-task-time">${escHtml(s.time)}</span>` : ''}
          <span class="tweek-task-text">${escHtml(s.title)}</span>
        </div>
        <button type="button" class="tweek-task-del hold-delete-btn" ${holdDeleteAttrs('deleteSession', s.id)}>✕</button>
      </div>`;
    }).join('');

    return `<div class="tweek-col ${isToday ? 'is-today' : ''}" ondragover="event.preventDefault(); this.classList.add('drag-over');" ondragleave="this.classList.remove('drag-over');" ondrop="onPlannerDrop(event, '${dateStr}', this)">
      <div class="tweek-col-header">
        <span class="tweek-day-num">${dayNum}</span>
        <span class="tweek-day-name">${dName}${isToday ? ' • Today' : ''}</span>
      </div>
      <div class="tweek-ruled-list">${rowsHtml}</div>
      <input type="text" class="tweek-inline-add" placeholder="+ Add task (e.g. 9am Study)..." onkeydown="if(event.key==='Enter'){ event.preventDefault(); quickAddTweekTask('${dateStr}', this); }" />
    </div>`;
  }).join('');

  renderSomedayTasks();
}

function quickAddTweekTask(dateStr, inputEl) {
  const raw = inputEl.value.trim();
  if (!raw) return;
  const parsed = parsePlannerNaturalTime(raw);
  STATE.sessions.push({
    id: genId(),
    title: parsed.title,
    date: dateStr,
    time: parsed.time,
    subject: '',
    color: getThemeAccent(),
    done: null,
  });
  inputEl.value = '';
  save();
  renderPlanner();
  renderDashboard();
  showToast('Task added!', 'success');
}

function openEditSession(id) {
  const s = STATE.sessions.find(x => x.id === id);
  if (s) openModal('Edit Planner Task', buildSessionForm(s));
}

function onPlannerDragStart(e, kind, id) {
  window._plannerDragPayload = { kind, id };
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `${kind}:${id}`);
  }
}

function onPlannerDrop(e, targetDate, colEl) {
  e.preventDefault();
  colEl?.classList.remove('drag-over');
  const payload = window._plannerDragPayload;
  if (!payload) return;
  window._plannerDragPayload = null;

  if (payload.kind === 'session') {
    const s = STATE.sessions.find(x => x.id === payload.id);
    if (s) {
      s.date = targetDate;
      save(); renderPlanner(); renderDashboard();
      showToast(`Moved to ${formatDate(targetDate)}`, 'info');
    }
  } else if (payload.kind === 'someday') {
    const idx = (STATE.somedayTasks || []).findIndex(x => x.id === payload.id);
    if (idx >= 0) {
      const item = STATE.somedayTasks.splice(idx, 1)[0];
      STATE.sessions.push({
        id: genId(),
        title: item.title,
        date: targetDate,
        time: '',
        subject: '',
        color: item.color || getThemeAccent(),
        done: null,
      });
      save(); renderPlanner(); renderDashboard();
      showToast(`Scheduled for ${formatDate(targetDate)}`, 'success');
    }
  }
}

function onSomedayDrop(e, cardEl) {
  e.preventDefault();
  cardEl?.classList.remove('drag-over');
  const payload = window._plannerDragPayload;
  if (!payload || payload.kind !== 'session') return;
  window._plannerDragPayload = null;
  const idx = STATE.sessions.findIndex(x => x.id === payload.id);
  if (idx >= 0) {
    const s = STATE.sessions.splice(idx, 1)[0];
    if (!STATE.somedayTasks) STATE.somedayTasks = [];
    STATE.somedayTasks.push({ id: genId(), title: s.title, color: s.color || getThemeAccent() });
    save(); renderPlanner(); renderDashboard();
    showToast('Moved to Someday', 'info');
  }
}

function renderSomedayTasks() {
  const grid = document.getElementById('somedayGrid');
  if (!grid) return;
  const card = grid.closest('.tweek-someday-card');
  if (card && !card._dropBound) {
    card._dropBound = true;
    card.addEventListener('dragover', e => { e.preventDefault(); card.classList.add('drag-over'); });
    card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
    card.addEventListener('drop', e => onSomedayDrop(e, card));
  }
  const items = STATE.somedayTasks || [];
  if (!items.length) {
    grid.innerHTML = `<div style="font-size:12.5px; color:var(--text-muted); padding:6px 0;">No unscheduled tasks in Someday yet.</div>`;
    return;
  }
  grid.innerHTML = items.map(item => `
    <div class="tweek-someday-pill" draggable="true" ondragstart="onPlannerDragStart(event, 'someday', '${item.id}')">
      <span class="tweek-task-dot" style="background:${item.color || getThemeAccent()};"></span>
      <span style="flex:1; font-size:13px; font-weight:500;">${escHtml(item.title)}</span>
      <button type="button" class="icon-btn" style="width:26px;height:26px;min-width:26px;min-height:26px;font-size:11px;" onclick="scheduleSomedayToday('${item.id}')" title="Move to Today">📅</button>
      <button type="button" class="icon-btn del hold-delete-btn" style="width:26px;height:26px;min-width:26px;min-height:26px;font-size:11px;" ${holdDeleteAttrs('deleteSomedayTask', item.id)}>✕</button>
    </div>
  `).join('');
}

function addSomedayTask(title) {
  const txt = (title || '').trim();
  if (!txt) return;
  if (!STATE.somedayTasks) STATE.somedayTasks = [];
  STATE.somedayTasks.push({ id: genId(), title: txt, color: getThemeAccent() });
  save(); renderSomedayTasks();
}

function deleteSomedayTask(id) {
  STATE.somedayTasks = (STATE.somedayTasks || []).filter(x => x.id !== id);
  save(); renderSomedayTasks();
}

function scheduleSomedayToday(id) {
  const idx = (STATE.somedayTasks || []).findIndex(x => x.id === id);
  if (idx < 0) return;
  const item = STATE.somedayTasks.splice(idx, 1)[0];
  STATE.sessions.push({ id: genId(), title: item.title, date: today(), time: '', subject: '', color: item.color || getThemeAccent(), done: null });
  save(); renderPlanner(); renderDashboard();
  showToast('Scheduled for today!', 'success');
}

function rollOverPlannerTasks(btn = null) {
  const td = today();
  let moved = 0;
  (STATE.sessions || []).forEach(s => {
    if (s.date && s.date < td && s.done !== 'done' && s.done !== true) {
      s.date = td;
      moved++;
    }
  });
  if (moved > 0) {
    save(); renderPlanner(); renderDashboard();
    if (btn) pulseConfirm(btn);
    showToast(`Rolled over ${moved} task(s) to today`, 'success');
  } else {
    showToast('No incomplete past tasks to roll over', 'info');
  }
}

window.toggleSessionDone = function (id, checkEl = null) {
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
    requestAnimationFrame(() => {
      const updated = document.querySelector(`[onclick*="toggleSessionDone('${id}'"]`);
      if (updated) {
        toggleSquash(updated);
        pulseConfirm(updated);
        const glyph = updated.querySelector('.icon-glyph');
        if (glyph) glyph.classList.add('icon-blur-crossfade');
      }
    });
  }
};
function deleteSession(id) { STATE.sessions = STATE.sessions.filter(s => s.id !== id); save(); renderPlanner(); renderDashboard(); showToast('Removed', 'info'); }
function addSessionForDate(date) { openModal('Add Study Session', buildSessionForm({ date }), () => saveSession('')); }
function buildSessionForm(s = {}) {
  const co = STATE.courses.map(c => `<option value="${escHtml(c.name)}" ${s.subject === c.name ? 'selected' : ''}>${escHtml(c.name)}</option>`).join('');
  return `<div class="form-group"><label class="form-label">Title *</label><input class="form-input" id="f_title" value="${escHtml(s.title || '')}" placeholder="e.g. Study Calculus"/></div>
    <div class="form-row"><div class="form-group"><label class="form-label">Date</label><input class="form-input" type="date" id="f_date" value="${s.date || today()}"/></div><div class="form-group"><label class="form-label">Time (e.g. 7:30 - 8:30)</label><input class="form-input" type="text" id="f_time" placeholder="e.g. 7.30-8.30" value="${s.time || ''}"/></div></div>
    <div class="form-row"><div class="form-group"><label class="form-label">Subject</label><select class="form-select" id="f_subject"><option value="">No subject</option>${co}</select></div><div class="form-group"><label class="form-label">Color</label><input class="form-input" type="color" id="f_color" value="${s.color || getThemeAccent()}"/></div></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveSession('${s.id || ''}', this)">Save</button></div>`;
}
function saveSession(id = '', btn = null) {
  const title = document.getElementById('f_title')?.value?.trim(), date = document.getElementById('f_date')?.value;
  if (!title || !date) { showToast('Title & date required', 'error'); return; }
  let doneState = null;
  if (id) {
    const existing = STATE.sessions.find(s => s.id === id);
    if (existing) doneState = existing.done;
  }
  const data = { id: id || genId(), title, date, time: document.getElementById('f_time')?.value || '', subject: document.getElementById('f_subject')?.value || '', color: document.getElementById('f_color')?.value || getThemeAccent(), done: doneState };
  const finish = () => {
    if (id) { const idx = STATE.sessions.findIndex(s => s.id === id); if (idx >= 0) STATE.sessions[idx] = data; } else STATE.sessions.push(data);
    save(); closeModal(); renderPlanner(); renderDashboard(); showToast('Saved!', 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Saved').then(finish);
  else finish();
}

// ==================== TYPEWRITER JOURNAL (notype.io + webnotepad/diary) ====================
window._journalCalMonth = null;
window._journalAudioCtx = null;

function playTypewriterTick(key = '') {
  if (!STATE.journalSound) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!window._journalAudioCtx) window._journalAudioCtx = new AC();
    const ctx = window._journalAudioCtx;
    if (ctx.state === 'suspended') ctx.resume();

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const isReturn = key === 'Enter';
    osc.type = isReturn ? 'triangle' : 'square';
    osc.frequency.setValueAtTime(isReturn ? 520 : 190 + Math.random() * 55, now);
    osc.frequency.exponentialRampToValueAtTime(isReturn ? 240 : 75, now + (isReturn ? 0.09 : 0.03));
    gain.gain.setValueAtTime(isReturn ? 0.065 : 0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (isReturn ? 0.09 : 0.032));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isReturn ? 0.095 : 0.035));
  } catch (e) {}
}

function toggleJournalSound(btn = null) {
  STATE.journalSound = !STATE.journalSound;
  save();
  if (btn) {
    crossfadeIcon(btn, STATE.journalSound ? '🔊 Sound On' : '🔇 Sound Off');
    pulseConfirm(btn);
  }
}

function getJournalDateStr() {
  if (!STATE.journalDate) STATE.journalDate = today();
  return STATE.journalDate;
}

function renderJournal() {
  const ds = getJournalDateStr();
  if (!STATE.journal) STATE.journal = {};
  const entry = STATE.journal[ds] || { text: '', updatedAt: '', completed: false };

  const dt = new Date(ds + 'T12:00:00');
  const fullHeading = dt.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const shortBtn = dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  const dateDisp = document.getElementById('journalDateDisplay');
  const sheetHead = document.getElementById('journalSheetHeading');
  const ta = document.getElementById('journalTextarea');
  const stamp = document.getElementById('journalFiledStamp');
  const soundBtn = document.getElementById('journalSoundBtn');
  const pageNum = document.getElementById('journalPageNumber');

  if (dateDisp) dateDisp.textContent = shortBtn;
  if (sheetHead) sheetHead.textContent = fullHeading;
  if (soundBtn) soundBtn.textContent = STATE.journalSound ? '🔊 Sound On' : '🔇 Sound Off';
  if (stamp) stamp.style.display = entry.completed ? 'inline-block' : 'none';

  const allDates = Object.keys(STATE.journal).filter(k => (STATE.journal[k]?.text || '').trim().length > 0).sort();
  const idx = allDates.indexOf(ds);
  if (pageNum) pageNum.textContent = idx >= 0 ? `Entry #${idx + 1}` : `New Page • ${ds}`;

  if (ta) {
    ta.value = entry.text || '';
    updateJournalWordCount(ta.value);
    if (!ta._journalBound) {
      ta._journalBound = true;
      ta.addEventListener('keydown', e => {
        if (e.key.length === 1 || e.key === 'Enter' || e.key === 'Backspace') playTypewriterTick(e.key);
      });
      let saveDebounce = null;
      ta.addEventListener('input', () => {
        const curDate = getJournalDateStr();
        if (!STATE.journal[curDate]) STATE.journal[curDate] = { text: '', updatedAt: '', completed: false };
        STATE.journal[curDate].text = ta.value;
        STATE.journal[curDate].updatedAt = new Date().toISOString();
        updateJournalWordCount(ta.value);
        const statusEl = document.getElementById('journalSaveStatus');
        if (statusEl) statusEl.textContent = 'Typing...';
        clearTimeout(saveDebounce);
        saveDebounce = setTimeout(() => {
          save();
          if (statusEl) statusEl.textContent = 'Saved ✓';
        }, 280);
      });
    }
  }
}

function updateJournalWordCount(txt) {
  const words = (txt || '').trim() ? txt.trim().split(/\s+/).length : 0;
  const el = document.getElementById('journalWordCount');
  if (el) el.textContent = `${words} word${words === 1 ? '' : 's'}`;
}

function turnJournalPage(deltaDays) {
  const sheet = document.getElementById('journalPaperSheet');
  const nextDate = addDaysToDateStr(getJournalDateStr(), deltaDays);
  const outCls = deltaDays >= 0 ? 'fold-out-next' : 'fold-out-prev';
  const inCls = deltaDays >= 0 ? 'fold-in-next' : 'fold-in-prev';

  if (!sheet) {
    STATE.journalDate = nextDate;
    renderJournal();
    return;
  }
  if (sheet._turning) return;
  sheet._turning = true;
  sheet.classList.remove('fold-out-next', 'fold-in-next', 'fold-out-prev', 'fold-in-prev');
  void sheet.offsetWidth;
  sheet.classList.add(outCls);
  setTimeout(() => {
    STATE.journalDate = nextDate;
    renderJournal();
    sheet.classList.remove(outCls);
    void sheet.offsetWidth;
    sheet.classList.add(inCls);
    setTimeout(() => {
      sheet.classList.remove(inCls);
      sheet._turning = false;
    }, 340);
  }, 260);
}

function completeJournalDay(btn = null) {
  const ds = getJournalDateStr();
  if (!STATE.journal[ds]) STATE.journal[ds] = { text: document.getElementById('journalTextarea')?.value || '', updatedAt: new Date().toISOString(), completed: false };
  STATE.journal[ds].text = document.getElementById('journalTextarea')?.value || '';
  STATE.journal[ds].completed = true;
  STATE.journal[ds].updatedAt = new Date().toISOString();
  save();
  const proceed = () => {
    showToast(`Journal page for ${formatDate(ds)} filed! Turning page...`, 'success');
    turnJournalPage(1);
  };
  if (btn) runButtonProgress(btn, 220, '✓ Filed').then(proceed);
  else proceed();
}

function jumpJournalDate(targetDate) {
  const pop = document.getElementById('journalCalendarPopover');
  if (pop) pop.classList.remove('open');
  if (targetDate === getJournalDateStr()) return;
  const delta = Math.round((new Date(targetDate + 'T12:00:00') - new Date(getJournalDateStr() + 'T12:00:00')) / 86400000);
  const sheet = document.getElementById('journalPaperSheet');
  if (!sheet) {
    STATE.journalDate = targetDate;
    renderJournal();
    return;
  }
  if (sheet._turning) return;
  sheet._turning = true;
  const outCls = delta >= 0 ? 'fold-out-next' : 'fold-out-prev';
  const inCls = delta >= 0 ? 'fold-in-next' : 'fold-in-prev';
  sheet.classList.remove('fold-out-next', 'fold-in-next', 'fold-out-prev', 'fold-in-prev');
  void sheet.offsetWidth;
  sheet.classList.add(outCls);
  setTimeout(() => {
    STATE.journalDate = targetDate;
    renderJournal();
    sheet.classList.remove(outCls);
    void sheet.offsetWidth;
    sheet.classList.add(inCls);
    setTimeout(() => {
      sheet.classList.remove(inCls);
      sheet._turning = false;
    }, 340);
  }, 240);
}

function toggleJournalCalendar() {
  const pop = document.getElementById('journalCalendarPopover');
  if (!pop) return;
  const willOpen = !pop.classList.contains('open');
  if (willOpen) {
    window._journalCalMonth = getJournalDateStr().substring(0, 7);
    renderJournalCalendar();
    pop.classList.add('open');
  } else {
    pop.classList.remove('open');
  }
}

function stepJournalCalMonth(delta) {
  const [y, m] = (window._journalCalMonth || today().substring(0, 7)).split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1, 12);
  window._journalCalMonth = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
  renderJournalCalendar();
}

function renderJournalCalendar() {
  const pop = document.getElementById('journalCalendarPopover');
  if (!pop) return;
  const ym = window._journalCalMonth || getJournalDateStr().substring(0, 7);
  const [year, month] = ym.split('-').map(Number);
  const firstDay = new Date(year, month - 1, 1, 12);
  const daysInMonth = new Date(year, month, 0).getDate();
  const startDow = firstDay.getDay();
  const monthTitle = firstDay.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const selected = getJournalDateStr();
  const td = today();

  let cells = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => `<div class="jcal-dow">${d}</div>`).join('');
  for (let i = 0; i < startDow; i++) cells += `<div></div>`;
  for (let day = 1; day <= daysInMonth; day++) {
    const ds = `${ym}-${String(day).padStart(2, '0')}`;
    const hasEntry = !!(STATE.journal?.[ds]?.text || '').trim();
    const isSel = ds === selected;
    const isToday = ds === td;
    cells += `<button type="button" class="jcal-day ${isSel ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}" onclick="jumpJournalDate('${ds}')">
      <span>${day}</span>
      ${hasEntry ? '<span class="jcal-day-dot"></span>' : ''}
    </button>`;
  }

  pop.innerHTML = `
    <div class="jcal-header">
      <button type="button" class="icon-btn" style="width:28px;height:28px;min-width:28px;min-height:28px;" onclick="event.stopPropagation(); stepJournalCalMonth(-1)">◀</button>
      <span>${monthTitle}</span>
      <button type="button" class="icon-btn" style="width:28px;height:28px;min-width:28px;min-height:28px;" onclick="event.stopPropagation(); stepJournalCalMonth(1)">▶</button>
    </div>
    <div class="jcal-grid">${cells}</div>
  `;
}

function exportJournalBackup(btn = null) {
  const exec = () => {
    const payload = { exportedAt: new Date().toISOString(), journal: STATE.journal || {} };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Journal_Offline_Backup_${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Journal offline backup saved!', 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Exported').then(exec);
  else exec();
}

function importJournalBackup(btn = null) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.onchange = e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const parsed = JSON.parse(ev.target.result);
        const entries = parsed.journal || parsed;
        if (entries && typeof entries === 'object') {
          STATE.journal = Object.assign({}, STATE.journal || {}, entries);
          save();
          renderJournal();
          if (btn) pulseConfirm(btn);
          showToast('Journal entries restored!', 'success');
        }
      } catch (err) {
        showToast('Invalid journal backup file', 'error');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

// ==================== HABITS (Habi.app 3 Menus + Gamified RPG + Leaderboard) ====================
function calculateHabitStreak(habitId) {
  let streak = 0;
  const td = today();
  const todayLog = STATE.habitLogs[`${habitId}_${td}`];
  if (todayLog === 'done' || todayLog === true) {
    streak++;
  } else if (todayLog === 'skipped') {
    return 0;
  }

  let currStr = addDaysToDateStr(td, -1);
  const ydLog = STATE.habitLogs[`${habitId}_${currStr}`];
  if (!todayLog && !ydLog) return 0;
  if (todayLog === 'skipped' || ydLog === 'skipped') return streak;

  while (true) {
    const logVal = STATE.habitLogs[`${habitId}_${currStr}`];
    if (logVal === 'done' || logVal === true) {
      streak++;
      currStr = addDaysToDateStr(currStr, -1);
    } else {
      break;
    }
  }
  return streak;
}

function setHabitSubTab(tab) {
  STATE.habitSubTab = tab;
  document.querySelectorAll('#habitSubTabs .sub-tab').forEach(b => b.classList.toggle('active', b.dataset.subtab === tab));
  document.querySelectorAll('#view-habits .subtab-panel').forEach(p => p.classList.toggle('active', p.id === `subtab-${tab}`));
  renderHabits();
  requestAnimationFrame(() => refreshAllPillGliders());
}

function renderHabitHud() {
  const hud = document.getElementById('habitGamificationBar');
  if (!hud) return;
  const g = STATE.habitGamification;
  const goal = getHabitLevelGoal(g.level || 1);
  const pct = Math.min(100, Math.round((g.xp / goal) * 100));
  const bestStreak = getOverallTopStreak();
  const unlockedCount = (g.rewardsUnlocked || []).length;
  const estXpPerCheck = Math.max(4, Math.round(28 / (1 + ((g.level || 1) - 1) * 0.28)));
  const featured = HABIT_REWARD_CATALOG.find(r => r.id === g.featuredRewardId && g.rewardsUnlocked?.includes(r.id));

  hud.innerHTML = `
    <div class="habit-hud-top">
      <div class="habit-level-badge">
        <div class="habit-lvl-circle">
          <span style="font-size:9px; opacity:0.8;">LVL</span>
          <span style="font-size:19px;">${g.level}</span>
        </div>
        <div>
          <div style="font-size:15px; font-weight:800;">${getHabitRankTitle(g.level)}${featured ? ` • ${featured.icon} ${escHtml(featured.label)}` : ''}</div>
          <div style="font-size:12px; color:var(--text-muted);">Unending Progression • ~${estXpPerCheck} avg EXP / tick</div>
        </div>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
        <span class="tag tag-done">🔥 Top Streak: ${bestStreak}d</span>
        <button type="button" class="tag tag-in-progress" style="cursor:pointer; border:none;" onclick="openProfileModal('rewards')" title="View Medals & Coffee Rewards in Profile">🏅 Rewards: ${unlockedCount}/${HABIT_REWARD_CATALOG.length} ↗</button>
        <span class="tag tag-not-started">⚡ ${g.xp} / ${goal} EXP</span>
      </div>
    </div>
    <div class="habit-xp-bar-wrap" title="${g.xp} / ${goal} EXP to Level ${g.level + 1}">
      <div class="habit-xp-bar-fill" style="width:${pct}%"></div>
    </div>
  `;
}

function renderHabits() {
  const syncRes = syncHabitRewards();
  if (syncRes.newlyUnlocked.length || syncRes.leveledUp) save();
  renderHabitHud();
  const subTabs = document.getElementById('habitSubTabs');
  if (subTabs && !subTabs._bound) {
    subTabs._bound = true;
    subTabs.addEventListener('click', e => {
      const btn = e.target.closest('.sub-tab');
      if (!btn) return;
      setHabitSubTab(btn.dataset.subtab);
    });
  }

  const activeTab = STATE.habitSubTab || 'habit-calendar';
  document.querySelectorAll('#habitSubTabs .sub-tab').forEach(b => b.classList.toggle('active', b.dataset.subtab === activeTab));
  document.querySelectorAll('#view-habits .subtab-panel').forEach(p => p.classList.toggle('active', p.id === `subtab-${activeTab}`));

  if (activeTab === 'habit-calendar') renderHabitCalendarMenu();
  else if (activeTab === 'habit-stats') renderHabitStatsMenu();
  else if (activeTab === 'habit-manage') renderHabitManageMenu();
  else if (activeTab === 'habit-leaderboard') renderHabitLeaderboardMenu();

  requestAnimationFrame(() => refreshAllPillGliders());
}

function renderHabitCalendarMenu() {
  const days = getMonthDays(STATE.habitMonthOffset);
  const lbl = document.getElementById('habitMonthLabel');
  if (lbl) lbl.textContent = monthLabel(STATE.habitMonthOffset);
  const td = today();

  // Today's quick 1-tap cards
  const quickGrid = document.getElementById('habitTodayQuickGrid');
  if (quickGrid) {
    if (!STATE.habits.length) {
      quickGrid.innerHTML = '';
    } else {
      quickGrid.innerHTML = STATE.habits.map(h => {
        const val = STATE.habitLogs[`${h.id}_${td}`];
        const done = val === 'done' || val === true;
        const streak = calculateHabitStreak(h.id);
        return `<div class="habit-quick-card ${done ? 'is-done' : ''}" onclick="toggleHabitLog('${h.id}', '${td}', this.querySelector('.habit-check'))">
          <div style="display:flex; align-items:center; gap:10px; min-width:0;">
            <span style="font-size:22px;">${h.emoji || '✅'}</span>
            <div style="min-width:0;">
              <div style="font-size:13.5px; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escHtml(h.name)}</div>
              <div style="font-size:11px; color:var(--text-muted);">🔥 ${streak}d streak</div>
            </div>
          </div>
          <div class="habit-check ${done ? 'checked' : ''}"><span class="icon-glyph">${done ? '✓' : ''}</span></div>
        </div>`;
      }).join('');
    }
  }

  const container = document.getElementById('habitTrackerTable');
  if (!container) return;
  if (!STATE.habits.length) {
    container.innerHTML = `<div class="empty-state"><span>🌱</span><p>No habits added yet. Add one above to start earning EXP!</p></div>`;
    return;
  }
  const dayHeaders = days.map(d => { const dt = new Date(d + 'T12:00:00'); const n = dt.getDate(); const isT = d === td; return `<th style="${isT ? 'color:var(--accent);font-weight:800;' : ''}">${n}</th>`; }).join('');
  const rows = STATE.habits.map(h => {
    const streak = calculateHabitStreak(h.id);
    const longest = calculateLongestHabitStreak(h.id);
    const shownStreak = Math.max(streak, longest);
    const dayCells = days.map(d => {
      const key = `${h.id}_${d}`; const logVal = STATE.habitLogs[key]; const future = d > td;
      const checked = logVal === 'done' || logVal === true;
      const skipped = logVal === 'skipped';
      const cls = checked ? 'checked' : skipped ? 'skipped' : '';
      const icon = checked ? '✓' : skipped ? '✗' : '';
      return `<td><div class="habit-check ${cls} ${future ? 'future' : ''}" ${future ? '' : 'onclick="toggleHabitLog(\'' + h.id + '\',\'' + d + '\', this)"'}><span class="icon-glyph">${icon}</span></div></td>`;
    }).join('');
    return `<tr><td class="habit-name-cell"><span style="font-size:16px;margin-right:6px">${h.emoji || '✅'}</span>${escHtml(h.name)}</td>${dayCells}<td class="habit-streak-cell" title="Active: ${streak}d • Best: ${longest}d">🔥 ${shownStreak}</td><td><div class="habit-actions"><button class="icon-btn" onclick="editHabit('${h.id}')">✏️</button><button class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deleteHabit', h.id)}>🗑️</button></div></td></tr>`;
  }).join('');
  container.innerHTML = `<table class="habit-table"><thead><tr><th style="text-align:left;padding-left:14px;">Habit</th>${dayHeaders}<th>Streak</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderHabitStatsMenu() {
  const ov = document.getElementById('habitStatsOverview');
  const rewEl = document.getElementById('habitRewardsList');
  const perEl = document.getElementById('habitPerHabitStats');
  if (!ov) return;

  const td = today();
  const totalHabits = STATE.habits.length;
  const doneToday = STATE.habits.filter(h => STATE.habitLogs[`${h.id}_${td}`] === 'done' || STATE.habitLogs[`${h.id}_${td}`] === true).length;
  const todayRate = totalHabits ? Math.round((doneToday / totalHabits) * 100) : 0;
  const g = STATE.habitGamification;

  // 30-day data
  const labels = [];
  const counts = [];
  let sumRate = 0;
  for (let i = 29; i >= 0; i--) {
    const ds = addDaysToDateStr(td, -i);
    const doneCount = STATE.habits.filter(h => STATE.habitLogs[`${h.id}_${ds}`] === 'done' || STATE.habitLogs[`${h.id}_${ds}`] === true).length;
    labels.push(ds.slice(5));
    counts.push(doneCount);
    if (totalHabits) sumRate += (doneCount / totalHabits) * 100;
  }
  const avg30 = Math.round(sumRate / 30);

  ov.innerHTML = `
    <div class="stat-card"><div class="stat-icon">✅</div><div class="stat-content"><div class="stat-value">${todayRate}%</div><div class="stat-label">Today's Completion</div></div></div>
    <div class="stat-card"><div class="stat-icon">📅</div><div class="stat-content"><div class="stat-value">${avg30}%</div><div class="stat-label">30-Day Consistency</div></div></div>
    <div class="stat-card"><div class="stat-icon">⚡</div><div class="stat-content"><div class="stat-value">Lvl ${g.level}</div><div class="stat-label">${getHabitRankTitle(g.level)}</div></div></div>
    <div class="stat-card"><div class="stat-icon">🎯</div><div class="stat-content"><div class="stat-value">${g.totalChecks || 0}</div><div class="stat-label">Total Check-ins</div></div></div>
  `;

  drawBarChart('habitConsistencyChart', labels, counts, getThemeAccent(), 'Completed');

  if (rewEl) {
    rewEl.innerHTML = HABIT_REWARD_CATALOG.map(r => {
      const unlocked = (g.rewardsUnlocked || []).includes(r.id);
      const reqText = unlocked ? 'Unlocked ✓' : (r.reqStreak ? `Reach ${r.reqStreak}d streak` : r.reqChecks ? `Complete ${r.reqChecks} check-in` : `Reach Level ${r.reqLevel}`);
      return `<div class="habit-reward-chip ${unlocked ? '' : 'locked'}">
        <span style="font-size:20px;">${r.icon}</span>
        <div>
          <div>${r.label}</div>
          <div style="font-size:10.5px; color:var(--text-muted);">${reqText}</div>
        </div>
      </div>`;
    }).join('');
  }

  if (perEl) {
    if (!STATE.habits.length) {
      perEl.innerHTML = `<div class="empty-state"><span>📊</span><p>Add habits to inspect per-habit analytics.</p></div>`;
    } else {
      perEl.innerHTML = `<div class="exercise-list">${STATE.habits.map(h => {
        const streak = calculateHabitStreak(h.id);
        let hits = 0;
        for (let i = 0; i < 30; i++) {
          const ds = addDaysToDateStr(td, -i);
          if (STATE.habitLogs[`${h.id}_${ds}`] === 'done' || STATE.habitLogs[`${h.id}_${ds}`] === true) hits++;
        }
        const pct = Math.round((hits / 30) * 100);
        return `<div style="display:flex; align-items:center; gap:12px; padding:10px 12px; background:var(--bg-tertiary); border-radius:var(--radius);">
          <span style="font-size:20px;">${h.emoji || '✅'}</span>
          <div style="flex:1;">
            <div style="font-weight:700; font-size:13.5px;">${escHtml(h.name)}</div>
            <div style="font-size:11.5px; color:var(--text-muted);">${hits}/30 days (${pct}%) • 🔥 ${streak}d streak</div>
          </div>
          <div style="width:100px; height:7px; background:var(--bg-secondary); border-radius:99px; overflow:hidden;">
            <div style="width:${pct}%; height:100%; background:var(--accent);"></div>
          </div>
        </div>`;
      }).join('')}</div>`;
    }
  }
}

function renderHabitManageMenu() {
  const list = document.getElementById('habitManageList');
  if (!list) return;
  if (!STATE.habits.length) {
    list.innerHTML = `<div class="empty-state"><span>⚙️</span><p>No habits created yet.</p></div>`;
    return;
  }
  list.innerHTML = STATE.habits.map(h => {
    const streak = calculateHabitStreak(h.id);
    return `<div class="exercise-row" style="grid-template-columns: auto 1fr auto auto;">
      <span style="font-size:22px;">${h.emoji || '✅'}</span>
      <div>
        <div class="ex-name">${escHtml(h.name)}</div>
        <div style="font-size:11px; color:var(--text-muted);">Current streak: 🔥 ${streak} days</div>
      </div>
      <button class="btn btn-sm btn-outline" onclick="editHabit('${h.id}')">✏️ Edit</button>
      <button class="btn btn-sm btn-danger hold-delete-btn" ${holdDeleteAttrs('deleteHabit', h.id)}>🗑️ Delete</button>
    </div>`;
  }).join('');
}

function renderHabitLeaderboardMenu() {
  const panel = document.getElementById('habitLeaderboardPanel');
  if (!panel) return;
  const g = STATE.habitGamification;
  const bestStreak = (STATE.habits || []).reduce((m, h) => Math.max(m, calculateHabitStreak(h.id)), 0);
  panel.innerHTML = `
    <div style="font-size:52px; margin-bottom:10px;">🚧🏆</div>
    <h2 style="font-size:20px; font-weight:800; margin-bottom:8px;">Leaderboard — Work in Progress</h2>
    <p style="color:var(--text-muted); max-width:460px; margin:0 auto 22px; font-size:14px;">
      Global &amp; friend habit leaderboards are currently under construction and will be adding in future updates! Keep grinding your streaks and EXP to lock in a high rank.
    </p>
    <div style="display:inline-flex; gap:18px; flex-wrap:wrap; background:var(--bg-tertiary); padding:14px 22px; border-radius:var(--radius-lg); border:1px solid var(--border);">
      <div><div style="font-size:11px; color:var(--text-muted); text-transform:uppercase;">Your Level</div><div style="font-size:20px; font-weight:800;">Lvl ${g.level}</div></div>
      <div><div style="font-size:11px; color:var(--text-muted); text-transform:uppercase;">Current XP</div><div style="font-size:20px; font-weight:800; color:var(--accent);">${g.xp}</div></div>
      <div><div style="font-size:11px; color:var(--text-muted); text-transform:uppercase;">Best Streak</div><div style="font-size:20px; font-weight:800;">🔥 ${bestStreak}d</div></div>
    </div>
  `;
}
function deleteHabit(id) {
  STATE.habits = STATE.habits.filter(h => h.id !== id);
  Object.keys(STATE.habitLogs).filter(k => k.startsWith(id + '_')).forEach(k => delete STATE.habitLogs[k]);
  save(); renderHabits(); renderDashboard(); showToast('Removed', 'info');
}
function editHabit(id) {
  const h = STATE.habits.find(x => x.id === id);
  if (h) openModal('Edit Habit', buildHabitForm(h));
}
function buildHabitForm(h = {}) {
  if (!STATE.customEmojis) STATE.customEmojis = ['✅', '📚', '💪', '🧘', '💧', '🏃', '🥗', '😴', '✍️', '🎯', '🧠', '🎵', '🌿', '☀️', '🚴', '🍔', '🚌', '🎮', '📦', '🏋️', '❤️', '🏸', '✈️', '👗', '🛒', '💊', '🎉', '💸'];

  const emojiHtml = STATE.customEmojis.map((e, i) => `<button type="button" style="font-size:20px;padding:4px;border-radius:6px;border:2px solid ${h.emoji === e ? 'var(--accent)' : 'transparent'};background:var(--bg-tertiary);cursor:pointer;" onclick="selectEmoji(this,'${e}')" oncontextmenu="removeHabitEmoji(${i}, '${h.id || ''}'); return false;" data-emoji="${e}" title="Right-click to remove">${e}</button>`).join('');

  return `<div class="form-group"><label class="form-label">Habit Name *</label><input class="form-input" id="f_name" value="${escHtml(h.name || '')}" placeholder="e.g. Read for 30 mins"/></div>
    <div class="form-group"><label class="form-label">Emoji</label>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;font-size:12px;color:var(--text-muted);">
        <span>Select an emoji (Right-click to remove):</span>
        <div style="display:flex;gap:4px;">
          <input type="text" id="f_newHabitEmoji" placeholder="😀" style="width:36px;padding:2px;font-size:14px;border:1px solid var(--border);border-radius:4px;background:var(--bg-primary);color:var(--text-primary);text-align:center;" />
          <button type="button" class="btn btn-sm btn-outline" style="padding:2px 8px;" onclick="addHabitEmoji('${h.id || ''}')">+</button>
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;" id="emojiPicker">${emojiHtml}</div>
      <input type="hidden" id="f_emoji" value="${h.emoji || '✅'}"/>
    </div>
    <div class="form-actions" style="justify-content: ${h.id ? 'space-between' : 'flex-end'}">
      ${h.id ? `<button type="button" class="btn btn-danger hold-delete-btn" ${holdDeleteAttrs('deleteHabitAndClose', h.id)}>🗑️ Delete</button>` : ''}
      <div style="display:flex;gap:8px;">
        <button type="button" class="btn btn-outline" onclick="closeModal()">Cancel</button>
        <button type="button" class="btn btn-primary" onclick="saveHabit('${h.id || ''}', this)">Save</button>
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
function selectEmoji(btn, emoji) {
  document.querySelectorAll('#emojiPicker button').forEach(b => b.style.borderColor = 'transparent');
  btn.style.borderColor = 'var(--accent)';
  document.getElementById('f_emoji').value = emoji;
}
function saveHabit(id = '', btn = null) {
  const name = document.getElementById('f_name')?.value?.trim();
  if (!name) { showToast('Name required', 'error'); return; }
  const data = { id: id || genId(), name, emoji: document.getElementById('f_emoji')?.value || '✅' };
  const finish = () => {
    if (id) { const idx = STATE.habits.findIndex(h => h.id === id); if (idx >= 0) STATE.habits[idx] = data; } else STATE.habits.push(data);
    save(); closeModal(); renderHabits(); renderDashboard(); showToast('Saved!', 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Saved').then(finish);
  else finish();
}

// ==================== WORKOUT LAB (MacroFactor Workouts Inspired) ====================
let workoutSubTab = 'today';

const SPLIT_PRESETS = {
  ppl: {
    name: 'Push / Pull / Legs (Jeff Nippard Style)',
    days: {
      Mon: { label: 'Push (Chest/Shoulders/Tri)', exercises: [
        { id: 'ex_1', name: 'Incline Dumbbell Press', muscle: 'Chest', targetSets: 3, targetReps: 10, targetWeight: 25 },
        { id: 'ex_2', name: 'Overhead Cable Triceps Ext.', muscle: 'Triceps', targetSets: 3, targetReps: 12, targetWeight: 20 },
        { id: 'ex_3', name: 'Cable Lateral Raise', muscle: 'Shoulders', targetSets: 3, targetReps: 15, targetWeight: 7.5 },
      ]},
      Tue: { label: 'Pull (Back/Biceps)', exercises: [
        { id: 'ex_4', name: 'Lat Pulldown', muscle: 'Back', targetSets: 3, targetReps: 10, targetWeight: 50 },
        { id: 'ex_5', name: 'Chest-Supported Row', muscle: 'Back', targetSets: 3, targetReps: 10, targetWeight: 45 },
        { id: 'ex_6', name: 'Incline Dumbbell Curl', muscle: 'Biceps', targetSets: 3, targetReps: 12, targetWeight: 12 },
      ]},
      Wed: { label: 'Legs (Quads/Hams/Calves)', exercises: [
        { id: 'ex_7', name: 'Barbell Squat / Hack Squat', muscle: 'Quads', targetSets: 3, targetReps: 8, targetWeight: 70 },
        { id: 'ex_8', name: 'Romanian Deadlift', muscle: 'Hamstrings', targetSets: 3, targetReps: 10, targetWeight: 60 },
        { id: 'ex_9', name: 'Standing Calf Raise', muscle: 'Calves', targetSets: 3, targetReps: 15, targetWeight: 40 },
      ]},
      Thu: { label: 'Rest / Active Recovery', exercises: [] },
      Fri: { label: 'Upper Hypertrophy', exercises: [
        { id: 'ex_10', name: 'Flat Bench Press', muscle: 'Chest', targetSets: 3, targetReps: 8, targetWeight: 60 },
        { id: 'ex_11', name: 'Seated Cable Row', muscle: 'Back', targetSets: 3, targetReps: 12, targetWeight: 45 },
      ]},
      Sat: { label: 'Lower Hypertrophy', exercises: [
        { id: 'ex_12', name: 'Leg Press', muscle: 'Quads', targetSets: 3, targetReps: 12, targetWeight: 100 },
        { id: 'ex_13', name: 'Seated Leg Curl', muscle: 'Hamstrings', targetSets: 3, targetReps: 12, targetWeight: 40 },
      ]},
      Sun: { label: 'Rest Day', exercises: [] },
    }
  },
  ul: {
    name: 'Upper / Lower 4-Day Split',
    days: {
      Mon: { label: 'Upper A', exercises: [
        { id: 'ul_1', name: 'Barbell Bench Press', muscle: 'Chest', targetSets: 3, targetReps: 8, targetWeight: 60 },
        { id: 'ul_2', name: 'Pull-Ups / Lat Pulldown', muscle: 'Back', targetSets: 3, targetReps: 10, targetWeight: 50 },
      ]},
      Tue: { label: 'Lower A', exercises: [
        { id: 'ul_3', name: 'Barbell Squat', muscle: 'Quads', targetSets: 3, targetReps: 8, targetWeight: 70 },
        { id: 'ul_4', name: 'Romanian Deadlift', muscle: 'Hamstrings', targetSets: 3, targetReps: 10, targetWeight: 60 },
      ]},
      Wed: { label: 'Rest', exercises: [] },
      Thu: { label: 'Upper B', exercises: [
        { id: 'ul_5', name: 'Overhead Press', muscle: 'Shoulders', targetSets: 3, targetReps: 8, targetWeight: 40 },
        { id: 'ul_6', name: 'Cable Row', muscle: 'Back', targetSets: 3, targetReps: 12, targetWeight: 45 },
      ]},
      Fri: { label: 'Lower B', exercises: [
        { id: 'ul_7', name: 'Leg Press', muscle: 'Quads', targetSets: 3, targetReps: 12, targetWeight: 100 },
        { id: 'ul_8', name: 'Lying Leg Curl', muscle: 'Hamstrings', targetSets: 3, targetReps: 12, targetWeight: 35 },
      ]},
      Sat: { label: 'Rest', exercises: [] },
      Sun: { label: 'Rest', exercises: [] },
    }
  },
  fb: {
    name: 'Full Body 3-Day Split',
    days: {
      Mon: { label: 'Full Body A', exercises: [
        { id: 'fb_1', name: 'Barbell Squat', muscle: 'Quads', targetSets: 3, targetReps: 8, targetWeight: 65 },
        { id: 'fb_2', name: 'Flat Dumbbell Press', muscle: 'Chest', targetSets: 3, targetReps: 10, targetWeight: 22.5 },
        { id: 'fb_3', name: 'Lat Pulldown', muscle: 'Back', targetSets: 3, targetReps: 10, targetWeight: 45 },
      ]},
      Tue: { label: 'Rest / Walk', exercises: [] },
      Wed: { label: 'Full Body B', exercises: [
        { id: 'fb_4', name: 'Romanian Deadlift', muscle: 'Hamstrings', targetSets: 3, targetReps: 8, targetWeight: 60 },
        { id: 'fb_5', name: 'Overhead Press', muscle: 'Shoulders', targetSets: 3, targetReps: 10, targetWeight: 35 },
        { id: 'fb_6', name: 'Seated Cable Row', muscle: 'Back', targetSets: 3, targetReps: 12, targetWeight: 45 },
      ]},
      Thu: { label: 'Rest', exercises: [] },
      Fri: { label: 'Full Body C', exercises: [
        { id: 'fb_7', name: 'Incline Bench Press', muscle: 'Chest', targetSets: 3, targetReps: 10, targetWeight: 50 },
        { id: 'fb_8', name: 'Leg Press', muscle: 'Quads', targetSets: 3, targetReps: 12, targetWeight: 95 },
        { id: 'fb_9', name: 'Dumbbell Lateral Raise', muscle: 'Shoulders', targetSets: 3, targetReps: 15, targetWeight: 8 },
      ]},
      Sat: { label: 'Active Recovery', exercises: [] },
      Sun: { label: 'Rest', exercises: [] },
    }
  },
  arnold: {
    name: 'Arnold Split (Chest/Back, Arms/Shoulders, Legs)',
    days: {
      Mon: { label: 'Chest & Back A', exercises: [
        { id: 'ar_1', name: 'Flat Bench Press', muscle: 'Chest', targetSets: 3, targetReps: 8, targetWeight: 60 },
        { id: 'ar_2', name: 'Barbell Bent-Over Row', muscle: 'Back', targetSets: 3, targetReps: 10, targetWeight: 55 },
      ]},
      Tue: { label: 'Shoulders & Arms A', exercises: [
        { id: 'ar_3', name: 'Overhead Dumbbell Press', muscle: 'Shoulders', targetSets: 3, targetReps: 10, targetWeight: 20 },
        { id: 'ar_4', name: 'EZ-Bar Curl', muscle: 'Biceps', targetSets: 3, targetReps: 12, targetWeight: 22.5 },
        { id: 'ar_5', name: 'Cable Triceps Pushdown', muscle: 'Triceps', targetSets: 3, targetReps: 12, targetWeight: 25 },
      ]},
      Wed: { label: 'Legs A', exercises: [
        { id: 'ar_6', name: 'Barbell Squat', muscle: 'Quads', targetSets: 3, targetReps: 8, targetWeight: 70 },
        { id: 'ar_7', name: 'Leg Curl', muscle: 'Hamstrings', targetSets: 3, targetReps: 12, targetWeight: 40 },
      ]},
      Thu: { label: 'Chest & Back B', exercises: [
        { id: 'ar_8', name: 'Incline Dumbbell Press', muscle: 'Chest', targetSets: 3, targetReps: 10, targetWeight: 25 },
        { id: 'ar_9', name: 'Lat Pulldown', muscle: 'Back', targetSets: 3, targetReps: 10, targetWeight: 50 },
      ]},
      Fri: { label: 'Shoulders & Arms B', exercises: [
        { id: 'ar_10', name: 'Cable Lateral Raise', muscle: 'Shoulders', targetSets: 3, targetReps: 15, targetWeight: 7.5 },
        { id: 'ar_11', name: 'Hammer Curl', muscle: 'Biceps', targetSets: 3, targetReps: 12, targetWeight: 14 },
      ]},
      Sat: { label: 'Legs B', exercises: [
        { id: 'ar_12', name: 'Romanian Deadlift', muscle: 'Hamstrings', targetSets: 3, targetReps: 10, targetWeight: 60 },
        { id: 'ar_13', name: 'Leg Extension', muscle: 'Quads', targetSets: 3, targetReps: 12, targetWeight: 45 },
      ]},
      Sun: { label: 'Rest Day', exercises: [] },
    }
  }
};

function getWeightUnit() { return STATE.workout?.weightUnit || 'kg'; }
function setWorkoutUnit(unit, btn = null) {
  STATE.workout.weightUnit = unit === 'lbs' ? 'lbs' : 'kg';
  document.querySelectorAll('#workoutUnitGroup .filter-btn').forEach(b => b.classList.toggle('active', b.dataset.unit === STATE.workout.weightUnit));
  if (btn) pulseConfirm(btn);
  save();
  renderWorkoutSubTab(STATE.workoutSubTab || 'today');
  requestAnimationFrame(() => refreshAllPillGliders());
}

function renderWorkout() {
  renderWorkoutSubTab(STATE.workoutSubTab || 'today');
}

function setWorkoutSubTab(tab) {
  if (tab === 'machines') tab = 'plan';
  STATE.workoutSubTab = tab;
  document.querySelectorAll('#workoutSubTabs .sub-tab').forEach(b => b.classList.toggle('active', b.dataset.subtab === tab));
  document.querySelectorAll('#view-workout .subtab-panel').forEach(p => p.classList.toggle('active', p.id === `subtab-${tab}`));
  renderWorkoutSubTab(tab);
  requestAnimationFrame(() => {
    refreshAllPillGliders();
    initRubberBandScroll();
  });
}

function renderWorkoutSubTab(tab) {
  switch (tab) {
    case 'today': renderWorkoutToday(); break;
    case 'plan': renderWorkoutPlan(); break;
    case 'progress': renderWorkoutProgress(); break;
    case 'activities': renderActivities(); break;
    case 'history': renderWorkoutHistory(); break;
    default: renderWorkoutToday(); break;
  }
}

function buildBlankSplitDays() {
  const dows = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const days = {};
  dows.forEach(d => { days[d] = { label: 'Rest Day', exercises: [] }; });
  return days;
}

function ensureWorkoutSplit() {
  if (!STATE.workout.splits) STATE.workout.splits = [];
  if (STATE.workout.splits.length === 0) {
    if (STATE.workout.split && STATE.workout.split.days) {
      const migrated = Object.assign({ id: STATE.workout.split.id || genId() }, STATE.workout.split);
      STATE.workout.splits.push(migrated);
    } else {
      const legacy = STATE.workout.plans?.find(p => p.id === STATE.workout.activePlanId) || STATE.workout.plans?.[0];
      const dows = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const days = {};
      dows.forEach(d => {
        const exList = legacy?.days?.[d] || [];
        days[d] = {
          label: exList.length ? `${d} Session` : 'Rest Day',
          exercises: exList.map(ex => ({
            id: genId(),
            name: ex.machineName || ex.name || 'Exercise',
            muscle: 'General',
            targetSets: ex.targetSets || 3,
            targetReps: ex.targetReps || 10,
            targetWeight: ex.targetWeight || 0
          }))
        };
      });
      STATE.workout.splits.push({ id: genId(), name: legacy?.name || 'My Custom Split', days });
    }
  }
  let active = STATE.workout.splits.find(s => s.id === STATE.workout.activeSplitId);
  if (!active) {
    active = STATE.workout.splits[0];
    STATE.workout.activeSplitId = active.id;
  }
  STATE.workout.split = active;
  return active;
}

// ---- BODYWEIGHT SECTION (MacroFactor Stepper + 7-Day Trend) ----
function renderBodyweightHero() {
  const card = document.getElementById('bodyweightHeroCard');
  if (!card) return;
  const unit = getWeightUnit();
  const logs = [...(STATE.workout.bodyweightLogs || [])].sort((a, b) => b.date.localeCompare(a.date));
  const latest = logs[0];
  const prev = logs[1];
  const latestVal = latest ? parseFloat(latest.weight) : 70;
  const delta = latest && prev ? (latestVal - parseFloat(prev.weight)) : null;
  const last7 = logs.slice(0, 7);
  const avg7 = last7.length ? (last7.reduce((s, l) => s + parseFloat(l.weight), 0) / last7.length) : null;

  const deltaHtml = delta === null ? '' : `<span class="bw-delta-pill">${delta > 0 ? '+' : ''}${delta.toFixed(1)} ${unit} vs last</span>`;
  card.innerHTML = `
    <div>
      <div style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.06em; color:var(--text-muted); margin-bottom:4px;">⚖️ Current Bodyweight</div>
      <div class="bw-main-stat">
        <span class="bw-value">${latest ? latestVal.toFixed(1) : '—'} <span style="font-size:16px; font-weight:600; color:var(--text-muted);">${unit}</span></span>
        ${deltaHtml}
      </div>
      <div style="font-size:12px; color:var(--text-muted); margin-top:4px;">
        ${avg7 !== null ? `7-day avg: <strong>${avg7.toFixed(1)} ${unit}</strong> • Last weighed ${formatDate(latest.date)}` : 'Enter your current bodyweight to track MacroFactor-style trend'}
      </div>
    </div>
    <div class="bw-entry-controls">
      <input type="date" id="bwEntryDate" class="form-input" value="${today()}" style="width:auto; padding:7px 10px; font-size:12.5px;" />
      <div class="bw-stepper-group">
        <button type="button" class="bw-step-btn" onclick="stepBodyweightInput(-0.5)">−0.5</button>
        <input type="number" step="0.1" id="bwEntryInput" class="bw-step-input" value="${latest ? latestVal.toFixed(1) : ''}" placeholder="70.0" />
        <button type="button" class="bw-step-btn" onclick="stepBodyweightInput(0.5)">+0.5</button>
      </div>
      <button type="button" class="btn btn-primary btn-sm" onclick="saveBodyweightEntry(this)">Log Weight</button>
    </div>
  `;
}

function stepBodyweightInput(delta) {
  const inp = document.getElementById('bwEntryInput');
  if (!inp) return;
  const cur = parseFloat(inp.value) || 70;
  inp.value = Math.max(20, cur + delta).toFixed(1);
  pulseConfirm(inp.parentElement);
}

function saveBodyweightEntry(btn = null) {
  const val = parseFloat(document.getElementById('bwEntryInput')?.value);
  const date = document.getElementById('bwEntryDate')?.value || today();
  if (isNaN(val) || val <= 0) { showToast('Enter a valid bodyweight', 'error'); return; }
  const unit = getWeightUnit();
  const finish = () => {
    const idx = STATE.workout.bodyweightLogs.findIndex(x => x.date === date);
    const entry = { id: genId(), date, weight: Number(val.toFixed(1)), unit };
    if (idx >= 0) STATE.workout.bodyweightLogs[idx] = entry;
    else STATE.workout.bodyweightLogs.push(entry);
    save();
    renderBodyweightHero();
    if (STATE.workoutSubTab === 'progress') renderWorkoutProgress();
    showToast(`Bodyweight logged: ${entry.weight} ${unit}`, 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Logged').then(finish);
  else finish();
}

function deleteBodyweightLog(id) {
  STATE.workout.bodyweightLogs = (STATE.workout.bodyweightLogs || []).filter(x => x.id !== id);
  save(); renderBodyweightHero(); renderWorkoutProgress(); showToast('Removed', 'info');
}

// ---- PROGRESSIVE OVERLOAD INTELLIGENCE ----
function calcE1RM(weight, reps) {
  if (!weight || !reps) return 0;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

function evaluateProgressiveOverload(sets, prevLog, targetReps = 10) {
  const valid = (sets || []).filter(s => (parseFloat(s.weight) > 0 || parseInt(s.reps) > 0));
  if (!valid.length) return { status: 'baseline', badge: 'Enter Sets', feedback: 'Enter weight & reps above to get live progressive overload evaluation.' };

  const curVol = valid.reduce((sum, s) => sum + ((parseFloat(s.weight) || 0) * (parseInt(s.reps) || 0)), 0);
  const curBest1RM = valid.reduce((mx, s) => Math.max(mx, calcE1RM(parseFloat(s.weight) || 0, parseInt(s.reps) || 0)), 0);
  const allHitTarget = valid.every(s => (parseInt(s.reps) || 0) >= (parseInt(targetReps) || 8));
  const unit = getWeightUnit();
  const inc = unit === 'lbs' ? 5 : 2.5;

  if (!prevLog || !prevLog.sets || !prevLog.sets.length) {
    if (allHitTarget) {
      return {
        status: 'target',
        badge: 'Baseline + Target Hit',
        feedback: `Solid baseline! All sets hit ${targetReps}+ reps — try +${inc} ${unit} next session.`
      };
    }
    return { status: 'baseline', badge: 'Baseline Recorded', feedback: 'Baseline logged. Aim to beat total reps or add weight next session!' };
  }

  const prevVol = prevLog.volume || prevLog.sets.reduce((sum, s) => sum + ((parseFloat(s.weight) || 0) * (parseInt(s.reps) || 0)), 0);
  const prev1RM = prevLog.best1RM || prevLog.sets.reduce((mx, s) => Math.max(mx, calcE1RM(parseFloat(s.weight) || 0, parseInt(s.reps) || 0)), 0);
  const volDiffPct = prevVol > 0 ? ((curVol - prevVol) / prevVol) * 100 : 0;
  const rmDiffPct = prev1RM > 0 ? ((curBest1RM - prev1RM) / prev1RM) * 100 : 0;

  if (curBest1RM > prev1RM * 1.01 || curVol > prevVol * 1.02) {
    return {
      status: 'great',
      badge: `🟢 Progressive Overload (+${Math.max(volDiffPct, rmDiffPct).toFixed(1)}%)`,
      feedback: allHitTarget
        ? `Strong progression! Volume up ${volDiffPct.toFixed(1)}% & top target reps cleared — increase load by +${inc} ${unit} next session.`
        : `Great overload! Est. 1RM is ${curBest1RM.toFixed(1)} ${unit} (+${rmDiffPct.toFixed(1)}%). Keep building reps toward ${targetReps}.`
    };
  }
  if (allHitTarget && curVol >= prevVol * 0.99) {
    return {
      status: 'target',
      badge: '🔵 Target Reps Cleared',
      feedback: `Good work hitting ${targetReps} reps across sets! Recommendation: Bump weight by +${inc} ${unit} next workout.`
    };
  }
  if (curVol >= prevVol * 0.96 && curBest1RM >= prev1RM * 0.97) {
    return {
      status: 'steady',
      badge: '🟡 Matching Previous',
      feedback: `Matched previous session (${prevVol.toFixed(0)} ${unit} vol). Push for +1 rep on Set 1 next time to drive growth.`
    };
  }
  return {
    status: 'low',
    badge: `🟠 Below Previous (${volDiffPct.toFixed(1)}%)`,
    feedback: `Output dipped vs last session (${prevVol.toFixed(0)} ${unit} vol). Focus on recovery/sleep and hold weight steady rather than adding load.`
  };
}

// ---- TODAY / TRAIN ----
window._activeTrainDow = null;

function renderWorkoutToday() {
  document.querySelectorAll('#workoutUnitGroup .filter-btn').forEach(b => b.classList.toggle('active', b.dataset.unit === getWeightUnit()));
  renderBodyweightHero();

  const td = addDaysToDateStr(today(), STATE.workoutDateOffset || 0);
  const dow = dayOfWeek(td);
  const dayLabelEl = document.getElementById('workoutDayLabel');
  if (dayLabelEl) {
    dayLabelEl.textContent = (td === today() ? 'Today (' : '') + formatDate(td) + (td === today() ? ')' : '');
  }

  const split = ensureWorkoutSplit();
  const activeDow = window._activeTrainDow || dow;
  const splitDay = split.days[activeDow] || { label: 'Rest', exercises: [] };
  const unit = getWeightUnit();

  const coachEl = document.getElementById('workoutCoachContainer');
  if (coachEl) {
    const dows = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const dayOpts = dows.map(d => `<option value="${d}" ${d === activeDow ? 'selected' : ''}>${d}: ${escHtml(split.days[d]?.label || 'Rest')}</option>`).join('');

    const exCardsHtml = !splitDay.exercises?.length
      ? `<div class="empty-state"><span>😴</span><p>Rest day or no exercises in <strong>${escHtml(splitDay.label)}</strong>. Switch day above or configure in "My Split".</p></div>`
      : splitDay.exercises.map((ex, exIdx) => {
          // Find today's logged session for this exercise, plus previous session before td
          const todayLog = (STATE.workout.liftLogs || []).find(l => l.date === td && l.exerciseName === ex.name);
          const prevLogs = (STATE.workout.liftLogs || [])
            .filter(l => l.date < td && l.exerciseName === ex.name)
            .sort((a, b) => b.date.localeCompare(a.date));
          const prevLog = prevLogs[0];
          const numSets = Math.max(1, parseInt(ex.targetSets) || 3);

          const initialSets = todayLog?.sets?.length
            ? todayLog.sets
            : Array.from({ length: numSets }, (_, sIdx) => ({
                weight: prevLog?.sets?.[sIdx]?.weight ?? ex.targetWeight ?? 20,
                reps: prevLog?.sets?.[sIdx]?.reps ?? ex.targetReps ?? 10
              }));

          const evalRes = evaluateProgressiveOverload(todayLog ? todayLog.sets : initialSets, prevLog, ex.targetReps);
          const prevSummary = prevLog
            ? `Last (${formatDate(prevLog.date)}): ` + prevLog.sets.map(s => `${s.weight}${unit}×${s.reps}`).join(', ')
            : `Target: ${ex.targetSets} × ${ex.targetReps} reps @ ${ex.targetWeight || 0} ${unit}`;

          const setsHtml = initialSets.map((st, sIdx) => `
            <div class="set-entry-row" data-ex-idx="${exIdx}" data-set-idx="${sIdx}">
              <span class="set-num-pill">Set ${sIdx + 1}</span>
              <div class="macro-input-wrap">
                <button type="button" class="bw-step-btn" style="min-width:26px;min-height:26px;font-size:13px;" onclick="stepSetField(this, -2.5)">−</button>
                <input type="number" step="0.5" min="0" class="set-weight-input" value="${st.weight}" />
                <span class="macro-input-unit">${unit}</span>
                <button type="button" class="bw-step-btn" style="min-width:26px;min-height:26px;font-size:13px;" onclick="stepSetField(this, 2.5)">+</button>
              </div>
              <div class="macro-input-wrap">
                <button type="button" class="bw-step-btn" style="min-width:26px;min-height:26px;font-size:13px;" onclick="stepSetField(this, -1, true)">−</button>
                <input type="number" step="1" min="0" class="set-reps-input" value="${st.reps}" />
                <span class="macro-input-unit">reps</span>
                <button type="button" class="bw-step-btn" style="min-width:26px;min-height:26px;font-size:13px;" onclick="stepSetField(this, 1, true)">+</button>
              </div>
            </div>
          `).join('');

          return `<div class="train-exercise-card" id="trainCard_${exIdx}">
            <div class="train-ex-head">
              <div>
                <div class="train-ex-title">${escHtml(ex.name)} <span class="tag tag-not-started" style="margin-left:6px;">${escHtml(ex.muscle || 'Strength')}</span></div>
                <div class="train-ex-meta">${prevSummary}</div>
              </div>
              <span class="overload-badge ${evalRes.status}" id="overloadBadge_${exIdx}">${evalRes.badge}</span>
            </div>
            <div class="overload-coach-tip" id="overloadTip_${exIdx}">${evalRes.feedback}</div>
            <div class="set-entry-grid" id="setGrid_${exIdx}">${setsHtml}</div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <button type="button" class="btn btn-sm btn-outline" onclick="addQuickSetRow(${exIdx})">+ Add Set</button>
              <button type="button" class="btn btn-sm btn-primary" onclick="saveExerciseWorkoutLog('${td}', '${activeDow}', ${exIdx}, this)">${todayLog ? '✓ Update & Analyze' : 'Save Exercise Log'}</button>
            </div>
          </div>`;
        }).join('');

    const splits = STATE.workout.splits || [split];
    const splitOpts = splits.map(s => `<option value="${s.id}" ${s.id === split.id ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('');

    coachEl.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div class="card-header" style="flex-wrap:wrap; gap:10px;">
          <div>
            <h2>🏋️ ${escHtml(split.name)} — ${escHtml(splitDay.label)}</h2>
            <div style="font-size:12px; color:var(--text-muted);">Log your actual weights &amp; reps to evaluate progressive overload</div>
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            ${splits.length > 1 ? `<select class="filter-select" onchange="switchActiveSplit(this.value)" title="Switch active workout split">${splitOpts}</select>` : ''}
            <select class="filter-select" onchange="window._activeTrainDow=this.value; renderWorkoutToday();">${dayOpts}</select>
            <button class="btn btn-sm btn-outline" onclick="setWorkoutSubTab('plan')">Manage Splits</button>
          </div>
        </div>
        <div class="train-split-grid">${exCardsHtml}</div>
      </div>
      ${renderWorkoutCheckinCard(td, splitDay.label)}
    `;
  }

  // Legacy quick gym log card
  const gymEl = document.getElementById('todayGymLog');
  const gymLog = STATE.workout.gymLogs.filter(g => g.date === td);
  if (gymEl) {
    if (gymLog.length === 0) {
      gymEl.innerHTML = `<div class="empty-state"><span>🏋️</span><p>No custom gym log for ${formatDate(td)}.</p></div>`;
    } else {
      gymEl.innerHTML = gymLog.map(g => `
        <div class="gym-log-entry">
          <div class="gym-log-header">
            <div class="gym-log-title">🏋️ Custom Session</div>
            <div style="display:flex;gap:6px;">
              <button class="btn btn-sm btn-outline" onclick="editGymLog('${g.id}')">✏️</button>
              <button class="btn btn-sm btn-danger hold-delete-btn" ${holdDeleteAttrs('deleteGymLog', g.id)}>🗑️</button>
            </div>
          </div>
          <div class="gym-log-meta"><span>⏱️ ${g.duration || '?'} min</span>${g.calories ? `<span>🔥 ${g.calories} cal</span>` : ''}</div>
        </div>
      `).join('');
    }
  }

  renderTodayActivityChecklist(td);
}

function stepSetField(btn, delta, isInt = false) {
  const wrap = btn.closest('.macro-input-wrap');
  const inp = wrap?.querySelector('input');
  if (!inp) return;
  const cur = parseFloat(inp.value) || 0;
  const next = Math.max(0, cur + delta);
  inp.value = isInt ? Math.round(next) : Number(next.toFixed(1));
  pulseConfirm(wrap);
}

function addQuickSetRow(exIdx) {
  const grid = document.getElementById(`setGrid_${exIdx}`);
  if (!grid) return;
  const rows = grid.querySelectorAll('.set-entry-row');
  const last = rows[rows.length - 1];
  const lastW = last?.querySelector('.set-weight-input')?.value || 20;
  const lastR = last?.querySelector('.set-reps-input')?.value || 10;
  const unit = getWeightUnit();
  const sIdx = rows.length;
  const div = document.createElement('div');
  div.innerHTML = `<div class="set-entry-row" data-ex-idx="${exIdx}" data-set-idx="${sIdx}">
    <span class="set-num-pill">Set ${sIdx + 1}</span>
    <div class="macro-input-wrap">
      <button type="button" class="bw-step-btn" style="min-width:26px;min-height:26px;font-size:13px;" onclick="stepSetField(this, -2.5)">−</button>
      <input type="number" step="0.5" min="0" class="set-weight-input" value="${lastW}" />
      <span class="macro-input-unit">${unit}</span>
      <button type="button" class="bw-step-btn" style="min-width:26px;min-height:26px;font-size:13px;" onclick="stepSetField(this, 2.5)">+</button>
    </div>
    <div class="macro-input-wrap">
      <button type="button" class="bw-step-btn" style="min-width:26px;min-height:26px;font-size:13px;" onclick="stepSetField(this, -1, true)">−</button>
      <input type="number" step="1" min="0" class="set-reps-input" value="${lastR}" />
      <span class="macro-input-unit">reps</span>
      <button type="button" class="bw-step-btn" style="min-width:26px;min-height:26px;font-size:13px;" onclick="stepSetField(this, 1, true)">+</button>
    </div>
  </div>`;
  grid.appendChild(div.firstElementChild);
}

function saveExerciseWorkoutLog(date, dow, exIdx, btn = null) {
  const split = ensureWorkoutSplit();
  const ex = split.days[dow]?.exercises?.[exIdx];
  const grid = document.getElementById(`setGrid_${exIdx}`);
  if (!ex || !grid) return;

  const sets = [...grid.querySelectorAll('.set-entry-row')].map(row => ({
    weight: parseFloat(row.querySelector('.set-weight-input')?.value) || 0,
    reps: parseInt(row.querySelector('.set-reps-input')?.value) || 0,
  })).filter(s => s.weight > 0 || s.reps > 0);

  if (!sets.length) { showToast('Enter at least one set', 'error'); return; }

  const prevLog = (STATE.workout.liftLogs || [])
    .filter(l => l.date < date && l.exerciseName === ex.name)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const evalRes = evaluateProgressiveOverload(sets, prevLog, ex.targetReps);
  const volume = sets.reduce((sum, s) => sum + s.weight * s.reps, 0);
  const best1RM = sets.reduce((mx, s) => Math.max(mx, calcE1RM(s.weight, s.reps)), 0);

  const logObj = {
    id: genId(),
    date,
    splitDay: split.days[dow].label || dow,
    exerciseName: ex.name,
    muscle: ex.muscle || 'Strength',
    sets,
    volume: Number(volume.toFixed(1)),
    best1RM: Number(best1RM.toFixed(1)),
    unit: getWeightUnit(),
    status: evalRes.status,
    feedback: evalRes.feedback,
  };

  const finish = () => {
    const existingIdx = STATE.workout.liftLogs.findIndex(l => l.date === date && l.exerciseName === ex.name);
    if (existingIdx >= 0) STATE.workout.liftLogs[existingIdx] = logObj;
    else STATE.workout.liftLogs.push(logObj);
    save();
    renderWorkoutToday();
    renderDashboard();
    showToast(`${ex.name}: ${evalRes.badge}`, evalRes.status === 'low' ? 'warning' : 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Logged').then(finish);
  else finish();
}

function deleteLiftLog(id) {
  STATE.workout.liftLogs = (STATE.workout.liftLogs || []).filter(l => l.id !== id);
  save(); renderWorkoutHistory(); renderWorkoutProgress(); renderWorkoutToday(); showToast('Deleted', 'info');
}

// ---- DAILY WORKOUT NOTE & EVERYDAY CHECK-UP COACH ----
function renderWorkoutCheckinCard(td, splitLabel = '') {
  if (!STATE.workout.dailyNotes) STATE.workout.dailyNotes = {};
  const rec = STATE.workout.dailyNotes[td] || { note: '', mood: 'good', assessment: null, updatedAt: '' };
  const moods = [
    { id: 'strong', label: '💪 Felt Strong' },
    { id: 'good', label: '👍 Solid' },
    { id: 'tired', label: '😮‍💨 Tired / Low Sleep' },
    { id: 'sore', label: '🩹 Tight / Sore' },
  ];
  const moodHtml = moods.map(m => `<button type="button" class="checkin-mood-btn ${rec.mood === m.id ? 'active' : ''}" onclick="setWorkoutCheckinMood('${td}', '${m.id}', this)">${m.label}</button>`).join('');
  const a = rec.assessment;
  const resultHtml = a ? `
    <div class="checkin-result-box ${escHtml(a.tone || 'tone-good')}">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <strong style="font-size:14px;">${escHtml(a.verdict)}</strong>
        <span class="overload-badge ${escHtml(a.badgeClass || 'good')}">${escHtml(a.badge)}</span>
      </div>
      <p style="font-size:13px; color:var(--text-primary); margin-top:6px; line-height:1.45;">${escHtml(a.summary)}</p>
      ${a.suggestions?.length ? `<ul class="checkin-suggestions-list">${a.suggestions.map(s => `<li>${escHtml(s)}</li>`).join('')}</ul>` : ''}
    </div>
  ` : '';

  return `
    <div class="card workout-checkin-card">
      <div class="card-header" style="flex-wrap:wrap; gap:8px;">
        <div>
          <h2>📝 Daily Session Note &amp; Check-Up</h2>
          <div style="font-size:12px; color:var(--text-muted);">Jot how today felt &amp; what you did (${td === today() ? 'Today' : formatDate(td)}${splitLabel ? ` • ${escHtml(splitLabel)}` : ''}) — get a one-step gym coach check-up</div>
        </div>
        ${rec.updatedAt ? `<span style="font-size:11px; color:var(--text-muted);">Checked ${new Date(rec.updatedAt).toLocaleTimeString('en-IN', { timeZone: STATE.timezone || 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })}</span>` : ''}
      </div>
      <div class="checkin-mood-row" id="checkinMoodRow">${moodHtml}</div>
      <textarea id="workoutDailyNoteText" class="form-textarea" rows="2" oninput="if(!STATE.workout.dailyNotes)STATE.workout.dailyNotes={}; if(!STATE.workout.dailyNotes['${td}'])STATE.workout.dailyNotes['${td}']={mood:'good',assessment:null,updatedAt:''}; STATE.workout.dailyNotes['${td}'].note=this.value;" placeholder="How did today go? e.g. Bench felt smooth at 62.5kg, mild left shoulder tightness on set 3, slept 6h...">${escHtml(rec.note || '')}</textarea>
      <div style="display:flex; justify-content:flex-end; align-items:center; gap:10px; margin-top:10px;">
        <button type="button" class="btn btn-primary btn-sm" id="runWorkoutCheckinBtn" onclick="submitWorkoutDailyNote('${td}', this)">🧠 Save Note &amp; Get Check-Up</button>
      </div>
      <div id="workoutCheckinOutput">${resultHtml}</div>
    </div>
  `;
}

function setWorkoutCheckinMood(td, mood, btn = null) {
  if (!STATE.workout.dailyNotes) STATE.workout.dailyNotes = {};
  if (!STATE.workout.dailyNotes[td]) STATE.workout.dailyNotes[td] = { note: '', mood: 'good', assessment: null, updatedAt: '' };
  STATE.workout.dailyNotes[td].mood = mood;
  const noteInp = document.getElementById('workoutDailyNoteText');
  if (noteInp) STATE.workout.dailyNotes[td].note = noteInp.value;
  document.querySelectorAll('#checkinMoodRow .checkin-mood-btn').forEach(b => b.classList.remove('active'));
  if (btn) {
    btn.classList.add('active');
    pulseConfirm(btn);
  }
  save();
}

function evaluateDailyWorkoutCheckin(td, noteText, mood) {
  const txt = (noteText || '').toLowerCase();
  const unit = getWeightUnit();
  const dayLifts = (STATE.workout.liftLogs || []).filter(l => l.date === td);
  const dayGym = (STATE.workout.gymLogs || []).filter(g => g.date === td);
  const dayBad = (STATE.workout.badmintonLogs || []).filter(b => b.date === td);
  const dayAct = (STATE.workout.activityLogs || []).filter(a => a.date === td);

  const totalLiftSets = dayLifts.reduce((s, l) => s + (l.sets?.length || 0), 0);
  const totalVol = dayLifts.reduce((s, l) => s + (l.volume || 0), 0);
  const greatCount = dayLifts.filter(l => l.status === 'great' || l.status === 'good').length;
  const lowCount = dayLifts.filter(l => l.status === 'low').length;
  const activityMins = dayGym.reduce((s, g) => s + (g.duration || 0), 0) +
    dayBad.reduce((s, b) => s + (b.duration || 0), 0) +
    dayAct.reduce((s, a) => s + (a.duration || 0), 0);

  // Extract natural-language cues from the user's daily note
  const hasPain = /(pain|hurt|ache|tweak|pinch|sharp|cramp|tight|stiff|injur|sore shoulder|shoulder|elbow|wrist|knee|lower back|back tight|ankle)/i.test(txt);
  const hasFatigue = mood === 'tired' || /(tired|exhaust|sleep|slept [0-5]|insomnia|fatigue|drain|low energy|weak|heavy|burnout|sluggish|rough)/i.test(txt);
  const hasSore = mood === 'sore' || /(sore|doms|beat up|recovery|stiff)/i.test(txt);
  const hasStrong = mood === 'strong' || /(strong|easy|light|smooth|pump|pr|record|pb|crush|nail|clean|explosive|solid|felt good|great)/i.test(txt);
  const hasSkipped = /(skip|missed|short|rushed|half|cut short|didn't finish|did not finish|rest day|rested)/i.test(txt);
  const hasNutrition = /(hungry|fasted|no food|carbs|protein|water|dehydrat|cut|deficit)/i.test(txt);

  const liftNames = dayLifts.map(l => l.exerciseName).slice(0, 3).join(', ');
  const sessionDesc = dayLifts.length
    ? `You logged ${dayLifts.length} exercise(s) (${totalLiftSets} sets, ${totalVol.toFixed(0)} ${unit} vol: ${liftNames}${dayLifts.length > 3 ? '…' : ''}).`
    : (activityMins > 0 ? `You logged ${activityMins} min of training/activity today.` : 'You checked in on your session today.');

  const tomorrowDow = dayOfWeek(addDaysToDateStr(td, 1));
  const nextDayLabel = ensureWorkoutSplit().days[tomorrowDow]?.label || 'Tomorrow';
  const suggestions = [];

  if (hasPain) {
    suggestions.push('Next session: add 2 light feeder/warm-up sets and keep working sets at ~RPE 7 until tightness fades.');
    suggestions.push('Swap any painful bar path for a joint-friendly variation (e.g. neutral grip dumbbells or machine control) rather than pushing through pain.');
    if (hasFatigue) suggestions.push('Sleep + hydration check tonight — prioritize recovery over adding weight tomorrow.');
    return {
      verdict: 'Good Work Showing Up — Protect Joints First ⚡',
      badge: 'Recover & Adjust',
      badgeClass: 'match',
      tone: 'tone-recover',
      summary: `${sessionDesc} Your note flagged localized tension or discomfort, so the smart play today is preserving technique rather than forcing PRs.`,
      suggestions,
    };
  }

  if (lowCount > 0 || (hasFatigue && !hasStrong)) {
    suggestions.push('Hold current working weights next time and cap the top set 1–2 reps shy of failure (avoid grinding).');
    if (hasNutrition) suggestions.push('Pre-workout carbs (60–90 min before) + 500 ml water + electrolytes will help restore bar speed.');
    else suggestions.push(`Aim for 7.5–8.5h sleep tonight so recovery catches up before "${nextDayLabel}".`);
    if (dayLifts.length && lowCount > 0) suggestions.push('If fatigue lingers for 2 sessions in a row, drop 1 accessory set per muscle (mini-deload) and rebound.');
    return {
      verdict: 'Solid Maintenance Day — Manage Fatigue 🌿',
      badge: 'Smart Pacing',
      badgeClass: 'match',
      tone: 'tone-recover',
      summary: `${sessionDesc} Fatigue/lower output is normal occasionally; getting clean technique in keeps momentum intact without digging a recovery hole.`,
      suggestions,
    };
  }

  if (greatCount > 0 || hasStrong) {
    if (dayLifts.length) {
      suggestions.push(`Today went well — on your top set of ${dayLifts[0].exerciseName}, push +${unit === 'lbs' ? '5' : '2.5'} ${unit} OR +1–2 crisp reps next session.`);
    } else {
      suggestions.push('Carry this strong recovery into tomorrow’s compounds — film Set 1 to confirm clean tempo and full ROM.');
    }
    suggestions.push('Keep rest intervals steady (2–3 min on compounds, 60–90 sec on isolations) so performance gains are real.');
    if (hasSore) suggestions.push('Light walking & protein-rich meal post-session will speed clearance of soreness.');
    return {
      verdict: 'Today Was Great — Ready to Progress 🔥',
      badge: 'Progressive Win',
      badgeClass: 'great',
      tone: 'tone-push',
      summary: `${sessionDesc} Strong readiness + clean stimulus today means adaptation is trending upward.`,
      suggestions,
    };
  }

  if (hasSkipped && !dayLifts.length && activityMins === 0) {
    suggestions.push(`No stress on a lighter/off day — pick right back up cleanly with "${nextDayLabel}" tomorrow.`);
    suggestions.push('A 10–15 min brisk walk or mobility flow keeps consistency alive without CNS fatigue.');
    return {
      verdict: 'Rest & Reset Logged 🧘',
      badge: 'Recovery Day',
      badgeClass: 'good',
      tone: 'tone-great',
      summary: 'Taking intentional recovery or shortening a busy day is way better than missing the whole week.',
      suggestions,
    };
  }

  // Default steady / consistent day
  suggestions.push(dayLifts.length
    ? `Consistency banked — aim to beat today’s ${dayLifts[0].exerciseName} reps by +1 on Set 1 next week.`
    : `Log your working sets above on lifting days so overload trends pair cleanly with "${nextDayLabel}".`);
  suggestions.push('Hit daily protein (~1.6–2.2 g/kg bodyweight) and 7+ hours sleep to lock in today’s stimulus.');
  return {
    verdict: 'Solid Consistent Day 👍',
    badge: 'On Track',
    badgeClass: 'good',
    tone: 'tone-great',
    summary: `${sessionDesc} Steady sessions like today are what compound strength and muscle over months.`,
    suggestions,
  };
}

function submitWorkoutDailyNote(td, btn = null) {
  const txtEl = document.getElementById('workoutDailyNoteText');
  const note = txtEl ? txtEl.value.trim() : '';
  if (!STATE.workout.dailyNotes) STATE.workout.dailyNotes = {};
  const existing = STATE.workout.dailyNotes[td] || { mood: 'good' };
  const hasAnyLogsToday = (STATE.workout.liftLogs || []).some(l => l.date === td) ||
    (STATE.workout.gymLogs || []).some(g => g.date === td) ||
    (STATE.workout.badmintonLogs || []).some(b => b.date === td) ||
    (STATE.workout.activityLogs || []).some(a => a.date === td);

  if (!note && !hasAnyLogsToday) {
    showToast('Write a quick note about how today went first!', 'warning');
    txtEl?.focus();
    return;
  }

  const assessment = evaluateDailyWorkoutCheckin(td, note, existing.mood || 'good');
  const finish = () => {
    STATE.workout.dailyNotes[td] = {
      note,
      mood: existing.mood || 'good',
      assessment,
      updatedAt: new Date().toISOString(),
    };
    save();
    renderWorkoutToday();
    showToast('Daily check-up updated!', 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Checked Up').then(finish);
  else finish();
}

// ---- MY SPLIT BUILDER (CUSTOM SPLITS MANAGER) ----
function renderWorkoutPlan() {
  const container = document.getElementById('splitBuilderContainer');
  if (!container) return;
  const split = ensureWorkoutSplit();
  const splits = STATE.workout.splits || [split];
  const dows = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const unit = getWeightUnit();

  const splitPillsHtml = splits.map(s => `
    <button type="button" class="split-pill ${s.id === split.id ? 'active' : ''}" onclick="switchActiveSplit('${s.id}', this)">
      <span>🏋️ ${escHtml(s.name)}</span>
    </button>
  `).join('');

  const daysHtml = dows.map(dow => {
    const dayObj = split.days[dow] || { label: 'Rest', exercises: [] };
    const exListHtml = (dayObj.exercises || []).map((ex, idx) => `
      <div class="plan-exercise-tag" style="padding:7px 10px;">
        <div style="min-width:0;">
          <div style="font-weight:700; font-size:12.5px; color:var(--text-primary);">${escHtml(ex.name)}</div>
          <div style="font-size:11px; color:var(--text-muted);">${ex.targetSets} sets × ${ex.targetReps} reps @ ${ex.targetWeight || 0} ${unit}</div>
        </div>
        <button type="button" class="del-ex hold-delete-btn" ${holdDeleteAttrs('removeSplitExercise', dow, idx)}>✕</button>
      </div>
    `).join('');

    return `<div class="split-day-card">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
        <span style="font-size:12px; font-weight:800; color:var(--accent); text-transform:uppercase;">${dow}</span>
        <input type="text" class="form-input" style="padding:5px 8px; font-size:12.5px; font-weight:700;" value="${escHtml(dayObj.label || '')}" onchange="updateSplitDayLabel('${dow}', this.value)" placeholder="e.g. Push / Rest" />
      </div>
      <div style="display:flex; flex-direction:column; gap:6px;">${exListHtml || '<div style="font-size:12px;color:var(--text-muted);">Rest Day — no exercises</div>'}</div>
      <div class="plan-add-ex" onclick="openAddSplitExercise('${dow}')">+ Add Exercise to ${dow}</div>
    </div>`;
  }).join('');

  container.innerHTML = `
    <div class="card">
      <div class="split-selector-bar">
        ${splitPillsHtml}
        <button type="button" class="btn btn-sm btn-primary" onclick="openAddSplitModal()">+ Add New Split</button>
      </div>
      <div class="card-header" style="flex-wrap:wrap; gap:10px;">
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; flex:1;">
          <label class="form-label" style="margin:0;">Active Split:</label>
          <input type="text" class="form-input" style="max-width:280px; font-weight:700;" value="${escHtml(split.name)}" onchange="updateSplitName(this.value)" />
          ${splits.length > 1 ? `<button type="button" class="btn btn-sm btn-danger hold-delete-btn" ${holdDeleteAttrs('deleteSavedSplit', split.id)} title="Hold to delete this split">🗑️ Delete Split</button>` : ''}
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-outline" onclick="loadSplitPreset('ppl', this)">⚡ Jeff Nippard PPL</button>
          <button type="button" class="btn btn-sm btn-outline" onclick="loadSplitPreset('ul', this)">⚡ Upper / Lower</button>
          <button type="button" class="btn btn-sm btn-outline" onclick="loadSplitPreset('fb', this)">⚡ Full Body 3x</button>
        </div>
      </div>
      <div class="split-days-grid">${daysHtml}</div>
    </div>
  `;
}

function switchActiveSplit(splitId, btn = null) {
  const splits = STATE.workout.splits || [];
  const found = splits.find(s => s.id === splitId);
  if (!found) return;
  STATE.workout.activeSplitId = found.id;
  STATE.workout.split = found;
  if (btn) pulseConfirm(btn);
  save();
  renderWorkoutPlan();
  renderWorkoutToday();
}

function openAddSplitModal() {
  openModal('➕ Create New Workout Split', `
    <div class="form-group">
      <label class="form-label">Split Name *</label>
      <input class="form-input" id="f_newSplitName" placeholder="e.g. PPL x Arnold, 4-Day Torso/Limbs, Powerbuilding" />
    </div>
    <div class="form-group">
      <label class="form-label">Starting Template</label>
      <select class="form-select" id="f_newSplitTemplate">
        <option value="blank">📝 Blank 7-Day Split (Build from scratch)</option>
        <option value="ppl">⚡ Push / Pull / Legs (Jeff Nippard Style)</option>
        <option value="ul">⚡ Upper / Lower 4-Day Split</option>
        <option value="fb">⚡ Full Body 3-Day Split</option>
        <option value="arnold">⚡ Arnold Split (Chest/Back, Arms/Shoulders, Legs)</option>
      </select>
    </div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="createCustomSplit(this)">Create Split</button>
    </div>
  `);
}

function createCustomSplit(btn = null) {
  const nameInput = document.getElementById('f_newSplitName')?.value?.trim();
  const tplKey = document.getElementById('f_newSplitTemplate')?.value || 'blank';
  const preset = SPLIT_PRESETS[tplKey];
  const splitName = nameInput || preset?.name || `Custom Split ${(STATE.workout.splits?.length || 0) + 1}`;
  const finish = () => {
    ensureWorkoutSplit();
    const newSplit = {
      id: genId(),
      name: splitName,
      days: preset ? JSON.parse(JSON.stringify(preset.days)) : buildBlankSplitDays(),
    };
    STATE.workout.splits.push(newSplit);
    STATE.workout.activeSplitId = newSplit.id;
    STATE.workout.split = newSplit;
    save();
    closeModal();
    renderWorkoutPlan();
    renderWorkoutToday();
    showToast(`Split "${splitName}" created!`, 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Created').then(finish);
  else finish();
}

function deleteSavedSplit(splitId) {
  ensureWorkoutSplit();
  if ((STATE.workout.splits || []).length <= 1) {
    showToast('Keep at least one active split (add another split first)', 'warning');
    return;
  }
  STATE.workout.splits = STATE.workout.splits.filter(s => s.id !== splitId);
  STATE.workout.activeSplitId = STATE.workout.splits[0].id;
  STATE.workout.split = STATE.workout.splits[0];
  save();
  renderWorkoutPlan();
  renderWorkoutToday();
  showToast('Split deleted', 'info');
}

function updateSplitName(val) {
  const split = ensureWorkoutSplit();
  split.name = val.trim() || 'My Custom Split';
  save();
  renderWorkoutPlan();
  showToast('Split name updated', 'info');
}

function updateSplitDayLabel(dow, val) {
  const split = ensureWorkoutSplit();
  if (!split.days[dow]) split.days[dow] = { label: val, exercises: [] };
  split.days[dow].label = val.trim() || dow;
  save();
}

function loadSplitPreset(key, btn = null) {
  const preset = SPLIT_PRESETS[key];
  if (!preset) return;
  ensureWorkoutSplit();
  const existingPreset = STATE.workout.splits.find(s => s.name === preset.name);
  if (existingPreset) {
    existingPreset.days = JSON.parse(JSON.stringify(preset.days));
    STATE.workout.activeSplitId = existingPreset.id;
    STATE.workout.split = existingPreset;
  } else if (STATE.workout.splits.length === 1 && STATE.workout.splits[0].name === 'My Custom Split' && !Object.values(STATE.workout.splits[0].days || {}).some(d => d.exercises?.length)) {
    const first = STATE.workout.splits[0];
    first.name = preset.name;
    first.days = JSON.parse(JSON.stringify(preset.days));
    STATE.workout.split = first;
  } else {
    const added = { id: genId(), name: preset.name, days: JSON.parse(JSON.stringify(preset.days)) };
    STATE.workout.splits.push(added);
    STATE.workout.activeSplitId = added.id;
    STATE.workout.split = added;
  }
  save();
  renderWorkoutPlan();
  renderWorkoutToday();
  if (btn) pulseConfirm(btn);
  showToast(`Loaded "${preset.name}"`, 'success');
}

function openAddSplitExercise(dow) {
  const unit = getWeightUnit();
  openModal(`Add Exercise to ${dow}`, `
    <div class="form-group"><label class="form-label">Exercise Name *</label><input class="form-input" id="f_spExName" placeholder="e.g. Incline Dumbbell Press"/></div>
    <div class="form-group"><label class="form-label">Muscle Group</label><input class="form-input" id="f_spExMuscle" placeholder="e.g. Chest, Back, Quads"/></div>
    <div class="form-row-3">
      <div class="form-group"><label class="form-label">Target Sets</label><input class="form-input" type="number" min="1" id="f_spExSets" value="3"/></div>
      <div class="form-group"><label class="form-label">Target Reps</label><input class="form-input" type="number" min="1" id="f_spExReps" value="10"/></div>
      <div class="form-group"><label class="form-label">Start Weight (${unit})</label><input class="form-input" type="number" min="0" step="0.5" id="f_spExWeight" value="20"/></div>
    </div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveSplitExercise('${dow}', this)">Add to ${dow}</button>
    </div>
  `);
}

function saveSplitExercise(dow, btn = null) {
  const name = document.getElementById('f_spExName')?.value?.trim();
  if (!name) { showToast('Exercise name required', 'error'); return; }
  const finish = () => {
    const split = ensureWorkoutSplit();
    if (!split.days[dow]) split.days[dow] = { label: `${dow} Session`, exercises: [] };
    if (split.days[dow].label === 'Rest Day' || split.days[dow].label === 'Rest') split.days[dow].label = `${dow} Session`;
    split.days[dow].exercises.push({
      id: genId(),
      name,
      muscle: document.getElementById('f_spExMuscle')?.value?.trim() || 'Strength',
      targetSets: parseInt(document.getElementById('f_spExSets')?.value) || 3,
      targetReps: parseInt(document.getElementById('f_spExReps')?.value) || 10,
      targetWeight: parseFloat(document.getElementById('f_spExWeight')?.value) || 0,
    });
    save(); closeModal(); renderWorkoutPlan();
    showToast(`${name} added to ${dow}!`, 'success');
  };
  if (btn) runButtonProgress(btn, 160, '✓ Added').then(finish);
  else finish();
}

function removeSplitExercise(dow, idx) {
  const split = ensureWorkoutSplit();
  if (split.days[dow]?.exercises) {
    split.days[dow].exercises.splice(idx, 1);
    save(); renderWorkoutPlan(); showToast('Removed', 'info');
  }
}

// ---- PROGRESS & PRS ----
function renderWorkoutProgress() {
  const container = document.getElementById('workoutProgressContainer');
  if (!container) return;
  const bwLogs = [...(STATE.workout.bodyweightLogs || [])].sort((a, b) => a.date.localeCompare(b.date));
  const liftLogs = [...(STATE.workout.liftLogs || [])].sort((a, b) => a.date.localeCompare(b.date));
  const unit = getWeightUnit();

  const uniqueExercises = [...new Set(liftLogs.map(l => l.exerciseName))];
  const selectedEx = window._selectedProgressEx && uniqueExercises.includes(window._selectedProgressEx)
    ? window._selectedProgressEx
    : (uniqueExercises[0] || '');

  const prCards = uniqueExercises.slice(0, 6).map(exName => {
    const logs = liftLogs.filter(l => l.exerciseName === exName);
    const bestRm = Math.max(...logs.map(l => l.best1RM || 0));
    const bestVol = Math.max(...logs.map(l => l.volume || 0));
    return `<div class="stat-card">
      <div class="stat-icon">🏆</div>
      <div class="stat-content">
        <div class="stat-value" style="font-size:20px;">${bestRm.toFixed(1)} ${unit}</div>
        <div class="stat-label">${escHtml(exName)} (Est. 1RM)</div>
        <div style="font-size:11px; color:var(--text-muted);">Peak Vol: ${bestVol.toFixed(0)} ${unit}</div>
      </div>
    </div>`;
  }).join('');

  const bwListHtml = [...bwLogs].reverse().slice(0, 10).map(b => `
    <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 10px; background:var(--bg-tertiary); border-radius:var(--radius);">
      <span>📅 ${formatDate(b.date)} — <strong>${b.weight} ${b.unit || unit}</strong></span>
      <button type="button" class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deleteBodyweightLog', b.id)}>🗑️</button>
    </div>
  `).join('');

  container.innerHTML = `
    <div class="two-col">
      <div class="card">
        <div class="card-header"><h2>⚖️ Bodyweight Trend (${unit})</h2></div>
        <div style="overflow-x:auto;"><canvas id="bwProgressChart" height="220"></canvas></div>
        <div class="exercise-list" style="margin-top:8px;">${bwListHtml || '<div style="font-size:12px;color:var(--text-muted);">No bodyweight weigh-ins yet.</div>'}</div>
      </div>
      <div class="card">
        <div class="card-header" style="flex-wrap:wrap;">
          <h2>📈 Estimated 1RM Progression</h2>
          <select class="filter-select" onchange="window._selectedProgressEx=this.value; renderWorkoutProgress();">
            ${uniqueExercises.length ? uniqueExercises.map(ex => `<option value="${escHtml(ex)}" ${ex === selectedEx ? 'selected' : ''}>${escHtml(ex)}</option>`).join('') : '<option>No logged lifts yet</option>'}
          </select>
        </div>
        <div style="overflow-x:auto;"><canvas id="liftProgressChart" height="220"></canvas></div>
      </div>
    </div>
    <h3 style="margin:22px 0 12px; font-size:15px;">🏆 Personal Records &amp; Overload Benchmarks</h3>
    <div class="stats-overview-cards">${prCards || '<div class="empty-state full-empty"><span>🏋️</span><p>Log lifts in Train tab to track PRs and progressive overload curves.</p></div>'}</div>
  `;

  requestAnimationFrame(() => {
    if (bwLogs.length) {
      drawLineChart('bwProgressChart', bwLogs.slice(-20).map(b => b.date.slice(5)), bwLogs.slice(-20).map(b => parseFloat(b.weight)), getThemeAccent(), unit);
    }
    if (selectedEx) {
      const exLogs = liftLogs.filter(l => l.exerciseName === selectedEx).slice(-16);
      drawLineChart('liftProgressChart', exLogs.map(l => l.date.slice(5)), exLogs.map(l => l.best1RM || 0), '#1E7E4C', 'Est 1RM');
    }
  });
}

function toggleExDone(gymLogId, exIdx) {
  const g = STATE.workout.gymLogs.find(x => x.id === gymLogId);
  if (g && g.exercises[exIdx]) {
    g.exercises[exIdx].done = !g.exercises[exIdx].done;
    save();
    renderWorkoutToday();
    renderDashboard();
  }
}

function deleteGymLog(id) { STATE.workout.gymLogs = STATE.workout.gymLogs.filter(g => g.id !== id); save(); renderWorkoutToday(); renderWorkoutHistory(); renderDashboard(); showToast('Deleted', 'info'); }
function deleteBadmintonLog(id) { STATE.workout.badmintonLogs = STATE.workout.badmintonLogs.filter(b => b.id !== id); save(); renderWorkoutToday(); renderActivities(); renderWorkoutHistory(); renderDashboard(); showToast('Deleted', 'info'); }

function openLogGym(existingId = '') {
  const selDate = addDaysToDateStr(today(), STATE.workoutDateOffset || 0);
  const existing = existingId ? STATE.workout.gymLogs.find(g => g.id === existingId) : null;
  const exRows = (existing?.exercises || []).map((ex, i) => buildExerciseInputRow(i, ex)).join('');
  openModal(existingId ? 'Edit Custom Log' : '🏋️ Log Custom Session', `
    <div class="form-row">
      <div class="form-group"><label class="form-label">Date</label><input class="form-input" type="date" id="f_gymDate" value="${existing?.date || selDate}"/></div>
      <div class="form-group"><label class="form-label">Duration (min)</label><input class="form-input" type="number" min="1" id="f_gymDuration" value="${existing?.duration || ''}"/></div>
    </div>
    <div class="form-group"><label class="form-label">Calories Burned</label><input class="form-input" type="number" min="0" id="f_gymCalories" value="${existing?.calories || ''}" placeholder="e.g. 350"/></div>
    <div class="form-group"><label class="form-label">Exercises</label>
      <div id="exerciseInputList" style="display:flex;flex-direction:column;gap:8px;">${exRows}</div>
      <button class="btn btn-sm btn-outline" style="margin-top:8px;width:100%;" onclick="addExerciseInputRow()">+ Add Exercise</button>
    </div>
    <div class="form-group"><label class="form-label">Notes</label><textarea class="form-textarea" id="f_gymNotes" style="min-height:60px;">${escHtml(existing?.notes || '')}</textarea></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveGymLog('${existingId}', this)">Save Log</button></div>
  `);
}
function editGymLog(id) { openLogGym(id); }

function buildExerciseInputRow(i, ex = {}) {
  return `<div class="exercise-input-row" style="background:var(--bg-tertiary);padding:10px;border-radius:8px;display:grid;grid-template-columns:2fr 1fr 1fr 1fr 28px;gap:6px;align-items:center;">
    <input class="form-input" name="ex_name" placeholder="Exercise name" value="${escHtml(ex.machineName || ex.name || '')}" style="padding:5px;font-size:12px;"/>
    <input class="form-input" name="ex_sets" type="number" min="1" placeholder="Sets" value="${ex.sets || ''}" style="padding:5px;font-size:12px;"/>
    <input class="form-input" name="ex_reps" type="number" min="1" placeholder="Reps" value="${ex.reps || ''}" style="padding:5px;font-size:12px;"/>
    <input class="form-input" name="ex_weight" type="number" min="0" step="0.5" placeholder="kg" value="${ex.weight || ''}" style="padding:5px;font-size:12px;"/>
    <button onclick="this.closest('.exercise-input-row').remove()" style="color:var(--red);font-size:16px;padding:2px;">✕</button>
  </div>`;
}

function addExerciseInputRow() {
  const list = document.getElementById('exerciseInputList');
  if (!list) return;
  const div = document.createElement('div');
  div.innerHTML = buildExerciseInputRow(list.children.length);
  list.appendChild(div.firstElementChild);
}

function saveGymLog(id = '', btn = null) {
  const date = document.getElementById('f_gymDate')?.value || today();
  const duration = parseInt(document.getElementById('f_gymDuration')?.value) || 0;
  const calories = parseInt(document.getElementById('f_gymCalories')?.value) || 0;
  const notes = document.getElementById('f_gymNotes')?.value || '';
  const rows = document.querySelectorAll('.exercise-input-row');
  const exercises = [];
  rows.forEach(row => {
    const machineName = row.querySelector('input[name="ex_name"]')?.value?.trim() || '';
    const sets = parseInt(row.querySelector('input[name="ex_sets"]')?.value) || 0;
    const reps = parseInt(row.querySelector('input[name="ex_reps"]')?.value) || 0;
    const weight = parseFloat(row.querySelector('input[name="ex_weight"]')?.value) || 0;
    if (machineName || sets || reps) exercises.push({ machineName, sets, reps, weight, done: false });
  });
  const data = { id: id || genId(), date, duration, calories, exercises, notes };
  const finish = () => {
    if (id) { const idx = STATE.workout.gymLogs.findIndex(g => g.id === id); if (idx >= 0) STATE.workout.gymLogs[idx] = data; } else STATE.workout.gymLogs.push(data);
    save(); closeModal(); renderWorkoutToday(); renderWorkoutHistory(); renderDashboard();
    showToast('Gym session saved!', 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Logged').then(finish);
  else finish();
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
          <button class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deleteCustomActivity', a.id)} style="margin-left:8px;">🗑️</button>
        </div>
      `).join('')}</div>`;
    }
  }

  // Render combined activity logs (badminton + custom)
  const allLogs = [];
  STATE.workout.badmintonLogs.forEach(b => allLogs.push({ type: 'badminton', name: '🏸 Badminton', date: b.date, duration: b.duration, calories: b.calories || 0, id: b.id, source: 'badminton' }));
  (STATE.workout.activityLogs || []).forEach(a => allLogs.push({ type: 'custom', name: a.activityName, date: a.date, duration: a.duration, calories: a.calories || 0, id: a.id, source: 'activity' }));

  let filtered = allLogs;
  if (STATE.activityFilter === 'badminton') filtered = allLogs.filter(l => l.source === 'badminton');
  if (STATE.activityFilter === 'custom') filtered = allLogs.filter(l => l.source === 'activity');
  filtered.sort((a, b) => b.date.localeCompare(a.date));

  // Stats
  const totalMin = filtered.reduce((s, l) => s + (parseInt(l.duration) || 0), 0);
  const totalCal = filtered.reduce((s, l) => s + (parseInt(l.calories) || 0), 0);
  document.getElementById('badmintonStats').innerHTML = `
    <div class="badminton-stat"><div class="badminton-stat-val">${filtered.length}</div><div class="badminton-stat-label">Total Sessions</div></div>
    <div class="badminton-stat"><div class="badminton-stat-val">${Math.round(totalMin / 60 * 10) / 10}h</div><div class="badminton-stat-label">Total Duration</div></div>
    <div class="badminton-stat"><div class="badminton-stat-val" style="color:var(--orange)">${totalCal}</div><div class="badminton-stat-label">Calories Burned</div></div>
  `;

  const tbody = document.getElementById('badmintonTbody');
  if (!filtered.length) { tbody.innerHTML = `<tr class="empty-row"><td colspan="5"><div class="empty-state"><span>🏸</span><p>No activity sessions logged yet.</p></div></td></tr>`; return; }
  tbody.innerHTML = filtered.map(l => `<tr>
    <td>${formatDate(l.date)}</td>
    <td>${escHtml(l.name)}</td>
    <td><strong>${l.duration || '—'}</strong> min</td>
    <td>🔥 ${l.calories || 0} cal</td>
    <td><button class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deleteActivityLog', l.id, l.source)}>🗑️</button></td>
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
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveActivityLog('${activityId}','${escHtml(activityName)}', this)">Save</button></div>
  `);
}

function saveActivityLog(activityId = '', activityName = 'Badminton', btn = null) {
  const duration = document.getElementById('f_badDuration')?.value;
  if (!duration) { showToast('Duration required', 'error'); return; }
  const data = {
    id: genId(),
    date: document.getElementById('f_badDate')?.value || today(),
    duration: parseInt(duration),
    calories: parseInt(document.getElementById('f_badCalories')?.value) || 0,
  };
  const finish = () => {
    if (!activityId) {
      STATE.workout.badmintonLogs.push(data);
    } else {
      if (!STATE.workout.activityLogs) STATE.workout.activityLogs = [];
      STATE.workout.activityLogs.push({ ...data, activityId, activityName });
    }
    save(); closeModal(); renderWorkoutToday(); renderActivities(); renderWorkoutHistory(); renderDashboard();
    showToast(`${activityName} session logged!`, 'success');
  };
  if (btn) runButtonProgress(btn, 160, '✓ Logged').then(finish);
  else finish();
}

function deleteActivityLog(id, source) {
  if (source === 'badminton') {
    STATE.workout.badmintonLogs = STATE.workout.badmintonLogs.filter(b => b.id !== id);
  } else {
    STATE.workout.activityLogs = (STATE.workout.activityLogs || []).filter(a => a.id !== id);
  }
  save(); renderActivities(); renderWorkoutToday(); renderDashboard();
  showToast('Deleted', 'info');
}

function openAddCustomActivity() {
  openModal('🏃 Add Custom Sport/Activity', `
    <div class="form-group"><label class="form-label">Activity Name *</label><input class="form-input" id="f_actName" placeholder="e.g. Cricket, Running, Jogging, Football"/></div>
    <div class="form-group"><label class="form-label">Emoji</label><input class="form-input" id="f_actEmoji" value="🏃" style="width:60px;"/></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveCustomActivity(this)">Add</button></div>
  `);
}

function saveCustomActivity(btn = null) {
  const name = document.getElementById('f_actName')?.value?.trim();
  if (!name) { showToast('Name required', 'error'); return; }
  const finish = () => {
    if (!STATE.workout.customActivities) STATE.workout.customActivities = [];
    STATE.workout.customActivities.push({ id: genId(), name, emoji: document.getElementById('f_actEmoji')?.value || '🏃' });
    save(); closeModal(); renderActivities(); renderWorkoutToday();
    showToast('Activity added!', 'success');
  };
  if (btn) runButtonProgress(btn, 160, '✓ Added').then(finish);
  else finish();
}

function deleteCustomActivity(id) {
  STATE.workout.customActivities = (STATE.workout.customActivities || []).filter(a => a.id !== id);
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
    ...(STATE.workout.customActivities || []).map(a => ({ ...a, type: 'custom' }))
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
      logged = (STATE.workout.activityLogs || []).some(a => a.activityId === act.id && a.date === td);
    }
    return `<div class="exercise-row ${logged ? 'done-row' : ''}" style="cursor:pointer;" onclick="${logged ? `unlogActivity('${act.id}','${act.type}','${td}')` : `logActivityFromDaily('${act.id}','${escHtml(act.name)}','${act.type}')`}">
      <span style="font-size:18px;">${act.emoji}</span>
      <div class="ex-name">${escHtml(act.name)}</div>
      <div style="flex-grow:1;"></div>
      ${logged ? `<span style="color:var(--green);font-weight:600;font-size:12px;">Logged ✓</span>` : `<span style="color:var(--text-muted);font-size:12px;">Tap to log</span>`}
      <div class="exercise-done-check ${logged ? 'done' : ''}" style="pointer-events:none;">${logged ? '✓' : ''}</div>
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
    STATE.workout.activityLogs = (STATE.workout.activityLogs || []).filter(a => !(a.activityId === actId && a.date === td));
  }
  save(); renderWorkoutToday(); renderDashboard();
  showToast('Activity unlogged', 'info');
}

// ---- HISTORY ----
function renderWorkoutHistory() {
  const hFilter = STATE.historyFilter;
  let entries = [];
  (STATE.workout.liftLogs || []).forEach(l => entries.push({ type: 'gym', sub: 'lift', date: l.date, data: l }));
  STATE.workout.gymLogs.forEach(g => entries.push({ type: 'gym', sub: 'legacy', date: g.date, data: g }));
  STATE.workout.badmintonLogs.forEach(b => entries.push({ type: 'badminton', date: b.date, data: b }));
  if (hFilter !== 'all') entries = entries.filter(e => e.type === hFilter);
  entries.sort((a, b) => b.date.localeCompare(a.date));

  const totalGym = STATE.workout.gymLogs.length + (STATE.workout.liftLogs || []).length;
  const totalBad = STATE.workout.badmintonLogs.length;
  document.getElementById('historyStats').textContent = `${totalGym} lift/gym · ${totalBad} badminton sessions total`;

  const container = document.getElementById('workoutHistory');
  if (!entries.length) { container.innerHTML = `<div class="empty-state full-empty"><span>🗂️</span><p>No workout history yet.</p></div>`; return; }
  container.innerHTML = entries.map((e, idx) => {
    if (e.type === 'gym' && e.sub === 'lift') {
      const l = e.data;
      const u = l.unit || getWeightUnit();
      const setStr = (l.sets || []).map(s => `${s.weight}${u}×${s.reps}`).join(' · ');
      return `<div class="history-entry" onclick="this.classList.toggle('expanded'); document.getElementById('histDet_${idx}').classList.toggle('expanded');">
        <div class="history-entry-top">
          <div class="history-type-badge">💪</div>
          <div class="history-info">
            <div class="history-title">${escHtml(l.exerciseName)} <span class="overload-badge ${l.status || 'baseline'}" style="padding:2px 8px;font-size:10.5px;">${escHtml(l.splitDay || 'Split')}</span> <span class="history-expand-chevron">▾</span></div>
            <div class="history-meta">
              <span>📅 ${formatDate(l.date)}</span>
              <span>🔥 Vol: ${l.volume || 0} ${u}</span>
              <span>🏆 Est. 1RM: ${l.best1RM || 0} ${u}</span>
            </div>
            <div class="history-exercises">${escHtml(setStr)}</div>
          </div>
          <button class="history-del hold-delete-btn" ${holdDeleteAttrs('deleteLiftLog', l.id)}>🗑️</button>
        </div>
        <div class="expand-collapse" id="histDet_${idx}">
          <div class="expand-collapse-inner" style="padding-top:12px;">
            <div class="overload-coach-tip">${escHtml(l.feedback || '')}</div>
          </div>
        </div>
      </div>`;
    } else if (e.type === 'gym') {
      const g = e.data;
      const exList = g.exercises || [];
      const exStr = exList.map(ex => ex.machineName || ex.name || '').filter(Boolean).join(', ');
      const doneCnt = exList.filter(x => x.done).length;
      const detailsHtml = exList.length
        ? exList.map(ex => `<div style="display:flex;justify-content:space-between;padding:4px 0;font-size:12px;border-bottom:1px dashed var(--border-light);"><span>${ex.done ? '✅' : '•'} ${escHtml(ex.machineName || ex.name || 'Exercise')}</span><span style="color:var(--text-muted);">${ex.sets || '?'}×${ex.reps || '?'} ${ex.weight ? `@ ${ex.weight}kg` : ''}</span></div>`).join('')
        : `<div style="font-size:12px;color:var(--text-muted);">No individual exercises recorded.</div>`;
      return `<div class="history-entry" onclick="this.classList.toggle('expanded'); document.getElementById('histDet_${idx}').classList.toggle('expanded');">
        <div class="history-entry-top">
          <div class="history-type-badge">🏋️</div>
          <div class="history-info">
            <div class="history-title">Gym Session <span class="history-expand-chevron">▾</span></div>
            <div class="history-meta">
              <span>📅 ${formatDate(g.date)}</span>
              <span>⏱️ ${g.duration || '?'} min</span>
              <span>✅ ${doneCnt}/${exList.length} done</span>
            </div>
            ${exStr ? `<div class="history-exercises">💪 ${escHtml(exStr)}</div>` : ''}
          </div>
          <button class="history-del hold-delete-btn" ${holdDeleteAttrs('deleteGymLog', g.id)}>🗑️</button>
        </div>
        <div class="expand-collapse" id="histDet_${idx}">
          <div class="expand-collapse-inner" style="padding-top:12px;">
            <div style="background:var(--bg-tertiary);padding:10px 12px;border-radius:var(--radius);">${detailsHtml}${g.notes ? `<div style="margin-top:8px;font-size:12px;color:var(--text-muted);">📝 ${escHtml(g.notes)}</div>` : ''}</div>
          </div>
        </div>
      </div>`;
    } else {
      const b = e.data;
      return `<div class="history-entry" onclick="this.classList.toggle('expanded'); document.getElementById('histDet_${idx}').classList.toggle('expanded');">
        <div class="history-entry-top">
          <div class="history-type-badge">🏸</div>
          <div class="history-info">
            <div class="history-title">Badminton Session <span class="history-expand-chevron">▾</span></div>
            <div class="history-meta">
              <span>📅 ${formatDate(b.date)}</span>
              <span>⏱️ ${b.duration || '?'} min</span>
              ${b.partner ? `<span>👤 vs ${escHtml(b.partner)}</span>` : ''}
              ${(b.setsWon || b.setsLost) ? `<span>🏆 ${b.setsWon || 0}–${b.setsLost || 0}</span>` : ''}
            </div>
          </div>
          <button class="history-del hold-delete-btn" ${holdDeleteAttrs('deleteBadmintonLog', b.id)}>🗑️</button>
        </div>
        <div class="expand-collapse" id="histDet_${idx}">
          <div class="expand-collapse-inner" style="padding-top:12px;">
            <div style="background:var(--bg-tertiary);padding:10px 12px;border-radius:var(--radius);font-size:12px;color:var(--text-secondary);">🔥 Calories: <strong>${b.calories || 0}</strong> • Duration: <strong>${b.duration || '?'} min</strong></div>
          </div>
        </div>
      </div>`;
    }
  }).join('');
}

// ==================== BUDGET ====================
let budgetFilter = 'all';
window.currentBudgetMonth = null;

function getMonthBudgetLimit(month) {
  if (!STATE.budget) STATE.budget = { limit: 0, expenses: [], monthlyLimits: {}, lastExpenseDate: '' };
  if (!STATE.budget.monthlyLimits) STATE.budget.monthlyLimits = {};
  if (month && STATE.budget.monthlyLimits[month] !== undefined && STATE.budget.monthlyLimits[month] !== null) {
    return parseFloat(STATE.budget.monthlyLimits[month]) || 0;
  }
  return parseFloat(STATE.budget.limit || 0);
}

function stepBudgetMonth(delta) {
  const cur = window.currentBudgetMonth || today().substring(0, 7);
  const [y, m] = cur.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  window.currentBudgetMonth = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
  renderBudget();
  renderDashboard();
}

function renderBudget() {
  const cur = STATE.currency?.symbol || '₹';
  if (!window.currentBudgetMonth) window.currentBudgetMonth = today().substring(0, 7);
  const isCurrentMonth = window.currentBudgetMonth === today().substring(0, 7);

  const bFilterGroup = document.getElementById('budgetFilterGroup');
  if (bFilterGroup) {
    bFilterGroup.innerHTML = `<button class="filter-btn ${budgetFilter === 'all' ? 'active' : ''}" data-budget-filter="all">All</button>` +
      STATE.categories.budget.map(c => `<button class="filter-btn ${budgetFilter === c ? 'active' : ''}" data-budget-filter="${escHtml(c)}">${escHtml(c)}</button>`).join('');
    requestAnimationFrame(() => refreshAllPillGliders());
  }

  const hasCustom = STATE.budget?.monthlyLimits && STATE.budget.monthlyLimits[window.currentBudgetMonth] !== undefined;
  const monthName = new Date(window.currentBudgetMonth + '-01T12:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const lbl = document.getElementById('budgetMonthLabel');
  if (lbl) {
    lbl.innerHTML = monthName +
      (isCurrentMonth ? ' <span style="font-size:11px; background:var(--accent); color:#fff; padding:2px 6px; border-radius:99px; margin-left:4px; vertical-align:middle;">Current</span>' : '') +
      (hasCustom ? ' <span style="font-size:11px; border:1px solid var(--border); color:var(--text-muted); padding:2px 6px; border-radius:99px; margin-left:4px; vertical-align:middle;">Custom</span>' : '');
  }

  const expenses = (STATE.budget.expenses || []).filter(e => e.date && e.date.substring(0, 7) === window.currentBudgetMonth);
  const total = expenses.reduce((s, e) => s + parseFloat(e.amount || 0), 0);
  const limit = getMonthBudgetLimit(window.currentBudgetMonth);
  const remaining = limit - total;
  const pct = limit > 0 ? Math.min(100, Math.round(total / limit * 100)) : 0;

  document.getElementById('budgetLimit').textContent = `${cur}${limit.toFixed(2)}`;
  document.getElementById('budgetSpent').textContent = `${cur}${total.toFixed(2)}`;
  document.getElementById('budgetRemaining').textContent = `${cur}${remaining.toFixed(2)}`;
  document.getElementById('budgetRemaining').className = `budget-value ${remaining >= 0 ? 'green' : 'red'}`;
  document.getElementById('budgetProgressFill').style.width = `${pct}%`;
  document.getElementById('budgetPct').textContent = `${pct}% used`;

  const [year, month] = window.currentBudgetMonth.split('-').map(Number);
  const totalDaysInMonth = new Date(year, month, 0).getDate();
  const todayDayNum = parseInt(today().slice(8, 10), 10) || 1;

  const daysForAvg = isCurrentMonth ? todayDayNum : totalDaysInMonth;
  const dailyAvg = total / Math.max(1, daysForAvg);
  const avgEl = document.getElementById('budgetDailyAvg');
  if (avgEl) avgEl.textContent = `${cur}${dailyAvg.toFixed(2)}`;

  let safeDaily = 0;
  if (isCurrentMonth && remaining > 0) {
    const daysLeft = Math.max(1, totalDaysInMonth - todayDayNum + 1);
    safeDaily = remaining / daysLeft;
  }
  const safeEl = document.getElementById('budgetSafeDaily');
  if (safeEl) {
    safeEl.textContent = `${cur}${safeDaily.toFixed(2)}`;
    safeEl.className = `budget-value ${remaining >= 0 ? 'green' : 'red'}`;
  }

  let rows = expenses;
  if (budgetFilter !== 'all') rows = rows.filter(e => categoryMatch(e.category, budgetFilter));
  rows = rows.sort((a, b) => b.date.localeCompare(a.date));
  const catEmoji = { Food: '🍔', Study: '📚', Transport: '🚌', Entertainment: '🎮', Other: '📦' };
  const tbody = document.getElementById('budgetTbody');

  if (!rows.length) { tbody.innerHTML = `<tr class="empty-row"><td colspan="5"><div class="empty-state"><span>💸</span><p>No expenses found for this month. Use ◀ ▶ or "Past Months" to switch months.</p></div></td></tr>`; return; }
  tbody.innerHTML = rows.map(e => {
    let catText = escHtml(e.category);
    let displayCat = catEmoji[e.category] ? `${catEmoji[e.category]} ${catText}` : catText;
    return `<tr><td>${escHtml(e.desc)}</td><td><span class="tag tag-in-progress">${displayCat}</span></td><td><strong>${cur}${parseFloat(e.amount).toFixed(2)}</strong></td><td>${formatDate(e.date)}</td><td><div class="table-actions"><button class="icon-btn" onclick="editExpense('${e.id}')">✏️</button><button class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deleteExpense', e.id)}>🗑️</button></div></td></tr>`;
  }).join('');
}
function deleteExpense(id) { STATE.budget.expenses = STATE.budget.expenses.filter(e => e.id !== id); save(); renderBudget(); showToast('Removed', 'info'); }
function editExpense(id) { const e = STATE.budget.expenses.find(x => x.id === id); openModal('Edit Expense', buildExpenseForm(e)); }
function buildExpenseForm(e = {}) {
  const cur = STATE.currency?.symbol || '₹';
  const catOpts = STATE.categories.budget.map(c => `<option value="${escHtml(c)}" ${e.category === c ? 'selected' : ''}>${escHtml(c)}</option>`).join('');
  const defaultDate = e.date || STATE.budget?.lastExpenseDate || today();
  return `
    <div class="form-group"><label class="form-label">Description *</label><input class="form-input" id="f_desc" value="${escHtml(e.desc || '')}" placeholder="What did you spend on?"/></div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Amount (${cur}) *</label><input class="form-input" type="number" step="0.01" min="0" id="f_amount" value="${e.amount || ''}" placeholder="0.00"/></div>
      <div class="form-group"><label class="form-label">Category</label><select class="form-select" id="f_cat">${catOpts}</select></div>
    </div>
    <div class="form-group"><label class="form-label">Date</label><input class="form-input" type="date" id="f_date" value="${defaultDate}"/></div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveExpense('${e.id || ''}', this)">Save Expense</button></div>`;
}
function saveExpense(id = '', btn = null) {
  const desc = document.getElementById('f_desc')?.value?.trim(), amount = parseFloat(document.getElementById('f_amount')?.value);
  if (!desc || isNaN(amount) || amount <= 0) { showToast('Description & valid amount required', 'error'); return; }
  const data = { id: id || genId(), desc, amount: amount.toFixed(2), category: document.getElementById('f_cat')?.value || 'Other', date: document.getElementById('f_date')?.value || today() };
  const finish = () => {
    if (id) { const idx = STATE.budget.expenses.findIndex(e => e.id === id); if (idx >= 0) STATE.budget.expenses[idx] = data; } else STATE.budget.expenses.push(data);
    STATE.budget.lastExpenseDate = data.date;
    window.currentBudgetMonth = data.date.substring(0, 7);
    save(); closeModal(); renderBudget(); renderDashboard(); showToast(id ? 'Updated!' : 'Expense added!', 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Saved').then(finish);
  else finish();
}
function buildBudgetLimitForm() {
  const cur = STATE.currency?.symbol || '₹';
  const targetMonth = window.currentBudgetMonth || today().substring(0, 7);
  const currentLimit = STATE.budget?.monthlyLimits?.[targetMonth] ?? STATE.budget?.limit ?? '';
  return `
    <div class="form-row">
      <div class="form-group"><label class="form-label">Month</label><input class="form-input" type="month" id="f_limit_month" value="${targetMonth}" onchange="const v=getMonthBudgetLimit(this.value); document.getElementById('f_limit').value = v || '';"/></div>
      <div class="form-group"><label class="form-label">Custom Monthly Budget (${cur})</label><input class="form-input" type="number" step="100" min="0" id="f_limit" placeholder="e.g. 15000" value="${currentLimit !== '' ? currentLimit : ''}"/></div>
    </div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveBudgetLimit(this)">Save Month Budget</button></div>`;
}
function saveBudgetLimit(btn = null) {
  const val = parseFloat(document.getElementById('f_limit')?.value);
  const targetMonth = document.getElementById('f_limit_month')?.value || window.currentBudgetMonth || today().substring(0, 7);
  if (!isNaN(val) && val >= 0) {
    const finish = () => {
      if (!STATE.budget.monthlyLimits) STATE.budget.monthlyLimits = {};
      STATE.budget.monthlyLimits[targetMonth] = val;
      if (!STATE.budget.limit) STATE.budget.limit = val;
      window.currentBudgetMonth = targetMonth;
      save(); closeModal(); renderBudget(); renderDashboard(); showToast(`Budget set for ${targetMonth}!`, 'success');
    };
    if (btn) runButtonProgress(btn, 180, '✓ Updated').then(finish);
    else finish();
  }
  else showToast('Enter valid amount', 'error');
}

function openBudgetHistoryModal() {
  const monthsSet = new Set(STATE.budget.expenses.map(e => e.date?.substring(0, 7)).filter(Boolean));
  Object.keys(STATE.budget?.monthlyLimits || {}).forEach(m => monthsSet.add(m));
  const curr = today().substring(0, 7);
  monthsSet.add(curr);
  const months = [...monthsSet].sort((a, b) => b.localeCompare(a));

  const cur = STATE.currency?.symbol || '₹';

  const html = `
    <div style="display:flex; flex-direction:column; gap:8px; max-height: 400px; overflow-y:auto;">
      ${months.map(m => {
    const limit = getMonthBudgetLimit(m);
    const exs = STATE.budget.expenses.filter(e => e.date?.substring(0, 7) === m);
    const spent = exs.reduce((s, e) => s + parseFloat(e.amount || 0), 0);
    const pct = limit > 0 ? Math.round(spent / limit * 100) : 0;
    const monthName = new Date(m + '-01T12:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    const isCurrent = m === curr;
    return `
          <div class="note-card" style="min-height:auto; padding:12px 16px; cursor:pointer;" onclick="setBudgetMonth('${m}')">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-weight:700;">${monthName} ${isCurrent ? '<span class="tag tag-done" style="margin-left:8px; font-size:10px; padding:2px 6px;">Current</span>' : ''}</span>
              <span style="font-size:14px; font-weight:600; color: ${spent > limit ? 'var(--red)' : 'var(--green)'}">${cur}${spent.toFixed(2)} <span style="font-size:11px; color:var(--text-muted);">/ ${cur}${limit.toFixed(0)}</span></span>
            </div>
            <div style="margin-top:8px; display:flex; align-items:center; gap:12px;">
              <div class="budget-progress-wrap" style="flex:1; margin:0; height:6px;">
                <div class="budget-progress-fill" style="width:${Math.min(100, pct)}%; background: ${spent > limit ? 'var(--red)' : 'var(--green)'}"></div>
              </div>
              <span style="font-size:11px; color:var(--text-muted);">${pct}% used</span>
            </div>
          </div>
        `;
  }).join('')}
    </div>
  `;
  openModal('📅 Past Months & Custom Budgets', html);
}

function setBudgetMonth(month) {
  window.currentBudgetMonth = month;
  closeModal();
  renderBudget();
}

// ==================== NOTES ====================
function renderNotes(search = '') {
  const grid = document.getElementById('notesGrid');
  if (!grid) return;
  let notes = STATE.notes;
  if (search) notes = notes.filter(n => n.title.toLowerCase().includes(search.toLowerCase()) || n.content.toLowerCase().includes(search.toLowerCase()));
  notes = notes.sort((a, b) => (b.updatedAt || b.date || '').localeCompare(a.updatedAt || a.date || ''));
  const isNew = (STATE.siteTheme || 'new') === 'new';
  const colors = isNew
    ? ['var(--bg-card)', 'rgba(17,17,17,0.03)', 'rgba(234,227,211,0.55)', 'rgba(217,84,30,0.04)', 'var(--bg-secondary)']
    : ['#7c5cbf22', '#4a90e222', '#4caf7d22', '#f0965a22', '#e8c44a22'];
  grid.innerHTML = !notes.length
    ? `<div class="empty-state full-empty"><span>📭</span><p>${search ? 'No matching notes.' : 'No notes yet.'}</p></div>`
    : notes.map((n, i) => `<div class="note-card" style="background:${colors[i % colors.length]}" onclick="editNote('${n.id}')">
      <div class="note-card-title">${escHtml(n.title || 'Untitled')}</div>
      <div style="font-size:12px; color:var(--text-muted); margin-bottom: 8px;">${formatDate(n.date)}</div>
      <p style="white-space:pre-wrap; font-size:13px;">${escHtml(n.content)}</p>
      ${n.attachment ? `<div style="margin-top:12px;"><a href="${escHtml(n.attachment)}" target="_blank" onclick="event.stopPropagation()" style="font-size:12px; color:var(--accent); background:var(--accent-alpha); padding:4px 8px; border-radius:4px; text-decoration:none;">🔗 View Attachment</a></div>` : ''}
      <div class="note-card-footer"><span class="note-card-date">${formatDate(n.date)}</span><span class="note-card-del hold-delete-btn" ${holdDeleteAttrs('deleteNote', n.id)}>🗑️</span></div>
    </div>`).join('');
}
function deleteNote(id) { STATE.notes = STATE.notes.filter(x => x.id !== id); save(); renderNotes(document.getElementById('notesSearch')?.value || ''); showToast('Removed', 'info'); }
function editNote(id) { const n = STATE.notes.find(x => x.id === id); openModal('Edit Note', buildNoteForm(n)); }
function buildNoteForm(n = {}) {
  const attHtml = n.attachment ? `<div style="margin-top:8px;"><a href="${escHtml(n.attachment)}" target="_blank" style="font-size:12px; color:var(--accent);">🔗 View current attachment</a></div>` : '';
  return `
    <div class="form-group"><label class="form-label">Title</label><input class="form-input" id="f_noteTitle" value="${escHtml(n.title || '')}"/></div>
    <div class="form-group"><label class="form-label">Content</label><textarea class="form-input" id="f_noteContent" rows="5">${escHtml(n.content || '')}</textarea></div>
    <div class="form-group">
      <label class="form-label">Attachment (PDF/PPT)</label>
      <input type="file" id="f_noteFile" accept=".pdf,.ppt,.pptx" class="form-input" style="padding: 6px;" />
      ${attHtml}
    </div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" id="saveNoteBtn" onclick="handleSaveNote('${n.id || ''}')">Save Note</button></div>`;
}
async function handleSaveNote(id) {
  const btn = document.getElementById('saveNoteBtn');
  const work = (async () => {
    const fileInput = document.getElementById('f_noteFile');
    let attachment = null;
    if (fileInput && fileInput.files.length > 0) attachment = await uploadFile(fileInput.files[0]);
    const title = document.getElementById('f_noteTitle')?.value || 'Untitled';
    const content = document.getElementById('f_noteContent')?.value || '';
    const now = new Date().toISOString();
    if (!id) STATE.notes.push({ id: genId(), title, content, attachment, date: today(), updatedAt: now });
    else { const n = STATE.notes.find(x => x.id === id); if (n) { n.title = title; n.content = content; n.updatedAt = now; if (attachment) n.attachment = attachment; } }
    save();
  })();
  try {
    await runButtonProgress(btn, work, '✓ Saved');
    renderNotes(document.getElementById('notesSearch')?.value || '');
    closeModal();
    showToast('Note saved', 'success');
  } catch (e) {
    showToast('Failed: ' + e.message, 'error');
  }
}

function setNotesSubTab(tab) {
  STATE.notesSubTab = tab;
  document.querySelectorAll('#notesSubTabs .sub-tab').forEach(b => b.classList.toggle('active', b.dataset.subtab === tab));
  document.getElementById('subtab-notes-text')?.classList.toggle('active', tab === 'notes-text');
  document.getElementById('subtab-notes-photos')?.classList.toggle('active', tab === 'notes-photos');
  if (tab === 'notes-photos') renderPhotos(document.getElementById('photosSearch')?.value || '');
  else renderNotes(document.getElementById('notesSearch')?.value || '');
  requestAnimationFrame(() => refreshAllPillGliders());
}

function renderPhotos(search = '') {
  const grid = document.getElementById('photosGrid');
  if (!grid) return;
  let photos = STATE.photos || [];
  if (search) photos = photos.filter(p => p.name.toLowerCase().includes(search.toLowerCase()));
  photos = photos.sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  if (!photos.length) {
    grid.innerHTML = `<div class="empty-state full-empty" style="grid-column: 1 / -1;"><span>📸</span><p>${search ? 'No matching photos.' : 'No photos yet. Upload your first photo!'}</p></div>`;
    return;
  }

  grid.innerHTML = photos.map(p => `
    <div class="note-card" style="padding: 8px; cursor: pointer; display: flex; flex-direction: column; gap: 8px;" onclick="openImageViewer('${escHtml(p.url)}', this)">
      <div class="skeleton-block" style="width: 100%; height: 128px; border-radius: 8px; overflow: hidden; display: flex; justify-content: center; align-items: center;">
        <img src="${escHtml(p.url)}" style="width: 100%; height: 100%; object-fit: cover; opacity:0; transition: opacity 0.25s ease;" alt="${escHtml(p.name)}" loading="lazy" onload="this.style.opacity=1; this.parentElement.classList.remove('skeleton-block');" />
      </div>
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <div style="font-size: 12px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 120px;" title="${escHtml(p.name)}">${escHtml(p.name)}</div>
        <div style="display:flex; gap:4px;">
          <button class="icon-btn" onclick="event.stopPropagation(); renamePhoto('${p.id}')" style="padding: 2px;">✏️</button>
          <button class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deletePhoto', p.id)} style="padding: 2px;">🗑️</button>
        </div>
      </div>
    </div>
  `).join('');
}

function deletePhoto(id) {
  STATE.photos = STATE.photos.filter(x => x.id !== id);
  save(); renderPhotos(document.getElementById('photosSearch')?.value || ''); showToast('Photo deleted', 'info');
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
      <button class="btn btn-primary" onclick="savePhotoName('${p.id}', this)">Save</button>
    </div>
  `);
}

function savePhotoName(id, btn = null) {
  const p = STATE.photos.find(x => x.id === id);
  if (!p) return;
  const newName = document.getElementById('f_photoName')?.value?.trim();
  if (newName) {
    const finish = () => {
      p.name = newName;
      save();
      renderPhotos(document.getElementById('photosSearch')?.value || '');
      closeModal();
      showToast('Photo renamed!', 'success');
    };
    if (btn) runButtonProgress(btn, 160, '✓ Renamed').then(finish);
    else finish();
  } else {
    showToast('Name cannot be empty', 'error');
  }
}

async function handlePhotoUploadEvent(e) {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';
  const btnLabel = document.getElementById('uploadPhotoBtnLabel');
  const grid = document.getElementById('photosGrid');
  let skelCard = null;
  if (grid) {
    const empty = grid.querySelector('.full-empty');
    if (empty) empty.remove();
    skelCard = document.createElement('div');
    skelCard.className = 'note-card';
    skelCard.style.padding = '8px';
    skelCard.innerHTML = `<div class="skeleton-block" style="width:100%;height:128px;border-radius:8px;"></div><div class="skeleton-line short"></div>`;
    grid.prepend(skelCard);
  }
  const work = (async () => {
    let url = "";
    if (currentUser) {
      url = await uploadFile(file);
    } else {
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
  })();
  try {
    if (btnLabel) await runButtonProgress(btnLabel, work, '✓ Uploaded');
    else await work;
    if (STATE.notesSubTab === 'notes-photos') renderPhotos(document.getElementById('photosSearch')?.value || '');
    showToast('Photo uploaded successfully!', 'success');
  } catch (err) {
    if (skelCard) skelCard.remove();
    showToast('Upload failed: ' + err.message, 'error');
  }
}

function openImageViewer(url, triggerEl = null) {
  const img = document.getElementById('viewerImage');
  const overlay = document.getElementById('imageViewerOverlay');
  img.src = url;
  overlay.classList.add('open');
  document.body.classList.add('has-modal-focus');
  if (triggerEl && triggerEl.getBoundingClientRect) {
    expandFromTrigger(img, { rect: triggerEl.getBoundingClientRect(), time: Date.now() });
  } else {
    expandFromTrigger(img);
  }
}

function closeImageViewer() {
  document.getElementById('imageViewerOverlay').classList.remove('open');
  document.getElementById('viewerImage').src = '';
  if (!document.getElementById('modalOverlay')?.classList.contains('open')) {
    document.body.classList.remove('has-modal-focus');
  }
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
  const overlay = document.getElementById('modalOverlay');
  const modal = document.getElementById('modal');
  overlay.classList.add('open');
  document.body.classList.add('has-modal-focus');
  expandFromTrigger(modal);
  requestAnimationFrame(() => {
    refreshAllPillGliders();
    initRubberBandScroll();
  });
  setTimeout(() => { const f = document.querySelector('#modalBody input,#modalBody textarea'); if (f) f.focus(); }, 80);
}
function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
  if (!document.getElementById('imageViewerOverlay')?.classList.contains('open')) {
    document.body.classList.remove('has-modal-focus');
  }
}

// ==================== PROFILE & SETTINGS ====================
function setFeaturedHabitReward(rewardId, btn = null) {
  const g = STATE.habitGamification;
  if (!g || !(g.rewardsUnlocked || []).includes(rewardId)) return;
  g.featuredRewardId = g.featuredRewardId === rewardId ? '' : rewardId;
  save();
  if (STATE.currentView === 'habits') renderHabitHud();
  if (btn) pulseConfirm(btn);
  openProfileModal('rewards');
  const r = HABIT_REWARD_CATALOG.find(x => x.id === rewardId);
  showToast(g.featuredRewardId ? `Featured ${r?.icon || ''} ${r?.label || 'Reward'} on your profile!` : 'Cleared featured reward', 'info');
}

function buildProfileRewardGroup(title, category) {
  const g = STATE.habitGamification || { rewardsUnlocked: [], featuredRewardId: '' };
  const unlockedSet = new Set(g.rewardsUnlocked || []);
  const items = HABIT_REWARD_CATALOG.filter(r => r.category === category);
  return `
    <div class="rewards-cat-title">${title}</div>
    <div class="rewards-showcase-grid">
      ${items.map(r => {
        const isUnlocked = unlockedSet.has(r.id);
        const isFeat = isUnlocked && g.featuredRewardId === r.id;
        const reqLabel = r.reqStreak ? `${r.reqStreak}d Streak` : r.reqChecks ? `${r.reqChecks} Check-in` : `Level ${r.reqLevel}`;
        return `<button type="button" class="reward-showcase-card ${isUnlocked ? 'is-unlocked' : 'is-locked'} ${isFeat ? 'is-featured' : ''}" ${isUnlocked ? `onclick="setFeaturedHabitReward('${r.id}', this)"` : 'disabled'} title="${escHtml(r.desc || '')}">
          <span class="reward-showcase-icon">${r.icon}</span>
          <div style="min-width:0;">
            <div class="reward-showcase-name">${escHtml(r.label)}</div>
            <div class="reward-showcase-req">${isUnlocked ? (isFeat ? 'Featured ★' : 'Unlocked ✓') : `Locked • ${reqLabel}`}</div>
          </div>
        </button>`;
      }).join('')}
    </div>
  `;
}

function openProfileModal(focusSection = '') {
  syncHabitRewards();
  const isGuest = !currentUser;
  const isNew = (STATE.siteTheme || 'new') === 'new';
  const isLight = STATE.theme === 'light';
  const g = STATE.habitGamification || { xp: 0, level: 1, rewardsUnlocked: [] };
  const goal = getHabitLevelGoal(g.level || 1);
  const topStreak = getOverallTopStreak();
  const unlockedCount = (g.rewardsUnlocked || []).length;
  const featured = HABIT_REWARD_CATALOG.find(r => r.id === g.featuredRewardId && (g.rewardsUnlocked || []).includes(r.id));
  const authAction = isGuest
    ? `<button class="btn btn-primary" style="width:100%;" onclick="logIn()">Sign In with Google</button>`
    : `<button class="btn btn-danger" style="width:100%;" onclick="logOut()">Log Out</button>`;

  const html = `
    <div class="settings-section-card" id="profileRewardsSection">
      <div class="settings-section-title">
        <span>🏆 Rewards — Medals &amp; Coffee Bar</span>
        <span style="font-weight:700; color:var(--accent);">${unlockedCount} / ${HABIT_REWARD_CATALOG.length} Unlocked</span>
      </div>
      <div class="rewards-summary-bar">
        <div>
          <div style="font-size:13.5px; font-weight:800;">Level ${g.level || 1} • ${getHabitRankTitle(g.level || 1)}</div>
          <div style="font-size:11.5px; color:var(--text-muted);">${g.xp || 0} / ${goal} EXP • 🔥 Top Streak: ${topStreak}d${featured ? ` • Featured: ${featured.icon} ${escHtml(featured.label)}` : ''}</div>
        </div>
        <button type="button" class="btn btn-sm btn-outline" onclick="closeModal(); navigate('habits');">Go to Habits →</button>
      </div>
      ${buildProfileRewardGroup('🏅 Level & Focus Medals', 'medal')}
      ${buildProfileRewardGroup('☕ Coffee Rewards (Espresso, Latte & Brews)', 'coffee')}
      ${buildProfileRewardGroup('🔥 Streak Milestones', 'streak')}
    </div>

    <div class="settings-section-card">
      <div class="settings-section-title">
        <span>🎨 Appearance &amp; Theme</span>
        <span style="font-weight:600; color:var(--accent);">${isNew ? 'New' : 'Original'}</span>
      </div>
      <div class="theme-glide-bar" id="settingsThemeGlide">
        <button type="button" class="theme-glide-option ${isNew ? 'active' : ''}" data-theme-choice="new" onclick="setSiteTheme('new', this)">
          <span class="theme-swatch-dots"><i style="background:#F3EEE3"></i><i style="background:#111111"></i><i style="background:#D9541E"></i></span>
          <span>New</span>
        </button>
        <button type="button" class="theme-glide-option ${!isNew ? 'active' : ''}" data-theme-choice="original" onclick="setSiteTheme('original', this)">
          <span class="theme-swatch-dots"><i style="background:#191919"></i><i style="background:#e6e6e6"></i><i style="background:#7c5cbf"></i></span>
          <span>Original</span>
        </button>
      </div>
      <div class="expand-collapse ${!isNew ? 'expanded' : ''}" id="originalModeExpandWrap">
        <div class="expand-collapse-inner">
          <div style="display:flex; align-items:center; justify-content:space-between; padding-top:6px;">
            <div>
              <div style="font-size:13px; font-weight:600;">Original Light Mode</div>
              <div style="font-size:11px; color:var(--text-muted);">Toggle between Dark &amp; Light for Original theme</div>
            </div>
            <button type="button" class="ui-switch ${isLight ? 'is-on' : ''}" role="switch" aria-checked="${isLight ? 'true' : 'false'}" onclick="const next = STATE.theme === 'light' ? 'dark' : 'light'; this.classList.toggle('is-on', next === 'light'); this.setAttribute('aria-checked', next === 'light'); toggleSquash(this); setOriginalThemeMode(next, this);"><span class="ui-switch-thumb"></span></button>
          </div>
        </div>
      </div>
    </div>

    <div class="settings-section-card">
      <div class="settings-section-title"><span>👤 Account</span></div>
      <div class="form-group">
        <label class="form-label">Profile Name</label>
        <input type="text" id="f_profileName" class="form-input" value="${escHtml(currentUser?.displayName || 'Guest')}" ${isGuest ? 'disabled' : ''} />
      </div>
      ${isGuest ? `<p style="font-size:12px;color:var(--text-muted);">Sign in to sync across devices and customize your profile name.</p>` : `
      <div class="form-actions" style="justify-content: flex-start;">
        <button class="btn btn-primary btn-sm" onclick="saveProfile(this)">Save Name</button>
      </div>`}
      ${authAction}
    </div>

    <div class="settings-section-card">
      <div class="settings-section-title"><span>⚙️ Preferences</span></div>
      <div style="display:flex; align-items:center; gap:12px;">
        <span style="font-size:13px; color:var(--text-secondary);">Reminder Volume</span>
        <input type="range" min="0" max="1" step="0.1" value="${STATE.notificationVolume !== undefined ? STATE.notificationVolume : 1.0}" 
               oninput="updateNotificationVolume(this.value)" style="flex-grow:1; cursor:pointer;" />
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-outline btn-sm" style="flex:1" onclick="closeModal(); openTimezoneModal();">🌐 Timezone</button>
        <button class="btn btn-outline btn-sm" style="flex:1" onclick="closeModal(); openCurrencyModal();">💱 Currency</button>
      </div>
    </div>

    <div class="settings-section-card">
      <button type="button" class="btn btn-outline btn-sm" style="width:100%; justify-content:space-between;" onclick="toggleExpandPanel('settingsAdvancedTools', this)">
        <span>🗂️ Data, Backup &amp; Categories</span>
        <span>▾</span>
      </button>
      <div class="expand-collapse" id="settingsAdvancedTools">
        <div class="expand-collapse-inner" style="display:flex; flex-direction:column; gap:8px; padding-top:8px;">
          <div style="display:flex;gap:8px;">
            <button class="btn btn-outline btn-sm" style="flex:1" onclick="exportData(this)">📤 Backup</button>
            <button class="btn btn-outline btn-sm" style="flex:1" onclick="importData(this)">📥 Restore</button>
          </div>
          <button class="btn btn-outline btn-sm" style="width:100%;" onclick="openCategoriesModal()">🏷️ Manage Categories</button>
          <button class="btn btn-outline btn-sm" style="width:100%;" onclick="optimizeStorage(this)">🔧 Fix Sync (Optimize Storage)</button>
          <button class="btn btn-outline btn-sm" style="width:100%;" onclick="openModal('Add Course', buildCourseForm())">📚 Add Course</button>
        </div>
      </div>
    </div>
  `;
  openModal('⚙️ Settings & Profile', html);
}

function updateNotificationVolume(val) {
  STATE.notificationVolume = parseFloat(val);
  save();
}

function saveProfile(btn = null) {
  const newName = document.getElementById('f_profileName')?.value.trim();
  if (newName && currentUser) {
    const work = currentUser.updateProfile({ displayName: newName });
    const done = () => {
      document.getElementById('userName').textContent = newName;
      showToast('Profile updated!', 'success');
      closeModal();
    };
    if (btn) runButtonProgress(btn, work, '✓ Saved').then(done).catch(err => showToast('Failed to update profile: ' + err.message, 'error'));
    else work.then(done).catch(err => showToast('Failed to update profile: ' + err.message, 'error'));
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
    STATE.customEmojis = ['🍔', '📚', '🚌', '🎮', '📦', '🏋️', '❤️', '💪', '🧘', '🏸', '✈️', '👗', '🛒', '💊', '🎉', '💸'];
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
      <button class="btn btn-primary" onclick="saveCategories(this)">Save Categories</button>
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

window.addCustomEmoji = function () {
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

window.removeCustomEmoji = function (index) {
  if (STATE.customEmojis && STATE.customEmojis.length > index) {
    STATE.customEmojis.splice(index, 1);
    save();
    openCategoriesModal();
  }
}

function saveCategories(btn = null) {
  const b = document.getElementById('f_catBudget')?.value.split(',').map(s => s.trim()).filter(Boolean) || [];
  const m = document.getElementById('f_catMachines')?.value.split(',').map(s => s.trim()).filter(Boolean) || [];
  const apply = () => {
    STATE.categories.budget = b.length ? b : STATE.categories.budget;
    STATE.categories.machines = m.length ? m : STATE.categories.machines;
    save();
    renderAll();
    showToast('Categories saved!', 'success');
    openProfileModal();
  };
  if (btn) runButtonProgress(btn, 180, '✓ Saved').then(apply);
  else apply();
}

function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

// ==================== DATA MIGRATION ====================
async function optimizeStorage(btn = null) {
  if (!currentUser) {
    showToast('You must be signed in to optimize storage.', 'error');
    return;
  }
  const work = (async () => {
    let migrated = 0;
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
          } catch (e) {
            console.error("Failed to migrate photo", e);
          }
        }
      }
    }
    if (migrated > 0) save();
    return migrated;
  })();
  const migrated = btn ? await runButtonProgress(btn, work, '✓ Checked') : await work;
  if (migrated > 0) {
    showToast(`Successfully optimized ${migrated} photos! Sync should now work perfectly.`, 'success');
    if (typeof renderPhotos === 'function') renderPhotos();
  } else {
    showToast('Storage is already optimized! No heavy files found.', 'info');
  }
}

function exportData(btn = null) {
  const exec = () => {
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
  };
  if (btn) runButtonProgress(btn, 180, '✓ Exported').then(exec);
  else exec();
}
function importData(btn = null) {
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
          STATE.siteTheme = d.siteTheme || STATE.siteTheme || 'new';
          STATE.workout = d.workout || STATE.workout;
          STATE.semester = d.semester || STATE.semester;
          STATE.categories = d.categories || STATE.categories;
          if (!STATE.budget) STATE.budget = { limit: 0, expenses: [] };
          if (!STATE.budget.expenses) STATE.budget.expenses = [];
          ensureStateMigrations();
          localStorage.setItem('studentPlanner_v3', JSON.stringify(STATE));
          try { localStorage.setItem('studentPlanner_journal_backup_v1', JSON.stringify(STATE.journal || {})); } catch (err) {}
          isCloudDataLoaded = true;
          save();
          if (btn) runButtonProgress(btn, 200, '✓ Restored').then(() => { renderAll(); showToast('Data imported successfully!', 'success'); });
          else { renderAll(); showToast('Data imported successfully!', 'success'); }
        }
      } catch (err) {
        showToast('Invalid backup file format', 'error');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

// ==================== FIREBASE SYNC & AUTH ====================
function showDashboardSkeleton() {
  const dGrid = document.getElementById('dashboardGrid');
  if (!dGrid) return;
  dGrid.innerHTML = Array.from({ length: 4 }, () => `
    <div class="card">
      <div class="skeleton-line short" style="height:16px;"></div>
      <div class="skeleton-block" style="height:56px;"></div>
      <div class="skeleton-line"></div>
    </div>
  `).join('');
}

function renderAll() {
  applyTheme();
  renderDashboard();
  renderAssignments();
  renderExams();
  renderCourses();
  renderPlanner();
  renderTodos();
  renderJournal();
  renderHabits();
  renderWorkoutToday();
  renderWorkoutPlan();
  renderWorkoutProgress();
  renderActivities();
  renderWorkoutHistory();
  renderBudget();
  renderNotes();
  syncTodoRemindersUI();
  updateSemesterUI();
  requestAnimationFrame(() => {
    refreshAllPillGliders();
    initRubberBandScroll();
  });
}

function initAuth() {
  if (!auth || !db) {
    currentUser = null;
    isCloudDataLoaded = false;
    document.getElementById('loginOverlay').style.display = 'none';
    document.getElementById('userBadge').style.display = 'flex';
    document.getElementById('userName').textContent = 'Guest';
    document.getElementById('userAvatar').src = getGuestAvatarUrl();
    load();
    renderAll();
    return;
  }
  auth.onAuthStateChanged(user => {
    if (user) {
      currentUser = user;
      document.getElementById('loginOverlay').style.display = 'none';
      document.getElementById('userBadge').style.display = 'flex';
      document.getElementById('userAvatar').src = user.photoURL || getGuestAvatarUrl();
      document.getElementById('userName').textContent = user.displayName?.split(' ')[0] || 'User';

      if (!localStorage.getItem('studentPlanner_v3')) {
        showDashboardSkeleton();
      } else {
        renderAll();
      }

      if (unsubscribeSnapshot) unsubscribeSnapshot();
      unsubscribeSnapshot = db.collection('users').doc(user.uid).onSnapshot(doc => {
        if (doc.exists) {
          const d = doc.data();
          if (d.workout) STATE.workout = Object.assign({}, STATE.workout, d.workout);
          if (d.semester) STATE.semester = Object.assign({}, STATE.semester, d.semester);
          if (d.categories) STATE.categories = Object.assign({}, STATE.categories, d.categories);
          Object.assign(STATE, d);
          STATE.siteTheme = d.siteTheme || STATE.siteTheme || 'new';
          STATE.workout = d.workout || STATE.workout;
          STATE.semester = d.semester || STATE.semester;
          STATE.categories = d.categories || STATE.categories;
          if (!STATE.budget) STATE.budget = { limit: 0, expenses: [] };
          if (!STATE.budget.expenses) STATE.budget.expenses = [];
          ensureStateMigrations();
          localStorage.setItem('studentPlanner_v3', JSON.stringify(STATE));
          try { localStorage.setItem('studentPlanner_journal_backup_v1', JSON.stringify(STATE.journal || {})); } catch (e) {}
          isCloudDataLoaded = true;
          renderAll();
        } else {
          isCloudDataLoaded = true;
          save();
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
      document.getElementById('userAvatar').src = getGuestAvatarUrl();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
      load();
      renderAll();
    }
  });

  document.getElementById('loginBtn')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    runButtonProgress(btn, auth.signInWithPopup(provider), '✓ Signed In').catch(err => {
      console.error(err);
      showToast("Login failed: " + err.message, 'error');
    });
  });

  document.getElementById('userBadge')?.addEventListener('click', openProfileModal);
}

// ==================== INIT ====================
function init() {
  load();
  applyTheme();
  initHoldToDelete();
  initSearchExpand();

  // Current date — timezone aware
  function updateISTClock() {
    const tz = STATE.timezone || 'Asia/Kolkata';
    const now = new Date();
    document.getElementById('currentDate').textContent = now.toLocaleDateString('en-IN', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
    document.getElementById('liveClock').textContent = now.toLocaleTimeString('en-IN', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  }
  updateISTClock();
  setInterval(updateISTClock, 1000);

  // Theme toggle (swaps between New and Original with radial mask + blur icon crossfade)
  document.getElementById('themeToggle').addEventListener('click', function () {
    const next = (STATE.siteTheme || 'new') === 'new' ? 'original' : 'new';
    STATE.siteTheme = next;
    applyTheme(true, this);
    save();
    if (STATE.currentView === 'dashboard') renderDashboard();
    if (STATE.currentView === 'notes') renderNotes(document.getElementById('notesSearch')?.value || '');
    if (STATE.currentView === 'stats') renderStats();
    pulseConfirm(this);
    showToast(`Theme: ${next === 'new' ? 'New (Cream & Burnt Orange)' : 'Original'}`, 'info');
  });

  // Sidebar toggle & menu btn with crossfade icon w blur
  document.getElementById('sidebarToggle').addEventListener('click', function () {
    const sb = document.getElementById('sidebar');
    sb.classList.toggle('collapsed');
    crossfadeIcon(this, sb.classList.contains('collapsed') ? '›' : '‹');
    setTimeout(refreshAllPillGliders, 250);
  });
  document.getElementById('menuBtn').addEventListener('click', function () {
    const sb = document.getElementById('sidebar');
    if (window.innerWidth <= 768) {
      const open = sb.classList.toggle('mobile-open');
      document.getElementById('sidebarOverlay')?.classList.toggle('show', open);
      crossfadeIcon(this, open ? '✕' : '☰');
    } else {
      const collapsed = sb.classList.toggle('collapsed');
      crossfadeIcon(document.getElementById('sidebarToggle'), collapsed ? '›' : '‹');
      setTimeout(refreshAllPillGliders, 250);
    }
  });

  document.getElementById('sidebarOverlay')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.remove('mobile-open');
    document.getElementById('sidebarOverlay')?.classList.remove('show');
    crossfadeIcon(document.getElementById('menuBtn'), '☰');
  });

  document.querySelectorAll('.nav-item[data-view]').forEach(item => item.addEventListener('click', e => navigate(item.dataset.view, e)));
  document.querySelectorAll('.card-action[data-view]').forEach(btn => btn.addEventListener('click', () => navigate(btn.dataset.view)));

  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.getElementById('modalOverlay').addEventListener('click', e => { if (e.target === document.getElementById('modalOverlay')) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); closeImageViewer(); } });

  document.getElementById('semesterSettingsBtn').addEventListener('click', openSemesterSettings);

  document.getElementById('topAddBtn').addEventListener('click', () => {
    const v = STATE.currentView;
    if (v === 'assignments') openModal('Add Assignment', buildAssignmentForm(), () => saveAssignment(''));
    else if (v === 'exams') openModal('Add Exam', buildExamForm(), () => saveExam(''));
    else if (v === 'courses') openModal('Add Course', buildCourseForm(), () => saveCourse(''));
    else if (v === 'habits') openModal('Add Habit', buildHabitForm(), () => saveHabit(''));
    else if (v === 'budget') openModal('Add Expense', buildExpenseForm(), () => saveExpense());
    else if (v === 'notes') openModal('New Note', buildNoteForm(), () => saveNote(''));
    else if (v === 'planner') openModal('Add Task', buildSessionForm(), () => saveSession(''));
    else if (v === 'journal') document.getElementById('journalTextarea')?.focus();
    else if (v === 'workout') {
      if (STATE.workoutSubTab === 'activities') openLogBadminton();
      else if (STATE.workoutSubTab === 'plan') {
        const dows = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        openAddSplitExercise(dows[new Date().getDay()] || 'Mon');
      } else openLogGym('');
    } else openModal('Add Assignment', buildAssignmentForm(), () => saveAssignment(''));
  });

  document.getElementById('quickAddAssignment').addEventListener('click', () => openModal('Add Assignment', buildAssignmentForm(), () => saveAssignment('')));
  document.getElementById('quickAddExam').addEventListener('click', () => openModal('Add Exam', buildExamForm(), () => saveExam('')));

  // Assignment filters
  document.getElementById('addAssignmentBtn').addEventListener('click', () => openModal('Add Assignment', buildAssignmentForm(), () => saveAssignment('')));
  document.getElementById('assignmentFilterGroup').addEventListener('click', e => {
    const btn = e.target.closest('.filter-btn'); if (!btn) return;
    document.querySelectorAll('#assignmentFilterGroup .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active'); assignmentFilter = btn.dataset.filter; renderAssignments();
    refreshAllPillGliders();
  });
  document.getElementById('filterCourse').addEventListener('change', e => { assignmentCourseFilter = e.target.value; renderAssignments(); });

  // Exams
  document.getElementById('addExamBtn').addEventListener('click', () => openModal('Add Exam', buildExamForm(), () => saveExam('')));
  document.getElementById('examFilterGroup').addEventListener('click', e => {
    const btn = e.target.closest('.filter-btn'); if (!btn || !btn.dataset.examFilter) return;
    document.querySelectorAll('#examFilterGroup .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active'); examFilter = btn.dataset.examFilter; renderExams();
    refreshAllPillGliders();
  });

  // Courses
  document.getElementById('addCourseBtn').addEventListener('click', () => openModal('Add Course', buildCourseForm(), () => saveCourse('')));
  const cfg = document.getElementById('courseFilterGroup');
  if (cfg) {
    cfg.addEventListener('click', e => {
      const btn = e.target.closest('.filter-btn');
      if (!btn || !btn.dataset.courseFilter) return;
      document.querySelectorAll('#courseFilterGroup .filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      courseFilter = btn.dataset.courseFilter;
      renderCourses();
      refreshAllPillGliders();
    });
  }

  // Planner
  document.getElementById('prevDay')?.addEventListener('click', () => {
    if (STATE.plannerMode === 'day') STATE.dayOffset = (STATE.dayOffset || 0) - 2;
    else STATE.weekOffset = (STATE.weekOffset || 0) - 1;
    save(); renderPlanner(); nudgeEdge(document.getElementById('dailyGrid'), 'left');
  });
  document.getElementById('nextDay')?.addEventListener('click', () => {
    if (STATE.plannerMode === 'day') STATE.dayOffset = (STATE.dayOffset || 0) + 2;
    else STATE.weekOffset = (STATE.weekOffset || 0) + 1;
    save(); renderPlanner(); nudgeEdge(document.getElementById('dailyGrid'), 'right');
  });
  document.getElementById('plannerTodayBtn')?.addEventListener('click', function () {
    STATE.dayOffset = 0; STATE.weekOffset = 0; save(); renderPlanner(); pulseConfirm(this);
  });
  document.getElementById('addSomedayBtn')?.addEventListener('click', () => {
    const inp = document.getElementById('somedayInput');
    if (inp && inp.value.trim()) { addSomedayTask(inp.value); inp.value = ''; }
  });
  document.getElementById('somedayInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.value.trim()) {
      e.preventDefault(); addSomedayTask(e.target.value); e.target.value = '';
    }
  });
  document.getElementById('addSessionBtn')?.addEventListener('click', () => {
    const dateStr = STATE.plannerMode === 'day' ? addDaysToDateStr(today(), STATE.dayOffset || 0) : today();
    openModal('Add Task', buildSessionForm({ date: dateStr }), () => saveSession(''));
  });
  document.getElementById('randomizeTopicBtn')?.addEventListener('click', function () {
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
    const taskName = `[Random] ${rand.course.name} - ${rand.topic.topic || rand.topic.name || 'Topic'}`;
    addTodo(taskName);
    pulseConfirm(this);
    document.querySelector('#plannerSubTabs [data-subtab="planner-todo"]')?.click();
    showToast(`Added to Sticky Note: ${rand.topic.topic || rand.topic.name || 'Topic'}`, 'success');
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
      refreshAllPillGliders();
    });
  }

  // To-Do List
  document.getElementById('addTodoBtn')?.addEventListener('click', function () {
    const input = document.getElementById('todoInput');
    if (input.value.trim()) pulseConfirm(this);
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
    const totalMins = STATE.todoNotificationInterval || 360;
    hrInput.value = Math.floor(totalMins / 60);
    minInput.value = totalMins % 60;
    saveIntervalBtn.addEventListener('click', function () {
      const h = parseInt(hrInput.value) || 0;
      const m = parseInt(minInput.value) || 0;
      if (h === 0 && m === 0) {
        showToast('Interval must be > 0', 'error');
        return;
      }
      runButtonProgress(this, 160, '✓ Saved').then(() => {
        STATE.todoNotificationInterval = (h * 60) + m;
        STATE.todoRemindersEnabled = true;
        save();
        syncTodoRemindersUI();
        showToast(`Reminder set to ${h}h ${m}m`, 'success');
      });
    });
  }
  syncTodoRemindersUI();

  const testBtn = document.getElementById('testReminderBtn');
  if (testBtn) {
    testBtn.addEventListener('click', function () {
      pulseConfirm(this);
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
  }, 60000);
  checkTodoNotifications();

  // Habits
  document.getElementById('prevHabitMonth').addEventListener('click', () => { STATE.habitMonthOffset--; renderHabits(); nudgeEdge(document.getElementById('habitTrackerTable'), 'left'); });
  document.getElementById('nextHabitMonth').addEventListener('click', () => { STATE.habitMonthOffset++; renderHabits(); nudgeEdge(document.getElementById('habitTrackerTable'), 'right'); });
  document.getElementById('addHabitBtn').addEventListener('click', () => openModal('Add Habit', buildHabitForm(), () => saveHabit('')));

  // WORKOUT sub-tabs
  document.getElementById('prevWorkoutDay')?.addEventListener('click', () => { STATE.workoutDateOffset = (STATE.workoutDateOffset || 0) - 1; renderWorkoutToday(); nudgeEdge(document.getElementById('subtab-today'), 'left'); });
  document.getElementById('nextWorkoutDay')?.addEventListener('click', () => { STATE.workoutDateOffset = (STATE.workoutDateOffset || 0) + 1; renderWorkoutToday(); nudgeEdge(document.getElementById('subtab-today'), 'right'); });
  document.getElementById('todayWorkoutBtn')?.addEventListener('click', function () { STATE.workoutDateOffset = 0; renderWorkoutToday(); pulseConfirm(this); });

  document.getElementById('workoutSubTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('.sub-tab'); if (!btn) return;
    setWorkoutSubTab(btn.dataset.subtab);
  });
  document.getElementById('logGymBtn')?.addEventListener('click', () => openLogGym(''));
  document.getElementById('addBadmintonBtn')?.addEventListener('click', () => openLogBadminton());
  document.getElementById('addCustomActivityBtn')?.addEventListener('click', openAddCustomActivity);

  document.getElementById('historyFilterGroup')?.addEventListener('click', e => {
    const btn = e.target.closest('.filter-btn[data-history-filter]'); if (!btn) return;
    document.querySelectorAll('#historyFilterGroup .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active'); STATE.historyFilter = btn.dataset.historyFilter; renderWorkoutHistory();
    refreshAllPillGliders();
  });
  document.getElementById('activityFilterGroup')?.addEventListener('click', e => {
    const btn = e.target.closest('.filter-btn[data-activity-filter]'); if (!btn) return;
    document.querySelectorAll('#activityFilterGroup .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active'); STATE.activityFilter = btn.dataset.activityFilter; renderActivities();
    refreshAllPillGliders();
  });

  // Budget
  document.getElementById('addExpenseBtn').addEventListener('click', () => openModal('Add Expense', buildExpenseForm(), () => saveExpense()));
  document.getElementById('setBudgetBtn').addEventListener('click', () => openModal('Set Monthly Budget', buildBudgetLimitForm(), () => saveBudgetLimit()));
  document.getElementById('viewPastMonthsBtn')?.addEventListener('click', openBudgetHistoryModal);
  document.getElementById('budgetFilterGroup').addEventListener('click', e => {
    const btn = e.target.closest('.filter-btn[data-budget-filter]'); if (!btn) return;
    document.querySelectorAll('#budgetFilterGroup .filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active'); budgetFilter = btn.dataset.budgetFilter; renderBudget();
    refreshAllPillGliders();
  });

  // Notes
  document.getElementById('notesSubTabs')?.addEventListener('click', e => {
    const btn = e.target.closest('.sub-tab'); if (!btn) return;
    setNotesSubTab(btn.dataset.subtab);
  });
  document.getElementById('addNoteBtn').addEventListener('click', () => openModal('New Note', buildNoteForm(), () => saveNote('')));

  // Export / Import
  document.getElementById('exportDataBtn')?.addEventListener('click', exportData);
  document.getElementById('importDataBtn')?.addEventListener('click', importData);
  document.getElementById('offlineBtn')?.addEventListener('click', () => {
    window.isOfflineMode = true;
    document.getElementById('loginOverlay').style.display = 'none';
  });

  document.getElementById('semesterStatsCard')?.addEventListener('click', openSemesterMenu);

  checkDailyStudyPrompt();
  _lastKnownDay = today();
  setInterval(checkMidnightReset, 60000);

  initPillGliders();
  initRubberBandScroll();
  initAuth();
}

// ==================== DASHBOARD CUSTOMIZATION ====================
function getTileHTML(tileId) {
  switch (tileId) {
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
            <button class="btn btn-sm btn-outline" onclick="document.getElementById('quickNote').value=''; localStorage.removeItem('quickNote'); pulseConfirm(this);">Clear</button>
            <button class="btn btn-sm btn-primary" onclick="saveDashboardQuickNote(this)">Save Note →</button>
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

function saveDashboardQuickNote(btn = null) {
  const txt = document.getElementById('quickNote')?.value?.trim();
  if (!txt) return;
  const finish = () => {
    STATE.notes.push({ id: genId(), title: 'Quick Note', content: txt, updatedAt: new Date().toISOString(), createdAt: new Date().toISOString() });
    localStorage.setItem('quickNote', txt); save(); showToast('Saved to Notes!', 'success');
  };
  if (btn) runButtonProgress(btn, 180, '✓ Saved').then(finish);
  else finish();
}

let tempDashboardTiles = [];
function openDashboardCustomization() {
  tempDashboardTiles = JSON.parse(JSON.stringify(STATE.dashboardTiles));
  tempDashboardTiles.sort((a, b) => a.order - b.order);
  renderCustomizationModal();
}

function renderCustomizationModal() {
  const html = `
    <div style="margin-bottom: 16px; font-size: 13px; color: var(--text-muted);">Drag or use arrows to reorder tiles. Check/uncheck to show or hide tiles.</div>
    <div class="customization-list" id="customizationList" style="display:flex; flex-direction:column; gap:8px;">
      ${tempDashboardTiles.map((t, i) => `
        <div class="customization-item" style="display:flex; align-items:center; gap:12px; padding:10px; background:var(--bg-tertiary); border-radius:var(--radius-sm); border:1px solid var(--border);">
          <div style="display:flex; flex-direction:column; gap:2px;">
            <button class="icon-btn" style="width:20px; height:20px;" onclick="moveTileUp(${i})" ${i === 0 ? 'disabled' : ''}>▲</button>
            <button class="icon-btn" style="width:20px; height:20px;" onclick="moveTileDown(${i})" ${i === tempDashboardTiles.length - 1 ? 'disabled' : ''}>▼</button>
          </div>
          <div style="flex:1; display:flex; align-items:center; justify-content:space-between; gap:12px;">
            <label for="tile_${t.id}" style="font-weight:600; font-size:14px; cursor:pointer;">${t.title}</label>
            <button type="button" class="ui-switch ${t.visible ? 'is-on' : ''}" role="switch" aria-checked="${t.visible ? 'true' : 'false'}" onclick="const cb=document.getElementById('tile_${t.id}'); cb.checked=!cb.checked; toggleTileVis(${i}, cb.checked); this.classList.toggle('is-on', cb.checked); this.setAttribute('aria-checked', cb.checked); toggleSquash(this);"><span class="ui-switch-thumb"></span></button>
            <input type="checkbox" id="tile_${t.id}" ${t.visible ? 'checked' : ''} style="display:none;" />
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
    <div style="background:var(--bg-tertiary); padding:16px; border-radius:12px; border-left:4px solid ${course.color || 'var(--accent)'}; text-align:left;">
      <div style="font-size:11px; text-transform:uppercase; letter-spacing:1px; color:var(--text-muted); margin-bottom:4px;">Course</div>
      <div style="font-size:16px; font-weight:700; color:var(--text-primary); margin-bottom:8px;">${escHtml(course.name)}</div>
      ${topic ? `<div style="font-size:11px; text-transform:uppercase; letter-spacing:1px; color:var(--text-muted); margin-bottom:4px;">Topic</div>
      <div style="font-size:15px; font-weight:600; color:var(--accent);">${escHtml(topic.topic || 'Untitled')}</div>
      <div style="margin-top:6px; font-size:12px; color:var(--text-muted);">Difficulty: ${topic.difficulty || 'medium'} ${topic.done ? '| ✅ Done' : '| ⏳ Pending'}</div>` : `<div style="font-size:13px; color:var(--text-muted);">No syllabus topics added for this course.</div>`}
    </div>`;
  el.classList.remove('skeleton-handoff-in'); void el.offsetWidth; el.classList.add('skeleton-handoff-in');
  const randBtn = document.querySelector('#randomTopicArea .btn-primary');
  if (randBtn) pulseConfirm(randBtn);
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
      requestAnimationFrame(() => refreshAllPillGliders());
    });
  }
  const activeTab = STATE.statsSubTab || 'stats-study';
  renderStatsTab(activeTab);
}

function renderStatsTab(tab) {
  switch (tab) {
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
    ctx.save(); ctx.translate(x + barW / 2, h - 4); ctx.rotate(-Math.PI / 4);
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
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-muted') || '#666';
    ctx.font = '9px Inter';
    ctx.save(); ctx.translate(x, h - 4); ctx.rotate(-Math.PI / 4);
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

  const total = data.reduce((a, b) => a + b, 0);
  if (total === 0) {
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--text-muted') || '#666';
    ctx.font = '14px Inter';
    ctx.fillText('No data', w / 2 - 25, h / 2);
    return;
  }

  const cx = w / 2;
  const cy = h / 2;
  const r = Math.min(w, h) / 2 - 30;
  let startAngle = -Math.PI / 2;

  // Colors (generate slightly different shades of the base color if needed, or use a palette)
  const colors = (STATE.siteTheme || 'new') === 'new'
    ? ['#D9541E', '#111111', '#1E7E4C', '#1D5A9E', '#B07305', '#C8372D', '#157B75', '#E67635']
    : [color, '#4a90e2', '#4caf7d', '#f0965a', '#e8c44a', '#e05c5c', '#20b2aa', '#9b59b6'];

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
      ctx.fillText(`${labels[i]} (${Math.round((val / total) * 100)}%)`, lx, ly);
    }

    startAngle += sliceAngle;
  });
}

function updateStatsConfig(key, value) {
  if (!STATE.statsConfig) STATE.statsConfig = { type: 'bar', range: 'month' };
  STATE.statsConfig[key] = value;
  save();
  const activePanel = document.querySelector('#view-stats .subtab-panel.active');
  if (activePanel) {
    activePanel.classList.remove('skeleton-handoff-in');
    void activePanel.offsetWidth;
    activePanel.classList.add('skeleton-handoff-in');
  }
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

  const td = today();
  for (let i = range - 1; i >= 0; i--) {
    const ds = addDaysToDateStr(td, -i);
    const log = logs.find(l => l.date === ds);
    const histCount = (STATE.todoHistory && typeof STATE.todoHistory[ds] === 'number') ? STATE.todoHistory[ds] : null;
    const fallbackCount = (STATE.todos || []).filter(t => t.done && (t.completedDate || (t.completedAt ? localDateStr(new Date(t.completedAt)) : '')) === ds).length;
    const todosCompleted = histCount !== null ? histCount : fallbackCount;
    dataPoints.push({ date: ds, hours: log ? log.hours : 0, todos: todosCompleted });
  }

  const totalHours = dataPoints.reduce((s, l) => s + l.hours, 0);
  const avgHours = totalHours / Math.max(1, range);
  const maxDay = dataPoints.reduce((m, l) => l.hours > m.hours ? l : m, { hours: 0 });

  document.getElementById('studyStatsCards').innerHTML = `
    <div class="stat-card stat-purple"><div class="stat-icon">📚</div><div class="stat-content"><div class="stat-value">${totalHours.toFixed(1)}h</div><div class="stat-label">Total (${range} days)</div></div></div>
    <div class="stat-card stat-blue"><div class="stat-icon">📈</div><div class="stat-content"><div class="stat-value">${avgHours.toFixed(1)}h</div><div class="stat-label">Daily Average</div></div></div>
    <div class="stat-card stat-green"><div class="stat-icon">🔥</div><div class="stat-content"><div class="stat-value">${maxDay.hours}h</div><div class="stat-label">Best Day</div></div></div>
    <div class="stat-card stat-orange"><div class="stat-icon">📅</div><div class="stat-content"><div class="stat-value">${dataPoints.filter(l => l.hours > 0).length}</div><div class="stat-label">Days Studied</div></div></div>
  `;

  drawConfiguredChart('studyHoursChart', dataPoints.map(l => l.date.slice(5)), dataPoints.map(l => l.hours), getThemeAccent(), 'Hours');
  drawConfiguredChart('todoStatsChart', dataPoints.map(l => l.date.slice(5)), dataPoints.map(l => l.todos), STATE.siteTheme === 'new' ? '#111111' : '#4caf7d', 'To-Dos');
}

function renderAssignmentStats() {
  const total = STATE.assignments.length + (STATE.completedAssignments || []).length;
  const done = (STATE.completedAssignments || []).length;
  const pending = STATE.assignments.filter(a => a.status !== 'done').length;
  const inProg = STATE.assignments.filter(a => a.status === 'in-progress').length;

  document.getElementById('assignmentStatsCards').innerHTML = `
    <div class="stat-card stat-purple"><div class="stat-icon">📝</div><div class="stat-content"><div class="stat-value">${total}</div><div class="stat-label">Total Assignments</div></div></div>
    <div class="stat-card stat-green"><div class="stat-icon">✅</div><div class="stat-content"><div class="stat-value">${done}</div><div class="stat-label">Completed</div></div></div>
    <div class="stat-card stat-orange"><div class="stat-icon">⏳</div><div class="stat-content"><div class="stat-value">${pending}</div><div class="stat-label">Pending</div></div></div>
    <div class="stat-card stat-blue"><div class="stat-icon">🛠️</div><div class="stat-content"><div class="stat-value">${inProg}</div><div class="stat-label">In Progress</div></div></div>
  `;

  // Completion over time (by completion date)
  const completed = (STATE.completedAssignments || []).filter(a => a.completedAt).sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  const range = getStatsDateRange(STATE.statsConfig?.range);
  const dataPoints = [];
  const td = today();
  for (let i = range - 1; i >= 0; i--) {
    const ds = addDaysToDateStr(td, -i);
    dataPoints.push({ date: ds, count: completed.filter(a => a.completedAt && localDateStr(new Date(a.completedAt)) === ds).length });
  }
  drawConfiguredChart('assignmentChart', dataPoints.map(l => l.date.slice(5)), dataPoints.map(l => l.count), STATE.siteTheme === 'new' ? '#1E7E4C' : '#4caf7d', 'Completed');
}

function renderWorkoutStats() {
  const gymLogs = STATE.workout.gymLogs || [];
  const liftLogs = STATE.workout.liftLogs || [];
  const badLogs = STATE.workout.badmintonLogs || [];
  const actLogs = STATE.workout.activityLogs || [];
  const totalGym = gymLogs.length + liftLogs.length;
  const totalBad = badLogs.length;
  const totalAct = actLogs.length;
  const totalCal = gymLogs.reduce((s, g) => s + (g.calories || 0), 0) + badLogs.reduce((s, b) => s + (b.calories || 0), 0) + actLogs.reduce((s, a) => s + (a.calories || 0), 0);

  document.getElementById('workoutStatsCards').innerHTML = `
    <div class="stat-card stat-blue"><div class="stat-icon">🏋️</div><div class="stat-content"><div class="stat-value">${totalGym}</div><div class="stat-label">Gym & Lift Sets</div></div></div>
    <div class="stat-card stat-green"><div class="stat-icon">🏸</div><div class="stat-content"><div class="stat-value">${totalBad}</div><div class="stat-label">Badminton</div></div></div>
    <div class="stat-card stat-purple"><div class="stat-icon">🏃</div><div class="stat-content"><div class="stat-value">${totalAct}</div><div class="stat-label">Other Activities</div></div></div>
    <div class="stat-card stat-orange"><div class="stat-icon">🔥</div><div class="stat-content"><div class="stat-value">${totalCal}</div><div class="stat-label">Total Calories</div></div></div>
  `;

  const range = getStatsDateRange(STATE.statsConfig?.range);
  const dataPoints = [];
  const td = today();
  for (let i = range - 1; i >= 0; i--) {
    const ds = addDaysToDateStr(td, -i);
    const gymMin = gymLogs.filter(g => g.date === ds).reduce((s, g) => s + (g.duration || 0), 0);
    const liftMin = liftLogs.filter(l => l.date === ds).reduce((s, l) => s + ((l.sets?.length || 1) * 4), 0);
    const badMin = badLogs.filter(b => b.date === ds).reduce((s, b) => s + (b.duration || 0), 0);
    const actMin = actLogs.filter(a => a.date === ds).reduce((s, a) => s + (a.duration || 0), 0);
    dataPoints.push({ date: ds, mins: gymMin + liftMin + badMin + actMin });
  }
  drawConfiguredChart('workoutChart', dataPoints.map(l => l.date.slice(5)), dataPoints.map(l => l.mins), STATE.siteTheme === 'new' ? '#111111' : '#4a90e2', 'Minutes');
}

function renderSemesterStats() {
  const current = STATE.semester;
  const prev = STATE.semesters || [];

  document.getElementById('semesterStatsCards').innerHTML = `
    <div class="stat-card stat-purple"><div class="stat-icon">🎓</div><div class="stat-content"><div class="stat-value">${escHtml(current.name || 'Current')}</div><div class="stat-label">Current Semester</div></div></div>
    <div class="stat-card stat-blue"><div class="stat-icon">📊</div><div class="stat-content"><div class="stat-value">${escHtml(current.marksLastInternals || '—')}</div><div class="stat-label">Internal Marks</div></div></div>
    <div class="stat-card stat-green"><div class="stat-icon">🏆</div><div class="stat-content"><div class="stat-value">${escHtml(current.marksLastSemester || '—')}</div><div class="stat-label">Semester Grade</div></div></div>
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
    ctx.fillText('No previous semesters to compare. Archive your current semester to see comparisons.', w / 2, 125);
    return;
  }
  const sems = [...prev, { name: current.name, marksLastSemester: current.marksLastSemester }];
  const labels = sems.map(s => s.name || 'Sem');
  const values = sems.map(s => parseFloat(s.marksLastSemester) || 0);
  drawConfiguredChart('semesterCompareChart', labels, values, getThemeAccent(), 'Score');
}

// ==================== DAILY STUDY HOURS POPUP ====================
function checkDailyStudyPrompt() {
  const td = today();
  if (STATE.lastStudyPromptDate === td) return;
  // Check if yesterday's study hours are logged
  const d = new Date(); d.setDate(d.getDate() - 1);
  const yesterday = d.toISOString().split('T')[0];
  const logged = (STATE.studyLogs || []).find(l => l.date === yesterday);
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
          <button class="btn btn-primary" onclick="saveStudyLog('${yesterday}', this)">Save</button>
        </div>
      `);
    }, 1500);
  }
  STATE.lastStudyPromptDate = td;
  save();
}

function skipStudyPrompt() { closeModal(); }

function openStudyLogsModal() {
  const logs = [...(STATE.studyLogs || [])].sort((a, b) => b.date.localeCompare(a.date));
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
              <button class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deleteStudyLog', l.date)}>🗑️</button>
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
      <button class="btn btn-primary" onclick="saveEditedStudyLog('${date}', this)">Save</button>
    </div>
  `);
}

function openLogStudyHoursModal() {
  const d = new Date(); d.setDate(d.getDate() + (STATE.dayOffset || 0));
  const dateStr = d.toISOString().split('T')[0];
  openModal('📚 Log Study Hours', `
    <div class="form-group"><label class="form-label">Select Date</label><input class="form-input" type="date" id="f_studyDate" value="${dateStr}" max="${new Date().toISOString().split('T')[0]}"/></div>
    <div class="form-group"><label class="form-label">Hours Studied *</label><input class="form-input" type="number" min="0" max="24" step="0.5" id="f_studyHoursInput" placeholder="e.g. 4.5"/></div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" onclick="saveCustomStudyLog(this)">Save</button>
    </div>
  `);
}

function saveCustomStudyLog(btn = null) {
  const date = document.getElementById('f_studyDate')?.value;
  const hours = parseFloat(document.getElementById('f_studyHoursInput')?.value) || 0;
  if (!date || hours <= 0) { showToast('Enter valid date and hours', 'error'); return; }
  const finish = () => {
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
  };
  if (btn) runButtonProgress(btn, 160, '✓ Logged').then(finish);
  else finish();
}

function saveEditedStudyLog(date, btn = null) {
  const hours = parseFloat(document.getElementById('f_editStudyHours')?.value) || 0;
  const finish = () => {
    const existing = STATE.studyLogs.findIndex(l => l.date === date);
    if (existing >= 0) STATE.studyLogs[existing].hours = hours;
    save();
    if (STATE.currentView === 'stats') renderStats();
    openStudyLogsModal();
    showToast('Log updated', 'success');
  };
  if (btn) runButtonProgress(btn, 160, '✓ Updated').then(finish);
  else finish();
}

function deleteStudyLog(date) {
  STATE.studyLogs = STATE.studyLogs.filter(l => l.date !== date);
  save();
  if (STATE.currentView === 'stats') renderStats();
  openStudyLogsModal();
  showToast('Log deleted', 'info');
}

function saveStudyLog(date, btn = null) {
  const hours = parseFloat(document.getElementById('f_studyHours')?.value) || 0;
  const finish = () => {
    if (!STATE.studyLogs) STATE.studyLogs = [];
    const existing = STATE.studyLogs.findIndex(l => l.date === date);
    if (existing >= 0) STATE.studyLogs[existing] = { date, hours };
    else STATE.studyLogs.push({ date, hours });
    save(); closeModal();
    showToast('Study hours logged!', 'success');
    if (STATE.currentView === 'stats') renderStats();
  };
  if (btn) runButtonProgress(btn, 160, '✓ Saved').then(finish);
  else finish();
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
          <div><strong>${escHtml(s.name || 'Semester')}</strong></div>
          <div>
            <button class="icon-btn" onclick="editPreviousSemester(${i})">✏️</button>
            <button class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deletePreviousSemester', i)}>🗑️</button>
          </div>
        </div>
        <div style="font-size:12px; color:var(--text-muted); margin-top:4px;">${formatDate(s.startDate)} → ${formatDate(s.endDate)}</div>
        ${s.marksInternals ? `<div style="font-size:13px; margin-top:6px;">Internal Marks: <strong>${escHtml(s.marksInternals)}</strong></div>` : ''}
        ${s.marksSemester ? `<div style="font-size:13px;">Semester Grade: <strong>${escHtml(s.marksSemester)}</strong></div>` : ''}
        ${(s.completedExams || []).length ? `<div style="font-size:12px; color:var(--text-muted); margin-top:4px;">📝 ${s.completedExams.length} exams completed</div>` : ''}
      </div>
    `).join('');

  const futureHtml = future.length === 0 ? '<div class="empty-state"><span>🔮</span><p>No future semesters planned.</p></div>'
    : future.map((s, i) => `
      <div class="note-card" style="min-height:auto; padding:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div><strong>${escHtml(s.name || 'Semester')}</strong></div>
          <div>
            <button class="icon-btn" onclick="editFutureSemester(${i})">✏️</button>
            <button class="icon-btn del hold-delete-btn" ${holdDeleteAttrs('deleteFutureSemester', i)}>🗑️</button>
          </div>
        </div>
        <div style="font-size:12px; color:var(--text-muted); margin-top:4px;">${formatDate(s.startDate)} → ${formatDate(s.endDate)}</div>
      </div>
    `).join('');

  openModal('🎓 Semester Manager', `
    <div class="sub-tabs" id="semesterModalTabs" style="margin-bottom:16px;">
      <button class="sub-tab active" onclick="this.parentElement.querySelectorAll('.sub-tab').forEach(b=>b.classList.remove('active')); this.classList.add('active'); document.getElementById('semCurrentPanel').style.display='block'; document.getElementById('semPrevPanel').style.display='none'; document.getElementById('semFuturePanel').style.display='none'; refreshAllPillGliders();">Current</button>
      <button class="sub-tab" onclick="this.parentElement.querySelectorAll('.sub-tab').forEach(b=>b.classList.remove('active')); this.classList.add('active'); document.getElementById('semCurrentPanel').style.display='none'; document.getElementById('semPrevPanel').style.display='block'; document.getElementById('semFuturePanel').style.display='none'; refreshAllPillGliders();">Previous</button>
      <button class="sub-tab" onclick="this.parentElement.querySelectorAll('.sub-tab').forEach(b=>b.classList.remove('active')); this.classList.add('active'); document.getElementById('semCurrentPanel').style.display='none'; document.getElementById('semPrevPanel').style.display='none'; document.getElementById('semFuturePanel').style.display='block'; refreshAllPillGliders();">Future</button>
    </div>
    <div id="semCurrentPanel">
      <div style="background:var(--bg-tertiary); padding:16px; border-radius:10px; margin-bottom:16px;">
        <div style="font-size:18px; font-weight:700;">${escHtml(current.name || 'Semester')}</div>
        <div style="font-size:13px; color:var(--text-muted); margin-top:4px;">${formatDate(current.startDate)} → ${formatDate(current.endDate)}</div>
        <div style="margin-top:8px; font-size:13px;">Internal Marks: <strong>${escHtml(current.marksLastInternals || '—')}</strong></div>
        <div style="font-size:13px;">Semester Grade: <strong>${escHtml(current.marksLastSemester || '—')}</strong></div>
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
    completedExams: [...(STATE.completedExams || [])],
    courses: STATE.courses.filter(c => c.status === 'completed').map(c => ({ name: c.name, code: c.code, grade: c.grade })),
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
      <input class="form-input" id="f_prevSemName" value="${escHtml(s.name || '')}"/>
    </div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Internal Marks</label><input class="form-input" id="f_prevSemInt" value="${escHtml(s.marksInternals || '')}"/></div>
      <div class="form-group"><label class="form-label">End Sem / Grade</label><input class="form-input" id="f_prevSemEndM" value="${escHtml(s.marksSemester || '')}"/></div>
    </div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Start Date</label><input class="form-input" type="date" id="f_prevSemStart" value="${s.startDate || ''}"/></div>
      <div class="form-group"><label class="form-label">End Date</label><input class="form-input" type="date" id="f_prevSemEnd" value="${s.endDate || ''}"/></div>
    </div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="openSemesterMenu()">Cancel</button>
      <button class="btn btn-primary" onclick="savePreviousSemester(${index}, this)">Save</button>
    </div>
  `);
}

function savePreviousSemester(index, btn = null) {
  const finish = () => {
    STATE.semesters[index].name = document.getElementById('f_prevSemName')?.value?.trim() || 'Semester';
    STATE.semesters[index].marksInternals = document.getElementById('f_prevSemInt')?.value || '';
    STATE.semesters[index].marksSemester = document.getElementById('f_prevSemEndM')?.value || '';
    STATE.semesters[index].startDate = document.getElementById('f_prevSemStart')?.value || '';
    STATE.semesters[index].endDate = document.getElementById('f_prevSemEnd')?.value || '';
    save();
    openSemesterMenu();
    if (STATE.currentView === 'stats') renderStats();
  };
  if (btn) runButtonProgress(btn, 160, '✓ Saved').then(finish);
  else finish();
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
      <button class="btn btn-primary" onclick="saveFutureSemester(-1, this)">Add Semester</button>
    </div>
  `);
}

function editFutureSemester(index) {
  const s = STATE.futureSemesters[index];
  if (!s) return;
  openModal('✏️ Edit Future Semester', `
    <div class="form-group">
      <label class="form-label">Semester Name</label>
      <input class="form-input" id="f_futureSemName" value="${escHtml(s.name || '')}"/>
    </div>
    <div class="form-row">
      <div class="form-group"><label class="form-label">Start Date</label><input class="form-input" type="date" id="f_futureSemStart" value="${s.startDate || ''}"/></div>
      <div class="form-group"><label class="form-label">End Date</label><input class="form-input" type="date" id="f_futureSemEnd" value="${s.endDate || ''}"/></div>
    </div>
    <div class="form-actions">
      <button class="btn btn-outline" onclick="openSemesterMenu()">Cancel</button>
      <button class="btn btn-primary" onclick="saveFutureSemester(${index}, this)">Save</button>
    </div>
  `);
}

function saveFutureSemester(index, btn = null) {
  const finish = () => {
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
  };
  if (btn) runButtonProgress(btn, 160, '✓ Saved').then(finish);
  else finish();
}

function deleteFutureSemester(index) {
  STATE.futureSemesters.splice(index, 1);
  save(); openSemesterMenu();
  showToast('Future semester deleted', 'info');
}

// ==================== TIMEZONE ====================
function openTimezoneModal() {
  const timezones = [
    { value: 'Asia/Kolkata', label: 'IST (India, Delhi) - Default' },
    { value: 'America/New_York', label: 'EST (New York)' },
    { value: 'America/Chicago', label: 'CST (Chicago)' },
    { value: 'America/Denver', label: 'MST (Denver)' },
    { value: 'America/Los_Angeles', label: 'PST (Los Angeles)' },
    { value: 'Europe/London', label: 'GMT (London)' },
    { value: 'Europe/Paris', label: 'CET (Paris)' },
    { value: 'Europe/Berlin', label: 'CET (Berlin)' },
    { value: 'Asia/Dubai', label: 'GST (Dubai)' },
    { value: 'Asia/Singapore', label: 'SGT (Singapore)' },
    { value: 'Asia/Tokyo', label: 'JST (Tokyo)' },
    { value: 'Australia/Sydney', label: 'AEST (Sydney)' },
    { value: 'Pacific/Auckland', label: 'NZST (Auckland)' },
    { value: 'custom', label: 'Custom...' }
  ];
  const isCustom = !timezones.find(tz => tz.value === STATE.timezone) && STATE.timezone;
  const opts = timezones.map(tz => `<option value="${tz.value}" ${(STATE.timezone === tz.value || (tz.value === 'custom' && isCustom)) ? 'selected' : ''}>${tz.label}</option>`).join('');
  openModal('🌐 Timezone Settings', `
    <div class="form-group">
      <label class="form-label">Your Timezone</label>
      <select class="form-select" id="f_timezone" onchange="document.getElementById('customTzGroup').classList.toggle('expanded', this.value === 'custom')">
        ${opts}
      </select>
    </div>
    <div class="expand-collapse ${isCustom ? 'expanded' : ''}" id="customTzGroup">
      <div class="expand-collapse-inner">
        <div class="form-group" style="margin-top:8px;">
          <label class="form-label">Custom Timezone (e.g., UTC)</label>
          <input type="text" class="form-input" id="f_customTimezone" placeholder="Enter timezone" value="${isCustom ? STATE.timezone : ''}" />
        </div>
      </div>
    </div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveTimezone(this)">Save</button></div>
  `);
}

function saveTimezone(btn = null) {
  const sel = document.getElementById('f_timezone')?.value;
  const finish = () => {
    STATE.timezone = sel === 'custom' ? (document.getElementById('f_customTimezone')?.value.trim() || 'Asia/Kolkata') : sel;
    save(); closeModal();
    showToast('Timezone updated! All dates will reflect this.', 'success');
  };
  if (btn) runButtonProgress(btn, 160, '✓ Saved').then(finish);
  else finish();
}

// ==================== CURRENCY ====================
function openCurrencyModal() {
  const currencies = [
    { symbol: '₹', code: 'INR', label: 'Indian Rupee (₹) - Default' },
    { symbol: '$', code: 'USD', label: 'US Dollar ($)' },
    { symbol: '€', code: 'EUR', label: 'Euro (€)' },
    { symbol: '£', code: 'GBP', label: 'British Pound (£)' },
    { symbol: '¥', code: 'JPY', label: 'Japanese Yen (¥)' },
    { symbol: 'A$', code: 'AUD', label: 'Australian Dollar (A$)' },
    { symbol: 'C$', code: 'CAD', label: 'Canadian Dollar (C$)' },
    { symbol: 'CHF', code: 'CHF', label: 'Swiss Franc (CHF)' },
    { symbol: '₹', code: 'NPR', label: 'Nepalese Rupee (₹)' },
    { symbol: '฿', code: 'THB', label: 'Thai Baht (฿)' },
    { symbol: 'custom', code: 'custom', label: 'Custom...' }
  ];
  const isCustom = !currencies.find(c => c.code === STATE.currency?.code) && STATE.currency?.code;
  const opts = currencies.map(c => `<option value="${c.code}" data-symbol="${c.symbol}" ${(STATE.currency?.code === c.code || (c.code === 'custom' && isCustom)) ? 'selected' : ''}>${c.label}</option>`).join('');

  openModal('💱 Currency Settings', `
    <div class="form-group">
      <label class="form-label">Budget Currency</label>
      <select class="form-select" id="f_currency" onchange="document.getElementById('customCurGroup').classList.toggle('expanded', this.value === 'custom')">
        ${opts}
      </select>
    </div>
    <div class="expand-collapse ${isCustom ? 'expanded' : ''}" id="customCurGroup">
      <div class="expand-collapse-inner">
        <div class="form-row" style="margin-top:8px;">
          <div class="form-group"><label class="form-label">Symbol</label><input type="text" class="form-input" id="f_customSymbol" placeholder="e.g. R" value="${isCustom ? STATE.currency?.symbol : ''}" /></div>
          <div class="form-group"><label class="form-label">Code</label><input type="text" class="form-input" id="f_customCode" placeholder="e.g. ZAR" value="${isCustom ? STATE.currency?.code : ''}" /></div>
        </div>
      </div>
    </div>
    <div class="form-actions"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="saveCurrency(this)">Save</button></div>
  `);
}

function saveCurrency(btn = null) {
  const sel = document.getElementById('f_currency');
  const finish = () => {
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
  };
  if (btn) runButtonProgress(btn, 160, '✓ Saved').then(finish);
  else finish();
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
