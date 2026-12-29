const el = id => document.getElementById(id);
const card = el('card');
let index = 0;

function reveal(open) {
  if(open) practice();
  card.setAttribute('aria-expanded',String(open));
  el('answer').hidden = !open;
  el('hint').hidden = open;
}

function show(i) {
  if (card.hidden || i < offset || i >= offset + size) return;
  index = i;
  reveal(false);
  const {letter,name,forms} = letters[i];
  el('glyph').textContent = letter;
  el('name').textContent = name;
  el('forms').replaceChildren(...forms.map(([label,value]) => {
    const item = document.createElement('span');
    const glyph = document.createElement('b');
    glyph.lang = 'ar';
    glyph.dir = 'rtl';
    glyph.textContent = value;
    const caption = document.createElement('small');
    caption.textContent = label;
    item.append(glyph,caption);
    return item;
  }));
  meter('Буква',i-offset+1,size);
  el('prev').disabled = i === offset;
  const last = i === offset+size-1;
  el('next').disabled = last && size === 28;
  el('next').textContent = last && size === 4 ? 'К тесту →' : 'Далее →';
}
el('prev').onclick = () => show(index-1);
el('next').onclick = () => size===4 && index===offset+3 ? startQuiz() : show(index+1);
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowLeft') show(index-1);
  if (event.key === 'ArrowRight') show(index+1);
});

let start;
let swiped = false;
card.onpointerdown = event => {
  if (!event.isPrimary) return;
  card.setPointerCapture(event.pointerId);
  start = event;
  swiped = false;
};
card.onpointercancel = () => { start = null; };
card.onpointerup = event => {
  if (!start || start.pointerId !== event.pointerId) return;
  const dx = event.clientX - start.clientX;
  const dy = event.clientY - start.clientY;
  start = null;
  if (Math.abs(dx) > Math.max(45,Math.abs(dy)*1.4)) {
    swiped = true;
    show(index-Math.sign(dx));
  }
};
card.onclick = event => {
  if (!swiped || !event.detail) reveal(el('answer').hidden);
};


let unit,offset,size,questions,step,score;
const key = 'arabic.progress.v2';
const legacy = 'arabic.completed.v1';
const count = (n,max=1e9)=>Number.isInteger(n)&&n>=0&&n<=max?n:0;
function load(){
  let p = {};
  try {
    const raw = localStorage.getItem(key);
    p = raw===null ? {passed:Number(localStorage.getItem(legacy))} : JSON.parse(raw)||{};
  } catch(error){ if(!(error instanceof SyntaxError)) el('warning').hidden=false; }
  return {
    intro:p.intro===true,
    daily:readDaily(p.daily,count(p.passed,7)),
    passed:count(p.passed,7), days:count(p.days), lastDay:count(p.lastDay),
    stats:letters.map((_,i)=>{
      const s = Array.isArray(p.stats)?p.stats[i]:null;
      return {errors:count(s?.errors),streak:count(s?.streak),wait:count(s?.errors) && count(s?.streak)<3 ? count(s?.wait,2):0};
    })
  };
}
let state = load();
function save(){
  try {localStorage.setItem(key,JSON.stringify(state));el('warning').hidden=true;}
  catch {el('warning').hidden=false;}
}
function today(date=new Date()){
  // Номер местной календарной даты независимо от длины суток.
  return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
}
function practice(){
  const day = today();
  if(day!==state.lastDay){
    state.days = day===state.lastDay+1 ? state.days+1 : 1;
    state.lastDay = day;
  }
  save();
}
function hard(){
  return letters.map((_,i)=>i).filter(i=>state.stats[i].errors && state.stats[i].streak<3);
}
function reset(){
  if(!confirm('Начать заново? Все уроки, ошибки и серия дней будут сброшены.')) return;
  state = {intro:false,passed:0,days:0,lastDay:0,stats:letters.map(()=>({errors:0,streak:0,wait:0}))};
  try {localStorage.removeItem(legacy);}catch{}
  save();
  menu();
}
function meter(label,n,total) {
  el('stage').textContent = label;
  el('current').textContent = n;
  el('total').textContent = total;
  el('progress').max = total;
  el('progress').value = n;
}

