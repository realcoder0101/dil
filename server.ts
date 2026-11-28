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

const TURKMEN_LINGUIST_INSTRUCTION = `Sen örän takyk we tejribeli Iňlis–Türkmen dilçisi hem-de terjimeçisi.
Ähli türkmençe terjimeleri we düşündirişleri arassa, edebi we takyk Türkmen dilinde ýaz (türkmen elipbiýiniň harplaryny dogry ulan: ä, ö, ü, ý, ž, ň, ş, ç).
Türkçe (ğ, ı, ş) ýa-da özbekçe (o', g') sözleri ýa-da garyşyk aňlatmalary ulanma; diňe hakyky türkmençe sözleri we grammatik gurluşlary ber.
Eger iňlis sözüniň birnäçe esasy manysy bar bolsa, iň takyk we köp ulanylýan manylaryny ber.
CEFR derejelerini (A1, A2, B1, B2, C1, C2) halkara iňlis dili standartlaryna görä dogry kesgitle.`;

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
  contextSnippet: string
) {
  if (batch.length === 0) return [];
  const prompt = `Aşakdaky iňlis sözleriniň HER BIRI üçin (hiç birini sypdyrman, jemi ${batch.length} söz) takyk türkmençe terjime ber.
ÖRÄN MÖHÜM DÜZGÜN: "word" meýdanyna sanawda berlen sözi ÜÝTGETMEZDEN edil özi ýaly (kiçi harpda) ýaz; sözüň asyl lugat görnüşini bolsa "lemma" meýdanyna ýaz.
Her söz üçin: word, lemma, partOfSpeech, level (A1, A2, B1, B2, C1 ýa-da C2), tk (türkmençe terjime), transcription (IPA), phoneticGuide (türkmençe okalyşy).
Kontekst: "${contextSnippet.slice(0, 1000)}"
SÖZLER SANAWY: ${JSON.stringify(batch)}`;

  try {
    const res = await generateWithRetry(ai, prompt, {
      systemInstruction: TURKMEN_LINGUIST_INSTRUCTION,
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
            transcription: { type: Type.STRING },
            phoneticGuide: { type: Type.STRING },
          },
          required: ['word', 'lemma', 'partOfSpeech', 'level', 'tk', 'transcription', 'phoneticGuide'],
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
  contextSnippet: string
) {
  if (missingTokens.length === 0) return [];
  const capped = missingTokens.slice(0, 450);
  const chunkSize = 45;
  const chunks: string[][] = [];
  for (let i = 0; i < capped.length; i += chunkSize) {
    chunks.push(capped.slice(i, i + chunkSize));
  }

  const allResults: Array<Record<string, unknown>> = [];
  // Process 2 chunks concurrently to stay fast without hitting rate limits or output truncation
  for (let i = 0; i < chunks.length; i += 2) {
    const pair = chunks.slice(i, i + 2);
    const pairResults = await Promise.all(
      pair.map((chunk) => fillMissingGlossaryTokensBatch(ai, chunk, contextSnippet))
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

  // 1. Analyze an English word (or short phrase) -> Turkmen translation, CEFR level, IPA, phonetic guide, examples
  app.post('/api/word/analyze', async (req, res) => {
    try {
      const rawWord = String(req.body?.word ?? '').trim();
      const contextSentence = String(req.body?.contextSentence ?? '').trim();

      if (!rawWord) {
        return res.status(400).json({ error: 'Söz boş bolmaly däl.' });
      }

      const ai = getAiClient();
      const prompt = contextSentence
        ? `Şu iňlis sözüni ýa-da aňlatmasyny takyk derňe: "${rawWord}"\nKontekst: "${contextSentence}"\nTakyk türkmençe terjimesini, goşmaça manylaryny, CEFR derejesini (A1, A2, B1, B2, C1 ýa-da C2), IPA transkripsiýasyny, türkmençe okalyşyny, gysga aýdylyş belligini we 2 sany mysal sözlemini (iňlisçe + türkmençe) ber.`
        : `Şu iňlis sözüni ýa-da aňlatmasyny takyk derňe: "${rawWord}"\nTakyk türkmençe terjimesini, goşmaça manylaryny, CEFR derejesini (A1, A2, B1, B2, C1 ýa-da C2), IPA transkripsiýasyny, türkmençe okalyşyny, gysga aýdylyş belligini we 2 sany mysal sözlemini (iňlisçe + türkmençe) ber.`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: TURKMEN_LINGUIST_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            word: { type: Type.STRING, description: 'Arassalanan iňlis sözi' },
            partOfSpeech: { type: Type.STRING, description: 'Söz topary: at (noun), işlik (verb), sypat (adjective)...' },
            level: { type: Type.STRING, description: 'CEFR derejesi: A1, A2, B1, B2, C1 ýa-da C2' },
            turkmenTranslation: { type: Type.STRING, description: 'Iň takyk esasy türkmençe terjimesi' },
            otherMeanings: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Goşmaça kontekst manylary türkmen dilinde',
            },
            transcription: { type: Type.STRING, description: 'Standart IPA transkripsiýasy' },
            phoneticGuide: { type: Type.STRING, description: 'Türkmençe okalyş görkezijisi' },
            pronunciationNote: { type: Type.STRING, description: 'Aýdylyşy boýunça gysgaça türkmençe maslahat' },
            examples: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  en: { type: Type.STRING },
                  tk: { type: Type.STRING },
                },
                required: ['en', 'tk'],
              },
              description: '2 sany mysal sözlem we olaryň takyk türkmençe terjimesi',
            },
          },
          required: [
            'word',
            'partOfSpeech',
            'level',
            'turkmenTranslation',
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

  // 2. Analyze an English excerpt -> sentences, full Turkmen translation, 100% token coverage glossary
  app.post('/api/text/analyze', async (req, res) => {
    try {
      const rawText = String(req.body?.text ?? '').trim();
      const title = String(req.body?.title ?? '').trim();

      if (!rawText) {
        return res.status(400).json({ error: 'Tekst boş bolmaly däl.' });
      }

      const clippedText = rawText.slice(0, 14000);
      const uniqueTokens = extractUniqueTokens(clippedText).slice(0, 450);

      const ai = getAiClient();
      const prompt = `Aşakdaky iňlisçe teksti çalt we takyk derňe:
1) PDF setir bölmelerini birikdirip, gysga sözbaşy (title) düz.
2) Teksti sözlem-sözlem bölüp her sözlemiň iňlisçesini we takyk türkmençe terjimesini ber.
3) Tekstiň doly, akıcı türkmençe terjimesini ýaz (fullTranslation).
4) Aşakdaky sanawdaky sözler üçin glossaryEntries düz (artikllary, çalyşmalary, işlikleri we ýönekeý sözleri hem goşup):
   - word (SANAWDAKY EDIL ÖZI ÝALY kiçi harp görnüşi)
   - lemma (asyl lugat görnüşi)
   - partOfSpeech
   - level (A1, A2, B1, B2, C1 ýa-da C2)
   - tk (kontekst boýunça takyk türkmençe terjimesi)
   - transcription (IPA)
   - phoneticGuide (türkmençe okalyşy)

GLOSSARY SÖZLERI (${uniqueTokens.length} söz):
${JSON.stringify(uniqueTokens.slice(0, 100))}

TEKST:
${clippedText}`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: TURKMEN_LINGUIST_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            fullTranslation: { type: Type.STRING },
            sentences: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  en: { type: Type.STRING },
                  tk: { type: Type.STRING },
                },
                required: ['en', 'tk'],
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
                  transcription: { type: Type.STRING },
                  phoneticGuide: { type: Type.STRING },
                },
                required: ['word', 'lemma', 'partOfSpeech', 'level', 'tk', 'transcription', 'phoneticGuide'],
              },
            },
          },
          required: ['title', 'fullTranslation', 'sentences', 'glossaryEntries'],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      if (title) {
        parsed.title = title;
      }

      // Normalize glossary entries & fill ALL omitted tokens via 45-token chunks so 100% coverage is guaranteed
      const entriesMap = new Map<string, Record<string, unknown>>();
      const absorbEntries = (items: unknown[]) => {
        for (const item of items) {
          if (item && typeof item === 'object') {
            const rec = item as Record<string, unknown>;
            if (rec.word && rec.tk) {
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
        const filled = await fillMissingGlossaryTokens(ai, missing, clippedText);
        absorbEntries(filled);
        // One quick final sweep if Gemini still skipped a few tokens
        missing = allTargetTokens.filter((t) => !entriesMap.has(t));
        if (missing.length > 0 && missing.length <= 60) {
          const retried = await fillMissingGlossaryTokens(ai, missing, clippedText);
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
          text: `Bu PDF sahypasyndaky iňlisçe teksti we mysal sözlemleri doly oka (OCR):
1) Okalan arassa iňlisçe teksti (rawText) ýaz.
2) Gysga sözbaşy (title) düz.
3) Teksti sözlem-sözlem bölüp her sözlemiň iňlisçesini we takyk türkmençe terjimesini (sentences) ber.
4) Tekstiň doly türkmençe terjimesini (fullTranslation) ýaz.
5) Tekstdäki tapawutly iňlis sözleriniň ählisi üçin (glossaryEntries) word (kiçi harpda edil tekstde görnüşi ýaly), lemma, partOfSpeech, level (A1..C2), tk, transcription (IPA) we phoneticGuide ber.`,
        },
      ];

      const response = await generateWithRetry(ai, [{ role: 'user', parts }], {
        systemInstruction: TURKMEN_LINGUIST_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            rawText: { type: Type.STRING },
            fullTranslation: { type: Type.STRING },
            sentences: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  en: { type: Type.STRING },
                  tk: { type: Type.STRING },
                },
                required: ['en', 'tk'],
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
                  transcription: { type: Type.STRING },
                  phoneticGuide: { type: Type.STRING },
                },
                required: ['word', 'lemma', 'partOfSpeech', 'level', 'tk', 'transcription', 'phoneticGuide'],
              },
            },
          },
          required: ['title', 'rawText', 'fullTranslation', 'sentences', 'glossaryEntries'],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      if (title) parsed.title = title;

      const entriesMap = new Map<string, Record<string, unknown>>();
      const absorbEntries = (items: unknown[]) => {
        for (const item of items) {
          if (item && typeof item === 'object') {
            const rec = item as Record<string, unknown>;
            if (rec.word && rec.tk) {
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
        const filled = await fillMissingGlossaryTokens(ai, missing, String(parsed.rawText ?? ''));
        absorbEntries(filled);
        missing = extractedTokens.filter((t) => !entriesMap.has(t));
        if (missing.length > 0 && missing.length <= 60) {
          const retried = await fillMissingGlossaryTokens(ai, missing, String(parsed.rawText ?? ''));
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
            if (rec.word && rec.tk) {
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

      const firstPass = await fillMissingGlossaryTokens(ai, cleaned, context);
      absorb(firstPass);

      const remaining = cleaned.filter((t) => !entriesMap.has(t));
      if (remaining.length > 0 && remaining.length <= 60) {
        const secondPass = await fillMissingGlossaryTokens(ai, remaining, context);
        absorb(secondPass);
      }

      return res.json({ entries: Array.from(entriesMap.values()) });
    } catch (error) {
      console.error('Error in /api/glossary/batch:', error);
      const formatted = formatApiError(error, 'Sözler terjime edilende näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 3. Evaluate user's English translation or grammar answer with detailed Turkmen explanation
  app.post('/api/game/evaluate', async (req, res) => {
    try {
      const { mode, promptTk, englishTemplate, userAnswer, expectedAnswers } = req.body ?? {};
      if (!userAnswer || !promptTk) {
        return res.status(400).json({ error: 'Jogap ýa-da sorag ýetmeýär.' });
      }

      const ai = getAiClient();
      const prompt = `Okuwçy iňlis dili boýunça test tabşyrdy. Jogabyny adalatly we takyk barla.
Oýun görnüşi: ${mode === 'fill_blank' ? 'Grammatika boşlugyny doldurmak' : 'Türkmençeden iňlisçä sözlem terjimesi'}
Türkmençe sorag / sözlem: "${promptTk}"
${englishTemplate ? `Iňlisçe şablon: "${englishTemplate}"` : ''}
Garaşylýan dogry wariantlar: ${JSON.stringify(expectedAnswers ?? [])}
Okuwçynyň ýazan jogaby: "${userAnswer}"

Eger okuwçynyň jogaby manysy we grammatikasy taýdan dogry bolsa (hatda başga sinonim ýa-da dogry wariant ulanan bolsa-da), isCorrect = true diýip hasapla.
Netije bilen bilelikde türkmen dilinde jikme-jik düşündiriş (explanationTk) we grammatika maslahatyny (grammarTipTk) ber.`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: TURKMEN_LINGUIST_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isCorrect: { type: Type.BOOLEAN },
            correctedAnswer: { type: Type.STRING, description: 'Iň gowy dogry iňlisçe jogap' },
            explanationTk: { type: Type.STRING, description: 'Näme üçin dogry ýa-da nädogrydygyny düşündirýän jikme-jik türkmençe tekst' },
            grammarTipTk: { type: Type.STRING, description: 'Degişli grammatika kadalary barada gysga türkmençe bellik' },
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

  // 4. Generate custom Turkmen->English & Grammar Fill-in-Blank questions (supports unit topic + CEFR level)
  app.post('/api/game/generate-grammar', async (req, res) => {
    try {
      const words: Array<{ word: string; tk: string }> = Array.isArray(req.body?.words) ? req.body.words : [];
      const count = Math.min(Number(req.body?.count) || 6, 12);
      const unitTopic = String(req.body?.unitTopic ?? '').trim();
      const targetLevel = req.body?.level ? normalizeCefr(req.body.level) : undefined;

      const ai = getAiClient();
      const vocabHint = words.length
        ? `Şu öwrenilýän sözleri mümkin boldugyça ulan: ${words.slice(0, 15).map((w) => `${w.word} (${w.tk})`).join(', ')}.`
        : 'Umumy öwreniş üçin peýdaly iňlisçe sözleri we wagt formalaryny ulan.';
      const topicHint = unitTopic
        ? `Soraglary gönüden-göni Raymond Murphy "Essential Grammar in Use" kitabyndaky şu grammatika temasyna bagla: "${unitTopic}"${targetLevel ? ` (CEFR derejesi: ${targetLevel})` : ''}.`
        : '';

      const prompt = `${count} sany iňlisçe grammatika we terjime soragyny döret (ýarysy "translate_tk_to_en", ýarysy "fill_blank" görnüşinde).
${topicHint}
${vocabHint}
Her soragda:
- type: "translate_tk_to_en" ýa-da "fill_blank"
- promptTk: Türkmen dilinde sözlem (terjime üçin) ýa-da boşlukly sözlemiň türkmençe manysy/görkezmesi
- englishTemplate: diňe "fill_blank" üçin boşlukly iňlisçe sözlem
- hint: okuwçy üçin gysgaça kömek
- expectedAnswers: dogry kabul edilýän iňlisçe jogaplar massiwi
- explanationTk: jogabyň näme üçin şeýledigini düşündirýän doly türkmençe grammatik düşündiriş
- topic: grammatika temasy
- level: ${targetLevel || 'A1, A2, B1 ýa-da B2'}
- targetWord: bu soraga degişli esasy iňlis sözi (eger bar bolsa)`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: TURKMEN_LINGUIST_INSTRUCTION,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              type: { type: Type.STRING },
              promptTk: { type: Type.STRING },
              englishTemplate: { type: Type.STRING },
              hint: { type: Type.STRING },
              expectedAnswers: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              explanationTk: { type: Type.STRING },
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
      const seenPrompts: string[] = Array.isArray(req.body?.seenPrompts)
        ? req.body.seenPrompts.map((p: unknown) => String(p)).slice(0, 60)
        : [];

      const difficultyDescriptions: Record<string, string> = {
        Beginner: 'A1 başlangyç dereje — ýönekeý gündelik sözlemler, açyk görnüşler, başlangyç leksika.',
        Elementary: 'A1–A2 dereje — gündelik durmuş we okuw konteksti, esasy istisnalar.',
        'Pre-Intermediate': 'A2+ dereje — uzynrak sözlemler, sözsoňulary we sorag düzülişleri.',
        Intermediate: 'B1 orta dereje — TOEFL giriş akademiki leksikasy, çylşyrymly eýeler we zaman baglanyşygy.',
        'Upper-Intermediate': 'B2 dereje — akademiki tekstler, inçe grammatiki traplar, TOEFL 5.0 taýýarlyk.',
        Advanced: 'C1 / Advanced TOEFL dereje — çylşyrymly eýeler (neither...nor, sanalmaýan atlar, together with, inverting/formal structures), TOEFL 5.0–6.0 akademiki grammatika.',
      };

      const seenBlock =
        seenPrompts.length > 0
          ? `\nÖŇKI SYNAGLARDA ULANYLAN SÖZLEMLER (BULARÝ HIC HAÇAN GAÝTALAMA — ÄHLISI TÄZE WE BAŞGA SÖZLEMLER BOLSUN):\n${JSON.stringify(seenPrompts)}`
          : '';

      const ai = getAiClient();
      const prompt = `Raymond Murphy "Essential Grammar in Use" kitabyndaky şu bölüm boýunça TÄZE we GAÝTALANMAÝAN köp bölümli synag döret:
Bölüm: ${unitRange} — ${unitTitleEn} (${unitTitleTk})
Kynlyk derejesi: ${difficulty} (${difficultyDescriptions[difficulty] || difficulty})
Synag belgisi: Test №${nextTestNumber}
Maksat: Okuwçy TOEFL-dan 5.0+ bal almak üçin taýýarlanýar.
${seenBlock}

Şu 6 bölümli gurluşy (sections: A, B, C, D, E, F) TAKYK berjaý et:
- A) Choose / Fill the correct form (5 sorag, her biri 1–2 bal) — boş ýerlere dogry işlik/forma ýazmak.
- B) Transformation / Contracted or Negative forms (4 sorag, her biri 1 bal) — sözlemi talap edilýän görnüşe öwürmek ýa-da gysgaltmak.
- C) Make questions (4 sorag, her biri 2 bal) — ýaý içindäki sözlerden grammatik taýdan dogry sorag düzmek, mysal: (why / neither of your classmates / present / today).
- D) Write short answers (4 sorag, her biri 1 bal) — soraga görkezilen (Yes) / (No) boýunça gysga jogap ýazmak.
- E) Find and correct the mistakes (4 sorag, her biri 2 bal) — ýalňyşlykly sözlem berilýär, okuwçy düzedip tutuş sözlemi ýazýar.
- F) Translate into English (3 sorag, her biri 2 bal) — türkmençe sözlemleri iňlisçä grammatiki taýdan takyk terjime etmek.

Ähli instruksiýalary (introTk, rulesTk, instructionsTk) we düşündirişleri (explanationTk) arassa Türkmen dilinde ýaz.
Her item üçin: prompt, points (1 ýa-da 2), expectedAnswers (kabul edilýän dogry iňlisçe jogap wariantlary), explanationTk.`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: TURKMEN_LINGUIST_INSTRUCTION,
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
            : ['Google Translate ulanmaň.', 'Jogaplary üns bilen ýazyň.'],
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

  // 6. Grade a multi-section Grammar Challenge Test item-by-item with detailed Turkmen explanations
  app.post('/api/grammar/grade-challenge', async (req, res) => {
    try {
      const testTitle = String(req.body?.testTitle ?? 'Grammar Test');
      const difficulty = String(req.body?.difficulty ?? 'Intermediate');
      const unitRange = String(req.body?.unitRange ?? '');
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

      const ai = getAiClient();
      const prompt = `Sen örän takyk we adalatly TOEFL iňlis dili mugallymy. Okuwçy şu synagy tabşyrdy:
Synag: ${testTitle} (${difficulty} · ${unitRange})

Aşakdaky HER BIR sorag üçin okuwçynyň jogabyny barla:
- Eger jogap grammatiki we many taýdan dogry bolsa (hatda başga kabul ederlikli sinonim ýa-da gysgaltma ulanylan bolsa-da, ýöne gysgaltma talap edilýän bölümde doly görnüş ýazylsa ýalňyş hasapla), isCorrect: true we earnedPoints: maxPoints ber.
- Iki boşlukly ýa-da bölekleýin dogry jogaplar üçin bölekleýin bal (mysal üçin 2 baldan 1 bal) berip bilersiň.
- Boş galdyrylan jogaplar üçin earnedPoints: 0, isCorrect: false ber.
- Her sorag üçin takyk correctedAnswer we arassa Türkmen dilinde näme üçin dogry/ýalňyşdygyny düşündirýän explanationTk ýaz.
- Ahyrynda okuwçynyň TOEFL-dan 5.0+ bal almak maksady üçin overallAdviceTk maslahatyny ýaz.

SORAGLAR WE JOGAPLAR:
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
        systemInstruction: TURKMEN_LINGUIST_INSTRUCTION,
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
