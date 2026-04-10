import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../utils/api';
import { Radar } from 'react-chartjs-2';
import {
  Chart as ChartJS, RadialLinearScale, PointElement,
  LineElement, Filler, Tooltip, Legend,
} from 'chart.js';
import {
  Star, ThumbsUp, ThumbsDown, AlertCircle, BookOpen,
  ChevronLeft, Bot, Loader2, Map, RefreshCw,
  ChevronDown, ChevronUp, CheckCircle2, XCircle, Lightbulb,
} from 'lucide-react';

ChartJS.register(RadialLinearScale, PointElement, LineElement, Filler, Tooltip, Legend);

const getScoreColor = (s) =>
  s >= 7 ? 'text-green-400' : s >= 4 ? 'text-yellow-400' : 'text-red-400';
const getScoreBg = (s) =>
  s >= 7 ? 'bg-green-400/10 border-green-400/20' :
    s >= 4 ? 'bg-yellow-400/10 border-yellow-400/20' :
      'bg-red-400/10 border-red-400/20';
const getScoreLabel = (s) =>
  s >= 9 ? 'Exceptional' : s >= 7 ? 'Strong Performance' :
    s >= 5 ? 'Satisfactory' : s >= 3 ? 'Needs Improvement' : 'Significant Gaps';

const getMiniColor = (s) =>
  s >= 4 ? 'bg-green-500/20 text-green-400 border-green-500/30' :
    s >= 3 ? 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30' :
      'bg-red-500/20 text-red-400 border-red-500/30';

function buildRadarData(gaps, score) {
  if (!gaps?.length) return null;
  const labels = gaps.slice(0, 6);
  const base = Math.max(1, 10 - score);
  return {
    labels,
    datasets: [{
      label: 'Gap severity',
      data: labels.map((_, i) => Math.min(10, Math.max(1, base + (i % 3) * 0.8))),
      backgroundColor: 'rgba(239,68,68,0.15)',
      borderColor: 'rgba(239,68,68,0.7)',
      borderWidth: 2,
      pointBackgroundColor: 'rgba(239,68,68,1)',
      pointBorderColor: '#fff',
      pointBorderWidth: 1,
    }],
  };
}

const radarOptions = {
  responsive: true,
  plugins: {
    legend: { labels: { color: '#d1d5db', font: { size: 12 } } },
    tooltip: { callbacks: { label: ctx => ` Severity: ${ctx.raw}/10` } },
  },
  scales: {
    r: {
      min: 0, max: 10,
      grid: { color: 'rgba(255,255,255,0.08)' },
      ticks: { color: '#6b7280', backdropColor: 'transparent', stepSize: 2 },
      pointLabels: { color: '#e5e7eb', font: { size: 11 } },
    },
  },
};

// Detect if a model answer is a fallback (generic) or AI-generated (specific)
function isFallbackAnswer(text) {
  if (!text) return true;
  return (
    text.includes('A strong answer to "') ||  // old placeholder format
    text.includes('would demonstrate clear understanding') ||
    text.length < 80
  );
}

