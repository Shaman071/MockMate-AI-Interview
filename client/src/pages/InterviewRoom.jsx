import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import {
  Mic, MicOff, StopCircle, Loader2, Volume2, VolumeX,
  Camera, CameraOff, Send, Clock, AlertCircle,
  Lightbulb, ChevronRight, ChevronLeft, Star
} from 'lucide-react';

// ── Text-to-Speech ────────────────────────────────────────────
const speak = (text, onEnd) => {
  if (!window.speechSynthesis) { onEnd?.(); return; }
  window.speechSynthesis.cancel();
  const utt = new SpeechSynthesisUtterance(text);
  utt.rate = 0.9; utt.pitch = 1.0; utt.lang = 'en-US';
  const go = () => {
    const voices = window.speechSynthesis.getVoices();
    const v = voices.find(v => v.name.includes('Google US English'))
      || voices.find(v => v.lang === 'en-US' && !v.localService)
      || voices.find(v => v.lang === 'en-US');
    if (v) utt.voice = v;
    utt.onend = () => onEnd?.();
    utt.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utt);
  };
  if (window.speechSynthesis.getVoices().length > 0) go();
  else { window.speechSynthesis.onvoiceschanged = () => { window.speechSynthesis.onvoiceschanged = null; go(); }; setTimeout(() => { if (!window.speechSynthesis.pending) go(); }, 500); }
};
const stopSpeaking = () => window.speechSynthesis?.cancel();

// ── Constants ────────────────────────────────────────────────
const FILLER_REGEX = /\b(um|uh|like|you know|basically|literally|actually|right|so|well)\b/gi;
const ANSWER_LIMIT = 120; // seconds

