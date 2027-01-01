'use strict';

const { sentenceRanges } = require('./semantic-chunker');
const wantsWords = mode => mode === 'word' || mode === 'dual';
const compact = text => text.replace(/\s/g, '');
const lexical = /[\p{L}\p{N}]/u;
let segmenter;

// Only punctuation inserted for pacing may be missing in the original.
function speechOffsets(source, spoken) {
  const offsets = [0];
  let i = 0;
  for (let j = 0; j < spoken.length; j++) {
    const char = spoken[j];
    if (source[i] === char) i++;
    else if (!/[.;。；\n]/.test(char)) return null;
    offsets.push(i);
  }
  return i === source.length ? offsets : null;
}

// The engine owns timing. Segmentation only groups adjacent Han characters
// or supplies a missing charLength at an exact reported token start.
function wordProjector(source, spoken) {
  const offsets = speechOffsets(source, spoken);
  if (!offsets) return null;
  let tokens;
  function tokenAt(at) {
    if (!tokens) {
      tokens = new Map();
      if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        segmenter ||= new Intl.Segmenter('zh', { granularity: 'word' });
        for (const t of segmenter.segment(source)) {
          if (!t.isWordLike) continue;
          const range = { start:t.index, end:t.index + t.segment.length };
          for (let i = range.start; i < range.end; i++) tokens.set(i, range);
        }
      }
    }
    return tokens.get(at);
  }
  return (index, length) => {
    if (!Number.isInteger(index) || index < 0 || index >= spoken.length) return null;
    const start = offsets[index];
    if (length == null || length === 0) {
      const t = tokenAt(start);
      return offsets[index+1] > start && t?.start === start ? t : null;
    }
    if (!Number.isInteger(length) || length < 0 || index + length > spoken.length) return null;
    let end = offsets[index + length];
    while (end > start && /\s/.test(source[end-1])) end--;
    const part = source.slice(start, end);
    if (!lexical.test(part) || /\s/u.test(part) || /[\uD800-\uDFFF]/u.test(part)) return null;
    if (/^\p{Script=Han}+$/u.test(part)) {
      const token = tokenAt(start);
      if (token && end <= token.end) return token;
    }
    return {start, end};
  };
}

function buildWordCues(text, spoken, words, duration) {
  if (!Array.isArray(words) || !words.length || words.length > 1024 || !Number.isFinite(duration)) return [];
  const project = wordProjector(text, spoken);
  if (!project) return [];
  const cues = [];
  let cursor = 0, time = -1;
  for (const w of words) {
    if (!w || !Number.isFinite(w.time) || w.time < 0 || w.time >= duration || w.time <= time ||
        !Number.isInteger(w.start) || w.start < cursor || !Number.isInteger(w.length) || w.length <= 0 ||
        w.start + w.length > spoken.length || lexical.test(spoken.slice(cursor, w.start))) return [];
    cursor = w.start + w.length;
    time = w.time;
    const range = project(w.start, w.length);
    if (!range) {
      if (lexical.test(spoken.slice(w.start, cursor))) return [];
      continue;
    }
    const prev = cues[cues.length-1];
    if (prev && prev.start === range.start && prev.end === range.end) continue;
    if (prev && prev.end > range.start) return [];
    if (prev) prev.until = time;
    cues.push({ ...range, time, until:duration });
  }
  return lexical.test(spoken.slice(cursor)) ? [] : cues;
}

function wordIndex(cues, time) {
  let lo = 0, hi = cues.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cues[mid].time <= time) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

// Called once per utterance, including each practice replay. Do not reuse
// a cursor across attempts or advance it on sentence-only notifications.
function boundaryTracker(source, spoken, offset = 0) {
  const project = wordProjector(source, spoken);
  if (!project || !Number.isInteger(offset) || offset < 0) return () => null;
  const sentences = sentenceRanges(source);
  let last = -1, index = 0;
  const shift = r => ({ start:r.start + offset, end:r.end + offset });
  return event => {
    if (event?.name !== 'word' || event.charIndex <= last) return null;
    const word = project(event.charIndex, event.charLength);
    if (!word) return null;
    last = event.charIndex;
    while (index < sentences.length && sentences[index].end <= word.start) index++;
    const sentence = sentences[index];
    if (!sentence || sentence.start > word.start || sentence.end < word.end) return null;
    return { word:shift(word), sentence:shift(sentence) };
  };
}

// Only map literal text, whitespace and simple formatting. Never search
// globally for a short word, especially across comments or repeated lines.
function literalMap(raw, expected, base = 0) {
  if (!expected || /%%|<!--|\x60|\$|\|/.test(raw)) return null;
  const offsets = [];
  const formatted = compact(raw) !== expected;
  const prefix = formatted ? raw.match(/^\s*(?:#{1,6}|[-+*]|\d+[.)])\s+/)?.[0].length || 0 : 0;
  for (let i = prefix; i < raw.length; i++) {
    if (/\s/.test(raw[i]) || (formatted && /[*_~=]/.test(raw[i]) && expected[offsets.length] !== raw[i])) continue;
    if (raw[i] !== expected[offsets.length]) return null;
    offsets.push(base + i);
  }
  if (offsets.length !== expected.length) return null;
  return (start, end) => start >= 0 && end > start && end <= offsets.length
    ? { from:offsets[start], to:offsets[end-1]+1 } : null;
}

function compactSpan(text, cue) {
  if (!Number.isInteger(cue?.start) || !Number.isInteger(cue.end) ||
      cue.start < 0 || cue.end <= cue.start || cue.end > text.length) return null;
  return {start: compact(text.slice(0, cue.start)).length, end: compact(text.slice(0, cue.end)).length};
}

const maps = new WeakMap();

// The caller supplies the offset of the block relative to this speech chunk,
// measured without whitespace. A rewritten or ambiguous block stays coarse.
function alignSentence(text, sentence, block, relativeStart) {
  const span = compactSpan(text, sentence);
  if (!span || span.start < relativeStart || span.end > relativeStart + block.speech.length) return null;
  if (!maps.has(block)) maps.set(block, literalMap(block.text, block.speech, block.from));
  const map = maps.get(block);
  if (!map) return null;
  const range = map(span.start-relativeStart, span.end-relativeStart);
  if (!range) return null;
  return { range, sentence, text, wordRange(word) {
    if (!word || word.start < sentence.start || word.end > sentence.end) return null;
    const part = compactSpan(text, word);
    return part ? map(part.start-relativeStart, part.end-relativeStart) : null;
  } };
}

module.exports = { wantsWords, buildWordCues, wordIndex, boundaryTracker, alignSentence, compactSpan, speechOffsets };
