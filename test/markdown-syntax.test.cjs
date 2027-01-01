'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maskMarkdownNonSpeech, maskMarkdownRange, cleanMarkdownPresentation } = require('../src/markdown-syntax');
const { sanitizeTextForSpeech, sanitizeAcademicTextForSpeech: clean } = require('..');

test('highlight blocks distinguish inline runs, real fences, and horizontal rules', () => {
  const { markdownFence, propertiesEnd } = require('../src/markdown-syntax');
  assert.equal(markdownFence('```sample```'), '');
  assert.equal(markdownFence('    ```js'), '');
  const opened = markdownFence('  ````js\r\n');
  assert.equal(opened, '````');
  for (const line of ['```', '````text', '~~~~', 'normal']) assert.equal(markdownFence(line, opened), opened);
  assert.equal(markdownFence(' ````` \r\n', opened), '');
  assert.equal(markdownFence('~~~lang'), '~~~');
  assert.equal(propertiesEnd('---\n\nHello.\n\nWorld.'), 0);
  assert.equal(propertiesEnd('---\nkey: value\n...\nHello.'), 18);
});

test('hidden Markdown stays hidden for documents, excerpts and raw syntax reading', () => {
  const input = '\uFEFF--- \r\nfield: OMIT\r\n...\r\nVisible %% OMIT %% and <!-- OMIT --> words.\r\n~~~js\r\nOMIT\r\n~~~\r\nlast';
  const masked = maskMarkdownNonSpeech(input);
  assert.equal(masked.length, input.length);
  assert.equal(masked.indexOf('last'), input.indexOf('last'));
  assert.doesNotMatch(masked, /OMIT/);
  assert.equal(clean(input), 'Visible and words.\nlast');
  assert.equal(maskMarkdownRange('OMIT', input, input.indexOf('OMIT', 30)).trim(), '');
  assert.equal(maskMarkdownRange('OMIT', input).trim(), '');
  assert.equal(maskMarkdownRange('OMIT','%%OMIT%%',2,{preserveCode:true}).trim(),'');
  assert.equal(clean('Start.\n%% hidden\nmore'), 'Start.');
  assert.equal(clean('Start. <!-- unfinished'), 'Start.');
});

test('inequalities, math percent signs, balanced URLs and nested callouts retain visible text', () => {
  assert.equal(clean('if a < b and c > d'), 'if a < b and c > d');
  assert.equal(clean('> > [!note]- Heading\n[visible](https://example.org/abc_(def)) ^id'), 'Heading\nvisible');
  assert.equal(maskMarkdownNonSpeech('before $a%%b$ after'), 'before $a%%b$ after');
  assert.equal(maskMarkdownNonSpeech('one \\(a%%b\\) two'), 'one \\(a%%b\\) two');
  assert.doesNotMatch(clean('Cost $10. %% OMIT %% Next $20'), /OMIT/);
  assert.equal(clean('a_b and some_value **bold**'), 'a b and some value bold');
});

test('legacy formulas agree with academic Chinese direction and denominator', () => {
  for (const fn of [sanitizeTextForSpeech, clean]) {
    assert.equal(fn('$\\frac{1}{2}$',{mathReadingLanguage:'chinese'}), '2 分之 1');
    assert.equal(fn('$A \\leftarrow B$',{mathReadingLanguage:'chinese'}), 'A 来自 B');
  }
});

test('a literal percent pair in math cannot hide following prose or disable real comments', () => {
  for (const [open, close] of [['$', '$'], ['$$', '$$'], ['\\(', '\\)'], ['\\[', '\\]']]) {
    const literal = open + 'a%%b' + close;
    const original = literal + ', ' + literal + ' %% OMIT %% visible <!-- OMIT --> end';
    assert.ok(maskMarkdownNonSpeech(original).startsWith(literal + ', ' + literal));
    for (const raw of [original, open + 'x %% OMIT %% + y' + close + ' visible end',
      open + 'x <!-- OMIT --> + y' + close + ' visible end']) {
      for (const fn of [sanitizeTextForSpeech, clean]) {
        assert.doesNotMatch(fn(raw), /OMIT/);
        assert.match(fn(raw), /visible end$/);
      }
      const at = raw.indexOf('OMIT');
      assert.equal(maskMarkdownRange('OMIT', raw, at, { preserveCode: true }).trim(), '');
    }
  }
});

test('hidden blocks cannot end early at escaped delimiters, math, code or HTML comments', () => {
  for (const nested of ['$a%%b$', '\\(a%%b\\)', '<!-- %% -->', '`%%`', '\\%%']) {
    const source = 'Start %% OMIT ' + nested + '\r\nOMIT %% finish';
    for (const preserveCode of [false, true]) {
      const result = maskMarkdownNonSpeech(source, { preserveCode });
      assert.equal(result.length, source.length);
      assert.equal(result.indexOf('finish'), source.indexOf('finish'));
      assert.doesNotMatch(result, /OMIT/);
      assert.equal(maskMarkdownRange('OMIT', source, source.lastIndexOf('OMIT'), { preserveCode }).trim(), '');
    }
  }
  assert.equal(clean('$x %%OMIT$foo$%% + y$ after'), 'x plus y after');
  assert.equal(clean('Start. `unmatched\n%% OMIT %%\nEnd. `'), 'Start. `unmatched\nEnd. `');
});

