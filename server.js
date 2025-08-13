import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import fsExtra from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';
import { nanoid } from 'nanoid';

const { readJson, writeJson, pathExists } = fsExtra;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.join(__dirname, 'data', 'books.json');

async function loadData() {
  if (!(await pathExists(DATA_FILE))) return { books: [] };
  return await readJson(DATA_FILE);
}
async function saveData(data) {
  await writeJson(DATA_FILE, data, { spaces: 2 });
}

const app = express();
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());

let db = await loadData();

function calcAvgRating(reviews) {
  if (!reviews || reviews.length === 0) return null;
  const sum = reviews.reduce((a, r) => a + (r.rating || 0), 0);
  return Math.round((sum / reviews.length) * 10) / 10;
}

app.get('/books', (req, res) => {
  const list = db.books.map(b => ({
    id: b.id,
    title: b.title,
    author: b.author,
    avgRating: calcAvgRating(b.reviews || [])
  }));
  res.json(list);
});

app.get('/books/:id', (req, res) => {
  const book = db.books.find(b => b.id === req.params.id);
  if (!book) return res.status(404).json({ error: 'Book not found' });
  const avgRating = calcAvgRating(book.reviews || []);
  res.json({ ...book, avgRating });
});

app.post('/books/:id/reviews', async (req, res) => {
  const { name, rating, comment } = req.body;
  if (!name || typeof rating !== 'number' || rating < 1 || rating > 5) {
    return res.status(400).json({ error: 'Name and rating (1-5) are required' });
  }
  const book = db.books.find(b => b.id === req.params.id);
  if (!book) return res.status(404).json({ error: 'Book not found' });
  const review = {
    reviewId: nanoid(),
    name,
    rating,
    comment: comment || '',
    createdAt: new Date().toISOString()
  };
  book.reviews = book.reviews || [];
  book.reviews.push(review);
  await saveData(db);
  res.status(201).json(review);
});

app.put('/books/:id/reviews/:reviewId', async (req, res) => {
  const { name, rating, comment } = req.body;
  const book = db.books.find(b => b.id === req.params.id);
  if (!book) return res.status(404).json({ error: 'Book not found' });
  const idx = (book.reviews || []).findIndex(r => r.reviewId === req.params.reviewId);
  if (idx === -1) return res.status(404).json({ error: 'Review not found' });

  if (name !== undefined) book.reviews[idx].name = name;
  if (rating !== undefined) {
    if (typeof rating !== 'number' || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Rating must be 1-5' });
    }
    book.reviews[idx].rating = rating;
  }
  if (comment !== undefined) book.reviews[idx].comment = comment;
  book.reviews[idx].updatedAt = new Date().toISOString();

  await saveData(db);
  res.json(book.reviews[idx]);
});

app.delete('/books/:id/reviews/:reviewId', async (req, res) => {
  const book = db.books.find(b => b.id === req.params.id);
  if (!book) return res.status(404).json({ error: 'Book not found' });
  const before = (book.reviews || []).length;
  book.reviews = (book.reviews || []).filter(r => r.reviewId !== req.params.reviewId);
  if (book.reviews.length === before) return res.status(404).json({ error: 'Review not found' });
  await saveData(db);
  res.status(204).end();
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