function screen(id) {
  el('tabs').hidden = !['menu','trainer'].includes(id);
  el('trainer').hidden = id!=='trainer';
  el('lessons').setAttribute('aria-pressed',id==='menu');
  el('train').setAttribute('aria-pressed',id==='trainer');
  for (const part of ['menu','quiz','card','result','words']) el(part).hidden = id !== part;
  el('bar').hidden = !el('tabs').hidden;
  document.querySelector('main > nav').hidden = id !== 'card';
  document.querySelector('section').hidden = !['card','quiz'].includes(id);
  window.scrollTo(0,0);
}

function button(parent,label,action,style='') {
  const node = document.createElement('button');
  node.textContent = label;
  node.className = style;
  node.onclick = action;
  parent.append(node);
  return node;
}

function activeDays(){
  return [0,1].includes(today()-state.lastDay) ? state.days : 0;
}
function refreshDays(){
  const counter=el('days');
  if(counter) counter.textContent=activeDays();
  if(!el('trainer').hidden && !el('tabs').hidden && Number(el('trainer').dataset.day)!==today()) trainingMenu();
}
window.addEventListener('focus',refreshDays);
window.addEventListener('pageshow',refreshDays);
document.addEventListener('visibilitychange',refreshDays);
setInterval(refreshDays,60000);

function menu() {
  screen('menu');
  const list = el('menu');
  const {passed} = state;
  const series = activeDays();
  list.innerHTML = '<div class="summary"><small><strong>'+passed*4+'/28</strong>Выучено</small><small><strong>'+hard().length+'</strong>Трудные</small><small><strong id="days">'+series+'</strong>Дней подряд</small></div><div class="tools"></div>';
  const tools = list.lastChild;
  button(tools,'Повторить трудные',review);
  button(tools,passed===7?'Слова →':'Слова после урока 8',()=>word(0)).disabled=passed!==7;
  const unlocked=state.intro || passed>0;
  const intro=button(list,'Урок 1 · Огласовки',()=>introCard(0),'lesson'+(!unlocked?' active':''));
  const badge=document.createElement('small');
  badge.textContent=state.intro?'✓ Повторить':'Начать →';
  intro.append(badge);
  for(let i=0;i<7;i++){
    const row = button(list,'Урок '+(i+2),()=>study(i),'lesson'+(unlocked && i===passed?' active':''));
    row.disabled = !unlocked || i>passed;
    const status = document.createElement('small');
    status.textContent = i<passed?'✓ Повторить':unlocked && i===passed?'Начать →':'Закрыт';
    row.append(status);
  }
  button(list,'Все 28 карточек',()=>study(-1),'lesson');
  button(list,'Начать заново',reset,'reset');
}
el('home').onclick = menu;

function study(i){
  unit = i;
  offset = Math.max(0,i*4);
  size = i<0 ? 28 : 4;
  el('unit').textContent = i<0?'Алфавит':'Урок '+(i+2);
  screen('card');
  show(offset);
}

function shuffle(items){
  const a = [...items];
  for(let i=a.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1));
    [a[i],a[j]] = [a[j],a[i]];
  }
  return a;
}

function makeQuiz(unit){
  const ids = [0,1,2,3].map(i=>unit*4+i);
  const first = shuffle(ids).slice(0,2);
  const extra = shuffle(ids).slice(0,2);
  let previous = -1;
  const result = [];
  // Один порядок на три круга оставляет три других вопроса между повторами.
  const order = shuffle(ids).sort((a,b)=>priority(a)-priority(b));
  function priority(i){
    const s=state.stats[i];
    return s.wait || (s.errors && s.streak<3 ? -1 : 0);
  }
  for(let round=0;round<3;round++){

    for(const id of order){
      const askName = round===2 ? extra.includes(id) : first.includes(id)===(round===0);
      const group = similar.find(g=>g.includes(id)) || [id];
      const near = shuffle(group.filter(i=>i!==id));
      const other = shuffle(letters.keys()).filter(i=>!group.includes(i));
      const options = shuffle([...near,...other].slice(0,3));
      previous = shuffle([0,1,2,3].filter(i=>i!==previous))[0];
      options.splice(previous,0,id);
      result.push({id,askName,options});
    }
  }
  return result;
}

