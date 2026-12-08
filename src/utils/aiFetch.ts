import { OllamaConfig } from '../types';
import { executeOfflineAiFallback } from './offlineAiEngine';
import { loadLanguage, loadOllamaConfig } from './storage';

interface RuntimeAiCapability {
  checked: boolean;
  hasGeminiKey: boolean;
  ollamaUrl: string;
  ollamaModel: string;
}

const runtimeCapability: RuntimeAiCapability = {
  checked: false,
  hasGeminiKey: true,
  ollamaUrl: '',
  ollamaModel: '',
};

export async function refreshAiCapability(
  customOllamaUrl?: string
): Promise<RuntimeAiCapability> {
  const cfg = loadOllamaConfig();
  const targetUrl = (customOllamaUrl || cfg.baseUrl || 'http://127.0.0.1:11434').trim();

  try {
    const hRes = await fetch('/api/health', {
      signal: AbortSignal.timeout(2500),
    });
    if (hRes.ok) {
      const hData = (await hRes.json()) as { hasGeminiKey?: boolean };
      runtimeCapability.hasGeminiKey = Boolean(hData?.hasGeminiKey);
    }
  } catch {
    runtimeCapability.hasGeminiKey = false;
  }

  try {
    const tags = await fetchOllamaTags(targetUrl);
    if (tags.ok && tags.models.length > 0) {
      const preferred =
        tags.models.find((m) => /gemma/i.test(m)) || tags.models[0];
      runtimeCapability.ollamaUrl = targetUrl;
      runtimeCapability.ollamaModel = cfg.model.trim() || preferred;
    } else {
      runtimeCapability.ollamaUrl = '';
      runtimeCapability.ollamaModel = '';
    }
  } catch {
    runtimeCapability.ollamaUrl = '';
    runtimeCapability.ollamaModel = '';
  }

  runtimeCapability.checked = true;
  return { ...runtimeCapability };
}

export function getRuntimeAiCapability(): RuntimeAiCapability {
  return { ...runtimeCapability };
}

export function canUseAiClient(_isOnline: boolean, _ollamaConfig: OllamaConfig): boolean {
  // Built-in Offline AI Engine guarantees AI features always remain functional
  return true;
}

export function getAiHeaders(): Record<string, string> {
  const cfg = loadOllamaConfig();
  const lang = loadLanguage();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-ui-lang': lang,
    'x-ai-provider': cfg.enabled ? cfg.providerMode : 'auto',
  };
  const effectiveUrl = cfg.enabled
    ? cfg.baseUrl.trim()
    : runtimeCapability.ollamaUrl;
  const effectiveModel = cfg.enabled
    ? cfg.model.trim()
    : runtimeCapability.ollamaModel;

  if (effectiveUrl) headers['x-ollama-url'] = effectiveUrl;
  if (effectiveModel) headers['x-ollama-model'] = effectiveModel;
  return headers;
}

function stripThinkAndFences(raw: string): string {
  const noThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = noThink.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  return noThink;
}