// Single Q&A card — expandable
function QACard({ turn, perScore, index }) {
  const [open, setOpen] = useState(false);
  const hasAnswer = turn.answer?.trim().length > 0;
  const modelAnswer = turn.modelAnswer?.trim() || '';
  const hasModelAnswer = modelAnswer.length > 40 && !isFallbackAnswer(modelAnswer);
  const hasFallbackAnswer = modelAnswer.length > 40 && isFallbackAnswer(modelAnswer);
  const ps = perScore || null;

  // Compute score badge colour
  const perScoreBadge = ps ? (
    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium flex-shrink-0 ${getMiniColor(ps.score)}`}>
      {ps.score}/5
    </span>
  ) : null;

  return (
    <div className="border border-white/10 rounded-2xl overflow-hidden bg-gray-900/60">
      {/* Collapsed header */}
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-start gap-3 p-4 text-left hover:bg-white/5 transition group"
      >
        <span className="w-7 h-7 bg-blue-600 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0 mt-0.5">
          {index + 1}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-white text-sm font-medium leading-relaxed">
            {turn.question}
          </p>
          <div className="flex items-center flex-wrap gap-2 mt-1.5">
            {hasAnswer
              ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400 flex-shrink-0" />
              : <XCircle className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />}
            <span className="text-xs text-gray-500">
              {hasAnswer
                ? `${turn.answer.split(/\s+/).filter(Boolean).length} words answered`
                : 'Not answered'}
            </span>
            {perScoreBadge}
            {ps?.comment && (
              <span className="text-xs text-gray-500 italic">{ps.comment}</span>
            )}
          </div>
        </div>
        {open
          ? <ChevronUp className="w-4 h-4 text-gray-500 flex-shrink-0 mt-1 group-hover:text-gray-300 transition" />
          : <ChevronDown className="w-4 h-4 text-gray-500 flex-shrink-0 mt-1 group-hover:text-gray-300 transition" />}
      </button>

      {/* Expanded content */}
      {open && (
        <div className="border-t border-white/10">
          {/* Your answer */}
          <div className="p-5 border-b border-white/5">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0" />
              <p className="text-xs font-semibold text-blue-400 uppercase tracking-wider">Your Answer</p>
              {hasAnswer && (
                <span className="text-xs text-gray-600 ml-auto">
                  {turn.answer.split(/\s+/).filter(Boolean).length} words
                </span>
              )}
            </div>
            {hasAnswer ? (
              <p className="text-gray-200 text-sm leading-relaxed">{turn.answer}</p>
            ) : (
              <p className="text-gray-500 text-sm italic">No answer was given for this question.</p>
            )}
          </div>

          {/* Ideal / Example answer */}
          <div className={`p-5 ${hasModelAnswer ? 'bg-green-950/25' : hasFallbackAnswer ? 'bg-blue-950/20' : 'bg-gray-800/30'}`}>
            <div className="flex items-center gap-2 mb-3">
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${hasModelAnswer ? 'bg-green-500' : 'bg-blue-400'}`} />
              <p className={`text-xs font-semibold uppercase tracking-wider ${hasModelAnswer ? 'text-green-400' : 'text-blue-400'}`}>
                {hasModelAnswer ? 'Ideal Answer' : hasFallbackAnswer ? 'Example Answer' : 'Model Answer'}
              </p>
              {hasFallbackAnswer && (
                <span className="ml-auto flex items-center gap-1 text-xs text-blue-400/70 bg-blue-500/10 px-2 py-0.5 rounded-full border border-blue-500/20">
                  <Lightbulb className="w-3 h-3" />
                  Sample — AI answer available after quota resets
                </span>
              )}
            </div>

            {hasModelAnswer || hasFallbackAnswer ? (
              <p className="text-gray-200 text-sm leading-relaxed">{modelAnswer}</p>
            ) : (
              <p className="text-gray-500 text-sm italic">
                Model answer will be generated when AI evaluation completes. Click "Retry" above.
              </p>
            )}

            {/* What to study hint when answer was weak */}
            {ps && ps.score <= 2 && (
              <div className="mt-4 flex items-start gap-2 bg-yellow-500/10 border border-yellow-500/20 rounded-xl px-3 py-2.5">
                <AlertCircle className="w-4 h-4 text-yellow-400 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-yellow-300">
                  You scored {ps.score}/5 on this question. Study this topic specifically before your next interview.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function FeedbackPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [interview, setInterview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [allExpanded, setAllExpanded] = useState(false);

  const loadInterview = async () => {
    try {
      const { data } = await api.get(`/interviews/${id}`);
      setInterview(data);
    } catch {
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadInterview(); }, [id]);

  const retryFeedback = async () => {
    setRetrying(true);
    try {
      await api.post(`/interviews/${id}/end`);
      await loadInterview();
    } catch (err) {
      alert('Retry failed: ' + (err.response?.data?.error || err.message));
    } finally {
      setRetrying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-10 h-10 text-blue-500 animate-spin" />
        <p className="text-gray-400">Generating your feedback report...</p>
      </div>
    );
  }
  if (!interview) return null;

  const {
    score, feedback = {}, technicalGaps = [], roadmap = [],
    jobRole, difficulty, createdAt,
    qaTurns = [], perQuestionScores = [],
  } = interview;

  const goodPoints = feedback.good_points || [];
  const badPoints = feedback.bad_points || [];
  const suggestions = feedback.suggestions || [];

  // Check if AI evaluation actually ran (vs fallback score)
  const hasAIFeedback = goodPoints.length > 0 && !goodPoints[0]?.includes('Completed the interview');
  const hasQuotaIssue = badPoints.some(p =>
    p.toLowerCase().includes('quota') || p.toLowerCase().includes('feedback generation failed')
  );

  const radarData = buildRadarData(technicalGaps, score ?? 5);
  const userAnswerCount = qaTurns.filter(t => t.answer?.trim()).length;

  // Map per-question scores by 0-based index
  const pqMap = {};
  (perQuestionScores || []).forEach(ps => { pqMap[ps.index - 1] = ps; });

  // Calculate stats for the review section
  const weakQuestions = (perQuestionScores || []).filter(ps => ps.score <= 2).length;

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      {/* Header */}
      <nav className="border-b border-white/10 px-6 py-4 flex items-center justify-between sticky top-0 z-10 bg-gray-950/90 backdrop-blur-sm">
        <Link to="/dashboard" className="flex items-center gap-2 text-gray-400 hover:text-white transition">
          <ChevronLeft className="w-5 h-5" /> Dashboard
        </Link>
        <div className="flex items-center gap-2">
          <Bot className="w-5 h-5 text-blue-400" />
          <span className="text-white font-semibold text-sm">{jobRole} Interview Feedback</span>
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ml-1
            ${difficulty === 'easy' ? 'bg-green-500/20 text-green-400' :
              difficulty === 'hard' ? 'bg-red-500/20 text-red-400' :
                'bg-yellow-500/20 text-yellow-400'}`}>
            {difficulty}
          </span>
        </div>
        <span className="text-xs text-gray-500">
          {createdAt ? new Date(createdAt).toLocaleDateString() : ''}
        </span>
      </nav>

      <div className="max-w-5xl mx-auto px-6 py-8 space-y-6">

        {/* Quota warning */}
        {hasQuotaIssue && (
          <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-2xl p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-yellow-400 font-semibold text-sm">AI evaluation quota exceeded</p>
              <p className="text-gray-400 text-xs mt-1">
                Score is estimated from statistics. The Question Review below shows example answers for study.
                Retry after midnight PT (Pacific Time) for full personalised AI feedback.
              </p>
            </div>
            <button
              onClick={retryFeedback}
              disabled={retrying}
              className="flex items-center gap-2 bg-yellow-500/20 hover:bg-yellow-500/30 border border-yellow-500/40 text-yellow-400 text-sm font-medium px-4 py-2 rounded-xl transition whitespace-nowrap"
            >
              {retrying ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Retry
            </button>
          </div>
        )}

        {/* Score hero */}
        <div className={`rounded-2xl p-8 text-center border ${getScoreBg(score ?? 0)}`}>
          <p className="text-gray-400 text-sm mb-1 uppercase tracking-widest font-medium">Overall Score</p>
          <p className={`text-9xl font-black ${getScoreColor(score ?? 0)} leading-none tabular-nums`}>
            {score ?? '—'}
          </p>
          <p className="text-gray-500 mt-1 text-lg">/ 10</p>
          <p className={`text-sm font-semibold mt-2 ${getScoreColor(score ?? 0)}`}>
            {getScoreLabel(score ?? 0)}
          </p>
          <div className="mt-4 flex justify-center gap-1">
            {[...Array(10)].map((_, i) => (
              <Star key={i} className={`w-5 h-5 ${i < (score ?? 0) ? 'text-yellow-400 fill-yellow-400' : 'text-gray-700'}`} />
            ))}
          </div>
          <p className="text-xs text-gray-500 mt-3">
            {userAnswerCount} / {qaTurns.length} questions answered
            {!hasAIFeedback && <span className="text-yellow-500/80"> · Score based on statistics</span>}
          </p>
        </div>

        {/* Strengths + Weaknesses */}
        {(goodPoints.length > 0 || badPoints.length > 0) && !hasQuotaIssue && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {goodPoints.length > 0 && (
              <div className="bg-gray-900 border border-white/10 rounded-2xl p-6">
                <h3 className="text-green-400 font-bold text-base mb-4 flex items-center gap-2">
                  <ThumbsUp className="w-5 h-5" /> Strengths
                </h3>
                <ul className="space-y-2.5">
                  {goodPoints.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-gray-300 text-sm leading-relaxed">
                      <span className="w-1.5 h-1.5 bg-green-400 rounded-full flex-shrink-0 mt-2" />{pt}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {badPoints.length > 0 && (
              <div className="bg-gray-900 border border-white/10 rounded-2xl p-6">
                <h3 className="text-red-400 font-bold text-base mb-4 flex items-center gap-2">
                  <ThumbsDown className="w-5 h-5" /> Areas for Improvement
                </h3>
                <ul className="space-y-2.5">
                  {badPoints.map((pt, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-gray-300 text-sm leading-relaxed">
                      <span className="w-1.5 h-1.5 bg-red-400 rounded-full flex-shrink-0 mt-2" />{pt}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Technical Gaps + Roadmap */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {technicalGaps.length > 0 && radarData && (
            <div className="bg-gray-900 border border-white/10 rounded-2xl p-6">
              <h3 className="text-orange-400 font-bold text-base mb-4 flex items-center gap-2">
                <AlertCircle className="w-5 h-5" /> Technical Gaps
              </h3>
              <Radar data={radarData} options={radarOptions} />
              <ul className="mt-4 space-y-2">
                {technicalGaps.map((gap, i) => (
                  <li key={i} className="flex items-center gap-2 text-gray-300 text-sm">
                    <span className="w-1.5 h-1.5 bg-orange-400 rounded-full flex-shrink-0" />{gap}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {roadmap.length > 0 && (
            <div className="bg-gray-900 border border-white/10 rounded-2xl p-6">
              <h3 className="text-blue-400 font-bold text-base mb-4 flex items-center gap-2">
                <Map className="w-5 h-5" /> Study Roadmap
              </h3>
              <ol className="space-y-3">
                {roadmap.map((topic, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span className="text-gray-300 text-sm leading-relaxed pt-0.5">{topic}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        {/* Suggestions */}
        {suggestions.length > 0 && !hasQuotaIssue && (
          <div className="bg-gray-900 border border-white/10 rounded-2xl p-6">
            <h3 className="text-purple-400 font-bold text-base mb-4 flex items-center gap-2">
              <BookOpen className="w-5 h-5" /> Suggestions
            </h3>
            <ul className="space-y-2.5">
              {suggestions.map((s, i) => (
                <li key={i} className="flex items-start gap-2.5 text-gray-300 text-sm leading-relaxed">
                  <span className="w-1.5 h-1.5 bg-purple-400 rounded-full flex-shrink-0 mt-2" />{s}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* ── Question Review ───────────────────────────────────────────── */}
        {qaTurns.length > 0 && (
          <div className="bg-gray-900 border border-white/10 rounded-2xl p-6">
            {/* Section header */}
            <div className="flex items-start justify-between mb-2">
              <div>
                <h3 className="text-white font-bold text-base">Question Review</h3>
                <p className="text-gray-500 text-xs mt-1">
                  {hasAIFeedback
                    ? 'Each question shows your answer and the ideal answer generated by AI.'
                    : 'Each question shows your answer and an example ideal answer. Retry above for personalised AI answers.'}
                </p>
              </div>
              {weakQuestions > 0 && (
                <span className="flex-shrink-0 bg-red-500/20 text-red-400 text-xs px-3 py-1 rounded-full border border-red-500/30 font-medium">
                  {weakQuestions} weak answer{weakQuestions > 1 ? 's' : ''}
                </span>
              )}
            </div>

            {/* Legend */}
            <div className="flex items-center gap-4 mb-5 mt-3">
              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                <div className="w-2 h-2 rounded-full bg-blue-500" />
                Your answer
              </div>
              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                {hasAIFeedback ? 'Ideal answer (AI)' : 'Example answer'}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                <span className="bg-green-500/20 text-green-400 border border-green-500/30 px-1.5 py-0.5 rounded text-xs">4–5</span>
                Good
              </div>
              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                <span className="bg-yellow-500/20 text-yellow-400 border border-yellow-500/30 px-1.5 py-0.5 rounded text-xs">3</span>
                Partial
              </div>
              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                <span className="bg-red-500/20 text-red-400 border border-red-500/30 px-1.5 py-0.5 rounded text-xs">1–2</span>
                Needs work
              </div>
            </div>

            <div className="space-y-3">
              {qaTurns.map((turn, i) => (
                <QACard
                  key={i}
                  turn={turn}
                  perScore={pqMap[i]}
                  index={i}
                />
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-center gap-4 pb-8">
          <Link to="/dashboard" className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition">
            Back to Dashboard
          </Link>
          <Link to="/" className="px-8 py-3 bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold rounded-xl transition border border-white/10">
            New Interview
          </Link>
        </div>
      </div>
    </div>
  );
}