import express from 'express';
import {
  startInterview,
  chat,
  endInterview,
  getInterviews,
  getInterviewById,
  getHint,
} from '../controllers/interviewController.js';
import protect from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

router.get('/', getInterviews);
router.post('/start', startInterview);     // ← 1 AI call: generates all questions
router.get('/:id', getInterviewById);
router.post('/:id/chat', chat);               // ← 0 AI calls: serves pre-generated questions
router.post('/:id/hint', getHint);            // ← 0 AI calls: returns template hint
router.post('/:id/end', endInterview);       // ← 1 AI call: evaluates all answers

export default router;