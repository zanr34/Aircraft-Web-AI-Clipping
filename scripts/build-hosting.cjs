// Shared Linux static build for GitHub Pages, Vercel and Netlify.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');process.chdir(root);
const run=(bin,args)=>execFileSync(bin,args,{stdio:'inherit',timeout:480000});
const npm=process.platform==='win32'?'npm.cmd':'npm';
const dependencies=['@huggingface/transformers@3.8.1','esbuild@0.25.12','@ffmpeg/core@0.12.10'];
run(npm,['install','--no-save','--ignore-scripts','--no-audit','--no-fund','--no-package-lock',...dependencies]);
for(const script of ['install-motion.cjs','build-preview.cjs','install-browser-ai.cjs'])run(process.execPath,['scripts/'+script]);
run(process.execPath,['tests/browser-intelligence.cjs']);
run(process.execPath,['--check','js/browser-studio.js']);
const out=path.join(root,'preview-dist');
fs.mkdirSync(path.join(out,'media'),{recursive:true});
for(const ext of ['mp4','webm']){
  fs.copyFileSync(path.join(root,'assets','demo','orbit.'+ext),path.join(out,'media','demo.'+ext));
}
fs.cpSync(path.join(root,'node_modules','@ffmpeg','core','dist','esm'),path.join(out,'js','export-vendor'),{recursive:true});
fs.cpSync(path.join(root,'assets','export-license'),path.join(out,'js','export-vendor'),{recursive:true});
let total=0,max=0,maxFile='';
function verify(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,e.name);if(e.isDirectory())verify(file);else{const n=fs.statSync(file).size;total+=n;if(n>max){max=n;maxFile=path.relative(out,file);}if(n>100*1024*1024)throw Error('Static file exceeds 100 MiB: '+file);}}}
verify(out);
for(const name of ['index.html','browser-studio.html','media/demo.webm','js/ai-vendor/transformers.bundle.mjs','version.json'])if(!fs.statSync(path.join(out,name)).size)throw Error('Missing release asset: '+name);
console.log('Static release ready:',Math.round(total/1024/1024)+' MiB total; largest:',maxFile,Math.round(max/1024/1024)+' MiB.');
