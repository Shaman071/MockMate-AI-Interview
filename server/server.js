import dotenv from 'dotenv';
dotenv.config({ path: "./.env" });
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import uploadRoutes from './routes/upload.js';
import interviewRoutes from './routes/interviews.js';

const app = express();

// ── CORS ──────────────────────────────────────────────────────
// Allows requests from local dev AND any Vercel deployment of your app
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:3000',
  process.env.FRONTEND_URL, // e.g. https://mockmate-xyz.vercel.app
].filter(Boolean); // removes undefined if FRONTEND_URL not set

app.use(cors({
  origin: (origin, callback) => {
    // Allow server-to-server requests (no origin) and Vercel preview URLs
    if (!origin || allowedOrigins.includes(origin) || /\.vercel\.app$/.test(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS blocked: ${origin}`));
    }
  },
  credentials: true,
}));

// ── Middleware ────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── Routes ────────────────────────────────────────────────────
app.use('/api/auth',       authRoutes);
app.use('/api/upload',     uploadRoutes);
app.use('/api/interviews', interviewRoutes);

// ── Health check ──────────────────────────────────────────────
app.get('/', (req, res) => res.json({ message: 'MockMate API is running!' }));

// ── MongoDB + Server ──────────────────────────────────────────
const PORT = process.env.PORT || 5000;
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('✅ Connected to MongoDB');
    app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error('❌ MongoDB connection error:', err.message);
    process.exit(1);
  });
