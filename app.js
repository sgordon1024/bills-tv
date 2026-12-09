import {knownGames,cachedGames,merge,pick,fetchGames} from "./rollover.mjs?v=1";
"use strict";
(async()=>{
 const status=document.getElementById("status"), watch=document.getElementById("watch"), cast=document.getElementById("cast");
 const steelers=new URLSearchParams(location.search).get("team")==="steelers";
 document.documentElement.dataset.team=steelers?"steelers":"bills";
 document.getElementById("team-mark").textContent=steelers?"S":"B";
 if(steelers)document.querySelector('meta[name="theme-color"]')?.setAttribute("content","#121212");
 const active=document.getElementById(steelers?"team-steelers":"team-bills");
 if(steelers){document.getElementById("team-bills").removeAttribute("aria-current");active.setAttribute("aria-current","page");document.title="Steelers TV";document.getElementById("app-label").textContent="Steelers TV";document.getElementById("teams").textContent="Steelers";const time=document.getElementById("kickoff");time.textContent="";time.removeAttribute("datetime");}
 const share=document.getElementById("share-team"), shareResult=document.getElementById("share-result"), manual=document.getElementById("share-link");
 const shareUrl=new URL("./",location.href);
 if(steelers)shareUrl.searchParams.set("team","steelers");
 const shareTitle=steelers?"Steelers TV":"Bills TV";
 share.addEventListener("click",async()=>{
  shareResult.textContent="";manual.hidden=true;
  if(typeof navigator.share==="function"){
   try{await navigator.share({title:shareTitle,url:shareUrl.href});return;}
   catch(error){if(error?.name==="AbortError")return;}
  }
  if(navigator.clipboard?.writeText){
   try{await navigator.clipboard.writeText(shareUrl.href);shareResult.textContent=shareTitle+" link copied.";return;}catch{}
  }
  manual.value=shareUrl.href;manual.hidden=false;manual.focus();manual.select();shareResult.textContent="Select and copy this link.";
 });
 const title=document.getElementById("teams");
 function fitTitle(){
  const width=title.clientWidth;
  const lines=[...title.querySelectorAll(".match-away,.match-home")];
  if(!width||!lines.length)return;
  const landscape=window.innerWidth>window.innerHeight&&window.innerHeight<=500;
  const min=34,max=Math.max(min,Math.floor(Math.min(240,window.innerHeight*(landscape?.235:.275))));
  title.style.fontSize="";
  title.classList.add("fit");
  for(const line of lines){
   line.classList.remove("match-wrap");
   const fits=px=>{
    line.style.fontSize=px+"px";
    return line.getBoundingClientRect().width<=width-.5;
   };
   if(!fits(min)){
    line.classList.add("match-wrap");
    continue;
   }
   let lo=min,hi=max;
   while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(fits(mid))lo=mid;else hi=mid-1;}
   line.style.fontSize=lo+"px";
  }
 }
 window.addEventListener("resize",fitTitle,{passive:true});
 document.fonts?.ready.then(fitTitle);
 fitTitle();
 const kickoffNode=document.getElementById("kickoff");
 const countdown=document.getElementById("kickoff-countdown"),remaining=document.getElementById("kickoff-remaining");
 const team=steelers?"pit":"buf";
 const official=steelers?"https://www.steelers.com/schedule/":"https://www.buffalobills.com/watch-live-games/how-to-watch";
 const allowedHosts=["peacocktv.com","paramountplus.com","netflix.com","espn.com","primevideo.com","nbcsports.com","foxsports.com","cbssports.com","nfl.com","youtube.com","buffalobills.com","steelers.com"];
 let rows=merge(knownGames(team),cachedGames(team)), record=null, loading=false, lastMatch, castUntil=0;
 const timeFormat=new Intl.DateTimeFormat("en-US",{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZone:"America/Los_Angeles",timeZoneName:"short"});
 function setText(node,value){if(node.textContent!==value)node.textContent=value;}
 function paintTitle(match){
  if(match===lastMatch)return;
  lastMatch=match;
  const parts=match?.split(" at ");
  if(parts?.length===2){
   const away=document.createElement("span"),home=document.createElement("span"),at=document.createElement("small");
   away.className="match-away";away.textContent=parts[0];home.className="match-home";at.textContent="at";
   home.append(at," "+parts[1]);title.replaceChildren(away,home);fitTitle();
  }else{title.textContent=steelers?"Steelers":"Bills";title.style.fontSize="";}
  document.title=match?match+" | "+shareTitle:shareTitle;
 }
 function authorizedRecord(game,now){
  if(!record||!game?.confirmed||record.matchup!==game.matchup||Date.parse(record.kickoff)!==game.kickoff)return null;
  const verified=Date.parse(record.verifiedAt),until=Date.parse(record.expiresAt);
  if(!(verified>=game.kickoff-3600000&&now>=game.kickoff-3600000&&verified<=now&&now<until&&until-game.kickoff<=5*3600000))return null;
  try{
   const url=new URL(record.watchUrl);
   if(url.protocol!=="https:"||url.username||url.password||!allowedHosts.some(h=>url.hostname===h||url.hostname.endsWith("."+h)))return null;
   return {url,until};
  }catch{return null;}
 }
 function render(){
  const now=Date.now(),game=pick(rows,now),feed=authorizedRecord(game,now);
  paintTitle(game?.matchup);
  const kickoff=game?.kickoff;
  if(game?.confirmed){
   kickoffNode.dateTime=new Date(kickoff).toISOString();
   setText(kickoffNode,timeFormat.format(new Date(kickoff)));
  }else{
   kickoffNode.removeAttribute("datetime");
   setText(kickoffNode,game?"Kickoff time TBD":"");
  }
  countdown.hidden=game?.phase!=="upcoming";
  if(!countdown.hidden){
   const seconds=Math.max(0,Math.ceil((kickoff-now)/1000));
   const parts=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(x=>String(x).padStart(2,"0"));
   setText(remaining,parts.join(":"));
  }
  const gameWindow=!!game&&(game.phase==="live"||game.phase==="checking");
  watch.hidden=!(feed||gameWindow);
  if(feed||gameWindow)watch.href=feed?.url.href??official;else watch.removeAttribute("href");
  setText(watch,feed?"Watch game":"Official viewing options");
  cast.hidden=!feed;
  castUntil=feed?.until??0;
  if(feed)cast.href="wvc-x-callback://open?url="+encodeURIComponent(feed.url.href);else cast.removeAttribute("href");
  const message=!game?"No next game announced yet. This page checks automatically.":
   feed?"Official game link verified.":
   game.phase==="pending"?"Game delayed or postponed. Checking for an update.":
   game.phase==="tbd"?"The countdown will start once kickoff is announced.":
   game.phase==="live"?"Game in progress.":
   game.phase==="checking"?"Kickoff has passed. Checking game status.":
   "Counting down to the next game.";
  setText(status,message);
 }
 cast.addEventListener("click",event=>{if(!castUntil||Date.now()>=castUntil){event.preventDefault();render();}});
 async function refreshRecord(){
  try{
   const path=new URL(steelers?"./steelers.json":"./game.json",location.href);
   const r=await fetch(path.href,{cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(7000)});
   if(r.ok)record=await r.json();
  }catch{}
 }
 async function refresh(){
  if(loading||document.visibilityState==="hidden")return;
  loading=true;
  try{[rows]=await Promise.all([fetchGames(team,rows),refreshRecord()]);}
  finally{loading=false;render();}
 }
 function checkVisible(){render();void refresh();}
 window.addEventListener("pageshow",checkVisible);
 document.addEventListener("visibilitychange",checkVisible);
 window.addEventListener("online",checkVisible);
 setInterval(render,1000);
 setInterval(refresh,30000);
 checkVisible();
})();
