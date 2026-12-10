// Bundle bare ESM dependencies for static Pages; keep ORT binaries beside the bundle.
const fs=require('node:fs'),path=require('node:path'),esbuild=require('esbuild');
const src=path.resolve('node_modules/@huggingface/transformers/dist'),out=path.resolve('preview-dist/js/ai-vendor');
fs.mkdirSync(out,{recursive:true});
const entry=path.join(src,'transformers.web.js');
esbuild.buildSync({entryPoints:[entry],outfile:path.join(out,'transformers.bundle.mjs'),bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,legalComments:'eof',logLevel:'warning'});
for(const folder of [src,path.resolve('node_modules/onnxruntime-web/dist')]){
 if(!fs.existsSync(folder))continue;
 for(const name of fs.readdirSync(folder)){
  if(name.startsWith('ort-')&&(name.endsWith('.wasm')||name.endsWith('.mjs'))&&!fs.existsSync(path.join(out,name)))fs.copyFileSync(path.join(folder,name),path.join(out,name));
 }
}
if(!fs.readdirSync(out).some(n=>n.endsWith('.wasm')))throw Error('Missing ONNX WASM runtime');
for(const [pkg,name] of [['@huggingface/transformers','transformers'],['onnxruntime-web','onnxruntime-web'],['onnxruntime-common','onnxruntime-common'],['@huggingface/jinja','jinja']]){
 const root=path.resolve('node_modules',pkg);
 for(const file of ['LICENSE','LICENSE.txt','ThirdPartyNotices.txt'])if(fs.existsSync(path.join(root,file)))fs.copyFileSync(path.join(root,file),path.join(out,name+'-'+file));
}
console.log('Bundled browser runtime with local WASM assets.');
