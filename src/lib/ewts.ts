// EWTS (Extended Wylie Transliteration Scheme) conversion for Tibetan
// Based on https://github.com/MaxOps/wylie-converter and https://github.com/rogerespel/ewts-js

// TOP consonants (base consonants) - Unicode: U+0F40–U+0F6A
const TOP: Record<string, string> = {
  "\u0f40": "k",      // ཀ
  "\u0f41": "kh",     // ཁ
  "\u0f42": "g",      // ག
  "\u0f43": "g+h",    // གྷ
  "\u0f44": "ng",     // ང
  "\u0f45": "c",      // ཅ
  "\u0f46": "ch",     // ཆ
  "\u0f47": "j",      // ཇ
  "\u0f49": "ny",     // ཉ
  "\u0f4a": "T",      // ཊ
  "\u0f4b": "Th",     // ཋ
  "\u0f4c": "D",      // ཌ
  "\u0f4d": "D+h",    // ཌྷ
  "\u0f4e": "N",      // ཎ
  "\u0f4f": "t",      // ཏ
  "\u0f50": "th",     // ཐ
  "\u0f51": "d",      // ད
  "\u0f52": "d+h",    // དྷ
  "\u0f53": "n",      // ན
  "\u0f54": "p",      // པ
  "\u0f55": "ph",     // ཕ
  "\u0f56": "b",      // བ
  "\u0f57": "b+h",    // བྷ
  "\u0f58": "m",      // མ
  "\u0f59": "ts",     // ཙ
  "\u0f5a": "tsh",    // ཚ
  "\u0f5b": "dz",     // ཛ
  "\u0f5c": "dz+h",   // ཛྷ
  "\u0f5d": "w",      // ཝ
  "\u0f5e": "zh",     // ཞ
  "\u0f5f": "z",      // ཟ
  "\u0f60": "'",      // འ
  "\u0f61": "y",      // ཡ
  "\u0f62": "r",      // ར
  "\u0f63": "l",      // ལ
  "\u0f64": "sh",     // ཤ
  "\u0f65": "Sh",     // ཥ
  "\u0f66": "s",      // ས
  "\u0f67": "h",      // ཧ
  "\u0f68": "a",      // ཨ
  "\u0f69": "k+Sh",   // ཀྵ
  "\u0f6a": "R",      // ཪ
};

// SUBJOINED consonants (subscripts) - Unicode: U+0F90–U+0FBC
const SUBJ: Record<string, string> = {
  "\u0f90": "k",      // ྐ
  "\u0f91": "kh",     // ྑ
  "\u0f92": "g",      // ྒ
  "\u0f93": "g+h",    // ྒྷ
  "\u0f94": "ng",     // ྔ
  "\u0f95": "c",      // ྕ
  "\u0f96": "ch",     // ྖ
  "\u0f97": "j",      // ྗ
  "\u0f99": "ny",     // ྙ
  "\u0f9a": "T",      // ྚ
  "\u0f9b": "Th",     // ྛ
  "\u0f9c": "D",      // ྜ
  "\u0f9d": "D+h",    // ྜྷ
  "\u0f9e": "N",      // ྞ
  "\u0f9f": "t",      // ྟ
  "\u0fa0": "th",     // ྠ
  "\u0fa1": "d",      // ྡ
  "\u0fa2": "d+h",    // ྡྷ
  "\u0fa3": "n",      // ྣ
  "\u0fa4": "p",      // ྤ
  "\u0fa5": "ph",     // ྥ
  "\u0fa6": "b",      // ྦ
  "\u0fa7": "b+h",    // ྦྷ
  "\u0fa8": "m",      // ྨ
  "\u0fa9": "ts",     // ྩ
  "\u0faa": "tsh",    // ྪ
  "\u0fab": "dz",     // ྫ
  "\u0fac": "dz+h",   // ྫྷ
  "\u0fad": "w",      // ྭ
  "\u0fae": "zh",     // ྮ
  "\u0faf": "z",      // ྯ
  "\u0fb0": "'",      // ྰ
  "\u0fb1": "y",      // ྱ
  "\u0fb2": "r",      // ྲ
  "\u0fb3": "l",      // ླ
  "\u0fb4": "sh",     // ྴ
  "\u0fb5": "Sh",     // ྵ
  "\u0fb6": "s",      // ྶ
  "\u0fb7": "h",      // ྷ
  "\u0fb8": "a",      // ྸ
  "\u0fb9": "k+Sh",   // ྐྵ
  "\u0fba": "W",      // ྺ
  "\u0fbb": "Y",      // ྻ
  "\u0fbc": "R",      // ྼ
};

