export type SheetFont = 'serif' | 'sans' | 'mono';

export type ViewMode = 'read' | 'write' | 'markdown' | 'html';

export type ExportFormat = 'markdown' | 'html' | 'pdf';

export type PdfPageSize = 'a4' | 'letter';

export type StyleMatchMode =
  | 'exact'
  | 'formatting'
  | 'color'
  | 'highlight'
  | 'fontSize'
  | 'fontFamily'
  | 'block';

export type EncodingMatchMode =
  | 'language'
  | 'script'
  | 'utf8-width'
  | 'non-ascii'
  | 'lang-attr'
  | 'rtl';

export interface StyleSignature {
  key: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  code: boolean;
  link: boolean;
  fontFamily: string;
  fontSize: number;
  color: string;
  backgroundColor: string | null;
  blockTag: string;
}

export type ScriptId =
  | 'ascii-latin'
  | 'latin-extended'
  | 'vietnamese-latin'
  | 'japanese-hiragana'
  | 'japanese-katakana'
  | 'cjk-han'
  | 'korean-hangul'
  | 'cyrillic'
  | 'arabic'
  | 'hebrew'
  | 'greek'
  | 'devanagari'
  | 'tibetan'
  | 'thai'
  | 'bengali'
  | 'tamil'
  | 'georgian'
  | 'armenian'
  | 'ethiopic'
  | 'fullwidth'
  | 'emoji'
  | 'math-symbol'
  | 'common';

export type LanguageGroupId =
  | 'ascii-latin'
  | 'latin-extended'
  | 'vietnamese'
  | 'japanese'
  | 'chinese'
  | 'korean'
  | 'cyrillic'
  | 'arabic'
  | 'hebrew'
  | 'greek'
  | 'devanagari'
  | 'tibetan'
  | 'thai'
  | 'bengali'
  | 'tamil'
  | 'georgian'
  | 'armenian'
  | 'ethiopic'
  | 'fullwidth'
  | 'emoji'
  | 'math-symbol'
  | 'common';

export type Utf8ByteWidth = 1 | 2 | 3 | 4;

export interface EncodingInfo {
  languageGroup: LanguageGroupId;
  languageLabel: string;
  encodingHint: string;
  primaryScript: ScriptId;
  scriptLabel: string;
  utf8Bytes: Utf8ByteWidth;
  utf8Label: string;
  isRtl: boolean;
  isNonAscii: boolean;
  langAttr: string | null;
  sampleCodepoint: string;
}

export interface TextSegment {
  node: Text;
  start: number;
  end: number;
}

export interface TextMatchSpan {
  id: string;
  text: string;
  segments: TextSegment[];
}

export interface HighlightRect {
  matchId: string;
  matchIndex: number;
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ActiveMultiSelection {
  kind: 'style' | 'encoding';
  mode: StyleMatchMode | EncodingMatchMode;
  label: string;
  detail: string;
  spans: TextMatchSpan[];
  focusedIndex: number;
  signature?: StyleSignature;
  encoding?: EncodingInfo;
}

export interface StyleOptionSummary {
  mode: StyleMatchMode;
  label: string;
  detail: string;
  count: number;
}

export interface EncodingOptionSummary {
  mode: EncodingMatchMode;
  label: string;
  detail: string;
  count: number;
}

export interface DocumentStyleEntry {
  signature: StyleSignature;
  label: string;
  count: number;
  sample: string;
}

export interface DocumentEncodingEntry {
  languageGroup: LanguageGroupId;
  label: string;
  encodingHint: string;
  count: number;
  charCount: number;
  sample: string;
  isRtl: boolean;
}

export interface DocumentStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  paragraphs: number;
  readingMinutes: number;
  scriptCount: number;
}

export interface FootnoteEntry {
  id: string;
  title?: string;
  text: string;
  url?: string;
}

export interface OrderedFootnote {
  number: number;
  entry: FootnoteEntry;
  refIds: string[];
}

export interface DocumentVersion {
  id: string;
  versionNumber: number;
  timestamp: number;
  title: string;
  html: string;
  footnotes: Record<string, FootnoteEntry>;
  summary?: string;
}

