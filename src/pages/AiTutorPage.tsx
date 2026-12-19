import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  FileQuestion,
  HelpCircle,
  ListOrdered,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStudy } from '../context/StudyContext';
import type { TutorMessage, TutorMode } from '../types/study';
import { ConfirmDialog, PageHeading, Surface } from '../components/ui/Primitives';

interface AiStatusResponse {
  configured: boolean;
  model: string | null;
  provider: string;
  note: string;
}

const TUTOR_MODES: {
  id: TutorMode;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  placeholder: string;
  quickPrompts: string[];
}[] = [
  {
    id: 'concept',
    label: 'Concept Explanation',
    description: 'Core intuition, laws, formulas, and one clear example.',
    icon: BookOpen,
    placeholder: 'Ask for an explanation of any concept...',
    quickPrompts: [
      'Explain Gauss Law intuitively with one example',
      'What makes definite integrals symmetric around a+b-x?',
    ],
  },
  {
    id: 'step-by-step',
    label: 'Step-by-Step Help',
    description: 'Numbered derivations and guided problem solving.',
    icon: ListOrdered,
    placeholder: 'Paste a problem to solve step by step...',
    quickPrompts: [
      'Derive the lens maker formula step by step',
      'Solve d/dx (x³ ln x) showing every rule clearly',
    ],
  },
  {
    id: 'doubt',
    label: 'Doubt Resolution',
    description: 'Spot misconceptions and clarify tricky comparisons.',
    icon: HelpCircle,
    placeholder: 'Describe what feels confusing or contradictory...',
    quickPrompts: [
      'Why does first-order half-life ignore initial concentration?',
      'When do I confuse BFS and DFS shortest-path guarantees?',
    ],
  },
  {
    id: 'summary',
    label: 'Revision Summary',
    description: 'Compact exam-ready formula and rapid recall sheets.',
    icon: Sparkles,
    placeholder: 'Enter a chapter or topic to summarize...',
    quickPrompts: [
      'Create a rapid revision sheet for Chemical Kinetics',
      'Summarize Kirchhoff rules and common numerical traps',
    ],
  },
  {
    id: 'practice',
    label: 'Practice Questions',
    description: 'Generates targeted MCQ, short, and long questions.',
    icon: FileQuestion,
    placeholder: 'Specify a topic to generate practice questions...',
    quickPrompts: [
      'Generate 3 practice questions on Current Electricity',
      'Create mixed questions on Graph BFS and DFS traversal',
    ],
  },
];

