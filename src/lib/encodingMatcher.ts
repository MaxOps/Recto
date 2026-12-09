import type {
  DocumentEncodingEntry,
  EncodingInfo,
  EncodingMatchMode,
  EncodingOptionSummary,
  LanguageGroupId,
  ScriptId,
  TextMatchSpan,
  TextSegment,
  Utf8ByteWidth,
} from '../types';

const BLOCK_TAGS = new Set([
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'P',
  'DIV',
  'LI',
  'BLOCKQUOTE',
  'PRE',
  'TH',
  'TD',
]);

interface LanguageMeta {
  label: string;
  encodingHint: string;
  isRtl?: boolean;
}

const LANGUAGE_META: Record<LanguageGroupId, LanguageMeta> = {
  'ascii-latin': { label: 'Latin (Basic ASCII)', encodingHint: 'UTF-8 · ASCII 7-bit' },
  'latin-extended': { label: 'Latin Extended', encodingHint: 'UTF-8 · ISO-8859-1 / Latin-Ext' },
  vietnamese: { label: 'Vietnamese Latin', encodingHint: 'UTF-8 · VISCII / Latin-Ext-Add' },
  japanese: { label: 'Japanese', encodingHint: 'UTF-8 · Shift_JIS / EUC-JP' },
  chinese: { label: 'Chinese / CJK Han', encodingHint: 'UTF-8 · GB18030 / Big5' },
  korean: { label: 'Korean Hangul', encodingHint: 'UTF-8 · EUC-KR / CP949' },
  cyrillic: { label: 'Cyrillic', encodingHint: 'UTF-8 · ISO-8859-5 / KOI8-R' },
  arabic: { label: 'Arabic', encodingHint: 'UTF-8 · Windows-1256 (RTL)', isRtl: true },
  hebrew: { label: 'Hebrew', encodingHint: 'UTF-8 · ISO-8859-8 (RTL)', isRtl: true },
  greek: { label: 'Greek', encodingHint: 'UTF-8 · ISO-8859-7' },
  devanagari: { label: 'Devanagari', encodingHint: 'UTF-8 · ISCII' },
  tibetan: { label: 'Tibetan', encodingHint: 'UTF-8 · U+0F00–0FFF' },
  thai: { label: 'Thai', encodingHint: 'UTF-8 · TIS-620 / Windows-874' },
  bengali: { label: 'Bengali', encodingHint: 'UTF-8 · ISCII' },
  tamil: { label: 'Tamil', encodingHint: 'UTF-8 · TSCII / UTF-8' },
  georgian: { label: 'Georgian', encodingHint: 'UTF-8 · U+10A0–10FF' },
  armenian: { label: 'Armenian', encodingHint: 'UTF-8 · ArmSCII-8' },
  ethiopic: { label: 'Ethiopic', encodingHint: 'UTF-8 · U+1200–137F' },
  fullwidth: { label: 'Fullwidth CJK Forms', encodingHint: 'UTF-8 · U+FF00–FFEF' },
  emoji: { label: 'Emoji & Pictographs', encodingHint: 'UTF-8 4-byte · Astral Plane' },
  'math-symbol': { label: 'Symbols & Math', encodingHint: 'UTF-8 · Unicode Symbols' },
  common: { label: 'Numbers & Punctuation', encodingHint: 'UTF-8 · Common' },
};

const SCRIPT_LABELS: Record<ScriptId, string> = {
  'ascii-latin': 'Basic Latin (ASCII)',
  'latin-extended': 'Latin Extended (Diacritics)',
  'vietnamese-latin': 'Vietnamese Latin Additional',
  'japanese-hiragana': 'Hiragana',
  'japanese-katakana': 'Katakana',
  'cjk-han': 'CJK Unified Ideographs (Han)',
  'korean-hangul': 'Hangul',
  cyrillic: 'Cyrillic',
  arabic: 'Arabic',
  hebrew: 'Hebrew',
  greek: 'Greek',
  devanagari: 'Devanagari',
  tibetan: 'Tibetan',
  thai: 'Thai',
  bengali: 'Bengali',
  tamil: 'Tamil',
  georgian: 'Georgian',
  armenian: 'Armenian',
  ethiopic: 'Ethiopic',
  fullwidth: 'Halfwidth / Fullwidth Forms',
  emoji: 'Emoji / Surrogate Pair',
  'math-symbol': 'Math & Technical Symbols',
  common: 'Common Punctuation / Digits',
};

