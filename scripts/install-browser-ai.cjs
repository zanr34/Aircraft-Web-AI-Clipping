// Use the pinned browser distribution. Node image and inference backends are not release dependencies.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const esbuild=require('esbuild');
const out=path.resolve('preview-dist/js/ai-vendor');
const temp=fs.mkdtempSync(path.resolve('node_modules','.aircraft-asr-'));
const integrity='tsTk4zVjImqdqjS8/AOZg2yNLd1z9S5v+7oUPpXaasDRwEDhB+xnglK1k5cad26lL5/ZIaeREgWWy0bs9y9pPA==';
try {
  fs.mkdirSync(out,{recursive:true});
  const npm=process.platform==='win32'?'npm.cmd':'npm';
  execFileSync(npm,['pack','@huggingface/transformers@3.8.1','--ignore-scripts','--silent','--pack-destination',temp]);
  const archive=path.join(temp,'huggingface-transformers-3.8.1.tgz');
  const actual=createHash('sha512').update(fs.readFileSync(archive)).digest('base64');
  if(actual!==integrity)throw Error('Unexpected Transformers.js archive checksum');
  execFileSync('tar',['-xzf',archive,'-C',temp,'package/dist/transformers.web.js','package/LICENSE',
    'package/dist/ort-wasm-simd-threaded.jsep.mjs','package/dist/ort-wasm-simd-threaded.jsep.wasm']);
  const dist=path.join(temp,'package','dist');
  esbuild.buildSync({entryPoints:[path.join(dist,'transformers.web.js')],outfile:path.join(out,'transformers.bundle.mjs'),
    bundle:true,platform:'browser',format:'esm',target:'es2022',minify:true,legalComments:'eof',logLevel:'warning'});
  for(const folder of [dist,path.resolve('node_modules/onnxruntime-web/dist')]){
    for(const name of fs.readdirSync(folder)){
      if(/^ort-.*\.(wasm|mjs)$/.test(name)&&!fs.existsSync(path.join(out,name))){
        fs.copyFileSync(path.join(folder,name),path.join(out,name));
      }
    }
  }
  fs.copyFileSync(path.join(temp,'package','LICENSE'),path.join(out,'transformers-LICENSE'));
  for(const pkg of ['onnxruntime-web','onnxruntime-common','@huggingface/jinja']){
    for(const name of ['LICENSE','LICENSE.txt','ThirdPartyNotices.txt']){
      const source=path.resolve('node_modules',pkg,name);
      if(fs.existsSync(source))fs.copyFileSync(source,path.join(out,path.basename(pkg)+'-'+name));
    }
  }
  console.log('Verified Transformers.js browser archive and bundled local ONNX runtime.');
} finally {
  fs.rmSync(temp,{recursive:true,force:true});
}
