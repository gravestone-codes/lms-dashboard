// Library Management System
const express = require("express");
const { Pool } = require("pg");
const crypto = require("crypto");

const app = express();
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

const BORROW_FEE = 500; // RWF

// ---------- MoMo ----------

async function momoToken() {
  const auth = Buffer.from(process.env.MOMO_COLLECTION_API_USER + ":" + process.env.MOMO_COLLECTION_API_KEY).toString("base64");
  const r = await fetch(process.env.MOMO_BASE_URL + "/collection/token/", {
    method: "POST",
    headers: { Authorization: "Basic " + auth, "Ocp-Apim-Subscription-Key": process.env.MOMO_COLLECTION_SUBSCRIPTION_KEY },
  });
  const data = await r.json();
  return data.access_token;
}

async function requestPayment(phone, amount, note) {
  const token = await momoToken();
  let number = phone.replace(/\s/g, "");
  if (number.startsWith("0")) number = "250" + number.substring(1);
  const r = await fetch(process.env.MOMO_BASE_URL + "/collection/v1_0/requesttopay", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "X-Reference-Id": crypto.randomUUID(),
      "X-Target-Environment": process.env.MOMO_TARGET_ENVIRONMENT,
      "Ocp-Apim-Subscription-Key": process.env.MOMO_COLLECTION_SUBSCRIPTION_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: String(amount), currency: "RWF", externalId: "lms-" + Date.now(),
      payer: { partyIdType: "MSISDN", partyId: number }, payerMessage: note, payeeNote: note,
    }),
  });
  return r.status == 202; // payment sent
}

async function setup() {
  await pool.query(`CREATE TABLE IF NOT EXISTS books (
    id SERIAL PRIMARY KEY, title TEXT, author TEXT, category TEXT, available BOOLEAN DEFAULT TRUE)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS members (
    id SERIAL PRIMARY KEY, name TEXT, email TEXT, phone TEXT)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS payments (
    id SERIAL PRIMARY KEY, borrowing_id INT, amount INT, phone TEXT, paid_at TIMESTAMP DEFAULT NOW())`);
  await pool.query(`CREATE TABLE IF NOT EXISTS borrowings (
    id SERIAL PRIMARY KEY, book_id INT, member_id INT,
    borrowed_at TIMESTAMP DEFAULT NOW(), due_at TIMESTAMP DEFAULT NOW() + INTERVAL '14 days',
    returned_at TIMESTAMP)`);
  const r = await pool.query("SELECT COUNT(*) FROM books");
  if (r.rows[0].count == 0) {
    await pool.query(`INSERT INTO books (title, author, category) VALUES
      ('Things Fall Apart','Chinua Achebe','Literature'),
      ('Half of a Yellow Sun','Chimamanda Ngozi Adichie','Literature'),
      ('Our Sister Killjoy','Ama Ata Aidoo','Literature'),
      ('Petals of Blood','Ngugi wa Thiong''o','Literature'),
      ('So Long a Letter','Mariama Ba','Literature'),
      ('Our Lady of the Nile','Scholastique Mukasonga','Literature'),
      ('Clean Code','Robert C. Martin','Computing'),
      ('The Pragmatic Programmer','Andrew Hunt, David Thomas','Computing'),
      ('Designing Data-Intensive Applications','Martin Kleppmann','Computing'),
      ('Introduction to Algorithms','Thomas H. Cormen','Computing'),
      ('Eloquent JavaScript','Marijn Haverbeke','Computing'),
      ('Database System Concepts','Abraham Silberschatz','Computing')`);
    await pool.query(`INSERT INTO members (name, email, phone) VALUES
      ('Jean Paul Habimana','jp.habimana@example.com','0788 123 456'),
      ('Claudine Ingabire','c.ingabire@example.com','0789 234 567'),
      ('Kevin Iradukunda','k.iradukunda@example.com','0782 345 678'),
      ('Ange Kayitesi','a.kayitesi@example.com','0785 456 789'),
      ('Samuel Nshimiyimana','s.nshimiyimana@example.com','0787 567 890'),
      ('Joyeuse Umutoni','j.umutoni@example.com','0783 678 901')`);
    await pool.query(`INSERT INTO borrowings (book_id, member_id, borrowed_at, due_at) VALUES
      (9,3,NOW()-INTERVAL '17 days',NOW()-INTERVAL '3 days'),
      (7,1,NOW()-INTERVAL '30 days',NOW()-INTERVAL '16 days'),
      (2,2,NOW()-INTERVAL '22 days',NOW()-INTERVAL '8 days'),
      (11,4,NOW()-INTERVAL '5 days',NOW()+INTERVAL '9 days'),
      (6,6,NOW()-INTERVAL '2 days',NOW()+INTERVAL '12 days')`);
    await pool.query("UPDATE books SET available = FALSE WHERE id IN (9,7,2,11,6)");
  }
}

// ---------- layout ----------

