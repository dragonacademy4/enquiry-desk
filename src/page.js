export const PAGE = String.raw`<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Enquiry Desk agent | Zyrelyx hackathon entry</title>
<meta name="description" content="A multi-step AI agent that reads a customer enquiry, checks prices and the calendar, drafts a reply and waits for a human to approve it.">
<style>
:root{--bg:#f6f4ee;--ink:#17201a;--mute:#5c685f;--line:#dcd8cc;--card:#fff;--acc:#1f5c3a;--acc2:#e8f1ea;--warn:#8a5a00;--warnbg:#fff4d6;--bad:#9b2c1f;--badbg:#fde8e4}
*{box-sizing:border-box}body{margin:0;overflow-wrap:break-word;background:var(--bg);color:var(--ink);font:16px/1.5 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif}
header{max-width:1100px;margin:0 auto;padding:28px 20px 8px}
h1{font-size:clamp(24px,4vw,34px);line-height:1.15;margin:0 0 6px;letter-spacing:-.01em}
.sub{color:var(--mute);max-width:70ch;margin:0}
.note{display:inline-block;margin-top:12px;font-size:13px;background:var(--acc2);color:var(--acc);padding:4px 10px;border-radius:99px}
section,.card{min-width:0}main{max-width:1100px;margin:0 auto;padding:16px 20px 60px;display:grid;gap:20px;grid-template-columns:minmax(0,5fr) minmax(0,7fr)}
@media(max-width:820px){main{grid-template-columns:1fr}}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px}
h2{font-size:13px;text-transform:uppercase;letter-spacing:.08em;color:var(--mute);margin:0 0 10px;font-weight:600}
textarea{width:100%;min-height:150px;font:inherit;border:1px solid var(--line);border-radius:10px;padding:10px;resize:vertical;background:#fff;color:var(--ink)}
textarea:focus,button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}
.chip{font:inherit;font-size:13px;border:1px solid var(--line);background:#fff;border-radius:99px;padding:4px 11px;cursor:pointer;color:var(--ink)}
.chip:hover{border-color:var(--acc)}
.btn{font:inherit;font-weight:600;border:0;border-radius:10px;padding:10px 18px;background:var(--acc);color:#fff;cursor:pointer;min-height:44px}
.btn.sec{background:#fff;color:var(--ink);border:1px solid var(--line)}
.btn[disabled]{opacity:.55;cursor:wait}
.row{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:12px}
.pill{font-size:12px;font-weight:600;padding:2px 9px;border-radius:99px;display:inline-block}
.low{background:var(--acc2);color:var(--acc)}.medium{background:var(--warnbg);color:var(--warn)}.high{background:var(--badbg);color:var(--bad)}
.risk{border-radius:10px;padding:10px 12px;margin:0 0 12px;font-size:14px}.risk ul{margin:6px 0 0;padding-left:18px}
ol.trace{list-style:none;margin:0;padding:0;border-left:2px solid var(--line)}
ol.trace li{position:relative;padding:0 0 12px 16px}
ol.trace li:before{content:"";position:absolute;left:-6px;top:6px;width:10px;height:10px;border-radius:50%;background:var(--acc)}
ol.trace li.warn:before{background:#d9a21b}ol.trace li.err:before{background:var(--bad)}
.tn{font-weight:600;font-size:14px}.tm{color:var(--mute);font-size:12px;margin-left:6px}
details summary{cursor:pointer;color:var(--mute);font-size:13px}
pre{max-width:100%;white-space:pre-wrap;overflow-wrap:anywhere;background:#f2f0e8;border-radius:8px;padding:8px;overflow:auto;font-size:12px;margin:6px 0 0;max-height:220px}
.draft textarea{min-height:210px}
.sub2{font-size:13px;color:var(--mute)}
.inbox button{display:flex;justify-content:space-between;width:100%;text-align:left;font:inherit;background:none;border:0;border-bottom:1px solid var(--line);padding:10px 2px;cursor:pointer;color:var(--ink);gap:10px}
.inbox span.t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.empty{color:var(--mute);font-size:14px;padding:6px 0}
.sent{background:var(--acc2);color:var(--acc);border-radius:10px;padding:10px 12px;font-size:14px}
footer{max-width:1100px;margin:0 auto;padding:0 20px 40px;color:var(--mute);font-size:13px}
@media(prefers-reduced-motion:no-preference){.card{animation:in .25s ease-out}@keyframes in{from{opacity:0;transform:translateY(4px)}}}
</style></head><body>
<header>
<h1>Enquiry Desk</h1>
<p class="sub">An AI agent for a small business. It reads a customer enquiry, checks the price list and the calendar, drafts a reply, double-checks its own work, then waits for you to approve. Nothing is sent without a human.</p>
<span class="note">Demo for a fictional firm, Valley Garden &amp; Tree Care. Sample prices and calendar. No email is ever sent.</span>
</header>
<main>
<section>
 <div class="card">
  <h2>1. Customer enquiry</h2>
  <div class="chips" id="chips" aria-label="Sample enquiries"></div>
  <label for="txt" class="sub2">Paste or type an enquiry</label>
  <textarea id="txt" maxlength="2000" placeholder="Hi, could you quote for trimming our hedge..."></textarea>
  <div class="row"><button class="btn" id="run">Run the agent</button><span class="sub2" id="status" role="status" aria-live="polite"></span></div>
 </div>
 <div class="card inbox" style="margin-top:20px"><h2>Your inbox (this browser only, cleared after 24 h)</h2><div id="inbox"><div class="empty">No enquiries yet.</div></div></div>
</section>
<section>
 <div class="card" id="out"><h2>2. What the agent did</h2><div class="empty">Run an enquiry to see each step, the tools it called and the draft it wrote.</div></div>
</section>
</main>
<footer>Built for the Zyrelyx Global AI Hackathon. Worker + Durable Object (SQLite) + Workers AI. Triage, planner, drafter and reviewer agents; deterministic guardrails; human approval gate.</footer>
<script>
const $=s=>document.querySelector(s);
let desk=localStorage.getItem('desk');
if(!desk){desk=[...crypto.getRandomValues(new Uint8Array(12))].map(b=>b.toString(36).padStart(2,'0')).join('').slice(0,24);localStorage.setItem('desk',desk)}
const api=(p,o={})=>fetch(p,{...o,headers:{'content-type':'application/json','x-desk':desk}}).then(async r=>{const j=await r.json();if(!r.ok)throw Object.assign(new Error(j.detail||j.error||r.status),{status:r.status,body:j});return j});
const el=(t,props={},...kids)=>{const e=document.createElement(t);for(const[k,v]of Object.entries(props)){if(k==='class')e.className=v;else if(k==='onclick')e.onclick=v;else e.setAttribute(k,v)}for(const c of kids)e.append(c);return e};
const NAMES={triage:'Triage agent',planner:'Planner agent','guard.input':'Input guard','tool.lookup_price':'Tool: price list','tool.check_calendar':'Tool: calendar','tool.customer_history':'Tool: customer history',drafter:'Drafter agent',reviewer:'Reviewer agent','fallback.template':'Fallback template',risk:'Risk assessment'};
function summaryOf(s){
 if(s.step==='triage'&&s.output)return s.output.intent+(s.output.service!=='unknown'?' / '+s.output.service.replace('_',' '):'')+(s.degraded?' (rules fallback)':'');
 if(s.step==='planner')return (s.calls.length?s.calls.map(c=>c.tool).join(', '):'no tools needed')+' ('+s.source+')';
 if(s.step==='tool.lookup_price'&&s.result?.ok)return '£'+s.result.total+' for '+s.result.billable_quantity+' '+s.result.unit+(s.result.billable_quantity===1?'':'s')+(s.result.in_area===false?' - outside area':'');
 if(s.step==='tool.lookup_price')return s.result?.error||'failed';
 if(s.step==='tool.check_calendar')return (s.result?.slots?.length||0)+' free slots'+(s.round===2?' (widened search)':'');
 if(s.step==='tool.customer_history')return s.result?.previous_enquiries+' earlier enquiries';
 if(s.step==='drafter')return s.error?('failed: '+s.error):('attempt '+s.attempt+' ('+s.source+')');
 if(s.step==='reviewer')return s.passed?'passed':('attempt '+s.attempt+': '+[...s.guard_issues,...s.model_issues].join('; '));
 if(s.step==='fallback.template')return s.reason;
 if(s.step==='risk')return s.level+' risk';
 return s.note||'';
}
function traceView(trace){
 const ol=el('ol',{class:'trace'});
 for(const s of trace){
  const cls=(s.step==='reviewer'&&!s.passed)||s.step==='fallback.template'||s.step==='guard.input'?'warn':(s.error||s.ok===false?'err':'');
  const {step,at,...rest}=s;
  const li=el('li',{class:cls},el('span',{class:'tn'},NAMES[step]||step),s.ms!=null?el('span',{class:'tm'},s.ms+' ms'+(s.model&&!s.model.startsWith('rules')?' · '+s.model.split('/').pop():'')):'',el('div',{class:'sub2'},summaryOf(s)),
   el('details',{},el('summary',{},'Raw output'),el('pre',{},JSON.stringify(rest,null,2))));
  ol.append(li);
 }
 return ol;
}
function show(rec){
 const out=$('#out');out.replaceChildren(el('h2',{},'2. What the agent did'));
 if(rec.status==='discarded_spam'){out.append(el('div',{class:'sent'},'Classified as spam. Nothing drafted.'),traceView(rec.trace));return}
 const r=rec.risk;
 const rk=el('div',{class:'risk '+r.level},el('b',{},'Risk: '+r.level),r.reasons.length?el('ul',{},...r.reasons.map(x=>el('li',{},x))):el('span',{},' No concerns found. Still needs your approval.'));
 out.append(rk,traceView(rec.trace),el('h2',{style:'margin-top:18px'},'3. Draft reply - you decide'));
 const ta=el('textarea',{id:'draft','aria-label':'Draft reply'});ta.value=rec.draft.body;
 const wrap=el('div',{class:'draft'});
 wrap.append(el('div',{class:'sub2'},'To: '+(rec.triage.customer_email||'(no email in enquiry)')+'  ·  Subject: '+rec.draft.subject),ta);
 out.append(wrap);
 const act=el('div',{class:'row'});
 const msg=el('div',{class:'sub2',role:'status'});
 const go=async(a)=>{act.querySelectorAll('button').forEach(b=>b.disabled=true);try{const body={body:ta.value};if(r.level==='high'&&a==='approve'){if(!confirm('This draft is flagged high risk. Approve anyway?')){act.querySelectorAll('button').forEach(b=>b.disabled=false);return}body.override=true}
   const u=await api('/api/enquiries/'+rec.id+'/'+a,{method:'POST',body:JSON.stringify(body)});show(u);loadInbox()}catch(e){msg.textContent=e.message;act.querySelectorAll('button').forEach(b=>b.disabled=false)}};
 if(rec.status==='pending_approval'){act.append(el('button',{class:'btn',onclick:()=>go('approve')},'Approve and send'),el('button',{class:'btn sec',onclick:()=>go('reject')},'Reject'),msg)}
 else{act.replaceChildren(el('div',{class:'sent'},rec.status==='approved_sent'?'Approved by you. Delivery is simulated in this demo: '+rec.outbox.to+'.':'Rejected. Nothing was sent.'));ta.readOnly=true}
 out.append(act,el('div',{class:'sub2',style:'margin-top:10px'},'Total time '+(rec.total_ms/1000).toFixed(1)+' s · enquiry '+rec.id));
}
async function loadInbox(){
 const {enquiries}=await api('/api/enquiries');const box=$('#inbox');
 if(!enquiries.length)return;box.replaceChildren(...enquiries.map(e=>el('button',{onclick:async()=>{show(await api('/api/enquiries/'+e.id))}},el('span',{class:'t'},e.triage.summary||e.input.slice(0,60)),el('span',{class:'pill '+(e.status==='pending_approval'?e.risk.level:'low')},e.status.replace('_',' ')))));
}
$('#chips').append(...[]);
fetch('/api/samples').then(r=>r.json()).then(s=>$('#chips').append(...s.map(x=>el('button',{class:'chip',onclick:()=>{$('#txt').value=x.text;$('#txt').focus()}},x.label))));
$('#run').onclick=async()=>{
 const t=$('#txt').value.trim();if(t.length<10){$('#status').textContent='Write at least a sentence.';return}
 $('#run').disabled=true;$('#status').textContent='Agents working (about 10 to 20 seconds)...';
 try{const rec=await api('/api/enquiries',{method:'POST',body:JSON.stringify({text:t})});show(rec);$('#status').textContent='';loadInbox()}
 catch(e){$('#status').textContent=e.status===429?'Demo limit reached, try again later.':'Error: '+e.message}
 $('#run').disabled=false;
};
loadInbox().catch(()=>{});
</script></body></html>`;
