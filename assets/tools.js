import {calculate} from './tools-math.js';
const es=document.documentElement.lang==="es", lang=es?"es":"en-GB", tr=(en,sp)=>es?sp:en;
const form=document.querySelector("#calculator"), dest=document.querySelector("#tool-results");
const fmt=(v,d=1)=>new Intl.NumberFormat(lang,{maximumFractionDigits:d}).format(v);
const hours=v=>fmt(v)+" "+tr("h","h");
const money=v=>new Intl.NumberFormat(lang,{style:"currency",currency:form.querySelector("#currency").value,currencyDisplay:"code",maximumFractionDigits:2}).format(Math.abs(v)<.005?0:v);
function el(tag,cls,content){const e=document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e;}
function line(parent,label,value){const row=el("div","result-row");row.append(el("span","",label),el("strong","",value));parent.append(row);}
function meter(parent,percentage){const m=el("div","result-meter"),bar=el("span");bar.style.width=Math.min(100,Math.max(0,percentage))+"%";m.setAttribute("aria-hidden","true");m.append(bar);parent.append(m);}
function highlight(parent,value,caption){parent.append(el("strong","result-highlight",value),el("p","result-caption",caption));}
function render(){
  const d={};let valid=true;
  for(const i of form.querySelectorAll("input[type=number]")){
    d[i.name]=i.valueAsNumber;
    if(!i.checkValidity()||!Number.isFinite(d[i.name]))valid=false;
  }
  const kind=form.dataset.kind;dest.replaceChildren();
  if(!valid){dest.append(el("p","result-empty",tr("Enter a valid value in every field to see your result.","Introduce un valor válido en cada campo para ver el resultado.")));return;}
  let a;try{a=calculate(kind,d);}catch{dest.append(el("p","result-empty",tr("Check the inputs. Your own units or hours cannot exceed the total.","Revisa los valores. Tus unidades u horas no pueden superar el total.")));return;}
  if(kind==="ownership"){
    const equal=Math.abs(a.difference)<.005;
    highlight(dest,money(Math.abs(a.difference)),equal?tr("No difference in estimated net cost","Sin diferencia de costo neto estimado"):a.difference>0?tr("Estimated savings from owning outright","Ahorro estimado al comprar"):tr("Estimated savings from subscribing","Ahorro estimado al suscribirse"));
    const max=Math.max(1,a.owned,a.subscribed);
    line(dest,tr("Net cost of owning","Costo neto de tenerlo"),money(a.owned));meter(dest,a.owned/max*100);
    line(dest,tr("Total cost of subscribing","Costo total de suscripción"),money(a.subscribed));meter(dest,a.subscribed/max*100);
    line(dest,tr("Ownership cost before resale","Costo antes de reventa"),money(a.upfront));
    line(dest,tr("Estimated resale proceeds","Ingresos estimados por reventa"),money(d.resale));
    line(dest,tr("Period","Período"),fmt(d.months,0)+" "+tr("months","meses"));
  }else if(kind==="consumer"){
    highlight(dest,money(a.annual),tr("Estimated existing spending redirected per year","Gasto habitual estimado redirigido al año"));
    line(dest,tr("Redirected each month","Redirigido cada mes"),money(a.monthly));meter(dest,a.total?a.monthly/a.total*100:0);
    line(dest,tr("Per participant each month","Por participante cada mes"),money(a.personal));
    line(dest,tr("Total existing spending per month","Gasto habitual colectivo al mes"),money(a.total));
    line(dest,tr("Share of existing spending","Porción del gasto habitual"),fmt(d.redirect)+"%");
  }else if(kind==="unio"){
    highlight(dest,money(a.personal),tr("Illustrative personal share for this period","Parte individual ilustrativa de este período"));
    line(dest,tr("Retained for expansion","Retenido para expansión"),money(a.retained));
    line(dest,tr("Total surplus available to distribute","Excedente total disponible para repartir"),money(a.available));
    line(dest,tr("Capital participant pool","Fondo de participantes de capital"),money(a.pool));
    line(dest,tr("Worker pool","Fondo de trabajadores"),money(a.pool));
    line(dest,tr("Your estimated capital share","Tu parte estimada de capital"),money(a.capitalShare));
    line(dest,tr("Your estimated worker share","Tu parte estimada de trabajo"),money(a.workerShare));
    if(a.missingCapital||a.missingHours)dest.append(el("p","result-caption",tr("A pool with no eligible units cannot be allocated; no redistribution is assumed.","Un fondo sin unidades elegibles no se puede asignar; no se supone una redistribución.")));
  }else if(kind==="time"){
    highlight(dest,hours(a.total),tr("Estimated paid work needed each month","Trabajo pagado estimado necesario cada mes"));
    line(dest,tr("Share of monthly paid work","Porción del trabajo pagado mensual"),fmt(a.percent)+"%");meter(dest,a.percent);
    line(dest,tr("Estimated net hourly pay","Ingreso neto estimado por hora"),money(a.hourly));
    const labels=[tr("Housing and utilities","Vivienda y servicios"),tr("Food","Alimentación"),tr("Transport","Transporte"),tr("Other","Otros gastos")];
    a.categories.forEach((val,i)=>{line(dest,labels[i],hours(val));meter(dest,val/a.monthlyHours*100);});
    line(dest,a.remaining>=0?tr("Paid hours left after these costs","Horas pagadas restantes tras estos costos"):tr("Extra hours equivalent to shortfall","Horas adicionales equivalentes al déficit"),hours(Math.abs(a.remaining)));
  }
}
if(form){
  form.addEventListener("input",render);
  form.addEventListener("change",render);
  form.addEventListener("submit",e=>{e.preventDefault();render();});
  form.addEventListener("reset",()=>queueMicrotask(render));
  render();
}
const share=document.querySelector("[data-share]");
if(share){share.addEventListener("click",async()=>{
  const url=document.querySelector('link[rel=canonical]').href;
  try{if(navigator.share){await navigator.share({title:document.title,url});}else{await navigator.clipboard.writeText(url);share.textContent=tr("Link copied","Enlace copiado");}}
  catch(e){if(e.name!=="AbortError"){document.querySelector("[data-share-status]").textContent=url;}}
});}