// Vowel signs - Unicode: U+0F71–U+0F80
const VOWEL: Record<string, string> = {
  "\u0f71": "A",      // ཱ - long a
  "\u0f72": "i",      // ི
  "\u0f73": "I",      // ཱི - long i
  "\u0f74": "u",      // ུ
  "\u0f75": "U",      // ཱུ - long u
  "\u0f7a": "e",      // ེ
  "\u0f7b": "ai",     // ཻ
  "\u0f7c": "o",      // ོ
  "\u0f7d": "au",     // ཽ
  "\u0f80": "-i",     // ྀ - vocalic r
};

// FINAL signs (punctuation/endings) - Unicode: U+0F35–U+0F85
const FINAL: Record<string, [string, string]> = {
  "\u0f35": ["~X", "X"],    // ༵ - right-facing svasti
  "\u0f37": ["X", "X"],     // ༷ - left-facing svasti
  "\u0f39": ["^", "^"],     // ༹ - long mark
  "\u0f7e": ["M", "M"],     // ྾ - anusvara
  "\u0f7f": ["H", "H"],     // ྿ - visarga
  "\u0f82": ["~M`", "M"],   // ྂ
  "\u0f83": ["~M", "M"],    // ྃ
  "\u0f84": ["?", "?"],     // ྄
  "\u0f85": ["&", "&"],     // ྅
};

// CARET combinations (specific consonant + visarga)
const CARET: Record<string, string> = {
  "ph": "f",
  "b": "v",
};

// Other punctuation and symbols
const OTHER: Record<string, string> = {
  " ": " ",           // space -> space (not underscore for Wylie output)
  "\u0f04": "@",      // ༄
  "\u0f05": "#",      // ༅
  "\u0f06": "$",      // ༆
  "\u0f07": "%",      // ༇
  "\u0f08": "!",      // ༈
  "\u0f0b": " ",      // ་ - tsheg -> space
  "\u0f0c": "*",      // ༌
  "\u0f0d": " / ",    // ། - shad -> with spaces
  "\u0f0e": " // ",   // ༎ - double shad -> with spaces
  "\u0f0f": ";",      // ༏
  "\u0f11": "|",      // ༑
  "\u0f14": ":",      // ༔
  "\u0f20": "0",      // ༠
  "\u0f21": "1",      // ༡
  "\u0f22": "2",      // ༢
  "\u0f23": "3",      // ༣
  "\u0f24": "4",      // ༤
  "\u0f25": "5",      // ༥
  "\u0f26": "6",      // ༦
  "\u0f27": "7",      // ༧
  "\u0f28": "8",      // ༨
  "\u0f29": "9",      // ༩
  "\u0f34": "=",      // ༴
  "\u0f3a": "<",      // ༺
  "\u0f3b": ">",      // ༻
  "\u0f3c": "(",      // ༼
  "\u0f3d": ")",      // ༽
};

// PLAIN_STACKS: standard consonant stacks that don't need + separator
function flags(arr: string[]): Record<string, true> {
  const o: Record<string, true> = {};
  arr.forEach(x => { o[x] = true; });
  return o;
}

