// ===================================
// Book Matching — shared by Curated and Deep Dive
// ===================================
// Genre, format and length are requirements: a book that misses one is never shown.
// Theme and mood set the order: books that fit both come first, then books that fit one and
// come close on the other, then books that fit one. Books that fit neither are never shown.

const BOOKS = CATALOG.map(
  ([title, author, pages, format, series, genres, themes, moods, appeal, flags]) => ({
    title,
    author,
    pages,
    format,
    series,
    genres: genres.split(" "),
    themes: themes.split(" "),
    moods: moods.split(" "),
    appeal,
    curatedGenre: flags.match(/curated:(\S+)/)?.[1] || "",
    kids: flags.includes("kids"),
    mature: flags.includes("mature")
  })
);

// Same cut-offs as the LENGTHS labels in books.js
const LENGTH_TESTS = {
  short: (pages) => pages < 250,
  medium: (pages) => pages >= 250 && pages <= 450,
  long: (pages) => pages >= 450
};

const FORMAT_TESTS = {
  series: (format) => format === "series" || format === "followup",
  standalone: (format) => format === "standalone"
};

// Tags are listed strongest first, so earlier ones count for more
const TAG_WEIGHTS = [1, 0.8, 0.6, 0.4];

// What comes close when a book misses the chosen theme or mood
const SIMILAR_THEMES = {
  "love": ["family", "redemption"],
  "adventure": ["discovery", "survival"],
  "coming-of-age": ["identity", "family"],
  "redemption": ["justice", "love"],
  "survival": ["adventure", "power"],
  "identity": ["coming-of-age", "discovery"],
  "power": ["justice", "survival"],
  "family": ["love", "coming-of-age"],
  "justice": ["power", "redemption"],
  "discovery": ["adventure", "identity"]
};

const SIMILAR_MOODS = {
  "dark": ["mysterious", "thrilling"],
  "lighthearted": ["funny", "inspiring"],
  "thought-provoking": ["emotional", "mysterious"],
  "emotional": ["inspiring", "thought-provoking"],
  "thrilling": ["mysterious", "dark"],
  "funny": ["lighthearted"],
  "inspiring": ["emotional", "lighthearted"],
  "mysterious": ["thrilling", "dark"]
};

function tagWeight(tags, wanted) {
  const position = tags.indexOf(wanted);
  return position === -1 ? 0 : TAG_WEIGHTS[position] ?? 0.4;
}

function bookKey(book) {
  return `${book.title}|${book.author}`.toLowerCase();
}

// picks: { genres, genreLabel, theme, mood, length, format }
// A book needs one of the genres. Leave format empty to allow any.
// Returns null when the book must not be shown for these picks.
function scoreBook(book, picks, curatedFirst) {
  if (!LENGTH_TESTS[picks.length](book.pages)) return null;
  if (picks.format && !FORMAT_TESTS[picks.format](book.format)) return null;
  const genre = Math.max(...picks.genres.map((id) => tagWeight(book.genres, id)));
  if (!genre) return null;

  const theme = tagWeight(book.themes, picks.theme);
  const mood = tagWeight(book.moods, picks.mood);
  if (!theme && !mood) return null;

  const isClose = theme
    ? book.moods.some((tag) => SIMILAR_MOODS[picks.mood].includes(tag))
    : book.themes.some((tag) => SIMILAR_THEMES[picks.theme].includes(tag));

  // Everything below the first line only orders books within one of the three groups
  let score = theme && mood ? 200 : isClose ? 100 : 0;
  score += 2 * (theme + mood) + 4 * genre + (curatedFirst ? 3 : 1.5) * (book.appeal / 100);
  if (curatedFirst && picks.genres.includes(book.curatedGenre)) score += 3;
  if (picks.format === "series" && book.format === "followup") score -= 1;
  if (book.kids) score -= 1;
  return score;
}

// Best book not shown yet, or null when nothing (else) fits
function findBook(picks, seenKeys, curatedFirst = false) {
  let best = null;
  let bestScore = -Infinity;

  for (const book of BOOKS) {
    const score = scoreBook(book, picks, curatedFirst);
    if (score === null || seenKeys.includes(bookKey(book))) continue;
    // A little randomness, so the same picks don't always give the same book
    const shuffled = score + Math.random();
    if (shuffled > bestScore) {
      best = book;
      bestScore = shuffled;
    }
  }

  return best;
}