const icons = {
  dashboard: '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-4H4zM14 4v4h6V4z"/>',
  books: '<path d="M5 4h5v16H5zM14 4l4 1-3 15-4-1z"/>',
  members: '<path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2.5 20a6.5 6.5 0 0 1 13 0M16 3.5a4 4 0 0 1 0 7M18.5 14a6.5 6.5 0 0 1 3 6"/>',
  borrowing: '<path d="M4 7h13l-3-3M20 17H7l3 3"/>',
  overdue: '<path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;

function layout(title, active, body, action = "") {
  const link = (href, name, label) =>
    `<a href="${href}" class="${active === name ? "active" : ""}">${icon(name)}<span>${label}</span></a>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} | Library Management System</title>
  <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/style.css"></head>
  <body><div class="app">
    <aside class="sidebar">
      <div class="logo"><span>LMS</span>Library</div>
      <nav>
        ${link("/", "dashboard", "Dashboard")}
        ${link("/books", "books", "Books")}
        ${link("/members", "members", "Members")}
        ${link("/borrowing", "borrowing", "Borrowing")}
        ${link("/overdue", "overdue", "Overdue")}
      </nav>
      <div class="librarian"><span class="avatar">LB</span><div><b>Librarian</b><small>Main desk</small></div></div>
    </aside>
    <main><header class="bar"><h1>${title}</h1>${action}</header>${body}</main>
  </div></body></html>`;
}

const date = (d) => new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const late = (d) => Math.ceil((Date.now() - new Date(d)) / 86400000);
const pill = (available) =>
  available ? '<span class="pill green">Available</span>' : '<span class="pill amber">Borrowed</span>';

// ---------- dashboard ----------

app.get("/", async (req, res) => {
  const stats = (await pool.query(`SELECT
    (SELECT COUNT(*) FROM books) AS books,
    (SELECT COUNT(*) FROM members) AS members,
    (SELECT COUNT(*) FROM borrowings WHERE returned_at IS NULL) AS borrowed,
    (SELECT COUNT(*) FROM borrowings WHERE returned_at IS NULL AND due_at < NOW()) AS overdue`)).rows[0];
  const recent = await pool.query(`SELECT b.*, books.title, members.name FROM borrowings b
    JOIN books ON books.id = b.book_id JOIN members ON members.id = b.member_id
    ORDER BY b.borrowed_at DESC LIMIT 5`);
  let rows = "";
  for (const r of recent.rows) {
    rows += `<tr><td><b>${r.title}</b></td><td>${r.name}</td><td>${date(r.borrowed_at)}</td>
      <td>${r.returned_at ? '<span class="pill grey">Returned</span>' : new Date(r.due_at) < new Date() ? '<span class="pill red">Overdue</span>' : '<span class="pill amber">Borrowed</span>'}</td></tr>`;
  }
  res.send(layout("Dashboard", "dashboard", `
    <section class="stats">
      <div class="stat"><small>Total books</small><b>${stats.books}</b></div>
      <div class="stat"><small>Members</small><b>${stats.members}</b></div>
      <div class="stat"><small>Borrowed now</small><b>${stats.borrowed}</b></div>
      <div class="stat danger"><small>Overdue</small><b>${stats.overdue}</b></div>
    </section>
    <section class="panel">
      <div class="panel-head"><h2>Recent borrowing</h2><a href="/borrowing">View all</a></div>
      <table><thead><tr><th>Book</th><th>Member</th><th>Borrowed</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
    </section>`, `<a class="btn" href="/books">+ Borrow a book</a>`));
});

// ---------- books ----------

app.get("/books", async (req, res) => {
  const q = req.query.q || "";
  const books = await pool.query(
    "SELECT * FROM books WHERE title ILIKE $1 OR author ILIKE $1 ORDER BY title", [`%${q}%`]);
  let rows = "";
  for (const b of books.rows) {
    rows += `<tr><td><b>${b.title}</b><small>${b.author}</small></td><td>${b.category}</td><td>${pill(b.available)}</td>
      <td class="right"><a class="btn small ghost" href="/book/${b.id}">Open</a></td></tr>`;
  }
  res.send(layout("Books", "books", `
    <section class="panel">
      <form class="toolbar"><input name="q" value="${q}" placeholder="Search by title or author"><button class="btn ghost">Search</button></form>
      <table><thead><tr><th>Title</th><th>Category</th><th>Status</th><th></th></tr></thead><tbody>${rows}</tbody></table>
    </section>`, `<a class="btn" href="/books/add">+ Add book</a>`));
});

app.get("/books/add", (req, res) => {
  res.send(layout("Add book", "books", `
    <form class="panel form" method="POST" action="/books/add">
      <label>Title<input name="title" required></label>
      <label>Author<input name="author" required></label>
      <label>Category<select name="category"><option>Literature</option><option>Computing</option><option>Science</option><option>History</option></select></label>
      <div><button class="btn">Save book</button></div>
    </form>`));
});

app.post("/books/add", async (req, res) => {
  await pool.query("INSERT INTO books (title, author, category) VALUES ($1, $2, $3)",
    [req.body.title, req.body.author, req.body.category]);
  res.redirect("/books");
});

app.get("/book/:id", async (req, res) => {
  const b = (await pool.query("SELECT * FROM books WHERE id = $1", [req.params.id])).rows[0];
  if (!b) return res.redirect("/books");
  const members = await pool.query("SELECT * FROM members ORDER BY name");
  const msg = req.query.ok ? `<div class="alert">Book borrowed and paid! ${BORROW_FEE} RWF received.</div>`
    : req.query.fail ? `<div class="alert error">Payment failed, try again.</div>` : "";
  // only allow borrowing when the book is available
  res.send(layout(b.title, "books", `${msg}
    <section class="panel book">
      <div><small class="muted">${b.category}</small><h2>${b.title}</h2><p>${b.author}</p>${pill(b.available)}</div>
      <form method="POST" action="/book/${b.id}/borrow" class="form inline">
        <label>Member<select name="member_id" ${b.available ? "" : "disabled"}>
          ${members.rows.map((m) => `<option value="${m.id}">${m.name}</option>`).join("")}
        </select></label>
        <button class="btn" ${b.available ? "" : "disabled"}>Borrow (${BORROW_FEE} RWF)</button>
      </form>
      <p class="muted fee">Paid with MoMo by the member</p>
    </section>`));
});

app.post("/book/:id/borrow", async (req, res) => {
  const member = (await pool.query("SELECT * FROM members WHERE id = $1", [req.body.member_id])).rows[0];
  const book = (await pool.query("SELECT * FROM books WHERE id = $1", [req.params.id])).rows[0];
  const paid = await requestPayment(member.phone, BORROW_FEE, "Library: " + book.title);
  if (!paid) return res.redirect(`/book/${req.params.id}?fail=1`);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const b = await client.query("INSERT INTO borrowings (book_id, member_id) VALUES ($1, $2) RETURNING id", [req.params.id, req.body.member_id]);
    await client.query("UPDATE books SET available = FALSE WHERE id = $1", [req.params.id]);
    await client.query("INSERT INTO payments (borrowing_id, amount, phone) VALUES ($1, $2, $3)", [b.rows[0].id, BORROW_FEE, member.phone]);
    await client.query("COMMIT");
    res.redirect(`/book/${req.params.id}?ok=1`);
  } catch (e) {
    console.log(e);
    await client.query("ROLLBACK");
    res.send("Error");
  } finally {
    client.release();
  }
});

