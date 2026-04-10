import React from 'react';
import { StopCircle } from 'lucide-react';

/**
 * InterviewControls:
 * A minimal bottom control bar inside the InterviewRoom.
 * Currently exposes the "End Interview" button as a secondary action
 * (a more prominent one is in the header).
 *
 * Props:
 *   onEnd: () => void
 *   disabled: boolean
 */
export default function InterviewControls({ onEnd, disabled }) {
  return (
    <div className="flex items-center justify-center mt-2">
      <p className="text-gray-500 text-xs text-center">
        Speak your answer clearly. The AI will ask follow-up questions if your answer is short or unclear.
      </p>
    </div>
  );
}
