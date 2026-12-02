const D=864e5,$=id=>document.getElementById(id);
const now=new Date();
const today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
let language='en';
const parse=s=>{const[a,b,c]=s.split('-').map(Number);return Date.UTC(a,b-1,c)};
const iso=t=>new Date(t).toISOString().slice(0,10);
const locale=()=>language==='ar'?'ar-u-ca-gregory':'en-GB';
const fmt=t=>new Date(t).toLocaleDateString(locale(),{weekday:'short',day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const fs=t=>new Date(t).toLocaleDateString(locale(),{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
const KEY='vac-planner-v2';
const THEME_KEY='vac-planner-theme';
const LANG_KEY='vac-planner-language';
const TEXT={
  en:{
    pageTitle:'Military Service and Vacation Planner',intro:'Update your details to see your schedule recalculate automatically.',
    name:'Your name',optional:'Optional',cycle:'Service and vacation cycle',cycle217:'21 days service + 7 days vacation',cycle147:'14 days service + 7 days vacation',cycle77:'7 days service + 7 days vacation',cycle138:'13 days service + 8 days vacation',
    serviceStart:'Military service start date',serviceStartHint:'The first day of your military service.',serviceEnd:'Military service end date',serviceEndHint:'Counted as your last day of service.',returnDate:'Date you returned from your last vacation',returnHint:'This is your first service day after vacation.',
    themeLight:'Light theme',themeDark:'Dark theme',switchLight:'Switch to light theme',switchDark:'Switch to dark theme',language:'Language',
    planner:'Military service & vacation planner',namedPlanner:"{name}'s service & vacation planner",
    allDates:'Please fill in all the dates.',startBeforeEnd:'Your service start date must be before your service end date.',endInPast:'Your service end date is in the past. Choose a future date.',
    serviceProgress:'Military service progress',completed:'completed',daysDone:'days completed',daysRemaining:'service days remaining',notStarted:'Your military service has not started yet.',
    timeUntil:'Time until military service ends {date}',daysLeft:'days left',weeksLeft:'weeks left',monthsLeft:'months left',serviceDaysLeft:'service days left',vacationDaysLeft:'vacation days left',
    scheduleNote:'Counted from today ({today}) to your service end date, both included. Outside February 2027, vacation starts follow Tuesday alignment. In February 2027, the cycle is 7 service days followed by 7 vacation days, starting February 1.',
    onVacation:'You are on vacation now',untilService:'until your military service ends',untilBack:'until you return to service',backAfter:'Return to service after your service end date',backOn:'Return to service on {date}',
    nextVacation:'On military service now. Next vacation in {days} days',noVacation:'No more vacation before your service ends',vacationStarts:'until your vacation starts',vacationDays:'vacation days',
    rightNow:'Right now',    cycleComparison:'Cycle comparison',cycleName:'Cycle',service:'Service',serviceDays:'Service days',off:'Vacation share',highlighted:'Your cycle is highlighted.',
    vacationsByMonth:'Vacation days each month',month:'Month',vacationDates:'Vacation dates',calendar:'Calendar',today:'Today',serviceEndLegend:'Service end',
    none:'None',hours:'hours',untilLabel:'until {event}',days:'days',minutes:'minutes',
    dows:['S','M','T','W','T','F','S']
  },
  ar:{
    pageTitle:'مخطط الخدمة العسكرية والإجازات',intro:'حدّث بياناتك لعرض جدولك المحدّث تلقائيًا.',
    name:'اسمك',optional:'اختياري',cycle:'نظام الخدمة والإجازة',cycle217:'٢١ يوم خدمة + ٧ أيام إجازة',cycle147:'١٤ يوم خدمة + ٧ أيام إجازة',cycle77:'٧ أيام خدمة + ٧ أيام إجازة',cycle138:'١٣ يوم خدمة + ٨ أيام إجازة',
    serviceStart:'تاريخ بدء الخدمة العسكرية',serviceStartHint:'أول يوم في خدمتك العسكرية.',serviceEnd:'تاريخ انتهاء الخدمة العسكرية',serviceEndHint:'يُحتسب هذا اليوم آخر يوم في الخدمة.',returnDate:'تاريخ العودة من آخر إجازة',returnHint:'هذا هو أول يوم خدمة بعد الإجازة.',
    themeLight:'الوضع الفاتح',themeDark:'الوضع الداكن',switchLight:'التبديل إلى الوضع الفاتح',switchDark:'التبديل إلى الوضع الداكن',language:'اللغة',
    planner:'مخطط الخدمة العسكرية والإجازات',namedPlanner:'خطة الخدمة والإجازات لـ {name}',
    allDates:'يرجى إدخال جميع التواريخ.',startBeforeEnd:'يجب أن يسبق تاريخ بدء الخدمة تاريخ انتهائها.',endInPast:'تاريخ انتهاء الخدمة في الماضي. اختر تاريخًا مستقبليًا.',
    serviceProgress:'تقدّم الخدمة العسكرية',completed:'مكتمل',daysDone:'أيام مكتملة',daysRemaining:'أيام الخدمة المتبقية',notStarted:'لم تبدأ خدمتك العسكرية بعد.',
    timeUntil:'الوقت المتبقي حتى انتهاء الخدمة العسكرية: {date}',daysLeft:'يومًا متبقيًا',weeksLeft:'أسابيع متبقية',monthsLeft:'أشهر متبقية',serviceDaysLeft:'أيام الخدمة المتبقية',vacationDaysLeft:'أيام الإجازة المتبقية',
    scheduleNote:'الحساب من اليوم ({today}) إلى تاريخ انتهاء الخدمة، مع احتساب اليومين. خارج فبراير ٢٠٢٧ تبدأ الإجازة وفق محاذاة يوم الثلاثاء. في فبراير ٢٠٢٧ يتكوّن النظام من ٧ أيام خدمة ثم ٧ أيام إجازة، بدءًا من ١ فبراير.',
    onVacation:'أنت في إجازة الآن',untilService:'حتى انتهاء خدمتك العسكرية',untilBack:'حتى عودتك إلى الخدمة',backAfter:'العودة إلى الخدمة بعد انتهاء خدمتك',backOn:'العودة إلى الخدمة في {date}',
    nextVacation:'أنت في الخدمة العسكرية الآن. الإجازة القادمة بعد {days} يومًا',noVacation:'لا توجد إجازة أخرى قبل انتهاء الخدمة',vacationStarts:'حتى بدء إجازتك',vacationDays:'أيام إجازة',
    rightNow:'حالتك الآن',cycleComparison:'مقارنة الأنظمة',cycleName:'النظام',service:'الخدمة',serviceDays:'أيام الخدمة',off:'نسبة الإجازة',highlighted:'النظام الذي اخترته مميز.',
    vacationsByMonth:'أيام الإجازة كل شهر',month:'الشهر',vacationDates:'تواريخ الإجازة',calendar:'التقويم',today:'اليوم',serviceEndLegend:'انتهاء الخدمة',
    none:'لا يوجد',hours:'ساعة',untilLabel:'حتى {event}',days:'يوم',minutes:'دقيقة',
    dows:['ح','ن','ث','ر','خ','ج','س']
  }
};
const t=(key,values={})=>(TEXT[language][key]||TEXT.en[key]||key).replace(/\{(\w+)\}/g,(_,name)=>values[name]??'');

try{const s=JSON.parse(localStorage.getItem(KEY)||'null');if(s)for(const k in s)if($(k)&&s[k])$(k).value=s[k]}catch(e){}
try{if(localStorage.getItem(THEME_KEY)==='light')document.documentElement.dataset.theme='light'}catch(e){}
try{if(localStorage.getItem(LANG_KEY)==='ar')language='ar'}catch(e){}
if(!$('adate').value)$('adate').value=iso(today);
if(!$('pat').value)$('pat').selectedIndex=0;
const themeToggle=$('themeToggle');
const languageToggle=$('languageToggle');
function syncThemeButton(){
  const light=document.documentElement.dataset.theme==='light';
  themeToggle.textContent=t(light?'themeDark':'themeLight');
  themeToggle.setAttribute('aria-label',t(light?'switchDark':'switchLight'));
}
syncThemeButton();
themeToggle.addEventListener('click',()=>{
  const light=document.documentElement.dataset.theme!=='light';
  document.documentElement.dataset.theme=light?'light':'dark';
  try{localStorage.setItem(THEME_KEY,light?'light':'dark')}catch(e){}
  syncThemeButton();
});
function applyLanguage(){
  languageToggle.value=language;
  languageToggle.setAttribute('aria-label',t('language'));
  document.documentElement.lang=language;
  document.documentElement.dir=language==='ar'?'rtl':'ltr';
  document.title=t('pageTitle');
  document.querySelectorAll('[data-i18n]').forEach(el=>{el.textContent=t(el.dataset.i18n)});
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el=>{el.placeholder=t(el.dataset.i18nPlaceholder)});
  syncThemeButton();
}
languageToggle.addEventListener('change',()=>{
  language=languageToggle.value==='ar'?'ar':'en';
  try{localStorage.setItem(LANG_KEY,language)}catch(e){}
  applyLanguage();
  calc();
});

const FEB_START=Date.UTC(2027,1,1),FEB_END=Date.UTC(2027,2,1);
const mk=(N,V,anchor)=>{const P=N+V,v0=anchor+N*D,vs=v0+((2-new Date(v0).getUTCDay()+7)%7)*D;return t=>(((Math.round((t-vs)/D))%P)+P)%P<V};
const schedule=(N,V,anchor)=>{const normal=mk(N,V,anchor);return t=>t>=FEB_START&&t<FEB_END?Math.floor((t-FEB_START)/D)%14>=7:normal(t)};
function count(isVac,ret){let w=0,v=0;for(let t=today;t<=ret;t+=D)isVac(t)?v++:w++;return{w,v}}

function calc(){
  const err=m=>{$('err').textContent=m;if(m)$('out').hidden=true};
  if(!$('sdate').value||!$('adate').value||!$('rdate').value)return err(t('allDates'));
  const [N,V]=$('pat').value.split('-').map(Number),anchor=parse($('adate').value),ret=parse($('rdate').value);
  const start=parse($('sdate').value);
  if(start>=ret)return err(t('startBeforeEnd'));
  if(ret<today)return err(t('endInPast'));
  err('');
  try{localStorage.setItem(KEY,JSON.stringify({name:$('name').value,pat:$('pat').value,sdate:$('sdate').value,adate:$('adate').value,rdate:$('rdate').value}))}catch(e){}
  const nm=$('name').value.trim();
  $('title').textContent=nm?t('namedPlanner',{name:nm}):t('planner');

  const isVac=schedule(N,V,anchor);
  const days=Math.round((ret-today)/D)+1,weeks=Math.floor(days/7),rem=days%7;
  const c=count(isVac,ret);
  const total=Math.round((ret-start)/D)+1,done=Math.max(0,Math.min(total,Math.round((today-start)/D))),left=total-done,pct=Math.round(done/total*1000)/10;
  const e1=new Date(today),e2=new Date(ret+D);
  let mo=(e2.getUTCFullYear()-e1.getUTCFullYear())*12+e2.getUTCMonth()-e1.getUTCMonth();
  if(e2.getUTCDate()<e1.getUTCDate())mo--;
  const mday=Math.round((ret+D-Date.UTC(e1.getUTCFullYear(),e1.getUTCMonth()+mo,e1.getUTCDate()))/D);

  const onVacation=isVac(today);
  let status='',cdT,cdL;
  if(onVacation){let e=today;while(e<ret&&isVac(e+D))e+=D;cdT=e+D;cdL=e>=ret?t('untilService'):t('untilBack');
    status=`<span class="dot"></span><div><b>${t('onVacation')}</b><br><span class="tag">${fmt(today)} to ${fmt(e)}</span><br>${e>=ret?t('backAfter'):t('backOn',{date:fmt(e+D)})}</div>`}
  else{let s=today;while(s<=ret&&!isVac(s))s+=D;
    cdT=s>ret?ret+D:s;cdL=s>ret?t('untilService'):t('vacationStarts');
    if(s>ret)status=`<span class="dot w"></span><div><b>${t('noVacation')}</b></div>`;
    else{let e=s;while(e<ret&&isVac(e+D))e+=D;
      status=`<span class="dot w"></span><div><b>${t('nextVacation',{days:Math.round((s-today)/D).toLocaleString(locale())})}</b><br><span class="tag">${fmt(s)} to ${fmt(e)}</span><br>${(Math.round((e-s)/D)+1).toLocaleString(locale())} ${t('vacationDays')}</div>`}}

  const mm={};
  const periodStart=Math.min(start,today);
  for(let x=periodStart;x<=ret;x+=D){
    const d=new Date(x),k=d.getUTCFullYear()*12+d.getUTCMonth();
    const m=mm[k]||(mm[k]={y:d.getUTCFullYear(),m:d.getUTCMonth(),w:0,v:0,r:[]});
    if(x>=start){
      if(isVac(x)){m.v++;const l=m.r[m.r.length-1];(l&&l[1]===x-D)?l[1]=x:m.r.push([x,x])}else m.w++;
    }
  }
  const keys=Object.keys(mm).map(Number).sort((a,b)=>a-b);
  const rows=keys.map(k=>{const m=mm[k];
    const n=new Date(Date.UTC(m.y,m.m,1)).toLocaleDateString(locale(),{month:'long',year:'numeric',timeZone:'UTC'});
    const ended=Date.UTC(m.y,m.m+1,0)<today;
    const rg=m.r.length?m.r.map(r=>r[0]===r[1]?fs(r[0]):fs(r[0])+' – '+fs(r[1])).join(', '):t('none');
    return `<tr><td>${n}${ended?' <span class="done" aria-label="Month completed">&#10003;</span>':''}</td><td class="tag">${rg}</td><td class="num">${m.v.toLocaleString(locale())}</td><td class="num">${m.w.toLocaleString(locale())}</td></tr>`}).join('');

  const cmp=[[21,7],[14,7],[7,7],[13,8]].map(([n,v])=>{const r=count(schedule(n,v,anchor),ret);
    return `<tr class="${n===N&&v===V?'sel':''}"><td>${n.toLocaleString(locale())} + ${v.toLocaleString(locale())}</td><td class="num">${r.w.toLocaleString(locale())}</td><td class="num">${r.v.toLocaleString(locale())}</td><td class="num">${Math.round(r.v/(r.w+r.v)*100).toLocaleString(locale())}%</td></tr>`}).join('');

  const wd=TEXT[language].dows;
  const cal=keys.map(k=>{const m=mm[k];
    const first=Date.UTC(m.y,m.m,1),dim=new Date(Date.UTC(m.y,m.m+1,0)).getUTCDate(),off=new Date(first).getUTCDay();
    let h=wd.map(x=>`<div class="h">${x}</div>`).join('')+'<div></div>'.repeat(off);
    for(let i=1;i<=dim;i++){const x=Date.UTC(m.y,m.m,i);
      let cl='d '+(isVac(x)?'v':'w');
      if(x<start||x<today||x>ret)cl+=' x';if(x===today)cl+=' t';if(x===ret)cl='d r';
      h+=`<div class="${cl}">${i.toLocaleString(locale())}</div>`}
    const n=new Date(first).toLocaleDateString(locale(),{month:'long',year:'numeric',timeZone:'UTC'});
    const ended=Date.UTC(m.y,m.m+1,0)<today;
    return `<div class="month"><h3>${n}${ended?' <span class="done" aria-label="Month completed">&#10003;</span>':''}</h3><div class="grid">${h}</div></div>`}).join('');

  $('out').innerHTML=`
  <section class="panel"><h2>${t('serviceProgress')}</h2>
   <div class="pr-top"><span>${fmt(start)}</span><b>${pct.toLocaleString(locale())}% ${t('completed')}</b><span>${fmt(ret)}</span></div>
   <div class="bar"><div class="fill" id="fill" style="width:0"></div></div>
   <div class="pr-bot"><span>${done.toLocaleString(locale())} ${t('daysDone')}</span><span>${left.toLocaleString(locale())} ${t('daysRemaining')}</span></div>
   ${today<start?`<p class="note">${t('notStarted')}</p>`:''}</section>
  <section class="panel"><h2>${t('timeUntil',{date:fmt(ret)})}</h2>
   <div class="stats">
    <div class="stat"><b>${days.toLocaleString(locale())}</b><span>${t('daysLeft')}</span></div>
    <div class="stat"><b>${weeks.toLocaleString(locale())}</b><span>${t('weeksLeft')}${rem?` (+${rem.toLocaleString(locale())} ${t('days')})`:''}</span></div>
    <div class="stat"><b>${mo.toLocaleString(locale())}</b><span>${t('monthsLeft')}${mday?` (+${mday.toLocaleString(locale())} ${t('days')})`:''}</span></div>
    <div class="stat w"><b>${c.w.toLocaleString(locale())}</b><span>${t('serviceDaysLeft')}</span></div>
    <div class="stat v"><b>${c.v.toLocaleString(locale())}</b><span>${t('vacationDaysLeft')}</span></div>
   </div>
   <p class="note">${t('scheduleNote',{today:fmt(today)})}</p></section>
  <div class="two">
   <section class="panel"><h2>${t('rightNow')}</h2><div class="next">${status}</div>
    <div class="cd"><b id="cdh"></b><span id="cdl"></span><span id="cdd"></span></div></section>
   <section class="panel"><h2>${t('cycleComparison')}</h2><div class="scroll"><table>
    <tr><th>${t('cycleName')}</th><th class="num">${t('serviceDays')}</th><th class="num">${t('vacationDays')}</th><th class="num">${t('off')}</th></tr>${cmp}</table></div>
    <p class="note">${t('highlighted')}</p></section>
  </div>
  <section class="panel"><h2>${t('vacationsByMonth')}</h2><div class="scroll"><table>
   <tr><th>${t('month')}</th><th>${t('vacationDates')}</th><th class="num">${t('vacationDays')}</th><th class="num">${t('serviceDays')}</th></tr>${rows}</table></div></section>
  <section class="panel"><h2>${t('calendar')}</h2>
   <div class="legend"><span><i style="background:var(--workbg)"></i>${t('service')}</span><span><i style="background:var(--vacbg)"></i>${t('vacationDays')}</span><span><i style="background:var(--ret)"></i>${t('serviceEndLegend')}</span><span><i style="outline:2px solid #fff;outline-offset:-2px"></i>${t('today')}</span></div>
   <div class="months">${cal}</div></section>`;
  $('out').hidden=false;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{$('fill').style.width=pct+'%'}));
  clearInterval(window.cdTimer);
  const tg=new Date(new Date(cdT).getUTCFullYear(),new Date(cdT).getUTCMonth(),new Date(cdT).getUTCDate());
  const tick=()=>{const ms=Math.max(0,tg-new Date()),h=Math.floor(ms/36e5),dd=Math.floor(h/24),mi=Math.floor(ms/6e4)%60,se=Math.floor(ms/1e3)%60;
    $('cdh').textContent=h.toLocaleString(locale())+' '+t('hours');$('cdl').textContent=cdL;
    $('cdd').textContent=language==='ar'
      ?`${dd.toLocaleString(locale())} يوم، ${(h%24).toLocaleString(locale())} ساعة، ${mi.toLocaleString(locale())} دقيقة، ${se.toLocaleString(locale())} ثانية`
      :`${dd} days, ${h%24} hours, ${mi} minutes, ${se} seconds`};
  tick();window.cdTimer=setInterval(tick,1000);
}
let calcTimer;
const scheduleCalc=()=>{
  clearTimeout(calcTimer);
  calcTimer=setTimeout(calc,150);
};
['name','pat','sdate','adate','rdate'].forEach(id=>{
  $(id).addEventListener('input',scheduleCalc);
  $(id).addEventListener('change',scheduleCalc);
});
applyLanguage();
calc();
