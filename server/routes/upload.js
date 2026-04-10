import express from 'express';
import { uploadResume } from '../controllers/uploadController.js';
import protect from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/resume', protect, uploadResume);

export default router;