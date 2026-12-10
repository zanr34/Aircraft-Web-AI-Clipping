const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'node_modules', 'gsap', 'dist');
const dest = path.join(root, 'js', 'vendor');
fs.mkdirSync(dest, {recursive:true});
for (const name of ['gsap.min.js', 'ScrollTrigger.min.js']) {
  fs.copyFileSync(path.join(source, name), path.join(dest, name));
}
console.log('GSAP and ScrollTrigger installed locally.');
