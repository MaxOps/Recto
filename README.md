# polybee

polybee is a browser-based rich text editor for composing, inspecting, and exporting multilingual documents. It combines a clean writing workspace with style matching, script and encoding detection, footnotes, document navigation, and Markdown, HTML, and PDF export.

## Features

- Rich-text editing with headings, lists, blockquotes, code blocks, links, and inline formatting
- Paste support for rich HTML and Markdown
- Undo and redo history
- Light and dark themes
- Serif, sans-serif, and monospace sheet fonts
- Context-menu matching by:
  - computed text style
  - text color and highlight
  - font size and font family
  - block formatting
  - language or script
  - UTF-8 byte width
  - non-ASCII characters
  - language attributes and right-to-left text
- Inline footnotes with hover previews and an automatic references section
- Document outline with heading navigation
- Live word, character, paragraph, reading-time, and script statistics
- Export and copy support for Markdown, HTML, and PDF
- Draft persistence in browser local storage

## Tech Stack

- React 19
- TypeScript
- Vite 8
- Tailwind CSS 4
- `marked` and `dompurify` for Markdown conversion and HTML sanitization
- `html2canvas-pro` and `jspdf` for PDF export
- `lucide-react` and `motion`

## Getting Started

### Prerequisites

- Node.js 20 or newer
- npm, pnpm, Yarn, or Bun

### Install and run

Using npm:

```bash
npm install
npm run dev
```

Using Bun:

```bash
bun install
bun run dev
```

The development server runs on `http://localhost:3000`.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server on port 3000 |
| `npm run build` | Create a production build in `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run TypeScript checks without emitting files |
| `npm run clean` | Remove generated `dist/` and `server.js` files |

## Usage

1. Open polybee and begin typing or paste an article, rich-text snippet, or Markdown document.
2. Format text from the editor toolbar or select a paragraph and add heading, quote, list, or code styles.
3. Right-click selected text to find every matching passage by style or language encoding.
4. Add footnotes from the toolbar. They can include a title, note text, and source URL.
5. Use the Export menu to download or copy Markdown, HTML, or PDF:
   - Markdown supports GitHub-flavored headings, lists, formatting, highlights, and footnotes.
   - HTML can be exported as a full standalone page or a clean body fragment.
   - PDF export supports A4 and US Letter page sizes.

Draft title, content, footnotes, theme, and sheet font are stored in the browser under `polybee_draft_v1`.

## Project Structure

```text
src/
  components/       Editor, export, footnote, inspector, and navigation UI
  lib/              Conversion, matching, export, sanitization, and document helpers
  App.tsx           Main editor state and interactions
  main.tsx          React entry point
  index.css         Global and Tailwind styles
  types.ts          Shared application types
vite.config.ts      Vite plugins, aliases, asset copying, and dev server settings
```

## Privacy

polybee does not require an account or send document content to a backend. Draft data is stored locally in the current browser. Exported files are generated client-side.
