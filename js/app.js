// ===================================
// State
// ===================================
const state = {
  step: "welcome",
  type: null,     // "fiction" | "non-fiction"
  format: null,   // "series" | "standalone" (fiction only)
  genre: null,
  theme: null,
  mood: null,
  length: null,
  seenBookIds: []     // Track shown books to avoid repeats
};

// ===================================
// DOM References
// ===================================
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ===================================
// Dynamic Step Order
// ===================================
function getStepOrder() {
  const steps = ["welcome", "type"];
  if (state.type === "fiction") {
    steps.push("format");
  }
  steps.push("genre", "theme", "mood", "length");
  return steps;
}

// Labels for progress bar (excludes "welcome")
function getProgressSteps() {
  const steps = [{ id: "type", label: "Type" }];
  if (state.type === "fiction") {
    steps.push({ id: "format", label: "Format" });
  }
  steps.push(
    { id: "genre", label: "Genre" },
    { id: "theme", label: "Theme" },
    { id: "mood", label: "Mood" },
    { id: "length", label: "Length" }
  );
  return steps;
}

// ===================================
// Step Navigation
// ===================================
function goToStep(stepName) {
  $$("#page-advanced .step.active").forEach((el) => el.classList.remove("active"));

  const target = $(`#step-${stepName}`);
  if (target) {
    target.classList.add("active");
  }

  state.step = stepName;
  renderProgressBar();
}

function renderProgressBar() {
  const header = $("#progress-header");
  const stepOrder = getStepOrder();
  const stepIdx = stepOrder.indexOf(state.step);

  // Show progress bar only during selection steps (not welcome or result)
  if (stepIdx >= 1 && state.step !== "result" && state.step !== "no-match") {
    header.classList.remove("hidden");
  } else {
    header.classList.add("hidden");
    return;
  }

  const progressSteps = getProgressSteps();
  const currentProgressIdx = progressSteps.findIndex((s) => s.id === state.step);

  // Render segments
  const barEl = $("#progress-bar");
  barEl.innerHTML = progressSteps
    .map((s, i) => {
      const classes = [];
      if (i < currentProgressIdx) classes.push("completed");
      if (i === currentProgressIdx) classes.push("active");
      return `<div class="progress-segment ${classes.join(" ")}"></div>`;
    })
    .join("");

  // Render labels
  const labelsEl = $("#progress-labels");
  labelsEl.innerHTML = progressSteps
    .map((s, i) => {
      const classes = [];
      if (i < currentProgressIdx) classes.push("completed");
      if (i === currentProgressIdx) classes.push("active");
      return `<span class="${classes.join(" ")}">${s.label}</span>`;
    })
    .join("");
}

function goBack() {
  const stepOrder = getStepOrder();
  const currentIdx = stepOrder.indexOf(state.step);
  if (currentIdx > 0) {
    goToStep(stepOrder[currentIdx - 1]);
  }
}

// ===================================
// Render Option Cards
// ===================================
function renderOptions(containerId, options, category) {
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
    card.addEventListener("click", () => selectOption(category, opt.id));
    container.appendChild(card);
  });
}

function selectOption(category, value) {
  state[category] = value;

  // When type changes, reset downstream selections
  if (category === "type") {
    state.format = null;
    state.genre = null;
    state.theme = null;
    state.mood = null;
    state.length = null;
    state.seenBookIds = [];

    // Re-render genre options for the selected type
    const filteredGenres = state.type === "fiction" ? FICTION_GENRES : NON_FICTION_GENRES;
    renderOptions("genre-options", filteredGenres, "genre");
  }

  const stepOrder = getStepOrder();
  const currentIdx = stepOrder.indexOf(category);
  const nextIdx = currentIdx + 1;

  if (nextIdx < stepOrder.length) {
    goToStep(stepOrder[nextIdx]);
  } else {
    findAndShowBook();
  }
}

// ===================================
// Maturity Assessment
// ===================================
// Whole words only: "grapes", "bisexual" or "therapeutic" say nothing about maturity
const MATURE_WORDS = /\b(explicit|erotic|erotica|sexual|sexually|graphic violence|gore|torture|rape|raped|drug use|drug abuse|addiction|profanity|vulgar|disturbing|brutality|adult content|mature content|graphic sex|pornographic)\b|\b18\+/;
const MATURE_CATEGORIES = /\b(erotica|true crime|adult)\b/;

