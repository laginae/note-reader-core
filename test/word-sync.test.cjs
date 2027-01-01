'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildWordCues, boundaryTracker, wordIndex, alignSentence } = require('../src/word-sync');
const { Practice, bindPracticeAudio } = require('../src/practice');

const source = 'Go go. Go go.';
const words = [0,3,7,10].map((start,i)=>({start,length:2,time:i+.25}));

test('word cues carry only numeric positions and follow real media time, including reverse seeks', () => {
  const cues = buildWordCues(source,source,words,5);
  assert.equal(cues.length,4);
  assert.ok(cues.every(c=>Object.values(c).every(Number.isFinite)));
  assert.deepEqual([0,.25,1.2,3.5,1.25].map(t=>wordIndex(cues,t)),[-1,0,0,3,1]);
  assert.equal(cues[3].until,5);
  assert.equal(cues[2].start,7);
});

test('missing, reordered, malformed or rewritten speech cannot be assigned guessed timing', () => {
  for (const list of [[], words.slice(1), words.slice(0,-1), [...words].reverse(), [null],
    [words[0],...words], [{start:0,length:5,time:.1},...words.slice(2)],
    ...[{time:NaN},{time:5},{length:0},{start:1},{length:200}].map(bad=>words.map((w,i)=>i===2?{...w,...bad}:w))]) {
    assert.deepEqual(buildWordCues(source,source,list,5),[]);
  }
  assert.deepEqual(buildWordCues('Go do. Go go.',source,words,5),[]);
  assert.equal(boundaryTracker('Go','Travel')({name:'word',charIndex:0,charLength:6}),null);
});

test('pacing changes only punctuation; repeated tokens are mapped by offset across emphasis', () => {
  const cues = buildWordCues('Go\ngo','Go.\n\ngo',[words[0],{start:5,length:2,time:1}],2);
  assert.equal(cues[1].start,3);
  const block = { text:'Go **go**. Go go.', speech:'Gogo.Gogo.', from:10 };
  const map = alignSentence(source,{start:7,end:13},block,0);
  assert.deepEqual(map.range,{from:21,to:27});
  assert.deepEqual(map.wordRange({start:10,end:12}),{from:24,to:26});
  assert.equal(map.wordRange({start:3,end:5}),null);
  for (const text of ['%%go%% Go','<!--Go--> Go','Go $x$','Go | value','Go wrong']) {
    assert.equal(alignSentence('Go',{start:0,end:2},{text, speech:'Go',from:0},0),null);
  }
});

test('mobile uses only native word events; missing lengths require a genuine token start', () => {
  const project = boundaryTracker('Go now.','Go now.',7);
  assert.equal(project({name:'sentence',charIndex:0,charLength:7}),null);
  assert.deepEqual(project({name:'word',charIndex:0,charLength:0}),{word:{start:7,end:9},sentence:{start:7,end:14}});
  assert.equal(project({name:'word',charIndex:1,charLength:0}),null);
  assert.deepEqual(project({name:'word',charIndex:3,charLength:3}).word,{start:10,end:13});
  assert.equal(project({name:'word',charIndex:0,charLength:2}),null);
  assert.equal(project({name:'word',charIndex:5,charLength:9}),null);
});

test('Han character events group natural words without inventing time offsets', () => {
  const text='今天晴天。';
  const list = [0,1,2,3].map(start=>({start,length:1,time:start+.1}));
  const cues = buildWordCues(text,text,list,5);
  assert.equal(text.slice(cues[0].start,cues[0].end),'今天');
  assert.ok(cues.every(c=>list.some(w=>w.time===c.time)));
  const project = boundaryTracker(text,text);
  assert.deepEqual(project({name:'word',charIndex:0,charLength:1}).word,
    project({name:'word',charIndex:1,charLength:1}).word);
});

test('practice holds the old sentence during the gap then reuses word timings on the same audio', async () => {
  const practice=new Practice({mode:'2',gap:'1'});
  const media={currentTime:2.25,duration:5,playbackRate:2,paused:true,pause(){this.paused=true;}};
  const cues=[{start:0,end:7,time:.25,until:2.25},{start:7,end:13,time:2.25,until:5}];
  let starts=0;
  media.currentTime=.25;
  const binding=bindPracticeAudio(practice,media,{cues,current:()=>true,play(){starts++;},update(){},fail:assert.fail});
  try {
    media.currentTime=2.25;media.paused=false;binding.tick();
    assert.equal(binding.heldCue,cues[0]);
    assert.equal(practice.skipGap(),true);
    await Promise.resolve();
    assert.equal(starts,1);
    assert.equal(wordIndex(buildWordCues(source,source,words,5),media.currentTime),0);
    assert.equal(binding.heldCue,null);
  } finally { binding.dispose(); }
});