const UTF8_LABELS: Record<Utf8ByteWidth, string> = {
  1: '1-byte UTF-8 (ASCII U+0000–007F)',
  2: '2-byte UTF-8 (U+0080–07FF)',
  3: '3-byte UTF-8 (U+0800–FFFF)',
  4: '4-byte UTF-8 (U+10000–10FFFF)',
};

export function getUtf8ByteWidth(cp: number): Utf8ByteWidth {
  if (cp <= 0x7f) return 1;
  if (cp <= 0x7ff) return 2;
  if (cp <= 0xffff) return 3;
  return 4;
}

export function classifyCodePoint(cp: number): ScriptId {
  // Basic ASCII letters
  if ((cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a)) {
    return 'ascii-latin';
  }
  // ASCII digits, whitespace, punctuation -> common
  if (cp <= 0x7f) {
    return 'common';
  }
  // Non-breaking space & common typographic punctuation (quotes, dashes, ellipsis, bullets)
  if (
    cp === 0x00a0 ||
    cp === 0x00ab ||
    cp === 0x00bb ||
    cp === 0x00b7 ||
    (cp >= 0x2000 && cp <= 0x206f)
  ) {
    return 'common';
  }
  // Vietnamese precomposed Latin Extended Additional
  if (
    (cp >= 0x1ea0 && cp <= 0x1ef9) ||
    cp === 0x0102 ||
    cp === 0x0103 ||
    cp === 0x0110 ||
    cp === 0x0111 ||
    cp === 0x01a0 ||
    cp === 0x01a1 ||
    cp === 0x01af ||
    cp === 0x01b0
  ) {
    return 'vietnamese-latin';
  }
  // Latin-1 Supplement letters, Latin Extended-A/B, Latin Extended Additional
  if (
    (cp >= 0x00c0 && cp <= 0x024f && cp !== 0x00d7 && cp !== 0x00f7) ||
    (cp >= 0x1e00 && cp <= 0x1eff) ||
    (cp >= 0x2c60 && cp <= 0x2c7f) ||
    (cp >= 0xa720 && cp <= 0xa7ff)
  ) {
    return 'latin-extended';
  }
  // Greek and Coptic + Greek Extended
  if ((cp >= 0x0370 && cp <= 0x03ff) || (cp >= 0x1f00 && cp <= 0x1fff)) {
    return 'greek';
  }
  // Cyrillic + Supplement + Extended
  if (
    (cp >= 0x0400 && cp <= 0x052f) ||
    (cp >= 0x2de0 && cp <= 0x2dff) ||
    (cp >= 0xa640 && cp <= 0xa69f)
  ) {
    return 'cyrillic';
  }
  // Armenian
  if ((cp >= 0x0530 && cp <= 0x058f) || (cp >= 0xfb13 && cp <= 0xfb17)) {
    return 'armenian';
  }
  // Hebrew
  if ((cp >= 0x0590 && cp <= 0x05ff) || (cp >= 0xfb1d && cp <= 0xfb4f)) {
    return 'hebrew';
  }
  // Arabic + Supplement + Extended + Presentation Forms
  if (
    (cp >= 0x0600 && cp <= 0x06ff) ||
    (cp >= 0x0750 && cp <= 0x077f) ||
    (cp >= 0x08a0 && cp <= 0x08ff) ||
    (cp >= 0xfb50 && cp <= 0xfdff) ||
    (cp >= 0xfe70 && cp <= 0xfeff)
  ) {
    return 'arabic';
  }
  // Devanagari
  if ((cp >= 0x0900 && cp <= 0x097f) || (cp >= 0xa8e0 && cp <= 0xa8ff)) {
    return 'devanagari';
  }
  // Bengali
  if (cp >= 0x0980 && cp <= 0x09ff) {
    return 'bengali';
  }
  // Tamil
  if (cp >= 0x0b80 && cp <= 0x0bff) {
    return 'tamil';
  }
  // Thai
  if (cp >= 0x0e00 && cp <= 0x0e7f) {
    return 'thai';
  }
  // Tibetan (consonants, subjoined stacks, vowel signs, tsheg, and shad)
  if (cp >= 0x0f00 && cp <= 0x0fff) {
    return 'tibetan';
  }
  // Georgian
  if ((cp >= 0x10a0 && cp <= 0x10ff) || (cp >= 0x1c90 && cp <= 0x1cbf)) {
    return 'georgian';
  }
  // Ethiopic
  if (cp >= 0x1200 && cp <= 0x137f) {
    return 'ethiopic';
  }
  // Hiragana
  if (cp >= 0x3040 && cp <= 0x309f) {
    return 'japanese-hiragana';
  }
  // Katakana + Phonetic Extensions + Halfwidth Katakana
  if (
    (cp >= 0x30a0 && cp <= 0x30ff) ||
    (cp >= 0x31f0 && cp <= 0x31ff) ||
    (cp >= 0xff65 && cp <= 0xff9f)
  ) {
    return 'japanese-katakana';
  }
  // Hangul (Syllables, Jamo, Compatibility Jamo)
  if (
    (cp >= 0xac00 && cp <= 0xd7af) ||
    (cp >= 0x1100 && cp <= 0x11ff) ||
    (cp >= 0x3130 && cp <= 0x318f)
  ) {
    return 'korean-hangul';
  }
  // CJK Unified Ideographs + Extensions + Compatibility
  if (
    (cp >= 0x4e00 && cp <= 0x9fff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0x20000 && cp <= 0x2ebef) ||
    (cp >= 0x3100 && cp <= 0x312f) // Bopomofo
  ) {
    return 'cjk-han';
  }
  // CJK Punctuation -> common (so it cleanly bridges inside Japanese or Chinese runs)
  if (cp >= 0x3000 && cp <= 0x303f) {
    return 'common';
  }
  // Fullwidth Latin / punctuation
  if (cp >= 0xff01 && cp <= 0xff60) {
    return 'fullwidth';
  }
  // Emoji & Supplemental Pictographs
  if (
    cp >= 0x1f000 ||
    (cp >= 0x2600 && cp <= 0x27bf) ||
    cp === 0xfe0f ||
    cp === 0x200d
  ) {
    return 'emoji';
  }
  // Math / arrows / technical symbols / currency
  if (
    (cp >= 0x2100 && cp <= 0x25ff) ||
    (cp >= 0x27c0 && cp <= 0x27ff) ||
    (cp >= 0x2900 && cp <= 0x2bff) ||
    cp === 0x00d7 ||
    cp === 0x00f7 ||
    cp === 0x20ac
  ) {
    return 'math-symbol';
  }
  // Combining diacritical marks -> inherit/treat as latin-extended
  if (cp >= 0x0300 && cp <= 0x036f) {
    return 'latin-extended';
  }
  return 'common';
}

