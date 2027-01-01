'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { WordPaint } = require('../src/word-paint');

function createEnv() {
  class Highlight extends Set {}
  const win = {
    CSS: { highlights: new Map() },
    Highlight,
  };
  const doc = {
    defaultView: win,
    createTreeWalker(root) {
      let idx = 0;
      const list = root.textNodes.slice();
      return { nextNode: () => list[idx++] || null };
    },
    createRange() {
      const range = {
        ownerDocument: doc,
        startNode: null,
        startOffset: 0,
        endNode: null,
        endOffset: 0,
        setStart(node, offset) {
          if (offset < 0 || offset > node.length) throw new RangeError('IndexSizeError');
          this.startContainer = this.startNode = node;
          this.startOffset = offset;
        },
        setEnd(node, offset) {
          if (offset < 0 || offset > node.length) throw new RangeError('IndexSizeError');
          this.endContainer = this.endNode = node;
          this.endOffset = offset;
        },
      };
      return range;
    },
  };
  function makeText(data) {
    const node = {
      ownerDocument: doc,
      isConnected: true,
      get data() { return data; },
      set data(next) { data = next; },
      get length() { return data.length; },
    };
    return node;
  }
  function makeRoot(parts) {
    const textNodes = parts.map(makeText);
    return {
      ownerDocument: doc,
      isConnected: true,
      textNodes,
      contains(node) { return this.textNodes.includes(node); },
      get textContent() { return this.textNodes.map(n => n.data).join(''); },
      closest: () => null,
      querySelector: () => null,
    };
  }
  return { win, doc, makeText, makeRoot };
}

test('invalid offsets and failed range insertion cannot publish empty layers', () => {
  const { win, makeRoot } = createEnv();
  const paint = new WordPaint(), text = 'Hello', root = makeRoot([text + '!']);
  const bind = at => paint.bind(root, text, { start: 0, end: 5 }, 'sentence', at);
  for (const at of [0.5, '0', NaN, -1]) assert.equal(bind(at), false);
  win.Highlight = class extends Set { add() { throw new Error('Unavailable'); } };
  assert.equal(bind(0), false);
  assert.equal(win.CSS.highlights.size, 0);
});

test('WordPaint clears instead of adding cross-document ranges after moving to a popout window', () => {
  const env1 = createEnv();
  const env2 = createEnv();
  const root = env1.makeRoot(['Hello ', 'big', ' world.']);
  const text = 'Hello big world.';
  const sentence = { start: 0, end: text.length };
  const paint = new WordPaint();

  assert.equal(paint.bind(root, text, sentence, 'dual'), true);
  assert.equal(env1.win.CSS.highlights.get('cozycat-sentence')?.size, 1);

  paint.update({ start: 0, end: 5 });
  assert.equal(env1.win.CSS.highlights.get('cozycat-word')?.size, 1);

  // Move root into a popout document/window.
  root.ownerDocument = env2.doc;
  for (const node of root.textNodes) node.ownerDocument = env2.doc;

  paint.update({ start: 6, end: 9 });
  assert.equal(env1.win.CSS.highlights.size, 0);
  assert.equal(env2.win.CSS.highlights.size, 0);
  assert.equal(paint.track, null);

  // Rebinding in the popout window attaches highlights to the new window registry.
  assert.equal(paint.bind(root, text, sentence, 'dual'), true);
  paint.update({ start: 6, end: 9 });
  assert.equal(env1.win.CSS.highlights.size, 0);
  assert.equal(env2.win.CSS.highlights.get('cozycat-word')?.size, 1);
  assert.equal(env2.win.CSS.highlights.get('cozycat-sentence')?.size, 1);
});

