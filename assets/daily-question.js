const questions=[[["What would you rather have more of?","¿Qué preferirías tener en mayor cantidad?"],[["Time","Tiempo"],["Money","Dinero"],["Energy","Energía"],["Freedom","Libertad"]]],[["What makes a purchase truly worthwhile?","¿Qué hace que una compra realmente valga la pena?"],[["Usefulness","Utilidad"],["Quality","Calidad"],["The joy it brings","La alegría que aporta"],["Resale value","Valor de reventa"]]],[["What would improve your everyday life most?","¿Qué mejoraría más tu vida cotidiana?"],[["More rest","Más descanso"],["Less financial pressure","Menos presión económica"],["More meaningful work","Un trabajo más significativo"],["More time with people","Más tiempo con otras personas"]]],[["Would you prefer to own or rent the things you use often?","¿Preferirías poseer o alquilar las cosas que usas a menudo?"],[["Own","Tenerlas"],["Rent","Alquilarlas"],["It depends","Depende"],["Share or borrow","Compartirlas o pedirlas prestadas"]]],[["What matters most when you choose a business?","¿Qué te importa más al elegir una empresa?"],[["Price","Precio"],["Quality","Calidad"],["Convenience","Comodidad"],["How it treats people","Cómo trata a las personas"]]],[["If you had a completely free afternoon, what would you do?","Si tuvieras una tarde completamente libre, ¿qué harías?"],[["Go somewhere","Salir a algún lugar"],["Make something","Crear algo"],["See someone","Ver a alguien"],["Enjoy doing nothing","Disfrutar sin hacer nada"]]],[["What makes you trust someone?","¿Qué hace que confíes en alguien?"],[["Consistency","Coherencia"],["Honesty","Honestidad"],["Kindness","Amabilidad"],["Competence","Competencia"]]],[["What would you most happily spend money on?","¿En qué gastarías dinero con más gusto?"],[["Experiences","Experiencias"],["A hobby","Un pasatiempo"],["Time-saving services","Servicios que ahorren tiempo"],["Something built to last","Algo hecho para durar"]]],[["Where do you find your best ideas?","¿Dónde encuentras tus mejores ideas?"],[["Alone in quiet","A solas, en silencio"],["In conversation","Conversando"],["While working","Trabajando"],["Exploring new places","Explorando lugares nuevos"]]],[["What makes a place feel like home?","¿Qué hace que un lugar se sienta como tu hogar?"],[["The people","La gente"],["Familiar surroundings","El entorno familiar"],["Freedom to be yourself","La libertad de ser tú mismo"],["Memories","Los recuerdos"]]],[["What is harder to earn back?","¿Qué es más difícil recuperar?"],[["Money","Dinero"],["Time","Tiempo"],["Trust","Confianza"],["Motivation","Motivación"]]],[["Which would you choose for your next day off?","¿Qué elegirías para tu próximo día libre?"],[["A long walk","Una caminata larga"],["A good meal","Una buena comida"],["A road trip","Un viaje por carretera"],["An afternoon at home","Una tarde en casa"]]],[["What do you value most in a community?","¿Qué valoras más en una comunidad?"],[["Belonging","Sentido de pertenencia"],["Mutual support","Apoyo mutuo"],["Open discussion","Diálogo abierto"],["Shared interests","Intereses comunes"]]],[["What makes a good conversation?","¿Qué hace que una conversación sea buena?"],[["Honesty","Honestidad"],["Humour","Humor"],["Curiosity","Curiosidad"],["Being heard","Sentirse escuchado"]]]];
const es=document.documentElement.lang==="es", l=es?1:0, tr=(en,sp)=>es?sp:en;
const endpoint="https://zqllqmjcjozjphixcmvn.supabase.co/functions/v1/unio-daily-question";
const publicAnon="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpxbGxxbWpjam96anBoaXhjbXZuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM1Njc4NTcsImV4cCI6MjEwOTE0Mzg1N30.7zDPllTUQ5xDbxpra8p0dbmHmo0vRh6dzVyoccrUaJQ";
const form=document.querySelector("#poll"), fieldset=form.querySelector("fieldset"), legend=fieldset.querySelector("legend"), options=document.querySelector("#poll-options"), totals=document.querySelector("#poll-totals"), status=document.querySelector("#poll-status"), dateEl=document.querySelector("#poll-date"), refresh=document.querySelector("#poll-refresh"), vote=document.querySelector("#poll-vote");
let day=null,index=null,token=null,submitted=false,busy=false;
const storageKey="unio-daily-question-v1";
function saved(){try{return JSON.parse(localStorage.getItem(storageKey));}catch{return null;}}
function save(value){try{localStorage.setItem(storageKey,JSON.stringify(value));}catch{}}
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function setBusy(value){busy=value;refresh.disabled=value;vote.disabled=value||submitted||day===null;fieldset.disabled=value||submitted||day===null;}
async function request(body){
  const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+publicAnon,"apikey":publicAnon},body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(12000)});
  if(!response.ok)throw new Error(String(response.status));
  const result=await response.json();
  if(!questions[result.index]||!Array.isArray(result.counts)||result.counts.length!==4||result.counts.some(n=>!Number.isSafeInteger(n)||n<0)||!/^\d{4}-\d{2}-\d{2}$/.test(result.day))throw new Error("invalid");
  return result;
}
function draw(result){
  const question=questions[result.index];
  day=result.day;index=result.index;
  dateEl.textContent=new Intl.DateTimeFormat(es?"es":"en-GB",{dateStyle:"full",timeZone:"UTC"}).format(new Date(day+"T12:00:00Z"));
  legend.textContent=question[0][l];options.replaceChildren();
  submitted=Number.isInteger(result.selected)&&result.selected>=0&&result.selected<4;
  question[1].forEach((choice,i)=>{
    const label=node("label",undefined,"poll-option"),radio=node("input");
    radio.type="radio";radio.name="choice";radio.value=String(i);radio.required=true;radio.checked=submitted&&result.selected===i;
    label.append(radio,node("span",choice[l]));options.append(label);
  });
  totals.replaceChildren();
  const total=result.counts.reduce((a,b)=>a+b,0);
  totals.append(node("h2",tr("Reader responses","Respuestas de los lectores")));
  if(total===0)totals.append(node("p",tr("No responses yet. Be the first.","Todavía no hay respuestas. Sé la primera persona en votar."),"poll-explainer"));
  else {
    totals.append(node("p",new Intl.NumberFormat(es?"es":"en-GB").format(total)+" "+tr(total===1?"response":"responses",total===1?"respuesta":"respuestas"),"poll-explainer"));
    question[1].forEach((choice,i)=>{
      const pct=100*result.counts[i]/total,row=node("div",undefined,"result-row");
      row.append(node("span",choice[l]),node("strong",Math.round(pct)+"% ("+result.counts[i]+")"));totals.append(row);
      const bar=node("div",undefined,"result-meter"),fill=node("span");bar.setAttribute("aria-hidden","true");fill.style.width=pct+"%";bar.append(fill);totals.append(bar);
    });
  }
  status.textContent=submitted?tr("Your answer has been recorded. Thank you.","Tu respuesta quedó registrada. Gracias."):"";
  vote.hidden=submitted;
}
async function load(){
  setBusy(true);status.textContent=tr("Loading today’s question…","Cargando la pregunta de hoy…");
  try{
    const prior=saved();let result=await request({action:"read",token:prior?.day===new Date().toISOString().slice(0,10)?prior.token:null});
    token=prior?.day===result.day?prior.token:null;
    if(token&&prior.day!==new Date().toISOString().slice(0,10))result=await request({action:"read",token});
    draw(result);
  }catch{status.textContent=tr("The live poll is unavailable right now. Please try again.","La encuesta no está disponible en este momento. Inténtalo de nuevo.");}
  finally{setBusy(false);}
}
form.addEventListener("submit",async e=>{
  e.preventDefault();if(busy||submitted||!day)return;
  const choice=new FormData(form).get("choice");
  if(choice===null)return;
  if(!token)token=crypto.randomUUID();
  save({day,token});
  setBusy(true);status.textContent=tr("Submitting…","Enviando…");
  try{const result=await request({action:"vote",day,choice:Number(choice),token});draw(result);}
  catch(e){if(e.message==="400"){await load();status.textContent=tr("A new question may have started. Please choose again.","Puede haber comenzado una pregunta nueva. Elige de nuevo.");}
    else status.textContent=tr("We could not confirm your answer. Refresh or try again.","No pudimos confirmar tu respuesta. Actualiza o inténtalo de nuevo.");}
  finally{setBusy(false);}
});
refresh.addEventListener("click",load);load();