// ---------- members ----------

app.get("/members", async (req, res) => {
  const members = await pool.query(`SELECT m.*, (SELECT COUNT(*) FROM borrowings b WHERE b.member_id = m.id AND returned_at IS NULL) AS holding
    FROM members m ORDER BY name`);
  let rows = "";
  for (const m of members.rows) {
    const initials = m.name.split(" ").map((w) => w[0]).slice(0, 2).join("");
    rows += `<tr><td><span class="avatar small">${initials}</span><b>${m.name}</b></td><td>${m.email}</td><td>${m.phone || ""}</td><td>${m.holding}</td></tr>`;
  }
  res.send(layout("Members", "members", `
    <section class="panel"><table><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Books</th></tr></thead><tbody>${rows}</tbody></table></section>
    <form class="panel form inline" method="POST" action="/members">
      <label>Name<input name="name" required></label><label>Email<input name="email" type="email" required></label>
      <label>Phone<input name="phone"></label><button class="btn">Add member</button>
    </form>`));
});

app.post("/members", async (req, res) => {
  await pool.query("INSERT INTO members (name, email, phone) VALUES ($1, $2, $3)", [req.body.name, req.body.email, req.body.phone]);
  res.redirect("/members");
});

// ---------- borrowing ----------

async function borrowed(where) {
  return pool.query(`SELECT b.*, books.title, members.name FROM borrowings b
    JOIN books ON books.id = b.book_id JOIN members ON members.id = b.member_id
    WHERE returned_at IS NULL ${where} ORDER BY due_at`);
}

function borrowTable(rows) {
  let html = "";
  for (const r of rows) {
    const isLate = new Date(r.due_at) < new Date();
    html += `<tr><td><b>${r.title}</b></td><td>${r.name}</td><td>${date(r.due_at)}</td>
      <td>${isLate ? `<span class="pill red">${late(r.due_at)} days late</span>` : '<span class="pill amber">On time</span>'}</td>
      <td class="right"><form method="POST" action="/return/${r.book_id}"><button class="btn small ghost">Mark returned</button></form></td></tr>`;
  }
  return `<section class="panel"><table><thead><tr><th>Book</th><th>Member</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>${html}</tbody></table></section>`;
}

app.get("/borrowing", async (req, res) => {
  const r = await borrowed("");
  res.send(layout("Borrowing", "borrowing", borrowTable(r.rows)));
});

app.get("/overdue", async (req, res) => {
  const r = await borrowed("AND due_at < NOW()");
  res.send(layout("Overdue", "overdue", r.rows.length ? borrowTable(r.rows) : `<section class="panel empty">No overdue books</section>`));
});

app.post("/return/:bookId", async (req, res) => {
  await pool.query("UPDATE books SET available = TRUE WHERE id = $1", [req.params.bookId]);
  res.redirect("/borrowing");
});

setup().then(() => {
  app.listen(process.env.PORT || 3000, () => console.log("Library Management System running"));
});