test('WordPaint guards against mutated, shortened, or detached intermediate text nodes without throwing', () => {
  const env = createEnv();
  const text = 'Hello big world.';
  const sentence = { start: 0, end: text.length };

  // 1. Shortened endpoint text node (textContent changes).
  {
    const root = env.makeRoot(['Hello ', 'big', ' world.']);
    const paint = new WordPaint();
    assert.equal(paint.bind(root, text, sentence, 'dual'), true);
    root.textNodes[2].data = ' w';
    assert.doesNotThrow(() => paint.update({ start: 10, end: 15 }));
    assert.equal(paint.track, null);
    assert.equal(env.win.CSS.highlights.size, 0);
  }

  // 2. Intermediate node shortened while sibling grows to preserve total textContent.
  {
    const root = env.makeRoot(['Hello ', 'big', ' world.']);
    const paint = new WordPaint();
    assert.equal(paint.bind(root, text, sentence, 'dual'), true);
    root.textNodes[0].data = 'Hello b';
    root.textNodes[1].data = 'ig';
    assert.equal(root.textContent, text);
    assert.doesNotThrow(() => paint.update({ start: 6, end: 9 }));
    assert.equal(paint.track, null);
    assert.equal(env.win.CSS.highlights.size, 0);
  }

  // 3. Intermediate node detached and replaced with identical text (endpoints still connected).
  {
    const root = env.makeRoot(['Hello ', 'big', ' world.']);
    const paint = new WordPaint();
    assert.equal(paint.bind(root, text, sentence, 'dual'), true);
    const oldMid = root.textNodes[1];
    oldMid.isConnected = false;
    root.textNodes[1] = env.makeText('big');
    assert.equal(root.textContent, text);
    assert.doesNotThrow(() => paint.update({ start: 6, end: 9 }));
    assert.equal(paint.track, null);
    assert.equal(env.win.CSS.highlights.size, 0);

    // Rebinding picks up the replacement node instead of reusing stale points.
    assert.equal(paint.bind(root, text, sentence, 'dual'), true);
    paint.update({ start: 6, end: 9 });
    const [wordRange] = [...env.win.CSS.highlights.get('cozycat-word')];
    assert.equal(wordRange.startNode, root.textNodes[1]);
    paint.clear();
  }
});

test('a collapsed live range is repaired and a reparented node never receives a word', () => {
  const env = createEnv(), root = env.makeRoot(['One two.']);
  const paint = new WordPaint(), word = {start:0,end:3};
  const layer = kind => [...env.win.CSS.highlights.get('cozycat-'+kind)][0];
  paint.bind(root,'One two.',{start:0,end:8},'dual');
  paint.update(word);
  layer('sentence').endOffset = layer('word').endOffset = 0;
  paint.update(word);
  assert.equal(layer('sentence').endOffset, 8);
  assert.equal(layer('word').endOffset, 3);
  root.textNodes[0] = env.makeText('One two.');
  paint.update({start:4,end:7});
  assert.equal(env.win.CSS.highlights.size,0);
  assert.equal(paint.track,null);
});

test('WordPaint catches unexpected Range or Highlight errors and clears cleanly', () => {
  const env = createEnv();
  const root = env.makeRoot(['Hello ', 'world.']);
  const text = 'Hello world.';
  const sentence = { start: 0, end: text.length };
  const paint = new WordPaint();

  assert.equal(paint.bind(root, text, sentence, 'dual'), true);
  assert.equal(env.win.CSS.highlights.get('cozycat-sentence')?.size, 1);

  const origCreateRange = env.doc.createRange;
  env.doc.createRange = () => ({
    setStart() { throw new RangeError('IndexSizeError'); },
    setEnd() {},
  });
  assert.doesNotThrow(() => paint.update({ start: 6, end: 11 }));
  assert.equal(paint.track, null);
  assert.equal(env.win.CSS.highlights.size, 0);

  // Initial bind also returns false instead of throwing if range construction fails.
  assert.equal(paint.bind(root, text, sentence, 'dual'), false);
  assert.equal(paint.track, null);
  assert.equal(env.win.CSS.highlights.size, 0);
  env.doc.createRange = origCreateRange;
});