function word(i){
  if(state.passed!==7) return;
  screen('words');
  el('unit').textContent='Слово '+(i+1)+' из '+words.length;
  const [text,translation]=words[i];
  const box=el('words');
  box.replaceChildren();
  const card=button(box,'',()=>{
    const open=card.getAttribute('aria-expanded')!=='true';
    card.setAttribute('aria-expanded',String(open));
    hint.textContent=open?translation:'Нажмите, чтобы увидеть перевод';
    if(open) practice();
  },'word');
  card.innerHTML='<b lang="ar" dir="rtl"></b><span lang="ar" dir="rtl"></span><strong></strong>';
  card.firstChild.textContent=text;
  const hint=card.lastChild;
  hint.textContent='Нажмите, чтобы увидеть перевод';
  for(const ch of splitWord(text)){
    const tile=document.createElement('i');
    tile.textContent=ch;
    card.children[1].append(tile);
  }
  const reading=document.createElement('small');
  reading.textContent='Примерно «'+words[i][2]+'»';
  card.firstChild.after(reading);
  const controls=document.createElement('nav');
  box.append(controls);
  button(controls,'← Назад',()=>word(i-1)).disabled=i===0;
  button(controls,i===9?'К урокам':'Далее →',i===9?menu:()=>word(i+1),'primary');
}

let reviewing=false, bonus=false, lastPosition=-1, lastId=-1;
function review(){
  screen('result');
  el('unit').textContent='Повторить трудные';
  const ids=hard(), box=el('result');
  box.innerHTML='<h2>'+(ids.length?'Трудные буквы':'Трудных букв нет')+'</h2>';
  if(ids.length){
    box.innerHTML+='<p>Ответьте верно три раза подряд на каждую букву. Между повторами могут появляться знакомые буквы.</p><div class="hardList"></div>';
    const list=box.lastChild;
    for(const id of ids){
      const s=state.stats[id], tile=document.createElement('span');
      tile.innerHTML='<b></b><small>Ошибок — '+s.errors+'<br>Подряд — '+s.streak+'/3</small>';
      label(tile.firstChild,id,false);
      list.append(tile);
    }
    button(box,'Начать повторение',()=>{
      reviewing=true;
      screen('quiz');
      question();
    },'primary');
  }
  button(box,'К урокам',menu);
}

function startQuiz(){
  reviewing=false;
  questions = makeQuiz(unit);
  step = score = 0;
  screen('quiz');
  question();
}

function label(node,id,isName){
  node.textContent = isName ? letters[id].name : letters[id].letter;
  if(!isName){node.lang='ar';node.dir='rtl';}
}

function recordLetter(id,right){
      for(const i of hard()) state.stats[i].wait=Math.max(0,state.stats[i].wait-1);
      const stat=state.stats[id];
      if(right) stat.streak++;
      else { stat.errors++;stat.streak=0; }
      stat.wait=stat.errors && stat.streak<3 ? 2 : 0;
      practice();
}