test('properties, BOM and fenced code preserve positions with mixed line endings', () => {
  for (const nl of ['\r\n', '\n', '\r']) {
    const source = ['\uFEFF--- \t', 'name: OMIT', '...', 'Visible', '````js', '```', 'OMIT', '`````', 'End'].join(nl);
    const masked = maskMarkdownNonSpeech(source);
    assert.equal(masked.length, source.length);
    assert.equal(masked.indexOf('End'), source.indexOf('End'));
    assert.deepEqual(masked.match(/[\r\n]/g), source.match(/[\r\n]/g));
    assert.equal(clean(source), 'Visible\nEnd');
    assert.equal(maskMarkdownRange('OMIT', source, source.indexOf('OMIT')).trim(), '');
    assert.equal(maskMarkdownRange('OMIT', source, source.lastIndexOf('OMIT'), { preserveCode: true }), 'OMIT');
  }
  assert.equal(clean('\uFEFF---\nname: OMIT\nitems:\n - OMIT'), '');
  assert.equal(clean('\uFEFF```js\nOMIT\n```\nEnd'), 'End');
  assert.equal(clean('---\nVisible text'), 'Visible text');
  assert.equal(clean('Before\n---\nBody\n---\nAfter'), 'Before\nBody\nAfter');
});

test('an opening rule before Markdown headings does not imply YAML properties', () => {
  for (const nl of ['\n', '\r\n', '\r']) {
    for (const suffix of ['', nl + '---' + nl + '# Next']) {
      const raw = ['\uFEFF---', '# Part: One', 'Body \u{1F600}'].join(nl) + suffix;
      assert.equal(maskMarkdownNonSpeech(raw).indexOf('# Part'), raw.indexOf('# Part'));
      assert.match(clean(raw), /Part: One/);
    }
    for (const end of ['---', '...', '']) {
      const raw = ['---', '# OMIT: comment', '', 'title: OMIT', '# OMIT', end, '# Next'].join(nl);
      const masked = maskMarkdownNonSpeech(raw);
      assert.equal(masked.length, raw.length);
      assert.doesNotMatch(masked, /OMIT/);
      assert.equal(masked.indexOf('# Next'), end ? raw.indexOf('# Next') : -1);
      assert.equal(maskMarkdownRange('OMIT', raw, raw.lastIndexOf('OMIT')).trim(), '');
    }
  }
});

test('closed comment-only YAML stays private, but an unclosed rule preserves headings', () => {
  for (const nl of ['\n', '\r\n', '\r']) {
    for (const end of ['---', '...']) {
      const raw = ['---', '# OMIT', end, '# Visible'].join(nl);
      const masked = maskMarkdownNonSpeech(raw, { preserveCode: true });
      assert.equal(masked.indexOf('# Visible'), raw.indexOf('# Visible'));
      assert.equal(maskMarkdownRange('OMIT', raw, raw.indexOf('OMIT')).trim(), '');
      assert.equal(clean(raw), 'Visible');
    }
    assert.equal(clean(['---', '# Visible'].join(nl)), 'Visible');
  }
});

test('inline code remains literal through formatting, speech and table parsing', () => {
  const raw = '`a_b == c*d`, ``x`y $z$ | [2]``, `<!-- literal -->` and ==word== %% OMIT %%';
  for (const fn of [sanitizeTextForSpeech, clean]) {
    assert.equal(fn(raw), 'a_b == c*d, x`y $z$ | [2], <!-- literal --> and word');
    assert.match(fn('| Item | Note |\n| --- | --- |\n| A | `x|y` |'), /x\|y/);
  }
  assert.equal(cleanMarkdownPresentation('`==x==` and $x==y$ and ==marked=='), '`==x==` and $x==y$ and marked');
  assert.equal(clean('a<b>c, x*y, a==b and c==d\n>= 3'), 'a<b>c, x*y, a==b and c==d\n>= 3');
});

test('large masked lines and repeated unmatched syntax do not consume the visible tail', () => {
  const raw = '%%' + 'X'.repeat(500000) + '%%\n' + '\\('.repeat(20000) + '\n' + 'one `open\n'.repeat(10000) + 'End';
  const masked = maskMarkdownNonSpeech(raw);
  assert.equal(masked.indexOf('End'), raw.indexOf('End'));
  assert.equal(clean(raw), raw.slice(raw.indexOf('\n') + 1));
  assert.equal(sanitizeTextForSpeech('Start\n<!--\n' + 'OMIT\n'.repeat(30000) + '-->\nEnd'), 'Start\nEnd');
});
