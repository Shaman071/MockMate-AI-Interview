import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
dotenv.config({ path: './.env' });

if (!process.env.GEMINI_API_KEY) {
  console.error('❌ GEMINI_API_KEY is missing from .env');
}

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// Free-tier models ordered by availability.
// gemini-2.5-flash removed — it is in preview and has near-zero free quota.
// gemini-2.0-flash has the best free-tier limits (15 RPM, 1500 RPD).
// gemini-1.5-flash-latest is the stable fallback.
export const MODEL_CHAIN = [
  'gemini-2.0-flash',
  'gemini-1.5-flash-latest',
  'gemini-1.5-pro-latest',
];

export const MODEL_NAME = MODEL_CHAIN[0];
export const model = genAI.getGenerativeModel({ model: MODEL_NAME });
export const getModel = (name = MODEL_NAME) => genAI.getGenerativeModel({ model: name });

/**
 * generateWithFallback(prompt)
 *
 * 503 Service Unavailable (overloaded) → try next model in chain
 * 429 Too Many Requests (quota exceeded) → throw immediately with clear message
 * 404 Not Found (deprecated model)      → try next model in chain
 * 400 Bad Request (bad prompt)          → throw immediately, retrying won't help
 * Any other error                       → throw immediately
 *
 * Returns { text: string, modelUsed: string }
 */
export const generateWithFallback = async (prompt) => {
  let lastError = null;

  for (const modelName of MODEL_CHAIN) {
    try {
      console.log(`🤖 Trying model: ${modelName}`);
      const m = genAI.getGenerativeModel({ model: modelName });
      const result = await m.generateContent(prompt);
      const text = result.response.text();
      if (!text) throw new Error('Empty response from model');
      console.log(`✅ Model responded: ${modelName}`);
      return { text: text.trim(), modelUsed: modelName };
    } catch (err) {
      const msg = err?.message || '';
      const status = msg.match(/\[(\d{3})/)?.[1];

      // 429 = quota exceeded — retrying other models uses same key, same quota
      // Throw immediately with a user-friendly message
      if (status === '429' || msg.includes('quota') || msg.includes('Too Many Requests')) {
        const waitMatch = msg.match(/retry in (\d+)/i);
        const waitSecs = waitMatch ? parseInt(waitMatch[1]) : 60;
        throw Object.assign(
          new Error(`QUOTA_EXCEEDED:${waitSecs}`),
          { isQuotaError: true, waitSeconds: waitSecs }
        );
      }

      // 400 = bad request (malformed prompt) — retrying won't help
      if (status === '400') throw err;

      // 503 or 404 = overloaded / deprecated — try next model
      const isRetryable =
        status === '503' || status === '404' ||
        msg.includes('overloaded') ||
        msg.includes('high demand') ||
        msg.includes('Service Unavailable') ||
        msg.includes('not found for API version');

      if (isRetryable) {
        console.warn(`⚠️  ${modelName} unavailable (${status ?? 'err'}) — trying next model...`);
        lastError = err;
        continue;
      }

      // Unknown error — throw immediately
      throw err;
    }
  }

  throw lastError || new Error('All Gemini models are currently unavailable.');
};