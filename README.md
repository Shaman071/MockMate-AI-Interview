# MockMate – AI Interview Simulator

> A production-ready, voice-based AI technical interview platform built with the MERN stack and OpenAI.

---
## 🚀 Live Demo

This project is deployed and fully functional:

- 🌐 Frontend: [MockMate AI](https://mock-mate-ai-interview-8a1i1reoo-shaman071s-projects.vercel.app)
- ⚙️ Backend API: [Render Server](https://mockmate-ai-interview-1.onrender.com)
> ⚠️ Note: Backend may take ~30–50 seconds to respond initially due to Render free tier.

## 🏗 Architecture Overview

```
MockMate/
├── client/          # React + Vite frontend
│   └── src/
│       ├── components/   # Reusable UI components
│       ├── pages/        # Route-level pages
│       ├── hooks/        # AuthContext
│       └── utils/        # Axios instance
└── server/          # Node.js + Express backend
    ├── controllers/ # Business logic
    ├── middleware/  # JWT auth guard
    ├── models/      # Mongoose schemas
    └── routes/      # API endpoint definitions
```

---

## ⚙️ Tech Stack

| Layer       | Technologies                                                  |
|-------------|---------------------------------------------------------------|
| Frontend    | React (Vite), TailwindCSS, React Router, Axios, Chart.js     |
| Backend     | Node.js, Express.js                                           |
| Database    | MongoDB Atlas (Mongoose)                                      |
| AI          | Gemini 2.5 flash (interviewer + feedback)                  |
| Voice       | `react-speech-recognition` (STT), Browser `SpeechSynthesis` (TTS) |
| Auth        | JWT + bcrypt                                                  |
| File Upload | multer + pdf-parse                                            |

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- MongoDB Atlas account
- Gemini API key

### 1. Clone the Repository
```bash
git clone <repo-url>
cd MockMate
```

### 2. Configure the Server
```bash
cd server
cp .env.example .env
```

Edit `.env`:
```
PORT=5000
MONGO_URI=mongodb+srv://<user>:<pass>@cluster0.mongodb.net/mockmate
JWT_SECRET=your_super_secret_key
GEMINI_API_KEY=your-gemini-key
```

### 3. Start the Backend
```bash
npm install
npm run dev
```

### 4. Configure the Frontend
```bash
cd ../client
# .env is already pre-configured for localhost
```

### 5. Start the Frontend
```bash
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## 🎯 Feature Walkthrough

### User Flow
1. **Register** → Create an account
2. **Upload Resume** → AI extracts your skills from the PDF
3. **Select Job Role & Difficulty** → Frontend, Backend, Fullstack, or Data Structures
4. **Start Interview** → AI greets you and asks the first question
5. **Answer by Voice** → Press the mic button, speak, then Submit Answer
6. **AI Responds** → Questions auto-play via Text-to-Speech
7. **Adaptive Difficulty** → Interview adjusts based on answer quality
8. **End Interview** → AI generates score, feedback, gap analysis, and study roadmap
9. **Feedback Page** → View score, strengths, weaknesses, radar chart, and roadmap ,comparision between user answer and ideal answer to the interviwer asked question
10. **Dashboard** → Review performance history chart and all past interviews

### Key AI Features
| Feature | Implementation |
|---------|---------------|
| Resume Skill Extraction | Gemini-2.5-flash parses PDF text → JSON skills array |
| Resume-Based Questions | System prompt injects skills list into AI context |
| Follow-up Intelligence | Short answers (< 30 chars) trigger explicit follow-up instruction |
| Adaptive Difficulty | 3-message rolling average adjusts `easy/medium/hard` |
| Interview Memory | Full `messages[]` array sent to GeminiAI on every request |
| Feedback Engine | Dedicated evaluation prompt → `score`, `good/bad points`, `gaps`, `roadmap` |

---

## 🌐 Deployment

### Backend (Render)
1. Push `server/` to Render as a Web Service
2. Add environment variables in Render dashboard
3. Build command: `npm install`, Start command: `npm start`

### Frontend (Vercel)
1. Push `client/` to Vercel
2. Set environment variable: `VITE_API_URL=https://your-render-url.onrender.com/api`
3. Framework: Vite

### Database (MongoDB Atlas)
1. Create a free cluster on [MongoDB Atlas](https://mongodb.com/atlas)
2. Whitelist Render's IP (or use 0.0.0.0/0 for testing)
3. Copy the connection string into your server `.env`

---

## 📡 API Reference

| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/auth/register` | Register new user |
| POST | `/api/auth/login` | Login and get JWT |
| GET | `/api/auth/me` | Get current user profile |
| POST | `/api/upload/resume` | Upload PDF, extract skills |
| POST | `/api/interviews/start` | Create new interview session |
| POST | `/api/interviews/:id/chat` | Send answer, get next question |
| POST | `/api/interviews/:id/end` | End interview, generate feedback |
| GET | `/api/interviews` | List all user interviews |
| GET | `/api/interviews/:id` | Get single interview details |

---

## 🔒 Security
- Passwords hashed with **bcrypt** (12 salt rounds)
- Auth protected with **JWT** (30-day expiry)
- File uploads limited to **PDF only, max 5 MB**
- CORS enabled for frontend origin

---

*Built with ❤️ as a production-ready MERN + AI application.*
