import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {quizPool,buildQuestionQueue,makeGuessChoices,sameKeySet,createQuiz3d,QUIZ_TOTAL} from '../quiz3d.mjs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const notes=vm.runInNewContext(html.match(/const NOTES = (\[[\s\S]*?\n\]);/)[1]);
const keys=vm.runInNewContext(html.match(/const KEY_IDS = (\[[^\n]*?\]);/)[1]);
const aria=vm.runInNewContext('('+html.match(/const ARIA_FINGER = (\{[\s\S]*?\n\});/)[1]+')');
const groups=vm.runInNewContext('('+html.match(/const KEY_GROUP = Object.freeze\((\{[\s\S]*?\n\})\);/)[1]+')');

assert.deepEqual(Array.from(['1','12','123'].map(range=>quizPool(notes,range).length)),[12,24,37]);
assert(sameKeySet(['L1','L2'],['L2','L1']));
assert(!sameKeySet(['L1'],['L1','L2']));
for(const range of ['1','12','123']){
  for(const mode of ['quiz1','quiz2']){
    const q=buildQuestionQueue(notes,mode,range);
    assert.equal(q.length,QUIZ_TOTAL);
    assert.equal(new Set(q.map(n=>n.id)).size,QUIZ_TOTAL);
    assert(q.every(n=>quizPool(notes,range).some(p=>p.id===n.id)));
  }
  for(const note of quizPool(notes,range)){
    for(let trial=0;trial<10;trial++){
      const choices=makeGuessChoices(note,quizPool(notes,range));
      assert.equal(choices.length,4);
      assert(choices.some(n=>n.id===note.id));
      assert.equal(new Set(choices.map(n=>[...n.keys].sort().join(','))).size,4);
      assert(choices.every(n=>n.oct===note.oct),'3D 운지와 옥타브 단서로 정답을 식별할 수 있어야 한다');
    }
  }
}
const speed=buildQuestionQueue(notes,'speed','123');
assert.equal(speed.length,10);
assert.equal(speed.filter(n=>n.oct===1&&!n.id.includes('s')).length,4);
assert.equal(speed.filter(n=>n.oct===2&&!n.id.includes('s')).length,3);
assert.equal(speed.filter(n=>n.oct<=2&&n.id.includes('s')).length,3);
assert.equal(new Set(speed.map(n=>n.id)).size,10);

/*
 * 브라우저나 GPU 없이 퀴즈 상태 전환을 실행하는 작은 DOM 스텁.
 * 실제 렌더링·포인터 좌표 테스트를 대체하지 않는다.
 */
class MockElement{
  constructor(){this.innerHTML='';this.textContent='';this.hidden=false;this.dataset={};this.attrs={};this.classList={add(){},remove(){}};}
  setAttribute(k,v){this.attrs[k]=v}
  closest(){return this}
}
class MockPanel extends MockElement{
  constructor(){
    super();this.handlers={};
    this.elements={'.q3-body':new MockElement(),'.q3-feedback':new MockElement(),'.q3-actions':new MockElement(),'.q3-progress':new MockElement(),'.q3-score':new MockElement(),'.q3-record':new MockElement()};
  }
  querySelector(sel){
    if(this.elements[sel])return this.elements[sel];
    const id=sel.match(/\[data-guess="([^"]+)"\]/)?.[1];
    return id?this.querySelectorAll('[data-guess]').find(b=>b.dataset.guess===id):null;
  }
  querySelectorAll(sel){
    const attr=sel==='[data-guess]'?'guess':'q3-key', prop=attr==='guess'?'guess':'q3Key';
    return [...this.elements['.q3-body'].innerHTML.matchAll(new RegExp(`data-${attr}="([^"]+)"`,'g'))].map(m=>{
      const b=new MockElement();b.dataset[prop]=m[1];return b;
    });
  }
  addEventListener(event,fn){this.handlers[event]=fn}
  click(dataset){const target=new MockElement();target.dataset=dataset;this.handlers.click({target})}
}
const panel=new MockPanel(),storage=new Map();
globalThis.document={getElementById:id=>id==='quiz-panel'?panel:null,createElement:()=>new MockElement(),head:{append(){}}};
globalThis.localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)};
let currentKeys=[],lastLabel='',played=[],restored=[],stopped=[];
const quiz=createQuiz3d({notes,keyIds:keys,ariaFinger:aria,keyGroup:groups,
  showKeys(next,{label}={}){currentKeys=Array.from(next);lastLabel=label},
  restoreLearn:id=>restored.push(id),stopLearning:mode=>stopped.push(mode),
  playNote:id=>played.push(id),stopSound(){}});