// ── Mini score badge ─────────────────────────────────────────
const ScoreBadge = ({ score }) => {
  if (!score) return null;
  const cfg = {
    1: ['bg-red-500/20 text-red-400 border-red-500/30', 'Poor'],
    2: ['bg-orange-500/20 text-orange-400 border-orange-500/30', 'Weak'],
    3: ['bg-yellow-500/20 text-yellow-400 border-yellow-500/30', 'Fair'],
    4: ['bg-blue-500/20 text-blue-400 border-blue-500/30', 'Good'],
    5: ['bg-green-500/20 text-green-400 border-green-500/30', 'Great'],
  };
  const [cls, label] = cfg[score] || cfg[3];
  return (
    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border font-medium mt-1 ${cls}`}>
      <Star className="w-2.5 h-2.5" />{score}/5 · {label}
    </span>
  );
};

export default function InterviewRoom() {
  const { id } = useParams();
  const navigate = useNavigate();

  // ── Core ─────────────────────────────────────────────────
  const [interview, setInterview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState('ai-speaking');
  // phase: 'ai-speaking' | 'ready' | 'user-turn' | 'sending'

  // ── UI ───────────────────────────────────────────────────
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [userSpeaking, setUserSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [textInput, setTextInput] = useState('');
  const [inputMode, setInputMode] = useState('speech');
  const [sending, setSending] = useState(false);
  const [ending, setEnding] = useState(false);
  const [muted, setMuted] = useState(false);
  const [camOn, setCamOn] = useState(true);
  const [camError, setCamError] = useState(false);
  const [timer, setTimer] = useState(0);

  // ── Phase 1: analysis overlays ────────────────────────────
  const [fillerCount, setFillerCount] = useState(0);
  const [wordCount, setWordCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ANSWER_LIMIT);
  const countdownRef = useRef(null);

  // ── Phase 2 features ─────────────────────────────────────
  const [hint, setHint] = useState(null);
  const [hintLoading, setHintLoading] = useState(false);
  const [hintPenalty, setHintPenalty] = useState(0);
  const [hintUsedThisQ, setHintUsedThisQ] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [transcriptLog, setTranscriptLog] = useState([]);
  // perQScores stored per-question after evaluation; empty during interview
  const transcriptEndRef = useRef(null);

  // ── Refs ─────────────────────────────────────────────────
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recognitionRef = useRef(null);
  const messagesEndRef = useRef(null);
  const timerRef = useRef(null);
  const phaseRef = useRef(phase);
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  // ── Derived ──────────────────────────────────────────────
  const messages = interview?.messages || [];
  const qaTurns = interview?.qaTurns || [];
  const currentIdx = interview?.currentQuestionIndex ?? 0;
  const totalQuestions = qaTurns.length || 7;
  const currentQuestion = qaTurns[currentIdx]?.question || '';
  const activeAnswer = inputMode === 'speech' ? transcript.trim() : textInput.trim();
  const progress = Math.min(100, (currentIdx / totalQuestions) * 100);
  const canSubmit = !!activeAnswer && phase === 'user-turn' && !sending;

  const personaColor = {
    friendly: 'bg-green-500/20 text-green-400',
    neutral: 'bg-gray-500/20 text-gray-400',
    tough: 'bg-red-500/20 text-red-400',
  }[interview?.persona || 'neutral'];

  // ── Phase 1: filler detector ──────────────────────────────
  useEffect(() => {
    if (!transcript) { setFillerCount(0); return; }
    setFillerCount((transcript.match(FILLER_REGEX) || []).length);
  }, [transcript]);

  // ── Phase 1: confidence meter ─────────────────────────────
  useEffect(() => {
    const text = inputMode === 'speech' ? transcript : textInput;
    setWordCount(text.trim() ? text.trim().split(/\s+/).filter(Boolean).length : 0);
  }, [transcript, textInput, inputMode]);

  // ── Phase 1: countdown timer ──────────────────────────────
  useEffect(() => {
    if (phase === 'user-turn') {
      setTimeLeft(ANSWER_LIMIT);
      clearInterval(countdownRef.current);
      countdownRef.current = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) { clearInterval(countdownRef.current); submitAnswerRef.current?.(); return 0; }
          return prev - 1;
        });
      }, 1000);
    } else {
      clearInterval(countdownRef.current);
    }
    return () => clearInterval(countdownRef.current);
  }, [phase]);

  // ── Phase 2: sync transcript log ─────────────────────────
  useEffect(() => {
    if (!interview) return;
    setTranscriptLog(interview.messages.map(m => ({
      role: m.role,
      content: m.content,
      time: new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    })));
  }, [interview?.messages?.length]);

  useEffect(() => {
    if (transcriptOpen) transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcriptLog.length, transcriptOpen]);

  // ── Webcam ────────────────────────────────────────────────
  useEffect(() => {
    navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      .then(s => { streamRef.current = s; if (videoRef.current) videoRef.current.srcObject = s; })
      .catch(() => { setCamError(true); setCamOn(false); });
    return () => streamRef.current?.getTracks().forEach(t => t.stop());
  }, []);

  const toggleCam = () => {
    if (camOn) {
      streamRef.current?.getTracks().forEach(t => t.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
      setCamOn(false);
    } else {
      navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        .then(s => { streamRef.current = s; if (videoRef.current) videoRef.current.srcObject = s; setCamOn(true); setCamError(false); })
        .catch(() => setCamError(true));
    }
  };

  // ── Speech recognition ────────────────────────────────────
  const initRecognition = useCallback(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return null;
    const rec = new SR();
    rec.continuous = true; rec.interimResults = true; rec.lang = 'en-US';
    rec.onresult = e => { let s = ''; for (let i = 0; i < e.results.length; i++) s += e.results[i][0].transcript; setTranscript(s); };
    rec.onerror = e => { if (e.error !== 'no-speech') setUserSpeaking(false); };
    rec.onend = () => setUserSpeaking(false);
    return rec;
  }, []);

  // ── Load interview ─────────────────────────────────────────
  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await api.get(`/interviews/${id}`);
        setInterview(data);
        setHintPenalty(data.hintPenalty || 0);
        // Speak the first question (already in messages[0])
        const first = data.messages.find(m => m.role === 'ai');
        if (first) {
          setPhase('ai-speaking'); setAiSpeaking(true);
          if (!muted) speak(first.content, () => { setAiSpeaking(false); setPhase('ready'); });
          else { setAiSpeaking(false); setPhase('ready'); }
        }
      } catch { alert('Interview not found.'); navigate('/dashboard'); }
      finally { setLoading(false); }
    };
    load();
    return () => { stopSpeaking(); clearInterval(timerRef.current); clearInterval(countdownRef.current); };
  }, [id]);

  // ── Auto-scroll chat ──────────────────────────────────────
  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages.length]);

  // ── Elapsed timer ─────────────────────────────────────────
  useEffect(() => {
    if (phase === 'user-turn') {
      setTimer(0);
      timerRef.current = setInterval(() => setTimer(t => t + 1), 1000);
    } else clearInterval(timerRef.current);
    return () => clearInterval(timerRef.current);
  }, [phase]);

  // ── Ready → start ─────────────────────────────────────────
  const startWhenReady = () => {
    setPhase('user-turn');
    setFillerCount(0); setWordCount(0);
    setTranscript(''); setTextInput('');
    setHint(null); setHintUsedThisQ(false);
    if (inputMode === 'speech') {
      const rec = initRecognition();
      if (rec) { recognitionRef.current = rec; rec.start(); setUserSpeaking(true); }
      else setInputMode('text');
    }
  };

  // ── Toggle mic ────────────────────────────────────────────
  const toggleMic = () => {
    if (userSpeaking) { recognitionRef.current?.stop(); setUserSpeaking(false); }
    else {
      if (phaseRef.current !== 'user-turn') return;
      const rec = initRecognition();
      if (!rec) { setInputMode('text'); return; }
      recognitionRef.current = rec; setTranscript(''); rec.start(); setUserSpeaking(true);
    }
  };

  // ── Hint (no AI call) ─────────────────────────────────────
  const fetchHint = async () => {
    if (hintUsedThisQ || hintLoading || phase !== 'user-turn') return;
    setHintLoading(true);
    try {
      const { data } = await api.post(`/interviews/${id}/hint`);
      setHint(data.hint);
      setHintPenalty(data.hintPenalty);
      setHintUsedThisQ(true);
    } catch (err) { console.error('Hint error:', err); }
    finally { setHintLoading(false); }
  };

  // ── Submit answer (zero AI — instant response) ─────────────
  const submitAnswer = async () => {
    const answer = activeAnswer;
    if (!answer || sending || phaseRef.current !== 'user-turn') return;

    clearInterval(countdownRef.current);
    if (userSpeaking) { recognitionRef.current?.stop(); setUserSpeaking(false); }

    setSending(true); setPhase('sending');
    setTranscript(''); setTextInput('');
    setFillerCount(0); setWordCount(0);
    setHint(null); setHintUsedThisQ(false);

    try {
      // ← instant: no AI call, just returns next pre-generated question
      const { data } = await api.post(`/interviews/${id}/chat`, { userMessage: answer });
      setInterview(data.interview);

      setPhase('ai-speaking'); setAiSpeaking(true);

      if (data.shouldEnd) {
        if (!muted) speak(data.reply, () => { setAiSpeaking(false); setTimeout(triggerEnd, 1500); });
        else { setAiSpeaking(false); setTimeout(triggerEnd, 1500); }
      } else {
        if (!muted) speak(data.reply, () => { setAiSpeaking(false); setPhase('ready'); });
        else { setAiSpeaking(false); setPhase('ready'); }
      }
    } catch (err) {
      console.error('Submit error:', err);
      alert('Error submitting answer: ' + (err.response?.data?.error || err.message));
      setPhase('user-turn');
    } finally { setSending(false); }
  };

  const submitAnswerRef = useRef(submitAnswer);
  useEffect(() => { submitAnswerRef.current = submitAnswer; }, [submitAnswer]);

  const handleTextKeyDown = e => {
    if (e.key === 'Enter' && !e.shiftKey && activeAnswer && phase === 'user-turn') { e.preventDefault(); submitAnswer(); }
  };

  // ── End interview ─────────────────────────────────────────
  const triggerEnd = async () => {
    if (ending) return; setEnding(true); stopSpeaking(); clearInterval(countdownRef.current);
    try { await api.post(`/interviews/${id}/end`); navigate(`/feedback/${id}`); }
    catch (err) { alert('Error ending interview: ' + (err.response?.data?.error || err.message)); setEnding(false); }
  };

  const handleEndClick = () => {
    if (!window.confirm('End the interview now? Your feedback report will be generated.')) return;
    triggerEnd();
  };

  const toggleMute = () => setMuted(m => { if (!m) stopSpeaking(); return !m; });

  const clearAnswer = () => {
    if (userSpeaking) { recognitionRef.current?.stop(); setUserSpeaking(false); }
    setTranscript(''); setTextInput(''); setFillerCount(0); setWordCount(0);
  };

  const fmt = s => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  // Derived style helpers
  const confPct = Math.min(100, (wordCount / 40) * 100);
  const confLow = wordCount > 0 && wordCount < 15;
  const confColor = confLow ? 'bg-red-500' : wordCount >= 30 ? 'bg-green-500' : 'bg-yellow-400';
  const cdUrgent = timeLeft <= 30 && phase === 'user-turn';
  const cdColor = timeLeft <= 10 ? 'text-red-400' : timeLeft <= 30 ? 'text-orange-400' : 'text-gray-400';

  if (loading) return (
    <div className="min-h-screen bg-gray-950 flex flex-col items-center justify-center gap-4">
      <Loader2 className="w-12 h-12 text-blue-500 animate-spin" />
      <p className="text-gray-400 text-lg">Loading your interview...</p>
    </div>
  );

  return (
    <div style={{ fontFamily: "'DM Sans', sans-serif" }} className="min-h-screen bg-gray-950 text-white flex flex-col">

      {/* ── Top bar ──────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-white/10 bg-gray-900/80 backdrop-blur-sm">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
          <span className="text-sm font-semibold">{interview?.jobRole} Interview</span>
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize
            ${interview?.difficulty === 'easy' ? 'bg-green-500/20 text-green-400' :
              interview?.difficulty === 'hard' ? 'bg-red-500/20 text-red-400' : 'bg-yellow-500/20 text-yellow-400'}`}>
            {interview?.difficulty}
          </span>
          <span className={`text-xs px-2 py-0.5 rounded-full font-medium capitalize ${personaColor}`}>
            {interview?.persona} mode
          </span>
        </div>

        {/* Progress */}
        <div className="hidden sm:flex items-center gap-3">
          <span className="text-xs text-gray-400">Q {currentIdx + 1} / {totalQuestions}</span>
          <div className="w-32 h-1.5 bg-gray-700 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500 rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
          {hintPenalty > 0 && (
            <span className="text-xs text-orange-400 flex items-center gap-1">
              <Lightbulb className="w-3 h-3" />-{hintPenalty}pt
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button onClick={() => setTranscriptOpen(o => !o)}
            className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition
              ${transcriptOpen ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-400 hover:text-white'}`}>
            {transcriptOpen ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
            Transcript
          </button>
          <button onClick={handleEndClick} disabled={ending}
            className="flex items-center gap-2 bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-400 text-sm font-semibold px-4 py-1.5 rounded-xl transition disabled:opacity-50">
            {ending ? <Loader2 className="w-4 h-4 animate-spin" /> : <StopCircle className="w-4 h-4" />}
            End
          </button>
        </div>
      </div>

      {/* ── Body ─────────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">

        {/* Left panel */}
        <div className="w-72 flex-shrink-0 border-r border-white/10 bg-gray-900 flex flex-col p-4 gap-3">

          {/* AI tile */}
          <div className="relative rounded-2xl overflow-hidden bg-gray-800 aspect-video flex items-center justify-center">
            <div className={`flex flex-col items-center gap-2 transition-transform duration-300 ${aiSpeaking ? 'scale-105' : 'scale-100'}`}>
              <div className={`w-16 h-16 rounded-full flex items-center justify-center text-3xl
                bg-gradient-to-br from-blue-600 to-indigo-700 transition-all duration-300
                ${aiSpeaking ? 'ring-4 ring-blue-500 ring-offset-2 ring-offset-gray-800' : 'ring-2 ring-gray-600'}`}>
                🤖
              </div>
              {aiSpeaking && (
                <div className="flex gap-1 items-end h-4">
                  {[0, 1, 2, 3, 4].map(i => (
                    <div key={i} className="w-1 bg-blue-400 rounded-full animate-bounce"
                      style={{ height: `${8 + (i % 3) * 5}px`, animationDelay: `${i * 0.1}s` }} />
                  ))}
                </div>
              )}
            </div>
            <div className="absolute bottom-2 left-2 bg-black/60 text-xs text-white px-2 py-0.5 rounded-lg">AI Interviewer</div>
            {aiSpeaking && (
              <div className="absolute top-2 right-2 bg-blue-500/80 text-xs text-white px-2 py-0.5 rounded-lg flex items-center gap-1">
                <Volume2 className="w-3 h-3" /> Speaking
              </div>
            )}
          </div>

          {/* Webcam tile */}
          <div className="relative rounded-2xl overflow-hidden bg-gray-800 aspect-video flex items-center justify-center">
            {camOn && !camError
              ? <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover scale-x-[-1]" />
              : <div className="flex flex-col items-center gap-2 text-gray-500">
                <CameraOff className="w-7 h-7" />
                <span className="text-xs">{camError ? 'Camera unavailable' : 'Camera off'}</span>
              </div>}
            {userSpeaking && (
              <div className="absolute top-2 right-2 bg-green-500/80 text-xs text-white px-2 py-0.5 rounded-lg flex items-center gap-1">
                <Mic className="w-3 h-3" /> Recording
              </div>
            )}
            <div className="absolute bottom-2 left-2 bg-black/60 text-xs text-white px-2 py-0.5 rounded-lg">You</div>
          </div>

          {/* Controls */}
          <div className="flex justify-center gap-3">
            <button onClick={toggleMic} disabled={phase !== 'user-turn' || inputMode === 'text'}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all
                ${userSpeaking ? 'bg-green-500 hover:bg-green-600 ring-4 ring-green-400/30'
                  : phase !== 'user-turn' || inputMode === 'text' ? 'bg-gray-700 opacity-40 cursor-not-allowed'
                    : 'bg-gray-700 hover:bg-gray-600'}`}>
              {userSpeaking ? <Mic className="w-4 h-4 text-white" /> : <MicOff className="w-4 h-4 text-gray-300" />}
            </button>
            <button onClick={toggleCam} className="w-10 h-10 rounded-full bg-gray-700 hover:bg-gray-600 flex items-center justify-center transition-all">
              {camOn ? <Camera className="w-4 h-4 text-gray-300" /> : <CameraOff className="w-4 h-4 text-gray-400" />}
            </button>
            <button onClick={toggleMute} className="w-10 h-10 rounded-full bg-gray-700 hover:bg-gray-600 flex items-center justify-center transition-all">
              {muted ? <VolumeX className="w-4 h-4 text-gray-400" /> : <Volume2 className="w-4 h-4 text-gray-300" />}
            </button>
          </div>

          {/* Phase pill */}
          <div className={`text-center text-xs font-medium py-1.5 px-3 rounded-lg
            ${phase === 'ai-speaking' ? 'bg-blue-500/20 text-blue-400' :
              phase === 'ready' ? 'bg-purple-500/20 text-purple-400' :
                phase === 'user-turn' ? 'bg-green-500/20 text-green-400' :
                  'bg-yellow-500/20 text-yellow-400'}`}>
            {phase === 'ai-speaking' ? '🔵 AI is speaking...' :
              phase === 'ready' ? '🟣 Take your time...' :
                phase === 'user-turn' ? `🟢 Your turn — ${fmt(timer)}` :
                  '⏳ Saving your answer...'}
          </div>

          {/* Filler word counter */}
          {phase === 'user-turn' && (
            <div className={`flex items-center justify-between text-xs px-3 py-2 rounded-lg transition-all
              ${fillerCount >= 5 ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                : fillerCount >= 2 ? 'bg-yellow-500/20 text-yellow-400'
                  : 'bg-gray-800 text-gray-500'}`}>
              <span className="flex items-center gap-1.5"><AlertCircle className="w-3 h-3" />Filler words</span>
              <span className="font-bold tabular-nums">{fillerCount}{fillerCount >= 5 && ' ⚠️'}</span>
            </div>
          )}
        </div>

        {/* Center: Chat */}
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">

          {/* Question banner */}
          {currentQuestion && (
            <div className="px-6 py-4 border-b border-white/10 bg-blue-950/30">
              <p className="text-xs text-blue-400 font-semibold mb-1 uppercase tracking-wider">Current Question</p>
              <p className="text-white text-sm leading-relaxed">{currentQuestion}</p>
            </div>
          )}

          {/* Chat history */}
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed
                  ${msg.role === 'user'
                    ? 'bg-blue-600 text-white rounded-br-sm'
                    : 'bg-gray-800 text-gray-100 rounded-bl-sm border border-white/5'}`}>
                  <p className={`text-xs font-semibold mb-1 ${msg.role === 'user' ? 'text-blue-200' : 'text-blue-400'}`}>
                    {msg.role === 'user' ? 'You' : 'AI Interviewer'}
                  </p>
                  {msg.content}
                  <p className="text-xs opacity-50 mt-1 text-right">
                    {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="bg-gray-800 rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-2 border border-white/5">
                  {/* No spinner label — this is now instant */}
                  <div className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
                  <span className="text-sm text-gray-400">Next question loading...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Hint display */}
          {hint && phase === 'user-turn' && (
            <div className="mx-4 mb-2 px-4 py-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-start gap-3">
              <Lightbulb className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-xs font-semibold text-amber-400 mb-0.5">Hint (-{hintPenalty} pt{hintPenalty > 1 ? 's' : ''} total)</p>
                <p className="text-sm text-amber-200 leading-relaxed">{hint}</p>
              </div>
            </div>
          )}

          {/* Ready overlay */}
          {phase === 'ready' && (
            <div className="border-t border-white/10 bg-purple-950/40 backdrop-blur-sm p-6 flex flex-col items-center gap-4">
              <div className="text-center">
                <p className="text-purple-300 font-semibold text-base mb-1">Take your time — no rush 🧠</p>
                <p className="text-gray-400 text-sm">Read the question, gather your thoughts, then press when ready.</p>
              </div>
              <button onClick={startWhenReady}
                className="flex items-center gap-2 bg-purple-600 hover:bg-purple-500 text-white font-semibold px-8 py-3 rounded-2xl transition-all shadow-lg shadow-purple-900/40 active:scale-95">
                <Mic className="w-5 h-5" /> I'm ready — start recording
              </button>
            </div>
          )}

          {/* Input area */}
          {(phase === 'user-turn' || phase === 'sending' || phase === 'ai-speaking') && (
            <div className="border-t border-white/10 bg-gray-900/80 backdrop-blur-sm p-4">

              {/* Countdown + hint button */}
              {phase === 'user-turn' && (
                <div className="mb-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs text-gray-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Time remaining
                    </span>
                    <div className="flex items-center gap-3">
                      <button onClick={fetchHint}
                        disabled={hintUsedThisQ || hintLoading || phase !== 'user-turn'}
                        title={hintUsedThisQ ? 'One hint per question' : 'Get a hint (-1 point)'}
                        className={`flex items-center gap-1 text-xs px-2 py-1 rounded-lg transition
                          ${hintUsedThisQ ? 'text-gray-600 cursor-not-allowed'
                            : 'text-amber-400 hover:bg-amber-500/20 border border-amber-500/30'}`}>
                        {hintLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Lightbulb className="w-3 h-3" />}
                        {hintUsedThisQ ? 'Hint used' : "I'm stuck (-1pt)"}
                      </button>
                      <span className={`text-xs font-bold tabular-nums ${cdColor}`}>
                        {fmt(timeLeft)}{cdUrgent && ' — wrap up!'}
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-1.5 bg-gray-700 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-1000
                      ${timeLeft <= 10 ? 'bg-red-500' : timeLeft <= 30 ? 'bg-orange-400' : 'bg-blue-500'}`}
                      style={{ width: `${(timeLeft / ANSWER_LIMIT) * 100}%` }} />
                  </div>
                </div>
              )}

              {/* Mode toggle + confidence bar */}
              {phase === 'user-turn' && (
                <div className="flex gap-2 mb-3">
                  <button onClick={() => { setInputMode('speech'); setTextInput(''); }}
                    className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition
                      ${inputMode === 'speech' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-400 hover:text-white'}`}>
                    <Mic className="w-3 h-3" /> Voice
                  </button>
                  <button onClick={() => { setInputMode('text'); if (userSpeaking) { recognitionRef.current?.stop(); setUserSpeaking(false); } }}
                    className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg font-medium transition
                      ${inputMode === 'text' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-400 hover:text-white'}`}>
                    ⌨️ Type
                  </button>
                  {(transcript || textInput) && (
                    <div className="flex-1 flex items-center gap-2 ml-2">
                      <div className="flex-1 h-2 bg-gray-700 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full transition-all duration-300 ${confColor}`} style={{ width: `${confPct}%` }} />
                      </div>
                      <span className={`text-xs font-medium tabular-nums whitespace-nowrap
                        ${confLow ? 'text-red-400' : wordCount >= 30 ? 'text-green-400' : 'text-yellow-400'}`}>
                        {wordCount}w{confLow && ' — more detail'}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Voice transcript box */}
              {inputMode === 'speech' && phase === 'user-turn' && (
                <div className="mb-3 min-h-[64px] bg-gray-800 rounded-xl px-4 py-3 border border-white/10 relative">
                  {transcript
                    ? <p className="text-white text-sm leading-relaxed pr-6">{transcript}</p>
                    : <p className="text-gray-500 text-sm">{userSpeaking ? '🎙️ Listening...' : 'Press Speak to start'}</p>}
                  {userSpeaking && (
                    <div className="absolute right-3 top-3 flex gap-0.5 items-end h-4">
                      {[0, 1, 2].map(i => <div key={i} className="w-1 bg-green-400 rounded-full animate-bounce"
                        style={{ height: `${6 + i * 4}px`, animationDelay: `${i * 0.15}s` }} />)}
                    </div>
                  )}
                </div>
              )}

              {phase === 'ai-speaking' && (
                <div className="mb-3 min-h-[48px] bg-gray-800 rounded-xl px-4 py-3 border border-white/10 flex items-center">
                  <p className="text-gray-500 text-sm">Wait for the AI to finish...</p>
                </div>
              )}

              {inputMode === 'text' && phase === 'user-turn' && (
                <div className="mb-3">
                  <textarea value={textInput} onChange={e => setTextInput(e.target.value)}
                    onKeyDown={handleTextKeyDown}
                    placeholder="Type your answer here... (Enter to submit, Shift+Enter for new line)"
                    rows={3}
                    className="w-full bg-gray-800 text-white text-sm rounded-xl px-4 py-3 border border-white/10 placeholder-gray-500 resize-none focus:outline-none focus:border-blue-500/50 transition" />
                </div>
              )}

              {/* Action buttons */}
              <div className="flex gap-3">
                {inputMode === 'speech' && phase === 'user-turn' && (
                  <button onClick={toggleMic}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all
                      ${userSpeaking ? 'bg-green-500 hover:bg-green-600 text-white ring-2 ring-green-400/40'
                        : 'bg-gray-700 hover:bg-gray-600 text-white'}`}>
                    {userSpeaking ? <><MicOff className="w-4 h-4" /> Stop</> : <><Mic className="w-4 h-4" /> Speak</>}
                  </button>
                )}
                {phase === 'user-turn' && (
                  <button onClick={clearAnswer} disabled={!activeAnswer}
                    className="px-4 py-2.5 rounded-xl bg-gray-700 hover:bg-gray-600 text-gray-300 text-sm font-medium transition disabled:opacity-40 disabled:cursor-not-allowed">
                    Clear
                  </button>
                )}
                {phase === 'user-turn' && (
                  <button onClick={submitAnswer} disabled={!canSubmit}
                    className="flex-1 flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl transition-all">
                    <Send className="w-4 h-4" /> Submit Answer
                  </button>
                )}
                {phase === 'sending' && (
                  <div className="flex-1 flex items-center justify-center gap-2 px-6 py-2.5 bg-blue-600/40 text-white/60 text-sm rounded-xl">
                    <Loader2 className="w-4 h-4 animate-spin" /> Saving...
                  </div>
                )}
              </div>

              <p className="text-center text-xs text-gray-600 mt-2">
                {phase === 'user-turn' && (inputMode === 'speech'
                  ? 'Speak → Stop → Submit'
                  : 'Enter to submit · Shift+Enter for new line')}
              </p>
            </div>
          )}
        </div>

        {/* Right: Transcript panel */}
        {transcriptOpen && (
          <div className="w-72 flex-shrink-0 border-l border-white/10 bg-gray-900 flex flex-col">
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-300 uppercase tracking-wider">Live Transcript</span>
              <button onClick={() => setTranscriptOpen(false)} className="text-gray-500 hover:text-white transition">
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
              {transcriptLog.length === 0
                ? <p className="text-xs text-gray-600 text-center mt-4">No messages yet</p>
                : transcriptLog.map((e, i) => (
                  <div key={i} className={`rounded-lg px-3 py-2 text-xs leading-relaxed
                      ${e.role === 'ai' ? 'bg-gray-800 border border-white/5' : 'bg-blue-600/20 border border-blue-500/20'}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className={`font-semibold ${e.role === 'ai' ? 'text-blue-400' : 'text-blue-300'}`}>
                        {e.role === 'ai' ? '🤖 AI' : '👤 You'}
                      </span>
                      <span className="text-gray-600 tabular-nums">{e.time}</span>
                    </div>
                    <p className="text-gray-300">{e.content}</p>
                  </div>
                ))}
              <div ref={transcriptEndRef} />
            </div>
            <div className="px-3 py-2 border-t border-white/10 text-xs text-gray-600 text-center">
              {transcriptLog.length} messages
            </div>
          </div>
        )}
      </div>
    </div>
  );
}