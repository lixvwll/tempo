const STORAGE_KEY='tempo_data_v1';
const THEME_KEY='tempo_theme';

const LECTURE_TYPE='lecture';
const TASK_TYPES=[
  {id:'lecture',name:'Пара',color:'var(--warn)'},
  {id:'code',name:'Код',color:'var(--info)'},
  {id:'music',name:'Музыка',color:'#9C7BD9'},
  {id:'lang',name:'Язык',color:'var(--info)'},
  {id:'walk',name:'Прогулка',color:'var(--good)'},
  {id:'personal',name:'Личное',color:'var(--muted)'},
];

const DEFAULT_HABITS=[
  {id:'h_wake',name:'Подъём вовремя',emoji:'☀',desc:''},
  {id:'h_walk',name:'Прогулка',emoji:'🚶',desc:'Хотя бы 20 минут'},
  {id:'h_read',name:'Чтение',emoji:'📖',desc:'10–15 страниц'},
];

const HABIT_EMOJIS=['☀','🌙','📖','🎵','💻','🏃','🚶','💪','🧘','💧','🥗','📝','🌱','🎯','✨','⭐','🔥','💡','🎨','📚','🌿','☕','🍎','📞'];

const POINTS={
  login:5,
  lectureAttended:10,
  lectureSkipped:-20,
  taskDone:3,
  taskSkipped:-2,
  habitDone:5,
  habitMissed:-2,
  waterCup:2,
  waterGoal:10,
  weightLog:3,
  vacationOn:50,
  fitCheckin:2,
  fitWorkout:10,
  fitRecovery:5,
};

// Пресеты для трекера воды (как в фитнес-приложениях)
const WATER_PRESETS=[
  {icon:'🥛',name:'Стакан',ml:200},
  {icon:'☕',name:'Кружка',ml:350},
  {icon:'🥤',name:'Стакан L',ml:300},
  {icon:'🧃',name:'Бутылка',ml:500},
  {icon:'🍶',name:'Термос',ml:400},
  {icon:'💧',name:'Большая',ml:750},
];
const DEFAULT_WATER_GOAL=2000;

let DATA=null;
let CURRENT_SCREEN='home';
let CURRENT_DAY=null;
let HOME_TIMER=null;
let JOURNAL_DAY=null;
let SCHED_DAY=null;
let WEIGHT_CHART_RANGE='4w'; // '1w','4w','3m','all'
let HABITS_DAY=null;
let EDITING_TASK=null;
let EDITING_LECTURE=null;
let SELECTED_TYPE='personal';
let SELECTED_EMOJI='✨';

