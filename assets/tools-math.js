export function calculate(kind,v){
  if(Object.values(v).some(n=>!Number.isFinite(n)||n<0)) throw new RangeError("invalid");
  switch(kind){
    case "ownership":{
      if(!Number.isInteger(v.months)||v.months<1)throw new RangeError("invalid");
      const upfront=v.price+v.upkeep*v.months, owned=upfront-v.resale, subscribed=v.setup+v.subscription*v.months;
      return {upfront,owned,subscribed,difference:subscribed-owned};
    }
    case "consumer":{
      if(!Number.isInteger(v.people)||v.people<1||v.redirect>100)throw new RangeError("invalid");
      const monthly=v.people*v.spend*v.redirect/100;
      return {monthly,annual:monthly*12,personal:v.spend*v.redirect/100,total:v.people*v.spend};
    }
    case "unio":{
      if(v.retain>20||v.ownCapital>v.capital||v.ownHours>v.hours)throw new RangeError("invalid");
      const retained=v.surplus*v.retain/100, available=v.surplus-retained, pool=available/2;
      const capitalShare=v.capital?pool*v.ownCapital/v.capital:0;
      const workerShare=v.hours?pool*v.ownHours/v.hours:0;
      return {retained,available,pool,capitalShare,workerShare,personal:capitalShare+workerShare,missingCapital:!v.capital,missingHours:!v.hours};
    }
    case "time":{
      if(v.income<=0||v.week<=0)throw new RangeError("invalid");
      const monthlyHours=v.week*52/12, hourly=v.income/monthlyHours;
      const categories=["housing","food","transport","other"].map(key=>v[key]/hourly);
      const total=categories.reduce((s,n)=>s+n,0);
      return {hourly,monthlyHours,categories,total,remaining:monthlyHours-total,percent:total/monthlyHours*100};
    }
    default: throw new RangeError("unknown");
  }
}
