import React from 'react';
import { Bot, User } from 'lucide-react';

/**
 * ChatBubble renders a single message in the interview chat.
 * Props:
 *  - message: { role: 'ai' | 'user', content: String }
 */
export default function ChatBubble({ message }) {
  const isAI = message.role === 'ai';

  return (
    <div className={`flex items-end gap-3 animate-fade-in ${isAI ? 'justify-start' : 'justify-end'}`}>
      {/* Avatar */}
      {isAI && (
        <div className="w-8 h-8 flex-shrink-0 bg-brand-600 rounded-full flex items-center justify-center mb-1">
          <Bot className="w-4 h-4 text-white" />
        </div>
      )}

      {/* Bubble */}
      <div className={`max-w-[75%] px-4 py-3 rounded-2xl text-sm leading-relaxed ${
        isAI
          ? 'bg-brand-600/20 border border-brand-500/20 text-gray-200 rounded-tl-sm'
          : 'bg-white/10 border border-white/10 text-gray-200 rounded-tr-sm'
      }`}>
        <p className={`text-xs font-semibold mb-1 ${isAI ? 'text-brand-400' : 'text-gray-400'}`}>
          {isAI ? 'AI Interviewer' : 'You'}
        </p>
        <p className="whitespace-pre-wrap">{message.content}</p>
        {message.timestamp && (
          <p className="text-xs text-gray-500 mt-1 text-right">
            {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </p>
        )}
      </div>

      {/* User Avatar */}
      {!isAI && (
        <div className="w-8 h-8 flex-shrink-0 bg-gray-600 rounded-full flex items-center justify-center mb-1">
          <User className="w-4 h-4 text-white" />
        </div>
      )}
    </div>
  );
}
