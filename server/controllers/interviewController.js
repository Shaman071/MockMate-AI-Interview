import Interview from '../models/Interview.js';
import User from '../models/User.js';
import { generateWithFallback } from '../utils/gemini.js';
import {
  buildQuestionGenerationPrompt,
  buildEvaluationPrompt,
  getFallbackQuestions,
  getFallbackModelAnswers,
  extractJSON,
  MAX_QUESTIONS,
} from '../utils/interviewEngine.js';
import dotenv from 'dotenv';
dotenv.config({ path: './.env' });

function isQuotaError(err) {
  return err?.isQuotaError || err?.message?.startsWith('QUOTA_EXCEEDED:');
}
function getWaitSeconds(err) {
  const match = err?.message?.match(/QUOTA_EXCEEDED:(\d+)/);
  return match ? parseInt(match[1]) : 60;
}

// ─────────────────────────────────────────────────────────────────────────────
// START INTERVIEW — 1 AI call, generates all questions upfront
// ─────────────────────────────────────────────────────────────────────────────
export const startInterview = async (req, res) => {
  console.log('▶ START INTERVIEW');
  try {
    const { jobRole, difficulty = 'medium', persona = 'neutral' } = req.body;
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    if (!jobRole) return res.status(400).json({ error: 'jobRole is required' });

    const validPersonas = ['friendly', 'neutral', 'tough'];
    const safePersona = validPersonas.includes(persona) ? persona : 'neutral';

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    console.log("🔥 USER FROM DB:", user);
    console.log("🔥 hasResume:", user?.hasResume);

    if (!user || !user.resumeText || user.resumeText.length < 50) {
      return res.status(400).json({ error: 'Please upload your resume first.' });
    }

    console.log(`📋 Resume: ${user.skills?.length ?? 0} skills, ${user.projects?.length ?? 0} projects, level: ${user.experience_level || 'unknown'}`);

    let questions = null;
    let usedFallback = false;

    const prompt = buildQuestionGenerationPrompt({
      role: jobRole,
      difficulty,
      persona: safePersona,
      userData: {
        skills: user.skills || [],
        projects: user.projects || [],
        experience_level: user.experience_level || 'Unknown',
        resumeText: user.resumeText || '',
      },
    });

    try {
      const { text, modelUsed } = await generateWithFallback(prompt);
      const parsed = extractJSON(text);
      if (parsed?.questions && Array.isArray(parsed.questions) && parsed.questions.length >= MAX_QUESTIONS) {
        questions = parsed.questions.slice(0, MAX_QUESTIONS).map(q => String(q).trim()).filter(q => q.length > 10);
        if (questions.length >= MAX_QUESTIONS) {
          console.log(`✅ ${questions.length} questions generated (model: ${modelUsed})`);
        } else {
          questions = null;
        }
      }
    } catch (err) {
      if (isQuotaError(err)) {
        const wait = getWaitSeconds(err);
        console.warn(`⏳ Quota exceeded — fallback questions used. Daily quota resets at midnight PT. (${wait}s per-minute reset)`);
      } else {
        console.error('QUESTION GENERATION ERROR:', err.message);
      }
    }

    if (!questions) {
      questions = getFallbackQuestions(jobRole);
      usedFallback = true;
      console.log('🔁 Using fallback question set');
    }

    const qaTurns = questions.map((q, i) => ({
      question: q,
      answer: '',
      questionIndex: i,
      answeredAt: null,
      modelAnswer: '',
    }));

    const interview = await Interview.create({
      userId: req.user._id,
      jobRole,
      difficulty,
      persona: safePersona,
      qaTurns,
      currentQuestionIndex: 0,
      hintPenalty: 0,
      hintsUsed: 0,
      usedFallbackQuestions: usedFallback,
      stage: 'intro',
      messages: [{ role: 'ai', content: questions[0], timestamp: new Date() }],
    });

    console.log(`✅ Interview ${interview._id} | ${jobRole} | ${difficulty} | ${safePersona}${usedFallback ? ' [fallback]' : ''}`);
    res.status(201).json(interview);
  } catch (err) {
    console.error('START INTERVIEW ERROR:', err);
    res.status(500).json({ error: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// CHAT — ZERO AI CALLS
// ─────────────────────────────────────────────────────────────────────────────
export const chat = async (req, res) => {
  try {
    const { userMessage } = req.body;
    const { id } = req.params;

    if (!userMessage?.trim()) return res.status(400).json({ error: 'Message cannot be empty.' });

    const interview = await Interview.findById(id);
    if (!interview) return res.status(404).json({ error: 'Interview not found.' });
    if (interview.isCompleted) {
      return res.json({ reply: 'This interview has already ended.', interview, shouldEnd: true });
    }

    const cleanedAnswer = userMessage.trim();
    const idx = interview.currentQuestionIndex;

    if (interview.qaTurns[idx]) {
      interview.qaTurns[idx].answer = cleanedAnswer;
      interview.qaTurns[idx].answeredAt = new Date();
    }

    interview.messages.push({ role: 'user', content: cleanedAnswer, timestamp: new Date() });

    const nextIdx = idx + 1;

    if (nextIdx >= interview.qaTurns.length) {
      const closing =
        "Thank you — that wraps up our session. " +
        "I'll now analyse your performance and generate your detailed feedback report.";
      interview.messages.push({ role: 'ai', content: closing, timestamp: new Date() });
      interview.currentQuestionIndex = nextIdx;
      interview.stage = 'completed';
      await interview.save();
      return res.json({ reply: closing, interview, shouldEnd: true });
    }

    const nextQuestion = interview.qaTurns[nextIdx].question;
    interview.messages.push({ role: 'ai', content: nextQuestion, timestamp: new Date() });
    interview.currentQuestionIndex = nextIdx;

    if (nextIdx === 0) interview.stage = 'intro';
    else if (nextIdx <= 2) interview.stage = 'resume';
    else if (nextIdx <= 4) interview.stage = 'technical';
    else interview.stage = 'advanced';

    await interview.save();

    res.json({
      reply: nextQuestion,
      interview,
      shouldEnd: false,
      questionNumber: nextIdx + 1,
      totalQuestions: interview.qaTurns.length,
    });
  } catch (err) {
    console.error('CHAT ERROR:', err);
    res.status(500).json({ error: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// HINT — NO AI CALL
// ─────────────────────────────────────────────────────────────────────────────
const HINT_TEMPLATES = [
  'Hint: Structure your answer: who you are → what you built → what you are looking for.',
  'Hint: Mention the specific technology you chose and why you picked it over an alternative.',
  'Hint: Focus on a concrete challenge — what broke, how you debugged it, what you changed.',
  'Hint: Start with the definition, then give a real-world example from your own experience.',
  'Hint: Compare at least two approaches and explain the trade-offs between them.',
  'Hint: Think about data flow first — how does a request travel through the system end-to-end?',
  'Hint: Consider failure modes — what happens when one component is slow or goes down?',
];

export const getHint = async (req, res) => {
  try {
    const { id } = req.params;
    const interview = await Interview.findById(id);
    if (!interview) return res.status(404).json({ error: 'Interview not found.' });
    if (interview.isCompleted) return res.status(400).json({ error: 'Interview already completed.' });

    const idx = interview.currentQuestionIndex;
    const hint = HINT_TEMPLATES[idx] ?? HINT_TEMPLATES[HINT_TEMPLATES.length - 1];

    if (interview.hintPenalty < 3) interview.hintPenalty += 1;
    interview.hintsUsed += 1;
    await interview.save();

    res.json({ hint, hintPenalty: interview.hintPenalty, hintsUsed: interview.hintsUsed });
  } catch (err) {
    console.error('HINT ERROR:', err);
    res.status(500).json({ error: err.message });
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// END INTERVIEW — 1 AI call, evaluates all Q&A + generates model answers
// ─────────────────────────────────────────────────────────────────────────────
export const endInterview = async (req, res) => {
  try {
    const { id } = req.params;
    const interview = await Interview.findById(id);
    if (!interview) return res.status(404).json({ error: 'Interview not found.' });

    if (interview.isCompleted && interview.score !== null && interview.feedback?.good_points?.length > 0) {
      console.log('ℹ️  Already evaluated — returning cached result');
      return res.json(interview);
    }

    const user = await User.findById(interview.userId);

    const qaPairs = interview.qaTurns.map(t => ({
      question: t.question,
      answer: t.answer?.trim() || '',
      questionIndex: t.questionIndex,
    }));

    const totalWords = qaPairs.reduce((s, qa) => s + qa.answer.split(/\s+/).filter(Boolean).length, 0);
    const avgWords = qaPairs.length ? Math.round(totalWords / qaPairs.length) : 0;

    let fallbackScore = 5;
    if (avgWords < 5) fallbackScore = 1;
    else if (avgWords < 10) fallbackScore = 3;
    else if (avgWords < 20) fallbackScore = 4;
    else if (avgWords >= 30) fallbackScore = 6;

    let feedback = {
      score: fallbackScore,
      strengths: ['Completed the full interview session'],
      weaknesses: ['Unable to generate AI feedback right now — quota exceeded'],
      technical_gaps: [`${interview.jobRole} core concepts`],
      improvement_plan: [
        'Practice explaining technical concepts aloud for 2–3 minutes',
        `Study core ${interview.jobRole} topics systematically`,
        'Review the Q&A transcript below and compare with the model answers',
      ],
      per_question_scores: qaPairs.map((_, i) => ({ index: i + 1, score: 3, comment: 'Answer recorded.' })),
      model_answers: getFallbackModelAnswers(interview.jobRole, qaPairs),
    };

    const evalPrompt = buildEvaluationPrompt({
      role: interview.jobRole,
      difficulty: interview.difficulty,
      persona: interview.persona,
      userData: {
        experience_level: user?.experience_level || 'Unknown',
        skills: user?.skills || [],
      },
      qaPairs,
      hintsUsed: interview.hintsUsed,
      hintPenalty: interview.hintPenalty,
    });

    try {
      console.log('🤖 Evaluating interview with Gemini...');
      const { text, modelUsed } = await generateWithFallback(evalPrompt);
      const parsed = extractJSON(text);

      if (parsed && typeof parsed.score === 'number') {
        feedback = {
          score: Math.min(10, Math.max(0, Math.round(parsed.score))),
          strengths: Array.isArray(parsed.strengths) ? parsed.strengths : feedback.strengths,
          weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses : feedback.weaknesses,
          technical_gaps: Array.isArray(parsed.technical_gaps) ? parsed.technical_gaps : feedback.technical_gaps,
          improvement_plan: Array.isArray(parsed.improvement_plan) ? parsed.improvement_plan : feedback.improvement_plan,
          per_question_scores: Array.isArray(parsed.per_question_scores) ? parsed.per_question_scores : feedback.per_question_scores,
          model_answers: Array.isArray(parsed.model_answers) ? parsed.model_answers : feedback.model_answers,
        };
        console.log(`✅ Evaluation done — Score: ${feedback.score}/10 (model: ${modelUsed})`);
      } else {
        console.warn('⚠️  Could not parse evaluation JSON — using fallback score');
      }
    } catch (err) {
      if (isQuotaError(err)) {
        const wait = getWaitSeconds(err);
        console.warn(`⏳ Quota exceeded during evaluation (daily reset at midnight PT). Score based on word-count stats.`);
      } else {
        console.error('EVALUATION ERROR:', err.message);
      }
    }

    // Save model answers back into qaTurns so FeedbackPage can read them
    if (feedback.model_answers?.length > 0) {
      feedback.model_answers.forEach(ma => {
        const turn = interview.qaTurns[ma.index - 1];
        if (turn) turn.modelAnswer = ma.answer;
      });
    }

    interview.score = feedback.score;
    interview.feedback = {
      good_points: feedback.strengths,
      bad_points: feedback.weaknesses,
      suggestions: feedback.improvement_plan,
    };
    interview.technicalGaps = feedback.technical_gaps;
    interview.roadmap = feedback.improvement_plan;
    interview.perQuestionScores = feedback.per_question_scores;
    interview.isCompleted = true;
    interview.stage = 'completed';
    await interview.save();

    res.json(interview);
  } catch (err) {
    console.error('END INTERVIEW ERROR:', err);
    res.status(500).json({ error: err.message });
  }
};

export const getInterviews = async (req, res) => {
  try {
    const interviews = await Interview.find({ userId: req.user._id }).sort({ createdAt: -1 });
    res.json(interviews);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getInterviewById = async (req, res) => {
  try {
    const interview = await Interview.findById(req.params.id);
    if (!interview) return res.status(404).json({ error: 'Interview not found.' });
    res.json(interview);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};