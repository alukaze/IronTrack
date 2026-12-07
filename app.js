const STORAGE_KEY = "iron-homework-v1";

const samplePlans = {
  Push: [
    ["Dumbbell bench press", "30, 25, 20"],
    ["Shoulder press", "20, 15, 10"],
    ["Tricep pressdown", "30, 25, 20"],
  ],
  Pull: [
    ["Bicep curl", "30, 25, 20"],
    ["One-arm row", "45, 40, 35"],
    ["Lat pulldown", "70, 60, 50"],
  ],
  Legs: [
    ["Squat", "135, 115, 95"],
    ["Romanian deadlift", "135, 115, 95"],
    ["Calf raise", "90, 80, 70"],
  ],
};

let state = loadState();
let view = state.setupComplete ? "home" : "setup";
let workoutDraft = null;
let lastSummary = null;

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function defaultState() {
  return {
    setupComplete: false,
    baseReps: 10,
    activeDay: 0,
    exercises: { "0": [], "1": [], "2": [] },
    sessions: [],
  };
}

function migrateExercise(exercise, baseReps) {
  const weights = Array.isArray(exercise.weights) ? exercise.weights : [];
  const sessions = Math.max(0, Number(exercise.sessions) || 0);
  const hasHistory = sessions > 0 || Boolean(exercise.lastCompletedAt);
  if (!Array.isArray(exercise.sets)) {
    exercise.sets = weights.map((weight, index) => ({
      weight: Number(weight),
      target: hasHistory && index === 0 && exercise.topTarget !== null && exercise.topTarget !== undefined ? exercise.topTarget : hasHistory ? baseReps : null,
      successes: 0,
      needsWeight: exercise.stage === "needs-weight" && index === 0,
    }));
  }
  exercise.sets = exercise.sets.filter((set) => Number.isFinite(Number(set.weight)) && Number(set.weight) > 0).map((set) => ({
    weight: Number(set.weight),
    target: set.target === null || set.target === undefined ? null : Math.max(1, Number(set.target) || baseReps),
    successes: Math.max(0, Number(set.successes) || 0),
    needsWeight: Boolean(set.needsWeight),
  }));
  if (!hasHistory) {
    exercise.sets.forEach((set) => {
      set.target = null;
      set.successes = 0;
      set.needsWeight = false;
    });
  }
  exercise.needsWeight = Boolean(exercise.needsWeight || exercise.sets[0]?.needsWeight);
  if (exercise.sets[0]) exercise.sets[0].needsWeight = exercise.needsWeight;
  exercise.sets.slice(1).forEach((set) => {
    if (set.target !== null) set.target = baseReps;
    set.successes = 0;
    set.needsWeight = false;
  });
  exercise.weights = exercise.sets.map((set) => set.weight);
  exercise.sessions = sessions;
  exercise.lastCompletedAt = exercise.lastCompletedAt || null;
  return exercise;
}

function normalizeState(raw) {
  const next = { ...defaultState(), ...(raw && typeof raw === "object" ? raw : {}) };
  next.setupComplete = Boolean(next.setupComplete);
  next.baseReps = Math.max(1, Number(next.baseReps) || 10);
  next.activeDay = Math.max(0, Math.min(2, Number(next.activeDay) || 0));
  const oldExercises = next.exercises && typeof next.exercises === "object" ? next.exercises : {};
  next.exercises = { "0": oldExercises["0"] || [], "1": oldExercises["1"] || [], "2": oldExercises["2"] || [] };
  Object.values(next.exercises).forEach((list) => list.forEach((exercise) => migrateExercise(exercise, next.baseReps)));
  next.sessions = Array.isArray(next.sessions) ? next.sessions.slice(0, 60) : [];
  return next;
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && typeof saved === "object") return normalizeState(saved);
  } catch (error) {
    console.warn("Could not load saved plan", error);
  }
  return defaultState();
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function parseWeights(value) {
  return String(value)
    .split(/[ ,/]+/)
    .map(Number)
    .filter((weight) => Number.isFinite(weight) && weight > 0);
}

