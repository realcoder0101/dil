import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Timer,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  scoreToToeflBand,
  TOEFL_2026_STARTER_QUESTIONS,
  TOEFL_2026_TASK_CATALOG,
  toeflBandToCefr,
} from '../data/toefl2026Data';
import { getT } from '../i18n/translations';
import {
  AppLanguage,
  CEFR_LEVELS,
  CEFRLevel,
  CefrExamAttempt,
  CefrExamPaper,
  CefrExamSectionSkill,
  MistakeRecord,
  Toefl2026TaskType,
  ToeflAttemptRecord,
  ToeflSectionSkill,
  ToeflTaskQuestion,
  TopicStatRecord,
} from '../types';
import { apiPostJson } from '../utils/aiFetch';
import { speakEnglish } from '../utils/speech';

interface ExamsStudioProps {
  lang: AppLanguage;
  meaningLang?: AppLanguage;
  papers: CefrExamPaper[];
  attempts: CefrExamAttempt[];
  toeflAttempts?: ToeflAttemptRecord[];
  isOnline: boolean;
  canUseAi?: boolean;
  onAddPaper: (paper: CefrExamPaper) => void;
  onRecordAttempt: (attempt: CefrExamAttempt) => void;
  onRecordToeflAttempt?: (attempt: ToeflAttemptRecord) => void;
  onRecordTopicResult: (
    topicKey: string,
    topicName: string,
    category: TopicStatRecord['category'],
    correct: number,
    total: number
  ) => void;
  onRecordMistakes?: (mistakes: MistakeRecord[]) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function estimateRecommendedCefr(scorePct: number): CEFRLevel {
  if (scorePct >= 90) return 'C2';
  if (scorePct >= 78) return 'C1';
  if (scorePct >= 65) return 'B2';
  if (scorePct >= 50) return 'B1';
  if (scorePct >= 35) return 'A2';
  return 'A1';
}

function normalizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function scoreOpenResponsePct(
  question: ToeflTaskQuestion,
  userResponse: string
): number {
  const clean = userResponse.trim();
  if (!clean) return 0;
  const userTokens = normalizeWords(clean);

  if (question.taskType === 'build_sentence' || question.taskType === 'listen_repeat') {
    const expectedTokens = normalizeWords(question.expectedText || '');
    if (!expectedTokens.length) return userTokens.length >= 4 ? 75 : 40;
    const expectedSet = new Set(expectedTokens);
    const matched = userTokens.filter((tok) => expectedSet.has(tok)).length;
    const coverage = matched / expectedTokens.length;
    const exactMatch =
      normalizeWords(clean).join(' ') === expectedTokens.join(' ');
    if (exactMatch) return 100;
    return Math.min(95, Math.max(15, Math.round(coverage * 90)));
  }

  // write_email, academic_discussion, take_interview
  const wc = userTokens.length;
  const uniqueRatio = wc > 0 ? new Set(userTokens).size / wc : 0;
  const hasConnectors =
    /\b(because|however|therefore|moreover|first|finally|although|despite|for example|in addition|since)\b/i.test(
      clean
    );
  const sentenceCount = clean.split(/[.!?]+/).filter((s) => s.trim().length > 3).length;

  let score = 28;
  if (wc >= 20) score += 22;
  if (wc >= 40) score += 18;
  if (wc >= 65) score += 10;
  if (uniqueRatio >= 0.55) score += 8;
  if (hasConnectors) score += 8;
  if (sentenceCount >= 2) score += 6;
  return Math.min(100, Math.max(20, score));
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const ExamsStudio: React.FC<ExamsStudioProps> = ({
  lang,
  meaningLang,
  papers,
  attempts,
  toeflAttempts = [],
  isOnline,
  canUseAi,
  onAddPaper,
  onRecordAttempt,
  onRecordToeflAttempt,
  onRecordTopicResult,
  onRecordMistakes,
}) => {
  const t = getT(lang);
  const effectiveLang = meaningLang ?? lang;
  const L = (tk: string, ru: string, en: string) =>
    lang === 'ru' ? ru : lang === 'en' ? en : tk;

  const [examSuite, setExamSuite] = useState<'toefl2026' | 'cefr'>('toefl2026');

  // --- CEFR State ---
  const [selectedPaperId, setSelectedPaperId] = useState<string>(
    () => papers[0]?.id ?? ''
  );
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submittedAttempt, setSubmittedAttempt] = useState<CefrExamAttempt | null>(null);
  const [genLevel, setGenLevel] = useState<CEFRLevel | 'PLACEMENT'>('B2');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  // --- TOEFL 2026 State ---
  const [toeflMode, setToeflMode] = useState<'practice' | 'simulator'>('practice');
  const [selectedTaskType, setSelectedTaskType] = useState<Toefl2026TaskType>('complete_words');
  const [customToeflItems, setCustomToeflItems] = useState<ToeflTaskQuestion[]>([]);
  const [practiceMcAnswers, setPracticeMcAnswers] = useState<Record<string, number>>({});
  const [practiceTextAnswers, setPracticeTextAnswers] = useState<Record<string, string>>({});
  const [practiceCheckedIds, setPracticeCheckedIds] = useState<Record<string, boolean>>({});
  const [isGeneratingToefl, setIsGeneratingToefl] = useState(false);
  const [toeflGenError, setToeflGenError] = useState<string | null>(null);

  // Full Timed Simulator State
  const [simActive, setSimActive] = useState(false);
  const [simRemainingSec, setSimRemainingSec] = useState(18 * 60);
  const [simMcAnswers, setSimMcAnswers] = useState<Record<string, number>>({});
  const [simTextAnswers, setSimTextAnswers] = useState<Record<string, string>>({});
  const [simResult, setSimResult] = useState<ToeflAttemptRecord | null>(null);
  const [simSectionBreakdown, setSimSectionBreakdown] = useState<
    Record<ToeflSectionSkill, number> | null
  >(null);
  const [listeningQuestionId, setListeningQuestionId] = useState<string | null>(null);

  const allToeflPool = useMemo(
    () => [...customToeflItems, ...TOEFL_2026_STARTER_QUESTIONS],
    [customToeflItems]
  );

  const activeTaskMeta = useMemo(
    () =>
      TOEFL_2026_TASK_CATALOG.find((item) => item.type === selectedTaskType) ??
      TOEFL_2026_TASK_CATALOG[0],
    [selectedTaskType]
  );

  const activePracticeQuestions = useMemo(
    () => allToeflPool.filter((q) => q.taskType === selectedTaskType),
    [allToeflPool, selectedTaskType]
  );

  const simulatorQuestions = useMemo(() => {
    const pick = (sec: ToeflSectionSkill, maxCount: number) =>
      allToeflPool.filter((q) => q.section === sec).slice(0, maxCount);
    return [
      ...pick('reading', 3),
      ...pick('listening', 3),
      ...pick('writing', 2),
      ...pick('speaking', 2),
    ];
  }, [allToeflPool]);

  // Countdown tick during timed simulator
  useEffect(() => {
    if (!simActive || simResult) return;
    const id = window.setInterval(() => {
      setSimRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [simActive, simResult]);

  // Auto-submit when countdown hits 0
  useEffect(() => {
    if (simActive && !simResult && simRemainingSec === 0) {
      handleSubmitSimulator();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [simRemainingSec, simActive, simResult]);

  const activePaper = useMemo(() => {
    return papers.find((p) => p.id === selectedPaperId) || papers[0] || null;
  }, [papers, selectedPaperId]);

  const handleSelectPaper = (id: string) => {
    setSelectedPaperId(id);
    setAnswers({});
    setSubmittedAttempt(null);
  };

  const handleSubmitExam = () => {
    if (!activePaper) return;
    const breakdown: Record<CefrExamSectionSkill, { correct: number; total: number }> = {
      vocab: { correct: 0, total: 0 },
      grammar: { correct: 0, total: 0 },
      reading: { correct: 0, total: 0 },
      listening: { correct: 0, total: 0 },
    };

    let totalCorrect = 0;
    for (const q of activePaper.questions) {
      const slot = breakdown[q.skill] || breakdown.grammar;
      slot.total += 1;
      if (answers[q.id] === q.correctIndex) {
        slot.correct += 1;
        totalCorrect += 1;
      }
    }

    const total = Math.max(1, activePaper.questions.length);
    const scorePct = Math.round((totalCorrect / total) * 100);
    const passed = scorePct >= activePaper.passPct;

    const attempt: CefrExamAttempt = {
      id: `ce-att-${Date.now()}`,
      examId: activePaper.id,
      examTitle: activePaper.title,
      targetLevel: activePaper.targetLevel,
      scorePct,
      passed,
      recommendedLevel:
        activePaper.targetLevel === 'PLACEMENT'
          ? estimateRecommendedCefr(scorePct)
          : undefined,
      breakdown,
      timestamp: Date.now(),
    };

    setSubmittedAttempt(attempt);
    onRecordAttempt(attempt);
    onRecordTopicResult(
      `cefr-${activePaper.targetLevel}`,
      `CEFR Exam (${activePaper.targetLevel})`,
      'exams',
      totalCorrect,
      total
    );

    if (onRecordMistakes) {
      const now = Date.now();
      const wrongItems: MistakeRecord[] = activePaper.questions
        .filter((q) => answers[q.id] !== q.correctIndex)
        .map((q, idx) => ({
          id: `m-exam-${now}-${idx}-${q.id}`,
          skill: 'exams',
          topic: `${activePaper.title} · ${q.skill.toUpperCase()}`,
          itemPrompt: q.prompt,
          userAnswer:
            answers[q.id] !== undefined ? q.options[answers[q.id]] || '—' : '—',
          expectedAnswer: q.options[q.correctIndex] || '',
          explanation:
            effectiveLang === 'ru'
              ? q.explanationRu || q.explanationTk
              : effectiveLang === 'en'
              ? q.explanationEn || q.explanationTk
              : q.explanationTk,
          timestamp: now,
        }));
      if (wrongItems.length > 0) onRecordMistakes(wrongItems);
    }
  };

  const handleGenerateExam = async () => {
    setGenError(null);
    setIsGenerating(true);
    try {
      const res = await apiPostJson('/api/exams/generate', {
        targetLevel: genLevel,
        uiLang: lang,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(String(data?.error || 'Error'));
      if (data.paper) {
        onAddPaper(data.paper as CefrExamPaper);
        handleSelectPaper(data.paper.id);
      }
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateToeflTasks = async () => {
    setToeflGenError(null);
    setIsGeneratingToefl(true);
    try {
      const res = await apiPostJson('/api/toefl/generate', {
        section: activeTaskMeta.section,
        taskType: activeTaskMeta.type,
        uiLang: lang,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(String(data?.error || 'TOEFL generate error'));
      if (Array.isArray(data.items) && data.items.length > 0) {
        setCustomToeflItems((prev) => [...(data.items as ToeflTaskQuestion[]), ...prev]);
      }
    } catch (err) {
      setToeflGenError(err instanceof Error ? err.message : 'TOEFL generate error');
    } finally {
      setIsGeneratingToefl(false);
    }
  };

  const handleStartSpeechInput = (questionId: string, isSimulator: boolean) => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) return;

    const rec = new Rec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListeningQuestionId(questionId);
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        if (isSimulator) {
          setSimTextAnswers((prev) => ({
            ...prev,
            [questionId]: prev[questionId]
              ? `${prev[questionId]} ${transcript}`
              : transcript,
          }));
        } else {
          setPracticeTextAnswers((prev) => ({
            ...prev,
            [questionId]: prev[questionId]
              ? `${prev[questionId]} ${transcript}`
              : transcript,
          }));
        }
      }
    };
    rec.onerror = () => setListeningQuestionId(null);
    rec.onend = () => setListeningQuestionId(null);
    rec.start();
  };

  const handleCheckPracticeQuestion = (q: ToeflTaskQuestion) => {
    setPracticeCheckedIds((prev) => ({ ...prev, [q.id]: true }));

    let isCorrect = false;
    let pct = 0;
    let userAns = '';

    if (q.options && q.options.length > 0 && typeof q.correctIndex === 'number') {
      const picked = practiceMcAnswers[q.id];
      isCorrect = picked === q.correctIndex;
      pct = isCorrect ? 100 : 0;
      userAns = picked !== undefined ? q.options[picked] || '—' : '—';
    } else {
      userAns = practiceTextAnswers[q.id] || '';
      pct = scoreOpenResponsePct(q, userAns);
      isCorrect = pct >= 70;
    }

    const cat: TopicStatRecord['category'] =
      q.section === 'speaking'
        ? 'speaking'
        : q.section === 'writing'
        ? 'writing'
        : q.section === 'listening'
        ? 'listening'
        : 'exams';

    onRecordTopicResult(
      `toefl2026-${q.taskType}`,
      `TOEFL 2026 · ${q.title}`,
      cat,
      isCorrect ? 1 : 0,
      1
    );

    if (!isCorrect && onRecordMistakes) {
      const exp =
        effectiveLang === 'ru'
          ? q.explanationRu
          : effectiveLang === 'en'
          ? q.explanationEn
          : q.explanationTk;
      onRecordMistakes([
        {
          id: `m-t26-${Date.now()}-${q.id}`,
          skill: q.section === 'speaking' ? 'speaking' : q.section === 'writing' ? 'writing' : q.section === 'listening' ? 'listening' : 'exams',
          topic: `TOEFL 2026 · ${q.taskType}`,
          itemPrompt: q.prompt,
          userAnswer: userAns || '—',
          expectedAnswer:
            q.options && typeof q.correctIndex === 'number'
              ? q.options[q.correctIndex] || ''
              : q.expectedText || '',
          explanation: exp,
          timestamp: Date.now(),
        },
      ]);
    }
  };

  const handleStartSimulator = () => {
    setSimMcAnswers({});
    setSimTextAnswers({});
    setSimResult(null);
    setSimSectionBreakdown(null);
    setSimRemainingSec(18 * 60);
    setSimActive(true);
  };

  const handleSubmitSimulator = () => {
    const sections: ToeflSectionSkill[] = ['reading', 'listening', 'writing', 'speaking'];
    const secPcts: Record<ToeflSectionSkill, number> = {
      reading: 0,
      listening: 0,
      writing: 0,
      speaking: 0,
    };
    const secBands: Record<ToeflSectionSkill, number> = {
      reading: 1.0,
      listening: 1.0,
      writing: 1.0,
      speaking: 1.0,
    };

    const mistakesToLog: MistakeRecord[] = [];
    const now = Date.now();

    for (const sec of sections) {
      const qs = simulatorQuestions.filter((q) => q.section === sec);
      if (!qs.length) {
        secPcts[sec] = 50;
        secBands[sec] = scoreToToeflBand(50);
        continue;
      }

      let sumPct = 0;
      for (const q of qs) {
        if (q.options && q.options.length > 0 && typeof q.correctIndex === 'number') {
          const picked = simMcAnswers[q.id];
          const ok = picked === q.correctIndex;
          sumPct += ok ? 100 : 0;
          if (!ok) {
            mistakesToLog.push({
              id: `m-t26sim-${now}-${q.id}`,
              skill: sec === 'listening' ? 'listening' : 'exams',
              topic: `TOEFL 2026 Sim · ${sec.toUpperCase()}`,
              itemPrompt: q.prompt,
              userAnswer: picked !== undefined ? q.options[picked] || '—' : '—',
              expectedAnswer: q.options[q.correctIndex] || '',
              explanation:
                effectiveLang === 'ru'
                  ? q.explanationRu
                  : effectiveLang === 'en'
                  ? q.explanationEn
                  : q.explanationTk,
              timestamp: now,
            });
          }
        } else {
          const userAns = simTextAnswers[q.id] || '';
          const pct = scoreOpenResponsePct(q, userAns);
          sumPct += pct;
          if (pct < 65) {
            mistakesToLog.push({
              id: `m-t26sim-${now}-${q.id}`,
              skill: sec === 'speaking' ? 'speaking' : 'writing',
              topic: `TOEFL 2026 Sim · ${sec.toUpperCase()}`,
              itemPrompt: q.prompt,
              userAnswer: userAns || '—',
              expectedAnswer: q.expectedText || '',
              explanation:
                effectiveLang === 'ru'
                  ? q.explanationRu
                  : effectiveLang === 'en'
                  ? q.explanationEn
                  : q.explanationTk,
              timestamp: now,
            });
          }
        }
      }
      const avgPct = Math.round(sumPct / qs.length);
      secPcts[sec] = avgPct;
      secBands[sec] = scoreToToeflBand(avgPct);

      onRecordTopicResult(
        `toefl2026-sim-${sec}`,
        `TOEFL 2026 (${sec.toUpperCase()})`,
        sec === 'listening'
          ? 'listening'
          : sec === 'speaking'
          ? 'speaking'
          : sec === 'writing'
          ? 'writing'
          : 'exams',
        Math.round((avgPct / 100) * qs.length),
        qs.length
      );
    }

    const overallRaw =
      (secBands.reading + secBands.listening + secBands.writing + secBands.speaking) / 4;
    const overallBand = Math.round(overallRaw * 2) / 2;
    const cefrEquivalent = toeflBandToCefr(overallBand);
    const durationSec = Math.max(10, 18 * 60 - simRemainingSec);

    const record: ToeflAttemptRecord = {
      id: `toefl-${now}`,
      mode: 'full_mock',
      overallBand,
      cefrEquivalent,
      sectionBands: secBands,
      durationSec,
      isEstimated: true,
      timestamp: now,
    };

    setSimSectionBreakdown(secPcts);
    setSimResult(record);
    setSimActive(false);
    if (onRecordToeflAttempt) onRecordToeflAttempt(record);
    if (mistakesToLog.length > 0 && onRecordMistakes) {
      onRecordMistakes(mistakesToLog);
    }
  };

  const previousMock = toeflAttempts[0];
  const scoreDelta =
    simResult && toeflAttempts[1]
      ? Number((simResult.overallBand - toeflAttempts[1].overallBand).toFixed(1))
      : null;

  const sectionLabel = (s: ToeflSectionSkill) => {
    if (s === 'reading') return L('Okamak', 'Чтение', 'Reading');
    if (s === 'listening') return L('Diňlemek', 'Аудирование', 'Listening');
    if (s === 'writing') return L('Ýazuw', 'Письмо', 'Writing');
    return L('Geplemek', 'Говорение', 'Speaking');
  };

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      {/* Header & Suite Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {examSuite === 'toefl2026'
              ? L(
                  'TOEFL iBT 2026 Taýýarlyk we Synag',
                  'Тренажёр и симулятор TOEFL iBT 2026',
                  'TOEFL iBT 2026 Hub & Simulator'
                )
              : t.exams.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {examSuite === 'toefl2026'
              ? L(
                  '1.0–6.0 täze şkala · 12 resmi format görnüşi · wagtly doly simulýator',
                  'Шкала 1.0–6.0 (шаг 0.5) · все 12 типов заданий · симулятор на время',
                  '1.0–6.0 Band Scale (0.5 step) · All 12 task types · Full Timed Simulator'
                )
              : t.exams.subtitle}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-1 dark:border-slate-700 dark:bg-[#131924]">
          <button
            type="button"
            onClick={() => setExamSuite('toefl2026')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              examSuite === 'toefl2026'
                ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            TOEFL 2026 (1–6)
          </button>
          <button
            type="button"
            onClick={() => setExamSuite('cefr')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              examSuite === 'cefr'
                ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            CEFR (A1–C2)
          </button>
        </div>
      </div>

      {/* ==================== TOEFL 2026 SUITE ==================== */}
      {examSuite === 'toefl2026' && (
        <div className="space-y-6">
          {/* Mandatory Estimated Score Compliance Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
            <span>
              <strong>
                {L(
                  'Çaklama bal (Estimated Score) — resmi ETS baly däldir.',
                  'Оценочный балл (Estimated Score) — НЕ официальный балл ETS.',
                  'Estimated Score — NOT an official ETS TOEFL score.'
                )}
              </strong>{' '}
              {L(
                '5.0 bal ≈ CEFR C1 derejesine gabat gelýär.',
                'Уровень 5.0 на шкале 1–6 соответствует CEFR C1.',
                'Band 5.0 aligns with CEFR C1 proficiency.'
              )}
            </span>
            <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-700 dark:bg-[#131924]">
              <button
                type="button"
                onClick={() => setToeflMode('practice')}
                className={`rounded px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  toeflMode === 'practice'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {L('12 görnüş boýunça maşk', '12 типов заданий', '12 Task Types')}
              </button>
              <button
                type="button"
                onClick={() => setToeflMode('simulator')}
                className={`rounded px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  toeflMode === 'simulator'
                    ? 'bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {L('Wagtly doly simulýator', 'Симулятор экзамена', 'Full Timed Simulator')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Main TOEFL 2026 Workspace */}
            <div className="lg:col-span-8 space-y-5">
              {toeflMode === 'practice' ? (
                <>
                  {/* 12 Task Type Catalog Selector */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                        {L(
                          'TOEFL 2026 Format Görnüşleri (12)',
                          'Все 12 форматов TOEFL 2026',
                          'TOEFL 2026 Task Types (12)'
                        )}
                      </h2>
                      <button
                        type="button"
                        disabled={isGeneratingToefl}
                        onClick={() => void handleGenerateToeflTasks()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 cursor-pointer"
                      >
                        {isGeneratingToefl ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {isGeneratingToefl
                            ? L('Döredilýär...', 'Генерация...', 'Generating...')
                            : L('AI bilen +3 sorag döret', 'Создать +3 с AI', 'AI Generate +3')}
                        </span>
                      </button>
                    </div>

                    {toeflGenError && (
                      <p className="text-xs text-rose-600 dark:text-rose-400">{toeflGenError}</p>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {TOEFL_2026_TASK_CATALOG.map((item) => {
                        const active = selectedTaskType === item.type;
                        const label =
                          effectiveLang === 'ru'
                            ? item.labelRu
                            : effectiveLang === 'en'
                            ? item.labelEn
                            : item.labelTk;
                        return (
                          <button
                            key={item.type}
                            type="button"
                            onClick={() => setSelectedTaskType(item.type)}
                            className={`rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                              active
                                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                                : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300 dark:border-slate-800 dark:bg-[#0B0F17]/60 dark:text-slate-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase text-slate-500 dark:text-slate-400">
                              <span>{sectionLabel(item.section)}</span>
                              <span>
                                {allToeflPool.filter((q) => q.taskType === item.type).length}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs font-semibold line-clamp-1">{label}</p>
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-400 border-t border-slate-200 pt-3 dark:border-slate-800">
                      {effectiveLang === 'ru'
                        ? activeTaskMeta.descRu
                        : effectiveLang === 'en'
                        ? activeTaskMeta.descEn
                        : activeTaskMeta.descTk}
                    </p>
                  </div>

                  {/* Active Practice Questions */}
                  <div className="space-y-4">
                    {activePracticeQuestions.map((q, idx) => {
                      const isChecked = Boolean(practiceCheckedIds[q.id]);
                      const hasOptions = Array.isArray(q.options) && q.options.length > 0;
                      const picked = practiceMcAnswers[q.id];
                      const textVal = practiceTextAnswers[q.id] || '';
                      const openPct = isChecked ? scoreOpenResponsePct(q, textVal) : 0;
                      const explanation =
                        effectiveLang === 'ru'
                          ? q.explanationRu
                          : effectiveLang === 'en'
                          ? q.explanationEn
                          : q.explanationTk;

                      return (
                        <div
                          key={q.id}
                          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#131924]"
                        >
                          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                            <span className="text-xs font-mono text-sky-600 dark:text-sky-400">
                              {sectionLabel(q.section)} · {q.title}
                            </span>
                            <span className="font-mono text-xs text-slate-400">#{idx + 1}</span>
                          </div>

                          {q.passageText && (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs sm:text-sm leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-[#0B0F17] dark:text-slate-200">
                              {q.passageText}
                            </div>
                          )}

                          {q.audioScript && (
                            <div className="flex flex-wrap items-center gap-3">
                              <button
                                type="button"
                                onClick={() => speakEnglish(q.audioScript || '', { rate: 0.94 })}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300 cursor-pointer"
                              >
                                <Volume2 className="h-3.5 w-3.5" />
                                <span>{t.exams.listenAudioBtn}</span>
                              </button>
                              {q.section === 'listening' && !isChecked && (
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {L(
                                    'Tekst barlanyndan soň görkeziler',
                                    'Транскрипт откроется после проверки',
                                    'Transcript appears after checking'
                                  )}
                                </span>
                              )}
                            </div>
                          )}

                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {q.prompt}
                          </p>

                          {q.hint && !isChecked && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {q.hint}
                            </p>
                          )}

                          {hasOptions && q.options ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {q.options.map((opt, oIdx) => {
                                const isPicked = picked === oIdx;
                                const isRight = q.correctIndex === oIdx;
                                let cls =
                                  'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-300';
                                if (isChecked) {
                                  if (isRight) {
                                    cls =
                                      'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-semibold';
                                  } else if (isPicked && !isRight) {
                                    cls =
                                      'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
                                  }
                                } else if (isPicked) {
                                  cls =
                                    'border-sky-500 bg-sky-500/15 text-sky-800 dark:text-sky-200 font-semibold';
                                }

                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    disabled={isChecked}
                                    onClick={() =>
                                      setPracticeMcAnswers((prev) => ({
                                        ...prev,
                                        [q.id]: oIdx,
                                      }))
                                    }
                                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors cursor-pointer ${cls}`}
                                  >
                                    <span>{opt}</span>
                                    {isChecked && isRight && (
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                    )}
                                    {isChecked && isPicked && !isRight && (
                                      <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <textarea
                                rows={q.taskType === 'build_sentence' || q.taskType === 'listen_repeat' ? 2 : 4}
                                value={textVal}
                                disabled={isChecked}
                                onChange={(e) =>
                                  setPracticeTextAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: e.target.value,
                                  }))
                                }
                                placeholder={L(
                                  'Jogabyňyzy şu ýere ýazyň ýa-da mikrofon bilen aýdyň...',
                                  'Напишите ответ или надиктуйте в микрофон...',
                                  'Type your response or dictate using the microphone...'
                                )}
                                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100"
                              />
                              {q.section === 'speaking' && !isChecked && (
                                <button
                                  type="button"
                                  onClick={() => handleStartSpeechInput(q.id, false)}
                                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                                    listeningQuestionId === q.id
                                      ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                      : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  {listeningQuestionId === q.id ? (
                                    <Square className="h-3.5 w-3.5" />
                                  ) : (
                                    <Mic className="h-3.5 w-3.5" />
                                  )}
                                  <span>
                                    {listeningQuestionId === q.id
                                      ? L('Diňlenýär...', 'Слушаю...', 'Listening...')
                                      : L('Mikrofon bilen jogap ber', 'Ответить голосом', 'Dictate Response')}
                                  </span>
                                </button>
                              )}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {!isChecked ? (
                              <button
                                type="button"
                                onClick={() => handleCheckPracticeQuestion(q)}
                                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                              >
                                {L('Jogaby barla', 'Проверить', 'Check Answer')}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setPracticeCheckedIds((prev) => {
                                    const copy = { ...prev };
                                    delete copy[q.id];
                                    return copy;
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>{L('Täzeden synap gör', 'Повторить', 'Try Again')}</span>
                              </button>
                            )}
                          </div>

                          {isChecked && (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs dark:border-slate-800 dark:bg-[#0B0F17]">
                              {!hasOptions && (
                                <p className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                  {L('Çaklama baha', 'Оценочный балл', 'Estimated Item Score')}:{' '}
                                  {openPct}% · {scoreToToeflBand(openPct).toFixed(1)} / 6.0
                                </p>
                              )}
                              {q.audioScript && (
                                <p className="text-slate-600 dark:text-slate-300">
                                  <strong>Transcript:</strong> {q.audioScript}
                                </p>
                              )}
                              {q.expectedText && (
                                <p className="text-emerald-700 dark:text-emerald-300">
                                  <strong>{L('Nusga jogap:', 'Образец:', 'Model Response:')}</strong>{' '}
                                  {q.expectedText}
                                </p>
                              )}
                              {explanation && (
                                <p className="text-slate-700 dark:text-slate-300">{explanation}</p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                /* ---------- FULL TIMED TOEFL 2026 SIMULATOR ---------- */
                <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                        {L(
                          'TOEFL 2026 Wagtly Doly Simulýator',
                          'Полный симулятор TOEFL 2026 на время',
                          'Full Timed TOEFL 2026 Simulator'
                        )}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {L(
                          '4 bölüm (Reading, Listening, Writing, Speaking) · Jogaplar tabşyrylýança gizlin saklanýar.',
                          '4 секции · Подсказки и ответы скрыты до завершения.',
                          '4 Sections · Blind grading until submission (18:00 limit).'
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${
                          simRemainingSec <= 120 && simActive
                            ? 'border-rose-500/50 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                            : 'border-slate-300 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-[#0B0F17] dark:text-slate-100'
                        }`}
                      >
                        <Timer className="h-4 w-4" />
                        <span>{formatCountdown(simRemainingSec)}</span>
                      </span>

                      {!simActive && (
                        <button
                          type="button"
                          onClick={handleStartSimulator}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>
                            {simResult
                              ? L('Täzeden başla', 'Пройти снова', 'Retake Simulator')
                              : L('Simulýatory başlat', 'Начать симулятор', 'Start Simulator')}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Final Band Score Summary Card */}
                  {simResult && (
                    <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                            {L(
                              'Çaklama TOEFL 2026 Baly (Resmi ETS däl)',
                              'Оценочный балл TOEFL 2026 (не ETS)',
                              'Estimated TOEFL 2026 Band (NOT Official ETS)'
                            )}
                          </p>
                          <div className="mt-1 flex items-baseline gap-3">
                            <span className="font-display text-3xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                              {simResult.overallBand.toFixed(1)} / 6.0
                            </span>
                            <span className="font-mono text-xs font-bold text-sky-700 dark:text-sky-300">
                              CEFR {simResult.cefrEquivalent}
                            </span>
                            {scoreDelta !== null && (
                              <span
                                className={`font-mono text-xs font-bold ${
                                  scoreDelta >= 0
                                    ? 'text-emerald-700 dark:text-emerald-300'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-xs font-mono text-slate-600 dark:text-slate-300">
                          <Clock className="inline h-3.5 w-3.5 mr-1" />
                          {Math.round((simResult.durationSec ?? simResult.durationSeconds ?? 0) / 60)}m{' '}
                          {(simResult.durationSec ?? simResult.durationSeconds ?? 0) % 60}s
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {(['reading', 'listening', 'writing', 'speaking'] as ToeflSectionSkill[]).map(
                          (sec) => (
                            <div
                              key={sec}
                              className="rounded-lg bg-white/85 px-3 py-2.5 dark:bg-[#0B0F17]/80"
                            >
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {sectionLabel(sec)}
                              </div>
                              <div className="mt-0.5 flex items-baseline justify-between font-mono">
                                <span className="text-base font-bold text-slate-900 dark:text-slate-50">
                                  {simResult.sectionBands[sec].toFixed(1)}
                                </span>
                                {simSectionBreakdown && (
                                  <span className="text-[11px] text-slate-500">
                                    {simSectionBreakdown[sec]}%
                                  </span>
                                )}
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  )}

                  {!simActive && !simResult ? (
                    <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center space-y-2 dark:border-slate-700">
                      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                        {L(
                          '10 soraglyk 4 bölümli TOEFL 2026 synagyna taýýarmy?',
                          'Готовы к тесту TOEFL 2026 из 4 секций?',
                          'Ready for a 4-section timed TOEFL 2026 simulation?'
                        )}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {L(
                          'Reading · Listening · Writing · Speaking · Netije 1.0–6.0 şkalasynda hasaplanýar.',
                          'Reading · Listening · Writing · Speaking · Итог по шкале 1.0–6.0.',
                          'Reading · Listening · Writing · Speaking · Results scored on 1.0–6.0 scale.'
                        )}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {simulatorQuestions.map((q, idx) => {
                        const hasOptions = Array.isArray(q.options) && q.options.length > 0;
                        const picked = simMcAnswers[q.id];
                        const isSubmitted = Boolean(simResult);
                        const explanation =
                          effectiveLang === 'ru'
                            ? q.explanationRu
                            : effectiveLang === 'en'
                            ? q.explanationEn
                            : q.explanationTk;

                        return (
                          <div
                            key={q.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-slate-800 dark:bg-[#0B0F17]/70"
                          >
                            <div className="flex items-center justify-between text-xs font-mono">
                              <span className="text-sky-700 dark:text-sky-300 font-semibold">
                                {sectionLabel(q.section)} · {q.title}
                              </span>
                              <span className="text-slate-400">
                                {idx + 1}/{simulatorQuestions.length}
                              </span>
                            </div>

                            {q.passageText && (
                              <p className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-300">
                                {q.passageText}
                              </p>
                            )}

                            {q.audioScript && (
                              <button
                                type="button"
                                onClick={() => speakEnglish(q.audioScript || '', { rate: 0.94 })}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 cursor-pointer"
                              >
                                <Volume2 className="h-3.5 w-3.5" />
                                <span>{t.exams.listenAudioBtn}</span>
                              </button>
                            )}

                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              {q.prompt}
                            </p>

                            {hasOptions && q.options ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {q.options.map((opt, oIdx) => {
                                  const isPicked = picked === oIdx;
                                  const isRight = q.correctIndex === oIdx;
                                  let cls =
                                    'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-300';
                                  if (isSubmitted) {
                                    if (isRight) {
                                      cls =
                                        'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-semibold';
                                    } else if (isPicked && !isRight) {
                                      cls =
                                        'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
                                    }
                                  } else if (isPicked) {
                                    cls =
                                      'border-sky-500 bg-sky-500/15 text-sky-800 dark:text-sky-200 font-semibold';
                                  }
                                  return (
                                    <button
                                      key={oIdx}
                                      type="button"
                                      disabled={isSubmitted}
                                      onClick={() =>
                                        setSimMcAnswers((prev) => ({
                                          ...prev,
                                          [q.id]: oIdx,
                                        }))
                                      }
                                      className={`rounded-lg border px-3 py-2 text-left text-xs cursor-pointer ${cls}`}
                                    >
                                      {opt}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="space-y-2">
                                <textarea
                                  rows={3}
                                  disabled={isSubmitted}
                                  value={simTextAnswers[q.id] || ''}
                                  onChange={(e) =>
                                    setSimTextAnswers((prev) => ({
                                      ...prev,
                                      [q.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={L(
                                    'Jogabyňyzy ýazyň...',
                                    'Введите ваш ответ...',
                                    'Write your answer...'
                                  )}
                                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
                                />
                                {q.section === 'speaking' && !isSubmitted && (
                                  <button
                                    type="button"
                                    onClick={() => handleStartSpeechInput(q.id, true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                                  >
                                    <Mic className="h-3.5 w-3.5" />
                                    <span>
                                      {listeningQuestionId === q.id
                                        ? L('Diňlenýär...', 'Слушаю...', 'Listening...')
                                        : L('Mikrofon', 'Микрофон', 'Dictate')}
                                    </span>
                                  </button>
                                )}
                              </div>
                            )}

                            {isSubmitted && (
                              <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs space-y-1 dark:border-slate-700 dark:bg-[#131924]">
                                {q.expectedText && (
                                  <p className="text-emerald-700 dark:text-emerald-300">
                                    <strong>Model:</strong> {q.expectedText}
                                  </p>
                                )}
                                <p className="text-slate-600 dark:text-slate-400">{explanation}</p>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {!simResult && (
                        <button
                          type="button"
                          onClick={handleSubmitSimulator}
                          className="rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                        >
                          {L(
                            'Simulýatory tabşyr we baha al',
                            'Завершить и оценить',
                            'Submit Simulator & Estimate Band'
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Sidebar: TOEFL 2026 Attempt History */}
            <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-[#131924]">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {L('TOEFL 2026 Netijeleri', 'История TOEFL 2026', 'TOEFL 2026 History')} (
                  {toeflAttempts.length})
                </h3>
                <Award className="h-4 w-4 text-emerald-500" />
              </div>

              {previousMock && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1">
                  <span className="text-[10px] font-mono uppercase text-emerald-700 dark:text-emerald-300">
                    {L('Soňky çaklama baly', 'Последний оценочный балл', 'Latest Estimated Band')}
                  </span>
                  <p className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
                    {previousMock.overallBand.toFixed(1)} / 6.0 · CEFR {previousMock.cefrEquivalent}
                  </p>
                </div>
              )}

              {toeflAttempts.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {L(
                    'Entek doly simulýator tabşyrylmady. Başlamak üçin "Wagtly doly simulýator" bölümini saýlaň.',
                    'Симулятор ещё не пройден. Перейдите во вкладку симулятора, чтобы получить базовый балл.',
                    'No timed simulator attempts yet. Switch to Full Timed Simulator to establish your baseline.'
                  )}
                </p>
              ) : (
                <div className="max-h-96 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                  {toeflAttempts.slice(0, 15).map((att) => (
                    <div key={att.id} className="py-3 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {att.overallBand.toFixed(1)} / 6.0 (Est.)
                        </span>
                        <span className="font-mono text-sky-600 dark:text-sky-400">
                          CEFR {att.cefrEquivalent}
                        </span>
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        R {att.sectionBands.reading.toFixed(1)} · L{' '}
                        {att.sectionBands.listening.toFixed(1)} · W{' '}
                        {att.sectionBands.writing.toFixed(1)} · S{' '}
                        {att.sectionBands.speaking.toFixed(1)}
                      </p>
                      <p className="text-[10px] font-mono text-slate-400">
                        {new Date(att.timestamp).toLocaleDateString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </aside>
          </div>
        </div>
      )}

      {/* ==================== CEFR EXAMS SUITE ==================== */}
      {examSuite === 'cefr' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {papers.map((paper) => {
                const active = activePaper?.id === paper.id;
                return (
                  <button
                    key={paper.id}
                    type="button"
                    onClick={() => handleSelectPaper(paper.id)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold'
                        : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-[#131924] dark:text-slate-400'
                    }`}
                  >
                    <span className="font-mono text-[10px] font-bold text-sky-600 dark:text-sky-400">
                      {paper.targetLevel}
                    </span>
                    <span>{paper.title}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={genLevel}
                onChange={(e) => setGenLevel(e.target.value as CEFRLevel | 'PLACEMENT')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-100"
              >
                <option value="PLACEMENT">PLACEMENT</option>
                {CEFR_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    CEFR {lvl}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void handleGenerateExam()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 cursor-pointer"
              >
                {isGenerating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>
                  {isGenerating ? t.exams.generatingExam : t.exams.generateExamBtn}
                </span>
              </button>
            </div>
          </div>

          {genError && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{genError}</p>
          )}

          {activePaper && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Exam Paper Column */}
              <div className="lg:col-span-8 space-y-5">
                <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5 dark:border-slate-800 dark:bg-[#131924]">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-mono text-sky-600 dark:text-sky-400 mb-1">
                        <span className="font-bold">
                          {activePaper.targetLevel === 'PLACEMENT'
                            ? t.exams.placementBadge
                            : `CEFR ${activePaper.targetLevel}`}
                        </span>
                        <span>·</span>
                        <span>
                          {t.exams.passRuleLabel}: {activePaper.passPct}%
                        </span>
                      </div>
                      <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                        {activePaper.title}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {effectiveLang === 'ru'
                          ? activePaper.subtitleRu
                          : effectiveLang === 'en'
                          ? activePaper.subtitleEn
                          : activePaper.subtitleTk}
                      </p>
                    </div>
                    <Award className="h-6 w-6 text-emerald-500 shrink-0" />
                  </div>

                  {submittedAttempt && (
                    <div
                      className={`rounded-xl border p-4 space-y-3 ${
                        submittedAttempt.passed
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : 'border-amber-500/40 bg-amber-500/10'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                          {submittedAttempt.scorePct}% —{' '}
                          {submittedAttempt.passed
                            ? t.exams.passedBadge
                            : t.exams.retryNeededBadge}
                        </span>
                        {submittedAttempt.recommendedLevel && (
                          <span className="font-mono text-xs font-bold text-sky-700 dark:text-sky-300">
                            {t.exams.recommendedLevelLabel}: {submittedAttempt.recommendedLevel}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        {(['vocab', 'grammar', 'reading', 'listening'] as CefrExamSectionSkill[]).map(
                          (sk) => {
                            const row = submittedAttempt.breakdown[sk];
                            return (
                              <div
                                key={sk}
                                className="rounded-lg bg-white/80 px-3 py-2 dark:bg-[#0B0F17]/70"
                              >
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {t.exams.skillLabels[sk]}
                                </div>
                                <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                                  {row.correct} / {row.total}
                                </div>
                              </div>
                            );
                          }
                        )}
                      </div>
                    </div>
                  )}

                  {/* Questions */}
                  <div className="space-y-4">
                    {activePaper.questions.map((q, idx) => {
                      const picked = answers[q.id];
                      const isSubmitted = Boolean(submittedAttempt);
                      const explanation =
                        effectiveLang === 'ru'
                          ? q.explanationRu || q.explanationTk
                          : effectiveLang === 'en'
                          ? q.explanationEn || q.explanationTk
                          : q.explanationTk;

                      return (
                        <div
                          key={q.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3 dark:border-slate-800 dark:bg-[#0B0F17]/60"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-bold uppercase text-sky-700 dark:text-sky-300">
                              {t.exams.skillLabels[q.skill]}
                            </span>
                            <span className="font-mono text-xs text-slate-400">
                              #{idx + 1}
                            </span>
                          </div>

                          {q.passageText && (
                            <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 leading-relaxed dark:border-slate-700 dark:bg-[#131924] dark:text-slate-300">
                              {q.passageTitle && (
                                <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                                  {q.passageTitle}
                                </p>
                              )}
                              <p>{q.passageText}</p>
                            </div>
                          )}

                          {q.audioScript && (
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => speakEnglish(q.audioScript || '', { rate: 0.92 })}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-300 cursor-pointer"
                              >
                                <Volume2 className="h-3.5 w-3.5" />
                                <span>{t.exams.listenAudioBtn}</span>
                              </button>
                            </div>
                          )}

                          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {q.prompt}
                          </p>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, oIdx) => {
                              const isPicked = picked === oIdx;
                              const isRight = q.correctIndex === oIdx;
                              let cls =
                                'border-slate-200 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-[#131924] dark:text-slate-300';
                              if (isSubmitted) {
                                if (isRight) {
                                  cls =
                                    'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-semibold';
                                } else if (isPicked && !isRight) {
                                  cls =
                                    'border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300';
                                }
                              } else if (isPicked) {
                                cls =
                                  'border-sky-500 bg-sky-500/15 text-sky-800 dark:text-sky-200 font-semibold';
                              }

                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  disabled={isSubmitted}
                                  onClick={() =>
                                    setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                                  }
                                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${cls}`}
                                >
                                  <span>{opt}</span>
                                  {isSubmitted && isRight && (
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                                  )}
                                  {isSubmitted && isPicked && !isRight && (
                                    <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                                  )}
                                </button>
                              );
                            })}
                          </div>

                          {isSubmitted && explanation && (
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              {explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    {!submittedAttempt ? (
                      <button
                        type="button"
                        onClick={handleSubmitExam}
                        className="rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 cursor-pointer"
                      >
                        {t.exams.submitExamBtn}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setAnswers({});
                          setSubmittedAttempt(null);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{t.exams.retakeExamBtn}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Sidebar: CEFR Attempt History */}
              <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#131924]">
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 border-b border-slate-200 pb-3 dark:border-slate-800">
                  {t.exams.historyHeading} ({attempts.length})
                </h3>
                {attempts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t.exams.emptyHistory}
                  </p>
                ) : (
                  <div className="max-h-96 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
                    {attempts.slice(0, 15).map((att) => (
                      <div key={att.id} className="py-3 space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                            {att.examTitle}
                          </span>
                          <span
                            className={`font-mono font-bold shrink-0 ${
                              att.passed
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {att.scorePct}%
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          <span>
                            {att.recommendedLevel
                              ? `${t.exams.recommendedLevelLabel}: ${att.recommendedLevel}`
                              : `CEFR ${att.targetLevel}`}
                          </span>
                          <span>
                            {new Date(att.timestamp).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </aside>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
