import React, { useState, useEffect } from 'react';
// regenerator-runtime required for react-speech-recognition in some bundlers
import 'regenerator-runtime/runtime';
import SpeechRecognition, { useSpeechRecognition } from 'react-speech-recognition';
import { Mic, MicOff, Send, RotateCcw } from 'lucide-react';

/**
 * VoiceRecorder component:
 * - Uses react-speech-recognition to convert speech to text.
 * - Falls back to a text input if the browser does not support the Web Speech API.
 * - Calls onSubmit(text) when the user submits their answer.
 *
 * Props:
 *   onSubmit: (text: string) => void
 *   disabled: boolean
 */
export default function VoiceRecorder({ onSubmit, disabled }) {
  const [fallbackText, setFallbackText] = useState('');
  const {
    transcript,
    listening,
    resetTranscript,
    browserSupportsSpeechRecognition,
  } = useSpeechRecognition();

  // Stop listening when parent disables the recorder (e.g. while AI is responding)
  useEffect(() => {
    if (disabled && listening) SpeechRecognition.stopListening();
  }, [disabled, listening]);

  const toggleListening = () => {
    if (listening) {
      SpeechRecognition.stopListening();
    } else {
      resetTranscript();
      SpeechRecognition.startListening({ continuous: true, language: 'en-US' });
    }
  };

  const handleSubmit = () => {
    const text = browserSupportsSpeechRecognition ? transcript : fallbackText;
    if (!text || !text.trim()) return;
    onSubmit(text.trim());
    resetTranscript();
    setFallbackText('');
    SpeechRecognition.stopListening();
  };

  // Keyboard shortcut: Enter sends, Shift+Enter adds newline (text fallback only)
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  // --- Fallback: text input ---
  if (!browserSupportsSpeechRecognition) {
    return (
      <div className="flex gap-3 items-end">
        <textarea
          value={fallbackText}
          onChange={(e) => setFallbackText(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder="Your browser doesn't support voice input. Type your answer here..."
          rows={3}
          className="input-field resize-none flex-1 text-sm"
        />
        <button
          onClick={handleSubmit}
          disabled={disabled || !fallbackText.trim()}
          className="btn-primary flex items-center gap-2 py-3"
        >
          <Send className="w-4 h-4" />
          Send
        </button>
      </div>
    );
  }

  const currentText = transcript || '';

  return (
    <div className="space-y-3">
      {/* Transcript display */}
      <div className={`min-h-[80px] p-3 rounded-xl bg-white/5 border ${listening ? 'border-brand-500/60' : 'border-white/10'} text-gray-200 text-sm transition-colors duration-300`}>
        {currentText || (
          <span className="text-gray-500">{listening ? 'Listening... speak now' : 'Press the mic button to start speaking'}</span>
        )}
      </div>

      {/* Controls */}
      <div className="flex items-center gap-3">
        {/* Record button */}
        <button
          onClick={toggleListening}
          disabled={disabled}
          className={`relative flex items-center gap-2 font-semibold px-5 py-2.5 rounded-xl transition-all duration-200 disabled:opacity-50 ${
            listening
              ? 'bg-red-500/20 text-red-400 border border-red-500/40 hover:bg-red-500/30'
              : 'bg-brand-600 text-white hover:bg-brand-700 active:scale-95'
          }`}
        >
          {listening && (
            <span className="absolute inset-0 rounded-xl animate-pulse-ring border-2 border-red-400 opacity-60 pointer-events-none" />
          )}
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          {listening ? 'Stop' : 'Speak'}
        </button>

        {/* Reset */}
        <button
          onClick={resetTranscript}
          disabled={disabled || !currentText}
          className="btn-secondary flex items-center gap-2 py-2.5"
        >
          <RotateCcw className="w-4 h-4" />
          Clear
        </button>

        {/* Submit */}
        <button
          onClick={handleSubmit}
          disabled={disabled || !currentText.trim()}
          className="btn-primary flex items-center gap-2 py-2.5 ml-auto"
        >
          <Send className="w-4 h-4" />
          Submit Answer
        </button>
      </div>
    </div>
  );
}