function scriptToBaseGroup(script: ScriptId): LanguageGroupId {
  switch (script) {
    case 'japanese-hiragana':
    case 'japanese-katakana':
      return 'japanese';
    case 'cjk-han':
      return 'chinese';
    case 'korean-hangul':
      return 'korean';
    case 'vietnamese-latin':
      return 'vietnamese';
    default:
      return script;
  }
}

export function getAncestorLang(node: Node, root: HTMLElement): string | null {
  let cur: HTMLElement | null =
    node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
  while (cur && cur !== root) {
    const lang = cur.getAttribute('lang');
    if (lang && lang.trim()) return lang.trim().toLowerCase();
    cur = cur.parentElement;
  }
  return null;
}

function getNearestBlock(node: Node, root: HTMLElement): HTMLElement {
  let cur: HTMLElement | null =
    node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
  while (cur && cur !== root) {
    if (BLOCK_TAGS.has(cur.tagName)) return cur;
    cur = cur.parentElement;
  }
  return root;
}

interface FlatChar {
  node: Text;
  offset: number;
  length: number; // 1 for BMP, 2 for surrogate pair
  cp: number;
  script: ScriptId;
  group: LanguageGroupId;
  utf8: Utf8ByteWidth;
  langAttr: string | null;
  isRtl: boolean;
  isWhitespace: boolean;
}

