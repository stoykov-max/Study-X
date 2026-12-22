import { GoogleGenAI } from '@google/genai';
import type { TutorMode } from '../authAndRateLimit.ts';
import type { TutorProvider } from './types.ts';

// Extracted from server.ts with no behavior change: same env var, same guard against the
// placeholder value, same User-Agent header, same model, same prompt assembly, same store:false.

const MODE_INSTRUCTIONS: Record<TutorMode, string> = {
  concept:
    'Provide a crystal-clear concept explanation structured with: Core Principle, Intuition, Key Formula/Rules, and one worked example. Keep it concise, accurate, and tailored to the student level.',
  'step-by-step':
    'Solve or break down the academic query step by step with numbered reasoning steps, explicit intermediate equations or logic, and a clear Final Answer or Takeaway.',
  doubt:
    'Directly address the student misconception or doubt. Clarify why the confusion occurs, contrast the incorrect vs correct reasoning, and verify understanding with one quick check question.',
  summary:
    'Generate a crisp revision summary sheet with: Essential Definitions, Core Laws/Formulas, Common Exam Pitfalls, and a 3-point rapid recall checklist.',
  practice:
    'Generate 3 targeted practice questions (1 MCQ with options A–D, 1 short-answer, 1 analytical/long-answer) with brief marking hints and answers in a clearly separated Answer Key section at the end.',
};

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export const geminiProvider: TutorProvider = {
  isConfigured: () => Boolean(getClient()),
  generate: async ({ prompt, mode, subject, chapter, grade, board, history }) => {
    const client = getClient();
    if (!client) return null;
    const systemInstruction = [
      'You are the STUDY X Academic Tutor, a rigorous, clear, encouraging educator for students across Classes 1–12 and competitive exams.',
      `Student context: ${grade} · ${board} · Subject: ${subject}${chapter ? ` · Chapter: ${chapter}` : ''}.`,
      MODE_INSTRUCTIONS[mode],
      'Use clean Markdown with short headings, bullet points, and clear plain-text or Unicode math notation. Never fabricate citations or claim external actions.',
    ].join('\n');
    const conversationContext = history.length > 0
      ? `Previous context:\n${history.map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`).join('\n')}\n\nCurrent student request:\n${prompt}`
      : prompt;
    const interaction = await client.interactions.create({
      model: 'gemini-helium',
      input: conversationContext,
      system_instruction: systemInstruction,
      store: false,
    });
    return interaction.output_text?.trim() ?? null;
  },
};
