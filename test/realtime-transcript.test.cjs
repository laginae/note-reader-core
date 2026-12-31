'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { transcriptKey, matchesRealtimeTranscript: matches } = require('../src/realtime-transcript');

test('literal keys ignore casing and sentence punctuation, not decimal places or operators', () => {
  assert.equal(transcriptKey('Hello, WORLD!'), 'helloworld');
  assert.equal(transcriptKey('Price: １．２０.'), 'price1.20');
  assert.notEqual(transcriptKey('2 samples'),transcriptKey('two samples'));
  for (const op of ['+','-','−','=','*','/','<','>','≤','≥','±','×','÷','%','^','≠']) {
    assert.equal(transcriptKey('1 ' + op + ' 2.'),'1' + op + '2');
    assert.equal(matches('1 ' + op + ' 2.','one two'),false);
  }
  assert.equal(matches('Example １．２. 示例，文本。','example 1.2! 示例文本'),true);
  assert.equal(matches('...','!'),false);
});

test('bounded English cardinal, year and decimal readings consume the entire text in either direction', () => {
  for (const [digits,spoken] of [
    ['Year 2026.', 'YEAR twenty twenty-six!'],
    ['Year 2026: 2 samples', 'Year twenty twenty-six: two samples'],
    ['In 1999', 'in nineteen ninety nine'],
    ['Year 2026', 'year two thousand and twenty six'],
    ['2026 samples', 'two thousand twenty-six samples'],
    ['105 samples', 'one hundred five samples'],
    ['42 + 7 = 49', 'forty-two + seven = forty nine'],
    ['0.05 × 1.20', 'zero point zero five × one point two zero'],
    ['-3.14', '-three point one four'],
  ]) {
    assert.ok(matches(digits,spoken),digits);
    assert.ok(matches(spoken,digits),spoken);
  }
});

test('no fuzzy numbers, date guesses, invented words or changes to mathematical meaning', () => {
  for (const [a,b] of [
    ['1.2','12'], ['1.2','twelve'], ['1.20','one point two'], ['1.2','one two'],
    ['1 2','12'], ['1,2','12'], ['1.2.3','123'], ['01','one'], ['.5','5'],
    ['1,200','one two hundred'], ['year 20 26','year twenty twenty-six'], ['12:45','twelve forty-five'],
    ['2 × (3 + 4)','two × three + four'], ['2 × (3 + 4)','2 × 3 + 4'], ['x²','x2'], ['x₁','x1'],
    ['code A12','code A twelve'], ['2026 samples','twenty twenty-six samples'],
    ['year 2026','year 20 26'], ['year 2026','year twenty twenty-seven'],
    ['year 2026','year twenty twenty-six twenty-six'], ['year 2026','year twenty twenty-six again'],
    ['year 2026','year twenty, twenty-six'], ['26','twenty - six'], ['26','twenty−six'],
    ['20-6','twenty-six'], ['1 + 2','one plus two'], ['3.5%','three point five'],
    ['2 samples','two two samples'], ['2 samples','two samples samples'], ['2 samples','two'],
  ]) {
    assert.equal(matches(a,b),false,a + ' / ' + b);
    assert.equal(matches(b,a),false,b + ' / ' + a);
  }
});
