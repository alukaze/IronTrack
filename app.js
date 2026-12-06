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
    split: "pplppl",
    baseReps: 10,
    increment: 5,
    activeDay: 0,
    exercises: {},
    sessions: [],
  };
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && typeof saved === "object") return { ...defaultState(), ...saved };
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
  return {
    id: uid(),
    name: name.trim(),
    weights: parseWeights(weights),
    stage: "baseline",
    topTarget: null,
    sessions: 0,
    lastCompletedAt: null,
  };
}

function splitDays() {
  const pattern = String(state.split || "").toLowerCase().replace(/[^a-z]/g, "");
  return pattern ? [...pattern] : ["p", "p", "l"];
}

function dayLabel(index) {
  const chars = splitDays();
  const char = chars[index] || "x";
  const isPplCycle = chars.length >= 3 && chars.every((item, itemIndex) => {
    const cycle = itemIndex % 3;
    return cycle === 2 ? item === "l" : item === "p";
  });
  if (isPplCycle) return ["Push", "Pull", "Legs"][index % 3];
  return { p: "Push", u: "Pull", l: "Legs", a: "Arms", c: "Conditioning", r: "Recovery" }[char] || `Day ${index + 1}`;
}

function dayExercises(index) {
  const key = String(index);
  if (!Array.isArray(state.exercises[key])) state.exercises[key] = [];
  return state.exercises[key];
}