function question(){
  const ids=hard();
  if(reviewing && !ids.length) return review();
  const due=ids.filter(i=>!state.stats[i].wait);
  let q=reviewing?null:questions[step];
  bonus=reviewing;
  if(bonus){
    const known=Math.max(4,state.passed*4,...ids.map(i=>4*(1+Math.floor(i/4))));
    const pool=shuffle(letters.keys()).filter(i=>i<known && !state.stats[i].wait);
    const pick=due[0] ?? pool.find(i=>i!==lastId) ?? pool[0] ?? ids[0];
    const ask=Math.random()<0.5;
    q=makeQuiz(Math.floor(pick/4)).find(x=>x.id===pick && x.askName===ask) ||
      makeQuiz(Math.floor(pick/4)).find(x=>x.id===pick);
  }
  const {id,askName,options}=q;
  if(options.indexOf(id)===lastPosition){
    const j=(lastPosition+1+Math.floor(Math.random()*3))%4;
    [options[j],options[lastPosition]]=[id,options[j]];
  }
  lastPosition=options.indexOf(id);
  lastId=id;
  if(bonus) meter('Повторение · подряд',Math.min(3,state.stats[id].streak),3);
  else meter('Вопрос',step+1,12);
  el('prompt').textContent = askName?'Как называется буква?':'Выберите букву';
  const target = document.createElement('strong');
  label(target,id,!askName);
  el('prompt').append(target);
  const choices = el('choices');
  choices.replaceChildren();
  el('feedback').textContent = '';
  el('advance').hidden = true;
  options.forEach(option=>{
    const choice = button(choices,'',()=>{
      const right = option===id;
      recordLetter(id,right);
      if(right && !bonus) score++;
  
      if(!right) choice.className = 'wrong';
      for(const b of choices.children) b.disabled = true;
      choices.children[options.indexOf(id)].className = 'correct';
      const answer = document.createElement('span');
      label(answer,id,askName);
      el('feedback').textContent = right?'Верно! ':'Верный ответ — ';
      el('feedback').append(answer);
      el('advance').textContent = !bonus && step===11?'К результату →':'Дальше →';
      el('advance').hidden = false;
    });
    label(choice,option,askName);
  });
}
el('advance').onclick = ()=> !bonus && ++step===12 ? finish() : question();

function finish(){
  const ok = score>=10;
  const passed=state.passed;
  if(ok && unit===passed){
    state.passed++;
    save();
  }
  screen('result');
  const box = el('result');
  box.innerHTML = '<h2>'+score+' из 12</h2><p>'+(ok ?
    (unit===6?'Алфавит пройден!':'Урок пройден!') :
    'Для прохождения нужно 10 верных ответов.')+'</p>';
  if(ok && unit===6) button(box,'Перейти к словам',()=>word(0),'primary');
  if(ok && unit<6) button(box,'Следующий урок →',()=>study(unit+1),'primary');
  button(box,'Повторить тест',startQuiz,ok?'':'primary');
  button(box,'Повторить карточки',()=>study(unit));
}
menu();






function readDaily(d,passed){
  if(!d || d.day!==today() || !Array.isArray(d.tasks) || d.tasks.length!==10 ||
     !Number.isInteger(d.done) || d.done<0 || d.done>10 ||
     !Number.isInteger(d.score) || d.score<0 || d.score>d.done) return null;
  const valid=d.tasks.every(t=>t && ['letter','similar','form','word'].includes(t.type)
    && Number.isInteger(t.id) && t.id>=0 &&
    (t.type==='word' ? passed===7 && t.id<words.length : t.id<Math.max(4,passed*4)));
  return valid?d:null;
}

function newDaily(){
  const limit=Math.max(4,state.passed*4);
  const ids=shuffle(letters.keys()).filter(i=>i<limit);
  const difficult=shuffle(hard().filter(i=>i<limit));
  const priority=[...new Set([...difficult,...ids])].slice(0,4);
  const pairs=ids.filter(i=>similar.some(g=>g.includes(i)));
  const vocabulary=shuffle(words.keys());
  const tasks=[];
  for(const type of ['letter','similar','form','letter','extra','letter','form','similar','letter','extra']){
    const kind=type==='extra'?(limit===28?'word':'form'):type;
    const previous=tasks.at(-1);
    const pool=kind==='word'?vocabulary:kind==='letter'?priority:kind==='similar'?pairs:ids;
    const index=pool.findIndex(i=>!previous || previous.type==='word' || i!==previous.id);
    const id=pool.splice(Math.max(0,index),1)[0];
    tasks.push({type:kind,id});
  }
  return {day:today(),tasks,score:0,done:0};
}

