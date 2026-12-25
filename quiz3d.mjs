/* 3D 운지 학습 모드. 운지 데이터·3D 렌더러·소리는 기본 앱에서 공유한다. */
export const QUIZ_TOTAL = 10;
const TIME_LIMIT = 5000;
const STORAGE_KEY = "fluteEdu.3dQuiz";
const MODES = ["quiz1","quiz2","speed"];
const GROUPS = [
  {label:"엄지",keys:["thumbBb","thumbB"]},
  {label:"왼손",keys:["L1","L2","L3","gis"]},
  {label:"오른손",keys:["R1","R2","R3"]},
  {label:"사이드·트릴",keys:["bbSide","tr1","tr2"]},
  {label:"오른 새끼",keys:["eb","lowCis","lowC"]}
];
const KEY_LABEL = {
  thumbBb:"엄지 B♭",thumbB:"엄지 B",L1:"검지",L2:"중지",L3:"약지",gis:"G♯ 레버",
  R1:"검지",R2:"중지",R3:"약지",bbSide:"사이드 B♭",tr1:"D 트릴",tr2:"D♯ 트릴",
  eb:"E♭ 키",lowCis:"C♯ 롤러",lowC:"C 롤러"
};
const escapeHtml = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const noteName = note => `${note.ko} (${note.name})`;
const keySignature = keys => [...new Set(keys)].sort().join(",");
export const sameKeySet = (a,b) => keySignature(a) === keySignature(b);
export function shuffle(items, random=Math.random){
  const copy = [...items];
  for (let i=copy.length-1; i>0; i--){
    const j=Math.floor(random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}
export function quizPool(notes, range){
  const octs=range==="1" ? [1] : range==="123" ? [1,2,3] : [1,2];
  return notes.filter(note => octs.includes(note.oct));
}
export function buildQuestionQueue(notes, mode, range, random=Math.random){
  if (mode==="speed"){
    // 기존 24개 단축키 범위에서 낮은 온음 4·높은 온음 3·반음 3문제.
    const low=notes.filter(note=>note.oct===1&&!note.id.includes("s"));
    const high=notes.filter(note=>note.oct===2&&!note.id.includes("s"));
    const accidental=notes.filter(note=>note.oct<=2&&note.id.includes("s"));
    return shuffle([...shuffle(low,random).slice(0,4),...shuffle(high,random).slice(0,3),...shuffle(accidental,random).slice(0,3)],random);
  }
  return shuffle(quizPool(notes,range),random).slice(0,QUIZ_TOTAL);
}
export function makeGuessChoices(question,pool,random=Math.random){
  // 옥타브도 문제에 표시한다. 같은 키 조합의 음은 오답 후보로 쓰지 않는다.
  const used=new Set([keySignature(question.keys)]);
  const unique=pool.filter(n=>n.id!==question.id).sort((a,b)=>
    Number(a.oct!==question.oct)-Number(b.oct!==question.oct)||
    Math.abs(a.midi-question.midi)-Math.abs(b.midi-question.midi)
  ).filter(n=>{
    const sig=keySignature(n.keys);
    if(used.has(sig))return false;
    used.add(sig);return true;
  });
  const sameOctave=unique.filter(n=>n.oct===question.oct);
  const ranked=sameOctave.length>=3 ? sameOctave : unique;
  return shuffle([question,...shuffle(ranked.slice(0,Math.min(8,ranked.length)),random).slice(0,3)],random);
}
const styles=`
#quiz-panel[hidden]{display:none!important}
#quiz-panel{min-width:0;border:1px solid var(--line,#d8dee8);border-radius:var(--radius,8px);background:var(--surface,#fff);padding:12px;display:flex;flex-direction:column;gap:12px}
#quiz-panel .q3-header{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px}
#quiz-panel .q3-title{font-size:1rem;font-weight:850}
#quiz-panel .q3-actions,#quiz-panel .q3-review{display:flex;flex-wrap:wrap;gap:6px}
#quiz-panel button,#quiz-panel select{min-height:44px;border:1px solid var(--line,#d8dee8);border-radius:var(--radius,8px);padding:8px 10px;background:var(--surface,#fff);color:var(--ink,#20283a);font-size:.84rem;font-weight:750;cursor:pointer}
#quiz-panel button:hover:not(:disabled){border-color:var(--accent,#b8893a)}
#quiz-panel button[aria-pressed=true],#quiz-panel .q3-primary{background:#f8f1e5;border-color:var(--accent,#b8893a);color:#654516}
#quiz-panel .q3-meta{display:flex;align-items:center;flex-wrap:wrap;gap:8px;font-size:.86rem}
#quiz-panel .q3-meta label{display:flex;align-items:center;gap:6px}
#quiz-panel .q3-progress{flex:1 1 70px;min-width:36px;max-width:none;height:8px;accent-color:var(--accent,#b8893a)}
#quiz-panel .q3-score{font-weight:850;white-space:nowrap}
#quiz-panel .q3-question{font-size:.92rem;line-height:1.5;font-weight:720;margin-bottom:10px}
#quiz-panel .q3-choices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#quiz-panel .q3-choices button{font-size:1rem;min-height:54px}
#quiz-panel .q3-choices small{display:block;font-size:.76rem;margin-top:3px;font-weight:650;color:var(--muted,#687184)}
#quiz-panel .q3-pad{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:7px;margin-bottom:12px}
#quiz-panel .q3-keygroup{display:flex;flex-direction:column;gap:5px;background:var(--surface-soft,#eef2f6);padding:7px;border-radius:6px}
#quiz-panel .q3-keygroup h4{font-size:.78rem;line-height:1.25;color:var(--muted,#687184)}
#quiz-panel .q3-key{width:100%;text-align:left;line-height:1.2;border-left:4px solid var(--key-color,#b8893a);min-height:44px}
#quiz-panel .q3-key[aria-pressed=true]{background:#f8f1e5;box-shadow:inset 0 0 0 1px #b8893a;border-left-color:var(--key-color,#b8893a)}
#quiz-panel button:disabled{cursor:default}
#quiz-panel .q3-correct{background:#e4f6eb!important;color:#10623f!important;border-color:#18845b!important}
#quiz-panel .q3-wrong{background:#fde9e6!important;color:#9a2822!important;border-color:#c23b32!important}
#quiz-panel .q3-missing{background:#fff4d6!important;color:#795200!important;border-color:#c89417!important}
#quiz-panel .q3-feedback{font-size:.85rem;line-height:1.5;margin:7px 0;overflow-wrap:anywhere}
#quiz-panel .q3-status{font-size:.76rem;font-weight:700;color:var(--muted,#687184);margin-top:2px}
#quiz-panel .q3-speed-target{text-align:center;background:var(--surface-soft,#eef2f6);padding:12px 8px;border-radius:6px}
#quiz-panel .q3-speed-target strong{display:block;font-size:1.42rem;margin:3px}
#quiz-panel .q3-speed-target span{font-size:.79rem;color:var(--muted,#687184)}
#quiz-panel .q3-speed-track{height:8px;border-radius:8px;overflow:hidden;background:#e4e9ef;margin:12px 0}
#quiz-panel .q3-speed-fill{width:100%;height:100%;background:var(--accent,#b8893a);transform-origin:left;animation:q3-timeout 5s linear forwards}
#quiz-panel.q3-paused .q3-speed-fill{animation-play-state:paused}
#quiz-panel .q3-summary{font-size:.92rem;line-height:1.5;display:flex;flex-direction:column;gap:8px}
#quiz-panel .q3-summary strong{font-size:1.35rem}
#quiz-panel .q3-practice-detail{margin-top:8px;font-size:.82rem;color:var(--muted,#687184)}
#quiz-panel .q3-practice-detail summary{cursor:pointer;min-height:28px}
#quiz-panel .q3-practice-detail ul{margin:6px 0 0;padding-left:20px;line-height:1.7}
@keyframes q3-timeout{to{transform:scaleX(0)}}
@media(prefers-reduced-motion:reduce){#quiz-panel .q3-speed-fill{animation:none}}
@media(max-width:400px){#quiz-panel .q3-pad{grid-template-columns:repeat(2,minmax(0,1fr))}}
`;
function safeNumber(value,max=Infinity){
  return Number.isFinite(value) ? Math.max(0,Math.min(max,value)) : 0;
}
function loadProgress(notes,storageKey){
  const blank={version:1,best:{quiz1:0,build:0,speed:null},notes:{}};
  const read=key=>{try{return JSON.parse(localStorage.getItem(key)||"null")}catch{return null}};
  const flute=storageKey===STORAGE_KEY; // 이전 앱의 기록은 플루트 것이다
  const saved=read(storageKey), legacy=flute?read("fluteEdu.v2"):null;
  const source=saved?.version===1?saved:legacy;
  const legacyRecord=(key)=>{try{return flute?safeNumber(Number(localStorage.getItem(key)),10):0}catch{return 0}};
  for(const key of ["quiz1","build"]){
    blank.best[key]=Math.max(safeNumber(source?.best?.[key],10),legacyRecord(key==="quiz1"?"fluteQuizBest1":"fluteQuizBest2"));
  }
  if(source?.best?.speed&&Number.isFinite(source.best.speed.score)){
    blank.best.speed={score:safeNumber(source.best.speed.score,10),avgResponseMs:safeNumber(source.best.speed.avgResponseMs,TIME_LIMIT)};
  }
  for(const note of notes){
    const s=source?.notes?.[note.id];
    if(s&&typeof s==="object"){
      blank.notes[note.id]={attempts:safeNumber(s.attempts),correct:safeNumber(s.correct),streak:safeNumber(s.streak),avgResponseMs:safeNumber(s.avgResponseMs),mastery:safeNumber(s.mastery,5),lastSeen:typeof s.lastSeen==="string"?s.lastSeen:null};
    }
  }
  return blank;
}
function vibrate(pattern){try{navigator.vibrate?.(pattern)}catch{}}

export function createQuiz3d({notes,keyIds,ariaFinger,keyGroup,showKeys,restoreLearn,stopLearning,playNote,stopSound,storageKey=STORAGE_KEY}){
  const panel=document.getElementById("quiz-panel");
  if(!panel)throw new Error("quiz-panel is required");
  if(!document.getElementById("quiz3d-style")){
    const style=document.createElement("style");style.id="quiz3d-style";style.textContent=styles;document.head.append(style);
  }
  let byId=new Map(notes.map(n=>[n.id,n]));
  let progress=loadProgress(notes,storageKey);
  let range="12", mode="learn", queue=[], index=0, score=0, phase="idle", missed=new Set(), selected=new Set(), results=[], daily=false;
  let timer=null, timerAction=null, remaining=0, deadline=0, paused=false, startedAt=0, elapsed=0, epoch=0;
  const q=()=>queue[index];
  const find=selector=>panel.querySelector(selector);
  const body=()=>find(".q3-body");
  const feedback=()=>find(".q3-feedback");
  const save=()=>{try{localStorage.setItem(storageKey,JSON.stringify(progress))}catch{}};
  const elapsedMs=()=>Math.round(elapsed+(paused?0:Math.max(0,performance.now()-startedAt)));
  const duration=()=>mode==="speed"?Math.min(elapsedMs(),TIME_LIMIT):elapsedMs();
  const record=(note,correct,responseMs)=>{
    const prev=progress.notes[note.id]||{attempts:0,correct:0,streak:0,avgResponseMs:0,mastery:0};
    const attempts=prev.attempts+1;
    const delta=correct?(responseMs>4000?1:2):-1;
    progress.notes[note.id]={attempts,correct:prev.correct+(correct?1:0),streak:correct?prev.streak+1:0,
      avgResponseMs:Math.round((prev.avgResponseMs*prev.attempts+responseMs)/attempts),
      mastery:Math.max(0,Math.min(5,prev.mastery+delta)),lastSeen:new Date().toISOString()};
    save();
  };
  function clearTimer(){
    if(timer!==null)clearTimeout(timer);
    timer=null;timerAction=null;remaining=0;deadline=0;
  }
  function schedule(action,delay){
    clearTimer();
    timerAction=action;remaining=Math.max(0,delay);
    if(paused)return;
    const currentEpoch=epoch;deadline=performance.now()+remaining;
    timer=setTimeout(()=>{
      timer=null;timerAction=null;remaining=0;deadline=0;
      if(currentEpoch===epoch&&mode!=="learn"&&!paused)action();
    },remaining);
  }
  function pause(){
    if(mode==="learn"||paused||phase==="result")return;
    if(phase==="question")elapsed+=Math.max(0,performance.now()-startedAt);
    paused=true;panel.classList.add("q3-paused");
    if(timer!==null){
      remaining=Math.max(0,deadline-performance.now());
      clearTimeout(timer);timer=null;
    }
    stopSound?.();
  }
  function resume(){
    if(!paused||mode==="learn")return;
    paused=false;panel.classList.remove("q3-paused");
    if(phase==="question")startedAt=performance.now();
    if(timerAction){const action=timerAction, delay=remaining;schedule(action,delay)}
  }
  function renderShell(){
    panel.hidden=false;
    panel.innerHTML=`<div class="q3-header"><strong class="q3-title">${mode==="quiz1"?"운지 맞히기":mode==="quiz2"?"직접 운지":"스피드 연습"}</strong><button type="button" data-q3-action="exit">배우기로</button></div>
      <div class="q3-meta">
        ${mode==="speed"?'<span class="q3-status">1~2옥타브 단축키 · 5초</span>':
          `<label>출제 범위<select id="quiz-range" aria-label="출제 범위"><option value="1" ${range==="1"?"selected":""}>1옥타브</option><option value="12" ${range==="12"?"selected":""}>1~2옥타브</option><option value="123" ${range==="123"?"selected":""}>전체 ${notes.length}음</option></select></label>`}
        <progress class="q3-progress" aria-label="문제 진행률" max="${QUIZ_TOTAL}" value="0"></progress>
        <span class="q3-score" aria-live="polite">0 / ${QUIZ_TOTAL}</span>
      </div>
      <div class="q3-body"></div>
      <div class="q3-status q3-record"></div>
      ${mode==="quiz1"?'<button type="button" data-q3-action="daily">오늘의 5분 연습</button>':""}`;
    updateStats();
  }
  function updateStats(){
    const bar=find(".q3-progress"), scoreEl=find(".q3-score"), recordEl=find(".q3-record");
    if(bar)bar.value=results.length;
    if(scoreEl)scoreEl.textContent=`정답 ${score} / ${QUIZ_TOTAL}`;
    if(recordEl){
      const b=mode==="quiz1"?progress.best.quiz1:mode==="quiz2"?progress.best.build:progress.best.speed?.score||0;
      const mastered=notes.filter(n=>progress.notes[n.id]?.mastery>=4).length;
      recordEl.textContent=`최고 ${b} / ${QUIZ_TOTAL} · 익숙한 음 ${mastered} / ${notes.length}`;
    }
  }
  function dailyQueue(){
    const pool=quizPool(notes,range);
    const seen=pool.filter(n=>progress.notes[n.id]).sort((a,b)=>
      progress.notes[a.id].mastery-progress.notes[b.id].mastery||
      new Date(progress.notes[a.id].lastSeen||0)-new Date(progress.notes[b.id].lastSeen||0));
    const fresh=shuffle(pool.filter(n=>!progress.notes[n.id]));
    const weak=[...seen.slice(0,7),...fresh.slice(0,3)];
    const filled=[...weak,...shuffle(pool.filter(n=>!weak.includes(n)))];
    return shuffle(filled.slice(0,QUIZ_TOTAL));
  }
  function start(nextMode="quiz1",options={}){
    if(!MODES.includes(nextMode)){exit();return}
    clearTimer();epoch++;paused=false;panel.classList.remove("q3-paused");
    mode=nextMode;daily=!!options.daily&&mode==="quiz1";queue=daily?dailyQueue():buildQuestionQueue(notes,mode,range);
    index=0;score=0;missed=new Set();selected=new Set();results=[];phase="idle";
    stopSound?.();stopLearning(mode);renderShell();nextQuestion();
  }
  function exit(noteId){
    if(mode==="learn")return;
    clearTimer();epoch++;mode="learn";phase="idle";paused=false;panel.hidden=true;panel.classList.remove("q3-paused");panel.innerHTML="";
    stopSound?.();restoreLearn(noteId);
  }
  function nextQuestion(){
    clearTimer(); if(mode==="learn")return;
    if(phase==="feedback")index++;
    if(index>=queue.length){showEnd();return}
    selected=new Set();phase="question";elapsed=0;startedAt=performance.now();
    if(mode==="quiz1")showGuess();
    else if(mode==="quiz2")showBuild();
    else showSpeed();
    startedAt=performance.now();
    updateStats();
  }
  function showGuess(){
    const question=q();
    showKeys(question.keys,{label:`운지 보고 맞히기 · ${question.oct}옥타브`,hideNames:true});
    const choices=makeGuessChoices(question,quizPool(notes,range));
    body().innerHTML=`<p class="q3-question">문제 ${index+1} / ${QUIZ_TOTAL} · ${daily?"오늘의 복습 · ":""}${question.oct}옥타브의 3D 기본 운지를 보고 음을 고르세요.</p>
      <div class="q3-choices" role="group" aria-label="정답 후보">${choices.map(n=>`<button type="button" data-guess="${n.id}">${escapeHtml(n.ko)}<small>${escapeHtml(n.name)}</small></button>`).join("")}</div>
      <div class="q3-feedback" role="status" aria-live="polite"></div><div class="q3-actions"></div>`;
  }
  function showBuild(){
    const question=q();
    showKeys([],{label:`${noteName(question)} · 직접 누르기`,hideNames:false});
    body().innerHTML=`<p class="q3-question">문제 ${index+1} / ${QUIZ_TOTAL} · <strong>${escapeHtml(noteName(question))}</strong>의 기본 운지를 직접 만드세요. 아래 ${keyIds.length}개 키 버튼을 사용하세요. 3D 화면이 보일 때는 악기의 키도 직접 누를 수 있어요.</p>
      <div class="q3-pad" role="group" aria-label="${keyIds.length}개 키">
        ${GROUPS.map(g=>`<div class="q3-keygroup"><h4>${escapeHtml(g.label)}</h4>${g.keys.filter(k=>keyIds.includes(k)).map(k=>`<button type="button" class="q3-key" data-q3-key="${k}" style="--key-color:var(--c-${escapeHtml(keyGroup[k])},#b8893a)" aria-label="${escapeHtml(ariaFinger[k])}" aria-pressed="false" title="${escapeHtml(ariaFinger[k])}">${escapeHtml(KEY_LABEL[k]||k)}</button>`).join("")}</div>`).join("")}
      </div><div class="q3-actions"><button type="button" class="q3-primary" data-q3-action="check">확인</button><button type="button" data-q3-action="clear">모두 지우기</button></div>
      <div class="q3-feedback" role="status" aria-live="polite"></div>`;
  }
  function showSpeed(){
    const question=q();
    showKeys([],{label:"스피드 연습 · 답을 고르세요",hideNames:true,octave:question.oct});
    body().innerHTML=`<div class="q3-speed-target"><span>문제 ${index+1} / ${QUIZ_TOTAL} · ${question.oct}옥타브</span><strong>${escapeHtml(noteName(question))}</strong><span>5초 안에 계이름 버튼 또는 키보드 단축키를 누르세요.</span></div>
      <div class="q3-speed-track" aria-label="응답 제한 시간 5초"><div class="q3-speed-fill"></div></div>
      <div class="q3-feedback" role="status" aria-live="polite"></div><div class="q3-actions"></div>`;
    schedule(()=>finishSpeed(null),TIME_LIMIT);
  }
  function result(correct,responseMs){
    const question=q();phase="feedback";clearTimer();
    if(correct){score++;playNote?.(question.id, mode==="speed"?.65:.9);vibrate(20)}
    else{missed.add(question.id);vibrate([20,30,20])}
    results.push({noteId:question.id,correct,responseMs});record(question,correct,responseMs);updateStats();
  }
  function nextButton(auto){
    find(".q3-actions").innerHTML='<button type="button" class="q3-primary" data-q3-action="next">다음 문제</button>';
    if(auto)schedule(nextQuestion,auto);
  }
  function answerGuess(noteId){
    if(mode!=="quiz1"||phase!=="question"||paused)return false;
    const answer=find(`[data-guess="${noteId}"]`);if(!answer)return false;
    const question=q(),ok=question.id===noteId,ms=duration();
    result(ok,ms);
    panel.querySelectorAll("[data-guess]").forEach(btn=>{
      btn.disabled=true;
      if(btn.dataset.guess===question.id)btn.classList.add("q3-correct");
      else if(btn.dataset.guess===noteId)btn.classList.add("q3-wrong");
    });
    showKeys(question.keys,{label:noteName(question),hideNames:false});
    feedback().textContent=ok?`정답! ${noteName(question)} · ${ms}ms`:`정답은 ${noteName(question)}입니다. ${question.tip||""}`;
    nextButton(ok?1500:2800);return true;
  }
  function renderSelected(){
    panel.querySelectorAll("[data-q3-key]").forEach(btn=>btn.setAttribute("aria-pressed",String(selected.has(btn.dataset.q3Key))));
    showKeys(keyIds.filter(k=>selected.has(k)),{label:`${noteName(q())} · ${selected.size}개 선택`,hideNames:false});
  }
  function toggleKey(id){
    if(mode!=="quiz2"||phase!=="question"||paused||!keyIds.includes(id))return false;
    if(selected.has(id))selected.delete(id);else selected.add(id);
    renderSelected();return true;
  }
  function answerBuild(){
    if(mode!=="quiz2"||phase!=="question"||paused)return;
    const question=q(), target=new Set(question.keys), ms=duration();
    const correct=sameKeySet([...selected],question.keys);
    result(correct,ms);
    panel.querySelectorAll("[data-q3-key]").forEach(btn=>{
      const k=btn.dataset.q3Key;btn.disabled=true;
      if(target.has(k)&&selected.has(k))btn.classList.add("q3-correct");
      else if(target.has(k))btn.classList.add("q3-missing");
      else if(selected.has(k))btn.classList.add("q3-wrong");
    });
    const wrong=keyIds.filter(k=>selected.has(k)&&!target.has(k)).map(k=>ariaFinger[k]);
    const missing=keyIds.filter(k=>target.has(k)&&!selected.has(k)).map(k=>ariaFinger[k]);
    feedback().textContent=correct?`완벽해요! ${ms}ms`:
      `잘못 누름: ${wrong.join(", ")||"없음"} · 빠뜨림: ${missing.join(", ")||"없음"}. ${question.tip||""} 키 버튼에 정답 운지를 표시했어요.`;
    // 채점 후 실제 3D 정답을 보여 주고, 패드에는 입력과 누락을 색으로 남긴다.
    showKeys(question.keys,{label:`${noteName(question)} · 정답 운지`,hideNames:false});nextButton();
  }
  function finishSpeed(noteId){
    if(mode!=="speed"||phase!=="question"||paused)return;
    if(duration()>=TIME_LIMIT)noteId=null;
    const question=q(),ms=noteId===null?TIME_LIMIT:duration(),ok=question.id===noteId;
    result(ok,ms);
    const track=find(".q3-speed-track");if(track)track.hidden=true;
    showKeys(question.keys,{label:`${noteName(question)} · 정답 운지`,hideNames:false,octave:question.oct});
    feedback().textContent=ok?`정답 · ${ms}ms`:`${noteId===null?"시간 초과":"오답"} · 정답: ${noteName(question)}`;
    nextButton(ok?500:900);
  }
  function handleNote(noteId){
    if(mode==="learn")return false;
    if(mode==="speed"&&byId.has(noteId))finishSpeed(noteId);
    return true;
  }
  function showEnd(){
    clearTimer();phase="result";
    const average=results.length?Math.round(results.reduce((sum,r)=>sum+r.responseMs,0)/results.length):0;
    if(mode==="speed"){
      const previous=progress.best.speed;
      if(!previous||score>previous.score||(score===previous.score&&average<previous.avgResponseMs)){
        progress.best.speed={score,avgResponseMs:average};
      }
    }else{
      const key=mode==="quiz1"?"quiz1":"build";progress.best[key]=Math.max(progress.best[key],score);
    }
    save();updateStats();
    const review=[...missed].map(id=>byId.get(id)).filter(Boolean);
    body().innerHTML=`<div class="q3-summary">
      <strong>${score} / ${QUIZ_TOTAL} 정답</strong>
      <p>${mode==="speed"?`평균 응답 ${average}ms · `:""}${score===QUIZ_TOTAL?"모든 문제를 정확히 맞혔어요!":"틀린 음을 다시 확인해 보세요."}</p>
      ${review.length?`<h4>다시 볼 음</h4><div class="q3-review">${review.map(n=>`<button type="button" data-q3-review="${n.id}">${escapeHtml(noteName(n))}</button>`).join("")}</div>`:""}
      <details class="q3-practice-detail"><summary>문제별 결과</summary><ul>${results.map(r=>`<li>${escapeHtml(noteName(byId.get(r.noteId)))} · ${r.correct?"정답":"오답"} · ${r.responseMs}ms</li>`).join("")}</ul></details>
      <div class="q3-actions"><button class="q3-primary" type="button" data-q3-action="again">다시 도전</button><button type="button" data-q3-action="exit">배우기로</button></div>
    </div>`;
    showKeys(queue.at(-1)?.keys||[],{label:"퀴즈 완료",hideNames:true});
  }
  panel.addEventListener("click",event=>{
    const btn=event.target.closest("button");if(!btn||btn.disabled)return;
    if(btn.dataset.guess){answerGuess(btn.dataset.guess);return}
    if(btn.dataset.q3Key){toggleKey(btn.dataset.q3Key);return}
    if(btn.dataset.q3Review){exit(btn.dataset.q3Review);return}
    switch(btn.dataset.q3Action){
      case "exit":exit();break;
      case "daily":start("quiz1",{daily:true});break;
      case "again":start(mode,{daily});break;
      case "next":if(phase==="feedback"&&!paused)nextQuestion();break;
      case "check":answerBuild();break;
      case "clear":if(mode==="quiz2"&&phase==="question"&&!paused){selected.clear();renderSelected()}break;
    }
  });
  panel.addEventListener("change",event=>{
    if(event.target.id==="quiz-range"&&["1","12","123"].includes(event.target.value)){
      range=event.target.value;
      if(mode==="quiz1"||mode==="quiz2")start(mode);
    }
  });
  /* 악기를 바꿨을 때: 그 악기의 운지표 · 키 · 학습 기록으로 */
  function setData(next){
    exit();
    ({notes,keyIds,storageKey=STORAGE_KEY}=next);
    byId=new Map(notes.map(n=>[n.id,n]));
    progress=loadProgress(notes,storageKey);
  }
  return {start,exit,get mode(){return mode},handleNote,toggleKey,pause,resume,setData};
}