function flattenBlockChars(block: HTMLElement, root: HTMLElement): FlatChar[] {
  const chars: FlatChar[] = [];
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, null);
  let cur = walker.nextNode();
  while (cur) {
    const t = cur as Text;
    const insideFootnote =
      t.parentElement && Boolean(t.parentElement.closest('sup[data-fn-id]'));
    // Only include text nodes whose nearest block is THIS block (avoid double-counting nested lists/quotes)
    if (!insideFootnote && getNearestBlock(t, root) === block) {
      const langAttr = getAncestorLang(t, root);
      const data = t.data;
      let i = 0;
      while (i < data.length) {
        const cp = data.codePointAt(i)!;
        const len = cp > 0xffff ? 2 : 1;
        const script = classifyCodePoint(cp);
        let group = scriptToBaseGroup(script);

        // Respect explicit lang="ja" on CJK Han
        if (script === 'cjk-han' && langAttr && langAttr.startsWith('ja')) {
          group = 'japanese';
        }
        // Respect explicit lang="vi" on Latin
        if (
          (script === 'ascii-latin' || script === 'latin-extended') &&
          langAttr &&
          langAttr.startsWith('vi')
        ) {
          group = 'vietnamese';
        }

        const isRtl = group === 'arabic' || group === 'hebrew';
        const isWhitespace = /\s|\u00A0/.test(data.slice(i, i + len));

        chars.push({
          node: t,
          offset: i,
          length: len,
          cp,
          script,
          group,
          utf8: getUtf8ByteWidth(cp),
          langAttr,
          isRtl,
          isWhitespace,
        });
        i += len;
      }
    }
    cur = walker.nextNode();
  }

  // Contextual promotion 1: Promote CJK Han chars belonging to a phrase with Hiragana/Katakana to 'japanese'
  // Walk contiguous CJK + Kana + short common punctuation runs
  let runStart = -1;
  const finalizeCjkRun = (start: number, end: number) => {
    let hasKana = false;
    for (let k = start; k < end; k++) {
      if (
        chars[k].script === 'japanese-hiragana' ||
        chars[k].script === 'japanese-katakana'
      ) {
        hasKana = true;
        break;
      }
    }
    if (hasKana) {
      for (let k = start; k < end; k++) {
        if (chars[k].script === 'cjk-han') {
          chars[k].group = 'japanese';
        }
      }
    }
  };

  for (let i = 0; i < chars.length; i++) {
    const s = chars[i].script;
    const isCjkLike =
      s === 'cjk-han' ||
      s === 'japanese-hiragana' ||
      s === 'japanese-katakana' ||
      (s === 'common' &&
        runStart !== -1 &&
        !chars[i].isWhitespace &&
        /[、。・「」『』（）・ー〜！？：；0-9]/.test(
          chars[i].node.data.slice(chars[i].offset, chars[i].offset + chars[i].length)
        ));
    if (isCjkLike) {
      if (runStart === -1) runStart = i;
    } else if (runStart !== -1) {
      finalizeCjkRun(runStart, i);
      runStart = -1;
    }
  }
  if (runStart !== -1) finalizeCjkRun(runStart, chars.length);

  // Contextual promotion 2: Inside a single Latin word, if any character is Vietnamese or Latin Extended,
  // classify the entire word consistently so selecting "café" or "naïve" highlights the whole accented word!
  let wordStart = -1;
  const finalizeLatinWord = (start: number, end: number) => {
    let hasVietnamese = false;
    let hasExtended = false;
    for (let k = start; k < end; k++) {
      if (chars[k].script === 'vietnamese-latin') hasVietnamese = true;
      else if (chars[k].script === 'latin-extended') hasExtended = true;
    }
    if (hasVietnamese) {
      for (let k = start; k < end; k++) {
        chars[k].group = 'vietnamese';
      }
    } else if (hasExtended) {
      for (let k = start; k < end; k++) {
        chars[k].group = 'latin-extended';
      }
    }
  };

  for (let i = 0; i < chars.length; i++) {
    const s = chars[i].script;
    const isLatinLetter =
      s === 'ascii-latin' ||
      s === 'latin-extended' ||
      s === 'vietnamese-latin';
    if (isLatinLetter) {
      if (wordStart === -1) wordStart = i;
    } else if (wordStart !== -1) {
      finalizeLatinWord(wordStart, i);
      wordStart = -1;
    }
  }
  if (wordStart !== -1) finalizeLatinWord(wordStart, chars.length);

  return chars;
}