const PLAIN_STACKS = flags([
  "b+l", "b+r", "b+y", "c+w", "d+r", "d+r+w", "d+w", "g+l", "g+r", "g+r+w", "g+w", "g+y",
  "h+r", "h+w", "k+l", "k+r", "k+w", "k+y", "kh+r", "kh+w", "kh+y", "l+b", "l+c", "l+d",
  "l+g", "l+h", "l+j", "l+k", "l+ng", "l+p", "l+t", "l+w", "m+r", "m+y", "n+r", "ny+w",
  "p+r", "p+y", "ph+r", "ph+y", "ph+y+w", "r+b", "r+d", "r+dz", "r+g", "r+g+w", "r+g+y",
  "r+j", "r+k", "r+k+y", "r+l", "r+m", "r+m+y", "r+n", "r+ng", "r+ny", "r+t", "r+ts",
  "r+ts+w", "r+w", "s+b", "s+b+r", "s+b+y", "s+d", "s+g", "s+g+r", "s+g+y", "s+k",
  "s+k+r", "s+k+y", "s+l", "s+m", "s+m+r", "s+m+y", "s+n", "s+n+r", "s+ng", "s+ny",
  "s+p", "s+p+r", "s+p+y", "s+r", "s+t", "s+ts", "s+w", "sh+r", "sh+w", "t+r", "t+w",
  "th+r", "ts+w", "tsh+w", "z+l", "z+w", "zh+w"
]);

// PREFIXES: valid prefix consonants for each root
const PREFIXES: Record<string, Record<string, true>> = {
  "g": flags(["c", "ny", "t", "d", "n", "ts", "zh", "z", "y", "sh", "s"]),
  "d": flags(["k", "g", "ng", "p", "b", "m", "k+y", "g+y", "p+y", "b+y", "m+y", "k+r", "g+r", "p+r", "b+r"]),
  "b": flags(["k", "g", "c", "t", "d", "ts", "zh", "z", "sh", "s", "r", "l", "k+y", "g+y", "k+r", "g+r", "r+l", "s+l", "r+k", "r+g", "r+ng", "r+j", "r+ny", "r+t", "r+d", "r+n", "r+ts", "r+dz", "s+k", "s+g", "s+ng", "s+ny", "s+t", "s+d", "s+n", "s+ts", "r+k+y", "r+g+y", "s+k+y", "s+g+y", "s+k+r", "s+g+r", "l+d", "l+t", "k+l", "s+r", "z+l", "s+w"]),
  "m": flags(["kh", "g", "ng", "ch", "j", "ny", "th", "d", "n", "tsh", "dz", "kh+y", "g+y", "kh+r", "g+r"]),
  "'": flags(["kh", "g", "ch", "j", "th", "d", "ph", "b", "tsh", "dz", "kh+y", "g+y", "ph+y", "b+y", "kh+r", "g+r", "d+r", "ph+r", "b+r"]),
};

// SUFFIXES: valid suffix consonants
const SUFFIXES = flags(["'", "g", "ng", "d", "n", "b", "m", "r", "l", "s", "N", "T", "-n", "-t"]);

// SUFF2: second suffix combinations
const SUFF2 = {
  "s": flags(["g", "ng", "b", "m"]),
  "d": flags(["n", "r", "l"]),
};

// AMBIGUOUS: special handling for ambiguous syllable stacks
const AMBIGUOUS: Record<string, number> = {
  "dgs": 1, "dngs": 1, "'gs": 1, "'bs": 1,
  "dbs": 1, "dms": 1, "bgs": 0, "mngs": 0, "mgs": 0, "gnd": 1
};

function has<T>(o: Record<string, T>, k: string): boolean {
  return Object.prototype.hasOwnProperty.call(o, k);
}

function isPrefixOk(p: string, next: string): boolean {
  return has(PREFIXES, p) && has(PREFIXES[p], next);
}

function isSuffix(c: string): boolean {
  return has(SUFFIXES, c);
}

function isSuff2(c: string): boolean {
  return has(SUFF2, c);
}

function suff2Ok(s2: string, before: string): boolean {
  return has(SUFF2, s2) && has(SUFF2[s2], before);
}

