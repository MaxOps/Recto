export type HtmlTokenType =
  | 'text'
  | 'bracket'
  | 'tag'
  | 'attrName'
  | 'attrValue'
  | 'punct'
  | 'comment'
  | 'doctype'
  | 'entity'
  | 'cssValue';

export interface HtmlToken {
  type: HtmlTokenType;
  value: string;
}

function pushToken(tokens: HtmlToken[], type: HtmlTokenType, value: string): void {
  if (!value) return;
  const last = tokens[tokens.length - 1];
  if (last && last.type === type) {
    last.value += value;
  } else {
    tokens.push({ type, value });
  }
}

function tokenizeCss(css: string, tokens: HtmlToken[]): void {
  let i = 0;
  const n = css.length;
  let braceDepth = 0;
  let inValue = false;

  while (i < n) {
    // Whitespace
    if (/\s/.test(css[i])) {
      let end = i + 1;
      while (end < n && /\s/.test(css[end])) end++;
      pushToken(tokens, 'text', css.slice(i, end));
      i = end;
      continue;
    }

    // CSS comment /* ... */
    if (css.startsWith('/*', i)) {
      const end = css.indexOf('*/', i + 2);
      if (end === -1) {
        pushToken(tokens, 'comment', css.slice(i));
        break;
      }
      pushToken(tokens, 'comment', css.slice(i, end + 2));
      i = end + 2;
      continue;
    }

    // Quoted string
    if (css[i] === '"' || css[i] === "'") {
      const quote = css[i];
      let end = i + 1;
      while (end < n) {
        if (css[end] === '\\' && end + 1 < n) {
          end += 2;
          continue;
        }
        if (css[end] === quote) {
          end++;
          break;
        }
        end++;
      }
      pushToken(tokens, 'attrValue', css.slice(i, end));
      i = end;
      continue;
    }

    const ch = css[i];
    if (ch === '{') {
      pushToken(tokens, 'punct', '{');
      braceDepth++;
      inValue = false;
      i++;
      continue;
    }
    if (ch === '}') {
      pushToken(tokens, 'punct', '}');
      braceDepth = Math.max(0, braceDepth - 1);
      inValue = false;
      i++;
      continue;
    }
    if (ch === ';') {
      pushToken(tokens, 'punct', ';');
      inValue = false;
      i++;
      continue;
    }
    if (ch === ':' && braceDepth > 0 && !inValue) {
      // Distinguish property declaration `color: ...` from pseudo-selector lines inside @media
      const nextSemi = css.indexOf(';', i + 1);
      const nextBrace = css.indexOf('{', i + 1);
      if (nextBrace === -1 || (nextSemi !== -1 && nextSemi < nextBrace)) {
        pushToken(tokens, 'punct', ':');
        inValue = true;
        i++;
        continue;
      }
    }

    if (ch === '@' && braceDepth === 0) {
      let end = i + 1;
      while (end < n && /[a-zA-Z0-9_-]/.test(css[end])) end++;
      pushToken(tokens, 'doctype', css.slice(i, end));
      i = end;
      continue;
    }

    if (braceDepth === 0) {
      // Selector run up to {, /*, or @
      let end = i + 1;
      while (
        end < n &&
        css[end] !== '{' &&
        css[end] !== '}' &&
        css[end] !== '"' &&
        css[end] !== "'" &&
        !css.startsWith('/*', end) &&
        !/\s/.test(css[end])
      ) {
        end++;
      }
      pushToken(tokens, 'tag', css.slice(i, end));
      i = end;
      continue;
    }

    if (!inValue) {
      // Inside a block before ':', check if this looks like a property or nested selector (inside @media)
      let end = i + 1;
      while (
        end < n &&
        !/[\s:{};"']/.test(css[end]) &&
        !css.startsWith('/*', end)
      ) {
        end++;
      }
      pushToken(tokens, 'attrName', css.slice(i, end));
      i = end;
      continue;
    }

    // Declaration value token
    if (ch === '#' && /^#[0-9a-fA-F]{3,8}/.test(css.slice(i, i + 9))) {
      const m = css.slice(i, i + 9).match(/^#[0-9a-fA-F]{3,8}/)!;
      pushToken(tokens, 'attrValue', m[0]);
      i += m[0].length;
      continue;
    }

    if (/[-+0-9.]/.test(ch)) {
      const m = css.slice(i, i + 24).match(/^[-+]?(?:\d*\.\d+|\d+)(?:[a-zA-Z%]+)?/);
      if (m) {
        pushToken(tokens, 'entity', m[0]);
        i += m[0].length;
        continue;
      }
    }

    if (ch === ',' || ch === '(' || ch === ')') {
      pushToken(tokens, 'punct', ch);
      i++;
      continue;
    }

    let end = i + 1;
    while (
      end < n &&
      !/[\s;{},()"']/.test(css[end]) &&
      !css.startsWith('/*', end)
    ) {
      end++;
    }
    pushToken(tokens, 'cssValue', css.slice(i, end));
    i = end;
  }
}

function tokenizeScript(script: string, tokens: HtmlToken[]): void {
  let i = 0;
  const n = script.length;

  while (i < n) {
    if (script.startsWith('//', i)) {
      const nl = script.indexOf('\n', i + 2);
      const end = nl === -1 ? n : nl;
      pushToken(tokens, 'comment', script.slice(i, end));
      i = end;
      continue;
    }
    if (script.startsWith('/*', i)) {
      const end = script.indexOf('*/', i + 2);
      if (end === -1) {
        pushToken(tokens, 'comment', script.slice(i));
        break;
      }
      pushToken(tokens, 'comment', script.slice(i, end + 2));
      i = end + 2;
      continue;
    }
    if (script[i] === '"' || script[i] === "'" || script[i] === '`') {
      const q = script[i];
      let end = i + 1;
      while (end < n) {
        if (script[end] === '\\' && end + 1 < n) {
          end += 2;
          continue;
        }
        if (script[end] === q) {
          end++;
          break;
        }
        end++;
      }
      pushToken(tokens, 'attrValue', script.slice(i, end));
      i = end;
      continue;
    }
    let end = i + 1;
    while (
      end < n &&
      script[end] !== '"' &&
      script[end] !== "'" &&
      script[end] !== '`' &&
      !script.startsWith('//', end) &&
      !script.startsWith('/*', end)
    ) {
      end++;
    }
    pushToken(tokens, 'text', script.slice(i, end));
    i = end;
  }
}

export function tokenizeHtml(code: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  let i = 0;
  const n = code.length;

  while (i < n) {
    if (code[i] === '<') {
      // HTML comment
      if (code.startsWith('<!--', i)) {
        const end = code.indexOf('-->', i + 4);
        if (end === -1) {
          pushToken(tokens, 'comment', code.slice(i));
          break;
        }
        pushToken(tokens, 'comment', code.slice(i, end + 3));
        i = end + 3;
        continue;
      }

      // <!DOCTYPE ...>
      if (/^<!doctype\b/i.test(code.slice(i, i + 12))) {
        const end = code.indexOf('>', i + 2);
        if (end === -1) {
          pushToken(tokens, 'doctype', code.slice(i));
          break;
        }
        pushToken(tokens, 'doctype', code.slice(i, end + 1));
        i = end + 1;
        continue;
      }

      // Opening or closing tag: <tag ...> or </tag>
      const tagStartMatch = code.slice(i, i + 80).match(/^<(\/)?([A-Za-z][A-Za-z0-9:-]*)/);
      if (tagStartMatch) {
        const isClosing = Boolean(tagStartMatch[1]);
        const tagName = tagStartMatch[2];
        const lowerTag = tagName.toLowerCase();

        pushToken(tokens, 'bracket', isClosing ? '</' : '<');
        pushToken(tokens, 'tag', tagName);
        i += (isClosing ? 2 : 1) + tagName.length;

        let selfClosed = false;

        // Parse attributes until '>' or '/>'
        while (i < n) {
          if (/\s/.test(code[i])) {
            let wsEnd = i + 1;
            while (wsEnd < n && /\s/.test(code[wsEnd])) wsEnd++;
            pushToken(tokens, 'text', code.slice(i, wsEnd));
            i = wsEnd;
            continue;
          }

          if (code.startsWith('/>', i)) {
            pushToken(tokens, 'bracket', '/>');
            i += 2;
            selfClosed = true;
            break;
          }

          if (code[i] === '>') {
            pushToken(tokens, 'bracket', '>');
            i += 1;
            break;
          }

          // Attribute name
          const attrMatch = code.slice(i, i + 120).match(/^[^\s=/>"']+/);
          if (attrMatch) {
            pushToken(tokens, 'attrName', attrMatch[0]);
            i += attrMatch[0].length;

            // Optional whitespace before '='
            let peek = i;
            while (peek < n && /\s/.test(code[peek])) peek++;
            if (peek < n && code[peek] === '=') {
              if (peek > i) {
                pushToken(tokens, 'text', code.slice(i, peek));
              }
              pushToken(tokens, 'punct', '=');
              i = peek + 1;

              // Optional whitespace after '='
              let valStart = i;
              while (valStart < n && /\s/.test(code[valStart])) valStart++;
              if (valStart > i) {
                pushToken(tokens, 'text', code.slice(i, valStart));
                i = valStart;
              }

              if (i < n && (code[i] === '"' || code[i] === "'")) {
                const quote = code[i];
                const closeIdx = code.indexOf(quote, i + 1);
                if (closeIdx === -1) {
                  pushToken(tokens, 'attrValue', code.slice(i));
                  i = n;
                } else {
                  pushToken(tokens, 'attrValue', code.slice(i, closeIdx + 1));
                  i = closeIdx + 1;
                }
              } else {
                const unquoted = code.slice(i, i + 256).match(/^[^\s>]+/);
                if (unquoted) {
                  pushToken(tokens, 'attrValue', unquoted[0]);
                  i += unquoted[0].length;
                }
              }
            }
            continue;
          }

          // Guard against unexpected character
          pushToken(tokens, 'text', code[i]);
          i++;
        }

        // Tokenize embedded <style> or <script> content cleanly
        if (!isClosing && !selfClosed && (lowerTag === 'style' || lowerTag === 'script')) {
          const rest = code.slice(i);
          const closeRe = lowerTag === 'style' ? /<\/style\s*>/i : /<\/script\s*>/i;
          const m = closeRe.exec(rest);
          if (m) {
            const inner = rest.slice(0, m.index);
            if (lowerTag === 'style') {
              tokenizeCss(inner, tokens);
            } else {
              tokenizeScript(inner, tokens);
            }
            i += m.index;
          } else {
            if (lowerTag === 'style') {
              tokenizeCss(rest, tokens);
            } else {
              tokenizeScript(rest, tokens);
            }
            i = n;
          }
        }
        continue;
      }

      // Stray '<'
      pushToken(tokens, 'text', '<');
      i++;
      continue;
    }

    if (code[i] === '&') {
      const entityMatch = code
        .slice(i, i + 20)
        .match(/^&(?:#\d+|#x[0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]+);/);
      if (entityMatch) {
        pushToken(tokens, 'entity', entityMatch[0]);
        i += entityMatch[0].length;
        continue;
      }
      pushToken(tokens, 'text', '&');
      i++;
      continue;
    }

    // Plain text slice until next '<' or '&'
    let end = i + 1;
    while (end < n && code[end] !== '<' && code[end] !== '&') {
      end++;
    }
    pushToken(tokens, 'text', code.slice(i, end));
    i = end;
  }

  return tokens;
}
