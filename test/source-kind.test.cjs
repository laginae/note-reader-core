'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {sanitizeAcademicTextForSpeech: markdown, sanitizeExtractedTextForSpeech: plain} = require('..');

test('literal markers in extracted text do not hide content or reinterpret Markdown',()=>{
  for(const marker of ['100%% finished', '<!-- example', '~~~', '%%token%%', '[[code]]', '[^2]', '---\nname: public\n---']) {
    const value = marker + '\nAlways audible.';
    assert.equal(plain(value, {proseBrackets:'keep'}), value);
  }
  assert.equal(markdown('First %% omit %% last'), 'First last');
  assert.equal(markdown('First. <!-- sample'), 'First.');
  assert.equal(plain('The value is $x > 0$.'), 'The value is x greater than 0.');
  assert.match(plain('研究[6]。'), /文献6/);
});

test('mixed sentences use prose, not acronyms, identifiers or neighboring paragraphs',()=>{
  for (const clean of [markdown, plain]) {
    for (const word of ['alpha','SOC','API','filter']) {
      assert.match(clean('其中参数 '+word+' $x > 0$。'), /x 大于 0/);
    }
    assert.match(clean('前文。For SOC we have $x > 0$.', {mathReadingLanguage:'chinese'}), /x greater than 0/);
    assert.match(clean('上文。$x > 0$ holds here.', {mathReadingLanguage:'chinese'}), /x greater than 0/);
    assert.match(clean('条件是 $x > 0$。', {mathReadingLanguage:'skip'}), /公式/);
  }
});

test('footnote markers disappear without deleting the definition or a mathematical exponent',()=>{
  assert.equal(markdown('Sample[^1][^note].\n\n[^1]: First.\n[^note]: Second.'), 'Sample.\nFirst.\nSecond.');
  assert.match(markdown('Example ^[Visible explanation].'), /Visible explanation/);
  assert.match(markdown('Term $x^{2}$ [6].'), /x (squared|superscript 2|to the power of 2)/);
  assert.match(markdown('Example ' + String.fromCharCode(96) + '[^id]' + String.fromCharCode(96)), /\[\^id\]/);
});