function formatNumber(value) {
  return Number.isInteger(Number(value)) ? String(value) : Number(value).toFixed(1).replace(/\.0$/, "");
}

function makeExercise(name, weights) {
  const parsedWeights = parseWeights(weights);
  return {
    id: uid(),
    name: name.trim(),
    weights: parsedWeights,
    sets: parsedWeights.map((weight) => ({ weight, target: null, successes: 0, needsWeight: false })),
    needsWeight: false,
    sessions: 0,
    lastCompletedAt: null,
  };
}

function splitDays() {
  return ["p", "p", "l"];
}

function dayLabel(index) {
  return ["Push", "Pull", "Legs"][index % 3];
}

function dayExercises(index) {
  const key = String(Math.max(0, Math.min(2, Number(index) || 0)));
  if (!Array.isArray(state.exercises[key])) state.exercises[key] = [];
  state.exercises[key].forEach((exercise) => migrateExercise(exercise, state.baseReps));
  return state.exercises[key];
}

function exercisePlan(exercise) {
  migrateExercise(exercise, state.baseReps);
  return exercise.sets.map((set) => ({ ...set }));
}

function dateLabel(date = new Date()) {
  return new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" }).format(date);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function render() {
  const app = document.querySelector("#app");
  if (view === "setup") {
    app.innerHTML = renderSetup();
    return;
  }
  if (view === "workout") {
    app.innerHTML = renderWorkout();
    return;
  }
  if (view === "summary") {
    app.innerHTML = renderSummary();
    return;
  }
  app.innerHTML = renderShell();
}

function renderSetup() {
  return `
    <main class="setup-wrap">
      <section class="setup-card">
        <div class="brand">
          <img src="icon.svg" alt="" />
          <div><p class="eyebrow">Private training log</p><strong>Iron Homework</strong></div>
        </div>
        <h1>Make the next rep inevitable.</h1>
        <p class="lead">Set the work once. Each time an exercise comes around, Iron Homework tells you exactly what is due and nudges each set forward one rep at a time.</p>
        <form data-form="setup">
          <div class="form-grid">
            <div class="field full-width">
              <label for="setup-reps">Rep ceiling</label>
              <input class="input" id="setup-reps" name="baseReps" type="number" min="1" max="50" value="${state.baseReps}" />
              <small>After the baseline is logged, Set 1 advances by one rep after two successful sessions. Sets 2 and 3 stay at this number.</small>
            </div>
          </div>
          <label class="checkbox-row"><input type="checkbox" name="sample" checked /><span>Load a sample plan so I can see the flow immediately. I can edit or delete these exercises.</span></label>
          <button class="primary-button full" type="submit">Build my plan</button>
        </form>
      </section>
    </main>`;
}

function renderShell() {
  const activeDay = Math.min(state.activeDay, splitDays().length - 1);
  state.activeDay = activeDay;
  return `
    <div class="app-shell">
      <header class="topbar">
        <div class="brand"><img src="icon.svg" alt="" /><div><p class="eyebrow">Train with intent</p><h1>Iron Homework</h1></div></div>
        <div class="topbar-date">${dateLabel()}</div>
      </header>
      ${view === "home" ? renderHome() : view === "plan" ? renderPlan() : renderSettings()}
      <nav class="bottom-nav" aria-label="Primary navigation">
        <button class="nav-button ${view === "home" ? "active" : ""}" data-action="go-view" data-view="home">Today</button>
        <button class="nav-button ${view === "plan" ? "active" : ""}" data-action="go-view" data-view="plan">Plan</button>
        <button class="nav-button ${view === "settings" ? "active" : ""}" data-action="go-view" data-view="settings">Settings</button>
      </nav>
    </div>`;
}

function renderDayTabs() {
  return splitDays().map((_, index) => `
    <button class="day-tab ${index === state.activeDay ? "active" : ""}" data-action="select-day" data-day="${index}">
      <span class="day-number">Workout</span><span class="day-name">${escapeHtml(dayLabel(index))}</span>
    </button>`).join("");
}

