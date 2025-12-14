// index.js

import express from "express";
import pg from "pg";
import 'dotenv/config'; 

const app = express();
const port = 3000;

// PostgreSQL Klijent
const db = new pg.Client({
  user: process.env.PG_USER,
  host: process.env.PG_HOST,
  database: process.env.PG_DATABASE,
  password: process.env.PG_PASSWORD,
  port: process.env.PG_PORT,
});

db.connect()
  .then(() => console.log("Uspešno povezano sa PostgreSQL-om."))
  .catch((err) => console.error("Greška pri konekciji sa bazom podataka:", err.stack));

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.static("public"));
app.set('view engine', 'ejs');

/**
 * Funkcija za generisanje URL-a korica iz Open Library Covers API-ja
 * @param {string} identifier - ISBN ili Open Library ID (OLID)
 * @returns {string} URL korice ili putanja do placeholder slike
 */
async function getBookCoverUrl(identifier) {
    if (!identifier) {
        return "/images/placeholder.jpg"; 
    }
    
    // Provera da li je ID OLID (OL...) ili ISBN
    const identifierType = identifier.toUpperCase().startsWith("OL") ? 'olid' : 'isbn';
    
    // Open Library Covers API format: /b/{type}/{key}-{size}.jpg
    // Veličina M (Medium)
    const coverUrl = `https://covers.openlibrary.org/b/${identifierType}/${identifier}-M.jpg`;
    
    // NAPOMENA: Za potrebe projekta, oslanjamo se na HTML 'onerror' za rukovanje nedostajućim slikama.
    // Direktan poziv Axios-a za proveru korica je komplikovan i usporava učitavanje.
    
    return coverUrl;
}

// RUTE

// R - Read (Glavna stranica sa sortiranje)
app.get("/", async (req, res) => {
  const sortBy = req.query.sort || "recency"; // Podrazumevano sortiranje
  let query;

  // Određivanje SQL upita za sortiranje
  if (sortBy === "rating") {
    query = "SELECT * FROM books ORDER BY my_rating DESC, date_read DESC";
  } else if (sortBy === "title") {
    query = "SELECT * FROM books ORDER BY title ASC";
  } else { // recency
    query = "SELECT * FROM books ORDER BY date_read DESC";
  }

  try {
    const result = await db.query(query);
    const books = result.rows;
    
    // Dohvatanje korica za svaku knjigu (API Integracija)
    const booksWithCovers = await Promise.all(
        books.map(async (book) => {
            // Prvo pokušaj sa OLID, ako ne postoji, pokušaj sa ISBN
            const identifier = book.openlibrary_id || book.isbn;
            const coverUrl = await getBookCoverUrl(identifier);
            return { 
                ...book, 
                coverUrl 
            };
        })
    );

    res.render("index.ejs", { 
        books: booksWithCovers,
        currentSort: sortBy,
        error: req.query.error // Prikazivanje greške ako je prosleđena
    });

  } catch (error) {
    console.error("Greška pri dohvatanju knjiga:", error);
    res.render("index.ejs", { 
        books: [], 
        currentSort: sortBy, 
        error: "Neuspelo učitavanje knjiga. Proverite konekciju sa bazom." 
    });
  }
});

// C - Create (Prikaz forme za dodavanje)
app.get("/new", (req, res) => {
  res.render("new.ejs", { heading: "Dodaj Novu Knjigu", submit: "Dodaj", book: {} });
});

// C - Create (Logika unosa)
app.post("/", async (req, res) => {
  const { title, author, my_rating, my_notes, date_read, isbn, openlibrary_id } = req.body;
  
  // Provera obaveznih polja
  if (!title || !author || !my_rating || !date_read || !my_notes) {
      return res.render("new.ejs", {
          heading: "Dodaj Novu Knjigu", 
          submit: "Dodaj",
          error: "Sva polja (osim ISBN/OLID) su obavezna!",
          book: req.body
      });
  }

  try {
    await db.query(
      "INSERT INTO books (title, author, my_rating, my_notes, date_read, isbn, openlibrary_id) VALUES ($1, $2, $3, $4, $5, $6, $7)",
      [title, author, my_rating, my_notes, date_read, isbn, openlibrary_id]
    );
    res.redirect("/");
  } catch (error) {
    console.error("Greška pri dodavanju knjige:", error.message);
    res.render("new.ejs", {
        heading: "Dodaj Novu Knjigu", 
        submit: "Dodaj",
        error: `Greška baze podataka: ${error.message}. Moguće je da ISBN već postoji.`,
        book: req.body
    });
  }
});

// U - Update (Prikaz forme za ažuriranje)
app.get("/edit/:id", async (req, res) => {
  const id = req.params.id;
  try {
    const result = await db.query("SELECT * FROM books WHERE id = $1", [id]);
    const book = result.rows[0];
    
    if (book) {
      // Formatiranje datuma za HTML input
      book.date_read = book.date_read ? book.date_read.toISOString().substring(0, 10) : '';
      
      res.render("new.ejs", { 
        heading: "Ažuriraj Knjigu", 
        submit: "Ažuriraj", 
        book: book 
      });
    } else {
      res.redirect("/?error=Knjiga nije pronađena.");
    }
  } catch (error) {
    console.error("Greška pri dohvatanju knjige za edit:", error);
    res.redirect("/?error=Došlo je do greške prilikom pretrage.");
  }
});

// U - Update (Logika ažuriranja)
app.post("/update/:id", async (req, res) => {
  const id = req.params.id;
  const { title, author, my_rating, my_notes, date_read, isbn, openlibrary_id } = req.body;
  
  try {
    await db.query(
      "UPDATE books SET title = $1, author = $2, my_rating = $3, my_notes = $4, date_read = $5, isbn = $6, openlibrary_id = $7 WHERE id = $8",
      [title, author, my_rating, my_notes, date_read, isbn, openlibrary_id, id]
    );
    res.redirect("/");
  } catch (error) {
    console.error("Greška pri ažuriranju knjige:", error.message);
    
    // Da bi se vratili na formu za edit sa podacima i porukom o grešci
    const bookData = { id, ...req.body };
    res.render("new.ejs", {
        heading: "Ažuriraj Knjigu", 
        submit: "Ažuriraj",
        error: `Neuspelo ažuriranje: ${error.message}. Proverite ISBN.`,
        book: bookData
    });
  }
});

// D - Delete
app.post("/delete/:id", async (req, res) => {
  const id = req.params.id;
  try {
    await db.query("DELETE FROM books WHERE id = $1", [id]);
    res.redirect("/");
  } catch (error) {
    console.error("Greška pri brisanju knjige:", error);
    res.redirect("/?error=Neuspelo brisanje knjige."); 
  }
});


// Pokretanje Servera
app.listen(port, () => {
  console.log(`Server radi na http://localhost:${port}`);
});