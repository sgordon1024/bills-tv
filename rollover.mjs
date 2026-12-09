const ROOT="https://site.api.espn.com/apis/site/v2/sports/football/nfl";
const HOUR=3600000;
const fallback={
 buf:[
 ["401873105","2026-12-06T21:25Z","Bills at Patriots",true,"post"],
 ["401873122","2026-12-14T01:20Z","Bills at Packers",true],
 ["401873126","2026-12-20T01:20Z","Bears at Bills",true],
 ["401873142","2026-12-25T21:30Z","Bills at Broncos",true],
 ["401873161","2027-01-03T18:00Z","Bills at Dolphins",true],
 ["401873181","2027-01-10T05:00Z","Jets at Bills",false]],
 pit:[
 ["401873107","2026-12-07T01:20Z","Texans at Steelers",true,"post"],
 ["401873123","2026-12-15T01:15Z","Steelers at Jaguars",true],
 ["401873128","2026-12-20T18:00Z","Ravens at Steelers",true],
 ["401873144","2026-12-27T05:00Z","Panthers at Steelers",false],
 ["401873166","2027-01-03T18:00Z","Steelers at Titans",true],
 ["401873183","2027-01-10T05:00Z","Steelers at Ravens",false]]
};

export function normalize(event, team, observed) {
 const c=event?.competitions?.[0];
 const sides=c?.competitors??[];
 if(!sides.some(s=>s.team?.abbreviation?.toLowerCase()===team))return null;
 const names=["away","home"].map(side=>{const t=sides.find(s=>s.homeAway===side)?.team;return t?.abbreviation==="WSH"?"Commanders":t?.nickname??t?.shortDisplayName;});
 const kickoff=Date.parse(c.date??event.date);
 const id=String(event.id);
 if(!names.every(n=>typeof n==="string"&&n.length<=35)||!Number.isFinite(kickoff)||!/^\d+$/.test(id))return null;
 const type=c.status?.type??event.status?.type??{};
 const code=type.name??"";
 const state=type.completed||/CANCEL|ABANDON|FORFEIT/.test(code)||type.state==="post"&&!/POSTPON/.test(code)?"post":/POSTPON|SUSPEND|DELAY/.test(code)?"pending":type.state==="in"?"in":"pre";
 const confirmed=event.timeValid!==false&&c.timeValid!==false&&!c.status?.isTBDFlex&&!/\bTBD\b/i.test(type.detail??"");
 return {id,kickoff,matchup:names.join(" at "),state,confirmed,observed};
}

export function merge(...groups){
 const map=new Map();
 for(const games of groups)for(const row of games){
  const old=map.get(row.id);
  if(old?.state==="post"&&row.state!=="post"&&old.kickoff===row.kickoff)continue;
  if(old?.state==="in"&&row.state==="pre"&&old.kickoff===row.kickoff&&old.observed>row.observed-180000)continue;
  map.set(row.id,row);
 }
 return [...map.values()];
}

export function pick(rows,now){
 const sorted=rows.filter(r=>r.state!=="post").sort((a,b)=>a.kickoff-b.kickoff);
 const live=sorted.find(r=>r.state==="in" && now-r.observed<180000 && (r.kickoff>now-24*HOUR));
 if(live)return {...live,phase:"live"};
 const unresolved=sorted.find(r=>r.confirmed&&r.kickoff<=now&&r.kickoff>now-8*HOUR);
 if(unresolved)return {...unresolved,phase:unresolved.state==="pending"?"pending":"checking"};
 const next=sorted.find(r=>r.kickoff>now-(r.confirmed?0:36*HOUR)&&r.state!=="pending");
 return next?{...next,phase:next.confirmed?"upcoming":"tbd"}:null;
}

export function knownGames(team){
 return fallback[team].map(([id,date,matchup,confirmed,state="pre"])=>({id,kickoff:Date.parse(date),matchup,confirmed,state,observed:0}));
}

export function cachedGames(team){
 try{
  const rows=JSON.parse(localStorage.getItem("gametv.schedule.v1."+team)??"[]");
  return Array.isArray(rows)?rows.filter(r=>r&&/^\d+$/.test(r.id)&&typeof r.matchup==="string"&&Number.isFinite(r.kickoff)):[];
 }catch{return [];}
}

async function request(path,team){
 try{
  const r=await fetch(ROOT+path,{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(7000)});
  if(!r.ok)return [];
  const p=await r.json(),seen=Math.min(Date.now(),Date.parse(p.timestamp)||Date.now());
  return (p.events??[]).map(e=>normalize(e,team,seen)).filter(Boolean);
 }catch{return [];}
}

export async function fetchGames(team,old){
 const d=new Date(),month=d.getUTCMonth()+1,year=d.getUTCFullYear(),season=month<=2?year-1:year;
 const types=month<=2||month===12?[2,3]:[1,2];
 const groups=await Promise.all([...types.map(type=>request("/teams/"+team+"/schedule?season="+season+"&seasontype="+type,team)),request("/scoreboard",team)]);
 if(!groups.some(group=>group.length))return old;
 const rows=merge(old,...groups).filter(r=>r.kickoff>Date.now()-21*24*HOUR);
 try{localStorage.setItem("gametv.schedule.v1."+team,JSON.stringify(rows));}catch{}
 return rows;
}