function renderHome() {
  const exercises = dayExercises(state.activeDay);
  const totalSessions = state.sessions.length;
  const needsWeight = exercises.filter((exercise) => exercise.needsWeight).length;
  return `
    <main class="screen">
      <section class="hero">
        <p class="hero-kicker">${escapeHtml(dateLabel())} · ${totalSessions} workout${totalSessions === 1 ? "" : "s"} logged</p>
        <h2>${escapeHtml(dayLabel(state.activeDay))} is due.</h2>
        <p>Your only job is to complete the prescription. The app handles the next rep and the next weight.</p>
      </section>
      <div class="section-head"><div><h2>Your split</h2><p>Push, Pull, Legs — one shared plan for each.</p></div><button class="text-button" data-action="go-view" data-view="plan">Edit plan</button></div>
      <div class="day-tabs">${renderDayTabs()}</div>
      <section class="workout-card">
        <div class="workout-card-head"><div><h3>${escapeHtml(dayLabel(state.activeDay))} homework</h3><p>${exercises.length} exercise${exercises.length === 1 ? "" : "s"} assigned</p></div><span class="progress-pill">${needsWeight ? "Needs weight" : exercises.length ? "Ready" : "Empty"}</span></div>
        ${exercises.length ? `${needsWeight ? `<p class="status-note">Add a higher weight for ${needsWeight} exercise${needsWeight === 1 ? "" : "s"} before starting.</p>` : ""}<button class="primary-button full" style="margin-top:18px" data-action="start-workout" ${needsWeight ? "disabled" : ""}>Start workout</button>` : `<div class="empty-state" style="margin-top:16px">No exercises yet. Add the first one to this day and your workout can begin.</div><button class="secondary-button full" style="margin-top:12px" data-action="go-view" data-view="plan">Add exercises</button>`}
      </section>
      <div class="section-head"><div><h2>What’s coming up</h2><p>Current prescription for ${escapeHtml(dayLabel(state.activeDay))}.</p></div></div>
      <div class="exercise-list">${exercises.length ? exercises.map(renderExercisePreview).join("") : `<div class="empty-state">Your plan is yours to shape. Start with the movements you want to repeat.</div>`}</div>
      ${renderInstallCard()}
    </main>`;
}

function renderExercisePreview(exercise) {
  const plan = exercisePlan(exercise);
  const status = exercise.sessions === 0 ? "First run" : exercise.needsWeight ? "Set 1 ready for a higher weight" : "Set 1 progressing · Sets 2–3 stay at 10";
  const weightForm = exercise.needsWeight ? `<form class="next-weight-form" data-form="next-weight" data-id="${exercise.id}"><label class="sr-only" for="next-weight-${exercise.id}">Higher weight for set 1 of ${escapeHtml(exercise.name)}</label><span class="set-prompt-label">New Set 1 weight</span><input class="input" id="next-weight-${exercise.id}" name="weight" type="number" min="${Number(plan[0]?.weight || 0) + 0.5}" step="0.5" placeholder="Higher weight" required /><button class="secondary-button" type="submit">Add</button></form>` : "";
  return `<article class="exercise-card"><div class="exercise-card-top"><div><h3>${escapeHtml(exercise.name)}</h3><p>${escapeHtml(status)} · ${exercise.sessions} logged</p></div><span class="tag">${plan.length} sets</span></div><div class="weight-track">${plan.map((set, index) => `<span class="weight-chip">Set ${index + 1} · <strong>${formatNumber(set.weight)}</strong> × ${set.target === null ? "log" : set.target}</span>`).join("")}</div>${weightForm}</article>`;
}

function renderPlan() {
  const exercises = dayExercises(state.activeDay);
  return `<main class="screen">
    <div class="section-head"><div><h2>Build the homework</h2><p>Push, Pull, Legs share one plan each.</p></div></div>
    <div class="day-tabs">${renderDayTabs()}</div>
    <div class="section-head"><div><h2>${escapeHtml(dayLabel(state.activeDay))}</h2><p>Edit the assignment for this day.</p></div></div>
    <div class="editor-list">${exercises.length ? exercises.map(renderExerciseEditor).join("") : `<div class="empty-state">Nothing assigned to this day yet.</div>`}</div>
    <form class="add-card" data-form="add-exercise">
      <div class="section-head" style="margin:0 0 12px"><div><h3>Add exercise</h3><p>Example weights: 30, 25, 20</p></div></div>
      <div class="form-grid"><div class="field"><label for="new-name">Exercise</label><input class="input" id="new-name" name="name" placeholder="Bicep curl" required /></div><div class="field"><label for="new-weights">Weights</label><input class="input" id="new-weights" name="weights" placeholder="30, 25, 20" required /></div></div>
      <button class="secondary-button full" type="submit">Add to ${escapeHtml(dayLabel(state.activeDay))}</button>
    </form>
  </main>`;
}