function exercisePlan(exercise) {
  const weights = Array.isArray(exercise.weights) ? exercise.weights : [];
  if (!weights.length) return [];
  const baseline = exercise.sessions === 0 || exercise.stage === "baseline";
  return weights.map((weight, index) => {
    if (!baseline && index === 0) {
      return {
        weight,
        target: exercise.topTarget,
        kind: exercise.topTarget === null ? "test" : "top",
      };
    }
    return { weight, target: state.baseReps, kind: "standard" };
  });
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
        <p class="lead">Set the work once. Each time an exercise comes around, Iron Homework tells you exactly what is due and nudges the top set forward one rep at a time.</p>
        <form data-form="setup">
          <div class="form-grid">
            <div class="field full-width">
              <label for="setup-split">Split pattern</label>
              <input class="input" id="setup-split" name="split" value="${escapeHtml(state.split)}" autocomplete="off" spellcheck="false" />
              <small>Use PPLPPL for Push / Pull / Legs repeated, or use letters such as PULPUL.</small>
            </div>
            <div class="field">
              <label for="setup-reps">Back-off reps</label>
              <input class="input" id="setup-reps" name="baseReps" type="number" min="1" max="50" value="${state.baseReps}" />
            </div>
            <div class="field">
              <label for="setup-increment">Weight jump</label>
              <input class="input" id="setup-increment" name="increment" type="number" min="0" step="0.5" value="${state.increment}" />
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
      <span class="day-number">Day ${index + 1}</span><span class="day-name">${escapeHtml(dayLabel(index))}</span>
    </button>`).join("");
}

function renderHome() {
  const exercises = dayExercises(state.activeDay);
  const totalSessions = state.sessions.length;
  return `
    <main class="screen">
      <section class="hero">
        <p class="hero-kicker">${escapeHtml(dateLabel())} · ${totalSessions} workout${totalSessions === 1 ? "" : "s"} logged</p>
        <h2>${escapeHtml(dayLabel(state.activeDay))} is due.</h2>
        <p>Your only job is to complete the prescription. The app handles the next rep.</p>
      </section>
      <div class="section-head"><div><h2>Your split</h2><p>Tap a day to see its homework.</p></div><button class="text-button" data-action="go-view" data-view="plan">Edit plan</button></div>
      <div class="day-tabs">${renderDayTabs()}</div>
      <section class="workout-card">
        <div class="workout-card-head"><div><h3>${escapeHtml(dayLabel(state.activeDay))} homework</h3><p>${exercises.length} exercise${exercises.length === 1 ? "" : "s"} assigned</p></div><span class="progress-pill">${exercises.length ? "Ready" : "Empty"}</span></div>
        ${exercises.length ? `<button class="primary-button full" style="margin-top:18px" data-action="start-workout">Start workout</button>` : `<div class="empty-state" style="margin-top:16px">No exercises yet. Add the first one to this day and your workout can begin.</div><button class="secondary-button full" style="margin-top:12px" data-action="go-view" data-view="plan">Add exercises</button>`}
      </section>
      <div class="section-head"><div><h2>What’s coming up</h2><p>Current prescription for ${escapeHtml(dayLabel(state.activeDay))}.</p></div></div>
      <div class="exercise-list">${exercises.length ? exercises.map(renderExercisePreview).join("") : `<div class="empty-state">Your plan is yours to shape. Start with the movements you want to repeat.</div>`}</div>
      ${renderInstallCard()}
    </main>`;
}

function renderExercisePreview(exercise) {
  const plan = exercisePlan(exercise);
  const first = plan[0];
  const status = exercise.sessions === 0 ? "First run" : first.kind === "test" ? "New top set" : `Top set: ${first.target} reps`;
  return `<article class="exercise-card"><div class="exercise-card-top"><div><h3>${escapeHtml(exercise.name)}</h3><p>${escapeHtml(status)} · ${exercise.sessions} logged</p></div><span class="tag">${first ? `${formatNumber(first.weight)} lb` : "Set weights"}</span></div><div class="weight-track">${plan.map((set, index) => `<span class="weight-chip">${index === 0 ? "Top" : `Back-off ${index}`} · <strong>${formatNumber(set.weight)}</strong> × ${set.target === null ? "log" : set.target}</span>`).join("")}</div></article>`;
}

function renderPlan() {
  const exercises = dayExercises(state.activeDay);
  return `<main class="screen">
    <div class="section-head"><div><h2>Build the homework</h2><p>Weights are listed heaviest to lightest.</p></div></div>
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
    <div class="form-grid"><div class="field"><label>Exercise</label><input class="input" name="name" value="${escapeHtml(exercise.name)}" required /></div><div class="field"><label>Weights, heavy to light</label><input class="input" name="weights" value="${escapeHtml(exercise.weights.join(", "))}" required /></div></div>
    <div class="editor-actions"><button class="danger-button" type="button" data-action="delete-exercise" data-id="${exercise.id}">Delete</button><button class="secondary-button" type="submit">Save changes</button></div>
  </form>`;
}

function renderSettings() {
  return `<main class="screen">
    <div class="section-head"><div><h2>Settings</h2><p>Small controls for how the progression behaves.</p></div></div>
    <form class="setting-card" data-form="settings">
      <h3>Progression rules</h3>
      <div class="form-grid"><div class="field full-width"><label for="settings-split">Split pattern</label><input class="input" id="settings-split" name="split" value="${escapeHtml(state.split)}" /><small>PPLPPL automatically becomes Push / Pull / Legs repeated. Use U for Pull if you want an unambiguous pattern.</small></div><div class="field"><label for="settings-reps">Back-off reps</label><input class="input" id="settings-reps" name="baseReps" type="number" min="1" max="50" value="${state.baseReps}" /></div><div class="field"><label for="settings-increment">Weight jump</label><input class="input" id="settings-increment" name="increment" type="number" min="0" step="0.5" value="${state.increment}" /></div></div>
      <button class="primary-button full" type="submit">Save settings</button><p class="status-note" id="settings-note"></p>
    </form>
    <section class="setting-card"><h3>Private backup</h3><p class="help">Your plan is stored only in this browser. Export a backup before switching phones.</p><div class="button-row" style="margin-top:14px"><button class="secondary-button" data-action="export-data">Export backup</button><button class="danger-button" data-action="reset-data">Reset all data</button></div></section>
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
  return `<section class="workout-exercise"><div class="workout-exercise-head"><div><h2>${escapeHtml(exercise.name)}</h2><p class="workout-exercise-note">${exercise.sessions === 0 ? "Establish the baseline." : "Back-off sets stay steady while the top set earns its next rep."}</p></div><span class="tag">${exercise.sessions === 0 ? "Baseline" : "Progress"}</span></div>${plan.map((set, index) => `<label class="set-row"><span class="set-number">SET ${index + 1}</span><span class="set-prescription"><strong>${formatNumber(set.weight)} lb</strong><span>${set.kind === "test" ? "Log your reps" : set.kind === "top" ? `Target ≥ ${set.target} reps` : `Target ${set.target} reps`}</span></span><input class="reps-input" type="number" min="0" max="999" inputmode="numeric" placeholder="reps" value="${previous[index] ?? ""}" data-reps="true" data-exercise="${exercise.id}" data-set="${index}" aria-label="Reps for ${escapeHtml(exercise.name)} set ${index + 1}" /></label>`).join("")}</section>`;
}

