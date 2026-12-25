'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { mathSpeech, academicLatex, complexListeningMath } = require('../src/academic-speech');
const { sanitizeAcademicTextForSpeech } = require('../src/text-cleaning');

const zh = { mathReadingLanguage: 'chinese' };
const choice = 'k\\in\\{2,5,8,12\\}';

test('a short list of numeric choices is spoken as alternatives, not an interval or a skipped formula', () => {
  for (const expr of [choice, '(' + choice + ')', '\\left(k\\in\\left\\{2,5,8,12\\right\\}\\right)']) {
    assert.equal(mathSpeech(expr, zh), 'k 可取 2、5、8 或 12');
    assert.equal(mathSpeech(expr), 'k is one of 2, 5, 8 or 12');
  }
  assert.equal(mathSpeech('k\\notin\\lbrace -2,0,+4,8\\rbrace', zh), 'k 不属于集合 负2、0、正4、8');
  assert.equal(mathSpeech('k∈{2,5,8,12}', { ...zh, literalMathSets: true }), 'k 可取 2、5、8 或 12');
  assert.equal(complexListeningMath('(k∈{2,5,8,12})'), false);
  assert.match(mathSpeech('(' + choice + ')', { ...zh, academicMathStyle: 'verbose' }), /左括号.*属于.*集合.*右括号/);
});

test('a prose aside around a numeric choice becomes a pause, not two punctuation names', () => {
  for (const sample of ['取样（$' + choice + '$）后比较。', '取样（\\(' + choice + '\\)）后比较。']) {
    assert.equal(sanitizeAcademicTextForSpeech(sample, zh), '取样，k 可取 2、5、8 或 12，后比较。');
  }
  assert.equal(sanitizeAcademicTextForSpeech('Samples ($' + choice + '$).'), 'Samples, k is one of 2, 5, 8 or 12.');
  assert.equal(academicLatex('原样（不含数学公式）。'), '原样（不含数学公式）。');
  assert.match(academicLatex('取样（$' + choice + '$）后比较。', { readingProfile: 'study' }), /（.*）/);
});

test('atomic parenthesized variable superscripts are labels, not inferred powers, units or derivatives', () => {
  const expr = 'h_j=\\bar z_i^{(k)}-\\bar z_i^{(12)}';
  assert.equal(mathSpeech(expr, zh), 'h j 等于 z bar i 上标 k 减 z bar i 上标 12');
  assert.equal(mathSpeech(expr), 'h j equals z bar i superscript k minus z bar i superscript 12');
  assert.equal(mathSpeech('z_i^{\\left(\\alpha\\right)}', zh), 'z i 上标 alpha');
  assert.equal(mathSpeech('u_2^{(3)}', zh), 'u 2 上标 3');
  assert.equal(mathSpeech('u^{(3)}_2', zh), 'u 2 上标 3');
  assert.equal(mathSpeech('u^{2}', zh), 'u 的平方');
  assert.equal(mathSpeech('2^{(3)}', zh), '2 的立方');
  assert.equal(mathSpeech('10^{-4}', zh), '10 的 负4 次方');
  assert.match(mathSpeech('z_i^{(k+1)}', zh), /括号|公式/);
  assert.match(mathSpeech('z_i^{(k)}', { ...zh, academicMathStyle: 'verbose' }), /下标.*左括号 k 右括号/);
});

test('short choices do not enable long lists, set builders, nested sets or skipped math', () => {
  for (const expr of ['k\\in\\{1,2,3,4,5,6,7\\}', 'k\\in\\{a,b,c,d\\}', 'k\\in\\{1,2,3,x+1\\}', 'k\\in\\{1,2,3,\\{4,5\\}\\}']) {
    assert.equal(mathSpeech(expr, zh), '公式。');
  }
  assert.equal(mathSpeech(choice, { ...zh, academicMathMode: 'skip', academicSkipNotice: false }), '');
  assert.equal(mathSpeech('k\\in[2,12]', zh), 'k 属于 2 到 12 的区间');
  assert.equal(mathSpeech('(a+b)c', zh), 'a 与 b 的和，乘以 c');
});