function todayKey(d){d=d||new Date();const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,'0'),day=String(d.getDate()).padStart(2,'0');return y+'-'+m+'-'+day;}
function dateFromKey(k){const[y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d);}
function dayOfWeek(d){d=d||new Date();return d.getDay()===0?6:d.getDay()-1;}
function shiftDay(key,delta){const d=dateFromKey(key);d.setDate(d.getDate()+delta);return todayKey(d);}
function timeToMin(t){const[h,m]=t.split(':').map(Number);return h*60+m;}
function minToTime(min){const h=Math.floor(min/60),m=min%60;return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0');}
function fmtDayName(d,short){const long=['понедельник','вторник','среда','четверг','пятница','суббота','воскресенье'];const sh=['пн','вт','ср','чт','пт','сб','вс'];return short?sh[dayOfWeek(d)]:long[dayOfWeek(d)];}
function fmtMonth(d){return['янв','фев','мар','апр','мая','июн','июл','авг','сен','окт','ноя','дек'][d.getMonth()];}
function fmtDate(d){return d.getDate()+' '+fmtMonth(d);}
function relDay(key){const t=todayKey();const y=shiftDay(t,-1);const tm=shiftDay(t,1);if(key===t)return'сегодня';if(key===y)return'вчера';if(key===tm)return'завтра';return null;}

function emptyData(name){
  return{
    name:name||'',
    created:todayKey(),
    lastVisit:null,
    points:0,
    spent:0,          // потрачено в магазине дизайнов; баланс = points − spent
    skin:'tochka',    // включённый дизайн
    skins:['tochka'], // купленные дизайны
    studyMode:false,
    dayGoal:30,
    customDayGoal:false,
    sound:true,       // звуки и вибрация наград
    level:1,          // последний отпразднованный уровень
    goalDays:{},      // дни, когда цель дня взята
    dayDone:{},       // дни, когда «Итог дня» забран
    chests:{},        // открытые сундуки недели (ключ — понедельник)
    freezes:0,        // заморозки серии
    streakCel:null,   // последняя отпразднованная веха серии
    streak:0,
    longestStreak:0,
    daysCount:0,
    theme:'dark',
    lectures:{},
    tasks:{},
    habits:DEFAULT_HABITS.map(h=>({...h})),
    habitLogs:{},
    journal:{},
    moods:{},
    pointsLog:{},
    achievements:{},
    challenges:[],
    journalStruct:{},
    weeklySummaryShown:{},
    notifPerm:null,
    weight:{start:null,goal:null,height:null,log:{}},
    water:{goalMl:DEFAULT_WATER_GOAL,log:{},bonusDays:{}},
    calories:{goalKcal:1500,log:{},savedFoods:[]},
    fit:fitEnsure({}).fit,
    reminders:{},
    vacationMode:false,
  };
}

const ACHIEVEMENTS=[
  {id:'a_first_visit',icon:'☀',title:'Первый день',desc:'Зашёл в первый раз',group:'starter',check:d=>true},
  {id:'a_first_task',icon:'✓',title:'Первое дело',desc:'Отметил первое выполненное дело',group:'starter',check:d=>countTasksDone(d)>=1},
  {id:'a_first_lecture',icon:'📚',title:'На пары',desc:'Отметил первую посещённую пару',group:'starter',check:d=>countLecturesAttended(d)>=1},
  {id:'a_first_habit',icon:'◇',title:'Первая привычка',desc:'Отметил первую привычку',group:'starter',check:d=>countHabitsDone(d)>=1},
  {id:'a_first_journal',icon:'✎',title:'Первая запись',desc:'Записал что-то в дневнике',group:'starter',check:d=>Object.keys(d.journal||{}).filter(k=>(d.journal[k]||'').trim()).length>=1||Object.keys(d.journalStruct||{}).length>=1},
  
  {id:'a_streak_3',icon:'🔥',title:'Три дня',desc:'Серия входов 3 дня подряд',group:'streak',check:d=>(d.longestStreak||0)>=3,prog:d=>Math.min(1,(d.streak||0)/3)},
  {id:'a_streak_7',icon:'⚡',title:'Неделя',desc:'Серия входов 7 дней подряд',group:'streak',check:d=>(d.longestStreak||0)>=7,prog:d=>Math.min(1,(d.streak||0)/7)},
  {id:'a_streak_30',icon:'💎',title:'Месяц',desc:'Серия входов 30 дней подряд',group:'streak',check:d=>(d.longestStreak||0)>=30,prog:d=>Math.min(1,(d.streak||0)/30)},
  {id:'a_streak_100',icon:'👑',title:'Сто дней',desc:'Серия входов 100 дней подряд',group:'streak',check:d=>(d.longestStreak||0)>=100,prog:d=>Math.min(1,(d.streak||0)/100)},
  
  {id:'a_lectures_5',icon:'🎓',title:'Студент',desc:'Посетил 5 пар',group:'study',check:d=>countLecturesAttended(d)>=5,prog:d=>Math.min(1,countLecturesAttended(d)/5)},
  {id:'a_lectures_25',icon:'🏛',title:'Прилежный',desc:'Посетил 25 пар',group:'study',check:d=>countLecturesAttended(d)>=25,prog:d=>Math.min(1,countLecturesAttended(d)/25)},
  {id:'a_lectures_100',icon:'📖',title:'Образованный',desc:'Посетил 100 пар',group:'study',check:d=>countLecturesAttended(d)>=100,prog:d=>Math.min(1,countLecturesAttended(d)/100)},
  {id:'a_no_skip_week',icon:'✨',title:'Чистая неделя',desc:'Неделя без прогулов',group:'study',check:d=>cleanLectureWeeks(d)>=1},
  
  {id:'a_habit_streak_7',icon:'🌱',title:'Привычка',desc:'7 дней одной привычки подряд',group:'habit',check:d=>maxHabitStreak(d)>=7,prog:d=>Math.min(1,maxHabitStreak(d)/7)},
  {id:'a_habit_streak_30',icon:'🌳',title:'Укоренилось',desc:'30 дней одной привычки подряд',group:'habit',check:d=>maxHabitStreak(d)>=30,prog:d=>Math.min(1,maxHabitStreak(d)/30)},
  {id:'a_habit_perfect',icon:'⭐',title:'Идеальный день',desc:'Все привычки за один день',group:'habit',check:d=>hasPerfectHabitDay(d)},
  {id:'a_habits_100',icon:'🏆',title:'Сотня привычек',desc:'Закрыто 100 привычек суммарно',group:'habit',check:d=>countHabitsDone(d)>=100,prog:d=>Math.min(1,countHabitsDone(d)/100)},
  
  {id:'a_journal_7',icon:'📓',title:'Семь записей',desc:'Записывал в дневник 7 дней',group:'journal',check:d=>countJournalDays(d)>=7,prog:d=>Math.min(1,countJournalDays(d)/7)},
  {id:'a_journal_30',icon:'📔',title:'Месяц рефлексии',desc:'Записывал в дневник 30 дней',group:'journal',check:d=>countJournalDays(d)>=30,prog:d=>Math.min(1,countJournalDays(d)/30)},
  
  {id:'a_pts_100',icon:'🎯',title:'Первая сотня',desc:'Набрал 100 баллов',group:'points',check:d=>(d.points||0)>=100,prog:d=>Math.min(1,(d.points||0)/100)},
  {id:'a_pts_500',icon:'🚀',title:'Пятьсот',desc:'Набрал 500 баллов',group:'points',check:d=>(d.points||0)>=500,prog:d=>Math.min(1,(d.points||0)/500)},
  {id:'a_pts_2000',icon:'🌟',title:'Две тысячи',desc:'Набрал 2000 баллов',group:'points',check:d=>(d.points||0)>=2000,prog:d=>Math.min(1,(d.points||0)/2000)},
  {id:'a_perfect_day',icon:'💯',title:'Идеальный день',desc:'День без штрафных баллов и с активностью',check:d=>hasPerfectDay(d),group:'points'},
  
  {id:'a_challenge_first',icon:'🎬',title:'Первый челлендж',desc:'Завершил свой первый челлендж',group:'challenge',check:d=>(d.challenges||[]).filter(c=>c.completed).length>=1},
  {id:'a_challenge_3',icon:'🏅',title:'Тройной успех',desc:'Завершил 3 челленджа',group:'challenge',check:d=>(d.challenges||[]).filter(c=>c.completed).length>=3,prog:d=>Math.min(1,(d.challenges||[]).filter(c=>c.completed).length/3)},

  // === ВОДА ===
  {id:'a_water_first',icon:'💧',title:'Первый глоток',desc:'Выпить первый стакан воды',group:'water',check:d=>countWaterEntries(d)>=1},
  {id:'a_water_goal',icon:'🌊',title:'Водяной мастер',desc:'Выполнить дневную норму воды',group:'water',check:d=>waterGoalDaysTotal(d)>=1},
  {id:'a_water_week',icon:'💦',title:'Неделя воды',desc:'Выполнять норму воды 7 дней подряд',group:'water',check:d=>maxWaterStreak(d)>=7,prog:d=>Math.min(1,maxWaterStreak(d)/7)},
  {id:'a_water_month',icon:'🏊',title:'Месяц воды',desc:'Выполнять норму воды 30 дней подряд',group:'water',check:d=>maxWaterStreak(d)>=30,prog:d=>Math.min(1,maxWaterStreak(d)/30)},
  {id:'a_water_100',icon:'👑',title:'Легенда воды',desc:'100 дней с выполненной нормой',group:'water',check:d=>waterGoalDaysTotal(d)>=100,prog:d=>Math.min(1,waterGoalDaysTotal(d)/100)},

  // === ВЕС ===
  {id:'a_weight_first',icon:'📏',title:'Первый шаг',desc:'Записать вес первый раз',group:'weight',check:d=>Object.keys((d.weight||{}).log||{}).length>=1},
  {id:'a_weight_track7',icon:'📊',title:'Под контролем',desc:'Записывать вес 7 разных дней',group:'weight',check:d=>Object.keys((d.weight||{}).log||{}).length>=7,prog:d=>Math.min(1,Object.keys((d.weight||{}).log||{}).length/7)},
  {id:'a_weight_5',icon:'📉',title:'Минус 5 кг',desc:'Потерять 5 кг от стартового веса',group:'weight',check:d=>weightLost(d)>=5,prog:d=>Math.min(1,weightLost(d)/5)},
  {id:'a_weight_10',icon:'🎯',title:'Минус 10 кг',desc:'Потерять 10 кг от стартового веса',group:'weight',check:d=>weightLost(d)>=10,prog:d=>Math.min(1,weightLost(d)/10)},
  {id:'a_weight_goal',icon:'🏆',title:'Цель достигнута!',desc:'Достичь целевого веса',group:'weight',check:d=>weightGoalReached(d),prog:d=>weightGoalProgress(d)},

  // === FIT ===
  {id:'a_fit_first',icon:'🏋',title:'Первая тренировка',desc:'Завершить первую тренировку в Tempo Fit',group:'fit',check:d=>fitWorkoutsCount(d)>=1},
  {id:'a_fit_recovery',icon:'🧘',title:'Умею отдыхать',desc:'Провести восстановительную тренировку',group:'fit',check:d=>fitSessionsOf(d).some(s=>s.type==='recovery')},
  {id:'a_fit_checkin7',icon:'🧭',title:'Слышу себя',desc:'7 чек-инов самочувствия подряд',group:'fit',check:d=>fitMaxCheckinStreak(d)>=7,prog:d=>Math.min(1,fitMaxCheckinStreak(d)/7)},
  {id:'a_fit_10',icon:'💪',title:'Десятка',desc:'10 тренировок',group:'fit',check:d=>fitWorkoutsCount(d)>=10,prog:d=>Math.min(1,fitWorkoutsCount(d)/10)},
  {id:'a_fit_pr',icon:'📈',title:'Новый рекорд',desc:'Побить личный рекорд в упражнении',group:'fit',check:d=>fitSessionsOf(d).some(s=>(s.prs||[]).length>0)},
  {id:'a_fit_weeks4',icon:'📆',title:'В режиме',desc:'4 недели подряд минимум по 2 тренировки',group:'fit',check:d=>fitWeeksInRow(d)>=4,prog:d=>Math.min(1,fitWeeksInRow(d)/4)},
  {id:'a_fit_early',icon:'🌅',title:'Ранняя пташка',desc:'Тренировка, начатая до 8 утра',group:'fit',check:d=>fitSessionsOf(d).some(s=>{if(!s.start)return false;const h=new Date(s.start).getHours();return h>=4&&h<8;})},
  {id:'a_fit_50',icon:'🥇',title:'Полсотни',desc:'50 тренировок',group:'fit',check:d=>fitWorkoutsCount(d)>=50,prog:d=>Math.min(1,fitWorkoutsCount(d)/50)},
  {id:'a_fit_1000',icon:'⏱',title:'Тысяча минут',desc:'1000 минут тренировок',group:'fit',check:d=>fitTotalMinutes(d)>=1000,prog:d=>Math.min(1,fitTotalMinutes(d)/1000)},
  {id:'a_fit_program',icon:'🎓',title:'Программа пройдена',desc:'Пройти программу тренировок целиком',group:'fit',check:d=>((d.fit||{}).done||[]).length>=1},
  {id:'a_fit_100',icon:'🏆',title:'Сотня тренировок',desc:'100 тренировок',group:'fit',check:d=>fitWorkoutsCount(d)>=100,prog:d=>Math.min(1,fitWorkoutsCount(d)/100)},

  // === КАНИКУЛЫ ===
  {id:'a_vacation',icon:'🌴',title:'Каникулы!',desc:'Включил режим каникул',group:'starter',check:d=>!!d.vacationMode},
];

function visibleAchievements(){
  return DATA.studyMode?ACHIEVEMENTS:ACHIEVEMENTS.filter(a=>a.group!=='study'&&a.id!=='a_first_lecture'&&a.id!=='a_vacation');
}

const ACH_GROUPS={starter:'Начало',streak:'Серии',study:'Учёба',habit:'Привычки',journal:'Дневник',points:'Баллы',challenge:'Челленджи',water:'💧 Вода',weight:'⚖ Вес',fit:'🏋 Fit'};

// === ВОДА: вспомогательные ===
function waterTotalForDay(d,key){const e=(d.water&&d.water.log&&d.water.log[key])||[];return e.reduce((a,x)=>a+(x.ml||0),0);}
function countWaterEntries(d){let n=0;Object.values((d.water||{}).log||{}).forEach(arr=>{n+=(arr||[]).length;});return n;}
function waterGoalDaysTotal(d){const goal=(d.water||{}).goalMl||DEFAULT_WATER_GOAL;let n=0;Object.keys((d.water||{}).log||{}).forEach(k=>{if(waterTotalForDay(d,k)>=goal)n++;});return n;}
function maxWaterStreak(d){
  const goal=(d.water||{}).goalMl||DEFAULT_WATER_GOAL;
  const keys=Object.keys((d.water||{}).log||{}).filter(k=>waterTotalForDay(d,k)>=goal).sort();
  let best=0,cur=0,prev=null;
  keys.forEach(k=>{
    if(prev&&shiftDay(prev,1)===k)cur++;else cur=1;
    if(cur>best)best=cur;prev=k;
  });
  return best;
}

// === ВЕС: вспомогательные ===
function weightEntriesSorted(d){const log=(d.weight||{}).log||{};return Object.keys(log).sort().map(k=>({key:k,kg:typeof log[k]==='object'?log[k].kg:log[k]}));}
function latestWeight(d){const e=weightEntriesSorted(d);return e.length?e[e.length-1].kg:null;}
function weightLost(d){const w=d.weight||{};const start=w.start;const latest=latestWeight(d);if(start==null||latest==null)return 0;return Math.max(0,start-latest);}
function weightGoalReached(d){const w=d.weight||{};const latest=latestWeight(d);if(w.goal==null||latest==null||w.start==null)return false;return latest<=w.goal&&w.start>w.goal;}
function weightGoalProgress(d){const w=d.weight||{};const latest=latestWeight(d);if(w.goal==null||latest==null||w.start==null||w.start<=w.goal)return 0;return Math.min(1,(w.start-latest)/(w.start-w.goal));}

// === FIT: данные и вспомогательные ===
function fitEnsure(d){
  if(!d.fit)d.fit={};
  const f=d.fit;
  if(!f.profile)f.profile={goal:'fitness',level:'novice',days:[0,2,4],min:30,place:'home',equip:{home:['step'],outdoor:['pullup_bar','dip_bars']},limits:[],parq:[],prefs:{},test:{}};
  if(!f.profile.equip)f.profile.equip={home:['step'],outdoor:['pullup_bar','dip_bars']};
  if(!f.profile.prefs)f.profile.prefs={};
  if(!f.profile.limits)f.profile.limits=[];
  if(!f.program)f.program={id:'smart'};
  if(!f.checkins)f.checkins={};
  if(!Array.isArray(f.sessions))f.sessions=[];
  if(!f.fav)f.fav=[];
  if(!f.ban)f.ban=[];
  if(!f.regen)f.regen={};
  if(!f.awards)f.awards={};
  if(!f.done)f.done=[];
  if(f.setupDone===undefined)f.setupDone=false;
  if(f.active===undefined)f.active=null;
  if(f.day===undefined)f.day=null;
  if(!f.today)f.today={};
  if(!f.tab)f.tab='today';
  if(f.sound===undefined)f.sound=true;
  return d;
}
function fitSessionsOf(d){return((d.fit||{}).sessions)||[];}
function fitWorkoutsCount(d){return fitSessionsOf(d).filter(s=>s.type!=='recovery').length;}
function fitTotalMinutes(d){return fitSessionsOf(d).reduce((a,s)=>a+(s.min||0),0);}
function fitMaxCheckinStreak(d){
  const c=(d.fit||{}).checkins||{};
  const keys=Object.keys(c).filter(k=>!c[k].skip).sort();
  let best=0,cur=0,prev=null;
  keys.forEach(k=>{cur=prev&&shiftDay(prev,1)===k?cur+1:1;if(cur>best)best=cur;prev=k;});
  return best;
}
function fitWeeksInRow(d){
  const weeks={};
  fitSessionsOf(d).filter(s=>s.type!=='recovery').forEach(s=>{const dt=dateFromKey(s.date);dt.setDate(dt.getDate()-dayOfWeek(dt));const k=todayKey(dt);weeks[k]=(weeks[k]||0)+1;});
  const keys=Object.keys(weeks).filter(k=>weeks[k]>=2).sort();
  let best=0,cur=0,prev=null;
  keys.forEach(k=>{cur=prev&&shiftDay(prev,7)===k?cur+1:1;if(cur>best)best=cur;prev=k;});
  return best;
}

function countTasksDone(d){let n=0;Object.values(d.tasks||{}).forEach(day=>{Object.entries(day).forEach(([k,t])=>{if(!k.startsWith('lec_')&&t.done)n++;});});return n;}
function countLecturesAttended(d){let n=0;Object.values(d.tasks||{}).forEach(day=>{Object.entries(day).forEach(([k,t])=>{if(k.startsWith('lec_')&&t.done)n++;});});return n;}
function countLecturesSkipped(d){let n=0;Object.values(d.tasks||{}).forEach(day=>{Object.entries(day).forEach(([k,t])=>{if(k.startsWith('lec_')&&t.skipped)n++;});});return n;}
function countHabitsDone(d){let n=0;Object.values(d.habitLogs||{}).forEach(day=>{Object.values(day).forEach(v=>{if(v)n++;});});return n;}
function countJournalDays(d){const set=new Set();Object.entries(d.journal||{}).forEach(([k,v])=>{if((v||'').trim())set.add(k);});Object.keys(d.journalStruct||{}).forEach(k=>set.add(k));return set.size;}
function maxHabitStreak(d){let max=0;(d.habits||[]).forEach(h=>{const s=calcStreak(h.id);if(s>max)max=s;});return max;}
function hasPerfectHabitDay(d){if(!d.habits||d.habits.length===0)return false;return Object.values(d.habitLogs||{}).some(day=>d.habits.every(h=>day[h.id]));}
function hasPerfectDay(d){return Object.entries(d.pointsLog||{}).some(([k,l])=>l.pos>=20&&l.neg===0);}
function cleanLectureWeeks(d){
  const weeks=new Map();
  Object.entries(d.tasks||{}).forEach(([k,day])=>{
    const date=dateFromKey(k);
    const ws=new Date(date);
    ws.setDate(date.getDate()-dayOfWeek(date));
    const wk=todayKey(ws);
    if(!weeks.has(wk))weeks.set(wk,{att:0,skip:0});
    Object.entries(day).forEach(([tk,t])=>{
      if(tk.startsWith('lec_')){
        if(t.done)weeks.get(wk).att++;
        if(t.skipped)weeks.get(wk).skip++;
      }
    });
  });
  let n=0;
  weeks.forEach(w=>{
    // Минимум 3 посещённые пары и ноль прогулов
    if(w.att>=3&&w.skip===0)n++;
  });
  return n;
}

function checkAchievements(){
  const unlocked=[];
  visibleAchievements().forEach(a=>{
    const conditionMet=a.check(DATA);
    const alreadyHas=!!DATA.achievements[a.id];
    if(conditionMet&&!alreadyHas){
      DATA.achievements[a.id]={unlockedAt:Date.now()};
      unlocked.push(a);
    }else if(!conditionMet&&alreadyHas&&a.revokable!==false){
      // Отзываем если условие больше не выполняется
      // Только для достижений которые можно отозвать (не дата-based)
      delete DATA.achievements[a.id];
    }
  });
  if(unlocked.length){
    saveData();
    showAchievementToast(unlocked[0]);
    if(unlocked.length>1)setTimeout(()=>showAchievementToast(unlocked[1]),3500);
  }
  return unlocked;
}

function showAchievementToast(a){
  document.getElementById('ta-icon').textContent=a.icon;
  document.getElementById('ta-name').textContent=a.title;
  const t=document.getElementById('toast-ach');
  t.classList.add('show');
  if(typeof jyAchievementFx==='function')jyAchievementFx();
  setTimeout(()=>t.classList.remove('show'),3200);
}

function saveData(){if(!DATA)return;localStorage.setItem(STORAGE_KEY,JSON.stringify(DATA));}
function loadData(){try{const r=localStorage.getItem(STORAGE_KEY);if(!r)return null;const d=JSON.parse(r);return migrateData(d);}catch(e){return null;}}

function setStudyMode(enabled){
  DATA.studyMode=enabled;
  if(!DATA.customDayGoal)DATA.dayGoal=enabled?40:30;
  saveData();
}

function migrateData(d){
  // Старые профили сохраняют привычный интерфейс и выбранную цель.
  if(typeof d.studyMode!=='boolean')d.studyMode=true;
  if(typeof d.customDayGoal!=='boolean')d.customDayGoal=true;
  if(!d.lectures)d.lectures={};
  if(!d.achievements)d.achievements={};
  if(!d.challenges)d.challenges=[];
  if(!d.journalStruct)d.journalStruct={};
  if(!d.weeklySummaryShown)d.weeklySummaryShown={};
  if(d.notifPerm===undefined)d.notifPerm=null;
  if(d.onboardingDone===undefined)d.onboardingDone=true;
  if(d.lastExport===undefined)d.lastExport=null;
  if(!d.weight)d.weight={start:null,goal:null,height:null,log:{}};
  if(!d.weight.log)d.weight.log={};
  if(!d.water)d.water={goalMl:DEFAULT_WATER_GOAL,log:{},bonusDays:{}};
  if(!d.water.log)d.water.log={};
  if(!d.water.bonusDays)d.water.bonusDays={};
  if(!d.water.goalMl)d.water.goalMl=DEFAULT_WATER_GOAL;
  if(!d.calories)d.calories={goalKcal:0,log:{},savedFoods:[],age:null,gender:null,activity:null,setupDone:false};
  if(!d.calories.log)d.calories.log={};
  if(!d.calories.savedFoods)d.calories.savedFoods=[];
  if(typeof d.spent!=='number')d.spent=0;
  if(!Array.isArray(d.skins))d.skins=['tochka'];
  if(!d.skins.includes('tochka'))d.skins.unshift('tochka');
  if(!d.skin||!d.skins.includes(d.skin))d.skin='tochka';
  if(!d.dayGoal)d.dayGoal=40;
  if(d.sound===undefined)d.sound=true;
  if(!d.dayDone)d.dayDone={};
  if(!d.chests)d.chests={};
  if(typeof d.freezes!=='number')d.freezes=0;
  if(d.streakCel===undefined)d.streakCel=d.streak||null; // уже набранную серию не празднуем задним числом
  if(!d.level)d.level=Math.floor(Math.sqrt(Math.max(0,d.points||0)/120))+1; // без ложного «нового уровня» при первом входе
  if(!d.goalDays){d.goalDays={};const t=todayKey();for(let i=1;i<7;i++){const k=shiftDay(t,-i),l=(d.pointsLog||{})[k];if(l&&l.pos-l.neg>=d.dayGoal)d.goalDays[k]=true;}}
  fitEnsure(d);
  return d;
}

function loadTheme(){const t=localStorage.getItem(THEME_KEY)||'dark';document.documentElement.setAttribute('data-theme',t);return t;}
function setTheme(t){
  document.documentElement.setAttribute('data-theme',t);
  localStorage.setItem(THEME_KEY,t);
  if(DATA){DATA.theme=t;saveData();}
  document.querySelectorAll('.wt-btn').forEach(b=>b.classList.toggle('active',b.id==='wt-'+t));
  if(typeof updateThemeColor==='function')updateThemeColor();
  if(document.getElementById('skin-shop')?.classList.contains('open'))renderShop();
  if(typeof CURRENT_SCREEN!=='undefined'&&CURRENT_SCREEN==='stats'&&document.getElementById('st2-ct'))renderStats();
}
function toggleTheme(){const cur=document.documentElement.getAttribute('data-theme');setTheme(cur==='dark'?'light':'dark');}

function showToast(msg,kind){const t=document.getElementById('toast');t.textContent=msg;t.className='toast show '+(kind||'');setTimeout(()=>t.className='toast '+(kind||''),2000);}

function getVacationSeason(){
  const now=new Date();
  const m=now.getMonth()+1,d=now.getDate();
  if(m>=6&&m<=8)return'summer'+now.getFullYear();
  if(m===12&&d>=20)return'winter'+now.getFullYear();
  if(m===1&&d<=15)return'winter'+(now.getFullYear()-1);
  return null;
}

function toggleVacation(){
  if(!DATA.studyMode)return;
  if(DATA.vacationMode){
    DATA.vacationMode=false;
    saveData();
    showToast('Каникулы окончены — пары вернулись','good');
    renderCurrentScreen();
    return;
  }
  const season=getVacationSeason();
  if(!season){
    showToast('Каникулы можно включить только в сезон','bad');
    return;
  }
  DATA.vacationMode=true;
  if(!DATA.vacationClaimed)DATA.vacationClaimed={};
  if(!DATA.vacationClaimed[season]){
    DATA.vacationClaimed[season]=true;
    addPoints(POINTS.vacationOn,'vacation');
    showVacationCelebration();
  }else{
    showToast('Каникулы включены','good');
  }
  saveData();
  renderCurrentScreen();
}

function showVacationCelebration(){
  const ol=document.getElementById('overlay');
  const panel=document.getElementById('panel');
  panel.innerHTML=`
    <div class="vacation-celebration">
      <div class="vc-emoji">🎉🌴☀️</div>
      <div class="vc-title">Каникулы!</div>
      <div class="vc-text">Поздравляем! Семестр позади — ты заслужил отдых. Пары скрыты, но расписание сохранено. Всё вернётся когда будешь готов.</div>
      <div class="vc-points">+${POINTS.vacationOn} баллов</div>
      <button class="pf-save" onclick="closeOverlay()" style="margin-top:16px;width:100%;">Отдыхать!</button>
    </div>
  `;
  ol.classList.add('open');
}

function renderCurrentScreen(){
  if(CURRENT_SCREEN==='home')renderHome();
  else if(CURRENT_SCREEN==='schedule')renderSchedule();
  else if(CURRENT_SCREEN==='settings')renderSettings();
  else if(CURRENT_SCREEN==='fit')renderFit();
  updateTopBar();
}

function addPoints(n,reason,dayKey){
  if(!DATA)return;
  DATA.points=(DATA.points||0)+n;
  const k=dayKey||todayKey();
  if(!DATA.pointsLog[k])DATA.pointsLog[k]={pos:0,neg:0,events:[]};
  if(n>0)DATA.pointsLog[k].pos+=n;else DATA.pointsLog[k].neg+=Math.abs(n);
  DATA.pointsLog[k].events.push({n,reason,ts:Date.now()});
  saveData();
  checkAchievements();
  if(typeof joyOnPoints==='function')joyOnPoints(n,reason);
}

function getDayPoints(key){const l=DATA.pointsLog[key];return l?(l.pos-l.neg):0;}

function init(){
  loadTheme();
  DATA=loadData();
  applySkin();
  if(!DATA){
    showScreen('welcome');
    document.getElementById('welcome-name').focus();
    return;
  }
  if(DATA.theme)setTheme(DATA.theme);
  showReturning();
}

function showScreen(id){
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.getElementById('screen-'+id).classList.add('active');
}

function startFresh(){
  const name=document.getElementById('welcome-name').value.trim();
  if(!name){document.getElementById('welcome-name').focus();return;}
  DATA=emptyData(name);
  DATA.theme=document.documentElement.getAttribute('data-theme');
  applySkin();
  DATA.lastVisit=todayKey();
  DATA.daysCount=1;
  DATA.streak=1;
  DATA.longestStreak=1;
  addPoints(POINTS.login,'login');
  saveData();
  startOnboarding();
}

function showReturning(){
  const today=todayKey();
  const last=DATA.lastVisit;
  const isFirstToday=last!==today;
  
  if(isFirstToday){
    DATA.daysCount=(DATA.daysCount||0)+1;
    if(last===shiftDay(today,-1)){
      DATA.streak=(DATA.streak||0)+1;
    }else if(last===shiftDay(today,-2)&&(DATA.freezes||0)>0&&DATA.streak>0){
      DATA.freezes--;DATA.streak=(DATA.streak||0)+1;
      setTimeout(()=>showToast('❄️ Заморозка спасла серию — '+DATA.streak+' дн.','good'),1600);
    }else{
      DATA.streak=1;
    }
    DATA.longestStreak=Math.max(DATA.longestStreak||0,DATA.streak);
    DATA.lastVisit=today;
    addPoints(POINTS.login,'login');
    saveData();
  }
  
  const greet=(()=>{const h=new Date().getHours();if(h<6)return'Доброй ночи';if(h<12)return'Доброе утро';if(h<18)return'Добрый день';return'Добрый вечер';})();
  document.getElementById('ret-greeting').textContent=greet;
  document.getElementById('ret-title').textContent=DATA.name+'!';
  
  const subs=[
    'Так держать — хорошо что зашёл.',
    'Серия не прерывается. Это важно.',
    'Каждый день — это инвестиция в себя.',
    'Маленькие шаги — большой путь.',
  ];
  document.getElementById('ret-sub').textContent=subs[Math.floor(Math.random()*subs.length)];
  
  document.getElementById('ret-streak').textContent=DATA.streak||0;
  document.getElementById('ret-pts').textContent=getBalance();
  document.getElementById('ret-days').textContent=DATA.daysCount||0;
  
  const bonusEl=document.getElementById('ret-bonus');
  if(isFirstToday){
    bonusEl.style.display='block';
    bonusEl.textContent='+'+POINTS.login+' баллов за сегодняшний вход';
  }else{
    bonusEl.style.display='none';
  }
  
  showScreen('returning');
}

function goHome(){
  showScreen('app');
  document.getElementById('bottom-nav').style.display='block';
  navTo('home');
  setTimeout(()=>{
    checkAchievements();
    maybeShowWeeklySummary();
    setupNotifications();
    if(typeof checkStoriesUnread==='function')checkStoriesUnread();
    if(typeof jyCheckStreak==='function'){jyCheckStreak();jyNext();}
  },800);
}

function navTo(screen){
  // «Вес» теперь живёт внутри Fit → Тело
  if(screen==='weight'){fitEnsure(DATA);DATA.fit.tab='body';screen='fit';}
  CURRENT_SCREEN=screen;
  document.querySelectorAll('.main-screen').forEach(s=>s.classList.remove('active'));
  document.getElementById('ms-'+screen).classList.add('active');
  // Подсвечиваем кнопку в bottom nav — для screens из "Ещё" подсвечиваем ≡
  const moreScreens=['stats','challenges','journal'];
  const isMoreScreen=moreScreens.includes(screen);
  document.querySelectorAll('.bn-btn').forEach(b=>{
    if(b.id==='bn-menu-btn'){
      b.classList.toggle('active',isMoreScreen);
    }else{
      b.classList.toggle('active',b.dataset.screen===screen);
    }
  });
  if(HOME_TIMER){clearInterval(HOME_TIMER);HOME_TIMER=null;}
  if(typeof jyNav==='function')jyNav();
  if(screen==='home'){HOME_ENTER=true;renderHome();}
  else if(screen==='schedule')renderSchedule();
  else if(screen==='stats')renderStats();
  else if(screen==='challenges')renderChallenges();
  else if(screen==='journal')renderJournal();
  else if(screen==='habits')renderHabits();
  else if(screen==='fit')renderFit();
  else if(screen==='settings')renderSettings();
  updateTopBar();
}

function updateTopBar(){
  // В плашке — баланс: заработано минус потрачено в магазине дизайнов
  const el=document.getElementById('tb-pts');
  const bal=getBalance();
  if(!(typeof JY_PILL_HOLD!=='undefined'&&Date.now()<JY_PILL_HOLD))el.textContent=skinPts(bal);
  el.className='tb-pts'+(bal>0?' pos':bal<0?' neg':'');
  const tm=document.getElementById('tm-balance');
  if(tm)tm.textContent=bal;
}

function resetUser(){
  if(!confirm('Сбросить данные и начать заново? Это удалит всё. Сначала экспортируй данные если хочешь сохранить.'))return;
  localStorage.removeItem(STORAGE_KEY);
  DATA=null;
  SKIN_TRIAL=null;
  try{localStorage.removeItem(SKIN_KEY);}catch(e){}
  applySkin();
  showScreen('welcome');
  document.getElementById('welcome-name').value='';
  document.getElementById('welcome-name').focus();
}

function getDayEvents(dayKey){
  const d=dateFromKey(dayKey);
  const dow=dayOfWeek(d);
  const events=[];
  
  const dayLectures=!DATA.studyMode||DATA.vacationMode?[]:(DATA.lectures[dow]||[]);
  dayLectures.forEach(lec=>{
    const status=(DATA.tasks[dayKey]||{})['lec_'+lec.id]||{};
    events.push({
      id:'lec_'+lec.id,
      type:'lecture',
      name:lec.name,
      meta:[lec.room,lec.teacher].filter(Boolean).join(' · '),
      desc:lec.desc||'',
      start:lec.start,
      end:lec.end,
      isLecture:true,
      done:status.done||false,
      skipped:status.skipped||false,
    });
  });
  
  const dayTasks=(DATA.tasks[dayKey]||{});
  Object.keys(dayTasks).forEach(tid=>{
    if(tid.startsWith('lec_'))return;
    const t=dayTasks[tid];
    if(!t.name)return;
    events.push({
      id:tid,
      type:t.type||'personal',
      name:t.name,
      meta:t.desc||'',
      desc:t.desc||'',
      start:t.start||'',
      end:t.end||'',
      isLecture:false,
      done:t.done||false,
      skipped:t.skipped||false,
    });
  });
  
  events.sort((a,b)=>{
    if(!a.start&&!b.start)return 0;
    if(!a.start)return 1;
    if(!b.start)return -1;
    return timeToMin(a.start)-timeToMin(b.start);
  });
  return events;
}