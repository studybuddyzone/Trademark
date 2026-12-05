/* ===== PDF AUTOMATION PRO — frontend module ===== */
(function(){
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const ls={get:(k,d)=>{try{return localStorage.getItem(k)??d}catch(e){return d}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=b=>b==null?'—':b<1024?b+' B':b<1048576?(b/1024).toFixed(1)+' KB':(b/1048576).toFixed(1)+' MB';
const icons=()=>window.lucide&&lucide.createIcons();
/* >>> Backend ki API_KEY (Render pe jo API_KEY set hai) SIRF EK BAAR yahan paste karo. Phir Settings me kuch daalna nahi padega. <<< */
const DEFAULT_API_KEY='';
const C={key:ls.get('pap_key','')||DEFAULT_API_KEY,api:ls.get('pap_api','https://pdf-automation-pro-api.onrender.com'),mode:ls.get('pap_mode','live'),poll:+ls.get('pap_poll',1500),gkey:ls.get('pap_gkey',''),src:ls.get('pap_src','both')};
const S={cur:0,id:null,state:'idle',st:{disc:0,scan:0,pdfs:0,dup:0},pdfs:[],sel:new Set(),filter:'all',log:[],jobs:[],dled:0,fail:0,bytes:0,t:null,online:false};
const toast=m=>{const t=document.createElement('div');t.className='pap-toast';t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),3500)};
const logp=(m,l)=>{S.log.push({t:new Date().toLocaleTimeString(),m,l});if(S.log.length>500)S.log.shift();drawLog()};

/* ---- LIVE engine: real FastAPI calls only. No fake responses. ---- */
const base=()=>C.api.replace(/\/$/,'');
const hdrs=()=>({'Content-Type':'application/json',...(C.key?{'X-API-Key':C.key}:{})});
async function call(path,opt={}){const r=await fetch(base()+path,{...opt,headers:hdrs()});
 if(!r.ok){let d='';try{d=(await r.json()).detail||''}catch(e){}throw new Error('HTTP '+r.status+(d?': '+d:''))}return r.json()}
const post=(p,b)=>call(p,{method:'POST',body:JSON.stringify(b||{})});
const Live={
 start:o=>post('/api/scan/start',o),                       // -> {scan_id}
 status:id=>call(`/api/scan/${id}/status?since=${S.cur}`),                // -> {state,pages_discovered,pages_scanned,pdfs_found,duplicates,log:[{t,level,msg}]}
 ctl:(id,a)=>post(`/api/scan/${id}/${a}`),                 // pause|resume|cancel
 results:id=>call(`/api/scan/${id}/results`),              // -> {pdfs:[{id,filename,url,source_url,size,pages,status}]}
 job:(zip,ids)=>post(zip?'/api/download/zip':'/api/download/selected',{scan_id:S.id,pdf_ids:ids}), // -> {job_id}
 check:ids=>post('/api/download/check',{scan_id:S.id,pdf_ids:ids}),
 jstatus:j=>call(`/api/download/${j}/status`),             // -> {state,progress,downloaded,failed,bytes,filename,error}
 blob:async u=>{const r=await fetch(base()+u,{headers:hdrs()});if(!r.ok)throw new Error('HTTP '+r.status);return r},
 jfile:j=>`/api/download/${j}/file`
};
/* ---- DEMO engine: clearly separate, local sample data only ---- */
const Demo={t:null,n:0,sc:{},
 start:async o=>{Demo.n=0;Demo.sc={state:'running',pages_discovered:1,pages_scanned:0,pdfs_found:0,duplicates:0,log:[{level:'info',msg:'[DEMO] simulated scan of '+o.url}],max:o.max_pages,pdfs:[]};return{scan_id:'demo-'+Date.now()}},
 tick(){const s=Demo.sc;if(s.state!=='running')return;s.pages_scanned++;s.pages_discovered=Math.min(s.max,s.pages_discovered+2);
  if(s.pages_scanned%2===0&&s.pdfs.length<12){const i=s.pdfs.length+1,d=i%5===0,f=i%7===0;s.pdfs.push({id:'d'+i,filename:'demo-notes-'+i+'.pdf',url:'https://demo.invalid/files/demo-notes-'+i+'.pdf',source_url:'https://demo.invalid/page-'+s.pages_scanned,size:120000*i,pages:4+i,status:f?'failed':d?'duplicate':i%3===0?'scanned':'downloadable'});s.pdfs_found=s.pdfs.length;s.duplicates=s.pdfs.filter(p=>p.status==='duplicate').length;s.log.push({level:'info',msg:'[DEMO] found demo-notes-'+i+'.pdf'})}
  if(s.pages_scanned>=Math.min(s.max,20)){s.state='done';s.log.push({level:'info',msg:'[DEMO] scan complete'})}},
 status:async()=>{Demo.tick();const s=Demo.sc;return{...s,log:s.log.splice(0)}},
 ctl:async(id,a)=>{Demo.sc.state=a==='pause'?'paused':a==='resume'?'running':'cancelled'},
 results:async()=>({pdfs:Demo.sc.pdfs}),
 job:async()=>{throw new Error('Demo mode produces no real files. Switch to Live mode in Settings.')}};
const E=()=>C.mode==='demo'?Demo:Live;

/* ---- rendering ---- */
function drawLog(){$$('.pap-log').forEach(b=>{b.innerHTML=S.log.map(l=>`<div class="${l.l==='warn'?'w':l.l==='error'?'e':''}">[${esc(l.t)}] ${esc(l.m)}</div>`).join('');b.scrollTop=b.scrollHeight})}
function stats(){const set=(k,v)=>$$(`[data-k=${k}]`).forEach(e=>e.textContent=v);
 set('disc',S.st.disc);set('scan',S.st.scan);set('pdfs',S.st.pdfs);set('dup',S.st.dup);set('dled',S.dled);set('fail',S.fail);set('size',fmt(S.bytes));set('state',S.state);
 const p=S.st.disc?Math.min(100,Math.round(S.st.scan/S.st.disc*100)):0;$$('i[data-k=bar]').forEach(e=>e.style.width=(S.state==='done'?100:p)+'%')}
const FL=['all','downloadable','scanned','failed','duplicate'];
function rows(){const list=S.pdfs.filter(p=>S.filter==='all'||p.status===S.filter);
 $('#pap-filters').innerHTML=FL.map(f=>`<button class="pap-chip ${f===S.filter?'on':''}" data-f="${f}">${f==='all'?'All PDFs':f[0].toUpperCase()+f.slice(1)+(f==='duplicate'?'s':f==='failed'?' PDFs':' PDFs')}</button>`).join('');
 $('#pap-rows').innerHTML=list.length?list.map(p=>`<tr><td><input type="checkbox" data-id="${esc(p.id)}" ${S.sel.has(p.id)?'checked':''}></td><td title="${esc(p.filename)}">${esc(p.filename)}</td><td title="${esc(p.source_url)}">${esc(p.source_url)}</td><td title="${esc(p.url)}">${esc(p.url)}</td><td>${fmt(p.size)}</td><td>${p.pages??'—'}</td><td><span class="pap-b ${esc(p.status)}">${esc(p.status)}</span></td><td><button class="pap-btn" data-pv="${esc(p.id)}">Preview</button> <button class="pap-btn" data-dl="${esc(p.id)}">Download</button></td></tr>`).join(''):'<tr><td colspan="8" class="pap-note">No PDFs to show. Run a scan first.</td></tr>';
 $('#pap-selcnt').textContent=S.sel.size?S.sel.size+' selected':'';icons()}
function jobs(){const el=$('#pap-jobs');if(!S.jobs.length)return;el.innerHTML=S.jobs.map(j=>`<div style="margin-bottom:12px">${esc(j.label)} — <b>${esc(j.state)}</b>${j.error?' — '+esc(j.error):''}<div class="pap-bar"><i style="width:${j.progress||0}%"></i></div></div>`).join('')}
function hist(){let h=[];try{h=JSON.parse(ls.get('pap_hist','[]'))}catch(e){}
 $('#pap-hist').innerHTML=h.length?h.map(x=>`<div style="padding:8px 0;border-bottom:1px solid var(--bd)">${esc(x.date)} — ${esc(x.url)} — ${esc(x.state)} — ${x.pdfs} PDFs ${x.live?`<button class="pap-btn" data-hid="${esc(x.id)}">Load results</button>`:'(demo)'}</div>`).join(''):'No scans yet.'}
function conn(){const d=$('#pap-dot'),c=$('#pap-conn');$('#pap-demo').style.display=C.mode==='demo'?'block':'none';
 if(C.mode==='demo'){d.className='pap-dot';c.textContent='Demo mode';return}
 d.className='pap-dot '+(S.online?'ok':'er');c.textContent=S.online?'Backend connected':'Backend unreachable ('+C.api+')'}
async function ping(){if(C.mode==='demo'){conn();return}
 try{const r=await fetch(base()+'/api/health'),h=r.ok?await r.json():{};S.online=r.ok;S.authReq=!!h.auth_required}catch(e){S.online=false}conn()}


/* ---- Discovery source UI (injected) ---- */
(function(){
 const url=$('#pap-url');if(url&&!$('#pap-src')){
  const w=document.createElement('div');w.className='pap-row';w.style.margin='0 0 12px';
  w.innerHTML='<label class="pap-lbl">Discovery source<select id="pap-src"><option value="both">Google + poori website crawl (sabse zyada PDF)</option><option value="google">Sirf Google Search</option><option value="crawler">Sirf website crawl</option></select></label>';
  url.closest('.pap-row').after(w);
  $('#pap-src').value=C.src;$('#pap-src').onchange=e=>{C.src=e.target.value;ls.set('pap_src',C.src)};
  /* keys right on the scanner page: type once, auto-saved in this browser */
  const kb=document.createElement('div');kb.className='pap-row';kb.style.margin='0 0 12px';
  kb.innerHTML='<label class="pap-lbl">Backend API key (ek baar daalo, save ho jayegi)<input type="password" id="pap-key2" autocomplete="off" placeholder="Render wali API_KEY"></label>'+
   '<label class="pap-lbl">Serper.dev key (Google Search ke liye)<input type="password" id="pap-gkey2" autocomplete="off" placeholder="serper.dev wali key"></label>';
  w.after(kb);
  const be=document.createElement('div');be.className='pap-row';be.style.margin='0 0 12px';
  be.innerHTML='<label class="pap-lbl">Backend kahan chale<select id="pap-be"><option value="render">Render (online)</option><option value="local">Mera computer (run-local.bat chalao)</option></select></label>';
  w.after(be);
  const RENDER='https://pdf-automation-pro-api.onrender.com',LOCAL='http://127.0.0.1:8000';
  $('#pap-be').value=/127\.0\.0\.1|localhost/.test(C.api)?'local':'render';
  $('#pap-be').onchange=e=>{C.api=e.target.value==='local'?LOCAL:RENDER;ls.set('pap_api',C.api);const a=$('#ps-api');if(a)a.value=C.api;S.online=false;ping()};
  const k2=$('#pap-key2'),g2=$('#pap-gkey2');k2.value=C.key;g2.value=C.gkey;
  k2.oninput=()=>{C.key=k2.value.trim();ls.set('pap_key',C.key);const a=$('#ps-key');if(a)a.value=C.key;S.online=false};
  g2.oninput=()=>{C.gkey=g2.value.trim();ls.set('pap_gkey',C.gkey);const b=$('#ps-gkey');if(b)b.value=C.gkey};
 }
 const k=$('#ps-key');if(k&&!$('#ps-gkey')){
  const l=document.createElement('label');l.className='pap-lbl';
  l.innerHTML='Serper.dev key (Google Search ke liye)<input type="password" id="ps-gkey" autocomplete="off" placeholder="serper.dev se free key">';
  k.closest('label').after(l);$('#ps-gkey').value=C.gkey;
  $('#ps-save').addEventListener('click',()=>{C.gkey=$('#ps-gkey').value.trim();ls.set('pap_gkey',C.gkey);const a=$('#pap-key2'),b=$('#pap-gkey2');if(a)a.value=C.key;if(b)b.value=C.gkey});
 }
})();

/* ---- scan control ---- */
async function pollOnce(){try{const s=await E().status(S.id);S.state=s.state;S.st={disc:s.pages_discovered||0,scan:s.pages_scanned||0,pdfs:s.pdfs_found||0,dup:s.duplicates||0};
  (s.log||[]).forEach(l=>logp(l.msg,l.level));if(s.log_cursor!=null)S.cur=s.log_cursor;await refreshResults();stats();
  if(['done','cancelled','failed'].includes(s.state)){clearInterval(S.t);S.t=null;finish()}}
 catch(e){logp('Status poll failed: '+e.message,'error')}}
async function refreshResults(){try{const r=await E().results(S.id);S.pdfs=r.pdfs||[];S.st.pdfs=S.pdfs.length;rows()}catch(e){}}
function finish(){let h=[];try{h=JSON.parse(ls.get('pap_hist','[]'))}catch(e){}
 h.unshift({id:S.id,url:$('#pap-url').value,date:new Date().toLocaleString(),state:S.state,pdfs:S.pdfs.length,live:C.mode==='live'});ls.set('pap_hist',JSON.stringify(h.slice(0,30)));hist();logp('Scan '+S.state)}
async function start(){const url=$('#pap-url').value.trim();
 try{new URL(url)}catch(e){return toast('Enter a valid URL (https://…)')}
 if(C.mode==='live'&&!S.online){await ping();if(!S.online)return toast('Backend not reachable. Check Settings, or switch to Demo mode.')}
 try{const r=await E().start({url,max_depth:+$('#pap-depth').value,max_pages:+$('#pap-max').value,delay_ms:+$('#pap-delay').value,respect_robots:true,same_domain_only:true,source:C.src,google_api_key:C.src==='google'&&C.gkey?C.gkey:undefined});
  S.id=r.scan_id;S.cur=0;S.state='running';S.pdfs=[];S.sel.clear();S.log=[];S.st={disc:0,scan:0,pdfs:0,dup:0};logp('Scan started: '+S.id);stats();rows();
  clearInterval(S.t);S.t=setInterval(pollOnce,C.mode==='demo'?700:C.poll)}catch(e){toast('Could not start scan: '+e.message);logp('Start failed: '+e.message,'error')}}
async function ctl(a){if(!S.id)return toast('No active scan');try{await E().ctl(S.id,a);logp('Scan '+a+' requested');if(a!=='cancel'&&S.state!=='done')S.state=a==='pause'?'paused':'running';stats()}catch(e){toast(a+' failed: '+e.message)}}

/* ---- downloads / zip ---- */
/* ONE request -> ONE ZIP: the browser POSTs a form and the server streams the ZIP straight into Downloads (no jobs, no polling). */
async function job(ids,zip,label,barEl,stEl,linkEl){
 if(!ids.length)return toast('Nothing selected');
 if(C.mode==='demo')return toast('Demo mode me real download nahi hota');
 const j={label,state:'checking server...',progress:0};S.jobs.unshift(j);jobs();if(stEl)stEl.textContent=j.state;
 try{
  for(let k=0;;k++){try{await Live.check(ids);break}catch(e){
    if(!(/429|Failed to fetch|NetworkError/.test(e.message))||k>=24)throw e;
    j.state=/429/.test(e.message)?'waiting: pehla ZIP pura ho raha hai...':'server jag raha hai (Render free plan, ~1 min)...';jobs();if(stEl)stEl.textContent=j.state;await new Promise(z=>setTimeout(z,5000))}}
  let fr=document.getElementById('pap-dlframe');
  if(!fr){fr=document.createElement('iframe');fr.id='pap-dlframe';fr.name='pap-dlframe';fr.style.display='none';document.body.appendChild(fr)}
  const f=document.createElement('form');f.method='POST';f.action=base()+'/api/download/stream';f.target='pap-dlframe';f.style.display='none';
  [['key',C.key],['scan_id',S.id],['ids',ids.join(',')]].forEach(([n,v])=>{const i=document.createElement('input');i.type='hidden';i.name=n;i.value=v;f.appendChild(i)});
  document.body.appendChild(f);f.submit();f.remove();
  j.state='ZIP ban raha hai aur download shuru ho raha hai — browser ke Downloads me dekho (badi ZIP me kuch minute lag sakte hain)';j.progress=100;jobs();if(stEl)stEl.textContent='started';if(barEl)barEl.style.width='100%';
  toast('Download shuru: '+ids.length+' PDFs ek ZIP me');
 }catch(e){j.state='failed';j.error=e.message;jobs();toast(e.message)}}
async function jobLegacy(ids,zip,label,barEl,stEl,linkEl){if(!ids.length)return toast('Nothing selected');
 const j={label,state:'queued',progress:0};S.jobs.unshift(j);jobs();
 try{let r;for(let k=0;;k++){try{r=await E().job(zip,ids);break}catch(e){if(!/429/.test(e.message)||k>=24)throw e;j.state='waiting for a free slot...';jobs();await new Promise(z=>setTimeout(z,5000))}}const id=r.job_id;j.state='running';
  let bad=0;const t=setInterval(async()=>{try{const s=await Live.jstatus(id);bad=0;j.state=s.state;j.progress=s.progress||0;j.error=s.error;
    if(barEl)barEl.style.width=j.progress+'%';if(stEl)stEl.textContent=s.state+' ('+j.progress+'%)';jobs();
    if(s.state==='done'||s.state==='failed'){clearInterval(t);S.dled+=s.downloaded||0;S.fail+=s.failed||0;S.bytes+=s.bytes||0;stats();
     if(s.state==='done'){refreshResults();const go=()=>save(id);if(linkEl){linkEl.href='#';linkEl.onclick=e=>{e.preventDefault();go()};linkEl.style.display='inline-flex'}else go()}if(s.state==='failed')toast(s.error||'Download failed')}}
   catch(e){if(++bad<90){j.state='running (reconnecting...)';jobs();return}clearInterval(t);j.state='failed';j.error=e.message;jobs()}},1000)}
 catch(e){j.state='failed';j.error=e.message;jobs();toast(e.message)}}
async function save(id){try{const a=document.createElement('a');a.href=base()+Live.jfile(id)+(C.key?'?key='+encodeURIComponent(C.key):'');a.download='';document.body.appendChild(a);a.click();a.remove();toast('Download shuru ho gaya (browser ke Downloads me dekho)')}catch(e){toast('Save failed: '+e.message)}}
const avail=()=>S.pdfs.filter(p=>p.status!=='failed').map(p=>p.id);

/* ---- PDF reader (PDF.js) ---- */
const R={doc:null,n:1,z:1.2,url:null};
async function openPdf(src,name){if(!window.pdfjsLib)return toast('PDF.js failed to load');
 pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
 show('reader');$('#pr-meta').textContent='Loading…';
 try{R.doc=await pdfjsLib.getDocument(src).promise;R.n=1;const m=await R.doc.getMetadata().catch(()=>({info:{}}));
  $('#pr-meta').textContent=`${name||''} | Title: ${m.info.Title||'—'} | Author: ${m.info.Author||'—'} | Pages: ${R.doc.numPages} | PDF ${m.info.PDFFormatVersion||'?'}`;draw()}
 catch(e){R.doc=null;$('#pr-meta').textContent='Preview failed: '+e.message+(typeof src==='string'?' — the remote site probably blocks cross-origin loading (CORS). Add a backend proxy endpoint (see integration notes) or download the file.':'')}}
async function draw(){if(!R.doc)return;const p=await R.doc.getPage(R.n),v=p.getViewport({scale:R.z}),c=$('#pap-canvas');c.width=v.width;c.height=v.height;await p.render({canvasContext:c.getContext('2d'),viewport:v}).promise;$('#pr-pg').textContent=R.n+' / '+R.doc.numPages;$('#pr-z').textContent=Math.round(R.z/1.2*100)+'%'}

/* ---- nav & events ---- */
const T={overview:'Overview',scanner:'Website Scanner',found:'Discovered PDFs',reader:'PDF Reader',dl:'Download Manager',zip:'ZIP Generator',hist:'Scan History',set:'Settings'};
function show(v){$$('.pap-view').forEach(e=>e.classList.toggle('on',e.id==='pv-'+v));$$('.pap-nav[data-v]').forEach(e=>e.classList.toggle('on',e.dataset.v===v));$('#pap-title').textContent=T[v];$('#pap-side').classList.remove('open');icons()}
$$('.pap-nav[data-v]').forEach(b=>b.onclick=()=>show(b.dataset.v));
const mode=m=>{document.body.classList.toggle('pap-on',m);if(m){location.hash='pdfpro';ping();icons()}else{if(location.hash==='#pdfpro')history.replaceState(null,'',location.pathname)}};
$('#pap-open').onclick=()=>mode(true);$('#pap-back').onclick=()=>mode(false);
$('#pap-menu').onclick=()=>$('#pap-side').classList.toggle('open');
$('#pap-theme').onclick=()=>{const r=$('#pap-root');r.dataset.theme=r.dataset.theme==='dark'?'light':'dark';ls.set('pap_theme',r.dataset.theme)};
$('#pap-start').onclick=start;$('#pap-pause').onclick=()=>ctl('pause');$('#pap-resume').onclick=()=>ctl('resume');$('#pap-cancel').onclick=()=>ctl('cancel');
$('#pap-filters').onclick=e=>{if(e.target.dataset.f){S.filter=e.target.dataset.f;rows()}};
$('#pap-rows').onclick=async e=>{const t=e.target,id=t.dataset.id||t.dataset.pv||t.dataset.dl;
 if(t.dataset.id){t.checked?S.sel.add(id):S.sel.delete(id);$('#pap-selcnt').textContent=S.sel.size?S.sel.size+' selected':''}
 if(t.dataset.pv){const p=S.pdfs.find(x=>x.id===id);if(C.mode==='demo')return toast('Preview unavailable in demo mode');$('#pr-dl').href=p.url;try{const r=await Live.blob(`/api/scan/${S.id}/pdf/${p.id}`);openPdf({data:new Uint8Array(await r.arrayBuffer())},p.filename)}catch(err){show('reader');$('#pr-meta').textContent='Preview failed: '+err.message}}
 if(t.dataset.dl)job([id],false,'Download '+id)};
$('#pap-selall').onclick=()=>{const vis=S.pdfs.filter(p=>S.filter==='all'||p.status===S.filter).map(p=>p.id),all=vis.every(i=>S.sel.has(i));vis.forEach(i=>all?S.sel.delete(i):S.sel.add(i));rows()};
$('#pap-dlsel').onclick=()=>job([...S.sel],false,'Selected PDFs ('+S.sel.size+')');
$('#pap-dlall').onclick=()=>job(avail(),false,'All available PDFs');
$('#pap-zipsel').onclick=()=>{show('zip');$('#pz-sel').click()};
$('#pz-sel').onclick=()=>job([...S.sel],true,'ZIP (selected)',$('#pz-bar'),$('#pz-st'),$('#pz-dl'));
$('#pz-all').onclick=()=>job(avail(),true,'ZIP (all available)',$('#pz-bar'),$('#pz-st'),$('#pz-dl'));
$('#pr-prev').onclick=()=>{if(R.doc&&R.n>1){R.n--;draw()}};$('#pr-next').onclick=()=>{if(R.doc&&R.n<R.doc.numPages){R.n++;draw()}};
$('#pr-zi').onclick=()=>{R.z=Math.min(4,R.z+.2);draw()};$('#pr-zo').onclick=()=>{R.z=Math.max(.4,R.z-.2);draw()};
$('#pr-file').onchange=async e=>{const f=e.target.files[0];if(f)openPdf({data:new Uint8Array(await f.arrayBuffer())},f.name)};
$('#pap-hist').onclick=async e=>{const id=e.target.dataset.hid;if(!id)return;S.id=id;await refreshResults();stats();show('found')};
$('#ps-save').onclick=()=>{C.api=$('#ps-api').value.trim()||C.api;C.mode=$('#ps-mode').value;C.key=$('#ps-key').value.trim();ls.set('pap_key',C.key);C.poll=+$('#ps-poll').value||1500;ls.set('pap_api',C.api);ls.set('pap_mode',C.mode);ls.set('pap_poll',C.poll);ping().then(()=>toast(C.mode==='demo'?'Demo mode on':S.online?'Connected':'Backend unreachable'))};
$('#ps-api').value=C.api;$('#ps-key').value=C.key;$('#ps-mode').value=C.mode;$('#ps-poll').value=C.poll;$('#pap-root').dataset.theme=ls.get('pap_theme','dark');
window.addEventListener('hashchange',()=>mode(location.hash==='#pdfpro'));
stats();rows();hist();conn();if(location.hash==='#pdfpro')mode(true);
})();