function getAllBlocks(root: HTMLElement): HTMLElement[] {
  const blocks: HTMLElement[] = [];
  const seen = new Set<HTMLElement>();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  let cur = walker.nextNode();
  while (cur) {
    if (cur.textContent && cur.textContent.length > 0) {
      const b = getNearestBlock(cur, root);
      if (!seen.has(b)) {
        seen.add(b);
        blocks.push(b);
      }
    }
    cur = walker.nextNode();
  }
  return blocks;
}

export function detectEncodingFromRange(
  range: Range,
  root: HTMLElement
): EncodingInfo | null {
  const selectedText = range.toString();
  if (!selectedText.trim()) return null;

  const anchorBlock = getNearestBlock(range.startContainer, root);
  const blockChars = flattenBlockChars(anchorBlock, root);

  const selectedChars: FlatChar[] = [];
  for (const ch of blockChars) {
    try {
      const charRange = document.createRange();
      charRange.setStart(ch.node, ch.offset);
      charRange.setEnd(ch.node, ch.offset + ch.length);
      if (
        range.compareBoundaryPoints(Range.END_TO_START, charRange) < 0 &&
        range.compareBoundaryPoints(Range.START_TO_END, charRange) > 0
      ) {
        selectedChars.push(ch);
      }
    } catch {
      // ignore detached
    }
  }

  // Fallback if selection crosses blocks and anchor block had only whitespace
  const analysisChars: FlatChar[] =
    selectedChars.length > 0
      ? selectedChars
      : Array.from(selectedText).map((glyph) => {
          const cp = glyph.codePointAt(0)!;
          const script = classifyCodePoint(cp);
          const group = scriptToBaseGroup(script);
          return {
            node: document.createTextNode(glyph),
            offset: 0,
            length: glyph.length,
            cp,
            script,
            group,
            utf8: getUtf8ByteWidth(cp),
            langAttr: getAncestorLang(range.startContainer, root),
            isRtl: group === 'arabic' || group === 'hebrew',
            isWhitespace: /\s/.test(glyph),
          };
        });

  const groupCounts = new Map<LanguageGroupId, number>();
  const scriptCounts = new Map<ScriptId, number>();
  const utf8Counts = new Map<Utf8ByteWidth, number>();
  let sampleCp: number | null = null;
  let hasNonAscii = false;
  let langAttr: string | null = null;

  for (const ch of analysisChars) {
    if (ch.isWhitespace) continue;
    if (ch.langAttr && !langAttr) langAttr = ch.langAttr;
    if (ch.cp > 0x7f) hasNonAscii = true;

    utf8Counts.set(ch.utf8, (utf8Counts.get(ch.utf8) || 0) + 1);
    if (ch.script !== 'common') {
      scriptCounts.set(ch.script, (scriptCounts.get(ch.script) || 0) + 1);
      groupCounts.set(ch.group, (groupCounts.get(ch.group) || 0) + 1);
      if (sampleCp === null || (sampleCp <= 0x7f && ch.cp > 0x7f)) {
        sampleCp = ch.cp;
      }
    } else if (sampleCp === null) {
      sampleCp = ch.cp;
    }
  }

  // Prefer non-ASCII / specific language group when a mixed selection has e.g. Japanese + punctuation
  let dominantGroup: LanguageGroupId = 'common';
  let maxGroup = -1;
  for (const [g, count] of groupCounts.entries()) {
    // Slight preference for specific Latin extended / Vietnamese if present inside selection
    const weight =
      g === 'vietnamese' || g === 'latin-extended' ? count * 1.15 : count;
    if (weight > maxGroup) {
      maxGroup = weight;
      dominantGroup = g;
    }
  }

  // Also check if Kana is present inside the raw selection to force Japanese
  if (
    dominantGroup === 'chinese' &&
    ((scriptCounts.get('japanese-hiragana') || 0) > 0 ||
      (scriptCounts.get('japanese-katakana') || 0) > 0)
  ) {
    dominantGroup = 'japanese';
  }

  let primaryScript: ScriptId = 'common';
  let maxScript = -1;
  for (const [s, count] of scriptCounts.entries()) {
    // Prefer extended Latin script if the user explicitly selected an accented character/word
    const weight =
      (s === 'latin-extended' || s === 'vietnamese-latin') && selectedText.trim().length <= 2
        ? count * 10
        : count;
    if (weight > maxScript) {
      maxScript = weight;
      primaryScript = s;
    }
  }

  // Pick dominant UTF-8 width (prefer multibyte if user selected accented word like "café")
  let dominantUtf8: Utf8ByteWidth = 1;
  if (hasNonAscii) {
    let bestW = -1;
    for (const [w, count] of utf8Counts.entries()) {
      if (w === 1) continue;
      if (count > bestW) {
        bestW = count;
        dominantUtf8 = w;
      }
    }
  }

  const meta = LANGUAGE_META[dominantGroup];
  const cpHex =
    sampleCp !== null
      ? `U+${sampleCp.toString(16).toUpperCase().padStart(4, '0')}`
      : 'U+0020';

  return {
    languageGroup: dominantGroup,
    languageLabel: meta.label,
    encodingHint: meta.encodingHint,
    primaryScript,
    scriptLabel: SCRIPT_LABELS[primaryScript],
    utf8Bytes: dominantUtf8,
    utf8Label: UTF8_LABELS[dominantUtf8],
    isRtl: Boolean(meta.isRtl),
    isNonAscii: hasNonAscii,
    langAttr,
    sampleCodepoint: cpHex,
  };
}