// ===================================
// Google Books — cover, description and links only
// ===================================
// Not used for matching: its page counts are often for the e-book and it has no series data.

const OTHER_PRODUCT = /\b(summary|study guide|analysis|companion|workbook|sampler|sneak peek|excerpt|box(ed)? set|collection|bundle|colou?ring|graphic novel|screenplay|trilogy|books? \d ?[-–])/i;

function normalizeText(text) {
  return text
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(the|a|an) /, "");
}

// Title without its subtitle, unless that leaves next to nothing
function mainTitle(title) {
  const main = title.split(/[:(]/)[0].trim();
  return main.length > 3 ? main : title;
}

// Last name of the first author, or "" when nobody is credited
function lastName(author) {
  if (/^(anonymous|unknown)$/i.test(author)) return "";
  const names = normalizeText(author.split(" & ")[0]).split(" ").filter((name) => !/^(jr|sr|ii|iii)$/.test(name));
  return names[names.length - 1];
}

function parseGoogleBookResult(item) {
  const info = item.volumeInfo || {};
  const identifiers = info.industryIdentifiers || [];
  return {
    id: item.id,
    title: info.title || "",
    subtitle: info.subtitle || "",
    author: (info.authors || []).join(", "),
    language: info.language || "",
    isbn10: identifiers.find((id) => id.type === "ISBN_10")?.identifier || "",
    description: info.description || "",
    pageCount: info.pageCount || 0,
    categories: info.categories || [],
    maturityRating: info.maturityRating || "NOT_MATURE",
    thumbnail: info.imageLinks?.thumbnail?.replace("http:", "https:") || "",
    averageRating: info.averageRating || 0
  };
}

function isSameTitle(result, book) {
  return normalizeText(mainTitle(result.title)) === normalizeText(mainTitle(book.title));
}

function isSameBook(result, book) {
  if (result.language !== "en") return false;

  const fullTitle = `${normalizeText(`${result.title} ${result.subtitle}`)} `;
  if (!isSameTitle(result, book) && !fullTitle.startsWith(`${normalizeText(mainTitle(book.title))} `)) return false;

  // Longer names only need to start alike (Dostoyevsky / Dostoevsky)
  const name = lastName(book.author);
  const sameAuthor = normalizeText(result.author).split(" ")
    .some((word) => word === name || (name.length > 5 && word.startsWith(name.slice(0, 5))));
  if (name && !sameAuthor) return false;

  return !OTHER_PRODUCT.test(`${result.title} ${result.subtitle}`) || OTHER_PRODUCT.test(book.title);
}

// Prefer an edition with the same title, a cover and a full description, then one with
// an ISBN (direct Amazon link), a rating and a similar page count
function editionScore(result, book) {
  const pageDifference = result.pageCount ? Math.abs(result.pageCount - book.pages) / book.pages : 1;
  return (isSameTitle(result, book) ? 5 : 0)
    + (result.thumbnail ? 4 : 0)
    + Math.min(3, result.description.length / 100)
    + (result.isbn10 ? 1 : 0)
    + (result.averageRating ? 1 : 0)
    + 1 - Math.min(1, pageDifference);
}

async function searchEditions(query, book) {
  const url = `${CONFIG.GOOGLE_BOOKS_API_URL}?q=${encodeURIComponent(query)}&maxResults=${CONFIG.MAX_RESULTS}&langRestrict=en&printType=books&key=${CONFIG.GOOGLE_BOOKS_API_KEY}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    return (data.items || [])
      .map(parseGoogleBookResult)
      .filter((result) => isSameBook(result, book))
      .sort((a, b) => editionScore(b, book) - editionScore(a, book));
  } finally {
    clearTimeout(timeoutId);
  }
}

// Returns null if Google Books is down or doesn't know the book; the match is still shown without it
async function lookupBook(book) {
  const title = mainTitle(book.title);
  const name = lastName(book.author);
  try {
    let editions = await searchEditions(`intitle:"${title}"${name && ` inauthor:"${name}"`}`, book);
    if (editions.length === 0) editions = await searchEditions(`${title} ${book.author}`, book);
    return editions[0] || null;
  } catch (e) {
    console.warn("[BookBrew] Google Books lookup failed:", e);
    return null;
  }
}

// ===================================
// Result Card — shared by Curated and Deep Dive
// ===================================
function labelFor(options, id) {
  return options.find((option) => option.id === id)?.label || id;
}

function describeFormat(book) {
  if (book.format === "standalone") return "Standalone";
  if (book.format === "followup") return "Has a sequel or companion";
  if (book.format === "later") return `Part of the ${book.series} series`;
  if (book.format !== "series") return "";
  const sameName = normalizeText(book.series) === normalizeText(book.title);
  return book.series && !sameName ? `Book 1 of ${book.series}` : "Book 1 of a series";
}

// prefix is "" for the Deep Dive ids (#result-title) and "simple-" for the Curated ones (#simple-result-title)
function renderResult(prefix, book, picks, details) {
  const el = (id) => $(`#${prefix}result-${id}`);
  const searchText = encodeURIComponent(`${book.title} ${book.author}`);

  // Cover
  const coverImg = el("cover-img");
  coverImg.onerror = () => {
    coverImg.onerror = null;
    coverImg.src = "img/placeholder.svg";
  };
  coverImg.src = details?.thumbnail || "img/placeholder.svg";
  coverImg.alt = `Cover of ${book.title} by ${book.author}`;

  el("title").textContent = book.title;
  el("author").textContent = `by ${book.author}`;

  // What matched
  const hasTheme = book.themes.includes(picks.theme);
  const hasMood = book.moods.includes(picks.mood);
  const themeLabel = labelFor(THEMES, picks.theme);
  const moodLabel = labelFor(MOODS, picks.mood);
  const facts = [
    describeFormat(book),
    `${book.pages} pages`,
    picks.genreLabel,
    hasTheme && themeLabel,
    hasMood && moodLabel
  ].filter(Boolean);
  el("facts").replaceChildren(...facts.map((fact) => {
    const item = document.createElement("li");
    item.textContent = fact;
    return item;
  }));
  el("note").textContent = hasTheme && hasMood
    ? ""
    : `Closest match: fits everything except ${hasTheme ? `the ${moodLabel} mood` : `the ${themeLabel} theme`}.`;

  // Star rating — links to Amazon reviews
  const amazonUrl = details?.isbn10
    ? `https://www.amazon.com/dp/${details.isbn10}`
    : `https://www.amazon.com/s?k=${searchText}`;
  el("rating").innerHTML = details?.averageRating
    ? `<a href="${amazonUrl}${details.isbn10 ? "#customerReviews" : ""}" class="reviews-link" target="_blank" rel="noopener noreferrer">Reviews</a>: <span class="result-stars">${renderStars(details.averageRating)}</span> <span class="rating-value">${details.averageRating.toFixed(1)}</span>`
    : "";

  // Description
  const plainDesc = (details?.description || "No description available.").replace(/<[^>]*>/g, "");
  el("description").textContent = plainDesc.length > 500 ? plainDesc.slice(0, 500) + "..." : plainDesc;

  // Maturity badge — hidden when there is nothing to judge from
  const maturity = book.mature
    ? { isMature: true, reason: "Flagged as mature content" }
    : assessMaturity(details || {});
  const badge = el("maturity");
  badge.className = `maturity-badge ${maturity.isMature ? "mature" : "not-mature"}`;
  badge.classList.toggle("hidden", !details && !book.mature && !book.curatedGenre);
  badge.textContent = maturity.isMature ? "Mature" : "Not Mature";
  badge.title = maturity.reason;

  // Links
  el("amazon-link").href = amazonUrl;
  el("google-link").href = details
    ? `https://books.google.com/books?id=${details.id}`
    : `https://books.google.com/books?q=${searchText}`;
}

function renderTrackButtons(container, book, coverUrl) {
  const trackBook = { title: book.title, author: book.author, coverUrl };
  const label = document.createElement("span");
  label.className = "track-label";
  label.textContent = "Add to shelf:";

  const makeButton = (text, onClick) => {
    const button = document.createElement("button");
    button.className = "btn-track";
    button.textContent = text;
    button.addEventListener("click", onClick);
    return button;
  };

  container.replaceChildren(
    label,
    makeButton("I'm Reading This", () => setCurrentlyReading(trackBook)),
    makeButton("Mark as Read", () => addToReadLog(trackBook))
  );
}

function noMatchText(seenKeys) {
  return seenKeys.length > 0
    ? "You've seen every book that fits these picks. Try a different combination!"
    : "We couldn't find a book matching all your criteria. Try a different combination!";
}
