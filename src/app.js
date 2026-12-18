import {extractLeadSignals,scoreLead,nextQuestion,followUpPlan,dedupeLead,normalizePhone,isValidIndianPhone,formatINR} from "./engine.js";
import {load,save,reset,SAMPLE_PROPERTIES,supabaseConfigured} from "./store.js";
let state=load(); let chatSignals={}; let chatLeadId=null;
const $=s=>document.querySelector(s);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
if(supabaseConfigured()) $("#modeBadge").textContent="Supabase connected";
function enrich(lead){lead.signals=extractLeadSignals(lead.text||"");
 const r=scoreLead(lead.signals,SAMPLE_PROPERTIES); lead.score=r.score;lead.segment=r.segment;lead.breakdown=r.breakdown;
 if(!lead.followUps) lead.followUps=followUpPlan(new Date(lead.createdAt)); return lead;}
state.leads.forEach(enrich);
function notify(text){state.notifications.unshift({id:crypto.randomUUID(),text,at:new Date().toISOString(),status:"simulated"});}
function addLead({name,phone,source,text}){
 const dup=dedupeLead(state.leads,{phone});
 if(dup){dup.text=`${dup.text} | update: ${text}`;enrich(dup);dup.status=dup.status==="new"?"qualifying":dup.status;
  notify(`Duplicate enquiry merged for ${dup.name} (${dup.segment}, score ${dup.score})`);save(state);render();return{dup:true,lead:dup};}
 const lead=enrich({id:crypto.randomUUID(),name,phone:normalizePhone(phone),source,text,status:"qualifying",
  createdAt:new Date().toISOString(),assignedTo:"Sales — Demo",consent:true,firstResponseSeconds:42});
 if(!nextQuestion(lead.signals)) lead.status="qualified";
 state.leads.unshift(lead);
 notify(`New ${lead.segment} lead: ${lead.name}, ${formatINR(lead.signals.budgetMax)}, ${(lead.signals.locations||[]).join(", ")||"location TBD"} — score ${lead.score}`);
 save(state);render();return{dup:false,lead};}
function render(){
 const L=state.leads, q=$("#search").value.toLowerCase(), seg=$("#filterSeg").value, st=$("#filterStatus").value;
 const today=new Date().toDateString();
 const kpis=[["Total leads",L.length],["New today",L.filter(l=>new Date(l.createdAt).toDateString()===today).length],
 ["Qualified",L.filter(l=>["qualified","visit_booked","won"].includes(l.status)).length],
 ["Follow-up pending",L.flatMap(l=>l.followUps||[]).filter(f=>f.status==="pending").length],
 ["Site visits",Math.max(L.filter(l=>l.status==="visit_booked").length,(state.visits||[]).length)],
 ["Conversion",L.length?Math.round(L.filter(l=>l.status==="won").length/L.length*100)+"%":"0%"]];
 $("#kpis").innerHTML=kpis.map(([k,v])=>`<div class="kpi"><b>${v}</b><span>${k}</span></div>`).join("");
 $("#leadRows").innerHTML=L.filter(l=>(!q||l.name.toLowerCase().includes(q))&&(!seg||l.segment===seg)&&(!st||l.status===st))
 .map(l=>`<tr><td><b>${esc(l.name)}</b><br><small>${l.phone}${l.sample?" · sample":""}</small></td><td>${l.source}</td>
 <td>${formatINR(l.signals.budgetMax)}</td><td>${(l.signals.locations||[]).join(", ")||"—"}</td>
 <td><span class="pill ${l.segment}">${l.segment} ${l.score}</span></td><td>${l.status.replaceAll("_"," ")}</td>
 <td>${l.followUps?.find(f=>f.status==="pending")?new Date(l.followUps.find(f=>f.status==="pending").dueAt).toLocaleDateString("en-IN"):"—"}</td>
 <td><button class="ghost" data-view="${l.id}">View</button></td></tr>`).join("")||`<tr><td colspan="8">No leads match.</td></tr>`;
 $("#followList").innerHTML=L.flatMap(l=>(l.followUps||[]).filter(f=>f.status==="pending").slice(0,1)
  .map(f=>`<li><b>${esc(l.name)}</b> — ${f.template.replaceAll("_"," ")} · due ${new Date(f.dueAt).toLocaleDateString("en-IN")}</li>`)).slice(0,8).join("");
 $("#notifList").innerHTML=state.notifications.slice(0,8).map(n=>`<li>${esc(n.text)}<br><small>${new Date(n.at).toLocaleString("en-IN")} · ${n.status}</small></li>`).join("")||"<li>No notifications yet — submit an enquiry.</li>";
 document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>profile(b.dataset.view));
}
function profile(id){const l=state.leads.find(x=>x.id===id);const el=$("#profile");el.hidden=false;
 el.innerHTML=`<h3>${esc(l.name)} <span class="pill ${l.segment}">${l.segment} ${l.score}/100</span></h3>
 <p>${l.phone} · ${l.source} · assigned ${l.assignedTo} · status <b>${l.status}</b></p>
 <p>Budget ${formatINR(l.signals.budgetMin)}–${formatINR(l.signals.budgetMax)} · ${(l.signals.locations||[]).join(", ")||"—"} ·
 ${l.signals.bhk?l.signals.bhk+"BHK":""} ${l.signals.propertyType||""} · timeline ${l.signals.timelineMonths??"—"} month${l.signals.timelineMonths===1?"":"s"} · ${l.signals.funding||"funding TBD"}</p>
 <p><b>Score breakdown:</b> ${l.breakdown.map(b=>`${b.label} +${b.points}`).join(" · ")||"No signals yet"}</p>
 <p><b>Enquiry:</b> “${esc(l.text)}”</p><div class="rowbtns">
 <button data-act="visit" ${l.status==="visit_booked"?"disabled style=opacity:.5":""}>${l.status==="visit_booked"?"Visit booked ✓":"Book site visit (tomorrow 11am)"}</button><button data-act="won">Mark won</button>
 <button data-act="lost">Mark lost</button><button data-act="done">Complete next follow-up</button></div><p class="note" id="profMsg"></p>`;
 el.scrollIntoView({behavior:"smooth"});
 el.querySelectorAll("[data-act]").forEach(b=>b.onclick=()=>{
  if(b.dataset.act==="visit"){l.status="visit_booked";state.visits.push({leadId:l.id,at:new Date(Date.now()+86400000).toISOString(),status:"booked"});
   l.followUps.forEach(f=>{if(f.template==="instant_ack")f.status="done";}); notify(`Site visit booked: ${l.name}, tomorrow 11:00 AM (reminder queued)`);}
  if(b.dataset.act==="won")l.status="won"; if(b.dataset.act==="lost")l.status="lost";
  if(b.dataset.act==="done"){const f=l.followUps.find(f=>f.status==="pending");if(f)f.status="done";}
  save(state);render();profile(id);});}
