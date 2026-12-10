// Install only static browser runtime assets, leaving Python deployment untouched.
const fs=require('node:fs'),path=require('node:path');
const src=path.resolve('node_modules/@huggingface/transformers/dist'),out=path.resolve('preview-dist/js/ai-vendor');
fs.mkdirSync(out,{recursive:true});
for(const name of fs.readdirSync(src)){if(name==='transformers.web.min.js'||name.endsWith('.wasm')||name.endsWith('.mjs')&&name.startsWith('ort-'))fs.copyFileSync(path.join(src,name),path.join(out,name));}
if(!fs.existsSync(path.join(out,'transformers.web.min.js'))||!fs.readdirSync(out).some(n=>n.endsWith('.wasm')))throw Error('Missing browser runtime');
const license=path.resolve('node_modules/@huggingface/transformers/LICENSE');if(fs.existsSync(license))fs.copyFileSync(license,path.join(out,'LICENSE'));
