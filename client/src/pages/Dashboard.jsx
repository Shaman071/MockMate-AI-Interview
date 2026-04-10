import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/AuthContext';
import api from '../utils/api';
import ResumeUploader from '../components/ResumeUploader';
import { Bar } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import {
  LogOut, PlayCircle, Bot, Briefcase, BarChart2, Upload,
  ChevronRight, Star, AlertCircle, Target, CheckCircle2,
  FileText, RefreshCw, X,
} from 'lucide-react';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

const JOB_ROLES = ['Frontend', 'Backend', 'Fullstack', 'Data Structures'];
const DIFFICULTIES = ['easy', 'medium', 'hard'];

export default function Dashboard() {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();

  const [jobRole, setJobRole] = useState('Frontend');
  const [difficulty, setDifficulty] = useState('medium');
  const [starting, setStarting] = useState(false);
  const [pastInterviews, setPastInterviews] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [showUploader, setShowUploader] = useState(false);
  const [refreshingUser, setRefreshingUser] = useState(false);

  // ── Refresh user from DB on every mount ──────────────────────
  // This fixes the "resume shows not uploaded" bug:
  // AuthContext stores the login-time snapshot. If the user uploaded a resume
  // in a previous session, the stored snapshot may be stale.
  // Fetching /auth/me on mount always gives us the current DB state.
  useEffect(() => {
    const refreshUser = async () => {
      try {
        const { data } = await api.get('/auth/me');
        updateUser(data);
      } catch (err) {
        console.error('Failed to refresh user:', err.message);
      }
    };
    refreshUser();
  }, []);

  // ── Fetch past interviews ─────────────────────────────────────
  const fetchInterviews = useCallback(async () => {
    try {
      const { data } = await api.get('/interviews');
      setPastInterviews(data);
    } catch (err) {
      console.error('Failed to fetch interviews:', err.message);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    fetchInterviews();
    const handleVisibility = () => { if (!document.hidden) fetchInterviews(); };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [fetchInterviews]);

  // ── Start interview ───────────────────────────────────────────
  const handleStartInterview = async () => {
    // Guard: require resume before starting
    if (!user?.hasResume && !user?.skills?.length) {
      setShowUploader(true);
      alert('Please upload your resume first so the AI can ask targeted questions.');
      return;
    }
    setStarting(true);
    try {
      const { data } = await api.post('/interviews/start', { jobRole, difficulty });
      navigate(`/interview/${data._id}`);
    } catch (err) {
      alert('Error starting interview: ' + (err.response?.data?.error || err.message));
      setStarting(false);
    }
  };

  // ── Resume upload success ─────────────────────────────────────
  const handleResumeSuccess = (updatedUser) => {
    updateUser(updatedUser);   // Push fresh data into AuthContext
    setShowUploader(false);
  };

  // ── Manual user refresh ───────────────────────────────────────
  const handleRefreshUser = async () => {
    setRefreshingUser(true);
    try {
      const { data } = await api.get('/auth/me');
      updateUser(data);
    } catch (err) {
      console.error('Refresh failed:', err.message);
    } finally {
      setRefreshingUser(false);
    }
  };

  // ── Chart data ────────────────────────────────────────────────
  const completedInterviews = pastInterviews.filter(i => i.isCompleted);

  const chartData = {
    labels: completedInterviews.map((_, idx) => `#${idx + 1}`),
    datasets: [
      {
        label: 'Score',
        data: completedInterviews.map(i => i.score || 0),
        backgroundColor: 'rgba(92, 124, 250, 0.6)',
        borderColor: 'rgba(92, 124, 250, 1)',
        borderWidth: 2,
        borderRadius: 6,
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    plugins: {
      legend: { labels: { color: '#e5e7eb' } },
      tooltip: {
        callbacks: {
          label: ctx => ` Score: ${ctx.raw}/10`,
          title: (items) => {
            const idx = items[0].dataIndex;
            const iv = completedInterviews[idx];
            return `${iv.jobRole} — ${iv.difficulty}`;
          },
        },
      },
    },
    scales: {
      y: {
        min: 0, max: 10,
        grid: { color: 'rgba(255,255,255,0.07)' },
        ticks: { color: '#9ca3af', stepSize: 2 },
      },
      x: {
        grid: { color: 'rgba(255,255,255,0.07)' },
        ticks: { color: '#9ca3af' },
      },
    },
  };

  // ── Skill gaps ────────────────────────────────────────────────
  const BAD_GAP_STRINGS = ['unable to determine', 'no gaps', 'not applicable', 'n/a', 'unknown'];
  const allGaps = completedInterviews.flatMap(i => i.technicalGaps || []);
  const uniqueGaps = [...new Set(allGaps)]
    .filter(g => g && !BAD_GAP_STRINGS.some(bad => g.toLowerCase().includes(bad)))
    .slice(0, 6);

  // Resume status derived from hasResume OR skills (either works)
  const hasResume = user?.hasResume || (user?.skills?.length > 0);
  const avgScore = completedInterviews.length > 0
    ? (completedInterviews.reduce((s, i) => s + (i.score || 0), 0) / completedInterviews.length).toFixed(1)
    : null;

  return (
    <div className="min-h-screen bg-gray-950 bg-animated">

      {/* ── Header ──────────────────────────────────────────── */}
      <nav className="border-b border-white/10 px-6 py-4 flex items-center justify-between sticky top-0 z-10 bg-gray-950/90 backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <span className="text-white font-bold text-lg">MockMate</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-white text-sm font-medium">{user?.name}</p>
            <p className="text-gray-400 text-xs">
              {hasResume
                ? (user?.experience_level || 'Resume uploaded')
                : 'No resume yet'}
            </p>
          </div>
          <button
            onClick={logout}
            className="flex items-center gap-2 bg-white/10 hover:bg-white/15 text-gray-300 text-sm px-4 py-2 rounded-xl transition"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ── Left Column ─────────────────────────────────── */}
        <div className="lg:col-span-2 space-y-6">

          {/* Start Interview */}
          <div className="glass-card p-6 animate-fade-in">
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <PlayCircle className="w-5 h-5 text-blue-400" />
              Start Interview
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
              <div>
                <label className="text-gray-400 text-sm font-medium mb-2 block">Job Role</label>
                <div className="grid grid-cols-2 gap-2">
                  {JOB_ROLES.map(role => (
                    <button
                      key={role}
                      onClick={() => setJobRole(role)}
                      className={`py-2 px-3 rounded-lg text-sm font-medium transition-all duration-200
                        ${jobRole === role
                          ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/30'
                          : 'bg-white/10 text-gray-300 hover:bg-white/15'}`}
                    >
                      {role}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-gray-400 text-sm font-medium mb-2 block">Difficulty</label>
                <div className="flex flex-col gap-2">
                  {DIFFICULTIES.map(d => (
                    <button
                      key={d}
                      onClick={() => setDifficulty(d)}
                      className={`py-2 px-3 rounded-lg text-sm font-medium capitalize transition-all duration-200
                        ${difficulty === d
                          ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/30'
                          : 'bg-white/10 text-gray-300 hover:bg-white/15'}`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {!hasResume && (
              <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl px-4 py-3 mb-4 text-yellow-400 text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                Upload your resume first to get role-specific questions tailored to your background.
              </div>
            )}

            <button
              onClick={handleStartInterview}
              disabled={starting}
              className="btn-primary w-full flex items-center justify-center gap-2 text-base py-3"
            >
              {starting
                ? <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                : <><PlayCircle className="w-5 h-5" /> Start Interview — {jobRole} ({difficulty})</>}
            </button>
          </div>

          {/* Performance Chart */}
          {completedInterviews.length > 0 && (
            <div className="glass-card p-6 animate-fade-in">
              <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                <BarChart2 className="w-5 h-5 text-blue-400" />
                Performance History
              </h2>
              <Bar data={chartData} options={chartOptions} />
            </div>
          )}

          {/* Past Interviews */}
          <div className="glass-card p-6 animate-fade-in">
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-blue-400" />
              Past Interviews
            </h2>
            {loadingHistory ? (
              <div className="flex justify-center py-8">
                <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : pastInterviews.length === 0 ? (
              <p className="text-gray-400 text-center py-8">No interviews yet. Start your first one!</p>
            ) : (
              <div className="space-y-3">
                {pastInterviews.map(interview => (
                  <div
                    key={interview._id}
                    onClick={() =>
                      interview.isCompleted
                        ? navigate(`/feedback/${interview._id}`)
                        : navigate(`/interview/${interview._id}`)
                    }
                    className="flex items-center justify-between p-4 bg-white/5 rounded-xl hover:bg-white/10 transition cursor-pointer group"
                  >
                    <div>
                      <p className="text-white font-medium">{interview.jobRole}</p>
                      <p className="text-gray-400 text-sm capitalize">
                        {interview.difficulty} • {new Date(interview.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {interview.isCompleted ? (
                        <span className={`flex items-center gap-1 text-sm font-semibold px-3 py-1 rounded-full
                          ${(interview.score || 0) >= 7
                            ? 'bg-green-500/20 text-green-400'
                            : (interview.score || 0) >= 4
                              ? 'bg-yellow-500/20 text-yellow-400'
                              : 'bg-red-500/20 text-red-400'}`}>
                          <Star className="w-3.5 h-3.5" />
                          {interview.score}/10
                        </span>
                      ) : (
                        <span className="text-yellow-400 text-sm font-medium">In Progress</span>
                      )}
                      <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-white transition" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── Right Column ─────────────────────────────────── */}
        <div className="space-y-6">

          {/* Resume Card — fixed logic */}
          <div className="glass-card p-6 animate-fade-in">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <Upload className="w-5 h-5 text-blue-400" />
                Your Resume
              </h2>
              {/* Manual refresh button in case context is stale */}
              <button
                onClick={handleRefreshUser}
                disabled={refreshingUser}
                title="Refresh resume status"
                className="text-gray-500 hover:text-gray-300 transition"
              >
                <RefreshCw className={`w-4 h-4 ${refreshingUser ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {hasResume ? (
              <>
                {/* Resume uploaded state */}
                <div className="flex items-center gap-2 mb-3">
                  <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
                  <span className="text-green-400 text-sm font-medium">Resume uploaded</span>
                  {user?.experience_level && (
                    <span className="ml-auto text-xs bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded-full">
                      {user.experience_level}
                    </span>
                  )}
                </div>

                {/* Skills */}
                {user?.skills?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {user.skills.slice(0, 12).map(skill => (
                      <span
                        key={skill}
                        className="bg-blue-500/20 text-blue-300 px-2.5 py-0.5 rounded-full text-xs font-medium"
                      >
                        {skill}
                      </span>
                    ))}
                    {user.skills.length > 12 && (
                      <span className="text-gray-500 text-xs px-2 py-0.5">
                        +{user.skills.length - 12} more
                      </span>
                    )}
                  </div>
                )}

                {/* Projects */}
                {user?.projects?.length > 0 && (
                  <div className="mb-4 space-y-2">
                    <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">Projects</p>
                    {user.projects.slice(0, 3).map((proj, i) => (
                      <div key={i} className="bg-white/5 rounded-lg px-3 py-2">
                        <p className="text-white text-xs font-medium">{proj.name}</p>
                        {proj.tech?.length > 0 && (
                          <p className="text-gray-500 text-xs mt-0.5">{proj.tech.join(', ')}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Update / Cancel toggle */}
                <button
                  onClick={() => setShowUploader(v => !v)}
                  className="flex items-center gap-2 w-full justify-center bg-white/10 hover:bg-white/15 text-gray-300 text-sm font-medium px-4 py-2 rounded-xl transition"
                >
                  {showUploader
                    ? <><X className="w-4 h-4" /> Cancel</>
                    : <><FileText className="w-4 h-4" /> Update Resume</>}
                </button>
              </>
            ) : (
              /* No resume state */
              <p className="text-gray-400 text-sm mb-4">
                Upload your resume so the AI can ask targeted questions based on your projects and skills.
              </p>
            )}

            {/* Uploader — shown when no resume OR when updating */}
            {(showUploader || !hasResume) && (
              <div className="mt-4">
                <ResumeUploader onSuccess={handleResumeSuccess} />
              </div>
            )}
          </div>

          {/* Skill Gaps */}
          <div className="glass-card p-6 animate-fade-in">
            <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-orange-400" />
              Skill Gaps
            </h2>
            {uniqueGaps.length > 0 ? (
              <ul className="space-y-2">
                {uniqueGaps.map(gap => (
                  <li key={gap} className="flex items-center gap-2 text-gray-300 text-sm">
                    <span className="w-1.5 h-1.5 bg-orange-400 rounded-full flex-shrink-0" />
                    {gap}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-gray-500 text-sm">
                {completedInterviews.length === 0
                  ? 'Complete an interview to see your skill gaps.'
                  : 'No specific gaps identified yet — keep practising!'}
              </p>
            )}
          </div>

          {/* Stats */}
          <div className="glass-card p-6 animate-fade-in">
            <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
              <Target className="w-5 h-5 text-green-400" />
              Stats
            </h2>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-gray-400">Total Interviews</span>
                <span className="text-white font-semibold">{pastInterviews.length}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-400">Completed</span>
                <span className="text-white font-semibold">{completedInterviews.length}</span>
              </div>
              {avgScore && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Avg. Score</span>
                  <span className={`font-semibold
                    ${parseFloat(avgScore) >= 7 ? 'text-green-400' :
                      parseFloat(avgScore) >= 4 ? 'text-yellow-400' : 'text-red-400'}`}>
                    {avgScore}/10
                  </span>
                </div>
              )}
              {completedInterviews.length > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Best Score</span>
                  <span className="text-white font-semibold">
                    {Math.max(...completedInterviews.map(i => i.score || 0))}/10
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}