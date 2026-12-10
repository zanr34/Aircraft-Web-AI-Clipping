// Public model files only; all inference happens inside this browser worker.
let pipelineInstance;
self.onmessage=async({data})=>{
 try{
  const {pipeline,env}=await import('./ai-vendor/transformers.bundle.mjs');
  env.allowLocalModels=false;
  env.allowRemoteModels=true;
  env.remoteHost='https://huggingface.co/';
  env.useBrowserCache=true;
  env.backends.onnx.wasm.numThreads=1;
  env.backends.onnx.wasm.proxy=false;
  env.backends.onnx.wasm.wasmPaths=new URL('./ai-vendor/',self.location.href).href;
  if(!pipelineInstance)pipelineInstance=await pipeline('automatic-speech-recognition','onnx-community/whisper-tiny',{device:'wasm',dtype:'q8',progress_callback:p=>self.postMessage({type:'progress',message:p.status==='progress'?'Unduh model: '+Math.round(p.progress||0)+'%':'Menyiapkan model: '+p.status})});
  const result=await pipelineInstance(new Float32Array(data.audio),{language:data.language,task:'transcribe',return_timestamps:true,chunk_length_s:30,stride_length_s:0,do_sample:false});
  self.postMessage({type:'result',result});
 }catch(e){self.postMessage({type:'error',message:String(e?.message||e)});}
};