function buildSpansFromMask(
  chars: FlatChar[],
  mask: boolean[],
  bridgeCommon: boolean,
  prefix: string,
  startIdx: number
): TextMatchSpan[] {
  const effective = [...mask];

  // Bridge short 'common' punctuation/spaces strictly between two matched chars
  if (bridgeCommon) {
    let i = 0;
    while (i < chars.length) {
      if (effective[i]) {
        let j = i + 1;
        while (j < chars.length && !effective[j] && chars[j].script === 'common') {
          const glyph = chars[j].node.data.slice(
            chars[j].offset,
            chars[j].offset + chars[j].length
          );
          // Do not bridge across parentheses/brackets/pipes that separate bilingual glosses like "Hello (こんにちは)"
          if (/[()[\]{}|—–/\\]/.test(glyph)) break;
          j++;
        }
        if (j < chars.length && effective[j] && j > i + 1) {
          for (let k = i + 1; k < j; k++) {
            effective[k] = true;
          }
        }
        i = j;
      } else {
        i++;
      }
    }
  }

  const spans: TextMatchSpan[] = [];
  let i = 0;
  while (i < chars.length) {
    if (!effective[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < chars.length && effective[j]) j++;

    // Group contiguous chars within the same Text node into segments
    const segments: TextSegment[] = [];
    for (let k = i; k < j; k++) {
      const ch = chars[k];
      const prev = segments[segments.length - 1];
      if (prev && prev.node === ch.node && prev.end === ch.offset) {
        prev.end = ch.offset + ch.length;
      } else {
        segments.push({ node: ch.node, start: ch.offset, end: ch.offset + ch.length });
      }
    }

    const text = segments.map((s) => s.node.data.slice(s.start, s.end)).join('');
    if (text.trim().length > 0) {
      spans.push({
        id: `${prefix}-${startIdx + spans.length}`,
        text,
        segments,
      });
    }
    i = j;
  }

  return spans;
}

export function findMatchesByEncoding(
  root: HTMLElement,
  target: EncodingInfo,
  mode: EncodingMatchMode
): TextMatchSpan[] {
  const blocks = getAllBlocks(root);
  const allSpans: TextMatchSpan[] = [];

  for (const block of blocks) {
    const chars = flattenBlockChars(block, root);
    if (chars.length === 0) continue;

    const mask = chars.map((ch) => {
      switch (mode) {
        case 'language':
          return ch.group === target.languageGroup && !ch.isWhitespace;
        case 'script':
          return ch.script === target.primaryScript && !ch.isWhitespace;
        case 'utf8-width':
          return ch.utf8 === target.utf8Bytes && !ch.isWhitespace;
        case 'non-ascii':
          return ch.cp > 0x7f && !ch.isWhitespace;
        case 'lang-attr':
          return Boolean(target.langAttr && ch.langAttr === target.langAttr);
        case 'rtl':
          return ch.isRtl;
      }
    });

    const bridgeCommon =
      mode === 'language' ||
      mode === 'lang-attr' ||
      mode === 'rtl' ||
      (mode === 'utf8-width' && target.utf8Bytes === 1);

    const blockSpans = buildSpansFromMask(
      chars,
      mask,
      bridgeCommon,
      `enc-${mode}`,
      allSpans.length
    );
    allSpans.push(...blockSpans);
  }

  return allSpans;
}

export function findMatchesByLanguageGroup(
  root: HTMLElement,
  languageGroup: LanguageGroupId
): TextMatchSpan[] {
  const meta = LANGUAGE_META[languageGroup];
  const dummyInfo: EncodingInfo = {
    languageGroup,
    languageLabel: meta.label,
    encodingHint: meta.encodingHint,
    primaryScript: 'common',
    scriptLabel: meta.label,
    utf8Bytes: languageGroup === 'ascii-latin' ? 1 : 3,
    utf8Label: UTF8_LABELS[languageGroup === 'ascii-latin' ? 1 : 3],
    isRtl: Boolean(meta.isRtl),
    isNonAscii: languageGroup !== 'ascii-latin',
    langAttr: null,
    sampleCodepoint: 'U+0000',
  };
  return findMatchesByEncoding(root, dummyInfo, 'language');
}

export function buildEncodingOptions(
  root: HTMLElement,
  info: EncodingInfo
): { primary: EncodingOptionSummary; secondary: EncodingOptionSummary[] } {
  const primaryCount = findMatchesByEncoding(root, info, 'language').length;
  const primary: EncodingOptionSummary = {
    mode: 'language',
    label: info.languageLabel,
    detail: info.encodingHint,
    count: primaryCount,
  };

  const secondary: EncodingOptionSummary[] = [];

  if (info.langAttr) {
    secondary.push({
      mode: 'lang-attr',
      label: `HTML lang="${info.langAttr}"`,
      detail: 'Same element attribute',
      count: findMatchesByEncoding(root, info, 'lang-attr').length,
    });
  }

  secondary.push({
    mode: 'script',
    label: `Strict script (${info.scriptLabel})`,
    detail: `Exact Unicode block · ${info.sampleCodepoint}`,
    count: findMatchesByEncoding(root, info, 'script').length,
  });

  secondary.push({
    mode: 'utf8-width',
    label: `Same UTF-8 byte width`,
    detail: info.utf8Label,
    count: findMatchesByEncoding(root, info, 'utf8-width').length,
  });

  if (info.isNonAscii) {
    secondary.push({
      mode: 'non-ascii',
      label: 'All non-ASCII text',
      detail: 'Code points above U+007F',
      count: findMatchesByEncoding(root, info, 'non-ascii').length,
    });
  }

  if (info.isRtl) {
    secondary.push({
      mode: 'rtl',
      label: 'All right-to-left (RTL) scripts',
      detail: 'Arabic & Hebrew runs',
      count: findMatchesByEncoding(root, info, 'rtl').length,
    });
  }

  return { primary, secondary };
}

export function scanDocumentEncodings(root: HTMLElement): DocumentEncodingEntry[] {
  const blocks = getAllBlocks(root);
  const charCounts = new Map<LanguageGroupId, number>();

  for (const block of blocks) {
    const chars = flattenBlockChars(block, root);
    for (const ch of chars) {
      if (ch.group === 'common' || ch.isWhitespace) continue;
      charCounts.set(ch.group, (charCounts.get(ch.group) || 0) + 1);
    }
  }

  const entries: DocumentEncodingEntry[] = [];
  for (const [group, charCount] of charCounts.entries()) {
    const matches = findMatchesByLanguageGroup(root, group);
    if (matches.length === 0) continue;
    const meta = LANGUAGE_META[group];
    entries.push({
      languageGroup: group,
      label: meta.label,
      encodingHint: meta.encodingHint,
      count: matches.length,
      charCount,
      sample: matches[0].text.replace(/\s+/g, ' ').trim().slice(0, 40),
      isRtl: Boolean(meta.isRtl),
    });
  }

  entries.sort((a, b) => b.charCount - a.charCount);
  return entries;
}

export function getLanguageMeta(group: LanguageGroupId): LanguageMeta {
  return LANGUAGE_META[group];
}