function buildDirectOllamaPrompt(url: string, body: Record<string, unknown>): string | null {
  const path = url.split('?')[0];
  if (path === '/api/word/analyze') {
    const word = String(body.word || '');
    const context = body.contextSentence ? ` Context: "${String(body.contextSentence)}"` : '';
    return `Analyze the English word "${word}".${context}
Return strict JSON with keys: word, partOfSpeech, level (A1..C2), turkmenTranslation, russianTranslation, englishDefinition, otherMeanings (string[]), transcription (IPA), phoneticGuide, pronunciationNote, examples ([{en, tk, ru}]).`;
  }
  if (path === '/api/words/localize-batch') {
    return `Provide accurate Turkmen, Russian, and simple English definitions for these English words and examples.
Input JSON: ${JSON.stringify(body.words || [])}
Return strict JSON: { "items": [{ "id": string, "turkmenTranslation": string, "russianTranslation": string, "englishDefinition": string, "examplesTk": string[], "examplesRu": string[] }] }`;
  }
  if (path === '/api/text/localize') {
    return `Translate these English sentences to Turkmen and Russian, and localize glossary items (tk, ru, en).
Input JSON: ${JSON.stringify(body)}
Return strict JSON: { "fullTranslationEn": string, "sentencesTk": string[], "sentencesRu": string[], "glossaryLocalized": [{ "key": string, "tk": string, "ru": string, "en": string }] }`;
  }
  if (path === '/api/text/analyze') {
    return `Analyze this English text sentence-by-sentence with Turkmen and Russian translations, key glossary entries, and 3 comprehension questions.
Text: ${String(body.text || body.rawText || '')}
Return strict JSON matching: { "title": string, "level": "A1"|"A2"|"B1"|"B2"|"C1"|"C2", "fullTranslation": string, "fullTranslationRu": string, "fullTranslationEn": string, "sentences": [{ "en": string, "tk": string, "ru": string }], "glossaryEntries": [{ "word": string, "lemma": string, "partOfSpeech": string, "level": string, "tk": string, "ru": string, "en": string, "transcription": string, "phoneticGuide": string }], "comprehensionQuestions": [{ "question": string, "options": string[], "correctIndex": number, "explanationTk": string, "explanationRu": string, "explanationEn": string }] }`;
  }
  if (path === '/api/glossary/batch') {
    return `Localize these English tokens in context. Input: ${JSON.stringify(body)}
Return strict JSON: { "entries": [{ "word": string, "lemma": string, "partOfSpeech": string, "level": string, "tk": string, "ru": string, "en": string, "transcription": string, "phoneticGuide": string }] }`;
  }
  if (path === '/api/game/evaluate') {
    return `Evaluate the student's grammar answer. Input: ${JSON.stringify(body)}
Return strict JSON: { "isCorrect": boolean, "correctedAnswer": string, "explanationTk": string, "grammarTipTk": string }`;
  }
  if (path === '/api/game/generate-grammar') {
    return `Generate ${Number(body.count || 6)} English grammar practice questions (type "translate_tk_to_en" or "fill_blank") focusing on ${String(body.unitTopic || body.topicHint || 'English grammar')}.
Return strict JSON: { "questions": [{ "type": "translate_tk_to_en"|"fill_blank", "promptTk": string, "promptRu": string, "englishTemplate": string, "hint": string, "expectedAnswers": string[], "explanationTk": string, "explanationRu": string, "explanationEn": string, "topic": string, "level": string }] }`;
  }
  if (path === '/api/listening/generate') {
    return `Create an English listening exercise at CEFR ${String(body.level || 'B1')}, mode ${String(body.speakerMode || 'dialogue')}, topic "${String(body.topic || 'daily study')}".
Return strict JSON: { "title": string, "transcript": string, "translationTk": string, "translationRu": string, "sentences": [{ "en": string, "tk": string, "ru": string }], "questions": [{ "question": string, "options": string[], "correctIndex": number, "explanationTk": string, "explanationRu": string, "explanationEn": string }] }`;
  }
  if (path === '/api/speaking/feedback') {
    return `Compare expected English sentence "${String(body.targetText || body.expectedText || '')}" with spoken transcript "${String(body.spokenText || '')}".
Return strict JSON: { "scorePct": number, "feedbackText": string, "pronunciationTip": string }`;
  }
  if (path === '/api/writing/evaluate') {
    return `Evaluate this English writing response. Input: ${JSON.stringify(body)}
Return strict JSON: { "scorePct": number, "correctedText": string, "feedbackText": string }`;
  }
  if (path === '/api/exams/generate') {
    return `Generate an 8-question CEFR exam paper for level ${String(body.targetLevel || 'B1')}.
Return strict JSON: { "title": string, "subtitleTk": string, "subtitleRu": string, "subtitleEn": string, "passPct": number, "questions": [{ "skill": "vocab"|"grammar"|"reading"|"listening", "passageTitle": string, "passageText": string, "audioScript": string, "prompt": string, "options": string[], "correctIndex": number, "explanationTk": string, "explanationRu": string, "explanationEn": string }] }`;
  }
  if (path === '/api/stats/advice') {
    return `You are an encouraging multilingual English & TOEFL tutor. Reply in language "${String(body.uiLang || 'tk')}".
Analyze these learner stats & mistakes: ${JSON.stringify(body)}
Return strict JSON: { "summary": string, "patterns": [{ "title": string, "detail": string, "action": string }], "recommendations": string[] }`;
  }
  if (path === '/api/speaking/coach') {
    const reply = String(body.userReply || body.spokenText || body.userMessage || '');
    return `Evaluate student spoken response "${reply}" (prompt: "${String(body.targetText || '')}", CEFR ${String(body.level || 'B1')}, scenario "${String(body.scenario || 'Daily Life')}", feedback language "${String(body.uiLang || 'tk')}").
Return strict JSON: { "nextCoachReply": string, "evaluation": { "scorePct": number, "toeflBand": number, "dimensions": { "grammar": number, "vocabulary": number, "fluency": number, "pronunciation": number, "completeness": number, "coherence": number }, "correctedSentence": string, "feedbackText": string, "pronunciationTip": string } }`;
  }
  if (path === '/api/writing/v2') {
    return `Evaluate writing "${String(body.userText || '')}" for CEFR ${String(body.level || 'B1')} in language "${String(body.uiLang || 'tk')}".
Return strict JSON: { "scorePct": number, "correctedText": string, "feedbackText": string, "explanations": [{"before": string, "after": string, "reason": string}], "betterVocabulary": [{"original": string, "upgraded": string, "example": string}], "coherenceScore": number, "coherenceNote": string, "improvedVersion": string, "practiceDrills": [{"prompt": string, "options": string[], "answer": string, "hint": string}] }`;
  }
  if (path === '/api/errors/drill') {
    return `Create an 8-question drill for "${String(body.category || 'prepositions')}" with explanations in "${String(body.uiLang || 'tk')}".
Return strict JSON: { "ruleSummary": string, "questions": [{"id": string, "prompt": string, "options": string[], "correctIndex": number, "explanation": string}] }`;
  }
  if (path === '/api/reader/paragraphs') {
    return `Summarize each paragraph of this text in "${String(body.uiLang || 'tk')}". Text: ${String(body.text || body.rawText || '')}
Return strict JSON: { "paragraphs": [{ "index": number, "mainIdea": string, "keyTerms": string[] }] }`;
  }
  if (path === '/api/toefl/generate') {
    return `Generate 3 TOEFL 2026 tasks for section "${String(body.section || 'reading')}", type "${String(body.taskType || 'academic_passage')}".
Return strict JSON: { "items": [{ "title": string, "passageText": string, "audioScript": string, "prompt": string, "options": string[], "correctIndex": number, "expectedText": string, "hint": string, "explanationTk": string, "explanationRu": string, "explanationEn": string }] }`;
  }
  return null;
}

