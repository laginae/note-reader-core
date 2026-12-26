'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Practice, practiceSentences, bindPracticeAudio } = require('../src/practice');
const turn = () => new Promise(resolve => setImmediate(resolve));

function fixture(mode, gap = 0, cues) {
  const practice = new Practice({ mode, gap });
  const audio = { currentTime:0, duration:6, playbackRate:2, paused:false, pause(){ this.paused = true; } };
  const calls = [];
  const binding = bindPracticeAudio(practice,audio,{ cues, current:()=>true,
    play(){ calls.push(audio.currentTime); audio.paused=false; }, complete(){calls.push('complete');},
    fail:assert.fail, update(){} });
  return { audio, practice, binding, calls };
}

test('off by default, selection cannot be applied to a document', () => {
  for (const mode of [undefined, 'selection', '10', 'forever']) {
    const f = fixture(mode);
    assert.equal(f.practice.mode,'off');
    assert.equal(f.binding.ended(),false);
  }
  assert.deepEqual(practiceSentences('Dr. Green paid 2.50. Ready? 好的。再见！'),
    ['Dr. Green paid 2.50.', 'Ready?', '好的。', '再见！']);
  assert.deepEqual(practiceSentences('One.\nTwo.\nLast line'),['One.', 'Two.', 'Last line']);
});

test('counts include the initial pass and replay exactly the same audio', async () => {
  for (const mode of [2,3,5]) {
    const f = fixture(mode);
    for (let i=1; i<mode; i++) {
      assert.equal(f.practice.pass,i);
      assert.equal(f.binding.ended(),true);
      await turn();
    }
    assert.equal(f.binding.ended(),false);
    assert.deepEqual(f.calls,Array(mode-1).fill(0));
    f.binding.dispose();
  }
});

test('sentence cues, manual seek and safe fallback on invalid times',async () => {
  const cues = [{time:.1,until:1.8},{time:1.8,until:6}];
  const f = fixture('2',0,cues);
  f.audio.currentTime = 1.81;
  f.binding.tick();
  await turn();
  assert.deepEqual(f.calls,[.1]);
  f.audio.currentTime = 1.81;
  f.binding.tick();
  assert.equal(f.practice.pass,1);
  f.binding.ended();
  await turn();
  assert.deepEqual(f.calls,[.1,1.8]);
  f.binding.seek();
  assert.equal(f.practice.pass,1);
  f.binding.dispose();
  assert.equal(fixture('2',0,[cues[0],{time:1,until:5}]).binding.hasCues,false);
});

test('pause holds the gap; switching off releases the queue, disposal never restarts audio', async () => {
  const f = fixture('loop','match');
  f.binding.ended();
  assert.equal(f.practice.delay.remaining,3000);
  f.practice.pause(true);
  assert.ok(f.practice.delay.paused);
  f.practice.pause(false);
  f.practice.configure({mode:'off'});
  await turn();
  assert.deepEqual(f.calls,['complete']);
  const stopped = fixture('loop',1);
  stopped.binding.ended();
  stopped.binding.dispose();
  await turn();
  assert.deepEqual(stopped.calls,[]);
  assert.equal(stopped.practice.waiting,false);
});

test('selection replay checks audio again after the gap and refuses incomplete entries',async () => {
  const practice = new Practice({mode:'selection',gap:0},true);
  let available = true, missed = 0;
  const again = () => practice.repeatSelection(()=>available,()=>missed++,()=>{});
  assert.equal(await again(),true);
  assert.equal(practice.replayingSelection,true);
  const pending = again();
  available = false;
  assert.equal(await pending,false);
  assert.equal(missed,1);
  practice.configure({mode:'off'});
  assert.equal(await again(),false);
});

test('changing position while waiting retires the old timer and restarts only the new target',async () => {
  const f = fixture('loop',2);
  f.binding.ended();
  f.audio.currentTime = 1.5;
  f.binding.seek();
  await turn();
  assert.equal(f.practice.waiting,false);
  assert.deepEqual(f.calls,[1.5]);
  f.binding.dispose();
});
