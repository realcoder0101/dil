import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY sazlanmandyr.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

type UiLang = 'tk' | 'ru' | 'en';

function normalizeUiLang(val: unknown): UiLang {
  return val === 'ru' || val === 'en' ? val : 'tk';
}

function getLinguistInstruction(uiLang: UiLang = 'tk'): string {
  if (uiLang === 'ru') {
    return `Ты высокоточный и опытный преподаватель-лингвист английского языка (Русский / Туркменский / Английский).
Пиши все русские переводы и объяснения грамотным литературным русским языком, а туркменские переводы — чистым литературным туркменским (ä, ö, ü, ý, ž, ň, ş, ç).
Точно определяй уровни CEFR (A1, A2, B1, B2, C1, C2).`;
  }
  if (uiLang === 'en') {
    return `You are a highly accurate, experienced English linguist and TOEFL/CEFR educator.
Provide clear, concise English definitions and explanations (and accurate Turkmen/Russian translations when requested in schema fields).
Assign CEFR levels (A1, A2, B1, B2, C1, C2) strictly according to international standards.`;
  }
  return `Sen örän takyk we tejribeli Iňlis–Türkmen dilçisi hem-de terjimeçisi.
Ähli türkmençe terjimeleri we düşündirişleri arassa, edebi we takyk Türkmen dilinde ýaz (türkmen elipbiýiniň harplaryny dogry ulan: ä, ö, ü, ý, ž, ň, ş, ç).
Türkçe (ğ, ı, ş) ýa-da özbekçe (o', g') sözleri ýa-da garyşyk aňlatmalary ulanma; diňe hakyky türkmençe sözleri we grammatik gurluşlary ber.
Eger iňlis sözüniň birnäçe esasy manysy bar bolsa, iň takyk we köp ulanylýan manylaryny ber.
CEFR derejelerini (A1, A2, B1, B2, C1, C2) halkara iňlis dili standartlaryna görä dogry kesgitle.`;
}

const TURKMEN_LINGUIST_INSTRUCTION = getLinguistInstruction('tk');

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT')
  );
}

function formatApiError(err: unknown, fallbackMsg: string): { status: number; error: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return {
      status: 503,
      error:
        'Terjime hyzmatynda häzir wagtlaýyn ýük köp (503). Birnäçe sekuntdan gaýtadan synanyşyň ýa-da «El bilen goş» düwmesini ulanyň.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      error: 'Sorag çägi wagtlaýyn doldy (429). Az salym garaşyp gaýtadan synanyşyň.',
    };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      error: 'API açary nädogry ýa-da rugsat ýok. Settings > Secrets bölüminden GEMINI_API_KEY-i barlaň.',
    };
  }
  return { status: 500, error: fallbackMsg };
}

function normalizeCefr(val: unknown): 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' {
  const s = String(val ?? '').trim().toUpperCase();
  if (s === 'A1' || s === 'A2' || s === 'B1' || s === 'B2' || s === 'C1' || s === 'C2') {
    return s;
  }
  return 'B1';
}

function extractUniqueTokens(text: string): string[] {
  const matches = text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) ?? [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const m of matches) {
    const norm = m.toLowerCase().replace(/’/g, "'").replace(/^['-]+|['-]+$/g, '');
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      result.push(norm);
    }
  }
  return result;
}

async function generateWithRetry(
  ai: GoogleGenAI,
  contents: unknown,
  config: Record<string, unknown>
) {
  const attempts: Array<{ model: string; useThinking: boolean; delayMs: number }> = [
    { model: 'gemini-3.1-flash-lite', useThinking: false, delayMs: 0 },
    { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 200 },
    { model: 'gemini-3.1-flash-lite', useThinking: false, delayMs: 600 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }
    try {
      const finalConfig = { ...config };
      if (!attempt.useThinking) {
        delete finalConfig.thinkingConfig;
      }
      return await ai.models.generateContent({
        model: attempt.model,
        contents: contents as never,
        config: finalConfig,
      });
    } catch (err) {
      lastError = err;
      if (!isTransientError(err)) {
        throw err;
      }
    }
  }
  throw lastError;
}

async function fillMissingGlossaryTokensBatch(
  ai: GoogleGenAI,
  batch: string[],
  contextSnippet: string,
  uiLang: UiLang = 'tk'
) {
  if (batch.length === 0) return [];
  const prompt = `For EACH of the following English words (do not skip any, total ${batch.length} words), provide accurate translations and pronunciation.
CRITICAL RULE: Put the exact word from the list (lowercase) in "word", and its dictionary base form in "lemma".
Provide: word, lemma, partOfSpeech, level (A1..C2), tk (accurate Turkmen translation), ru (accurate Russian translation), en (concise English definition), transcription (IPA), phoneticGuide (readable pronunciation guide).
Context: "${contextSnippet.slice(0, 1000)}"
WORDS LIST: ${JSON.stringify(batch)}`;

  try {
    const res = await generateWithRetry(ai, prompt, {
      systemInstruction: getLinguistInstruction(uiLang),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            word: { type: Type.STRING },
            lemma: { type: Type.STRING },
            partOfSpeech: { type: Type.STRING },
            level: { type: Type.STRING },
            tk: { type: Type.STRING },
            ru: { type: Type.STRING },
            en: { type: Type.STRING },
            transcription: { type: Type.STRING },
            phoneticGuide: { type: Type.STRING },
          },
          required: ['word', 'lemma', 'partOfSpeech', 'level', 'tk', 'ru', 'en', 'transcription', 'phoneticGuide'],
        },
      },
    });
    const arr = JSON.parse((res.text ?? '[]').trim());
    return Array.isArray(arr) ? arr : [];
  } catch (err) {
    console.warn('Could not fill missing glossary tokens batch:', err);
    return [];
  }
}

