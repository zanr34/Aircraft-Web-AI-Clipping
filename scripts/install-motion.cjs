const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'node_modules', 'gsap', 'dist');
const dest = path.join(root, 'js', 'vendor');
fs.mkdirSync(dest, {recursive:true});
for (const name of ['gsap.min.js', 'ScrollTrigger.min.js']) {
  fs.copyFileSync(path.join(source, name), path.join(dest, name));
}
fs.copyFileSync(path.join(root, 'node_modules', 'three', 'build', 'three.min.js'), path.join(dest, 'three.min.js'));
fs.copyFileSync(path.join(root, 'node_modules', 'vanta', 'dist', 'vanta.net.min.js'), path.join(dest, 'vanta.net.min.js'));
console.log('GSAP, ScrollTrigger, Three.js and Vanta NET installed locally.');

// Loaded on demand when a browser records a WebM clip.
fs.copyFileSync(path.join(root,'node_modules','ts-ebml','dist','EBML.min.js'),path.join(dest,'EBML.min.js'));
