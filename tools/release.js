// Run before every upload: node tools/release.js
// Stamps sw.js with a fingerprint of the game files, so devices fetch the new version.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const swPath = path.join(root, 'sw.js');
const sw = fs.readFileSync(swPath, 'utf8');
const files = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => (m[1] === './' ? 'index.html' : m[1]));
const hash = crypto.createHash('sha256');
hash.update(sw.replace(/const VERSION = '[^']*'/, ''));
for (const f of files) hash.update(fs.readFileSync(path.join(root, f)));
const version = hash.digest('hex').slice(0, 10);
fs.writeFileSync(swPath, sw.replace(/const VERSION = '[^']*'/, `const VERSION = '${version}'`));
console.log('version', version);
