'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Practice, practiceSentences, bindPracticeAudio, sentenceRanges, splitTextForSpeechChunks,
  createIncrementalSpeechChunker, splitOpeningAudioParts } = require('..');

test('terms stay atomic and whole words move to the next part',()=>{
  const {fitSpeechParts}=require('../src/pronunciation');
  const prefs={speechTermsEnabled:true,speechTerms:'AI = artificial intelligence'};
  const parts=fitSpeechParts('AI makes things easy.',prefs,27);
  assert.deepEqual(parts.map(p=>p.text),['artificial intelligence ','makes things easy.']);
  assert.equal(parts.map(p=>p.source).join(''),'AI makes things easy.');
  assert.throws(()=>fitSpeechParts('AI',prefs,12),/speech limit/);
});

const leads = ['Read the value of x.', 'Mix A with B.', 'Heat to 25 °C.', 'Listen to Dr. Lee.',
  'Fig. 2 shows a curve.', 'See Eq. (1).', 'A. Lee ran 2.5 km.', 'J. K. Park left.', 'See Sec. 3.',
  'The sample is 1.25.', 'This is a test!', 'He said “Yes.”', 'All ready?', 'Look at Figs. 2 and 3.',
  'We met at 3 p.m.', 'Wait for Mr. Lee.', '请看图 2。', '温度为 1.5 度。', '“读完了！”', '取值为 x.'];
for (const fallback of [false,true]) test('consistent practice and source ranges: fallback=' + fallback, () => {
  const segmenter = Intl.Segmenter;
  try {
    if (fallback) Intl.Segmenter = undefined;
    for (const first of leads) for (const second of ['Then compare the results.', '再读一遍。']) {
      const input = first+' '+second;
      assert.deepEqual(practiceSentences(input),[first,second],input);
      assert.deepEqual(sentenceRanges(input).map(r=>input.slice(r.start,r.end).trim()),[first,second],input);
    }
    assert.equal(splitOpeningAudioParts('Read the value of x. Then listen again.',true)[0],'Read the value of x.');
    assert.deepEqual(practiceSentences('Same.\nSame.'),['Same.','Same.']);
  } finally { Intl.Segmenter = segmenter; }
});

test('independent UTF-8 encoding at small and hard limits, including streamed pages', () => {
  for(const cap of [1,2,50,200]) {
    const s='字'.repeat(cap-1)+String.fromCodePoint(0x20000)+'甲。';
    const c=createIncrementalSpeechChunker([cap]);
    for(const list of [splitTextForSpeechChunks(s,[cap]), [...c.push(s),...c.finish()]]) {
      assert.equal(list.map(p=>Buffer.from(p).toString()).join(''),s);
      assert.ok(list.every(p=>p.length<=Math.max(2,cap)));
    }
  }
});

test('gap owns original cue, may skip unless paused; leaving a replay keeps a cache-only guard',async()=>{
  const p=new Practice({mode:2,gap:2},true);
  const a={currentTime:0,duration:4,pause(){}};
  const cues=[{time:0,until:2},{time:2,until:4}];
  const b=bindPracticeAudio(p,a,{cues,current:()=>true,update(){},complete(){},play(){},fail:assert.fail});
  a.currentTime=2; b.tick();
  assert.equal(b.heldCue,cues[0]);
  p.pause(true); assert.equal(p.skipGap(),false);
  p.pause(false); assert.equal(p.skipGap(),true);
  await Promise.resolve();
  assert.equal(a.currentTime,0);
  assert.equal(b.heldCue,null);
  b.dispose();
  p.configure({mode:'selection',gap:0});
  await p.repeatSelection(()=>true,assert.fail,()=>{});
  p.configure({mode:'off'});
  assert.equal(p.selectionPass,1);
  assert.equal(p.replayingSelection,false);
  assert.equal(p.cacheOnly,true);
});
