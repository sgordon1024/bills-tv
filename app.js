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
 const countdown=document.getElementById("kickoff-countdown"),remaining=document.getElementById("kickoff-remaining");
 let clockId=null,expiryTimer=null,activeUntil=0,latestMatch=null,loading=false,generation=0;
 function hideCountdown(){countdown.hidden=true;if(clockId!==null){clearInterval(clockId);clockId=null;}}
 function hideActions(){
  watch.hidden=true;watch.removeAttribute("href");cast.hidden=true;cast.removeAttribute("href");
  activeUntil=0;if(expiryTimer!==null){clearTimeout(expiryTimer);expiryTimer=null;}
 }
 function hideExpired(){
  if(activeUntil&&Date.now()>=activeUntil){hideActions();status.textContent="The verified link has expired.";return true;}
  return false;
 }
 for(const action of [watch,cast])action.addEventListener("click",event=>{if(hideExpired()||!activeUntil)event.preventDefault();});
 async function refreshFeed(){
 if(loading)return;loading=true;
 try {
  const path=new URL(steelers?"./steelers.json":"./game.json",location.href);
  path.searchParams.set("fresh",String(Date.now())+"-"+(++generation));
  const r=await fetch(path.href,{cache:"no-store",credentials:"omit"});if(!r.ok)return;
  const g=await r.json();
  hideCountdown();
  if(typeof g.matchup==="string" && g.matchup.length<=70 && g.matchup!==latestMatch) {
    const h=document.getElementById("teams"), parts=g.matchup.split(" at ");
    if(parts.length===2) {
     const away=document.createElement("span"),home=document.createElement("span"),at=document.createElement("small");
     away.className="match-away";away.textContent=parts[0];home.className="match-home";at.textContent="at";
     home.append(at," "+parts[1]);h.replaceChildren(away,home);latestMatch=g.matchup;fitTitle();
    }
  }
  const kickoff=Date.parse(g.kickoff),now=Date.now(), verified=Date.parse(g.verifiedAt), until=Date.parse(g.expiresAt);
  if(Number.isFinite(kickoff)) {
    const t=document.getElementById("kickoff");t.dateTime=g.kickoff;
    t.textContent=new Intl.DateTimeFormat("en-US",{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZone:"America/Los_Angeles",timeZoneName:"short"}).format(new Date(kickoff));
  }
  function updateCountdown(){
   const seconds=Math.max(0,Math.ceil((kickoff-Date.now())/1000));
   if(seconds===0){hideCountdown();status.textContent="Kickoff has passed. No verified feed yet.";return;}
   const parts=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(x=>String(x).padStart(2,"0"));
   remaining.textContent=parts.join(":");
  }
  const valid=typeof g.watchUrl==="string"&&Number.isFinite(kickoff)&&Number.isFinite(verified)&&Number.isFinite(until)
   &&verified>=kickoff-3600000&&now>=kickoff-3600000&&verified<=now&&now<until&&until-kickoff<=5*3600000;
  let url=null;
  if(valid){try{const candidate=new URL(g.watchUrl);if(candidate.protocol==="https:"&&!candidate.username&&!candidate.password&&candidate.origin!==location.origin)url=candidate;}catch{}}
  if(!url){
   hideActions();
   if(Number.isFinite(kickoff)&&now<kickoff){
    status.textContent="Watch appears when a feed is verified.";
    countdown.hidden=false;updateCountdown();if(!countdown.hidden)clockId=setInterval(updateCountdown,1000);
   }else if(Number.isFinite(kickoff)){
    status.textContent=Number.isFinite(until)&&now>=until?"The verified link has expired.":"Kickoff has passed. Checking for a verified feed.";
   }
   return;
  }
  watch.href=url.href;watch.hidden=false;
  cast.href="wvc-x-callback://open?url="+encodeURIComponent(url.href);cast.hidden=false;
  status.textContent=now<kickoff?"Pregame feed verified. Tap Watch game, then Play.":"This game feed was verified. Tap Watch game, then Play.";
  activeUntil=until;if(expiryTimer!==null)clearTimeout(expiryTimer);
  expiryTimer=setTimeout(hideExpired,Math.max(0,until-Date.now()));
 } catch{}finally{loading=false;}
 }
 function checkVisible(){hideExpired();if(document.visibilityState!=="hidden")void refreshFeed();}
 window.addEventListener("pageshow",checkVisible);
 document.addEventListener("visibilitychange",checkVisible);
 setInterval(checkVisible,20000);
 await refreshFeed();
})();