async function fillMissingGlossaryTokens(
  ai: GoogleGenAI,
  missingTokens: string[],
  contextSnippet: string,
  uiLang: UiLang = 'tk'
) {
  if (missingTokens.length === 0) return [];
  const capped = missingTokens.slice(0, 450);
  const chunkSize = 45;
  const chunks: string[][] = [];
  for (let i = 0; i < capped.length; i += chunkSize) {
    chunks.push(capped.slice(i, i + chunkSize));
  }

  const allResults: Array<Record<string, unknown>> = [];
  for (let i = 0; i < chunks.length; i += 2) {
    const pair = chunks.slice(i, i + 2);
    const pairResults = await Promise.all(
      pair.map((chunk) => fillMissingGlossaryTokensBatch(ai, chunk, contextSnippet, uiLang))
    );
    for (const r of pairResults) {
      allResults.push(...r);
    }
  }
  return allResults;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      online: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // 1. Analyze an English word (or short phrase) -> Turkmen, Russian & English meanings, CEFR level, IPA, examples
  app.post('/api/word/analyze', async (req, res) => {
    try {
      const rawWord = String(req.body?.word ?? '').trim();
      const contextSentence = String(req.body?.contextSentence ?? '').trim();
      const uiLang = normalizeUiLang(req.body?.uiLang);

      if (!rawWord) {
        return res.status(400).json({ error: 'Söz boş bolmaly däl.' });
      }

      const noteLangHint =
        uiLang === 'ru'
          ? 'Write pronunciationNote and otherMeanings in Russian.'
          : uiLang === 'en'
          ? 'Write pronunciationNote and otherMeanings in clear English.'
          : 'Write pronunciationNote and otherMeanings in clean Turkmen.';

      const ai = getAiClient();
      const prompt = `Analyze the English word or phrase "${rawWord}"${contextSentence ? ` in context: "${contextSentence}"` : ''}.
Return:
- turkmenTranslation: accurate Turkmen translation
- russianTranslation: accurate Russian translation
- englishDefinition: clear English definition (1 short line)
- CEFR level (A1, A2, B1, B2, C1, or C2)
- IPA transcription and phoneticGuide
- ${noteLangHint}
- 2 example sentences with "en", "tk" (Turkmen), and "ru" (Russian).`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            word: { type: Type.STRING },
            partOfSpeech: { type: Type.STRING },
            level: { type: Type.STRING },
            turkmenTranslation: { type: Type.STRING },
            russianTranslation: { type: Type.STRING },
            englishDefinition: { type: Type.STRING },
            otherMeanings: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            transcription: { type: Type.STRING },
            phoneticGuide: { type: Type.STRING },
            pronunciationNote: { type: Type.STRING },
            examples: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  en: { type: Type.STRING },
                  tk: { type: Type.STRING },
                  ru: { type: Type.STRING },
                },
                required: ['en', 'tk', 'ru'],
              },
            },
          },
          required: [
            'word',
            'partOfSpeech',
            'level',
            'turkmenTranslation',
            'russianTranslation',
            'englishDefinition',
            'otherMeanings',
            'transcription',
            'phoneticGuide',
            'pronunciationNote',
            'examples',
          ],
        },
      });

      const data = JSON.parse((response.text ?? '{}').trim());
      data.level = normalizeCefr(data.level);
      return res.json(data);
    } catch (error) {
      console.error('Error in /api/word/analyze:', error);
      const formatted = formatApiError(error, 'Söz derňelende näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 2. Analyze an English excerpt -> sentences (tk + ru), full translations, 100% token coverage glossary (tk + ru + en)
  app.post('/api/text/analyze', async (req, res) => {
    try {
      const rawText = String(req.body?.text ?? '').trim();
      const title = String(req.body?.title ?? '').trim();
      const uiLang = normalizeUiLang(req.body?.uiLang);

      if (!rawText) {
        return res.status(400).json({ error: 'Tekst boş bolmaly däl.' });
      }

      const clippedText = rawText.slice(0, 14000);
      const uniqueTokens = extractUniqueTokens(clippedText).slice(0, 450);

      const ai = getAiClient();
      const prompt = `Analyze the following English text accurately and fast:
1) Produce a concise title.
2) Split the text into sentences; for each sentence provide en (English), tk (accurate Turkmen translation), and ru (accurate Russian translation).
3) Provide fullTranslation (fluent Turkmen translation), fullTranslationRu (fluent Russian translation), and fullTranslationEn (concise English summary).
4) Build glossaryEntries for the tokens below (including articles, pronouns, verbs, etc.):
   - word (EXACT lowercase form from list)
   - lemma (base dictionary word)
   - partOfSpeech
   - level (A1..C2)
   - tk (accurate Turkmen translation in context)
   - ru (accurate Russian translation in context)
   - en (concise English definition)
   - transcription (IPA)
   - phoneticGuide (readable pronunciation guide)

GLOSSARY TOKENS (${uniqueTokens.length} words):
${JSON.stringify(uniqueTokens.slice(0, 100))}

TEXT:
${clippedText}`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            fullTranslation: { type: Type.STRING },
            fullTranslationRu: { type: Type.STRING },
            fullTranslationEn: { type: Type.STRING },
            sentences: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  en: { type: Type.STRING },
                  tk: { type: Type.STRING },
                  ru: { type: Type.STRING },
                },
                required: ['en', 'tk', 'ru'],
              },
            },
            glossaryEntries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  word: { type: Type.STRING },
                  lemma: { type: Type.STRING },
                  partOfSpeech: { type: Type.STRING },
                  level: { type: Type.STRING },
                  tk: { type: Type.STRING },
                  ru: { type: Type.STRING },
                  en: { type: Type.STRING },
                  transcription: { type: Type.STRING },
                  phoneticGuide: { type: Type.STRING },
                },
                required: ['word', 'lemma', 'partOfSpeech', 'level', 'tk', 'ru', 'en', 'transcription', 'phoneticGuide'],
              },
            },
          },
          required: ['title', 'fullTranslation', 'fullTranslationRu', 'fullTranslationEn', 'sentences', 'glossaryEntries'],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      if (title) {
        parsed.title = title;
      }

      const entriesMap = new Map<string, Record<string, unknown>>();
      const absorbEntries = (items: unknown[]) => {
        for (const item of items) {
          if (item && typeof item === 'object') {
            const rec = item as Record<string, unknown>;
            if (rec.word && (rec.tk || rec.ru)) {
              const key = String(rec.word).toLowerCase().replace(/’/g, "'").replace(/^['-]+|['-]+$/g, '').trim();
              if (key) {
                entriesMap.set(key, {
                  ...rec,
                  word: key,
                  level: normalizeCefr(rec.level),
                });
              }
            }
          }
        }
      };

      if (Array.isArray(parsed.glossaryEntries)) {
        absorbEntries(parsed.glossaryEntries);
      }

      const sentenceTokens = Array.isArray(parsed.sentences)
        ? extractUniqueTokens(parsed.sentences.map((s: { en?: string }) => s?.en || '').join(' '))
        : [];
      const allTargetTokens = Array.from(new Set([...uniqueTokens, ...sentenceTokens])).slice(0, 450);

      let missing = allTargetTokens.filter((t) => !entriesMap.has(t));
      if (missing.length > 0) {
        const filled = await fillMissingGlossaryTokens(ai, missing, clippedText, uiLang);
        absorbEntries(filled);
        missing = allTargetTokens.filter((t) => !entriesMap.has(t));
        if (missing.length > 0 && missing.length <= 60) {
          const retried = await fillMissingGlossaryTokens(ai, missing, clippedText, uiLang);
          absorbEntries(retried);
        }
      }

      parsed.glossaryEntries = Array.from(entriesMap.values());
      return res.json(parsed);
    } catch (error) {
      console.error('Error in /api/text/analyze:', error);
      const formatted = formatApiError(error, 'Tekst derňelende näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 2b. OCR & analyze scanned PDF pages (image data URLs)
  app.post('/api/pdf/ocr-analyze', async (req, res) => {
    try {
      const images: Array<{ mimeType: string; data: string }> = Array.isArray(req.body?.images)
        ? req.body.images.slice(0, 4)
        : [];
      const title = String(req.body?.title ?? '').trim();
      const uiLang = normalizeUiLang(req.body?.uiLang);

      if (images.length === 0) {
        return res.status(400).json({ error: 'PDF sahypa şekilleri iberilmedi.' });
      }

      const ai = getAiClient();
      const parts = [
        ...images.map((img) => ({
          inlineData: {
            mimeType: img.mimeType || 'image/jpeg',
            data: img.data,
          },
        })),
        {
          text: `Read all English text and example sentences in these PDF page images (OCR):
1) Write clean extracted English rawText.
2) Create a short title.
3) Split into sentences and provide each sentence in English (en), accurate Turkmen (tk), and natural Russian (ru).
4) Provide fullTranslation (Turkmen), fullTranslationRu (Russian), and fullTranslationEn (English concise summary).
5) Provide glossaryEntries for all unique English words: word (lowercase as in text), lemma, partOfSpeech, level (A1..C2), tk (Turkmen), ru (Russian), en (concise English definition), transcription (IPA), phoneticGuide.`,
        },
      ];

      const response = await generateWithRetry(ai, [{ role: 'user', parts }], {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            rawText: { type: Type.STRING },
            fullTranslation: { type: Type.STRING },
            fullTranslationRu: { type: Type.STRING },
            fullTranslationEn: { type: Type.STRING },
            sentences: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  en: { type: Type.STRING },
                  tk: { type: Type.STRING },
                  ru: { type: Type.STRING },
                },
                required: ['en', 'tk', 'ru'],
              },
            },
            glossaryEntries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  word: { type: Type.STRING },
                  lemma: { type: Type.STRING },
                  partOfSpeech: { type: Type.STRING },
                  level: { type: Type.STRING },
                  tk: { type: Type.STRING },
                  ru: { type: Type.STRING },
                  en: { type: Type.STRING },
                  transcription: { type: Type.STRING },
                  phoneticGuide: { type: Type.STRING },
                },
                required: ['word', 'lemma', 'partOfSpeech', 'level', 'tk', 'ru', 'en', 'transcription', 'phoneticGuide'],
              },
            },
          },
          required: ['title', 'rawText', 'fullTranslation', 'fullTranslationRu', 'fullTranslationEn', 'sentences', 'glossaryEntries'],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      if (title) parsed.title = title;

      const entriesMap = new Map<string, Record<string, unknown>>();
      const absorbEntries = (items: unknown[]) => {
        for (const item of items) {
          if (item && typeof item === 'object') {
            const rec = item as Record<string, unknown>;
            if (rec.word && (rec.tk || rec.ru)) {
              const key = String(rec.word).toLowerCase().replace(/’/g, "'").replace(/^['-]+|['-]+$/g, '').trim();
              if (key) {
                entriesMap.set(key, {
                  ...rec,
                  word: key,
                  level: normalizeCefr(rec.level),
                });
              }
            }
          }
        }
      };

      if (Array.isArray(parsed.glossaryEntries)) {
        absorbEntries(parsed.glossaryEntries);
      }

      const extractedTokens = extractUniqueTokens(String(parsed.rawText ?? '')).slice(0, 400);
      let missing = extractedTokens.filter((t) => !entriesMap.has(t));
      if (missing.length > 0) {
        const filled = await fillMissingGlossaryTokens(ai, missing, String(parsed.rawText ?? ''), uiLang);
        absorbEntries(filled);
        missing = extractedTokens.filter((t) => !entriesMap.has(t));
        if (missing.length > 0 && missing.length <= 60) {
          const retried = await fillMissingGlossaryTokens(ai, missing, String(parsed.rawText ?? ''), uiLang);
          absorbEntries(retried);
        }
      }

      parsed.glossaryEntries = Array.from(entriesMap.values());
      return res.json(parsed);
    } catch (error) {
      console.error('Error in /api/pdf/ocr-analyze:', error);
      const formatted = formatApiError(error, 'Skanerlenen PDF sahypasy okalanda näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 2c. Batch-translate any missing English word tokens for reader hover + batch vocabulary addition
  app.post('/api/glossary/batch', async (req, res) => {
    try {
      const rawTokens: unknown[] = Array.isArray(req.body?.tokens) ? req.body.tokens : [];
      const context = String(req.body?.context ?? '').trim();
      const uiLang = normalizeUiLang(req.body?.uiLang);

      const cleaned = Array.from(
        new Set(
          rawTokens
            .map((t) => String(t ?? '').toLowerCase().replace(/’/g, "'").replace(/^['-]+|['-]+$/g, '').trim())
            .filter((t) => t.length > 0 && /^[a-z]+(?:['-][a-z]+)*$/.test(t))
        )
      ).slice(0, 450);

      if (cleaned.length === 0) {
        return res.json({ entries: [] });
      }

      const ai = getAiClient();
      const entriesMap = new Map<string, Record<string, unknown>>();
      const absorb = (items: unknown[]) => {
        for (const item of items) {
          if (item && typeof item === 'object') {
            const rec = item as Record<string, unknown>;
            if (rec.word && (rec.tk || rec.ru)) {
              const key = String(rec.word).toLowerCase().replace(/’/g, "'").replace(/^['-]+|['-]+$/g, '').trim();
              if (key) {
                entriesMap.set(key, {
                  ...rec,
                  word: key,
                  level: normalizeCefr(rec.level),
                });
              }
            }
          }
        }
      };

      const firstPass = await fillMissingGlossaryTokens(ai, cleaned, context, uiLang);
      absorb(firstPass);

      const remaining = cleaned.filter((t) => !entriesMap.has(t));
      if (remaining.length > 0 && remaining.length <= 60) {
        const secondPass = await fillMissingGlossaryTokens(ai, remaining, context, uiLang);
        absorb(secondPass);
      }

      return res.json({ entries: Array.from(entriesMap.values()) });
    } catch (error) {
      console.error('Error in /api/glossary/batch:', error);
      const formatted = formatApiError(error, 'Sözler terjime edilende näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 2d. Batch-localize existing saved vocabulary words (fills turkmenTranslation, russianTranslation, englishDefinition, examples[].tk/ru)
  app.post('/api/words/localize-batch', async (req, res) => {
    try {
      const items: Array<{
        id: string;
        word: string;
        partOfSpeech?: string;
        turkmenTranslation?: string;
        russianTranslation?: string;
        englishDefinition?: string;
        examples?: Array<{ en: string; tk?: string; ru?: string }>;
        exampleEn?: string;
      }> = Array.isArray(req.body?.words) ? req.body.words.slice(0, 40) : [];

      if (items.length === 0) {
        return res.json({ items: [] });
      }

      const ai = getAiClient();
      const compactInput = items.map((it) => {
        const examplesArr = Array.isArray(it.examples) && it.examples.length > 0
          ? it.examples.slice(0, 2)
          : it.exampleEn
          ? [{ en: String(it.exampleEn), tk: '', ru: '' }]
          : [];
        return {
          id: String(it.id),
          word: String(it.word),
          partOfSpeech: String(it.partOfSpeech || ''),
          tk: String(it.turkmenTranslation || ''),
          ru: String(it.russianTranslation || ''),
          enDef: String(it.englishDefinition || ''),
          examplesEn: examplesArr.map((e) => String(e.en || '')).filter(Boolean),
        };
      });

      const prompt = `Localize each English vocabulary item into ALL THREE languages: Turkmen (tk), Russian (ru), and concise English definition (en).
If "tk" or "ru" or "enDef" is already provided, keep or refine its exact sense across all three languages.
For each item return:
- id (exact same id)
- turkmenTranslation (clean literary Turkmen translation using ä, ö, ü, ý, ž, ň, ş, ç)
- russianTranslation (accurate literary Russian translation matching part of speech)
- englishDefinition (concise 1-line clear English definition)
- examplesTk (array of Turkmen translations matching examplesEn in exact order)
- examplesRu (array of Russian translations matching examplesEn in exact order)

ITEMS:
${JSON.stringify(compactInput)}`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction('tk'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              turkmenTranslation: { type: Type.STRING },
              russianTranslation: { type: Type.STRING },
              englishDefinition: { type: Type.STRING },
              examplesTk: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              examplesRu: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'id',
              'turkmenTranslation',
              'russianTranslation',
              'englishDefinition',
              'examplesTk',
              'examplesRu',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '[]').trim());
      return res.json({ items: Array.isArray(parsed) ? parsed : [] });
    } catch (error) {
      console.error('Error in /api/words/localize-batch:', error);
      const formatted = formatApiError(error, 'Sözler terjime edilende näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 2e. Localize an existing analyzed text (fills fullTranslation/Ru/En, sentences[].tk/ru, glossary tk/ru/en)
  app.post('/api/text/localize', async (req, res) => {
    try {
      const sentencesEn: string[] = Array.isArray(req.body?.sentencesEn)
        ? req.body.sentencesEn.map((s: unknown) => String(s ?? '')).slice(0, 100)
        : [];
      const glossaryKeys: Array<{ key?: string; word: string; lemma?: string; tk?: string; ru?: string; en?: string }> = Array.isArray(
        req.body?.glossaryItems
      )
        ? req.body.glossaryItems.slice(0, 200)
        : [];

      const normalizedGlossaryItems = glossaryKeys.map((g) => ({
        key: String(g.key || g.word || '').toLowerCase().trim(),
        word: String(g.word || g.key || ''),
        tk: String(g.tk || ''),
        ru: String(g.ru || ''),
        en: String(g.en || ''),
      }));

      const ai = getAiClient();
      const prompt = `Translate the English sentences and glossary words below into ALL THREE languages (Turkmen, Russian, and concise English):
- fullTranslation: fluent literary Turkmen translation of all sentences combined (ä, ö, ü, ý, ž, ň, ş, ç)
- fullTranslationRu: fluent literary Russian translation of all sentences combined
- fullTranslationEn: concise 1-2 sentence English summary
- sentencesTk: array of Turkmen translations in exact 1-to-1 order matching sentencesEn
- sentencesRu: array of Russian translations in exact 1-to-1 order matching sentencesEn
- glossaryLocalized: array matching glossaryItems in full, with { key (exact same key), tk, ru, en }

sentencesEn:
${JSON.stringify(sentencesEn)}

glossaryItems:
${JSON.stringify(normalizedGlossaryItems)}`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction('tk'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            fullTranslation: { type: Type.STRING },
            fullTranslationRu: { type: Type.STRING },
            fullTranslationEn: { type: Type.STRING },
            sentencesTk: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            sentencesRu: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            glossaryLocalized: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  key: { type: Type.STRING },
                  tk: { type: Type.STRING },
                  ru: { type: Type.STRING },
                  en: { type: Type.STRING },
                },
                required: ['key', 'tk', 'ru', 'en'],
              },
            },
          },
          required: [
            'fullTranslation',
            'fullTranslationRu',
            'fullTranslationEn',
            'sentencesTk',
            'sentencesRu',
            'glossaryLocalized',
          ],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json(parsed);
    } catch (error) {
      console.error('Error in /api/text/localize:', error);
      const formatted = formatApiError(error, 'Tekst terjime edilende näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 3. Evaluate user's English translation or grammar answer with detailed localized explanation
  app.post('/api/game/evaluate', async (req, res) => {
    try {
      const { mode, promptTk, englishTemplate, userAnswer, expectedAnswers, uiLang: rawLang } = req.body ?? {};
      const uiLang = normalizeUiLang(rawLang);
      if (!userAnswer || !promptTk) {
        return res.status(400).json({ error: 'Jogap ýa-da sorag ýetmeýär.' });
      }

      const explanationLang =
        uiLang === 'ru'
          ? 'Write explanationTk and grammarTipTk in clear Russian.'
          : uiLang === 'en'
          ? 'Write explanationTk and grammarTipTk in clear English.'
          : 'Write explanationTk and grammarTipTk in clean Turkmen.';

      const ai = getAiClient();
      const prompt = `Evaluate this English student answer fairly and accurately.
Mode: ${mode === 'fill_blank' ? 'Grammar Fill-in-Blank' : 'Sentence Translation to English'}
Prompt: "${promptTk}"
${englishTemplate ? `English template: "${englishTemplate}"` : ''}
Expected acceptable answers: ${JSON.stringify(expectedAnswers ?? [])}
Student answer: "${userAnswer}"

If the student's answer is grammatically and semantically correct (even using an acceptable synonym/contraction), set isCorrect = true.
${explanationLang}`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isCorrect: { type: Type.BOOLEAN },
            correctedAnswer: { type: Type.STRING },
            explanationTk: { type: Type.STRING },
            grammarTipTk: { type: Type.STRING },
          },
          required: ['isCorrect', 'correctedAnswer', 'explanationTk', 'grammarTipTk'],
        },
      });

      const result = JSON.parse((response.text ?? '{}').trim());
      return res.json(result);
    } catch (error) {
      console.error('Error in /api/game/evaluate:', error);
      const formatted = formatApiError(error, 'Jogap barlananda näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 4. Generate custom localized->English & Grammar Fill-in-Blank questions (supports unit topic + CEFR level)
  app.post('/api/game/generate-grammar', async (req, res) => {
    try {
      const words: Array<{ word: string; tk: string }> = Array.isArray(req.body?.words) ? req.body.words : [];
      const count = Math.min(Number(req.body?.count) || 6, 12);
      const unitTopic = String(req.body?.unitTopic ?? '').trim();
      const targetLevel = req.body?.level ? normalizeCefr(req.body.level) : undefined;
      const uiLang = normalizeUiLang(req.body?.uiLang);

      const ai = getAiClient();
      const vocabHint = words.length
        ? `Use these target vocabulary words when natural: ${words.slice(0, 15).map((w) => `${w.word} (${w.tk})`).join(', ')}.`
        : 'Use practical English vocabulary and verb tenses.';
      const topicHint = unitTopic
        ? `Tie the exercises directly to Raymond Murphy "Essential Grammar in Use" topic: "${unitTopic}"${targetLevel ? ` (CEFR: ${targetLevel})` : ''}.`
        : '';

      const explanationTarget =
        uiLang === 'ru'
          ? 'Write promptTk/explanationTk in Russian (or fill promptRu/explanationRu with Russian AND promptTk/explanationTk in Turkmen).'
          : uiLang === 'en'
          ? 'Write promptTk (use clear English instruction/translation cue) and explanationTk in clear English (and fill explanationEn).'
          : 'Write promptTk and explanationTk in clean Turkmen.';

      const prompt = `Create ${count} English grammar and translation exercises (half "translate_tk_to_en", half "fill_blank").
${topicHint}
${vocabHint}
${explanationTarget}
For each item provide:
- type: "translate_tk_to_en" or "fill_blank"
- promptTk: source sentence to translate or cue/meaning
- promptRu: Russian equivalent of promptTk
- englishTemplate: English sentence with ___ blank (only for "fill_blank")
- hint: brief helpful clue
- expectedAnswers: array of acceptable English answers
- explanationTk: thorough grammar explanation
- explanationRu: Russian grammar explanation
- explanationEn: English grammar explanation
- topic: grammar topic name
- level: ${targetLevel || 'A1, A2, B1, or B2'}
- targetWord: primary English word tested (if applicable)`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING },
              promptTk: { type: Type.STRING },
              promptRu: { type: Type.STRING },
              englishTemplate: { type: Type.STRING },
              hint: { type: Type.STRING },
              expectedAnswers: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              explanationTk: { type: Type.STRING },
              explanationRu: { type: Type.STRING },
              explanationEn: { type: Type.STRING },
              topic: { type: Type.STRING },
              level: { type: Type.STRING },
              targetWord: { type: Type.STRING },
            },
            required: ['type', 'promptTk', 'expectedAnswers', 'explanationTk', 'topic'],
          },
        },
      });

      const items = JSON.parse((response.text ?? '[]').trim());
      return res.json({ questions: items });
    } catch (error) {
      console.error('Error in /api/game/generate-grammar:', error);
      const formatted = formatApiError(error, 'Soraglar döredilende näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 5. Generate a fresh, non-repeating 6-section Grammar Challenge Test (Beginner -> Advanced / TOEFL)
  app.post('/api/grammar/generate-challenge', async (req, res) => {
    try {
      const unitId = String(req.body?.unitId ?? 'u-1-2').trim();
      const unitRange = String(req.body?.unitRange ?? 'Units 1–2').trim();
      const unitTitleEn = String(req.body?.unitTitleEn ?? '').trim();
      const unitTitleTk = String(req.body?.unitTitleTk ?? '').trim();
      const difficulty = String(req.body?.difficulty ?? 'Intermediate').trim();
      const nextTestNumber = Number(req.body?.nextTestNumber) || 1;
      const uiLang = normalizeUiLang(req.body?.uiLang);
      const seenPrompts: string[] = Array.isArray(req.body?.seenPrompts)
        ? req.body.seenPrompts.map((p: unknown) => String(p)).slice(0, 60)
        : [];

      const difficultyDescriptions: Record<string, string> = {
        Beginner: 'A1 beginner — simple everyday sentences, clear patterns, core vocabulary.',
        Elementary: 'A1–A2 level — daily and study context, basic exceptions.',
        'Pre-Intermediate': 'A2+ level — longer sentences, prepositions, question word order.',
        Intermediate: 'B1 level — TOEFL entry academic vocabulary, compound subjects, tense coherence.',
        'Upper-Intermediate': 'B2 level — academic passages, subtle grammar traps, TOEFL 5.0 preparation.',
        Advanced: 'C1 / Advanced TOEFL level — complex subjects (neither...nor, uncountable nouns, together with, formal/academic structures), TOEFL 5.0–6.0 prep.',
      };

      const seenBlock =
        seenPrompts.length > 0
          ? `\nPREVIOUSLY USED SENTENCES (NEVER REPEAT ANY OF THESE — EVERY ITEM MUST BE BRAND NEW):\n${JSON.stringify(seenPrompts)}`
          : '';

      const langDirective =
        uiLang === 'ru'
          ? 'Write all instructions (introTk, rulesTk, instructionsTk), translation prompts in Section F, and explanations (explanationTk) in clear Russian.'
          : uiLang === 'en'
          ? 'Write all instructions (introTk, rulesTk, instructionsTk), rewriting/meaning cues in Section F, and explanations (explanationTk) in clear English.'
          : 'Write all instructions (introTk, rulesTk, instructionsTk), translation prompts in Section F, and explanations (explanationTk) in clean Turkmen.';

      const ai = getAiClient();
      const prompt = `Create a NEW, NON-REPEATING 6-section grammar test based on Raymond Murphy "Essential Grammar in Use":
Unit: ${unitRange} — ${unitTitleEn} (${unitTitleTk})
Difficulty: ${difficulty} (${difficultyDescriptions[difficulty] || difficulty})
Test number: Test №${nextTestNumber}
Goal: Student is preparing for TOEFL 5.0+.
${seenBlock}

Strictly follow this 6-section structure (sections: A, B, C, D, E, F):
- A) Choose / Fill the correct form (5 items, 1–2 points each)
- B) Transformation / Contracted or Negative forms (4 items, 1 point each)
- C) Make questions (4 items, 2 points each — e.g. "(why / neither of your classmates / present / today)")
- D) Write short answers (4 items, 1 point each — e.g. "(Yes)" / "(No)")
- E) Find and correct the mistakes (4 items, 2 points each)
- F) Translate / Rewrite into academic English (3 items, 2 points each)

${langDirective}
For each item provide: prompt, points (1 or 2), expectedAnswers (valid English answers array), explanationTk.`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            cefrLabel: { type: Type.STRING },
            introTk: { type: Type.STRING },
            rulesTk: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            sections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  code: { type: Type.STRING },
                  title: { type: Type.STRING },
                  instructionsTk: { type: Type.STRING },
                  items: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        prompt: { type: Type.STRING },
                        subPromptTk: { type: Type.STRING },
                        points: { type: Type.NUMBER },
                        expectedAnswers: {
                          type: Type.ARRAY,
                          items: { type: Type.STRING },
                        },
                        explanationTk: { type: Type.STRING },
                      },
                      required: ['prompt', 'points', 'expectedAnswers', 'explanationTk'],
                    },
                  },
                },
                required: ['code', 'title', 'instructionsTk', 'items'],
              },
            },
          },
          required: ['title', 'cefrLabel', 'introTk', 'rulesTk', 'sections'],
        },
      });

      const raw = JSON.parse((response.text ?? '{}').trim());
      const now = Date.now();
      const rawSections = Array.isArray(raw.sections) ? raw.sections : [];

      let grandTotal = 0;
      const sections = rawSections.map((sec: Record<string, unknown>, sIdx: number) => {
        const rawItems = Array.isArray(sec.items) ? sec.items : [];
        let secTotal = 0;
        const items = rawItems.map((it: Record<string, unknown>, iIdx: number) => {
          const pts = Math.max(1, Math.min(4, Math.round(Number(it.points) || 1)));
          secTotal += pts;
          return {
            id: `ch-${unitId}-${now}-s${sIdx}-i${iIdx}`,
            prompt: String(it.prompt ?? ''),
            subPromptTk: it.subPromptTk ? String(it.subPromptTk) : undefined,
            points: pts,
            expectedAnswers: Array.isArray(it.expectedAnswers)
              ? it.expectedAnswers.map((a: unknown) => String(a))
              : [],
            explanationTk: String(it.explanationTk ?? ''),
          };
        });
        grandTotal += secTotal;
        return {
          code: String(sec.code || String.fromCharCode(65 + sIdx)),
          title: String(sec.title || 'Exercises'),
          instructionsTk: String(sec.instructionsTk || ''),
          totalPoints: secTotal,
          items,
        };
      });

      return res.json({
        test: {
          id: `ch-${unitId}-${difficulty.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${now}`,
          unitId,
          unitRange,
          difficulty,
          testNumber: nextTestNumber,
          title: String(raw.title || `${difficulty} Grammar Test №${nextTestNumber} — ${unitRange}`),
          cefrLabel: String(raw.cefrLabel || difficulty),
          totalPoints: grandTotal,
          introTk: String(raw.introTk || ''),
          rulesTk: Array.isArray(raw.rulesTk)
            ? raw.rulesTk.map((r: unknown) => String(r))
            : ['Do not use machine translation.', 'Read every question carefully.'],
          sections,
          createdAt: now,
          source: 'online',
        },
      });
    } catch (error) {
      console.error('Error in /api/grammar/generate-challenge:', error);
      const formatted = formatApiError(error, 'Täze synag döredilende näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 6. Grade a multi-section Grammar Challenge Test item-by-item with detailed localized explanations
  app.post('/api/grammar/grade-challenge', async (req, res) => {
    try {
      const testTitle = String(req.body?.testTitle ?? 'Grammar Test');
      const difficulty = String(req.body?.difficulty ?? 'Intermediate');
      const unitRange = String(req.body?.unitRange ?? '');
      const uiLang = normalizeUiLang(req.body?.uiLang);
      const sections: Array<{
        code: string;
        title: string;
        instructionsTk: string;
        items: Array<{
          id: string;
          prompt: string;
          points: number;
          expectedAnswers: string[];
          explanationTk: string;
        }>;
      }> = Array.isArray(req.body?.sections) ? req.body.sections : [];
      const userAnswers: Record<string, string> =
        req.body?.userAnswers && typeof req.body.userAnswers === 'object'
          ? req.body.userAnswers
          : {};

      if (sections.length === 0) {
        return res.status(400).json({ error: 'Synag soraglary tapylmady.' });
      }

      const itemsFlat = sections.flatMap((sec) =>
        (sec.items || []).map((it) => ({
          sectionCode: sec.code,
          sectionTitle: sec.title,
          itemId: it.id,
          prompt: it.prompt,
          maxPoints: Math.max(1, Number(it.points) || 1),
          expectedAnswers: Array.isArray(it.expectedAnswers) ? it.expectedAnswers : [],
          fallbackExplanationTk: it.explanationTk || '',
          userAnswer: String(userAnswers[it.id] ?? '').trim(),
        }))
      );

      const feedbackLangDirective =
        uiLang === 'ru'
          ? 'Write explanationTk and overallAdviceTk in clear Russian.'
          : uiLang === 'en'
          ? 'Write explanationTk and overallAdviceTk in clear English.'
          : 'Write explanationTk and overallAdviceTk in clean Turkmen.';

      const ai = getAiClient();
      const prompt = `You are a strict and fair TOEFL English teacher. Student submitted:
Test: ${testTitle} (${difficulty} · ${unitRange})

Grade EVERY item:
- If grammatically and semantically correct (accept valid synonyms or contractions unless contractions were explicitly required), set isCorrect: true and earnedPoints: maxPoints.
- Award partial credit for multi-blank or partially correct answers.
- Empty answers get earnedPoints: 0, isCorrect: false.
- Provide exact correctedAnswer and explanationTk explaining why it is right/wrong.
- Provide overallAdviceTk tailored for reaching TOEFL 5.0+.
${feedbackLangDirective}

ITEMS AND STUDENT ANSWERS:
${JSON.stringify(
  itemsFlat.map((x) => ({
    itemId: x.itemId,
    section: `${x.sectionCode}) ${x.sectionTitle}`,
    prompt: x.prompt,
    maxPoints: x.maxPoints,
    expectedAnswers: x.expectedAnswers,
    userAnswer: x.userAnswer,
  }))
)}`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallAdviceTk: { type: Type.STRING },
            feedbacks: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  itemId: { type: Type.STRING },
                  isCorrect: { type: Type.BOOLEAN },
                  earnedPoints: { type: Type.NUMBER },
                  correctedAnswer: { type: Type.STRING },
                  explanationTk: { type: Type.STRING },
                },
                required: ['itemId', 'isCorrect', 'earnedPoints', 'correctedAnswer', 'explanationTk'],
              },
            },
          },
          required: ['overallAdviceTk', 'feedbacks'],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const feedbackMap = new Map<string, Record<string, unknown>>();
      if (Array.isArray(parsed.feedbacks)) {
        for (const f of parsed.feedbacks) {
          if (f?.itemId) feedbackMap.set(String(f.itemId), f);
        }
      }

      let scorePoints = 0;
      let maxPoints = 0;
      const sectionScores = new Map<string, { earned: number; max: number; label: string }>();

      const itemFeedbacks = itemsFlat.map((item) => {
        const aiFb = feedbackMap.get(item.itemId);
        const earned = aiFb
          ? Math.max(0, Math.min(item.maxPoints, Math.round(Number(aiFb.earnedPoints) || 0)))
          : 0;
        const isCorrect = aiFb ? Boolean(aiFb.isCorrect) : false;
        scorePoints += earned;
        maxPoints += item.maxPoints;

        const secKey = item.sectionCode;
        const prevSec = sectionScores.get(secKey) ?? {
          earned: 0,
          max: 0,
          label: `${item.sectionCode}) ${item.sectionTitle}`,
        };
        sectionScores.set(secKey, {
          earned: prevSec.earned + earned,
          max: prevSec.max + item.maxPoints,
          label: prevSec.label,
        });

        return {
          itemId: item.itemId,
          userAnswer: item.userAnswer || '—',
          isCorrect,
          earnedPoints: earned,
          maxPoints: item.maxPoints,
          correctedAnswer: String(aiFb?.correctedAnswer || item.expectedAnswers[0] || ''),
          explanationTk: String(aiFb?.explanationTk || item.fallbackExplanationTk || ''),
        };
      });

      const weakSections = Array.from(sectionScores.values())
        .filter((s) => s.max > 0 && s.earned / s.max < 0.8)
        .map((s) => s.label);

      return res.json({
        scorePoints,
        maxPoints,
        weakSections,
        overallAdviceTk: String(parsed.overallAdviceTk || ''),
        itemFeedbacks,
      });
    } catch (error) {
      console.error('Error in /api/grammar/grade-challenge:', error);
      const formatted = formatApiError(error, 'Synag barlananda näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // HMR is disabled in this environment; serve Vite's client API without opening a WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const hot = {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
  return hot;
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dilçi server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
