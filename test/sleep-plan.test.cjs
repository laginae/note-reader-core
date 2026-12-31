'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createSleepPlan, sleepTiming, beyondTarget } = require('../src/sleep-plan');

test('elapsed time drives minute presets independently of the audio clock or speed', () => {
  const frame = { id: 7, audio: { currentTime: 5, playbackRate: 2.75, paused: true } };
  assert.equal(createSleepPlan(null, 15, 1000), null);
  assert.equal(createSleepPlan(frame, 0, 1000), null);
  const plan = Object.freeze(createSleepPlan(frame, 15, 1000));
  assert.deepEqual(sleepTiming(frame, plan, false, 898500), { left: 2500, fade: 5000 });
  assert.equal(sleepTiming(frame, plan, false, 901100).left, -100);
});

test('new PDF pages resolve a pending chapter without mutating the prior plan', () => {
  const timeline = { chunks: ['Alpha.'], chunkPageNumbers: [1],
    pdfOutline: { pages: [{ number: 1, text: 'Alpha.' }], entries: [{ page: 2, offset: 0 }] } };
  const frame = { id: 4, timeline, index: 0, part: 0, audio: { duration: 8, currentTime: 6, playbackRate: 2 } };
  const plan = createSleepPlan(frame, 'chapter', 0);
  Object.freeze(plan.target);
  assert.equal(sleepTiming(frame, plan, false, 0).left, Infinity);
  timeline.chunks.push('Beta.');
  timeline.chunkPageNumbers.push(2);
  const result = sleepTiming(frame, plan, false, 1000);
  assert.equal(plan.target.pending.page, 2);
  assert.deepEqual(result, { target: { index: 0, offset: 6 }, left: 1000, fade: 1000 });
  assert.equal(beyondTarget(frame, result.target, 1, 0), true);
});
