'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {timedSpeech,routerGranularity,readTimedEnvelope,numericCues}=require('../src/speech-timing');
const event=(text,start,end)=>({text,start,end});
const sample=[event('Go',0,.2),event('go.',.3,.6),event('Wait.',.9,1.3)];

test('catalog is opt-in by exact model, never guessed by vendor',()=>{
  assert.equal(routerGranularity('hexgrad/kokoro-82m','Hi'),'word');
  assert.equal(routerGranularity('elevenlabs/eleven-v4','Hi. 今天'),'character');
  for(const name of ['elevenlabs/other','microsoft/mai-voice-2.1','custom/tts']) assert.equal(routerGranularity(name,'Hi'),null);
});
test('real timing entries project repeated tokens and inserted pauses without retaining their text',()=>{
  const s='Go go. Wait.';
  const r=timedSpeech(s,'Go go.\n Wait.',sample,1.5);
  assert.deepEqual(r.wordCues.map(c=>[c.start,c.time,c.until]),[[0,0,.2],[3,.3,.6],[7,.9,1.3]]);
  assert.deepEqual(r.sentenceCues.map(c=>c.time),[0,.9]);
  assert.doesNotMatch(JSON.stringify(r),/Go|Wait/);
  assert.deepEqual(numericCues(r.wordCues.map(c=>({...c,text:'test'}))),r.wordCues);
  assert.deepEqual(numericCues([{start:0,end:8,time:-1,until:2}]),[]);
});
test('character times join into words without interpolation, including mixed scripts',()=>{
  const text='今天 Hello.';
  const events=Array.from(text,(c,i)=>event(c,i/10,(i+1)/10));
  const r=timedSpeech(text,text,events,1);
  assert.deepEqual(r.wordCues,[{start:0,end:2,time:0,until:.2},{start:3,end:8,time:.3,until:.8}]);
});
test('0ms lexical char events are allowed inside multi-char words with positive final span, not standalone',()=>{
  const text='Hi got 今天.';
  const events=[
    event('H',0,0), event('i',0,.2), event(' ',.2,.3),
    event('g',.3,.4), event('o',.4,.4), event('t',.4,.6), event(' ',.6,.7),
    event('今',.7,.85), event('天',.85,.85), event('.',.85,.9),
  ];
  const r=timedSpeech(text,text,events,1);
  assert.deepEqual(r.wordCues,[
    {start:0,end:2,time:0,until:.2},
    {start:3,end:6,time:.3,until:.6},
    {start:7,end:9,time:.7,until:.85},
  ]);
  assert.deepEqual(numericCues(r.wordCues),r.wordCues);
  assert.deepEqual(numericCues(r.sentenceCues),r.sentenceCues);

  // Standalone 0ms word or all-0ms word must still be rejected.
  assert.equal(timedSpeech('a go.','a go.',[event('a',0,0),event('go.',.2,.5)],1),null);
  assert.equal(timedSpeech('Hi.','Hi.',[event('H',.1,.1),event('i',.1,.1)],1),null);
  assert.equal(timedSpeech('Go go.','Go go.',[event('Go',0,0),event('go.',.2,.5)],1),null);
});
test('sentence matching skips non-lexical divider ranges instead of dropping the chunk',()=>{
  const s='Hello.\n---\nWorld.';
  const events=[event('Hello.',0,.4),event('World.',.6,1)];
  const r=timedSpeech(s,s,events,1.2);
  assert.deepEqual(r.wordCues,[
    {start:0,end:5,time:0,until:.4},
    {start:11,end:16,time:.6,until:1},
  ]);
  assert.deepEqual(r.sentenceCues,[
    {start:0,end:7,time:0,until:.6},
    {start:11,end:17,time:.6,until:1.2},
  ]);
  assert.deepEqual(numericCues(r.sentenceCues),r.sentenceCues);

  const withDividerEvent=timedSpeech(s,s,[event('Hello.',0,.4),event('---',.45,.5),event('World.',.6,1)],1.2);
  assert.deepEqual(withDividerEvent,r);

  const wrapped='---\nHello.\n***';
  const rw=timedSpeech(wrapped,wrapped,[event('Hello.',0,.5)],1);
  assert.deepEqual(rw.sentenceCues,[{start:4,end:11,time:0,until:1}]);

  const zh='第一句。\n……\n第二句。';
  const rzh=timedSpeech(zh,zh,[event('第一句。',0,.5),event('第二句。',.6,1.1)],1.3);
  assert.equal(rzh.sentenceCues.length,2);
  assert.deepEqual(numericCues(rzh.sentenceCues),rzh.sentenceCues);
});
test('skipped, stale, damaged or shifted metadata cannot produce marks',()=>{
  const s='Go go. Wait.';
  for(const events of [[],null,sample.slice(0,2),[...sample].reverse(),[event('Go go',0,.5),sample[2]],
    [event('No',0,.1),...sample.slice(1)],[null], [event('Go',0,NaN),...sample.slice(1)]])
    assert.equal(timedSpeech(s,s,events,1.5),null);
  assert.equal(timedSpeech(s,s,sample,.4),null);
  assert.equal(timedSpeech(s,'Hello go. Wait.',sample,1.5),null);
});
test('inline audio only, no provider URLs or echoed details',()=>{
  const parse=data=>readTimedEnvelope(new TextEncoder().encode(JSON.stringify(data)),'word',x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0)));
  const ok={audio:'AQID',media_type:'audio/mpeg',words:sample};
  assert.deepEqual(parse(ok).events,sample);
  for(const bad of [{url:'https://example.invalid/example'},{error:'private echo'},{audio:'private echo'},{media_type:'text/html'}])
    assert.throws(()=>parse({...ok,...bad}),e=>!e.message.includes('private')&&!e.message.includes('example'));
});