function renderExerciseEditor(exercise) {
  return `<form class="editor-card" data-form="edit-exercise" data-id="${exercise.id}">
    <div class="form-grid"><div class="field"><label>Exercise</label><input class="input" name="name" value="${escapeHtml(exercise.name)}" required /></div><div class="field"><label>Set weights</label><input class="input" name="weights" value="${escapeHtml(exercisePlan(exercise).map((set) => set.weight).join(", "))}" required /></div></div>
    <div class="editor-actions"><button class="danger-button" type="button" data-action="delete-exercise" data-id="${exercise.id}">Delete</button><button class="secondary-button" type="submit">Save changes</button></div>
  </form>`;
}

function renderSettings() {
  return `<main class="screen">
    <div class="section-head"><div><h2>Settings</h2><p>Small controls for how the progression behaves.</p></div></div>
    <form class="setting-card" data-form="settings">
      <h3>Progression rules</h3>
      <div class="form-grid"><div class="field full-width"><label for="settings-reps">Rep ceiling</label><input class="input" id="settings-reps" name="baseReps" type="number" min="1" max="50" value="${state.baseReps}" /><small>Set 1 advances by one rep after two successful sessions. Sets 2 and 3 stay at this number.</small></div></div>
      <button class="primary-button full" type="submit">Save settings</button><p class="status-note" id="settings-note"></p>
    </form>
    <section class="setting-card"><h3>Private backup</h3><p class="help">Your plan is stored only in this browser. Export a backup before switching phones, then import that file on the other device.</p><div class="button-row" style="margin-top:14px"><button class="secondary-button" data-action="export-data">Export backup</button><button class="secondary-button" data-action="import-data">Import backup</button><button class="danger-button" data-action="reset-data">Reset all data</button></div><input class="sr-only" id="import-file" type="file" accept=".json,application/json" /></section>
    ${renderInstallCard()}
  </main>`;
}

function renderInstallCard() {
  return `<section class="install-card"><div><h3>Save it like an app</h3><p>Open this folder from an HTTPS host on your phone, then use your browser’s “Add to Home Screen.” The icon and offline cache are already included.</p></div><div class="install-icon">↗</div></section>`;
}

function renderWorkout() {
  const exercises = dayExercises(workoutDraft.dayIndex);
  return `<main class="workout-screen"><header class="workout-header"><div><p class="eyebrow">Homework in progress</p><h1>${escapeHtml(dayLabel(workoutDraft.dayIndex))}</h1><p>${exercises.length} exercise${exercises.length === 1 ? "" : "s"} · enter the reps you actually complete</p></div><button class="secondary-button" data-action="cancel-workout">Exit</button></header><div class="workout-body">${exercises.map(renderWorkoutExercise).join("")}<div class="complete-bar"><p class="error-note" id="workout-error"></p><button class="primary-button full" data-action="complete-workout">Finish workout</button></div></div></main>`;
}

