// Public poll. The browser receives only counts and, with its own random token, its recorded choice.
const origins = new Set(["https://unio.today","https://www.unio.today","https://unio-website-iota.vercel.app"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
Deno.serve(async req => {
  const origin = req.headers.get("origin") ?? "";
  const headers = {"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin",
    "Access-Control-Allow-Origin":origins.has(origin)?origin:"https://unio.today",
    "Access-Control-Allow-Headers":"authorization, apikey, content-type",
    "Access-Control-Allow-Methods":"POST, OPTIONS"};
  const out = (data: unknown, status=200) => new Response(JSON.stringify(data),{status,headers});
  if (req.method === "OPTIONS") return new Response(null,{status:204,headers});
  if (origin && !origins.has(origin)) return out({error:"origin"},403);
  if (req.method !== "POST") return out({error:"method"},405);
  try {
    const raw = await req.text();
    if (raw.length > 250) return out({error:"too_large"},413);
    let body; try {body=JSON.parse(raw);} catch {return out({error:"json"},400);}
    if (!body || !["read","vote"].includes(body.action)) return out({error:"action"},400);
    const day = new Date().toISOString().slice(0,10);
    const index = Math.floor(Date.parse(day)/86400000)%14;
    if (body.action==="vote" && (body.day!==day || !uuid.test(body.token||"") || !Number.isInteger(body.choice) || body.choice<0 || body.choice>3))
      return out({error:"invalid_vote",day,index},400);
    const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) return out({error:"unavailable"},503);
    const auth={"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"};
    const rpc=await fetch(url+"/rest/v1/rpc/unio_daily_vote_counts",{
      method:"POST",headers:auth,body:JSON.stringify({p_day:day})
    });
    if (!rpc.ok) throw Error("counts");
    let rows=await rpc.json();
    let selected=null;
    if (uuid.test(body.token||"")) {
      const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(day+":"+body.token.toLowerCase()));
      const hash=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("");
      if(body.action==="vote"){
        const inserted=await fetch(url+"/rest/v1/unio_daily_votes?on_conflict=poll_day,vote_hash",{
          method:"POST",headers:{...auth,"Prefer":"resolution=ignore-duplicates,return=minimal"},
          body:JSON.stringify({poll_day:day,vote_hash:hash,choice:body.choice})
        });
        if (!inserted.ok) throw Error("insert");
        const refreshed=await fetch(url+"/rest/v1/rpc/unio_daily_vote_counts",{method:"POST",headers:auth,body:JSON.stringify({p_day:day})});
        if (!refreshed.ok) throw Error("counts");
        rows=await refreshed.json();
      }
      const own=await fetch(url+"/rest/v1/unio_daily_votes?select=choice&poll_day=eq."+day+"&vote_hash=eq."+hash,{headers:auth});
      if(!own.ok) throw Error("own");
      selected=(await own.json())[0]?.choice??null;
    }
    const counts=[0,0,0,0];
    for(const row of rows) if(Number.isInteger(row.choice)&&row.choice>=0&&row.choice<4) counts[row.choice]=Number(row.votes);
    return out({day,index,counts,selected});
  } catch {return out({error:"unavailable"},503);}
});