'use strict';
const { sentenceRanges } = require('./semantic-chunker');
const { speechOffsets } = require('./word-sync');

// Pinned capabilities, not a route whitelist. Never change the selected
// voice, model or retention policy to get timing metadata.
const characters = new Set([
  'elevenlabs/eleven-multilingual-v2','elevenlabs/eleven-flash-v2','elevenlabs/eleven-flash-v2.5',
  'elevenlabs/eleven-turbo-v2','elevenlabs/eleven-turbo-v2.5','elevenlabs/eleven-v3',
  'elevenlabs/eleven-v3-conversational','elevenlabs/eleven-v4','elevenlabs/eleven-v4-turbo',
  'x-ai/grok-voice-tts-1.0','heygen/heygen-voice-1','heygen/heygen-voice-1-turbo','heygen/heygen-voice-1-turbo:free',
]);
const words = new Set([
  'hexgrad/kokoro-82m','fish-audio/s2.1-pro','fish-audio/s2-pro','fish-audio/s3-pro','fish-audio/s3-pro:free',
  'fish-audio/drama-3','fish-audio/s2.1-pro-free:free','minimax/speech-2.8-hd','minimax/speech-2.8-turbo',
  'assemblyai/assemblyai-tts-1','assemblyai/assemblyai-tts-1-1','speechify/simba-3.5',
  'bytedance-seed/seed-audio-1-0','bytedance-seed/seed-tts-3-0',
]);
function routerGranularity(model, text) {
  if (characters.has(model)) return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) ? 'character' : 'word';
  return words.has(model) ? 'word' : null;
}

function readTimedEnvelope(bytes, granularity, decode) {
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    const {audio, media_type:type} = parsed;
    if (parsed.error || parsed.url || type !== 'audio/mpeg' || typeof audio !== 'string' ||
        audio.length > 13981016 || audio.length % 4 || !/^[a-zA-Z0-9+/]+={0,2}$/.test(audio)) throw Error();
    const audioBytes = decode(audio);
    if (!audioBytes?.length || audioBytes.length > 10485760) throw Error();
    return {audioBytes, events:granularity === 'character' ? parsed.characters : parsed.words};
  } catch {
    throw Error('OpenRouter: invalid inline speech response. / OpenRouter 未返回有效的内嵌音频。');
  }
}

const lexical = /[\p{L}\p{N}\p{M}]/u;
// Silent separator lines do not get a timestamp. Keep original source offsets.
function spokenSentences(text) {
  return sentenceRanges(text).filter(r => lexical.test(text.slice(r.start,r.end)));
}
let segmenter;
function tokens(text) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    segmenter ||= new Intl.Segmenter('zh',{granularity:'word'});
    return Array.from(segmenter.segment(text),s=>s.isWordLike ? {start:s.index,end:s.index+s.segment.length} : null).filter(Boolean);
  }
  return Array.from(text.matchAll(/[\p{L}\p{N}\p{M}]+/gu),m=>({start:m.index,end:m.index+m[0].length}));
}

// Match all lexical characters in order. Combine subword events, but never
// invent a time inside a provider span, even for unspaced scripts.
function timedSpeech(source, spoken, events, duration) {
  if (!Array.isArray(events) || !events.length || events.length>4096 ||
      !Number.isFinite(duration) || duration<=0 || spoken.length>16384) return null;
  const offsets=speechOffsets(source,spoken);
  if (!offsets) return null;
  const units=tokens(source);
  const cues=[];
  let cursor=0, index=0, last=-1;
  for (const e of events) {
    if (!e || typeof e.text!=='string' || e.text.length>2048 ||
        !Number.isFinite(e.start) || !Number.isFinite(e.end) ||
        e.start<last || e.start<0 || e.end<e.start || e.end>duration+.15) return null;
    last=e.start;
    let start, end;
    for (const ch of e.text) {
      if (!lexical.test(ch)) continue;
      while (cursor<spoken.length) {
        const actual=String.fromCodePoint(spoken.codePointAt(cursor));
        if (lexical.test(actual)) break;
        cursor+=actual.length;
      }
      if (cursor>=spoken.length) return null;
      const actual=String.fromCodePoint(spoken.codePointAt(cursor));
      if (actual.toLowerCase()!==ch.toLowerCase()) return null;
      start ??= offsets[cursor];
      cursor+=actual.length;
      end=offsets[cursor];
    }
    if (start==null) continue;
    if (e.start>=duration) return null;
    while (units[index]?.end<=start) index++;
    const first=units[index];
    if (!first || first.start>start) return null;
    while (units[index]?.end<end) index++;
    const final=units[index];
    if (!final || final.start>=end || /\s/u.test(source.slice(start,end)) ||
        (end-start>12 && /\p{Script=Han}/u.test(source.slice(start,end)))) return null;
    const prev=cues[cues.length-1];
    if (prev && prev.end>first.start) {
      prev.end=final.end;
      prev.until=Math.min(duration,Math.max(prev.until,e.end));
    } else {
      if (prev) {
        if (e.start<=prev.time) return null;
        prev.until=Math.min(prev.until,e.start);
      }
      cues.push({ start:first.start,end:final.end,time:e.start,until:Math.min(duration,e.end) });
    }
  }
  if (!cues.length || lexical.test(spoken.slice(cursor)) || cues.some(c=>c.until<=c.time)) return null;
  const sentences=[];
  let at=0;
  for (const r of spokenSentences(source)) {
    const first=cues[at];
    if (!first || first.start<r.start || first.start>=r.end) return null;
    if (sentences.length) sentences[sentences.length-1].until=first.time;
    sentences.push({...r,time:first.time,until:duration});
    while (at<cues.length && cues[at].start<r.end) {
      if (cues[at].end>r.end) return null;
      at++;
    }
  }
  if (at!==cues.length) return null;
  return {wordCues:cues,sentenceCues:sentences};
}

function numericCues(value) {
  if (!Array.isArray(value) || value.length>4096) return [];
  const out=[];
  let position=0, previous=0;
  for (const c of value) {
    if (!Number.isSafeInteger(c?.start) || !Number.isSafeInteger(c.end) || c.start<position || c.end<=c.start ||
        !Number.isFinite(c.time) || !Number.isFinite(c.until) || c.time<previous || c.until<=c.time || c.until>86400) return [];
    out.push({start:c.start,end:c.end,time:c.time,until:c.until});
    position=c.end; previous=c.until;
  }
  return out;
}
module.exports={routerGranularity, readTimedEnvelope, timedSpeech, numericCues, spokenSentences};