$("#leadForm").onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);
 if(!isValidIndianPhone(f.get("phone"))){$("#formMsg").textContent="Please enter a valid 10-digit Indian mobile number.";return;}
 const r=addLead({name:f.get("name"),phone:f.get("phone"),source:"Website",text:f.get("text")});
 $("#formMsg").textContent=r.dup?`Welcome back! Your enquiry was merged with your existing lead (score ${r.lead.score}, ${r.lead.segment}).`
 :`Thank you! Answered in 42 seconds (demo). You are scored ${r.lead.segment} (${r.lead.score}/100) and assigned to our sales team.`;
 e.target.reset();document.querySelector("#dashboard").scrollIntoView({behavior:"smooth"});};
function bubble(text,me=false){const d=document.createElement("div");d.className="msg "+(me?"me":"bot");d.textContent=text;$("#chat").append(d);$("#chat").scrollTop=1e6;}
bubble("Namaste! Main Sample Realty se hoon. Aap property dhundh rahe hain? Apna budget bataiye — jaise 80 lakh ya 1.2 crore.");
$("#chatForm").onsubmit=e=>{e.preventDefault();const v=$("#chatInput").value.trim();if(!v)return;bubble(v,true);$("#chatInput").value="";
 const s=extractLeadSignals(v); if(s.optOut){bubble("Samajh gaya — aapko aur messages nahi bheje jayenge. Dhanyavaad!");return;}
 chatSignals={...chatSignals,...Object.fromEntries(Object.entries(s).filter(([,x])=>x!==null&&x!==false&&(!Array.isArray(x)||x.length)))};
 const q=nextQuestion(chatSignals);
 if(q) bubble(q.text); else {const r=scoreLead(chatSignals,SAMPLE_PROPERTIES);
  bubble(`Perfect! Aap ${r.segment} buyer hain (score ${r.score}/100). Maine aapki details sales team ko bhej di hain. Kya aap kal 11 baje site visit karna chahenge?`);
  if(!chatLeadId){const res=addLead({name:"WhatsApp Demo Lead",phone:"9876500099",source:"WhatsApp (simulation)",
   text:`${chatSignals.budgetMax?chatSignals.budgetMax/100000+" lakh":""} ${(chatSignals.locations||[]).join(" ")} ${chatSignals.bhk||""}BHK ${chatSignals.timelineMonths} month ${chatSignals.funding} visit`});
   chatLeadId=res.lead.id;}}};
["search","filterSeg","filterStatus"].forEach(id=>$("#"+id).oninput=render);
$("#resetBtn").onclick=()=>{state=reset();state.leads.forEach(enrich);chatLeadId=null;render();};
render();