function renderSummary() {
  const notes = lastSummary?.notes || ["Workout saved."];
  return `<main class="screen"><section class="summary-hero"><p class="eyebrow">Session complete</p><h1>Homework<br />submitted.</h1><p>${escapeHtml(dateLabel())}. The next prescription is already waiting.</p></section><div class="section-head"><div><h2>What changed</h2><p>Small wins, repeated until they become strength.</p></div></div><div class="note-list">${notes.map((note) => `<div class="note-item">${escapeHtml(note)}</div>`).join("")}</div><button class="primary-button full" data-action="back-home">Back to today</button></main>`;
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
  const plan = exercisePlan(exercise);
  if (!plan.length) return "No weights assigned.";
  const topActual = Number(reps[0]);
  const baseline = exercise.sessions === 0 || exercise.stage === "baseline";
  exercise.sessions += 1;
  exercise.lastCompletedAt = new Date().toISOString();

  if (baseline) {
    const hitBaseline = reps.every((value) => Number(value) >= state.baseReps);
    if (hitBaseline) {
      exercise.weights = exercise.weights.map((weight) => Number(weight) + Number(state.increment));
      exercise.stage = "top-test";
      exercise.topTarget = null;
      return `${exercise.name}: baseline complete — next time starts a new top set at ${formatNumber(exercise.weights[0])} lb.`;
    }
    exercise.stage = "baseline";
    exercise.topTarget = null;
    return `${exercise.name}: baseline repeats until every back-off set reaches ${state.baseReps} reps.`;
  }

  if (exercise.topTarget === null) {
    if (topActual >= state.baseReps) {
      exercise.weights = exercise.weights.map((weight) => Number(weight) + Number(state.increment));
      exercise.stage = "top-test";
      return `${exercise.name}: top set reached ${state.baseReps} — weight moves to ${formatNumber(exercise.weights[0])} lb next time.`;
    }
    exercise.stage = "top";
    exercise.topTarget = Math.min(state.baseReps, topActual + 1);
    return `${exercise.name}: new target is ${exercise.topTarget} reps at ${formatNumber(exercise.weights[0])} lb.`;
  }

  if (topActual >= exercise.topTarget) {
    if (topActual >= state.baseReps) {
      exercise.weights = exercise.weights.map((weight) => Number(weight) + Number(state.increment));
      exercise.stage = "top-test";
      exercise.topTarget = null;
      return `${exercise.name}: ${state.baseReps} reps earned — weight moves to ${formatNumber(exercise.weights[0])} lb next time.`;
    }
    exercise.topTarget = Math.min(state.baseReps, topActual + 1);
    return `${exercise.name}: target climbs to ${exercise.topTarget} reps at ${formatNumber(exercise.weights[0])} lb.`;
  }

  return `${exercise.name}: keep the ${exercise.topTarget}-rep target next time and build it from there.`;
}

function startWorkout() {
  const exercises = dayExercises(state.activeDay);
  if (!exercises.length) return;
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

  const notes = exercises.map((exercise) => advanceExercise(exercise, entries[exercise.id]));
  state.sessions.unshift({ id: uid(), dayIndex: workoutDraft.dayIndex, completedAt: new Date().toISOString(), entries });
  state.sessions = state.sessions.slice(0, 60);
  saveState();
  lastSummary = { notes };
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
    state.split = String(data.split || "pplppl").toLowerCase().replace(/[^a-z]/g, "") || "pplppl";
    state.baseReps = Math.max(1, Number(data.baseReps) || 10);
    state.increment = Math.max(0, Number(data.increment) || 0);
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

  if (form.dataset.form === "edit-exercise") {
    const exercise = dayExercises(state.activeDay).find((item) => item.id === form.dataset.id);
    const weights = parseWeights(data.weights);
    if (!exercise || !data.name?.trim() || !weights.length) return;
    exercise.name = data.name.trim();
    exercise.weights = weights;
    saveState(); render(); return;
  }

  if (form.dataset.form === "settings") {
    state.split = String(data.split || state.split).toLowerCase().replace(/[^a-z]/g, "") || "pplppl";
    state.baseReps = Math.max(1, Number(data.baseReps) || 10);
    state.increment = Math.max(0, Number(data.increment) || 0);
    state.activeDay = Math.min(state.activeDay, splitDays().length - 1);
    saveState();
    const note = document.querySelector("#settings-note");
    if (note) note.textContent = "Saved. Existing exercise progress is preserved.";
    render();
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

render();
