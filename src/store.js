// Storage adapter: local demo mode by default; Supabase REST when configured.
// Set window.PROPERTY_LEAD_CONFIG = { supabaseUrl, supabaseAnonKey, agencyId }
// in config.js (never commit real keys; anon key + RLS only, service key never in browser).
const KEY="propertylead-demo-v1";
export const SAMPLE_PROPERTIES=[
 {id:"p1",title:"Sample 3BHK, Sector 70 Mohali",location:"Mohali",price:8500000,bhk:3,type:"Flat",isSample:true},
 {id:"p2",title:"Sample 3BHK, Aerocity Mohali",location:"Aerocity",price:11500000,bhk:3,type:"Flat",isSample:true},
 {id:"p3",title:"Sample Plot, IT City Mohali",location:"IT City",price:14000000,bhk:null,type:"Plot",isSample:true},
 {id:"p4",title:"Sample 2BHK, Zirakpur",location:"Zirakpur",price:5800000,bhk:2,type:"Flat",isSample:true}];
const seed=()=>({leads:[
 mk("Aarav Sample","+919876500001","Instagram","85 lakh Mohali 3BHK, 1 month me lena hai, loan ready, visit karna hai","qualified"),
 mk("Priya Sample","+919876500002","Website","60-80 lakh Zirakpur 2BHK, 3 mahine, loan hoga","qualifying"),
 mk("Rohan Sample","+919876500003","Portal","1.2 crore Aerocity villa, next year, self funded","new"),
 mk("Simran Sample","+919876500004","WhatsApp","80 lakh tak Kharar me plot, 2 month, cash","visit_booked"),
],visits:[],notifications:[],activity:[]});
function mk(name,phone,source,text,status){return{id:crypto.randomUUID(),name,phone,source,text,status,
 createdAt:new Date(Date.now()-Math.random()*86400000*2).toISOString(),assignedTo:"Sales — Demo",consent:true,sample:true};}
export function load(){try{return JSON.parse(localStorage.getItem(KEY))||seed()}catch{return seed()}}
export function save(state){localStorage.setItem(KEY,JSON.stringify(state)); syncSupabase(state).catch(()=>{});}
export function reset(){localStorage.removeItem(KEY);return load();}
export function supabaseConfigured(){const c=window.PROPERTY_LEAD_CONFIG||{};return Boolean(c.supabaseUrl&&c.supabaseAnonKey);}
async function syncSupabase(state){
  // Preferred: server API route (service key server-only). Falls back silently in local demo.
  try{const rows0=state.leads.filter(l=>!l.sample).map(l=>({name:l.name,phone_e164:l.phone,source:l.source,status:l.status,budget_max:l.signals?.budgetMax||null,score:l.score||0,segment:l.segment||"Cold"}));
   if(rows0.length){const rr=await fetch("/api/leads",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({leads:rows0})});
    if(rr.ok) return {synced:rows0.length,via:"api"};}}catch{}
  if(!supabaseConfigured()) return {skipped:true};
  const c=window.PROPERTY_LEAD_CONFIG;
  const rows=state.leads.filter(l=>!l.sample).map(l=>({agency_id:c.agencyId||null,name:l.name,phone_e164:l.phone,
    source:l.source,status:l.status,budget_max:l.signals?.budgetMax||null,score:l.score||0,segment:l.segment||"Cold"}));
  if(!rows.length) return {skipped:true};
  const r=await fetch(`${c.supabaseUrl}/rest/v1/leads`,{method:"POST",
    headers:{apikey:c.supabaseAnonKey,Authorization:`Bearer ${c.supabaseAnonKey}`,
    "Content-Type":"application/json",Prefer:"resolution=merge-duplicates"},
    body:JSON.stringify(rows)});
  if(!r.ok) throw new Error(`Supabase sync failed: ${r.status}`);
  return {synced:rows.length};
}
