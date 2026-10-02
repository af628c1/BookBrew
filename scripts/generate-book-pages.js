const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const BOOKS_DIR = path.join(ROOT, "books");
const TODAY = new Date().toISOString().split("T")[0];

function parseSimpleBooks() {
  const src = fs.readFileSync(path.join(ROOT, "js", "simple-books.js"), "utf8");
  const match = src.match(/const SIMPLE_BOOKS\s*=\s*(\[[\s\S]*?\]);/);
  if (!match) throw new Error("Could not parse SIMPLE_BOOKS from simple-books.js");
  return eval(match[1]);
}

function slugify(title) {
  return title
    .toLowerCase()
    .replace(/['']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function escapeHtml(str) {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function truncate(str, len) {
  if (!str) return "";
  const clean = str.replace(/<[^>]*>/g, "");
  if (clean.length <= len) return clean;
  return clean.slice(0, len).replace(/\s+\S*$/, "") + "...";
}

function stars(rating) {
  if (!rating) return "";
  const full = Math.floor(rating);
  const half = rating - full >= 0.25 && rating - full < 0.75;
  let s = "";
  for (let i = 0; i < full; i++) s += "★";
  if (half) s += "½";
  return s;
}

function formatGenre(genre) {
  return genre
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function getBookData(book) {
  return {
    description: "",
    pageCount: null,
    averageRating: null,
    ratingsCount: null,
    categories: [],
    thumbnail: `https://covers.openlibrary.org/b/isbn/${book.isbn}-L.jpg`,
    previewLink: "",
    infoLink: "",
  };
}

function generateHtml(book, apiData, slug) {
  const title = escapeHtml(book.title);
  const author = escapeHtml(book.author);
  const desc = apiData.description
    ? escapeHtml(truncate(apiData.description, 600))
    : `${title} by ${author} is a ${formatGenre(book.genre).toLowerCase()} novel.`;
  const metaDesc = truncate(apiData.description || `Discover ${book.title} by ${book.author}. Read reviews, find where to buy, and get personalized book recommendations on BookBrew.`, 155);
  const cover = apiData.thumbnail || "";
  const rating = apiData.averageRating;
  const pageCount = apiData.pageCount;
  const genre = formatGenre(book.genre);
  const amazonUrl = `https://www.amazon.com/s?k=${encodeURIComponent(book.title + " " + book.author)}`;
  const googleUrl = apiData.previewLink || `https://books.google.com/books?q=isbn:${book.isbn}`;
  const canonicalUrl = `https://bookbrew.org/books/${slug}.html`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title} by ${author} | BookBrew</title>
  <meta name="description" content="${escapeHtml(metaDesc)}">
  <link rel="canonical" href="${canonicalUrl}">

  <!-- Open Graph -->
  <meta property="og:type" content="book">
  <meta property="og:url" content="${canonicalUrl}">
  <meta property="og:title" content="${title} by ${author}">
  <meta property="og:description" content="${escapeHtml(metaDesc)}">
  <meta property="og:site_name" content="BookBrew">${cover ? `\n  <meta property="og:image" content="${escapeHtml(cover)}">` : ""}

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${title} by ${author}">
  <meta name="twitter:description" content="${escapeHtml(metaDesc)}">

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400;500;600&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../css/styles.css">
  <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-7414743295128942"
     crossorigin="anonymous"></script>
  <!-- Google tag (gtag.js) -->
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-GXCD8HE2L3"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-GXCD8HE2L3');
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Book",
    "name": "${title}",
    "author": { "@type": "Person", "name": "${author}" },
    "url": "${canonicalUrl}",
    "bookFormat": "https://schema.org/Paperback"${cover ? `,\n    "image": "${escapeHtml(cover)}"` : ""}${book.isbn ? `,\n    "isbn": "${book.isbn}"` : ""}${rating ? `,\n    "aggregateRating": { "@type": "AggregateRating", "ratingValue": "${rating}", "bestRating": "5"${apiData.ratingsCount ? `, "ratingCount": "${apiData.ratingsCount}"` : ""} }` : ""}
  }
  </script>
</head>
<body>
  <header id="site-header">
    <div class="nav-inner">
      <a href="../" id="site-logo" style="text-decoration:none;color:inherit">BookBrew</a>
    </div>
  </header>

  <main class="book-page">
    <div class="book-page-card">
      ${cover ? `<div class="book-page-cover"><img src="${escapeHtml(cover)}" alt="Cover of ${title}"></div>` : ""}
      <div class="book-page-info">
        <h1 class="book-page-title">${title}</h1>
        <p class="book-page-author">by ${author}</p>
        <div class="book-page-meta">
          ${rating ? `<span class="book-page-rating">${stars(rating)} ${rating}/5</span>` : ""}
          ${pageCount ? `<span>${pageCount} pages</span>` : ""}
        </div>
        <span class="book-page-genre">${genre}</span>
        <p class="book-page-desc">${desc}</p>
        <div class="book-page-links">
          <a href="${escapeHtml(amazonUrl)}" target="_blank" rel="noopener noreferrer">Find on Amazon</a>
          <a href="${escapeHtml(googleUrl)}" target="_blank" rel="noopener noreferrer">View on Google Books</a>
        </div>
      </div>
    </div>

    <div class="book-page-cta">
      <h2>Discover More Books Like This</h2>
      <p>Take our quick quiz and get personalized recommendations based on your taste.</p>
      <a href="../">Take the BookBrew Quiz</a>
    </div>

    <div class="book-page-signup">
      <h3>Stay in the Loop</h3>
      <p class="signup-tagline">Get reading tips and book recommendations delivered to your inbox.</p>
      <form id="signup-form" class="signup-form" novalidate>
        <div class="signup-row">
          <input type="email" id="signup-email" class="signup-input" placeholder="Your email address" required autocomplete="email" aria-label="Email address">
          <button type="submit" class="btn-primary signup-btn" id="signup-btn">Subscribe</button>
        </div>
        <p id="signup-msg" class="signup-msg" aria-live="polite"></p>
      </form>
      <p class="signup-privacy">No spam, ever. Unsubscribe anytime.</p>
    </div>
  </main>

  <script src="../js/signup.js"></script>
</body>
</html>`;
}

function generateSitemap(slugs) {
  let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
  xml += `  <url>\n    <loc>https://bookbrew.org/</loc>\n    <lastmod>${TODAY}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n`;
  for (const slug of slugs) {
    xml += `  <url>\n    <loc>https://bookbrew.org/books/${slug}.html</loc>\n    <lastmod>${TODAY}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>\n`;
  }
  xml += `</urlset>\n`;
  return xml;
}

function main() {
  const books = parseSimpleBooks();
  console.log(`Parsed ${books.length} books from simple-books.js`);

  if (!fs.existsSync(BOOKS_DIR)) {
    fs.mkdirSync(BOOKS_DIR, { recursive: true });
  }

  const slugs = [];

  for (let i = 0; i < books.length; i++) {
    const book = books[i];
    const slug = slugify(book.title);
    const apiData = getBookData(book);

    const html = generateHtml(book, apiData, slug);
    fs.writeFileSync(path.join(BOOKS_DIR, `${slug}.html`), html);
    slugs.push(slug);

    if ((i + 1) % 50 === 0) {
      console.log(`  Generated ${i + 1}/${books.length} pages...`);
    }
  }

  const sitemap = generateSitemap(slugs);
  fs.writeFileSync(path.join(ROOT, "sitemap.xml"), sitemap);

  console.log(`\nDone!`);
  console.log(`  Pages generated: ${slugs.length}`);
  console.log(`  Sitemap updated with ${slugs.length + 1} URLs`);
}

main();
