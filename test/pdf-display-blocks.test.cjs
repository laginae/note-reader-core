const test = require('node:test'), assert = require('node:assert/strict');
const { pdfDisplayBlocks, normalizeAudioCheckpoint, uniqueReadingSuffix, normalizeReadingPosition } = require('..');
const row = (text, y, xMin = 160, xMax = 310) => ({ line: { text, y, xMin, xMax }, analysisText: text,
  display: true, equation: text.includes('='), supported: text.includes('=') });
test('PDF side number bridges two aligned equations without changing source data', () => {
  const rows = [row('a = max(u, v - w)', 660), row('(1)', 649, 520, 540), row('b = min(u, v + w)', 637)];
  const before = JSON.stringify(rows);
  assert.deepEqual(pdfDisplayBlocks(rows), [[0, 1, 2]]);
  assert.equal(JSON.stringify(rows), before);
  assert.deepEqual(pdfDisplayBlocks(rows, { twoColumn: true, pageWidth: 600 }), [[0], [1], [2]]);
  rows[2].display = false;
  assert.deepEqual(pdfDisplayBlocks(rows), [[0], [1]]);
});
test('PDF display grouping rejects distant, reversed and other-column rows', () => {
  assert.deepEqual(pdfDisplayBlocks([row('a = b', 700), row('c = d', 600)]), [[0], [1]]);
  assert.deepEqual(pdfDisplayBlocks([row('a = b', 600), row('c = d', 700)]), [[0], [1]]);
  assert.deepEqual(pdfDisplayBlocks([row('a = b', 700), row('c = d', 690, 400, 510)]), [[0], [1]]);
});
test('optional audio checkpoints are bounded metadata, not source text or settings', () => {
  const value = { audioId: 'a'.repeat(32), digest: 'b'.repeat(64), length: 100, partIndex: 1, audioTime: 3 };
  assert.deepEqual(normalizeAudioCheckpoint({ ...value, text: 'not retained', apiKey: 'not retained' }), value);
  for (const change of [{length:8193},{audioTime:NaN},{audioTime:0},{partIndex:-1},{audioId:'legacy'},{digest:'wrong'}]) {
    assert.equal(normalizeAudioCheckpoint({ ...value, ...change }), null);
  }
  const old = { filePath:'public.md',kind:'markdown',anchor:'A public paragraph.',updatedAt:1 };
  assert.equal(normalizeReadingPosition(old).cachedAudio, undefined);
  assert.deepEqual(normalizeReadingPosition({...old,cachedAudio:value}).cachedAudio, value);
});
test('resume suffix requires a unique sufficiently long anchor', () => {
  assert.deepEqual(uniqueReadingSuffix('Intro. A public paragraph. End.', 'A public paragraph.'), {index:7,text:'A public paragraph. End.'});
  assert.equal(uniqueReadingSuffix('A public paragraph. A public paragraph.', 'A public paragraph.'), null);
  assert.equal(uniqueReadingSuffix('unrelated', 'absent anchor'), null);
  assert.equal(uniqueReadingSuffix('A short label', 'A'), null);
});
