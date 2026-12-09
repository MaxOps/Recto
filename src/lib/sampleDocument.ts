export const SAMPLE_TITLE = 'Notes on Polyglot Typesetting';

export const PREVIOUS_SAMPLE_MARKER = '01. Mixing Styles Across a Draft';

export const SAMPLE_HTML = `<p>Paste any rich text, article, or multilingual notes directly onto this page. Select any phrase and <strong>right-click</strong> to select every matching passage by <span style="color: #1d4ed8; font-weight: 600;">computed style</span> or by <span style="color: #1d4ed8; font-weight: 600;">language encoding</span>. Use the left outline rail to jump between sections as you scroll.</p>

<h2>Mixing Styles Across a Draft</h2>

<p>When notes arrive from multiple documents, subtle styling drifts quickly. A key concept might carry <span style="color: #1d4ed8; font-weight: 600;">cobalt emphasis</span>, editorial callouts stay wrapped in <mark style="background-color: #fef08a; color: #18181b;">warm highlight</mark>, and technical tokens such as <code>UTF-8</code>, <code>Shift_JIS</code>, or <code>ISO-8859-1</code> live inside inline monospace spans.</p>

<h3>Emphasis and Color Normalization</h3>

<p>Try selecting one <em>italicized editorial gloss</em> and right-clicking to isolate every other <em>italicized passage</em> across the draft. Instead of scanning paragraph by paragraph, you can recolor, toggle bold, clear formatting, or replace every matched span in a single undoable step.</p>

<p>Even when copied text comes from different editors, matching by <span style="color: #1d4ed8; font-weight: 600;">computed style</span> inspects the resolved weight, slant, underline, strikethrough, text color, highlight tint, font size, typeface, and block tag together.</p>

<h3>Highlights and Inline Tokens</h3>

<p>Select a <mark style="background-color: #fef08a; color: #18181b;">highlighted reminder</mark> to sweep all review notes out before publishing, or right-click <code>UTF-8</code> to select every inline code token at once and verify formatting consistency across the manuscript.</p>

<blockquote>Good typography disappears between the writer and the reader, even when three scripts share the same line.</blockquote>

<h2>Working With Language Encodings</h2>

<p>Modern research, essays, and localization drafts routinely combine several Unicode scripts inside a single page. Right-click any phrase below to select every run sharing its language encoding or exact Unicode block:</p>

<h3>East Asian Scripts</h3>

<ul>
  <li><strong>Japanese</strong> (<span lang="ja">日本語</span>) — <span lang="ja">組版と余白の美学</span> pairs ideographs with kana, as seen in <span lang="ja">東京の小さな活版印刷所</span> and modern digital typography like <span lang="ja">可読性と字間のバランス</span>.</li>
  <li><strong>Chinese</strong> (<span lang="zh">中文</span>) — <span lang="zh">汉字排版注重结构均衡</span> relies on pure CJK unified ideographs without kana: <span lang="zh">宋体与黑体的节奏</span> creates hierarchy across dense reference articles.</li>
  <li><strong>Korean</strong> (<span lang="ko">한국어</span>) — <span lang="ko">한글 타이포그래피의 비례</span> balances geometric syllabic blocks alongside clean Latin punctuation.</li>
</ul>

<p>Because Japanese mixes Kanji with Hiragana and Katakana, selecting <span lang="ja">組版と余白の美学</span> smartly groups the adjacent ideographs under <em>Japanese</em> rather than fragmenting them from pure Chinese phrases like <span lang="zh">汉字排版注重结构均衡</span>.</p>

<h3>Alphabetic and Right-to-Left Scripts</h3>

<ul>
  <li><strong>Arabic</strong> (<span lang="ar" dir="rtl">العربية</span>) — <span lang="ar" dir="rtl">الخط العربي يجمع بين الهندسة والإيقاع</span> flows right-to-left alongside Latin prose, requiring proper bidirectional shaping as in <span lang="ar" dir="rtl">تصميم الصفحات المتعددة اللغات</span>.</li>
  <li><strong>Cyrillic</strong> (<span lang="ru">Русский</span>) — <span lang="ru">Кириллица в современной типографике</span> balances open counters with <span lang="ru">чёткий ритм строки</span> across long-form reading.</li>
  <li><strong>Greek</strong> (<span lang="el">Ελληνικά</span>) — <span lang="el">Ελληνική τυπογραφία</span> and classic terms like <span lang="el">ἀρχιτεκτονική</span> carry distinct polytonic and monotonic code points.</li>
  <li><strong>Devanagari</strong> (<span lang="hi">हिन्दी</span>) — <span lang="hi">देवनागरी लिपि की शिरोरेखा</span> unites each word beneath a continuous horizontal top bar.</li>
</ul>

<h3>Extended Latin and Diacritics</h3>

<p>Words borrowed from French, German, or Central European languages—such as <span lang="fr">résumé</span>, <span lang="fr">café</span>, <span lang="fr">naïve</span>, <span lang="fr">façade</span>, and <span lang="fr">œuvre</span>—cross out of seven-bit ASCII into two-byte encodings. Right-clicking any accented word lets you isolate every extended Latin word, strictly match the diacritic script, or select all non-ASCII text at once.</p>

<h2>Batch Selection and Editing</h2>

<p>Once matching spans are highlighted, use the floating bar at the bottom of the screen to step smoothly from match to match, copy all occurrences separated by newlines, apply <mark style="background-color: #fef08a; color: #18181b;">uniform styling</mark>, replace every instance simultaneously, or remove them cleanly with <code>Backspace</code>.</p>

<h3>Keyboard Shortcuts</h3>

<ul>
  <li><code>⌘C</code> / <code>Ctrl+C</code> — Copy every active matched segment to the clipboard.</li>
  <li><code>⌘B</code>, <code>⌘I</code>, <code>⌘U</code> — Toggle bold, italic, or underline across all matches at once.</li>
  <li><code>Enter</code> / <code>Shift+Enter</code> — Jump to the next or previous highlighted occurrence.</li>
  <li><code>Escape</code> — Clear the multi-selection and return to single-cursor editing.</li>
</ul>

<h2>Exporting Clean Output</h2>

<p>Switch to the <strong>Markdown</strong> or <strong>HTML</strong> view in the header to inspect live output as you type, or click <strong>Export</strong> to download directly.</p>

<h3>Markdown and HTML</h3>

<p>Markdown export generates tidy GitHub-flavored syntax covering ATX headings, lists, fenced code blocks, strikethroughs, and highlights. HTML export produces either a standalone UTF-8 page with anchor IDs on every heading or a clean semantic body fragment ready to paste into any CMS.</p>

<h3>Paginated PDF</h3>

<p>PDF export renders your styled sheet directly across crisp A4 or US Letter pages while keeping full script fidelity for <code>CJK</code>, <code>Arabic</code>, <code>Devanagari</code>, <code>Cyrillic</code>, and <code>Greek</code> glyphs—avoiding the missing-character boxes common in basic font subsets.</p>`;
