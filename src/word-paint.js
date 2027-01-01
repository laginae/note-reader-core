'use strict';
const { compactSpan } = require('./word-sync');

function validTrack(t) {
  return Boolean(t && t.root.isConnected && t.root.ownerDocument?.defaultView === t.win &&
    t.root.textContent === t.content &&
    t.nodes.every(([node, data]) => node.isConnected && node.ownerDocument === t.root.ownerDocument &&
      t.root.contains(node) && node.data === data));
}

// Assigning the same string to a Text node can collapse a live DOM Range.
// Inspect its endpoints even when the media clock still points at the same word.
function intact(track, mark) {
  if (!mark) return true;
  const {range, from, to} = mark;
  const [first,start] = track.points[from], [last,end] = track.points[to-1];
  return range.startContainer === first && range.startOffset === start &&
    range.endContainer === last && range.endOffset === end+1;
}

// Native ranges preserve selection and don't trigger Markdown re-rendering.
// A pane only owns its ranges, not the registry shared across panes.
class WordPaint {
  clear() {
    try { this.word?.remove(); } catch {}
    try { this.sentence?.remove(); } catch {}
    this.word = this.sentence = this.track = null;
  }
  add(from, to, kind) {
    const range = this.range(from, to);
    const { win } = this.track;
    const name = 'cozycat-' + kind, registry = win.CSS.highlights;
    let layer = registry.get(name);
    if (!layer) {
      layer = new win.Highlight();
      layer.priority = kind === 'word' ? 2 : 1;
      layer.add(range);
      registry.set(name, layer);
    } else layer.add(range);
    return {range, from, to, remove() {
      layer.delete(range);
      if (!layer.size && registry.get(name) === layer) registry.delete(name);
    }};
  }
  // Accept only one literal sentence in an already verified block.
  bind(root, text, sentence, mode, knownStart) {
    const old = this.track;
    const win = root?.ownerDocument?.defaultView;
    if (!sentence || !win?.CSS?.highlights || !win.Highlight || !root.isConnected ||
        root.closest('table,pre') || root.querySelector('table,pre,.math,.math-block,.math-inline')) {
      this.clear(); return false;
    }
    if (old && old.win === win && old.root === root && old.mode === mode && old.start === sentence.start &&
        old.end === sentence.end && text === old.text && old.knownStart === knownStart &&
        validTrack(old) && intact(old, this.sentence) && intact(old, this.word)) return true;
    this.clear();
    const needle = text.slice(sentence.start,sentence.end).replace(/\s/g,'');
    const content = root.textContent;
    if (!needle || content.length > 65536 || needle.length > 8192) return false;
    const haystack = content.replace(/\s/g,'');
    const at = knownStart ?? haystack.indexOf(needle);
    if (!Number.isInteger(at) || at < 0 || !haystack.startsWith(needle, at) ||
        (knownStart == null && haystack.indexOf(needle, at+1) >= 0)) return false;
    const walker = root.ownerDocument.createTreeWalker(root, 4);
    const points = [], nodes = [];
    let pos = 0, node;
    while (points.length < needle.length && (node = walker.nextNode())) {
      const before = points.length;
      for (let i=0; i<node.length && points.length < needle.length; i++) {
        if (!/\s/.test(node.data[i]) && pos++ >= at) points.push([node,i]);
      }
      if (points.length > before) nodes.push([node, node.data]);
    }
    if (points.length !== needle.length) return false;
    this.track = { root, win, points, nodes, text, content, knownStart, mode, start:sentence.start, end:sentence.end };
    this.update(null);
    return Boolean(this.track);
  }
  range(from,to) {
    const { root, points } = this.track;
    const range = root.ownerDocument.createRange();
    range.setStart(...points[from]);
    const [last,i] = points[to-1];
    range.setEnd(last,i+1);
    return range;
  }
  update(word) {
    const t = this.track;
    if (!t) return;
    if (!validTrack(t)) { this.clear(); return; }
    const valid = t.mode !== 'sentence' && word && word.start >= t.start && word.end <= t.end;
    const start = valid ? word.start : null;
    const end = valid ? word.end : null;
    try {
      if (!intact(t,this.sentence)) {
        this.sentence.remove(); this.sentence = null;
        t.active = undefined;
      }
      if (t.active === start && t.activeEnd === end && intact(t,this.word)) return;
      this.word?.remove(); this.word = null;
      t.active = start; t.activeEnd = end;
      if (valid) {
        const span = compactSpan(t.text.slice(t.start,t.end), { start:start-t.start, end:word.end-t.start });
        if (span && span.end > span.start && span.end <= t.points.length) {
          this.word = this.add(span.start, span.end, 'word');
        }
      }
      if (t.mode !== 'word' || !this.word) {
        this.sentence ||= this.add(0,t.points.length,'sentence');
      } else {
        this.sentence?.remove(); this.sentence = null;
      }
    } catch {
      this.clear();
    }
  }
}

module.exports = { WordPaint };