// Preprocess Tibetan text (normalize some characters)
function preprocess(text: string): string {
  return text
    .replace(/\u0f76/g, "\u0fb2\u0f80")  // ྲྀ -> ྲྀ
    .replace(/\u0f77/g, "\u0fb2\u0f71\u0f80")  // ཷ -> ྲཱྀ
    .replace(/\u0f78/g, "\u0fb3\u0f80")  // ླྀ -> ླྀ
    .replace(/\u0f79/g, "\u0fb3\u0f71\u0f80")  // ཹ -> ླཱྀ
    .replace(/\u0f81/g, "\u0f71\u0f80")  // ཱྀ -> ཱྀ
    .replace(/\u0f75/g, "\u0f71\u0f74")  // ཱུ -> ཱུ
    .replace(/\u0f73/g, "\u0f71\u0f72")  // ཱི -> ཱི
    .replace(/\u0f00/g, "\u0f68\u0f7c\u0f7e");  // ༀ -> ཨོཾ
}

// Parse one consonant stack
function oneStack(str: string, start: number): { toks: number; stack: any; warns: string[] } {
  const warns: string[] = [];
  let i = start;
  const stack: any = {
    top: "",
    stack: [],
    caret: false,
    vowels: [],
    finals: [],
    finalsFound: {},
    visarga: false,
    consStr: "",
    singleCons: null,
    prefix: false,
    suffix: false,
    suff2: false,
    dot: false
  };
  
  const t = str.charAt(i++);
  stack.top = TOP[t];
  if (!stack.top) {
    // Not a valid top consonant
    return { toks: 1, stack: { singleCons: null }, warns: [] };
  }
  stack.stack.push(stack.top);
  
  while (i < str.length) {
    const ch = str.charAt(i);
    
    if (has(SUBJ, ch)) {
      const o = SUBJ[ch];
      i++;
      stack.stack.push(o);
      if (stack.finals.length > 0) warns.push(`Subjoined sign "${o}" found after final sign.`);
      else if (stack.vowels.length > 0) warns.push(`Subjoined sign "${o}" found after vowel sign.`);
    } else if (has(VOWEL, ch)) {
      const o = VOWEL[ch];
      i++;
      stack.vowels.push(o);
      if (stack.finals.length > 0) warns.push(`Vowel sign "${o}" found after final sign.`);
    } else if (has(FINAL, ch)) {
      const f = FINAL[ch];
      const o = f[0];
      const klass = f[1];
      i++;
      if (o === "^") {
        stack.caret = true;
      } else {
        if (o === "H") stack.visarga = true;
        if (stack.finals.length === 0) {
          // First final
        }
        if (has(stack.finalsFound, klass)) {
          warns.push(`Final sign "${o}" should not combine with final sign "${stack.finalsFound[klass]}".`);
        } else {
          stack.finalsFound[klass] = o;
          stack.finals.push(o);
        }
      }
    } else {
      break;
    }
  }
  
  // Special case: a-chen with vowel only
  if (stack.top === "a" && stack.stack.length === 1 && stack.vowels.length > 0) {
    stack.stack.shift();
  }
  
  // Long vowel combinations
  if (stack.vowels.length > 1 && stack.vowels[0] === "A" && has({ "I": true, "U": true }, stack.vowels[1])) {
    stack.vowels.splice(0, 2, stack.vowels[1] === "I" ? "I" : "U");
  }
  
  // r/l + -i/-I
  if (stack.stack.length > 0 && (stack.stack[stack.stack.length - 1] === "r" || stack.stack[stack.stack.length - 1] === "l") &&
      stack.vowels.length === 1 && (stack.vowels[0] === "-i" || stack.vowels[0] === "-I")) {
    stack.vowels[0] = stack.stack.pop()! + stack.vowels[0];
  }
  
  // Caret combinations
  if (stack.caret && stack.stack.length === 1 && has(CARET, stack.top)) {
    stack.top = CARET[stack.top];
    stack.stack[0] = stack.top;
    stack.caret = false;
  }
  
  stack.consStr = stack.stack.join("+");
  
  if (stack.stack.length === 1 && stack.stack[0] !== "a" && !stack.caret && stack.vowels.length === 0 && stack.finals.length === 0) {
    stack.singleCons = stack.consStr;
  }
  
  return { toks: i - start, stack, warns };
}