function SafeMarkdown({ content }: { content: string }) {
  const blocks = content.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed">
      {blocks.map((block, bi) => {
        const lines = block.split('\n');
        const isList = lines.every((l) => /^(\s*[-*•]|\s*\d+\.)\s+/.test(l));
        if (isList) {
          return (
            <ul key={bi} className="list-disc space-y-1 pl-5">
              {lines.map((line, li) => (
                <li key={li}>{renderInline(line.replace(/^(\s*[-*•]|\s*\d+\.)\s+/, ''))}</li>
              ))}
            </ul>
          );
        }
        return (
          <div key={bi} className="space-y-1">
            {lines.map((line, li) => {
              const heading = line.match(/^#{1,3}\s+(.*)$/);
              if (heading) {
                return (
                  <h4 key={li} className="pt-1 text-sm font-semibold text-slate-900 dark:text-white">
                    {heading[1]}
                  </h4>
                );
              }
              return <p key={li}>{renderInline(line)}</p>;
            })}
          </div>
        );
      })}
    </div>
  );
}

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-blue-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function AiTutorPage() {
  const { user } = useAuth();
  const { data, appendTutorMessages, clearTutorHistory } = useStudy();
  const [mode, setMode] = useState<TutorMode>('concept');
  const [subjectId, setSubjectId] = useState<string>(data.subjects[0]?.id ?? '');
  const [chapterTitle, setChapterTitle] = useState<string>('');
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [status, setStatus] = useState<AiStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (data.subjects.length > 0 && !data.subjects.some((s) => s.id === subjectId)) {
      setSubjectId(data.subjects[0].id);
      setChapterTitle('');
    }
  }, [data.subjects, subjectId]);

  const selectedSubject = useMemo(
    () => data.subjects.find((s) => s.id === subjectId) ?? data.subjects[0],
    [data.subjects, subjectId],
  );
  const activeMode = TUTOR_MODES.find((m) => m.id === mode) ?? TUTOR_MODES[0];

  useEffect(() => {
    let active = true;
    fetch('/api/ai/status')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Status check failed'))))
      .then((json: AiStatusResponse) => {
        if (active) setStatus(json);
      })
      .catch(() => {
        if (active) {
          setStatus({
            configured: false,
            model: null,
            provider: 'Server-side AI proxy',
            note: 'Could not reach the backend AI status endpoint.',
          });
        }
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [data.tutorHistory.length, loading]);

  const sendPrompt = async (customText?: string) => {
    const text = (customText ?? prompt).trim();
    if (!text) {
      setFormError('Enter a question, concept, or problem first.');
      return;
    }
    setFormError('');
    setPrompt('');

    const userMsg: TutorMessage = {
      id: `tm-${Date.now()}-u`,
      role: 'user',
      mode,
      content: text,
      timestamp: new Date().toISOString(),
      subjectName: selectedSubject?.name ?? 'General',
      chapterTitle: chapterTitle || undefined,
    };

    appendTutorMessages([userMsg]);
    setLoading(true);

    try {
      if (!user) {
        setFormError('Your session expired. Please sign in again to use AI Tutor.');
        return;
      }
      const idToken = await user.getIdToken();
      const response = await fetch('/api/ai/tutor', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          prompt: text,
          mode,
          subject: selectedSubject?.name ?? 'General Academics',
          chapter: chapterTitle,
          grade: data.profile.grade,
          board: data.profile.board,
          history: data.tutorHistory
            .filter((m) => m.role === 'user' || m.role === 'assistant')
            .slice(-6)
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const payload = (await response.json()) as {
        reply?: string;
        model?: string;
        error?: string;
        code?: string;
      };

      if (!response.ok || !payload.reply) {
        const fallbackMsg =
          response.status === 401
            ? 'Your student session could not be verified. Please sign out and sign in again.'
            : response.status === 403
              ? 'Please verify your student email address before using AI Tutor.'
              : response.status === 429
                ? 'Rate limit reached. Please wait briefly before sending another message.'
                : 'Unable to get a response from the AI Tutor service. Please try again.';
        appendTutorMessages([
          {
            id: `tm-${Date.now()}-e`,
            role: 'error',
            mode,
            content: payload.error ?? fallbackMsg,
            timestamp: new Date().toISOString(),
            subjectName: selectedSubject?.name ?? 'General',
          },
        ]);
        return;
      }

      appendTutorMessages([
        {
          id: `tm-${Date.now()}-a`,
          role: 'assistant',
          mode,
          content: payload.reply,
          timestamp: new Date().toISOString(),
          subjectName: selectedSubject?.name ?? 'General',
          chapterTitle: chapterTitle || undefined,
          model: payload.model,
        },
      ]);
    } catch {
      appendTutorMessages([
        {
          id: `tm-${Date.now()}-e`,
          role: 'error',
          mode,
          content:
            'Network error reaching the server AI Tutor endpoint. Verify the server is running and try again.',
          timestamp: new Date().toISOString(),
          subjectName: selectedSubject?.name ?? 'General',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeading
        title="AI Tutor"
        subtitle="Server-routed academic tutoring for concept clarity, step-by-step solutions, doubts, summaries, and practice generation."
        action={
          data.tutorHistory.length > 0 ? (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Session
            </button>
          ) : undefined
        }
      />

      {/* Honest integration status notice */}
      {!statusLoading && status && !status.configured && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3.5 text-sm text-amber-800 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <div>
            <p className="font-semibold">Live AI service not configured</p>
            <p className="mt-0.5 text-xs opacity-90">{status.note}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Mode selector & academic context */}
        <div className="space-y-4 lg:col-span-4">
          <Surface className="p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Tutoring Mode
            </h2>
            <div className="mt-3 space-y-1.5">
              {TUTOR_MODES.map((m) => {
                const Icon = m.icon;
                const active = m.id === mode;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                      active
                        ? 'bg-violet-500/12 text-violet-700 ring-1 ring-violet-500/40 dark:text-violet-200'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{m.label}</p>
                      <p className="text-xs opacity-80">{m.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </Surface>

          <Surface className="space-y-4 p-5">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Curriculum Context
            </h2>
            <div>
              <label htmlFor="tutor-subject" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Subject
              </label>
              <select
                id="tutor-subject"
                value={selectedSubject?.id ?? ''}
                onChange={(e) => {
                  setSubjectId(e.target.value);
                  setChapterTitle('');
                }}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
              >
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tutor-chapter" className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">
                Chapter (Optional)
              </label>
              <select
                id="tutor-chapter"
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
              >
                <option value="">All chapters</option>
                {(selectedSubject?.chapters ?? []).map((c) => (
                  <option key={c.id} value={c.title}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Backend: {statusLoading ? 'Checking...' : status?.configured ? 'Connected server proxy' : 'Awaiting server configuration'}
            </p>
          </Surface>
        </div>

        {/* Right: Chat workspace */}
        <Surface className="flex min-h-[540px] flex-col overflow-hidden lg:col-span-8">
          <div className="flex-1 space-y-4 overflow-y-auto p-6">
            {data.tutorHistory.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-8 text-center">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-violet-500/15 text-violet-600 dark:text-violet-300">
                  <Sparkles className="h-6 w-6" />
                </div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {activeMode.label}
                </h3>
                <p className="mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">
                  {activeMode.description} Responses are requested directly through the server-side API route with no keys stored in the browser.
                </p>
                <div className="mt-6 flex w-full max-w-lg flex-col gap-2">
                  {activeMode.quickPrompts.map((qp) => (
                    <button
                      key={qp}
                      type="button"
                      onClick={() => sendPrompt(qp)}
                      className="rounded-lg border border-slate-200 px-4 py-2.5 text-left text-sm text-slate-700 transition-colors hover:border-[#3B82F6]/60 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-[#152242]/60"
                    >
                      {qp}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              data.tutorHistory.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-4 py-3 ${
                      msg.role === 'user'
                        ? 'bg-[#3B82F6] text-white'
                        : msg.role === 'error'
                          ? 'border border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                          : 'border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-[#0B1224] dark:text-slate-200'
                    }`}
                  >
                    <p
                      className={`mb-1.5 text-[11px] font-medium ${
                        msg.role === 'user' ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {msg.role === 'user'
                        ? `You · ${msg.subjectName}`
                        : msg.role === 'error'
                          ? 'Request Error'
                          : `STUDY X Tutor · ${TUTOR_MODES.find((m) => m.id === msg.mode)?.label ?? msg.mode}`}
                    </p>
                    {msg.role === 'assistant' ? (
                      <SafeMarkdown content={msg.content} />
                    ) : (
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    )}
                  </div>
                </div>
              ))
            )}
            {loading && (
              <div className="flex justify-start">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500 dark:border-slate-800 dark:bg-[#0B1224] dark:text-slate-400">
                  Generating response from server...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt();
            }}
            className="border-t border-slate-200 p-4 dark:border-slate-800/80"
          >
            <div className="flex gap-2.5">
              <textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendPrompt();
                  }
                }}
                placeholder={activeMode.placeholder}
                aria-label="Ask AI Tutor"
                className="flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#3B82F6] focus:outline-none dark:border-slate-700 dark:bg-[#0B1224] dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-auto items-center justify-center gap-1.5 rounded-lg bg-[#3B82F6] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2563EB] disabled:opacity-50"
                aria-label="Send message to AI Tutor"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
            {formError && (
              <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">{formError}</p>
            )}
          </form>
        </Surface>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear AI Tutor conversation?"
        description="This permanently removes your saved tutor messages from Cloud Firestore."
        confirmLabel="Clear History"
        destructive
        onConfirm={() => {
          clearTutorHistory();
          setConfirmClearOpen(false);
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
