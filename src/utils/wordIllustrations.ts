import { CEFRLevel } from '../types';

function hashWord(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const LEVEL_PALETTES: Record<string, { bg1: string; bg2: string; accent: string; soft: string }> = {
  A1: { bg1: '#ecfdf5', bg2: '#d1fae5', accent: '#059669', soft: '#6ee7b7' },
  A2: { bg1: '#f0f9ff', bg2: '#e0f2fe', accent: '#0284c7', soft: '#7dd3fc' },
  B1: { bg1: '#fefce8', bg2: '#fef3c7', accent: '#d97706', soft: '#fcd34d' },
  B2: { bg1: '#eef2ff', bg2: '#e0e7ff', accent: '#4f46e5', soft: '#a5b4fc' },
  C1: { bg1: '#faf5ff', bg2: '#f3e8ff', accent: '#9333ea', soft: '#d8b4fe' },
  C2: { bg1: '#fff1f2', bg2: '#ffe4e6', accent: '#e11d48', soft: '#fda4af' },
};

function pickSemanticMotif(wordLower: string, posLower: string, accent: string, soft: string): string {
  if (/(book|read|study|learn|library|write|word|text|context|homework|school|exam)/.test(wordLower)) {
    return `
      <rect x="92" y="54" width="66" height="84" rx="8" fill="#ffffff" stroke="${accent}" stroke-width="4"/>
      <rect x="162" y="54" width="66" height="84" rx="8" fill="#ffffff" stroke="${accent}" stroke-width="4"/>
      <line x1="106" y1="76" x2="144" y2="76" stroke="${soft}" stroke-width="4" stroke-linecap="round"/>
      <line x1="106" y1="92" x2="144" y2="92" stroke="${soft}" stroke-width="4" stroke-linecap="round"/>
      <line x1="106" y1="108" x2="134" y2="108" stroke="${soft}" stroke-width="4" stroke-linecap="round"/>
      <line x1="176" y1="76" x2="214" y2="76" stroke="${soft}" stroke-width="4" stroke-linecap="round"/>
      <line x1="176" y1="92" x2="214" y2="92" stroke="${soft}" stroke-width="4" stroke-linecap="round"/>
      <circle cx="195" cy="114" r="9" fill="${accent}" opacity="0.85"/>
    `;
  }
  if (/(tea|coffee|drink|cup|breakfast|bread|melon|fruit|eat|food|apple|water)/.test(wordLower)) {
    return `
      <path d="M104 80 H200 V116 C200 138 180 150 152 150 C124 150 104 138 104 116 Z" fill="#ffffff" stroke="${accent}" stroke-width="4"/>
      <path d="M200 88 C222 88 226 118 200 122" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
      <line x1="92" y1="156" x2="214" y2="156" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
      <path d="M134 62 Q126 48 136 36" fill="none" stroke="${soft}" stroke-width="4" stroke-linecap="round"/>
      <path d="M158 60 Q150 44 160 32" fill="none" stroke="${soft}" stroke-width="4" stroke-linecap="round"/>
      <path d="M180 64 Q172 50 182 38" fill="none" stroke="${soft}" stroke-width="4" stroke-linecap="round"/>
    `;
  }
  if (/(sun|warm|morning|day|sky|light|shine|tree|garden|canopy|nature|rain|wind)/.test(wordLower)) {
    return `
      <circle cx="160" cy="84" r="32" fill="${soft}" stroke="${accent}" stroke-width="4"/>
      <path d="M160 34 V44 M160 124 V134 M110 84 H120 M200 84 H210 M125 49 L132 56 M188 112 L195 119 M195 49 L188 56 M132 112 L125 119" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
      <path d="M74 152 Q118 122 162 146 T248 144 L248 172 L74 172 Z" fill="${accent}" opacity="0.22"/>
    `;
  }
  if (/(house|home|city|market|building|infrastructure|room|library|place)/.test(wordLower)) {
    return `
      <polygon points="160,42 92,96 228,96" fill="${soft}" stroke="${accent}" stroke-width="4" stroke-linejoin="round"/>
      <rect x="108" y="96" width="104" height="62" rx="4" fill="#ffffff" stroke="${accent}" stroke-width="4"/>
      <rect x="146" y="118" width="28" height="40" rx="3" fill="${accent}" opacity="0.85"/>
      <rect x="118" y="110" width="18" height="18" rx="2" fill="${soft}"/>
      <rect x="184" y="110" width="18" height="18" rx="2" fill="${soft}"/>
    `;
  }
  if (/(bus|train|plane|taxi|travel|walk|go|trip|car|street|road|way)/.test(wordLower)) {
    return `
      <rect x="86" y="68" width="148" height="64" rx="14" fill="#ffffff" stroke="${accent}" stroke-width="4"/>
      <rect x="102" y="82" width="32" height="22" rx="4" fill="${soft}"/>
      <rect x="144" y="82" width="32" height="22" rx="4" fill="${soft}"/>
      <rect x="186" y="82" width="32" height="22" rx="4" fill="${soft}"/>
      <circle cx="118" cy="136" r="13" fill="${accent}"/>
      <circle cx="202" cy="136" r="13" fill="${accent}"/>
      <line x1="68" y1="154" x2="252" y2="154" stroke="${accent}" stroke-width="3" stroke-dasharray="10 8" stroke-linecap="round"/>
    `;
  }
  if (/(memory|think|mind|idea|comprehend|resilient|fluent|persistent|smart|know|acquire)/.test(wordLower)) {
    return `
      <circle cx="160" cy="84" r="34" fill="#ffffff" stroke="${accent}" stroke-width="4"/>
      <path d="M144 82 C144 68 176 68 176 82 C176 92 167 96 167 104 H153 C153 96 144 92 144 82 Z" fill="${soft}"/>
      <rect x="149" y="122" width="22" height="12" rx="4" fill="${accent}"/>
      <path d="M108 66 L94 56 M212 66 L226 56 M160 36 V24" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
    `;
  }
  if (/(friend|people|family|smile|speak|dialogue|talk|happy|love|polite)/.test(wordLower)) {
    return `
      <circle cx="132" cy="76" r="20" fill="${soft}" stroke="${accent}" stroke-width="4"/>
      <path d="M98 144 C98 118 166 118 166 144" fill="#ffffff" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
      <circle cx="192" cy="82" r="18" fill="#ffffff" stroke="${accent}" stroke-width="4"/>
      <path d="M162 144 C162 122 222 122 222 144" fill="${soft}" stroke="${accent}" stroke-width="4" stroke-linecap="round"/>
    `;
  }
  if (posLower.includes('işlik') || posLower.includes('verb')) {
    return `
      <circle cx="132" cy="96" r="28" fill="#ffffff" stroke="${accent}" stroke-width="4"/>
      <polygon points="124,84 148,96 124,108" fill="${accent}"/>
      <path d="M172 78 H234 M172 98 H220 M172 118 H204" stroke="${accent}" stroke-width="5" stroke-linecap="round"/>
    `;
  }

  // Balanced editorial geometric emblem fallback
  const initial = escapeXml(wordLower.slice(0, 1).toUpperCase() || 'D');
  return `
    <circle cx="160" cy="94" r="46" fill="#ffffff" stroke="${accent}" stroke-width="4"/>
    <circle cx="160" cy="94" r="36" fill="${soft}" opacity="0.45"/>
    <text x="160" y="109" text-anchor="middle" font-family="system-ui, sans-serif" font-size="44" font-weight="800" fill="${accent}">${initial}</text>
  `;
}

export function getOfflineWordIllustrationSvgDataUrl(
  word: string,
  partOfSpeech = '',
  level: CEFRLevel | string = 'B1'
): string {
  const cleanWord = word.trim() || 'word';
  const wordLower = cleanWord.toLowerCase();
  const palette = LEVEL_PALETTES[level] || LEVEL_PALETTES.B1;
  const h = hashWord(wordLower);
  const decX1 = 28 + (h % 35);
  const decX2 = 258 + (h % 30);
  const motif = pickSemanticMotif(wordLower, partOfSpeech.toLowerCase(), palette.accent, palette.soft);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 190" width="320" height="190">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.bg1}"/>
      <stop offset="100%" stop-color="${palette.bg2}"/>
    </linearGradient>
  </defs>
  <rect width="320" height="190" rx="14" fill="url(#bg)"/>
  <circle cx="${decX1}" cy="34" r="22" fill="${palette.soft}" opacity="0.35"/>
  <circle cx="${decX2}" cy="156" r="28" fill="${palette.soft}" opacity="0.3"/>
  ${motif}
  <rect x="14" y="14" width="44" height="22" rx="6" fill="${palette.accent}"/>
  <text x="36" y="29" text-anchor="middle" font-family="monospace" font-size="12" font-weight="700" fill="#ffffff">${escapeXml(String(level))}</text>
  <text x="160" y="176" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${palette.accent}">${escapeXml(cleanWord.slice(0, 26))}</text>
</svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function sanitizeSvgToDataUrl(rawSvg: string): string | null {
  const match = rawSvg.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;
  let cleaned = match[0]
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
  if (!/xmlns=/i.test(cleaned)) {
    cleaned = cleaned.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned)}`;
}

export async function compressImageFileToDataUrl(
  file: File,
  maxDim = 480,
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function compressImageDataUrlToCompactJpeg(
  dataUrl: string,
  maxDim = 280,
  quality = 0.64
): Promise<string> {
  if (!dataUrl || dataUrl.startsWith('data:image/svg+xml')) {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onerror = () => resolve(dataUrl);
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round((img.width || maxDim) * scale));
        const height = Math.max(1, Math.round((img.height || maxDim) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(dataUrl);
      }
    };
    img.src = dataUrl;
  });
}


