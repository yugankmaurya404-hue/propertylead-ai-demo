// PropertyLead AI — transparent rule-based qualification engine.
// Modular by design: an LLM extractor can later implement the same
// extractLeadSignals(text) -> signals interface without changing scoring/UI.

export const LOCATIONS = ["mohali","chandigarh","zirakpur","panchkula","kharar","sector 70","sector 66","sector 62","aerocity","it city","new chandigarh","gurugram","noida","pune","bengaluru","dubai"];

export function normalizePhone(raw=""){
  let d = String(raw).replace(/\D/g,"");
  if(d.startsWith("91") && d.length===12) d=d.slice(2);
  if(d.startsWith("0") && d.length===11) d=d.slice(1);
  return d.length===10 ? `+91${d}` : (d?`+${d}`:"");
}
export function isValidIndianPhone(raw=""){ return /^\+91[6-9]\d{9}$/.test(normalizePhone(raw)); }

export function extractLeadSignals(text=""){
  const t = ` ${String(text).toLowerCase()} `;
  const s = { budgetMin:null,budgetMax:null,locations:[],bhk:null,propertyType:null,
    timelineMonths:null,funding:null,visitIntent:false,optOut:false,confidence:0 };
  // Budget: "80 lakh", "1.2 cr", "₹90L", "60-80 lakh"
  const range = t.match(/(\d+(?:\.\d+)?)\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*(lakh|lac|l|crore|cr)\b/);
  const singles=[...t.matchAll(/(\d+(?:\.\d+)?)\s*(lakh|lac|crore|cr)\b/g)]; const single=singles[singles.length-1];
  const mult = u => (u.startsWith("cr")?10000000:100000);
  if(range){ s.budgetMin=+range[1]*mult(range[3]); s.budgetMax=+range[2]*mult(range[3]); }
  else if(single){ s.budgetMax=+single[1]*mult(single[2]); s.budgetMin=Math.round(s.budgetMax*0.85); }
  for(const loc of [...LOCATIONS].sort((a,b)=>b.length-a.length)) if(t.includes(loc) && !s.locations.some(x=>x.toLowerCase().includes(loc)||loc.includes(x.toLowerCase()))) s.locations.push(loc.replace(/\b\w/g,c=>c.toUpperCase()));
  const bhk = t.match(/(\d)\s*(?:bhk|bed)/); if(bhk) s.bhk=+bhk[1];
  if(/plot/.test(t)) s.propertyType="Plot"; else if(/villa|kothi/.test(t)) s.propertyType="Villa";
  else if(/flat|apartment|bhk/.test(t)) s.propertyType="Flat";
  else if(/commercial|shop|office/.test(t)) s.propertyType="Commercial";
  const months = t.match(/(\d+)\s*(?:-|to)?\s*(\d+)?\s*(month|mahine|mahina)/);
  if(/immediately|urgent|this month|isi mahine|jaldi/.test(t)) s.timelineMonths=1;
  else if(months) s.timelineMonths=+(months[2]||months[1]);
  else if(/6 month|six month/.test(t)) s.timelineMonths=6;
  else if(/next year|agle saal|1 year|one year/.test(t)) s.timelineMonths=12;
  if(/loan|emi|finance/.test(t)) s.funding="Loan";
  else if(/cash|self|own fund|full payment/.test(t)) s.funding="Self-funded";
  if(/visit|dekhna|dikha|site|tour|appointment/.test(t)) s.visitIntent=true;
  if(/\bstop\b|unsubscribe|mat bhejo|band karo/.test(t)) s.optOut=true;
  const found=[s.budgetMax,s.locations.length,s.bhk||s.propertyType,s.timelineMonths,s.funding].filter(Boolean).length;
  s.confidence=Math.round(found/5*100);
  return s;
}

export function scoreLead(s={}, inventory=[]){
  const parts=[];
  const add=(label,points)=>{ if(points) parts.push({label,points}); };
  if(s.timelineMonths!=null) add(s.timelineMonths<=1?"Timeline ≤1 month":s.timelineMonths<=3?"Timeline 1–3 months":"Timeline 4+ months",
    s.timelineMonths<=1?30:s.timelineMonths<=3?20:8);
  if(s.budgetMax){
    const match=inventory.some(p=>p.price>= (s.budgetMin||0)*0.8 && p.price<=s.budgetMax*1.15);
    add(match?"Budget matches inventory":"Budget shared", match?25:15);
  }
  if(s.locations?.length) add("Specific location",15);
  if(s.funding) add("Funding clear",15);
  if(s.visitIntent) add("Site-visit intent",15);
  const score=Math.min(100,parts.reduce((a,p)=>a+p.points,0));
  return { score, segment: score>=70?"Hot":score>=40?"Warm":"Cold", breakdown:parts };
}

export function nextQuestion(s={}){
  if(!s.budgetMax) return {key:"budget",text:"Namaste! Main aapki property search me help karta hoon. Aapka approximate budget kitna hai? (jaise 80 lakh ya 1.2 crore)"};
  if(!s.locations?.length) return {key:"location",text:"Budget note kar liya. Kaunsi location prefer karenge — Mohali, Zirakpur, Chandigarh ya koi aur area?"};
  if(!s.bhk && !s.propertyType) return {key:"type",text:"Kitne BHK chahiye, ya plot/villa dekh rahe hain?"};
  if(s.timelineMonths==null) return {key:"timeline",text:"Kitne time me lena plan hai — 1 month, 2–3 months, ya zyada time hai?"};
  if(!s.funding) return {key:"funding",text:"Payment loan se hoga ya self-funded? Isse hum sahi options shortlist kar sakte hain."};
  return null;
}

export function followUpPlan(from=new Date()){
  return [0,1,3,7,14].map((d,i)=>({attempt:i+1,day:d,
    dueAt:new Date(from.getTime()+d*86400000).toISOString(),
    template:["instant_ack","day1_checkin","day3_options","day7_visit_offer","day14_final_checkin"][i],
    status:"pending"}));
}

export function dedupeLead(leads, candidate){
  const phone=normalizePhone(candidate.phone);
  return leads.find(l=>normalizePhone(l.phone)===phone) || null;
}
export function formatINR(n){
  if(!n) return "—";
  if(n>=10000000) return `₹${(n/10000000).toFixed(2).replace(/\.?0+$/,"")} Cr`;
  if(n>=100000) return `₹${Math.round(n/100000)} L`;
  return `₹${n.toLocaleString("en-IN")}`;
}