function renderWorkoutExercise(exercise) {
  const plan = exercisePlan(exercise);
  const previous = workoutDraft.entries[exercise.id] || [];
  return `<section class="workout-exercise"><div class="workout-exercise-head"><div><h2>${escapeHtml(exercise.name)}</h2><p class="workout-exercise-note">${exercise.sessions === 0 ? "Log each baseline set once." : "Set 1 progresses; Sets 2 and 3 stay at the rep ceiling."}</p></div><span class="tag">${exercise.sessions === 0 ? "Baseline" : "Progress"}</span></div>${plan.map((set, index) => `<label class="set-row"><span class="set-number">SET ${index + 1}</span><span class="set-prescription"><strong>${formatNumber(set.weight)} lb</strong><span>${set.target === null ? "Log reps" : `Target ${set.target} reps`}</span></span><span class="reps-entry"><input class="reps-input" type="number" min="0" max="999" inputmode="numeric" placeholder="reps" value="${previous[index] ?? ""}" data-reps="true" data-exercise="${exercise.id}" data-set="${index}" aria-label="Reps for ${escapeHtml(exercise.name)} set ${index + 1}" /><button class="max-button" type="button" data-action="set-max" data-exercise="${exercise.id}" data-set="${index}" aria-label="Set ${escapeHtml(exercise.name)} set ${index + 1} to 10 reps">Max</button></span></label>`).join("")}</section>`;
}

function renderSummary() {
  const feedback = lastSummary?.feedback || [];
  return `<main class="screen"><section class="summary-hero"><p class="eyebrow">Session complete</p><h1>Homework<br />submitted.</h1><p>${escapeHtml(dateLabel())}. Here is the set-by-set feedback.</p></section><div class="section-head"><div><h2>Exercise feedback</h2><p>Set 1 drives progression. Sets 2 and 3 stay steady.</p></div></div><div class="feedback-list">${feedback.length ? feedback.map(renderFeedbackExercise).join("") : `<div class="empty-state">Workout saved.</div>`}</div><button class="primary-button full" data-action="back-home">Back to today</button></main>`;
}

function renderFeedbackExercise(item) {
  return `<article class="feedback-card"><div class="feedback-card-head"><h3>${escapeHtml(item.exercise)}</h3><span class="tag">${item.rows.length} sets</span></div><div class="feedback-rows">${item.rows.map((row) => `<div class="feedback-row ${row.tone}"><span class="feedback-set">Set ${row.set}</span><span class="feedback-reps">${escapeHtml(row.reps)}</span><span class="feedback-detail">${escapeHtml(row.detail)}</span></div>`).join("")}</div></article>`;
}

function buildSamplePlan() {
  state.exercises = {};
  splitDays().forEach((_, index) => {
    const label = dayLabel(index);
    const templates = samplePlans[label] || [];
    state.exercises[String(index)] = templates.map(([name, weights]) => makeExercise(name, weights));
  });
}