quiz.start('quiz1');
assert.equal(quiz.mode,'quiz1');assert.equal(stopped.at(-1),'quiz1');
for(let i=0;i<QUIZ_TOTAL;i++){
  assert(lastLabel.includes('운지 보고 맞히기'));
  const choice=panel.querySelectorAll('[data-guess]').find(b=>sameKeySet(notes.find(n=>n.id===b.dataset.guess).keys,currentKeys));
  assert(choice,'현재 3D 운지와 동일한 답이 후보에 있어야 함');
  panel.click(choice.dataset);
  assert(panel.elements['.q3-feedback'].textContent.startsWith('정답!'));
  panel.click({q3Action:'next'});
}
assert(panel.elements['.q3-body'].innerHTML.includes('10 / 10 정답'));
assert.equal(played.length,10);
assert.equal(JSON.parse(storage.get('fluteEdu.3dQuiz')).best.quiz1,10);

quiz.start('quiz2');
assert.equal(quiz.mode,'quiz2');assert.equal(currentKeys.length,0);
for(let i=0;i<QUIZ_TOTAL;i++){
  // 실제 모델의 키 버튼과 15키 패드가 사용하는 같은 toggleKey API다.
  const note=notes.find(n=>lastLabel.startsWith(`${n.ko} (${n.name})`));
  assert(note);assert.equal(panel.querySelectorAll('[data-q3-key]').length,15);
  note.keys.forEach(k=>assert(quiz.toggleKey(k)));
  assert(sameKeySet(currentKeys,note.keys));
  panel.click({q3Action:'check'});
  assert(panel.elements['.q3-feedback'].textContent.startsWith('완벽해요!'));
  assert(!quiz.toggleKey(keys[0]),'채점 후 다음 문제까지 키 변경 차단');
  panel.click({q3Action:'next'});
}
assert(panel.elements['.q3-body'].innerHTML.includes('10 / 10 정답'));
assert.equal(JSON.parse(storage.get('fluteEdu.3dQuiz')).best.build,10);

quiz.start('quiz2');
assert(panel.elements['.q3-body'].innerHTML.includes('3D 화면이 보일 때는'));
panel.click({q3Action:'check'});
assert(panel.elements['.q3-feedback'].textContent.includes('키 버튼에 정답 운지를 표시했어요.'));
assert(!panel.elements['.q3-feedback'].textContent.includes('3D 모델에 정답 운지를 표시'));

quiz.start('speed');
assert.equal(quiz.mode,'speed');
for(let i=0;i<QUIZ_TOTAL;i++){
  const prompt=panel.elements['.q3-body'].innerHTML;
  const note=notes.find(n=>prompt.includes(`<strong>${n.ko} (${n.name})</strong>`));
  assert(note);
  assert(quiz.handleNote(note.id));
  assert(panel.elements['.q3-feedback'].textContent.startsWith('정답'));
  panel.click({q3Action:'next'});
}
assert(panel.elements['.q3-body'].innerHTML.includes('10 / 10 정답'));
assert.equal(JSON.parse(storage.get('fluteEdu.3dQuiz')).best.speed.score,10);

quiz.start('speed');
quiz.pause();quiz.pause();
assert(quiz.handleNote('C4'),'학습 모드가 아니면 노트 입력을 가로챈다');
quiz.resume();quiz.resume();quiz.exit();
assert.equal(quiz.mode,'learn');assert.equal(panel.hidden,true);assert.equal(restored.length,1);assert.equal(quiz.handleNote('C4'),false);
console.log('PASS: quiz ranges, 4-choice unique fingerings, 24 shortcut speed pool, 3 ten-question sessions, 15-key grading, local bests, pause/exit');
