'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Used by local cross-repository builds only. Never let a stale npm copy
// silently override the source that just passed the core tests.
function checkLocalCore(hostRoot) {
  if (process.env.GITHUB_ACTIONS === 'true') {
    throw Error('Local core dependency: pin the published core commit in package.json and rebuild the lockfile before release.');
  }
  const root = path.resolve(__dirname, '..');
  const installed = path.join(hostRoot,'node_modules','@laginae','note-reader-core');
  const read = (base, file) => fs.readFileSync(path.join(base,file),'utf8').replace(/\r\n/g,'\n');
  for (const file of ['package.json','index.js', ...fs.readdirSync(path.join(root,'src')).filter(f=>f.endsWith('.js')).map(f=>'src/'+f)]) {
    if (!fs.existsSync(path.join(installed,file)) || read(root,file)!==read(installed,file)) {
      throw Error('Local core copy is out of date: ' + file + '. Run npm install --install-links --ignore-scripts ../note-reader-core');
    }
  }
}

module.exports = { checkLocalCore };
