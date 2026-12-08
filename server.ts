import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { AsyncLocalStorage } from 'node:async_hooks';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface AiRequestContext {
  providerMode: 'auto' | 'gemini' | 'ollama';
  ollamaUrl: string;
  ollamaModel: string;
  uiLang: UiLang;
}

const aiRequestStorage = new AsyncLocalStorage<AiRequestContext>();

function sanitizeOllamaUrl(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return s.replace(/\/+$/, '');
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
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

function normalizeReaderText(input: string): string {
  const lines = input
    .replace(/\r\n/g, '\n')
    .replace(/-\n([a-zA-Z])/g, '$1')
    .split('\n');

  const rebuilt: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i].replace(/[ \t]+/g, ' ').trim();
    if (!cur) {
      if (rebuilt.length && rebuilt[rebuilt.length - 1] !== '') rebuilt.push('');
      continue;
    }
    if (rebuilt.length === 0 || rebuilt[rebuilt.length - 1] === '') {
      rebuilt.push(cur);
      continue;
    }
    const prev = rebuilt[rebuilt.length - 1];
    const prevEndsSentence = /[.!?…:]["'’”)]*$/.test(prev);
    const prevIsHeading =
      /^(chapter|unit|lesson|part|section)\b/i.test(prev) &&
      prev.length < 70 &&
      !/[,;]$/.test(prev);
    if (prevEndsSentence || prevIsHeading) {
      rebuilt.push(cur);
    } else {
      rebuilt[rebuilt.length - 1] = `${prev} ${cur}`;
    }
  }
  return rebuilt.join('\n').trim();
}