function assessMaturity(book) {
  // 1. Check Google Books maturity rating
  if (book.maturityRating === "MATURE") {
    return { isMature: true, reason: "Rated mature by publisher" };
  }

  // "Young Adult" is a teen category, not an adult one
  const description = (book.description || "").toLowerCase();
  const categories = (book.categories || []).join(" ").toLowerCase().replace(/young adult/g, "");

  // 2. Scan description for mature keywords
  const word = `${description} ${categories}`.match(MATURE_WORDS);
  if (word) {
    return { isMature: true, reason: `Contains mature themes (${word[0]})` };
  }

  // 3. Check categories for mature-oriented genres
  const category = categories.match(MATURE_CATEGORIES);
  if (category) {
    return { isMature: true, reason: `Categorized as ${category[0]}` };
  }

  return { isMature: false, reason: "No mature content detected" };
}

// ===================================
// Star Rating
// ===================================
function renderStars(rating) {
  const clamped = Math.min(5, Math.max(0, rating));
  // Round to nearest 0.5 (standard half-star convention)
  const rounded = Math.round(clamped * 2) / 2;
  const full = Math.floor(rounded);
  const hasHalf = rounded - full === 0.5;
  const emptyCount = 5 - full - (hasHalf ? 1 : 0);

  const fullHtml  = '<span class="star-full">★</span>'.repeat(full);
  const halfHtml  = hasHalf
    ? '<span class="star-half"><span class="fill">★</span>☆</span>'
    : '';
  const emptyHtml = '<span class="star-empty">☆</span>'.repeat(emptyCount);

  return fullHtml + halfHtml + emptyHtml;
}

// ===================================
// Display Result
// ===================================
async function findAndShowBook() {
  const picks = {
    genres: [state.genre],
    genreLabel: labelFor(GENRES, state.genre),
    theme: state.theme,
    mood: state.mood,
    length: state.length,
    format: state.format
  };

  const book = findBook(picks, state.seenBookIds);
  if (!book) {
    $("#no-match-text").textContent = noMatchText(state.seenBookIds);
    goToStep("no-match");
    return;
  }

  // Track this book so we never show it again
  state.seenBookIds.push(bookKey(book));

  $("#loading-overlay").classList.remove("hidden");
  const details = await lookupBook(book);
  renderResult("", book, picks, details);
  renderTrackButtons($("#advanced-track-actions"), book, details?.thumbnail || "");
  $("#loading-overlay").classList.add("hidden");
  goToStep("result");
}

// ===================================
// Share Result
// ===================================
async function shareResult(text) {
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (e) {
      // User cancelled or share failed — fall through to clipboard
      if (e.name === "AbortError") return;
    }
  }
  // Fallback: copy to clipboard
  try {
    await navigator.clipboard.writeText(text);
    showShareToast("Copied to clipboard!");
  } catch (e) {
    showShareToast("Couldn't copy — try manually");
  }
}

function showShareToast(message) {
  // Remove existing toast if any
  const existing = document.querySelector(".share-toast");
  if (existing) existing.remove();

  const toast = document.createElement("div");
  toast.className = "share-toast";
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.classList.add("visible"), 10);
  setTimeout(() => {
    toast.classList.remove("visible");
    setTimeout(() => toast.remove(), 300);
  }, 2000);
}

// ===================================
// Reset
// ===================================
function startOver() {
  state.type = null;
  state.format = null;
  state.genre = null;
  state.theme = null;
  state.mood = null;
  state.length = null;
  state.seenBookIds = [];
  goToStep("welcome");
}

function tryAnother() {
  findAndShowBook();
}

// ===================================
// Initialize
// ===================================
document.addEventListener("DOMContentLoaded", () => {
  // Render type options
  renderOptions("type-options", TYPES, "type");

  // Render format options
  renderOptions("format-options", FORMATS, "format");

  // Render all other option grids (genres will be re-rendered on type selection)
  renderOptions("genre-options", GENRES, "genre");
  renderOptions("theme-options", THEMES, "theme");
  renderOptions("mood-options", MOODS, "mood");
  renderOptions("length-options", LENGTHS, "length");

  // Event listeners
  $("#btn-start").addEventListener("click", () => goToStep("type"));
  $("#btn-start-over").addEventListener("click", startOver);
  $("#btn-try-again").addEventListener("click", tryAnother);
  $("#btn-no-match-restart").addEventListener("click", startOver);
  $("#btn-share").addEventListener("click", () => {
    const title = $("#result-title").textContent;
    const author = $("#result-author").textContent;
    const text = `Check out "${title}" ${author} — found on BookBrew!\n\nhttps://bookbrew.org`;
    shareResult(text);
  });

  // Back buttons — all use dynamic goBack
  $("#back-type").addEventListener("click", () => goToStep("welcome"));
  $("#back-format").addEventListener("click", goBack);
  $("#back-genre").addEventListener("click", goBack);
  $("#back-theme").addEventListener("click", goBack);
  $("#back-mood").addEventListener("click", goBack);
  $("#back-length").addEventListener("click", goBack);
});
