export const SAMPLE_TITLE = 'Notes on Polyglot Typesetting';

export const SAMPLE_HTML = `<p>Paste any rich text, article, or multilingual notes directly onto this page. Select any phrase and <strong>right-click</strong> to select every matching passage by <span style="color: #1d4ed8; font-weight: 600;">computed style</span> or by <span style="color: #1d4ed8; font-weight: 600;">language encoding</span>.</p>

<h2>01. Mixing Styles Across a Draft</h2>

<p>When notes arrive from different documents, subtle styling drifts quickly. A key term might appear in <span style="color: #1d4ed8; font-weight: 600;">cobalt emphasis</span>, editorial callouts in <mark style="background-color: #fef08a; color: #18181b;">warm highlight</mark>, and technical tokens such as <code>UTF-8</code>, <code>Shift_JIS</code>, or <code>ISO-8859-1</code> in inline monospace.</p>

<p>Try selecting one <em>italicized editorial gloss</em> and right-clicking to isolate every other <em>italicized passage</em> across the draft, or select a <mark style="background-color: #fef08a; color: #18181b;">highlighted reminder</mark> to recolor or clear them all together.</p>

<blockquote>Good typography disappears between the writer and the reader, even when three scripts share the same line.</blockquote>

<h2>02. Working With Multiple Language Encodings</h2>

<p>Modern research and localization notes routinely combine several Unicode scripts in one file. Right-click any phrase below to select all text sharing its encoding:</p>

<ul>
  <li><strong>Japanese</strong> (<span lang="ja">日本語</span>) — <span lang="ja">組版と余白の美学</span> pairs ideographs with kana, as seen in <span lang="ja">東京の小さな活版印刷所</span>.</li>
  <li><strong>Chinese</strong> (<span lang="zh">中文</span>) — <span lang="zh">汉字排版注重结构均衡</span> relies on pure CJK unified ideographs without kana: <span lang="zh">宋体与黑体的节奏</span>.</li>
  <li><strong>Arabic</strong> (<span lang="ar" dir="rtl">العربية</span>) — <span lang="ar" dir="rtl">الخط العربي يجمع بين الهندسة والإيقاع</span> flows right-to-left alongside Latin prose.</li>
  <li><strong>Cyrillic</strong> (<span lang="ru">Русский</span>) — <span lang="ru">Кириллица в современной типографике</span> balances open counters with <span lang="ru">чёткий ритм строки</span>.</li>
  <li><strong>Greek</strong> (<span lang="el">Ελληνικά</span>) — <span lang="el">Ελληνική τυπογραφία</span> and classic terms like <span lang="el">ἀρχιτεκτονική</span>.</li>
  <li><strong>Devanagari</strong> (<span lang="hi">हिन्दी</span>) — <span lang="hi">देवनागरी लिपि की शिरोरेखा</span> unites each word beneath a horizontal bar.</li>
  <li><strong>Latin Extended</strong> — Diacritics such as <span lang="fr">résumé</span>, <span lang="fr">café</span>, <span lang="fr">naïve</span>, and <span lang="fr">façade</span> use two-byte encodings beyond basic ASCII.</li>
</ul>

<p>When your draft is ready, click <strong>Export</strong> in the top bar to save as clean <code>Markdown</code>, standalone <code>HTML</code>, or a paginated <code>PDF</code> with full script fidelity.</p>`;