const trainer=el('trainer');
el('lessons').onclick=menu;
el('train').onclick=trainingMenu;
function trainingMenu(){
  screen('trainer');
  trainer.dataset.day=today();
  el('tabs').hidden=false;
  el('bar').hidden=true;
  const d=readDaily(state.daily,state.passed);
  const open=state.passed===7;
  trainer.innerHTML='<div class="exercise"><div class="tag">10 заданий на сегодня</div><h2>Ежедневная тренировка</h2><p></p></div>'+
    '<div class="exercise"><div class="tag">10 слов</div><h2>Собери слово</h2><p>Выбирайте буквы справа налево по русскому переводу.</p></div>';
  const [daily,build]=trainer.children;
  daily.querySelector('p').textContent=d?.done===10?'Сегодня верно '+d.score+' из 10':
    d?'Выполнено '+d.done+' из 10':state.passed?'Повторите трудные буквы, похожие начертания и формы.':'Начните с четырёх букв второго урока.';
  button(daily,d?.done===10?'Пройдено сегодня ✓':d?'Продолжить →':'Начать →',()=>{
    state.daily=readDaily(state.daily,state.passed)||newDaily();
    save();
    dailyTask();
  },'primary').disabled=d?.done===10;
  button(build,open?'Собрать слово →':'Откроется после урока 8',()=>{
    const order=shuffle(words.keys());
    assemble(order,0,0);
  },'primary').disabled=!open;
}

function panel(title){
  screen('trainer');
  el('tabs').hidden=true;
  trainer.replaceChildren();
  button(trainer,'‹ К тренажёру',trainingMenu,'reset');
  const box=document.createElement('div');
  box.className='exercise';
  box.innerHTML='<div class="tag"></div>';
  box.firstChild.textContent=title;
  trainer.append(box);
  return box;
}

function endTraining(points,total){
  const box=panel('Тренировка завершена');
  box.insertAdjacentHTML('beforeend','<h2>Верно '+points+' из '+total+'</h2>');
  button(box,'К тренажёру',trainingMenu,'primary');
}

function assemble(order,n,points){
  if(n===order.length) return endTraining(points,n);
  const box=panel('Слово '+(n+1)+' из '+order.length);
  puzzle(box,order[n],right=>()=>assemble(order,n+1,points+Number(right)),n===order.length-1);
}

function puzzle(box,id,grade,last){
  const [marked,translation,reading]=words[id];
  const text=bareWord(marked);
  box.insertAdjacentHTML('beforeend','<h2>Соберите слово «'+translation+'»</h2><div class="assembled" lang="ar" dir="rtl" aria-live="polite"></div><div class="tiles" dir="rtl"></div><div class="actions"></div>');
  const output=box.querySelector('.assembled'),tiles=box.querySelector('.tiles');
  const actions=box.lastChild, picked=[];
  const chars=shuffle(text);
  if(chars.join('')===text) chars.push(chars.shift());
  function update(){
    output.textContent=picked.map(b=>b.textContent).join('');
    undo.disabled=!picked.length;
    check.disabled=picked.length!==chars.length;
  }
  for(const ch of chars){
    const b=button(tiles,ch,()=>{picked.push(b);b.disabled=true;update();});
    b.lang='ar'; b.dir='rtl';
  }
  const undo=button(actions,'Отменить',()=>{picked.pop().disabled=false;update();});
  const check=button(actions,'Проверить',()=>{
    actions.remove();
    const right=output.textContent===text;
    if(right) output.textContent=marked;
    feedback(box,right,marked,true,grade,last);
    box.querySelector('p').append(' · Чтение примерно «'+reading+'»');
  },'primary');
  update();
}

function feedback(box,right,value,arabic,grade,last){
  const p=document.createElement('p');
  p.setAttribute('role','status');
  p.textContent=right?'Верно!':'Верный ответ — ';
  if(!right){
    const span=document.createElement('span');
    if(arabic){span.lang='ar';span.dir='rtl';}
    span.textContent=value;
    p.append(span);
  }
  box.append(p);
  const next=grade(right);
  practice();
  button(box,last?'К результату':'Дальше →',next,'primary');
}

