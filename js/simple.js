// ===================================
// Simple Mode — Quiz Logic
// ===================================

const SIMPLE_GENRES = [
  { id: "literary-fiction", label: "Literary Fiction", subtitle: "Classic & contemporary novels" },
  { id: "sci-fi", label: "Sci-Fi", subtitle: "Space, tech & future worlds" },
  { id: "fantasy", label: "Fantasy", subtitle: "Magic & mythical realms" },
  { id: "mystery", label: "Mystery", subtitle: "Whodunits & puzzles" },
  { id: "romance", label: "Romance", subtitle: "Love stories & relationships" },
  { id: "thriller", label: "Thriller", subtitle: "Suspense & tension" },
  { id: "horror", label: "Horror", subtitle: "Scares & the supernatural" },
  { id: "historical", label: "Historical", subtitle: "Past eras & real events" },
  { id: "biography", label: "Biography & Memoir", subtitle: "True life stories" },
  { id: "self-help", label: "Self-Help", subtitle: "Growth & knowledge" }
];

// Options above whose catalog genres have another name
const SIMPLE_GENRE_MATCHES = {
  "literary-fiction": ["fiction"],
  "historical": ["historical-fiction"],
  "self-help": ["self-help", "knowledge"]
};

// ===================================
// State
// ===================================
const simpleState = {
  step: "simple-welcome",
  genre: null,
  theme: null,
  mood: null,
  length: null,
  seenBookIds: []
};

// ===================================
// Step Navigation
// ===================================
const SIMPLE_STEPS = ["simple-welcome", "simple-genre", "simple-theme", "simple-mood", "simple-length"];

function simpleGetProgressSteps() {
  return [
    { id: "simple-genre", label: "Genre" },
    { id: "simple-theme", label: "Theme" },
    { id: "simple-mood", label: "Mood" },
    { id: "simple-length", label: "Length" }
  ];
}

function simpleGoToStep(stepName) {
  $$("#page-simple .step.active").forEach((el) => el.classList.remove("active"));
  const target = $(`#step-${stepName}`);
  if (target) target.classList.add("active");
  simpleState.step = stepName;
  simpleRenderProgressBar();
}

function simpleRenderProgressBar() {
  const header = $("#simple-progress-header");
  const stepIdx = SIMPLE_STEPS.indexOf(simpleState.step);

  if (stepIdx >= 1 && simpleState.step !== "simple-result" && simpleState.step !== "simple-no-match") {
    header.classList.remove("hidden");
  } else {
    header.classList.add("hidden");
    return;
  }

  const progressSteps = simpleGetProgressSteps();
  const currentProgressIdx = progressSteps.findIndex((s) => s.id === simpleState.step);

  $("#simple-progress-bar").innerHTML = progressSteps
    .map((s, i) => {
      const classes = [];
      if (i < currentProgressIdx) classes.push("completed");
      if (i === currentProgressIdx) classes.push("active");
      return `<div class="progress-segment ${classes.join(" ")}"></div>`;
    })
    .join("");

  $("#simple-progress-labels").innerHTML = progressSteps
    .map((s, i) => {
      const classes = [];
      if (i < currentProgressIdx) classes.push("completed");
      if (i === currentProgressIdx) classes.push("active");
      return `<span class="${classes.join(" ")}">${s.label}</span>`;
    })
    .join("");
}

function simpleGoBack() {
  const currentIdx = SIMPLE_STEPS.indexOf(simpleState.step);
  if (currentIdx > 0) {
    simpleGoToStep(SIMPLE_STEPS[currentIdx - 1]);
  }
}

// ===================================
// Option Rendering & Selection
// ===================================
function simpleRenderOptions(containerId, options, category) {
  const container = $(`#${containerId}`);
  container.innerHTML = "";

  options.forEach((opt, i) => {
    const card = document.createElement("button");
    card.className = "option-card";
    card.style.animationDelay = `${i * 40}ms`;

    let html = `<div class="option-label">${opt.label}</div>`;
    if (opt.subtitle) {
      html += `<div class="option-subtitle">${opt.subtitle}</div>`;
    }

    card.innerHTML = html;
    card.addEventListener("click", () => simpleSelectOption(category, opt.id));
    container.appendChild(card);
  });
}

function simpleSelectOption(category, value) {
  simpleState[category] = value;

  const categoryToStep = {
    genre: "simple-genre",
    theme: "simple-theme",
    mood: "simple-mood",
    length: "simple-length"
  };

  const currentStep = categoryToStep[category];
  const currentIdx = SIMPLE_STEPS.indexOf(currentStep);
  const nextIdx = currentIdx + 1;

  if (nextIdx < SIMPLE_STEPS.length) {
    simpleGoToStep(SIMPLE_STEPS[nextIdx]);
  } else {
    simpleFindAndShowBook();
  }
}

// ===================================
// Display Result
// ===================================
async function simpleFindAndShowBook() {
  const picks = {
    genres: SIMPLE_GENRE_MATCHES[simpleState.genre] || [simpleState.genre],
    genreLabel: labelFor(SIMPLE_GENRES, simpleState.genre),
    theme: simpleState.theme,
    mood: simpleState.mood,
    length: simpleState.length
  };

  const book = findBook(picks, simpleState.seenBookIds, true);
  if (!book) {
    $("#simple-no-match-text").textContent = noMatchText(simpleState.seenBookIds);
    simpleGoToStep("simple-no-match");
    return;
  }

  simpleState.seenBookIds.push(bookKey(book));

  $("#simple-loading-overlay").classList.remove("hidden");
  const details = await lookupBook(book);
  renderResult("simple-", book, picks, details);
  renderTrackButtons($("#simple-track-actions"), book, details?.thumbnail || "");
  $("#simple-loading-overlay").classList.add("hidden");
  simpleGoToStep("simple-result");
}

// ===================================
// Reset
// ===================================
function simpleStartOver() {
  simpleState.genre = null;
  simpleState.theme = null;
  simpleState.mood = null;
  simpleState.length = null;
  simpleState.seenBookIds = [];
  simpleGoToStep("simple-welcome");
}

// ===================================
// Initialize
// ===================================
document.addEventListener("DOMContentLoaded", () => {
  // Render option grids using our own renderer (not app.js's renderOptions)
  simpleRenderOptions("simple-genre-options", SIMPLE_GENRES, "genre");
  simpleRenderOptions("simple-theme-options", THEMES, "theme");
  simpleRenderOptions("simple-mood-options", MOODS, "mood");
  simpleRenderOptions("simple-length-options", LENGTHS, "length");

  // Event listeners
  $("#btn-simple-start").addEventListener("click", () => simpleGoToStep("simple-genre"));
  $("#btn-simple-start-over").addEventListener("click", simpleStartOver);
  $("#btn-simple-try-again").addEventListener("click", () => simpleFindAndShowBook());
  $("#btn-simple-no-match-restart").addEventListener("click", simpleStartOver);
  $("#btn-simple-share").addEventListener("click", () => {
    const title = $("#simple-result-title").textContent;
    const author = $("#simple-result-author").textContent;
    const text = `Check out "${title}" ${author} — found on BookBrew!\n\nhttps://bookbrew.org`;
    shareResult(text);
  });

  // Back buttons
  $("#back-simple-genre").addEventListener("click", () => simpleGoToStep("simple-welcome"));
  $("#back-simple-theme").addEventListener("click", simpleGoBack);
  $("#back-simple-mood").addEventListener("click", simpleGoBack);
  $("#back-simple-length").addEventListener("click", simpleGoBack);
});