function splitReaderSentences(input: string): string[] {
  const cleaned = normalizeReaderText(input);
  if (!cleaned) return [];
  const paragraphs = cleaned
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const sentences: string[] = [];
  const abbrevRe = /\b(?:Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|vs|etc|e\.g|i\.e|No|p|pp)\.$/i;

  for (const para of paragraphs) {
    let start = 0;
    for (let i = 0; i < para.length; i++) {
      const ch = para[i];
      if (ch === '.' || ch === '!' || ch === '?' || ch === '…') {
        let end = i;
        while (
          end + 1 < para.length &&
          (para[end + 1] === '.' ||
            para[end + 1] === '!' ||
            para[end + 1] === '?' ||
            para[end + 1] === '…')
        ) {
          end++;
        }
        // Keep decimal numbers intact (e.g. 41.50)
        if (
          ch === '.' &&
          end === i &&
          i > 0 &&
          /\d/.test(para[i - 1]) &&
          /\d/.test(para[i + 1] || '')
        ) {
          continue;
        }
        // Keep mid-sentence ellipsis intact unless followed by closing quote
        if (ch === '…' || (ch === '.' && end - i >= 2)) {
          const hasClosingQuoteBefore = /['’”"]/.test(para[end + 1] || '');
          if (!hasClosingQuoteBefore) {
            i = end;
            continue;
          }
        }
        let closeIdx = end + 1;
        while (closeIdx < para.length && /['’”"\)\]]/.test(para[closeIdx])) {
          closeIdx++;
        }
        if (closeIdx >= para.length) {
          const piece = para.slice(start).trim();
          if (piece) sentences.push(piece);
          start = para.length;
          break;
        }
        if (/\s/.test(para[closeIdx])) {
          const candidateUpToEnd = para.slice(start, end + 1);
          if (ch === '.' && abbrevRe.test(candidateUpToEnd)) {
            i = end;
            continue;
          }
          let nextNonSpace = closeIdx;
          while (nextNonSpace < para.length && /\s/.test(para[nextNonSpace])) nextNonSpace++;
          const nextChar = para[nextNonSpace] || '';
          const prevCharBeforeWS = para[closeIdx - 1];
          const closedQuote = /['’”"]/.test(prevCharBeforeWS);
          if (closedQuote && /[a-z]/.test(nextChar)) {
            i = closeIdx - 1;
            continue;
          }
          if (
            closedQuote &&
            /^(?:I\s+(?:say|said|ask|asked|reply|replied|tell|told|call|called|answer|answered|begin|began|whisper|shout|cry|cried)|[A-Z][a-z]+\s+(?:says|said|asks|asked|replies|replied|tells|told))\b/.test(
              para.slice(nextNonSpace)
            )
          ) {
            i = closeIdx - 1;
            continue;
          }
          if (/[A-Z0-9‘“"\(\[]/.test(nextChar) || nextChar === "'") {
            const piece = para.slice(start, closeIdx).trim();
            if (piece) sentences.push(piece);
            start = nextNonSpace;
            i = nextNonSpace - 1;
            continue;
          }
        }
        i = end;
      }
    }
    const tail = para.slice(start).trim();
    if (tail) sentences.push(tail);
  }
  return sentences;
}

function stripOllamaDecorations(raw: string): string {
  const noThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = noThink.match(/```(?:json|svg)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  return noThink;
}

function describeSchemaHint(schema: unknown, depth = 0): string {
  if (!schema || typeof schema !== 'object' || depth > 5) return 'any';
  const s = schema as Record<string, unknown>;
  if (s.type === Type.ARRAY) {
    return `[${describeSchemaHint(s.items, depth + 1)}]`;
  }
  if (s.type === Type.OBJECT && s.properties && typeof s.properties === 'object') {
    const entries = Object.entries(s.properties as Record<string, unknown>).map(
      ([k, v]) => `"${k}": ${describeSchemaHint(v, depth + 1)}`
    );
    return `{ ${entries.join(', ')} }`;
  }
  if (s.type === Type.INTEGER || s.type === Type.NUMBER) return 'number';
  if (s.type === Type.BOOLEAN) return 'boolean';
  return 'string';
}

function extractPromptFromContents(contents: unknown): {
  promptText: string;
  imagesBase64: string[];
} {
  if (typeof contents === 'string') {
    return { promptText: contents, imagesBase64: [] };
  }
  if (Array.isArray(contents)) {
    const parts: string[] = [];
    const imagesBase64: string[] = [];
    for (const item of contents) {
      if (typeof item === 'string') {
        parts.push(item);
      } else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        if (typeof obj.text === 'string') parts.push(obj.text);
        if (obj.inlineData && typeof obj.inlineData === 'object') {
          const inline = obj.inlineData as Record<string, unknown>;
          if (typeof inline.data === 'string') imagesBase64.push(inline.data);
        }
        if (Array.isArray(obj.parts)) {
          const sub = extractPromptFromContents(obj.parts);
          if (sub.promptText) parts.push(sub.promptText);
          imagesBase64.push(...sub.imagesBase64);
        }
      }
    }
    return { promptText: parts.join('\n\n'), imagesBase64 };
  }
  if (contents && typeof contents === 'object') {
    const obj = contents as Record<string, unknown>;
    if (Array.isArray(obj.parts)) {
      return extractPromptFromContents(obj.parts);
    }
  }
  return { promptText: String(contents ?? ''), imagesBase64: [] };
}

async function callOllamaGenerate(
  ctx: AiRequestContext,
  contents: unknown,
  config: Record<string, unknown>
): Promise<{ text: string }> {
  if (!ctx.ollamaUrl || !ctx.ollamaModel) {
    throw new Error('Ollama URL ýa-da model görkezilmedi.');
  }
  const { promptText, imagesBase64 } = extractPromptFromContents(contents);
  const wantsJson = config.responseMimeType === 'application/json';
  const schemaHint = config.responseSchema
    ? `\nReturn STRICT valid JSON matching this exact structure:\n${describeSchemaHint(config.responseSchema)}`
    : wantsJson
    ? '\nReturn STRICT valid JSON only.'
    : '';
  const systemText = String(
    config.systemInstruction || getLinguistInstruction(ctx.uiLang)
  );

  const userMsg: Record<string, unknown> = {
    role: 'user',
    content: `${promptText}${schemaHint}`,
  };
  if (imagesBase64.length > 0) {
    userMsg.images = imagesBase64;
  }

  const res = await fetch(`${ctx.ollamaUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: ctx.ollamaModel,
      stream: false,
      ...(wantsJson ? { format: 'json' } : {}),
      options: { temperature: 0.25 },
      messages: [
        { role: 'system', content: systemText },
        userMsg,
      ],
    }),
    signal: AbortSignal.timeout(90000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Ollama error (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as { message?: { content?: string }; response?: string };
  const rawContent = String(data?.message?.content ?? data?.response ?? '');
  const cleaned = stripOllamaDecorations(rawContent);
  return { text: cleaned };
}

async function resolveAutoOllamaContext(
  ctx?: AiRequestContext
): Promise<AiRequestContext | null> {
  const ollamaUrl = sanitizeOllamaUrl(ctx?.ollamaUrl) || 'http://127.0.0.1:11434';
  const configuredModel = ctx?.ollamaModel?.trim() || '';
  if (configuredModel) {
    return {
      providerMode: 'ollama',
      ollamaUrl,
      ollamaModel: configuredModel,
      uiLang: ctx?.uiLang || 'tk',
    };
  }
  try {
    const tagRes = await fetch(`${ollamaUrl}/api/tags`, {
      signal: AbortSignal.timeout(2200),
    });
    if (!tagRes.ok) return null;
    const data = (await tagRes.json()) as { models?: Array<{ name?: string }> };
    const names = (Array.isArray(data?.models) ? data.models : [])
      .map((m) => String(m?.name || '').trim())
      .filter(Boolean);
    if (!names.length) return null;
    const preferred =
      names.find((n) => /gemma/i.test(n)) || names[0];
    return {
      providerMode: 'ollama',
      ollamaUrl,
      ollamaModel: preferred,
      uiLang: ctx?.uiLang || 'tk',
    };
  } catch {
    return null;
  }
}

async function generateWithRetry(
  ai: GoogleGenAI | null,
  contents: unknown,
  config: Record<string, unknown>
): Promise<{ text?: string }> {
  const ctx = aiRequestStorage.getStore();
  const hasOllama = Boolean(ctx?.ollamaUrl && ctx?.ollamaModel);

  // Explicit Ollama preference
  if (ctx?.providerMode === 'ollama') {
    const resolvedCtx = hasOllama ? ctx : await resolveAutoOllamaContext(ctx);
    if (!resolvedCtx) {
      throw new Error('Ollama düzümi işjeňleşdirilmedik ýa-da model saýlanmadyk.');
    }
    return await callOllamaGenerate(resolvedCtx, contents, config);
  }

  // Try Gemini if client is available
  let lastError: unknown;
  if (ai) {
    const attempts: Array<{ model: string; useThinking: boolean; delayMs: number }> = [
      { model: 'gemini-3.1-flash-lite', useThinking: false, delayMs: 0 },
      { model: 'gemini-4-hydrogen', useThinking: true, delayMs: 200 },
      { model: 'gemini-3.1-flash-lite', useThinking: false, delayMs: 600 },
    ];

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
          break;
        }
      }
    }
  }

  // Automatic fallback to local Ollama Gemma whenever Gemini is absent or fails
  if (!ctx || ctx.providerMode !== 'gemini') {
    const autoOllama = hasOllama && ctx ? ctx : await resolveAutoOllamaContext(ctx);
    if (autoOllama) {
      try {
        return await callOllamaGenerate(autoOllama, contents, config);
      } catch {
        // fall through to lastError
      }
    }
  }

  if (lastError) {
    throw lastError;
  }

  throw new Error('Online AI elýeterli däl, ýerli Ollama ýa-da Offline AI işledilýär.');
}

const WORD_IMAGE_FETCH_HEADERS = {
  'User-Agent': 'DilciLanguageApp/1.0 (https://localhost; educational vocabulary card)',
  Accept: 'application/json',
};

function isAcceptableWikimediaImageUrl(url: string, title = '', mime = ''): boolean {
  const lowerUrl = url.toLowerCase();
  const lowerTitle = title.toLowerCase();
  const lowerMime = mime.toLowerCase();
  if (!lowerUrl.startsWith('http')) return false;
  if (lowerMime && !/(jpeg|jpg|png|webp)/.test(lowerMime)) return false;
  if (/\.(svg|pdf|djvu|ogg|ogv|webm|tif|tiff)(\?|$)/i.test(lowerUrl)) return false;
  if (/(flag_of|coat_of_arms|map_of|locator_map|icon|logo|symbol|stub|disambig|wiktionary|commons-logo)/.test(lowerUrl)) {
    return false;
  }
  if (/(flag|coat of arms|locator map|logo|icon|symbol)/.test(lowerTitle)) {
    return false;
  }
  return true;
}

async function downloadUrlAsDataUri(imageUrl: string): Promise<string | null> {
  try {
    const imgRes = await fetch(imageUrl, {
      headers: { 'User-Agent': WORD_IMAGE_FETCH_HEADERS['User-Agent'] },
      signal: AbortSignal.timeout(7000),
    });
    if (!imgRes.ok) return null;
    const contentType = imgRes.headers.get('content-type') || 'image/jpeg';
    if (!contentType.startsWith('image/') || contentType.includes('svg')) return null;
    const arrayBuf = await imgRes.arrayBuffer();
    if (arrayBuf.byteLength < 400 || arrayBuf.byteLength > 2_500_000) return null;
    const b64 = Buffer.from(arrayBuf).toString('base64');
    return `data:${contentType.split(';')[0]};base64,${b64}`;
  } catch {
    return null;
  }
}

async function fetchRealWordImageDataUrl(word: string, meaning = ''): Promise<{
  imageDataUrl: string | null;
  source: 'wikipedia' | 'wikimedia' | null;
}> {
  const clean = word
    .trim()
    .replace(/[^a-zA-Z0-9\s'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return { imageDataUrl: null, source: null };

  // 1. Try Wikipedia REST Page Summary (very fast & accurate for concrete nouns/concepts)
  try {
    const slug = encodeURIComponent(clean.replace(/\s+/g, '_'));
    const wpRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`, {
      headers: WORD_IMAGE_FETCH_HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (wpRes.ok) {
      const data = (await wpRes.json()) as {
        type?: string;
        title?: string;
        thumbnail?: { source?: string };
      };
      const thumb = data?.thumbnail?.source;
      if (
        data?.type !== 'disambiguation' &&
        thumb &&
        isAcceptableWikimediaImageUrl(thumb, data.title || clean)
      ) {
        const dataUri = await downloadUrlAsDataUri(thumb);
        if (dataUri) return { imageDataUrl: dataUri, source: 'wikipedia' };
      }
    }
  } catch {
    // fallback to Wikimedia Commons search
  }

  // 2. Try Wikimedia Commons search
  const searchQuery = meaning && clean.split(' ').length === 1 && clean.length < 4
    ? `${clean} ${meaning.split(',')[0]?.trim() || ''}`.trim()
    : clean;
  try {
    const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
      searchQuery
    )}&gsrlimit=6&prop=imageinfo&iiprop=url|mime&iiurlwidth=360&format=json`;
    const cmRes = await fetch(apiUrl, {
      headers: WORD_IMAGE_FETCH_HEADERS,
      signal: AbortSignal.timeout(6000),
    });
    if (cmRes.ok) {
      const json = (await cmRes.json()) as {
        query?: {
          pages?: Record<
            string,
            {
              title?: string;
              imageinfo?: Array<{ thumburl?: string; url?: string; mime?: string }>;
            }
          >;
        };
      };
      const pages = Object.values(json?.query?.pages || {});
      for (const page of pages) {
        const info = page?.imageinfo?.[0];
        const candidateUrl = info?.thumburl || info?.url || '';
        if (
          candidateUrl &&
          isAcceptableWikimediaImageUrl(candidateUrl, page?.title || '', info?.mime || '')
        ) {
          const dataUri = await downloadUrlAsDataUri(candidateUrl);
          if (dataUri) return { imageDataUrl: dataUri, source: 'wikimedia' };
        }
      }
    }
  } catch {
    // ignore Wikimedia search failures
  }

  return { imageDataUrl: null, source: null };
}

async function generateAiWordSvg(
  word: string,
  meaning: string,
  level: string
): Promise<string | null> {
  try {
    const ai = getAiClient();
    const prompt = `Design a clean, crisp, minimalist educational vector SVG illustration representing the English vocabulary word "${word}" (meaning: "${meaning}", CEFR ${level}).
Rules:
- Output ONLY valid SVG markup starting with <svg viewBox="0 0 320 190" xmlns="http://www.w3.org/2000/svg"> and ending with </svg>.
- Use pleasant flat/soft colors, geometric shapes, simple recognizable visual metaphor for "${word}", no external image URLs, no <script>, no event attributes.`;
    const response = await generateWithRetry(ai, prompt, {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    });
    const raw = String(response.text ?? '');
    const match = raw.match(/<svg[\s\S]*?<\/svg>/i);
    if (!match) return null;
    return match[0]
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '');
  } catch {
    return null;
  }
}

async function fillMissingGlossaryTokensBatch(
  ai: GoogleGenAI | null,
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

async function translateSentenceChunk(
  ai: GoogleGenAI | null,
  chunk: Array<{ idx: number; en: string }>,
  uiLang: UiLang = 'tk'
): Promise<Array<{ idx: number; tk: string; ru: string }>> {
  if (chunk.length === 0) return [];
  const prompt = `Translate EVERY SINGLE numbered English line/sentence below into BOTH Turkmen (tk) and Russian (ru).
CRITICAL RULES:
- Return exact same "idx" for every item (total ${chunk.length} items). Do NOT skip, merge, or summarize ANY sentence.
- "tk": natural, accurate literary Turkmen translation (use ä, ö, ü, ý, ž, ň, ş, ç properly).
- "ru": natural, accurate literary Russian translation.

SENTENCES:
${JSON.stringify(chunk)}`;

  try {
    const res = await generateWithRetry(ai, prompt, {
      systemInstruction: getLinguistInstruction(uiLang),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            idx: { type: Type.INTEGER },
            tk: { type: Type.STRING },
            ru: { type: Type.STRING },
          },
          required: ['idx', 'tk', 'ru'],
        },
      },
    });
    const arr = JSON.parse((res.text ?? '[]').trim());
    return Array.isArray(arr) ? arr : [];
  } catch (err) {
    console.warn('Could not translate sentence chunk:', err);
    return [];
  }
}

async function translateAllSentences(
  ai: GoogleGenAI | null,
  sentencesEn: string[],
  uiLang: UiLang = 'tk'
): Promise<Array<{ en: string; tk: string; ru: string }>> {
  if (sentencesEn.length === 0) return [];
  const items = sentencesEn.map((en, idx) => ({ idx, en }));
  const chunkSize = 25;
  const chunks: Array<Array<{ idx: number; en: string }>> = [];
  for (let i = 0; i < items.length; i += chunkSize) {
    chunks.push(items.slice(i, i + chunkSize));
  }

  const byIdx = new Map<number, { tk: string; ru: string }>();
  for (let i = 0; i < chunks.length; i += 3) {
    const group = chunks.slice(i, i + 3);
    const groupResults = await Promise.all(
      group.map((ch) => translateSentenceChunk(ai, ch, uiLang))
    );
    for (const arr of groupResults) {
      for (const r of arr) {
        if (typeof r?.idx === 'number' && (r.tk || r.ru)) {
          byIdx.set(r.idx, {
            tk: String(r.tk || '').trim(),
            ru: String(r.ru || '').trim(),
          });
        }
      }
    }
  }

  // Retry any missed indices once in smaller chunks
  const missingItems = items.filter((it) => {
    const found = byIdx.get(it.idx);
    return !found || !found.tk || !found.ru;
  });
  if (missingItems.length > 0) {
    const retryChunks: Array<Array<{ idx: number; en: string }>> = [];
    for (let i = 0; i < missingItems.length; i += 20) {
      retryChunks.push(missingItems.slice(i, i + 20));
    }
    const retryResults = await Promise.all(
      retryChunks.map((ch) => translateSentenceChunk(ai, ch, uiLang))
    );
    for (const arr of retryResults) {
      for (const r of arr) {
        if (typeof r?.idx === 'number' && (r.tk || r.ru)) {
          const prev = byIdx.get(r.idx);
          byIdx.set(r.idx, {
            tk: String(r.tk || prev?.tk || '').trim(),
            ru: String(r.ru || prev?.ru || '').trim(),
          });
        }
      }
    }
  }

  return sentencesEn.map((en, idx) => {
    const tr = byIdx.get(idx);
    return {
      en,
      tk: tr?.tk || '',
      ru: tr?.ru || '',
    };
  });
}

async function fillMissingGlossaryTokens(
  ai: GoogleGenAI | null,
  missingTokens: string[],
  contextSnippet: string,
  uiLang: UiLang = 'tk'
) {
  if (missingTokens.length === 0) return [];
  const capped = missingTokens.slice(0, 700);
  const chunkSize = 45;
  const chunks: string[][] = [];
  for (let i = 0; i < capped.length; i += chunkSize) {
    chunks.push(capped.slice(i, i + chunkSize));
  }

  const allResults: Array<Record<string, unknown>> = [];
  for (let i = 0; i < chunks.length; i += 3) {
    const group = chunks.slice(i, i + 3);
    const groupResults = await Promise.all(
      group.map((chunk) => fillMissingGlossaryTokensBatch(ai, chunk, contextSnippet, uiLang))
    );
    for (const r of groupResults) {
      allResults.push(...r);
    }
  }
  return allResults;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.use('/api', (req, _res, next) => {
    const rawMode = String(req.headers['x-ai-provider'] || 'auto').toLowerCase();
    const providerMode: 'auto' | 'gemini' | 'ollama' =
      rawMode === 'ollama' || rawMode === 'gemini' ? rawMode : 'auto';
    const ctx: AiRequestContext = {
      providerMode,
      ollamaUrl: sanitizeOllamaUrl(req.headers['x-ollama-url']),
      ollamaModel: String(req.headers['x-ollama-model'] || '').trim(),
      uiLang: normalizeUiLang(req.headers['x-ui-lang']),
    };
    aiRequestStorage.run(ctx, () => next());
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      online: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // Check local Ollama daemon & list installed models + size/VRAM status
  app.get('/api/ollama/tags', async (req, res) => {
    const baseUrl = sanitizeOllamaUrl(req.query.baseUrl) || 'http://127.0.0.1:11434';
    try {
      const r = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(4000) });
      if (!r.ok) {
        return res.json({ ok: false, models: [], modelDetails: [], runningModels: [], error: `Ollama HTTP ${r.status}` });
      }
      const data = (await r.json()) as {
        models?: Array<{
          name?: string;
          size?: number;
          details?: { parameter_size?: string; quantization_level?: string; family?: string };
        }>;
      };
      const rawModels = Array.isArray(data?.models) ? data.models : [];
      const models = rawModels.map((m) => String(m?.name || '').trim()).filter(Boolean);
      const modelDetails = rawModels
        .filter((m) => m?.name)
        .map((m) => ({
          name: String(m.name),
          sizeGb: typeof m.size === 'number' ? Number((m.size / 1024 ** 3).toFixed(2)) : undefined,
          parameterSize: m.details?.parameter_size,
          quantization: m.details?.quantization_level,
          family: m.details?.family,
        }));

      let runningModels: Array<{ name: string; sizeVramGb?: number }> = [];
      try {
        const psRes = await fetch(`${baseUrl}/api/ps`, { signal: AbortSignal.timeout(2000) });
        if (psRes.ok) {
          const psData = (await psRes.json()) as {
            models?: Array<{ name?: string; size_vram?: number }>;
          };
          runningModels = (psData.models || [])
            .filter((x) => x.name)
            .map((x) => ({
              name: String(x.name),
              sizeVramGb:
                typeof x.size_vram === 'number'
                  ? Number((x.size_vram / 1024 ** 3).toFixed(2))
                  : undefined,
            }));
        }
      } catch {
        // /api/ps is optional across Ollama versions
      }

      return res.json({ ok: true, baseUrl, models, modelDetails, runningModels });
    } catch (err) {
      return res.json({
        ok: false,
        baseUrl,
        models: [],
        modelDetails: [],
        runningModels: [],
        error: err instanceof Error ? err.message : 'Ollama server is not reachable.',
      });
    }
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

  // 2. Analyze an English excerpt -> 100% deterministic sentences (tk + ru), full translations, 100% token coverage glossary (tk + ru + en)
  app.post('/api/text/analyze', async (req, res) => {
    try {
      const rawText = String(req.body?.text ?? '').trim();
      const titleInput = String(req.body?.title ?? '').trim();
      const uiLang = normalizeUiLang(req.body?.uiLang);

      if (!rawText) {
        return res.status(400).json({ error: 'Tekst boş bolmaly däl.' });
      }

      const clippedText = normalizeReaderText(rawText).slice(0, 30000);
      const sentencesEn = splitReaderSentences(clippedText);
      const uniqueTokens = extractUniqueTokens(clippedText).slice(0, 700);

      const ai = getAiClient();

      // Run 3 focused workloads in parallel:
      // 1) Title + concise English summary
      // 2) Parallel chunked translation of EVERY sentence into Turkmen & Russian
      // 3) Parallel chunked glossary translation for ALL unique tokens
      const metaPromise = (async () => {
        try {
          const metaPrompt = `Read this English text and return:
- title: ${titleInput ? `use "${titleInput}"` : 'a concise, natural title (3-7 words)'}
- level: CEFR level (A1, A2, B1, B2, C1, or C2)
- fullTranslationEn: a clear 1-3 sentence English summary of the whole text.
- comprehensionQuestions: 2 or 3 multiple-choice comprehension questions testing understanding of the passage, each with 4 options, correctIndex (0..3), and brief explanations in Turkmen (explanationTk), Russian (explanationRu), and English (explanationEn).

TEXT:
${clippedText.slice(0, 6000)}`;
          const metaRes = await generateWithRetry(ai, metaPrompt, {
            systemInstruction: getLinguistInstruction(uiLang),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                level: { type: Type.STRING },
                fullTranslationEn: { type: Type.STRING },
                comprehensionQuestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      correctIndex: { type: Type.INTEGER },
                      explanationTk: { type: Type.STRING },
                      explanationRu: { type: Type.STRING },
                      explanationEn: { type: Type.STRING },
                    },
                    required: [
                      'question',
                      'options',
                      'correctIndex',
                      'explanationTk',
                      'explanationRu',
                      'explanationEn',
                    ],
                  },
                },
              },
              required: ['title', 'level', 'fullTranslationEn', 'comprehensionQuestions'],
            },
          });
          return JSON.parse((metaRes.text ?? '{}').trim()) as {
            title?: string;
            level?: string;
            fullTranslationEn?: string;
            comprehensionQuestions?: Array<{
              question: string;
              options: string[];
              correctIndex: number;
              explanationTk: string;
              explanationRu?: string;
              explanationEn?: string;
            }>;
          };
        } catch {
          return {
            title: titleInput || 'Analyzed Text',
            level: 'B1',
            fullTranslationEn: '',
            comprehensionQuestions: [],
          };
        }
      })();

      const sentencesPromise = translateAllSentences(ai, sentencesEn, uiLang);
      const glossaryPromise = fillMissingGlossaryTokens(ai, uniqueTokens, clippedText, uiLang);

      const [meta, translatedSentences, initialGlossary] = await Promise.all([
        metaPromise,
        sentencesPromise,
        glossaryPromise,
      ]);

      const entriesMap = new Map<string, Record<string, unknown>>();
      const absorbEntries = (items: unknown[]) => {
        for (const item of items) {
          if (item && typeof item === 'object') {
            const rec = item as Record<string, unknown>;
            if (rec.word && (rec.tk || rec.ru)) {
              const key = String(rec.word)
                .toLowerCase()
                .replace(/’/g, "'")
                .replace(/^['-]+|['-]+$/g, '')
                .trim();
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

      absorbEntries(initialGlossary);

      const remaining = uniqueTokens.filter((t) => !entriesMap.has(t));
      if (remaining.length > 0 && remaining.length <= 90) {
        const retried = await fillMissingGlossaryTokens(ai, remaining, clippedText, uiLang);
        absorbEntries(retried);
      }

      const fullTranslation = translatedSentences
        .map((s) => s.tk)
        .filter(Boolean)
        .join(' ');
      const fullTranslationRu = translatedSentences
        .map((s) => s.ru)
        .filter(Boolean)
        .join(' ');

      const comprehensionQuestions = Array.isArray(meta.comprehensionQuestions)
        ? meta.comprehensionQuestions
            .filter((q) => q?.question && Array.isArray(q.options) && q.options.length >= 2)
            .slice(0, 4)
            .map((q, idx) => ({
              id: `rq-${Date.now()}-${idx}`,
              question: String(q.question),
              options: q.options.map((o) => String(o)).slice(0, 4),
              correctIndex: Math.max(0, Math.min(q.options.length - 1, Number(q.correctIndex) || 0)),
              explanationTk: String(q.explanationTk || ''),
              explanationRu: q.explanationRu ? String(q.explanationRu) : undefined,
              explanationEn: q.explanationEn ? String(q.explanationEn) : undefined,
            }))
        : [];

      return res.json({
        title: titleInput || meta.title || sentencesEn[0]?.slice(0, 48) || 'Analyzed Text',
        level: normalizeCefr(meta.level),
        rawText: clippedText,
        fullTranslation,
        fullTranslationRu,
        fullTranslationEn: String(meta.fullTranslationEn || ''),
        sentences: translatedSentences,
        glossaryEntries: Array.from(entriesMap.values()),
        comprehensionQuestions,
      });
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

      const extractedRaw = String(parsed.rawText ?? '').trim();
      const deterministicSentences = splitReaderSentences(extractedRaw);
      const modelSentences = Array.isArray(parsed.sentences) ? parsed.sentences : [];

      if (deterministicSentences.length > modelSentences.length + 2) {
        const completed = await translateAllSentences(ai, deterministicSentences, uiLang);
        parsed.sentences = completed;
        parsed.fullTranslation = completed.map((s) => s.tk).filter(Boolean).join(' ');
        parsed.fullTranslationRu = completed.map((s) => s.ru).filter(Boolean).join(' ');
      }

      const extractedTokens = extractUniqueTokens(extractedRaw).slice(0, 700);
      let missing = extractedTokens.filter((t) => !entriesMap.has(t));
      if (missing.length > 0) {
        const filled = await fillMissingGlossaryTokens(ai, missing, extractedRaw, uiLang);
        absorbEntries(filled);
        missing = extractedTokens.filter((t) => !entriesMap.has(t));
        if (missing.length > 0 && missing.length <= 90) {
          const retried = await fillMissingGlossaryTokens(ai, missing, extractedRaw, uiLang);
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
      ).slice(0, 700);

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
      if (sentencesEn.length > 0) {
        const sTk = Array.isArray(parsed.sentencesTk) ? parsed.sentencesTk : [];
        const sRu = Array.isArray(parsed.sentencesRu) ? parsed.sentencesRu : [];
        const needsRepair =
          sTk.length < sentencesEn.length ||
          sRu.length < sentencesEn.length ||
          sentencesEn.some((_, i) => !String(sTk[i] || '').trim() || !String(sRu[i] || '').trim());
        if (needsRepair) {
          const repaired = await translateAllSentences(ai, sentencesEn, 'tk');
          parsed.sentencesTk = repaired.map((r, i) => String(sTk[i] || r.tk || '').trim());
          parsed.sentencesRu = repaired.map((r, i) => String(sRu[i] || r.ru || '').trim());
          if (!String(parsed.fullTranslation || '').trim()) {
            parsed.fullTranslation = parsed.sentencesTk.filter(Boolean).join(' ');
          }
          if (!String(parsed.fullTranslationRu || '').trim()) {
            parsed.fullTranslationRu = parsed.sentencesRu.filter(Boolean).join(' ');
          }
        }
      }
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

  // 7. Fetch real Wikipedia/Wikimedia photo (or fallback to AI SVG) for a vocabulary word
  app.post('/api/word/illustrate', async (req, res) => {
    try {
      const word = String(req.body?.word ?? '').trim();
      const meaning = String(req.body?.meaning ?? '').trim();
      const level = normalizeCefr(req.body?.level);
      const preferSvg = Boolean(req.body?.preferSvg);
      if (!word) {
        return res.status(400).json({ error: 'Söz görkezilmedi.' });
      }

      if (!preferSvg) {
        const photo = await fetchRealWordImageDataUrl(word, meaning);
        if (photo.imageDataUrl) {
          return res.json({
            imageDataUrl: photo.imageDataUrl,
            source: photo.source || 'wikimedia',
          });
        }
      }

      const svg = await generateAiWordSvg(word, meaning, level);
      if (svg) {
        return res.json({ svg, source: 'ai-svg' });
      }

      return res.status(502).json({
        error: 'Surat tapylmady ýa-da döredilip bilinmedi. Interneti ýa-da Ollama modelini barlaň.',
      });
    } catch (error) {
      console.error('Error in /api/word/illustrate:', error);
      const formatted = formatApiError(error, 'Surat döredilende näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 7b. Batch fetch images for multiple vocabulary words (up to 12 per request) for 1-click offline sync
  app.post('/api/words/illustrate-batch', async (req, res) => {
    try {
      const rawItems = Array.isArray(req.body?.words) ? req.body.words.slice(0, 12) : [];
      if (rawItems.length === 0) {
        return res.json({ items: [] });
      }
      const results = await Promise.all(
        rawItems.map(async (item: Record<string, unknown>) => {
          const id = String(item?.id || '');
          const word = String(item?.word || '').trim();
          const meaning = String(item?.meaning || '').trim();
          const level = normalizeCefr(item?.level);
          if (!id || !word) return null;
          const photo = await fetchRealWordImageDataUrl(word, meaning);
          if (photo.imageDataUrl) {
            return { id, imageDataUrl: photo.imageDataUrl, source: photo.source };
          }
          const svg = await generateAiWordSvg(word, meaning, level);
          if (svg) {
            return { id, svg, source: 'ai-svg' };
          }
          return null;
        })
      );
      return res.json({ items: results.filter(Boolean) });
    } catch (error) {
      console.error('Error in /api/words/illustrate-batch:', error);
      return res.status(500).json({ error: 'Köpçülikleýin surat ýüklenende näsazlyk.' });
    }
  });

  // 8. Generate a graded Listening comprehension passage + MCQ questions
  app.post('/api/listening/generate', async (req, res) => {
    try {
      const level = normalizeCefr(req.body?.level);
      const topic = String(req.body?.topic ?? 'everyday study and communication').trim();
      const speakerMode = req.body?.speakerMode === 'dialogue' ? 'dialogue' : 'monologue';
      const uiLang = normalizeUiLang(req.body?.uiLang);

      const ai = getAiClient();
      const prompt = `Create a CEFR ${level} English listening comprehension track (${speakerMode}) about "${topic}".
Return:
- title (short natural English title)
- sentences: 4 to 5 clear spoken sentences, each with en (English), tk (clean Turkmen), ru (natural Russian)
- questions: 3 multiple-choice listening comprehension questions with 4 options, correctIndex (0..3), and explanations in tk, ru, en.`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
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
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.INTEGER },
                  explanationTk: { type: Type.STRING },
                  explanationRu: { type: Type.STRING },
                  explanationEn: { type: Type.STRING },
                },
                required: ['question', 'options', 'correctIndex', 'explanationTk', 'explanationRu', 'explanationEn'],
              },
            },
          },
          required: ['title', 'sentences', 'questions'],
        },
      });

      const raw = JSON.parse((response.text ?? '{}').trim());
      const now = Date.now();
      const sentences = Array.isArray(raw.sentences) ? raw.sentences : [];
      return res.json({
        item: {
          id: `l-${level.toLowerCase()}-${now}`,
          title: String(raw.title || `Listening (${level})`),
          level,
          speakerMode,
          transcript: sentences.map((s: { en: string }) => s.en).join(' '),
          translationTk: sentences.map((s: { tk: string }) => s.tk).join(' '),
          translationRu: sentences.map((s: { ru: string }) => s.ru).join(' '),
          sentences,
          questions: (Array.isArray(raw.questions) ? raw.questions : []).map(
            (q: Record<string, unknown>, idx: number) => ({
              id: `lq-${now}-${idx}`,
              question: String(q.question || ''),
              options: Array.isArray(q.options) ? q.options.map(String) : [],
              correctIndex: Number(q.correctIndex) || 0,
              explanationTk: String(q.explanationTk || ''),
              explanationRu: String(q.explanationRu || ''),
              explanationEn: String(q.explanationEn || ''),
            })
          ),
          createdAt: now,
          source: 'online',
        },
      });
    } catch (error) {
      console.error('Error in /api/listening/generate:', error);
      const formatted = formatApiError(error, 'Diňlemek ýazgysy döredilende näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 9. Speaking pronunciation & fluency coaching feedback
  app.post('/api/speaking/feedback', async (req, res) => {
    try {
      const targetText = String(req.body?.targetText ?? '').trim();
      const spokenText = String(req.body?.spokenText ?? '').trim();
      const uiLang = normalizeUiLang(req.body?.uiLang);
      if (!targetText || !spokenText) {
        return res.status(400).json({ error: 'Target we aýdylan tekst gerek.' });
      }
      const langCue =
        uiLang === 'ru'
          ? 'Write feedbackText and pronunciationTip in clear Russian.'
          : uiLang === 'en'
          ? 'Write feedbackText and pronunciationTip in clear English.'
          : 'Write feedbackText and pronunciationTip in clean Turkmen.';
      const ai = getAiClient();
      const prompt = `Compare the English target sentence and what the speech recognizer heard from the student:
Target: "${targetText}"
Spoken: "${spokenText}"
Give an encouraging, practical scorePct (0..100), explain any missed/mispronounced words in feedbackText, and give one concrete mouth/stress tip in pronunciationTip.
${langCue}`;
      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            scorePct: { type: Type.INTEGER },
            feedbackText: { type: Type.STRING },
            pronunciationTip: { type: Type.STRING },
          },
          required: ['scorePct', 'feedbackText', 'pronunciationTip'],
        },
      });
      return res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (error) {
      console.error('Error in /api/speaking/feedback:', error);
      const formatted = formatApiError(error, 'Aýdylyş barlananda näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 10. Writing evaluation (Sentence & Paragraph/Essay)
  app.post('/api/writing/evaluate', async (req, res) => {
    try {
      const promptTitle = String(req.body?.promptTitle ?? '').trim();
      const promptInstruction = String(req.body?.promptInstruction ?? '').trim();
      const userText = String(req.body?.userText ?? '').trim();
      const level = normalizeCefr(req.body?.level);
      const targetWords: string[] = Array.isArray(req.body?.targetWords)
        ? req.body.targetWords.map(String)
        : [];
      const uiLang = normalizeUiLang(req.body?.uiLang);

      if (!userText) {
        return res.status(400).json({ error: 'Ýazylan tekst boş bolmaly däl.' });
      }

      const langCue =
        uiLang === 'ru'
          ? 'Write feedbackText in clear Russian.'
          : uiLang === 'en'
          ? 'Write feedbackText in clear English.'
          : 'Write feedbackText in clean Turkmen.';

      const ai = getAiClient();
      const prompt = `Evaluate this CEFR ${level} English writing submission.
Task (${promptTitle}): ${promptInstruction}
Target words encouraged: ${JSON.stringify(targetWords)}
Student submission: "${userText}"

Return:
- scorePct: 0..100 fair score for grammar, vocabulary, clarity, and task completion
- correctedText: polished natural English version preserving the student's intended meaning
- feedbackText: specific praise + grammar/vocabulary corrections (${langCue})`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            scorePct: { type: Type.INTEGER },
            correctedText: { type: Type.STRING },
            feedbackText: { type: Type.STRING },
          },
          required: ['scorePct', 'correctedText', 'feedbackText'],
        },
      });
      return res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (error) {
      console.error('Error in /api/writing/evaluate:', error);
      const formatted = formatApiError(error, 'Ýazuw barlananda näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 11. Generate a fresh multi-skill CEFR Exam Paper (Vocab + Grammar + Reading + Listening)
  app.post('/api/exams/generate', async (req, res) => {
    try {
      const rawTarget = String(req.body?.targetLevel ?? 'B2').trim().toUpperCase();
      const targetLevel = rawTarget === 'PLACEMENT' ? 'PLACEMENT' : normalizeCefr(rawTarget);
      const uiLang = normalizeUiLang(req.body?.uiLang);

      const ai = getAiClient();
      const prompt = `Create a NEW 8-question English CEFR Exam for target level: ${targetLevel}.
Include EXACTLY:
- 2 "vocab" questions
- 2 "grammar" questions
- 2 "reading" questions (include a short passageTitle + passageText for reading items)
- 2 "listening" questions (include a spoken audioScript 2-3 sentences long for listening items)
Each question must have: skill ("vocab"|"grammar"|"reading"|"listening"), prompt, options (4 choices), correctIndex (0..3), explanationTk, explanationRu, explanationEn.`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subtitleTk: { type: Type.STRING },
            subtitleRu: { type: Type.STRING },
            subtitleEn: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  skill: { type: Type.STRING },
                  passageTitle: { type: Type.STRING },
                  passageText: { type: Type.STRING },
                  audioScript: { type: Type.STRING },
                  prompt: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.INTEGER },
                  explanationTk: { type: Type.STRING },
                  explanationRu: { type: Type.STRING },
                  explanationEn: { type: Type.STRING },
                },
                required: ['skill', 'prompt', 'options', 'correctIndex', 'explanationTk', 'explanationRu', 'explanationEn'],
              },
            },
          },
          required: ['title', 'subtitleTk', 'subtitleRu', 'subtitleEn', 'questions'],
        },
      });

      const raw = JSON.parse((response.text ?? '{}').trim());
      const now = Date.now();
      const validSkills = new Set(['vocab', 'grammar', 'reading', 'listening']);
      const questions = (Array.isArray(raw.questions) ? raw.questions : []).map(
        (q: Record<string, unknown>, idx: number) => ({
          id: `ce-${targetLevel.toLowerCase()}-${now}-${idx}`,
          skill: validSkills.has(String(q.skill)) ? String(q.skill) : 'grammar',
          passageTitle: q.passageTitle ? String(q.passageTitle) : undefined,
          passageText: q.passageText ? String(q.passageText) : undefined,
          audioScript: q.audioScript ? String(q.audioScript) : undefined,
          prompt: String(q.prompt || ''),
          options: Array.isArray(q.options) ? q.options.map(String).slice(0, 4) : [],
          correctIndex: Math.max(0, Math.min(3, Number(q.correctIndex) || 0)),
          explanationTk: String(q.explanationTk || ''),
          explanationRu: String(q.explanationRu || ''),
          explanationEn: String(q.explanationEn || ''),
        })
      );

      return res.json({
        paper: {
          id: `cefr-${targetLevel.toLowerCase()}-${now}`,
          targetLevel,
          title: String(raw.title || `CEFR ${targetLevel} Practice Exam`),
          subtitleTk: String(raw.subtitleTk || ''),
          subtitleRu: String(raw.subtitleRu || ''),
          subtitleEn: String(raw.subtitleEn || ''),
          passPct: targetLevel === 'C1' || targetLevel === 'C2' ? 80 : 70,
          questions,
          createdAt: now,
          source: 'online',
        },
      });
    } catch (error) {
      console.error('Error in /api/exams/generate:', error);
      const formatted = formatApiError(error, 'CEFR synagy döredilende näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 12. Personalized Mistake Analysis & Study Coach Advice (Gemini or Ollama Gemma)
  app.post('/api/stats/advice', async (req, res) => {
    try {
      const uiLang = normalizeUiLang(req.body?.uiLang);
      const mistakes = Array.isArray(req.body?.mistakes) ? req.body.mistakes.slice(0, 40) : [];
      const topicStats = Array.isArray(req.body?.topicStats)
        ? req.body.topicStats.slice(0, 25)
        : Array.isArray(req.body?.weakTopics)
        ? req.body.weakTopics.slice(0, 25)
        : [];
      const summaryMetrics = req.body?.summaryMetrics || req.body?.summary || {};

      const langCue =
        uiLang === 'ru'
          ? 'Write all fields (summary, patterns[].title, patterns[].detail, patterns[].action, recommendations[]) in clear natural Russian.'
          : uiLang === 'en'
          ? 'Write all fields in clear natural English.'
          : 'Write all fields in clean literary Turkmen (ä, ö, ü, ý, ž, ň, ş, ç).';

      const ai = getAiClient();
      const prompt = `You are a personal English & TOEFL (goal: 5.0+) coach analyzing a student's complete error history and skill metrics across Vocabulary, Grammar, Listening, Speaking, Reading, Writing, Games/Dictation, and CEFR Exams.
${langCue}

Student summary: ${JSON.stringify(summaryMetrics)}
Topic stats: ${JSON.stringify(topicStats)}
Recent recorded mistakes: ${JSON.stringify(mistakes)}

Return:
- summary: concise 2-3 sentence diagnosis of strengths, main weak patterns, and TOEFL readiness
- patterns: 2 to 4 recurring mistake patterns ({ title, detail, action }) based strictly on the provided mistakes and weak topics
- recommendations: 3 to 5 concrete daily study steps tailored to fixing those exact errors.`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            patterns: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  detail: { type: Type.STRING },
                  action: { type: Type.STRING },
                },
                required: ['title', 'detail', 'action'],
              },
            },
            recommendations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['summary', 'patterns', 'recommendations'],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({
        summary: String(parsed.summary || ''),
        patterns: Array.isArray(parsed.patterns) ? parsed.patterns : [],
        recommendations: Array.isArray(parsed.recommendations)
          ? parsed.recommendations.map(String)
          : [],
      });
    } catch (error) {
      console.error('Error in /api/stats/advice:', error);
      const formatted = formatApiError(error, 'Maslahat taýýarlananda näsazlyk ýüze çykdy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 13. AI Speaking Coach 2.0 (Conversation Room + 6-Dimension Speech Evaluation)
  app.post('/api/speaking/coach', async (req, res) => {
    try {
      const mode = req.body?.mode === 'evaluate' ? 'evaluate' : 'chat';
      const uiLang = normalizeUiLang(req.body?.uiLang);
      const level = String(req.body?.level || 'B1');
      const scenario = String(req.body?.scenario || 'Daily Life');
      const targetText = String(req.body?.targetText || '').trim();
      const studentInput = String(
        req.body?.userReply || req.body?.spokenText || req.body?.userMessage || ''
      ).trim();

      if (!studentInput) {
        return res.status(400).json({ error: 'Jogap boş bolmaly däl.' });
      }

      const ai = getAiClient();
      const langCue =
        uiLang === 'ru'
          ? 'Write feedbackText, pronunciationTip, and correction explanations in clear Russian.'
          : uiLang === 'en'
          ? 'Write feedbackText, pronunciationTip, and correction explanations in clear English.'
          : 'Write feedbackText, pronunciationTip, and correction explanations in clean literary Turkmen (ä, ö, ü, ý, ž, ň, ş, ç).';

      if (mode === 'chat') {
        const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
        const prompt = `You are an encouraging English speaking coach in a "${scenario}" roleplay conversation at CEFR ${level}.
${langCue}
Conversation history: ${JSON.stringify(history)}
Last question/prompt: "${targetText}"
Student just said: "${studentInput}"

1) Respond naturally in English (2-3 sentences ending with a relevant follow-up question tailored to CEFR ${level}) in nextCoachReply.
2) Evaluate the student's turn across 6 dimensions (0-100 ints): grammar, vocabulary, fluency, pronunciation, completeness, coherence, plus scorePct (0-100), toeflBand (1.0-6.0), correctedSentence, feedbackText, and pronunciationTip.`;

        const response = await generateWithRetry(ai, prompt, {
          systemInstruction: getLinguistInstruction(uiLang),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              nextCoachReply: { type: Type.STRING },
              scorePct: { type: Type.INTEGER },
              toeflBand: { type: Type.NUMBER },
              dimensions: {
                type: Type.OBJECT,
                properties: {
                  grammar: { type: Type.INTEGER },
                  vocabulary: { type: Type.INTEGER },
                  fluency: { type: Type.INTEGER },
                  pronunciation: { type: Type.INTEGER },
                  completeness: { type: Type.INTEGER },
                  coherence: { type: Type.INTEGER },
                },
                required: ['grammar', 'vocabulary', 'fluency', 'pronunciation', 'completeness', 'coherence'],
              },
              correctedSentence: { type: Type.STRING },
              feedbackText: { type: Type.STRING },
              pronunciationTip: { type: Type.STRING },
            },
            required: ['nextCoachReply', 'scorePct', 'toeflBand', 'dimensions', 'correctedSentence', 'feedbackText', 'pronunciationTip'],
          },
        });

        const parsed = JSON.parse((response.text ?? '{}').trim());
        const d = parsed.dimensions || {};
        return res.json({
          nextCoachReply: String(
            parsed.nextCoachReply ||
              parsed.replyEn ||
              'Interesting point! Could you tell me a little more about that?'
          ),
          evaluation: {
            scorePct: Number(parsed.scorePct) || 75,
            toeflBand: Number(parsed.toeflBand) || 4.5,
            dimensions: {
              grammar: Number(d.grammar?.score ?? d.grammar) || 75,
              vocabulary: Number(d.vocabulary?.score ?? d.vocabulary) || 75,
              fluency: Number(d.fluency?.score ?? d.fluency) || 75,
              pronunciation: Number(d.pronunciation?.score ?? d.pronunciation) || 75,
              completeness: Number(d.completeness?.score ?? d.completeness) || 75,
              coherence: Number(d.coherence?.score ?? d.coherence) || 75,
            },
            correctedSentence: String(parsed.correctedSentence || parsed.upgradedPhrase || studentInput),
            feedbackText: String(parsed.feedbackText || parsed.correctionNote || ''),
            pronunciationTip: String(parsed.pronunciationTip || 'Speak steadily and emphasize key content words.'),
          },
        });
      }

      // 6-Dimension Post-Speech Evaluation
      const evalPrompt = `Evaluate this student's English spoken response for CEFR ${level}.
${langCue}
Prompt/Reference: "${targetText || 'Open interview question'}"
Student spoken transcript: "${studentInput}"

Score each of the 6 dimensions from 0 to 100 (integers): grammar, vocabulary, fluency, pronunciation, completeness, coherence.
Return scorePct (0-100), toeflBand (1.0 to 6.0 in 0.5 steps), dimensions object, correctedSentence, feedbackText, and pronunciationTip.`;

      const response = await generateWithRetry(ai, evalPrompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            scorePct: { type: Type.INTEGER },
            toeflBand: { type: Type.NUMBER },
            dimensions: {
              type: Type.OBJECT,
              properties: {
                grammar: { type: Type.INTEGER },
                vocabulary: { type: Type.INTEGER },
                fluency: { type: Type.INTEGER },
                pronunciation: { type: Type.INTEGER },
                completeness: { type: Type.INTEGER },
                coherence: { type: Type.INTEGER },
              },
              required: ['grammar', 'vocabulary', 'fluency', 'pronunciation', 'completeness', 'coherence'],
            },
            correctedSentence: { type: Type.STRING },
            feedbackText: { type: Type.STRING },
            pronunciationTip: { type: Type.STRING },
          },
          required: ['scorePct', 'toeflBand', 'dimensions', 'correctedSentence', 'feedbackText', 'pronunciationTip'],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const d = parsed.dimensions || {};
      return res.json({
        evaluation: {
          scorePct: Number(parsed.scorePct ?? parsed.overallPct) || 75,
          toeflBand: Number(parsed.toeflBand) || 4.5,
          dimensions: {
            grammar: Number(d.grammar?.score ?? d.grammar) || 75,
            vocabulary: Number(d.vocabulary?.score ?? d.vocabulary) || 75,
            fluency: Number(d.fluency?.score ?? d.fluency) || 75,
            pronunciation: Number(d.pronunciation?.score ?? d.pronunciation) || 75,
            completeness: Number(d.completeness?.score ?? d.completeness) || 75,
            coherence: Number(d.coherence?.score ?? d.coherence) || 75,
          },
          correctedSentence: String(parsed.correctedSentence || parsed.improvedResponse || studentInput),
          feedbackText: String(parsed.feedbackText || ''),
          pronunciationTip: String(parsed.pronunciationTip || 'Practice chunking phrases smoothly.'),
        },
      });
    } catch (error) {
      console.error('Error in /api/speaking/coach:', error);
      const formatted = formatApiError(error, 'Gepleşik tälimçisi jogap berip bilmedi.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 14. Writing Assistant 2.0 (7-stage feedback + practice items)
  app.post('/api/writing/v2', async (req, res) => {
    try {
      const uiLang = normalizeUiLang(req.body?.uiLang);
      const promptTitle = String(req.body?.promptTitle || '');
      const promptInstruction = String(req.body?.promptInstruction || '');
      const userText = String(req.body?.userText || '').trim();
      const level = String(req.body?.level || 'B1');
      if (!userText) {
        return res.status(400).json({ error: 'Ýazuw teksti boş bolmaly däl.' });
      }

      const langCue =
        uiLang === 'ru'
          ? 'Write explanations, vocabulary notes, coherenceNote, and feedbackText in Russian.'
          : uiLang === 'en'
          ? 'Write all explanations and notes in clear English.'
          : 'Write explanations, vocabulary notes, coherenceNote, and feedbackText in clean Turkmen (ä, ö, ü, ý, ž, ň, ş, ç).';

      const ai = getAiClient();
      const prompt = `Evaluate this CEFR ${level} English writing task as Writing Assistant 2.0.
${langCue}
Task: ${promptTitle} — ${promptInstruction}
Student Original Text: "${userText}"

Return:
- scorePct (0-100)
- correctedText (minimal grammatical fix of the student's text)
- feedbackText (concise summary)
- explanations: up to 5 specific edits ({ original, corrected, reason })
- betterVocabulary: up to 4 upgrades ({ basic, academic, note })
- coherenceScore (0-100) and coherenceNote (paragraph flow & linking words)
- improvedVersion (band 5.5-6.0 model rewrite preserving student's core argument)
- practiceItems: 3 short fill-in-the-blank/correction exercises targeting the student's exact mistakes ({ prompt, expectedAnswer, hint }).`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            scorePct: { type: Type.INTEGER },
            correctedText: { type: Type.STRING },
            feedbackText: { type: Type.STRING },
            explanations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  original: { type: Type.STRING },
                  corrected: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: ['original', 'corrected', 'reason'],
              },
            },
            betterVocabulary: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  basic: { type: Type.STRING },
                  academic: { type: Type.STRING },
                  note: { type: Type.STRING },
                },
                required: ['basic', 'academic', 'note'],
              },
            },
            coherenceScore: { type: Type.INTEGER },
            coherenceNote: { type: Type.STRING },
            improvedVersion: { type: Type.STRING },
            practiceItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  prompt: { type: Type.STRING },
                  expectedAnswer: { type: Type.STRING },
                  hint: { type: Type.STRING },
                },
                required: ['prompt', 'expectedAnswer', 'hint'],
              },
            },
          },
          required: [
            'scorePct',
            'correctedText',
            'feedbackText',
            'explanations',
            'betterVocabulary',
            'coherenceScore',
            'coherenceNote',
            'improvedVersion',
            'practiceItems',
          ],
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const explanations = (Array.isArray(parsed.explanations) ? parsed.explanations : []).map(
        (ex: Record<string, unknown>) => ({
          before: String(ex.original || ex.before || ''),
          after: String(ex.corrected || ex.after || ''),
          original: String(ex.original || ex.before || ''),
          corrected: String(ex.corrected || ex.after || ''),
          reason: String(ex.reason || ''),
        })
      );
      const betterVocabulary = (Array.isArray(parsed.betterVocabulary) ? parsed.betterVocabulary : []).map(
        (bv: Record<string, unknown>) => ({
          original: String(bv.basic || bv.original || ''),
          upgraded: String(bv.academic || bv.upgraded || ''),
          example: String(bv.note || bv.example || ''),
          basic: String(bv.basic || bv.original || ''),
          academic: String(bv.academic || bv.upgraded || ''),
          note: String(bv.note || bv.example || ''),
        })
      );
      const practiceDrills = (Array.isArray(parsed.practiceItems) ? parsed.practiceItems : []).map(
        (pr: Record<string, unknown>) => {
          const ans = String(pr.expectedAnswer || pr.answer || '');
          const opts = Array.isArray(pr.options) && pr.options.length > 0
            ? pr.options.map(String)
            : [ans];
          return {
            prompt: String(pr.prompt || ''),
            expectedAnswer: ans,
            answer: ans,
            options: opts,
            hint: String(pr.hint || ''),
          };
        }
      );
      return res.json({
        ...parsed,
        explanations,
        betterVocabulary,
        practiceDrills,
        practiceItems: practiceDrills,
      });
    } catch (error) {
      console.error('Error in /api/writing/v2:', error);
      const formatted = formatApiError(error, 'Writing 2.0 barlagy ýerine ýetirilmedi.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 15. AI Error Analyzer Drill Generator
  app.post('/api/errors/drill', async (req, res) => {
    try {
      const uiLang = normalizeUiLang(req.body?.uiLang);
      const category = String(req.body?.category || 'prepositions');
      const sampleMistakes = Array.isArray(req.body?.sampleMistakes) ? req.body.sampleMistakes.slice(0, 6) : [];
      const ai = getAiClient();

      const langCue =
        uiLang === 'ru'
          ? 'Write explanation and item explanations in Russian.'
          : uiLang === 'en'
          ? 'Write explanations in clear English.'
          : 'Write explanations in clean Turkmen (ä, ö, ü, ý, ž, ň, ş, ç).';

      const prompt = `Create a targeted 8-question remedial drill for an English learner struggling with "${category}".
${langCue}
Sample past errors: ${JSON.stringify(sampleMistakes)}
Return:
- ruleSummary: concise explanation of the core rule
- questions: 8 multiple-choice fill-in-the-blank or error-correction questions ({ id, prompt, options (4), correctIndex (0-3), explanation }).`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            ruleSummary: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  prompt: { type: Type.STRING },
                  options: { type: Type.ARRAY, items: { type: Type.STRING } },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                },
                required: ['id', 'prompt', 'options', 'correctIndex', 'explanation'],
              },
            },
          },
          required: ['ruleSummary', 'questions'],
        },
      });

      return res.json(JSON.parse((response.text ?? '{}').trim()));
    } catch (error) {
      console.error('Error in /api/errors/drill:', error);
      const formatted = formatApiError(error, 'Ýöriteleşdirilen maşk döredilmedi.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 16. Smart Reader Paragraph Main-Idea & Key Vocabulary Analysis
  app.post('/api/reader/paragraphs', async (req, res) => {
    try {
      const uiLang = normalizeUiLang(req.body?.uiLang);
      const rawText = String(req.body?.rawText || req.body?.text || '').trim();
      if (!rawText) return res.status(400).json({ error: 'Tekst boş bolmaly däl.' });

      const paragraphs = rawText
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean)
        .slice(0, 8);

      const langCue =
        uiLang === 'ru'
          ? 'Write mainIdea in Russian.'
          : uiLang === 'en'
          ? 'Write mainIdea in English.'
          : 'Write mainIdea in clean Turkmen.';

      const ai = getAiClient();
      const prompt = `Analyze each paragraph of this English text. ${langCue}
Paragraphs: ${JSON.stringify(paragraphs)}
Return an array of { index, mainIdea, keyWords (3-5 English words) }.`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              index: { type: Type.INTEGER },
              mainIdea: { type: Type.STRING },
              keyWords: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['index', 'mainIdea', 'keyWords'],
          },
        },
      });

      const parsedArr = JSON.parse((response.text ?? '[]').trim());
      const normalized = (Array.isArray(parsedArr) ? parsedArr : []).map((p: Record<string, unknown>, idx: number) => {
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
      });
      return res.json({ paragraphs: normalized });
    } catch (error) {
      console.error('Error in /api/reader/paragraphs:', error);
      const formatted = formatApiError(error, 'Abzas seljermesi şowsuz boldy.');
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // 17. TOEFL 2026 Format Question Set Generator
  app.post('/api/toefl/generate', async (req, res) => {
    try {
      const uiLang = normalizeUiLang(req.body?.uiLang);
      const section = String(req.body?.section || 'reading');
      const taskType = String(req.body?.taskType || 'academic_passage');
      const ai = getAiClient();

      const prompt = `Generate 3 authentic TOEFL iBT 2026 (1-6 band scale) practice items for section="${section}", taskType="${taskType}".
Include passageText (if reading), audioScript (if listening/speaking), prompt, 4 options + correctIndex (for MC), or expectedText + hint (for writing/speaking), and trilingual explanations (explanationTk, explanationRu, explanationEn).`;

      const response = await generateWithRetry(ai, prompt, {
        systemInstruction: getLinguistInstruction(uiLang),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              passageText: { type: Type.STRING },
              audioScript: { type: Type.STRING },
              prompt: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctIndex: { type: Type.INTEGER },
              expectedText: { type: Type.STRING },
              hint: { type: Type.STRING },
              explanationTk: { type: Type.STRING },
              explanationRu: { type: Type.STRING },
              explanationEn: { type: Type.STRING },
            },
            required: ['title', 'prompt', 'explanationTk', 'explanationRu', 'explanationEn'],
          },
        },
      });

      const arr = JSON.parse((response.text ?? '[]').trim());
      const now = Date.now();
      const items = (Array.isArray(arr) ? arr : []).map((q: Record<string, unknown>, idx: number) => ({
        id: `t26-gen-${now}-${idx}`,
        section,
        taskType,
        title: String(q.title || `TOEFL 2026 ${taskType}`),
        passageText: q.passageText ? String(q.passageText) : undefined,
        audioScript: q.audioScript ? String(q.audioScript) : undefined,
        prompt: String(q.prompt || ''),
        options: Array.isArray(q.options) && q.options.length ? q.options.map(String).slice(0, 4) : undefined,
        correctIndex: typeof q.correctIndex === 'number' ? Math.max(0, Math.min(3, q.correctIndex)) : undefined,
        expectedText: q.expectedText ? String(q.expectedText) : undefined,
        hint: q.hint ? String(q.hint) : undefined,
        explanationTk: String(q.explanationTk || ''),
        explanationRu: String(q.explanationRu || ''),
        explanationEn: String(q.explanationEn || ''),
      }));
      return res.json({ items });
    } catch (error) {
      console.error('Error in /api/toefl/generate:', error);
      const formatted = formatApiError(error, 'TOEFL 2026 ýumşy döredilmedi.');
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
