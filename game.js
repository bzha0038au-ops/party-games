"use strict";
const el=id=>document.getElementById(id);

const shuffle=(xs,rng=Math.random)=>{const a=[...xs];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const take=(db,cat)=>cat==="mix"?Object.values(db).flat():db[cat];
const newRound=(n,pair,rng=Math.random)=>{
  const spy=Math.floor(rng()*n)+1, split=rng()<.5?pair:[pair[1],pair[0]];
  return {n,spy,split,alive:Array.from({length:n},(_,i)=>i+1),current:1,phase:"deal",last:null};
};
function eliminate(round,p){
 if(!round.alive.includes(p))return;
 round.alive=round.alive.filter(x=>x!==p);
 round.last=p;
 round.phase=(p===round.spy||round.alive.length===2)?"result":"discuss";
}
if(typeof module!=="undefined")module.exports={shuffle,take,newRound,eliminate};
if(typeof document!=="undefined"){
const gt=el("guess-tab"),st=el("spy-tab");
function tab(which){const g=which==="guess";if(g&&round?.phase==="peek"){round.phase="deal";renderSpy()}gt.setAttribute("aria-selected",String(g));st.setAttribute("aria-selected",String(!g));gt.tabIndex=g?0:-1;st.tabIndex=g?-1:0;el("guess-panel").hidden=!g;el("spy-panel").hidden=g}
gt.onclick=()=>tab("guess");st.onclick=()=>tab("spy");[gt,st].forEach(btn=>btn.onkeydown=e=>{if(["ArrowLeft","ArrowRight","Home","End"].includes(e.key)){e.preventDefault();const g=e.key==="Home"||(e.key!=="End"&&btn===st);tab(g?"guess":"spy");(g?gt:st).focus()}});
function options(db,pair){return '<option value="mix">全部混合（'+take(db,"mix").length+(pair?' 对':' 题')+'）</option>'+Object.keys(db).map(k=>'<option value="'+k+'">'+k+'（'+db[k].length+(pair?' 对':' 题')+'）</option>').join("")}
el("guess-deck").innerHTML=options(BANK.guess,false);
let bag=[], lastGuess=null, currentGuess=null, faceUp=false;
const flip=el("guess-flip"), front=el("guess-word");
const drawLabel=()=>{el("guess-left").textContent="这轮还剩 "+bag.length+" 题 · 抽完自动重洗"};
function makeBag(){bag=shuffle(take(BANK.guess,el("guess-deck").value));if(bag.length>1&&bag.at(-1)===lastGuess)[bag[0],bag[bag.length-1]]=[bag.at(-1),bag[0]];}
function nextCard(){
 if(!bag.length)makeBag();
 currentGuess=bag.pop();lastGuess=currentGuess;faceUp=false;
 flip.classList.add("skip-flip");
 flip.classList.remove("face-up");front.textContent="";front.setAttribute("aria-hidden","true");
 flip.setAttribute("aria-label","翻开猜词卡");
 void flip.offsetWidth;flip.classList.remove("skip-flip");drawLabel();
}
function resetGuess(){lastGuess=null;makeBag();nextCard()}
el("guess-deck").onchange=resetGuess;el("reset-guess").onclick=resetGuess;
el("draw").onclick=nextCard;
flip.onclick=()=>{
 if(faceUp)return;faceUp=true;
 front.textContent=currentGuess;front.removeAttribute("aria-hidden");flip.classList.add("face-up");flip.setAttribute("aria-label","题目："+currentGuess);
};
let round=null, config={n:3,cat:"mix"}, decks={};const box=el("spy-stage");
function start(n,cat){config={n,cat};if(!decks[cat]?.length)decks[cat]=shuffle(take(BANK.spy,cat));round=newRound(n,decks[cat].pop());renderSpy()}
function button(id,label,style="primary"){return '<button id="'+id+'" class="'+style+'" type="button">'+label+'</button>'}
function on(id,fn){const x=el(id);if(x)x.onclick=fn}
function renderSpy(){
 if(!round){
  box.innerHTML='<p>同一部手机轮流看词。每人说一句线索，不许直接说出词。讨论后一起投票。</p><label class="field">人数<select id="spy-n">'+Array.from({length:8},(_,i)=>'<option value="'+(i+3)+'">'+(i+3)+' 人</option>').join("")+'</select></label><label class="field">题库<select id="spy-deck">'+options(BANK.spy,true)+'</select></label>'+button("start","开始发牌","primary solo")+'<p class="small">每局 1 位卧底。3 人局一轮定胜负；票数打平就再投。</p>';
  el("spy-n").value=config.n;el("spy-deck").value=config.cat;on("start",()=>start(Number(el("spy-n").value),el("spy-deck").value));return;
 }
 if(round.phase==="deal"||round.phase==="peek"){
  const peek=round.phase==="peek";
  box.innerHTML='<div class="badge">'+round.current+' / '+round.n+' 号玩家</div><div class="card '+(peek?'spy-flip':'' )+'" aria-live="polite">'+(peek?round.split[round.current===round.spy?1:0]:"请把手机交给 "+round.current+" 号")+'</div><div class="actions">'+(peek?button("advance","盖住词卡并继续"):button("reveal","只有我看词"))+'</div><p class="small">'+(peek?"记住你的词。点按钮后再交给下一位。":"只有当前玩家能看屏幕。")+'</p>';
  on("reveal",()=>{round.phase="peek";renderSpy()});
  on("advance",()=>{if(round.current===round.n)round.phase="discuss";else{round.current++;round.phase="deal"}renderSpy()});
 }else if(round.phase==="discuss"){
  box.innerHTML='<div class="badge">开始描述与讨论</div><p>'+(round.last?round.last+" 号已出局，卧底还在。":"所有玩家都已看词。")+' 依次描述自己的词，讨论后投出你们最怀疑的人。</p>'+button("vote","进入投票","primary solo");
  on("vote",()=>{round.phase="vote";renderSpy()});
 }else if(round.phase==="vote"){
  box.innerHTML='<div class="badge">投票</div><p>线下投票，选票数最高的人。如果平票，先再投一次。</p><div class="vote-grid">'+round.alive.map(i=>'<label><input name="suspect" type="radio" value="'+i+'"> '+i+' 号玩家</label>').join("")+'</div><div class="actions">'+button("eject","确认出局")+button("tie","平票重投","secondary")+'</div><p id="vote-msg" class="small error" aria-live="polite"></p>';
  on("eject",()=>{const s=box.querySelector("input:checked");if(!s){el("vote-msg").textContent="先选一位玩家。";return}eliminate(round,Number(s.value));renderSpy()});
  on("tie",()=>{const s=box.querySelector("input:checked");if(s)s.checked=false;el("vote-msg").textContent="请重新讨论并投票。"});
 }else{
  const win=round.last===round.spy;
  box.innerHTML='<div class="card">'+(win?"平民获胜":"卧底获胜")+'</div><p><strong>'+round.spy+' 号是卧底</strong><br>平民词：'+round.split[0]+'<br>卧底词：'+round.split[1]+'</p><div class="actions">'+button("again","再来一局")+button("settings","设置","secondary")+'</div>';
  on("again",()=>start(config.n,config.cat));on("settings",()=>{round=null;renderSpy()});
 }
 if(round.phase!=="result"){box.insertAdjacentHTML("beforeend",button("quit","结束本局","secondary quit"));on("quit",()=>{if(confirm("结束这一局，回到设置？")){round=null;renderSpy()}})}
}
document.addEventListener("visibilitychange",()=>{if(document.hidden&&round?.phase==="peek"){round.phase="deal";renderSpy()}});
resetGuess();renderSpy();tab("guess");
}
