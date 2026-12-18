// Vercel serverless API — Supabase service key stays server-side (env vars).
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, PROPERTYLEAD_AGENCY_ID
export default async function handler(req,res){
  if(req.method!=="POST") return res.status(405).json({error:"method_not_allowed"});
  const SUPABASE_URL=(process.env.SUPABASE_URL||"").trim().replace(/\/$/,"");
  const SUPABASE_SERVICE_ROLE_KEY=(process.env.SUPABASE_SERVICE_ROLE_KEY||"").replace(/\s+/g,"");
  const PROPERTYLEAD_AGENCY_ID=(process.env.PROPERTYLEAD_AGENCY_ID||"").trim();
  if(!SUPABASE_URL||!SUPABASE_SERVICE_ROLE_KEY)
    return res.status(503).json({error:"supabase_not_configured",mode:"local_demo"});
  const leads=Array.isArray(req.body?.leads)?req.body.leads.slice(0,50):[];
  const rows=leads.filter(l=>/^\+91[6-9]\d{9}$/.test(l.phone_e164||"")).map(l=>({
    agency_id:PROPERTYLEAD_AGENCY_ID||null,name:String(l.name||"").slice(0,120),
    phone_e164:l.phone_e164,source:String(l.source||"Website").slice(0,60),
    status:l.status||"new",budget_max:l.budget_max||null,score:l.score||0,segment:l.segment||"Cold"}));
  if(!rows.length) return res.status(400).json({error:"no_valid_leads"});
  let r; try{ r=await fetch(`${SUPABASE_URL}/rest/v1/leads?on_conflict=agency_id,phone_e164`,{
    method:"POST",headers:{apikey:SUPABASE_SERVICE_ROLE_KEY,...(SUPABASE_SERVICE_ROLE_KEY.startsWith("sb_")?{}:{Authorization:`Bearer ${SUPABASE_SERVICE_ROLE_KEY}`}),"Content-Type":"application/json",
    Prefer:"resolution=merge-duplicates"},body:JSON.stringify(rows)}); }catch(e){ return res.status(502).json({error:"supabase_unreachable"}); }
  if(!r.ok){const t=(await r.text()).slice(0,300);return res.status(502).json({error:"supabase_write_failed",status:r.status,detail:t});}
  return res.status(200).json({synced:rows.length});
}
