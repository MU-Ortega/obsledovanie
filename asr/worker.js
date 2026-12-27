/* Распознавание речи в отдельном потоке. Чтобы добавить модель другого типа,
   добавьте движок в ENGINES и запись в models.json. Само приложение менять не нужно. */
var RUN=null;
function toks(b){return new TextDecoder().decode(b).split('\n').filter(Boolean).map(function(l){return l.slice(0,l.lastIndexOf(' '))})}

/* мел-спектрограмма для GigaAM: окно 20 мс, шаг 10 мс, 64 полосы */
var N=320,H=160,NM=64,K=N/2+1,ct,st,fb;
function melInit(){
  var i,j,k,h=[];for(i=0;i<N;i++)h.push(.5-.5*Math.cos(2*Math.PI*i/N));ct=new Float32Array(K*N);st=new Float32Array(K*N);
  for(k=0;k<K;k++)for(i=0;i<N;i++){ct[k*N+i]=Math.cos(2*Math.PI*k*i/N)*h[i];st[k*N+i]=Math.sin(2*Math.PI*k*i/N)*h[i]}
  var m=function(f){return 2595*Math.log10(1+f/700)},im=function(x){return 700*(Math.pow(10,x/2595)-1)},p=[];for(i=0;i<NM+2;i++)p.push(im(m(8000)*i/(NM+1)));
  fb=[];for(j=0;j<NM;j++){var r=new Float32Array(K);for(k=0;k<K;k++){var f=k*8000/(K-1);r[k]=Math.max(0,Math.min((f-p[j])/(p[j+1]-p[j]),(p[j+2]-f)/(p[j+2]-p[j+1])))}fb.push(r)}
}
function mel(x){
  var T=1+Math.floor((x.length-N)/H),o=new Float32Array(NM*T),p=new Float32Array(K);
  for(var t=0;t<T;t++){var b=t*H;for(var k=0;k<K;k++){var a=0,c=0,z=k*N;for(var n=0;n<N;n++){var v=x[b+n];a+=v*ct[z+n];c+=v*st[z+n]}p[k]=a*a+c*c}
    for(var j=0;j<NM;j++){var s=0,f=fb[j];for(k=0;k<K;k++)s+=p[k]*f[k];o[j*T+t]=Math.log(Math.min(1e9,Math.max(1e-9,s)))}}
  return[o,T]
}
var ENGINES={
  'gigaam-rnnt':async function(get){
    var o={executionProviders:['wasm']};melInit();
    var E=await ort.InferenceSession.create(await get('encoder'),o),D=await ort.InferenceSession.create(await get('decoder'),o),J=await ort.InferenceSession.create(await get('joiner'),o),tk=toks(await get('tokens')),BL=tk.length-1;
    function F(d,s){return new ort.Tensor('float32',d,s)}
    function step(t,h,c){return D.run({x:new ort.Tensor('int32',Int32Array.of(t),[1,1]),'unused_x_len.1':new ort.Tensor('int32',Int32Array.of(1),[1]),'h.1':h,'c.1':c})}
    return async function(x){
      var m=mel(x),e=(await E.run({audio_signal:F(m[0],[1,NM,m[1]]),length:new ort.Tensor('int64',BigInt64Array.of(BigInt(m[1])),[1])})).encoded,C=e.dims[1],n=e.dims[2],s='';
      var d=await step(BL,F(new Float32Array(320),[1,1,320]),F(new Float32Array(320),[1,1,320]));
      for(var t=0;t<n;t++){var q=new Float32Array(C);for(var i=0;i<C;i++)q[i]=e.data[i*n+t];var enc=F(q,[1,C,1]);
        for(var k=0;k<10;k++){var l=(await J.run({enc:enc,dec:d.dec})).joint.data,b=0;for(var v=1;v<l.length;v++)if(l[v]>l[b])b=v;if(b===BL)break;s+=tk[b];d=await step(b,d.h,d.c)}}
      return s.replace(/▁/g,' ').replace(/ +/g,' ').trim()
    }
  }
};
/* длинная запись режется на куски до 24 с в самых тихих местах */
function cut(x){
  var R=16000,out=[],a=0,w=4800;
  while(x.length-a>24*R){var best=1e9,at=a+24*R-w;for(var p=a+12*R;p<a+24*R-w;p+=800){var s=0;for(var i=0;i<w;i+=4)s+=x[p+i]*x[p+i];if(s<best){best=s;at=p}}
    out.push(x.subarray(a,at+w/2));a=at+w/2}
  out.push(x.subarray(a));return out
}
onmessage=async function(ev){
  var m=ev.data;
  try{
    if(m.cmd==='load'){
      importScripts(m.base+'ort/ort.wasm.min.js');ort.env.wasm.numThreads=m.threads;ort.env.wasm.wasmPaths=m.base+'ort/';
      var c=await caches.open(m.cache),mk=ENGINES[m.model.engine];if(!mk)throw new Error('engine '+m.model.engine);
      RUN=await mk(async function(k){
        var fs=m.model.files[k],n=fs.reduce(function(s,f){return s+f[1]},0),u=new Uint8Array(n),p=0;
        for(var i=0;i<fs.length;i++){var r=await c.match(m.base+fs[i][0]);if(!r)throw new Error('no '+fs[i][0]);var b=new Uint8Array(await r.arrayBuffer());u.set(b,p);p+=b.length}
        return u});
      postMessage({ok:1})
    }else{
      var t=[],P=m.pcm.length<3200?[]:cut(m.pcm);for(var i=0;i<P.length;i++){if(P[i].length<1600)continue;var s=await RUN(P[i]);if(s)t.push(s)}
      postMessage({text:t.join(' ')})
    }
  }catch(e){postMessage({err:String(e&&e.message||e)})}
};