// Build Wylie output from stack
function putStackTogether(stack: any): string {
  let out = "";
  
  if (has(PLAIN_STACKS, stack.consStr)) {
    out += stack.stack.join("");
  } else {
    out += stack.consStr;
  }
  
  if (stack.caret) out += "^";
  
  if (stack.vowels.length > 0) {
    out += stack.vowels.join("+");
  } else if (!stack.prefix && !stack.suffix && !stack.suff2 && !/a$/.test(stack.consStr)) {
    out += "a";
  }
  
  out += stack.finals.join("");
  if (stack.dot) out += ".";
  
  return out;
}

// Parse one tsek-bar (syllable group)
function oneTsekbar(str: string, start: number): { toks: number; wylie: string; warns: string[] } {
  let i = start;
  const warns: string[] = [];
  const stacks: any[] = [];
  
  while (true) {
    const r = oneStack(str, i);
    stacks.push(r.stack);
    warns.push(...r.warns);
    i += r.toks;
    if (r.stack.visarga) break;
    if (i >= str.length || !has(TOP, str.charAt(i))) break;
  }
  
  const n = stacks.length;
  const last = n - 1;
  
  // Check if first is prefix
  if (n > 1 && stacks[0].singleCons !== null) {
    const cs = stacks[1].consStr.replace(/\+w/g, "");
    if (isPrefixOk(stacks[0].singleCons, cs)) stacks[0].prefix = true;
  }
  
  // Check if last is suffix
  const lastCons = stacks[last].singleCons;
  if (n > 1 && lastCons !== null && isSuffix(lastCons)) stacks[last].suffix = true;
  
  // Check for second suffix
  const prevCons = n > 1 ? stacks[last - 1].singleCons : null;
  if (n > 2 && lastCons !== null && prevCons !== null && isSuffix(prevCons) && isSuff2(lastCons) && suff2Ok(lastCons, prevCons)) {
    stacks[last].suff2 = true;
    stacks[last - 1].suffix = true;
  }
  
  // Ambiguity resolution
  if (n === 2 && stacks[0].prefix && stacks[1].suffix) stacks[0].prefix = false;
  if (n === 3 && stacks[0].prefix && stacks[1].suffix && stacks[2].suff2) {
    const key = stacks.map((s: any) => s.singleCons).join("");
    const root = AMBIGUOUS[key] ?? 1;
    stacks[root].prefix = false;
    stacks[root].suffix = false;
    stacks[root + 1].suff2 = false;
  }
  
  // Dot handling for plain stacks
  if (n > 1 && stacks[0].prefix && stacks[0].singleCons !== null &&
      has(PLAIN_STACKS, stacks[0].singleCons + "+" + stacks[1].consStr)) {
    stacks[0].dot = true;
  }
  
  for (let k = 1; k < n; k++) if (stacks[k].top === "a") stacks[k - 1].dot = true;
  
  return { toks: i - start, wylie: stacks.map(putStackTogether).join(""), warns };
}

function hex(cp: number): string {
  let s = cp.toString(16);
  while (s.length < 4) s = "0" + s;
  return "\\u" + s;
}

function followedByNonTibetan(str: string, start: number): boolean {
  let i = start;
  while (i < str.length && str.charAt(i) === " ") i++;
  if (i === str.length) return false;
  const t = str.charAt(i);
  return !has(TOP, t) && !has(OTHER, t) && t !== "\r" && t !== "\n";
}

function handleSpaces(str: string, start: number, out: string): { i: number; out: string } {
  let i = start;
  let found = 0;
  while (i < str.length && str.charAt(i) === " ") { i++; found++; }
  if (found === 0 || i === str.length) return { i, out };
  const t = str.charAt(i);
  if (!has(TOP, t) && !has(OTHER, t)) return { i, out };
  let us = ""; for (let x = 0; x < found; x++) us += "_";
  return { i, out: out + us };
}

/**
 * Convert Tibetan text to Wylie (EWTS) transliteration
 * 
 * @param input - Tibetan text in Unicode
 * @param passThrough - If true, pass non-Tibetan text through unchanged; otherwise wrap in [brackets]
 * @returns Object with `out` (Wylie string) and `warnings` (array of warning messages)
 */