function dailyTask(){
  const d=state.daily;
  if(d.day!==today()) return trainingMenu();
  if(d.done===10) return endTraining(d.score,10);
  const {type,id}=d.tasks[d.done];
  const box=panel('Задание '+(d.done+1)+' из 10');
  const grade=right=>{
    d.done++;
    if(right) d.score++;
    if(type!=='word') recordLetter(id,right);
    return dailyTask;
  };
  if(type==='word') return puzzle(box,id,grade,d.done===9);
  const names=type==='letter' && d.done%2===0;
  const form=type==='form';
  box.insertAdjacentHTML('beforeend','<h2></h2><strong></strong><div class="trainingChoices"></div>');
  box.querySelector('h2').textContent=form?'Узнайте букву по форме':names?'Как называется буква?':'Выберите букву';
  const sample=box.querySelector('strong');
  label(sample,id,!names && !form);
  if(names||form) sample.className='sample';
  if(form) sample.textContent=shuffle(letters[id].forms.slice(1))[0][1];
  const options=makeQuiz(Math.floor(id/4)).find(q=>q.id===id).options;
  if(options.indexOf(id)===lastPosition){
    const j=(lastPosition+1)%4;
    [options[j],options[lastPosition]]=[id,options[j]];
  }
  lastPosition=options.indexOf(id);
  const choices=box.lastChild;
  for(const option of options){
    const b=button(choices,'',()=>{
      for(const tile of choices.children) tile.disabled=true;
      if(option!==id) b.className='bad';
      choices.children[lastPosition].className='good';
      feedback(box,option===id,names?letters[id].name:letters[id].letter,!names,grade,d.done===9);
    });
    label(b,option,names);
  }
}



function splitWord(text){
  return text.match(/[^\u064B-\u0652][\u064B-\u0652]*/gu) || [];
}
function bareWord(text){
  return text.replace(/[\u064B-\u0652]/gu,'');
}

function introBox(title){
  screen('result');
  el('unit').textContent='Урок 1 · Огласовки';
  const box=el('result');
  box.innerHTML='<small></small>';
  box.firstChild.textContent=title;
  return box;
}

function introCard(i){
  const box=introBox('Знак '+(i+1)+' из '+marks.length);
  const [name,sign,sound]=marks[i];
  box.insertAdjacentHTML('beforeend','<h2>'+name+'</h2><b class="vowel" lang="ar" dir="rtl">'+sign+'</b><strong>'+(sound.length<=2?'Читаем «'+sound+'»':sound)+'</strong>');
  if(i===0) box.insertAdjacentHTML('beforeend','<small>Пунктирный круг показывает место буквы. Читаем только знак.</small>');
  const controls=document.createElement('div');
  controls.className='actions';
  box.append(controls);
  button(controls,'← Назад',()=>introCard(i-1)).disabled=i===0;
  button(controls,i===marks.length-1?'К тесту →':'Далее →',()=>{
    practice();
    if(i===marks.length-1) introTest();
    else introCard(i+1);
  },'primary');
}

function introTest(){
  const order=shuffle(marks.keys());
  let n=0,points=0,previous=-1;
  function ask(){
    const box=introBox('Тест · '+(n+1)+' из '+order.length);
    const id=order[n];
    box.insertAdjacentHTML('beforeend','<h2>Как читать этот знак?</h2><b class="vowel" lang="ar" dir="rtl">'+marks[id][1]+'</b><div class="trainingChoices"></div>');
    const choices=box.lastChild;
    const options=shuffle(marks.keys()).filter(i=>i!==id).slice(0,1);
    previous=previous<0 || Math.random()<0.5 ? Math.floor(Math.random()*2) : 1-previous;
    options.splice(previous,0,id);
    for(const option of options){
      const choice=button(choices,marks[option][2],()=>{
        for(const b of choices.children) b.disabled=true;
        choices.children[previous].className='good';
        const right=option===id;
        if(right) points++;
        else choice.className='bad';
        const p=document.createElement('p');
        p.setAttribute('role','status');
        p.textContent=(right?'Верно! ':'')+marks[id][0]+' — '+marks[id][2].toLowerCase()+'.';
        box.append(p);
        const last=n===order.length-1;
        if(last) state.intro=true;
        practice();
        button(box,last?'К результату':'Дальше →',()=>{
          if(++n<order.length) return ask();
          const end=introBox('Урок пройден');
          end.insertAdjacentHTML('beforeend','<h2>Верно '+points+' из '+order.length+'</h2>');
          button(end,'Урок 2 · Буквы →',()=>study(0),'primary');
          button(end,'Повторить тест',introTest);
          button(end,'Посмотреть знаки',()=>introCard(0));
        },'primary');
      });
    }
  }
  ask();
}
