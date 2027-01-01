'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { isLocalAddress, unsafeVoiceId, escapeXml } = require('../src/speech-safety');
const { normalizeReadingPositions } = require('../src/reading-position');
const { synthesisKey } = require('../src/synthesis-key');

test('cloud speech excludes device/private destinations, invalid voice IDs and XML control characters', () => {
  for (const host of ['127.0.0.1','localhost','[::1]','169.254.0.1','192.168.1.2','[fd00::1]','::ffff:127.0.0.1']) assert.ok(isLocalAddress(host));
  assert.equal(isLocalAddress('api.example.org'),false);
  assert.equal(unsafeVoiceId('voice-1'),false);
  for (const id of ['.', '..', 'invalid/id', '']) assert.ok(unsafeVoiceId(id));
  assert.equal(escapeXml('A\fB\t<一> & 𝑥'), 'A B\t&lt;一&gt; &amp; 𝑥');
});
test('only selected parameters affect the cache; HTML stays HTML across normalization',()=>{
  const active={id:'a',model:'model',provider:'elevenlabs',voice:'test',secretName:'alias'};
  const s={speechEngine:'byok-tts',byokActiveProfileId:'a',byokProfiles:[active]};
  const key = synthesisKey('sample',s);
  assert.deepEqual(key,synthesisKey('sample',{...s,byokProfiles:[{...active,secretName:'changed'},{id:'b'}]}));
  assert.equal(normalizeReadingPositions({'test.html':{kind:'html',anchor:'Sample text.'}})['test.html'].kind,'html');
  for (const base of [
    { speechEngine: 'openrouter-tts', openRouterModel: 'elevenlabs/eleven-v4', openRouterVoice: 'v', speed: 1 },
    { speechEngine: 'openrouter', openRouterModel: 'elevenlabs/eleven-v4', openRouterVoice: 'v', speed: 1 },
    { speechEngine: 'azure-speech', azureVoice: 'v', azureRegion: 'r', speed: 1 },
    { speechEngine: 'azure', azureSpeechVoice: 'v', azureSpeechRegion: 'r', speed: 1 },
    { speechEngine: 'mimo-tts', mimoVoice: 'v', speed: 1 },
    s,
  ]) {
    assert.deepEqual(
      synthesisKey('sample', { ...base, readingHighlight: 'segment', highlightDetail: 'segment' }),
      synthesisKey('sample', { ...base, readingHighlight: 'dual', highlightDetail: 'word' }),
    );
  }
});