function normalizeDirectOllamaEnvelope(
  path: string,
  parsed: unknown,
  body: Record<string, unknown>
): unknown {
  const now = Date.now();
  const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};

  if (path === '/api/listening/generate' && !('item' in obj)) {
    const sentences = Array.isArray(obj.sentences) ? obj.sentences : [];
    const level = String(body.level || 'B1');
    return {
      item: {
        id: `l-ol-${level.toLowerCase()}-${now}`,
        title: String(obj.title || `Listening (${level})`),
        level,
        speakerMode: body.speakerMode === 'dialogue' ? 'dialogue' : 'monologue',
        transcript:
          String(obj.transcript || '') ||
          sentences.map((s: { en?: string }) => s?.en || '').join(' '),
        translationTk:
          String(obj.translationTk || '') ||
          sentences.map((s: { tk?: string }) => s?.tk || '').join(' '),
        translationRu:
          String(obj.translationRu || '') ||
          sentences.map((s: { ru?: string }) => s?.ru || '').join(' '),
        sentences,
        questions: Array.isArray(obj.questions)
          ? obj.questions.map((q: Record<string, unknown>, idx: number) => ({
              id: `lq-ol-${now}-${idx}`,
              question: String(q.question || ''),
              options: Array.isArray(q.options) ? q.options.map(String) : [],
              correctIndex: Number(q.correctIndex) || 0,
              explanationTk: String(q.explanationTk || ''),
              explanationRu: String(q.explanationRu || ''),
              explanationEn: String(q.explanationEn || ''),
            }))
          : [],
        createdAt: now,
        source: 'imported',
      },
    };
  }

  if (path === '/api/exams/generate' && !('paper' in obj)) {
    const targetLevel = String(body.targetLevel || 'B1');
    return {
      paper: {
        id: `cefr-ol-${targetLevel.toLowerCase()}-${now}`,
        targetLevel,
        title: String(obj.title || `CEFR ${targetLevel} Ollama Practice Exam`),
        subtitleTk: String(obj.subtitleTk || ''),
        subtitleRu: String(obj.subtitleRu || ''),
        subtitleEn: String(obj.subtitleEn || ''),
        passPct: Number(obj.passPct) || 70,
        questions: Array.isArray(obj.questions)
          ? obj.questions.map((q: Record<string, unknown>, idx: number) => ({
              id: `ce-ol-${now}-${idx}`,
              skill: String(q.skill || 'grammar'),
              passageTitle: q.passageTitle ? String(q.passageTitle) : undefined,
              passageText: q.passageText ? String(q.passageText) : undefined,
              audioScript: q.audioScript ? String(q.audioScript) : undefined,
              prompt: String(q.prompt || ''),
              options: Array.isArray(q.options) ? q.options.map(String).slice(0, 4) : [],
              correctIndex: Number(q.correctIndex) || 0,
              explanationTk: String(q.explanationTk || ''),
              explanationRu: String(q.explanationRu || ''),
              explanationEn: String(q.explanationEn || ''),
            }))
          : [],
        createdAt: now,
        source: 'imported',
      },
    };
  }

  if (path === '/api/toefl/generate' && !('items' in obj)) {
    const arr = Array.isArray(parsed) ? parsed : [];
    const section = String(body.section || 'reading');
    const taskType = String(body.taskType || 'academic_passage');
    return {
      items: arr.map((q: Record<string, unknown>, idx: number) => ({
        ...q,
        id: `t26-ol-${now}-${idx}`,
        section,
        taskType,
      })),
    };
  }

  if (path === '/api/reader/paragraphs') {
    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray(obj.paragraphs)
      ? obj.paragraphs
      : [];
    return {
      paragraphs: arr.map((p: Record<string, unknown>, idx: number) => {
        const terms = Array.isArray(p.keyTerms)
          ? p.keyTerms.map(String)
          : Array.isArray(p.keyWords)
          ? p.keyWords.map(String)
          : [];
        return {
          index: Number(p.index) || idx + 1,
          mainIdea: String(p.mainIdea || ''),
          keyTerms: terms,
          keyWords: terms,
        };
      }),
    };
  }

  if (path === '/api/glossary/batch' && !('entries' in obj) && Array.isArray(obj.glossary)) {
    return { entries: obj.glossary };
  }

  if (path === '/api/text/analyze' && !('glossaryEntries' in obj) && Array.isArray(obj.glossary)) {
    return {
      ...obj,
      rawText: String(obj.rawText || body.text || ''),
      glossaryEntries: obj.glossary,
    };
  }

  if (path === '/api/writing/v2') {
    const drills = Array.isArray(obj.practiceDrills)
      ? obj.practiceDrills
      : Array.isArray(obj.practiceItems)
      ? obj.practiceItems.map((it: Record<string, unknown>) => ({
          prompt: String(it.prompt || ''),
          options: Array.isArray(it.options) ? it.options : [String(it.expectedAnswer || '')],
          answer: String(it.expectedAnswer || it.answer || ''),
          expectedAnswer: String(it.expectedAnswer || it.answer || ''),
          hint: String(it.hint || ''),
        }))
      : [];
    return {
      ...obj,
      practiceDrills: drills,
      practiceItems: drills,
    };
  }

  return parsed;
}

