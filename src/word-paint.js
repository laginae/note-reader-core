'use strict';
const { compactSpan } = require('./word-sync');

// Native ranges preserve selection and don't trigger Markdown re-rendering.
// A pane only owns its ranges, not the registry shared across panes.
class WordPaint {
  clear() {
    this.removeWord?.(); this.removeSentence?.();
    this.removeWord = this.removeSentence = this.track = null;
  }
  add(range, kind) {
    const { win } = this.track;
    const name = 'cozycat-' + kind, registry = win.CSS.highlights;
    let layer = registry.get(name);
    if (!layer) {
      layer = new win.Highlight();
      layer.priority = kind === 'word' ? 2 : 1;
      registry.set(name, layer);
    }
    layer.add(range);
    return () => {
      layer.delete(range);
      if (!layer.size && registry.get(name) === layer) registry.delete(name);
    };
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
        old.content === root.textContent && old.points[0][0].isConnected && old.points[old.points.length-1][0].isConnected) return true;
    this.clear();
    const needle = text.slice(sentence.start,sentence.end).replace(/\s/g,'');
    const content = root.textContent;
    if (!needle || content.length > 65536 || needle.length > 8192) return false;
    const haystack = content.replace(/\s/g,'');
    const at = knownStart ?? haystack.indexOf(needle);
    if (at < 0 || !haystack.startsWith(needle, at) ||
        (knownStart == null && haystack.indexOf(needle, at+1) >= 0)) return false;
    const walker = root.ownerDocument.createTreeWalker(root, 4);
    const points = [];
    let pos = 0, node;
    while (points.length < needle.length && (node = walker.nextNode())) {
      for (let i=0; i<node.length && points.length < needle.length; i++) {
        if (!/\s/.test(node.data[i]) && pos++ >= at) points.push([node,i]);
      }
    }
    if (points.length !== needle.length) return false;
    this.track = { root, win, points, text, content, knownStart, mode, start:sentence.start, end:sentence.end };
    this.update(null);
    return true;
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
    if (!t.root.isConnected || !t.points[0][0].isConnected) { this.clear(); return; }
    const valid = word && word.start >= t.start && word.end <= t.end;
    const start = valid ? word.start : null;
    if (t.active === start) return;
    this.removeWord?.(); this.removeWord = null;
    t.active = start;
    if (valid) {
      const span = compactSpan(t.text.slice(t.start,t.end), { start:start-t.start, end:word.end-t.start });
      if (span && span.end > span.start) this.removeWord = this.add(this.range(span.start, span.end), 'word');
    }
    if (t.mode !== 'word' || !this.removeWord) {
      this.removeSentence ||= this.add(this.range(0,t.points.length),'sentence');
    } else {
      this.removeSentence?.(); this.removeSentence = null;
    }
  }
}

module.exports = { WordPaint };
