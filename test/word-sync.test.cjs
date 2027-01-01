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

test('only a verified mask permits inline comments; hidden offsets never get word marks', () => {
  const { markdownStructure } = require('../src/markdown-syntax');
  const { sectionOffset } = require('../src/word-sync');
  for (const comment of ['%% demo %%','<!-- demo -->']) {
    const text = 'Go '+comment+' home.';
    const {masked,comments} = markdownStructure(text);
    assert.equal(comments.length,1);
    assert.equal(masked.length,text.length);
    const block = {text,maskedText:masked,from:12,speech:'Gohome.'};
    const sync = alignSentence('Go home.',{start:0,end:8},block,0);
    const home = 12 + text.indexOf('home.');
    assert.deepEqual(sync.ranges,[{from:12,to:14},{from:home,to:home+5}]);
    assert.deepEqual(sync.wordRange({start:3,end:7}),{from:home,to:home+4});
    assert.equal(sync.wordRange({start:0,end:7}),null);
  }
  assert.equal(sectionOffset('Go. Go.','Go.Go.',0,'Go.'),0);
  assert.equal(sectionOffset('Go. Go.','Go.Go.',4,'Go.'),3);
  assert.equal(sectionOffset('Go. Stop.','Go.Go.',0,'Go.'),undefined);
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

test('Han segmentation disagreement never expands backwards or drops cues', () => {
  const text = '研究生命。';
  const sapi = [{ start: 0, length: 3, time: 0.1 }, { start: 3, length: 1, time: 0.5 }];
  const cues = buildWordCues(text, text, sapi, 2);
  assert.deepEqual(cues, [
    { start: 0, end: 3, time: 0.1, until: 0.5 },
    { start: 3, end: 4, time: 0.5, until: 2 },
  ]);
  assert.deepEqual(cues.map(c => text.slice(c.start, c.end)), ['研究生', '命']);

  const project = boundaryTracker(text, text);
  assert.deepEqual(project({ name: 'word', charIndex: 0, charLength: 3 }).word, { start: 0, end: 3 });
  assert.deepEqual(project({ name: 'word', charIndex: 3, charLength: 1 }).word, { start: 3, end: 4 });

  const splitCross = [
    { start: 0, length: 1, time: 0.1 },
    { start: 1, length: 2, time: 0.4 },
    { start: 3, length: 1, time: 0.8 },
  ];
  const crossed = buildWordCues(text, text, splitCross, 2);
  assert.deepEqual(crossed, [
    { start: 0, end: 1, time: 0.1, until: 0.4 },
    { start: 1, end: 3, time: 0.4, until: 0.8 },
    { start: 3, end: 4, time: 0.8, until: 2 },
  ]);
});

test('WebKit UINT32_MAX or overflow charLength falls back to token lookup at genuine starts', () => {
  const text = 'Go now. 今天。';
  const project = boundaryTracker(text, text, 5);
  assert.deepEqual(project({ name: 'word', charIndex: 0, charLength: 4294967295 }), {
    word: { start: 5, end: 7 },
    sentence: { start: 5, end: 13 },
  });
  assert.equal(project({ name: 'word', charIndex: 1, charLength: 4294967295 }), null);
  assert.deepEqual(project({ name: 'word', charIndex: 3, charLength: 99 }).word, { start: 8, end: 11 });
  assert.equal(project({ name: 'word', charIndex: 4, charLength: 4294967295 }), null);
  assert.deepEqual(project({ name: 'word', charIndex: 8, charLength: 4294967295 }), {
    word: { start: 13, end: 15 },
    sentence: { start: 13, end: 16 },
  });
  assert.equal(project({ name: 'word', charIndex: 9, charLength: 4294967295 }), null);
  for (const badLength of [-1, 1.5, NaN, Infinity]) {
    assert.equal(boundaryTracker('Go now.', 'Go now.')({ name: 'word', charIndex: 0, charLength: badLength }), null);
  }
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