export function tibetanToWylie(input: string, passThrough = false): { out: string; warnings: string[] } {
  const warnings: string[] = [];
  let str = preprocess(input);
  const len = str.length;
  let out = "";
  let line = 1;
  let units = 0;
  let i = 0;
  
  while (i < len) {
    const t = str.charAt(i);
    
    if (has(TOP, t)) {
      const r = oneTsekbar(str, i);
      out += r.wylie;
      i += r.toks;
      units++;
      r.warns.forEach(w => warnings.push(`Line ${line}: ${w}`));
      if (passThrough) {
        const h = handleSpaces(str, i, out);
        i = h.i;
        out = h.out;
      }
      continue;
    }
    
    if (has(OTHER, t) && (t !== " " || (!passThrough && !followedByNonTibetan(str, i)))) {
      out += OTHER[t];
      i++;
      units++;
      if (passThrough) {
        const h = handleSpaces(str, i, out);
        i = h.i;
        out = h.out;
      }
      continue;
    }
    
    if (t === "\n" || t === "\r") {
      line++;
      i++;
      out += t;
      if (t === "\r" && i < len && str.charAt(i) === "\n") {
        i++;
        out += "\n";
      }
      continue;
    }
    
    if (t === "\ufeff" || t === "\u200b") {
      i++;
      continue;
    }
    
    if (passThrough) {
      out += t;
      i++;
      continue;
    }
    
    const code = t.charCodeAt(0);
    if (code >= 0x0f00 && code <= 0x0fff) {
      const o = hex(code);
      out += o;
      i++;
      if (has(SUBJ, t) || has(VOWEL, t) || has(FINAL, t)) {
        warnings.push(`Line ${line}: Tibetan sign ${o} needs a top symbol to attach to.`);
      }
      continue;
    }
    
    // Non-Tibetan text
    out += "[";
    while (i < len && !has(TOP, str.charAt(i)) && (!has(OTHER, str.charAt(i)) || str.charAt(i) === " ") && str.charAt(i) !== "\r" && str.charAt(i) !== "\n") {
      const ch = str.charAt(i);
      const c = ch.charCodeAt(0);
      if (ch === "[" || ch === "]") out += "\\" + ch;
      else if (c >= 0x0f00 && c <= 0x0fff) out += hex(c);
      else out += ch;
      i++;
    }
    out += "]";
  }
  
  if (units === 0 && input.trim() !== "") warnings.push("No Tibetan characters found.");
  
  // Post-process: clean up spacing around punctuation
  out = out
    .replace(/\s+\/\s+/g, ' / ')      // Normalize shad spacing
    .replace(/\s+\/\/\s+/g, ' // ')   // Normalize double shad spacing
    .replace(/\s+$/g, '')             // Trim trailing whitespace
    .replace(/\s+/g, ' ')             // Normalize multiple spaces
    .trim();
  
  return { out, warnings };
}

/**
 * Check if text contains Tibetan characters
 */
export function containsTibetan(text: string): boolean {
  for (const char of text) {
    const cp = char.codePointAt(0);
    if (cp !== undefined && cp >= 0x0f00 && cp <= 0x0fff) {
      // Check if it's a Tibetan letter (not just punctuation)
      if (has(TOP, char) || has(SUBJ, char) || has(VOWEL, char) || has(FINAL, char)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Convert selected Tibetan text to Wylie and return both original and Wylie
 * The Tibetan text stays inline, Wylie appears on a new line in a new <p> with sans-serif font
 * The Wylie is wrapped in a span with lang="en" and sans-serif font style
 */
export function convertToWylieFormat(text: string): string {
  const { out } = tibetanToWylie(text, true);
  if (!out) return text;
  // Wrap Wylie in a span with lang="en" and sans-serif font style
  // Using style attribute since 'class' may be stripped by sanitizer
  // Use single quotes inside style to avoid breaking the attribute
  const sansSerifFont = "font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  // Tibetan text stays inline, Wylie on new line in a new paragraph
  return `${text}<p><span lang="en" style="${sansSerifFont}">${out}</span></p>`;
}