async function resolveBrowserOllamaTarget(): Promise<{
  baseUrl: string;
  model: string;
} | null> {
  const cfg = loadOllamaConfig();
  if (cfg.enabled && cfg.model.trim() && cfg.baseUrl.trim()) {
    return {
      baseUrl: cfg.baseUrl.replace(/\/+$/, ''),
      model: cfg.model.trim(),
    };
  }
  if (cfg.providerMode === 'gemini') return null;

  if (runtimeCapability.ollamaUrl && runtimeCapability.ollamaModel) {
    return {
      baseUrl: runtimeCapability.ollamaUrl.replace(/\/+$/, ''),
      model: runtimeCapability.ollamaModel,
    };
  }

  const probeBase = (cfg.baseUrl || 'http://127.0.0.1:11434').replace(/\/+$/, '');
  try {
    const res = await fetch(`${probeBase}/api/tags`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { models?: Array<{ name?: string }> };
    const names = (Array.isArray(data?.models) ? data.models : [])
      .map((m) => String(m?.name || '').trim())
      .filter(Boolean);
    if (!names.length) return null;
    const picked = names.find((n) => /gemma/i.test(n)) || names[0];
    runtimeCapability.ollamaUrl = probeBase;
    runtimeCapability.ollamaModel = picked;
    return { baseUrl: probeBase, model: picked };
  } catch {
    return null;
  }
}

async function tryDirectBrowserOllama(
  url: string,
  body: Record<string, unknown>
): Promise<Response | null> {
  const target = await resolveBrowserOllamaTarget();
  if (!target) return null;
  const prompt = buildDirectOllamaPrompt(url, body);
  if (!prompt) return null;

  const res = await fetch(`${target.baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: target.model,
      stream: false,
      format: 'json',
      messages: [
        {
          role: 'system',
          content: 'You are an expert English, Turkmen, and Russian language tutor. Always respond with valid JSON only.',
        },
        { role: 'user', content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!res.ok) return null;
  const payload = await res.json();
  const content = stripThinkAndFences(String(payload?.message?.content || payload?.response || ''));
  const parsed = JSON.parse(content);
  const path = url.split('?')[0];
  const normalized = normalizeDirectOllamaEnvelope(path, parsed, body);
  return new Response(JSON.stringify(normalized), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'x-dilci-ai-source': 'ollama-direct',
    },
  });
}

export async function apiPostJson(
  url: string,
  body: Record<string, unknown>,
  extraHeaders?: Record<string, string>
): Promise<Response> {
  const cfg = loadOllamaConfig();
  const headers = { ...getAiHeaders(), ...(extraHeaders || {}) };
  const isBrowserOffline =
    typeof navigator !== 'undefined' && navigator.onLine === false;

  // Tier 1: Try Express backend API (Gemini or server-proxied Ollama) when online
  const shouldTryBackend =
    !isBrowserOffline &&
    !(runtimeCapability.checked && !runtimeCapability.hasGeminiKey && !runtimeCapability.ollamaModel && !cfg.enabled);

  if (shouldTryBackend) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });
      if (res.ok) return res;
      // Preserve genuine 400 validation errors on empty user input
      if (res.status === 400) return res;
    } catch {
      // Network or server unreachable — proceed to Ollama / Offline AI fallback
    }
  }

  // Tier 2: Direct browser connection to local Ollama (e.g. Gemma offline model)
  try {
    const direct = await tryDirectBrowserOllama(url, body);
    if (direct && direct.ok) return direct;
  } catch {
    // Fall through to deterministic built-in Offline AI Engine
  }

  // Tier 3: Built-in Offline AI Engine — always succeeds automatically
  return await executeOfflineAiFallback(url, body);
}

export interface OllamaModelDetail {
  name: string;
  sizeGb?: number;
  parameterSize?: string;
  quantization?: string;
  family?: string;
}

export async function fetchOllamaTags(baseUrl?: string): Promise<{
  ok: boolean;
  models: string[];
  modelDetails?: OllamaModelDetail[];
  runningModels?: Array<{ name: string; sizeVramGb?: number }>;
  error?: string;
}> {
  const cfg = loadOllamaConfig();
  const targetUrl = (baseUrl || cfg.baseUrl || 'http://127.0.0.1:11434').trim();
  try {
    const res = await fetch(`/api/ollama/tags?baseUrl=${encodeURIComponent(targetUrl)}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.models) && data.ok) {
        return {
          ok: Boolean(data.ok),
          models: data.models,
          modelDetails: Array.isArray(data.modelDetails) ? data.modelDetails : [],
          runningModels: Array.isArray(data.runningModels) ? data.runningModels : [],
          error: data.error,
        };
      }
    }
  } catch {
    // Fallback to direct browser call when running offline cached PWA
  }

  try {
    const cleanBase = targetUrl.replace(/\/+$/, '');
    const directRes = await fetch(`${cleanBase}/api/tags`, {
      signal: AbortSignal.timeout(2200),
    });
    if (!directRes.ok) {
      return { ok: false, models: [], modelDetails: [], runningModels: [], error: `HTTP ${directRes.status}` };
    }
    const data = await directRes.json();
    const raw = Array.isArray(data?.models) ? data.models : [];
    const models = raw
      .map((m: { name?: string }) => String(m?.name || '').trim())
      .filter(Boolean);
    const modelDetails: OllamaModelDetail[] = raw
      .filter((m: { name?: string }) => Boolean(m?.name))
      .map((m: { name: string; size?: number; details?: { parameter_size?: string; quantization_level?: string; family?: string } }) => ({
        name: String(m.name),
        sizeGb: typeof m.size === 'number' ? Number((m.size / 1024 ** 3).toFixed(2)) : undefined,
        parameterSize: m.details?.parameter_size,
        quantization: m.details?.quantization_level,
        family: m.details?.family,
      }));
    return { ok: true, models, modelDetails, runningModels: [] };
  } catch (err) {
    return {
      ok: false,
      models: [],
      modelDetails: [],
      runningModels: [],
      error: err instanceof Error ? err.message : 'Ollama server unreachable',
    };
  }
}