function readForm(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function advanceExercise(exercise, reps) {
  migrateExercise(exercise, state.baseReps);
  if (!exercise.sets.length) return { notes: ["No weights assigned."], feedback: [] };
  exercise.sessions += 1;
  exercise.lastCompletedAt = new Date().toISOString();

  const notes = [];
  const feedback = [];
  const set1 = exercise.sets[0];
  const set1Actual = Number(reps[0]);

  exercise.sets.slice(1).forEach((set, index) => {
    const actual = Number(reps[index + 1]);
    const wasUnlogged = set.target === null;
    set.target = state.baseReps;
    set.successes = 0;
    set.needsWeight = false;
    feedback.push({
      set: index + 2,
      reps: wasUnlogged ? String(actual) : `${actual}/${state.baseReps}`,
      tone: actual > state.baseReps ? "blue" : wasUnlogged || actual >= state.baseReps ? "neutral" : "bad",
      detail: wasUnlogged && actual <= state.baseReps ? `Baseline logged — target is ${state.baseReps} next time` : actual >= state.baseReps ? "No change" : "Target not reached — no change",
    });
  });

  if (!set1) return { notes: ["No Set 1 assigned."], feedback };
  if (set1.target === null) {
    if (set1Actual > 0) {
      set1.target = Math.min(state.baseReps, set1Actual);
      set1.successes = 1;
      feedback.unshift({ set: 1, reps: `${set1Actual}/${set1.target}`, tone: "good", detail: `Completed — ${set1.successes}/2; repeat to earn ${Math.min(state.baseReps, set1.target + 1)}` });
    } else {
      set1.target = 1;
      set1.successes = 0;
      feedback.unshift({ set: 1, reps: "0", tone: "bad", detail: "Target not reached — remains 0/2" });
    }
    return { notes, feedback };
  }

  if (set1Actual < set1.target) {
    feedback.unshift({ set: 1, reps: `${set1Actual}/${set1.target}`, tone: "bad", detail: `Target not reached — remains ${set1.successes}/2` });
    return { notes, feedback };
  }

  const previousTarget = set1.target;
  if (set1Actual > previousTarget) {
    set1.target = Math.min(state.baseReps, set1Actual);
    set1.successes = 1;
  } else {
    set1.successes += 1;
  }
  if (set1.successes < 2) {
    const jumpNote = set1.target !== previousTarget ? `; target is now ${set1.target}` : "";
    feedback.unshift({ set: 1, reps: `${set1Actual}/${set1.target}`, tone: "good", detail: `Completed — ${set1.successes}/2${jumpNote}` });
    return { notes, feedback };
  }

  set1.successes = 0;
  if (set1.target >= state.baseReps) {
    exercise.needsWeight = true;
    set1.needsWeight = true;
    feedback.unshift({ set: 1, reps: `${set1Actual}/${set1.target}`, tone: "good", detail: `Completed — 2/2; add a higher weight next time` });
    return { notes, feedback };
  }

  set1.target += 1;
  feedback.unshift({ set: 1, reps: `${set1Actual}/${set1.target - 1}`, tone: "good", detail: `Completed — target is now ${set1.target}` });
  exercise.weights = exercise.sets.map((set) => set.weight);
  return { notes, feedback };
}

function addNextWeight(dayIndex, exerciseId, value) {
  const exercise = dayExercises(dayIndex).find((item) => item.id === exerciseId);
  if (!exercise) return;
  const nextWeight = Number(value);
  const currentWeights = exercise.sets.map((set) => Number(set.weight));
  if (!Number.isFinite(nextWeight) || nextWeight <= currentWeights[0]) {
    window.alert(`Enter a weight heavier than ${formatNumber(currentWeights[0])} lb.`);
    return;
  }
  const shiftedWeights = [nextWeight, currentWeights[0], currentWeights[1]].filter((weight) => Number.isFinite(weight));
  exercise.sets = shiftedWeights.map((weight, index) => ({
    weight,
    target: index === 0 ? null : state.baseReps,
    successes: 0,
    needsWeight: false,
  }));
  exercise.needsWeight = false;
  exercise.weights = exercise.sets.map((item) => item.weight);
  saveState();
  render();
}

function startWorkout() {
  const exercises = dayExercises(state.activeDay);
  if (!exercises.length) return;
  if (exercises.some((exercise) => exercise.needsWeight)) {
    window.alert("Add the next heavier weight for each flagged exercise before starting.");
    return;
  }
  workoutDraft = { dayIndex: state.activeDay, entries: {}, startedAt: new Date().toISOString() };
  view = "workout";
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function completeWorkout() {
  const exercises = dayExercises(workoutDraft.dayIndex);
  const entries = {};
  for (const exercise of exercises) {
    const inputs = [...document.querySelectorAll(`[data-reps][data-exercise="${exercise.id}"]`)];
    const values = inputs.map((input) => input.value.trim());
    if (values.some((value) => value === "" || Number(value) < 0)) {
      const error = document.querySelector("#workout-error");
      error.textContent = `Enter the reps for every set of ${exercise.name}.`;
      const firstMissing = inputs.find((input) => input.value.trim() === "");
      firstMissing?.focus();
      return;
    }
    entries[exercise.id] = values.map(Number);
  }

  const results = exercises.map((exercise) => advanceExercise(exercise, entries[exercise.id]));
  const notes = results.flatMap((result) => result.notes);
  const feedback = exercises.map((exercise, index) => ({ exercise: exercise.name, rows: results[index].feedback }));
  state.sessions.unshift({ id: uid(), dayIndex: workoutDraft.dayIndex, completedAt: new Date().toISOString(), entries });
  state.sessions = state.sessions.slice(0, 60);
  saveState();
  lastSummary = { notes, feedback };
  workoutDraft = null;
  view = "summary";
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-action]");
  if (!trigger) return;
  const action = trigger.dataset.action;

  if (action === "go-view") { view = trigger.dataset.view; render(); return; }
  if (action === "select-day") { state.activeDay = Number(trigger.dataset.day); saveState(); render(); return; }
  if (action === "start-workout") { startWorkout(); return; }
  if (action === "cancel-workout") { workoutDraft = null; view = "home"; render(); return; }
  if (action === "complete-workout") { completeWorkout(); return; }
  if (action === "set-max") {
    const input = [...document.querySelectorAll("[data-reps]")].find((candidate) => candidate.dataset.exercise === trigger.dataset.exercise && candidate.dataset.set === trigger.dataset.set);
    if (input) { input.value = "10"; input.focus(); }
    return;
  }
  if (action === "back-home") { view = "home"; render(); return; }
  if (action === "delete-exercise") {
    if (!window.confirm("Delete this exercise from the plan?")) return;
    const exercises = dayExercises(state.activeDay);
    state.exercises[String(state.activeDay)] = exercises.filter((exercise) => exercise.id !== trigger.dataset.id);
    saveState(); render(); return;
  }
  if (action === "export-data") {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `iron-homework-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    return;
  }
  if (action === "import-data") {
    document.querySelector("#import-file")?.click();
    return;
  }
  if (action === "reset-data") {
    if (!window.confirm("Reset your entire plan and workout history? This cannot be undone.")) return;
    state = defaultState();
    view = "setup";
    saveState(); render();
  }
});

document.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  const data = readForm(form);

  if (form.dataset.form === "setup") {
    state.baseReps = Math.max(1, Number(data.baseReps) || 10);
    state.activeDay = 0;
    state.setupComplete = true;
    if (data.sample === "on") buildSamplePlan(); else state.exercises = {};
    saveState(); view = "home"; render(); return;
  }

  if (form.dataset.form === "add-exercise") {
    const weights = parseWeights(data.weights);
    if (!data.name?.trim() || !weights.length) return;
    dayExercises(state.activeDay).push(makeExercise(data.name, weights));
    saveState(); render(); return;
  }

  if (form.dataset.form === "next-weight") {
    addNextWeight(state.activeDay, form.dataset.id, data.weight);
    return;
  }

  if (form.dataset.form === "edit-exercise") {
    const exercise = dayExercises(state.activeDay).find((item) => item.id === form.dataset.id);
    const weights = parseWeights(data.weights);
    if (!exercise || !data.name?.trim() || !weights.length) return;
    exercise.name = data.name.trim();
    const oldSets = exercisePlan(exercise);
    exercise.sets = weights.map((weight, index) => ({
      weight,
      target: oldSets[index] && Number(oldSets[index].weight) === Number(weight) ? oldSets[index].target : null,
      successes: oldSets[index] && Number(oldSets[index].weight) === Number(weight) ? oldSets[index].successes : 0,
      needsWeight: oldSets[index] && Number(oldSets[index].weight) === Number(weight) ? oldSets[index].needsWeight : false,
    }));
    exercise.weights = exercise.sets.map((set) => set.weight);
    saveState(); render(); return;
  }

  if (form.dataset.form === "settings") {
    state.baseReps = Math.max(1, Number(data.baseReps) || 10);
    state.activeDay = Math.min(state.activeDay, 2);
    saveState();
    const note = document.querySelector("#settings-note");
    if (note) note.textContent = "Saved. Existing exercise progress is preserved.";
    render();
  }
});

document.addEventListener("change", async (event) => {
  if (event.target.id !== "import-file") return;
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const imported = JSON.parse(await file.text());
    if (!imported || typeof imported !== "object" || !imported.exercises || typeof imported.exercises !== "object") {
      throw new Error("This is not an Iron Homework backup file.");
    }
    if (!window.confirm("Import this backup and replace the current plan and workout history?")) return;
    state = normalizeState(imported);
    workoutDraft = null;
    lastSummary = null;
    view = state.setupComplete ? "home" : "setup";
    saveState();
    render();
  } catch (error) {
    window.alert(error.message || "Could not import that backup file.");
  } finally {
    event.target.value = "";
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

render();
