// QA сценария: node scripts/qa-scenario.js (нужен пакет typescript). Прогоняет граф открытий в разном порядке.
const ts=require('typescript'),fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const assert = require('node:assert/strict');
function loadEngine(name) {
  const src = fs.readFileSync(path.join(root, 'src/lib/engine', name + '.ts'), 'utf8');
  const js = ts.transpileModule(src, {compilerOptions:{module:'commonjs',target:'es2019'}}).outputText;
  const m = {exports:{}};
  new Function('module','exports','require',js)(m,m.exports,require);
  return m.exports;
}
const {isConditionMet, calculateProgress} = loadEngine('evaluator');
const {checkStationCall} = loadEngine('room12-phone');
const L=n=>JSON.parse(fs.readFileSync(`${root}/content/cases/case-001/${n}.json`,'utf8'));
const calls=L('calls'),docs=L('documents'),ivs=L('interviews'),locs=L('locations'),term=L('terminal');
const mk=()=>({viewedEvidence:[],solvedQuestions:[],completedDeductions:[],exploredLocations:[],discoveredHotspots:[],askedQuestions:[],presentedClues:[]});
const add=(a,x)=>{if(x&&!a.includes(x)){a.push(x);return true}return false};
// Main-path progress must not depend on optional conversations or repeated visits.
const progress = state => calculateProgress({id: 'case-001'}, state);
const pathState = mk();
assert.equal(progress(pathState), 0);
pathState.viewedEvidence.push('D01','D01','P01','P02','P03');
assert.equal(progress(pathState), 20);
pathState.askedQuestions.push('q_leo_01','q_leo_01');
assert.equal(progress(pathState), 20);
pathState.deductionPicks = ['P02','P03','D01'];
assert.equal(progress(pathState), 30);
pathState.solvedQuestions.push('archive_unlocked','archive_hit_A118','archive_hit_C204');
assert.equal(progress(pathState), 65);
pathState.solvedQuestions.push('Q01');
assert.equal(progress(pathState), 95);
assert.equal(progress({...mk(), solvedQuestions: [...pathState.solvedQuestions].reverse()}), 95);
pathState.solvedQuestions.push('case_completed');
assert.equal(progress(pathState), 100);
const events = L('timeline');
const stamps = events.map(t => t.date + ' ' + t.time.match(/[0-9]{2}:[0-9]{2}/)[0]);
assert.deepEqual(stamps, [...stamps].sort(), 'Chronology must stay in order across midnight');
assert.equal(new Set(events.map(t => t.id)).size, events.length);
const report = docs.find(d => d.id === 'D01').content;
for (const row of events.filter(t => t.sourceId === 'D01')) assert(report.includes(row.time));
assert(!isConditionMet(events.find(t => t.id === 'T13').unlockCondition, mk()));
const station = calls.filter(c => c.relatedIds.includes('D06'));
const matching = station.filter(c => !checkStationCall(c.time, c.number));
assert.deepEqual(matching.map(c => c.id), ['C01'], 'Expected a unique match for the notebook');
const contact = ivs.find(iv => iv.id === 'I01');
const canTalk = state => isConditionMet(contact.unlockCondition, state);
for (const viewedEvidence of [[], ['D03'], ['D06'], ['C01','D03','D06','person:char_maggie']]) {
  const state = { ...mk(), viewedEvidence };
  assert(!canTalk(state), 'A name or a call record must not identify the witness');
  for (const row of station) assert.equal(isConditionMet(row.unlockCondition, state), viewedEvidence.includes('D06'));
}
// Saved interviews from before the phone puzzle must remain available.
for (const q of contact.questions) assert(canTalk({ ...mk(), askedQuestions: [q.id] }));

function actions(s){
  const A=[];
  for (const call of calls) {
    if (!isConditionMet(call.unlockCondition, s)) continue;
    if (call.relatedIds.includes('D05')) {
      A.push(['view '+call.id, () => add(s.viewedEvidence,call.id)]);
    } else if (s.viewedEvidence.includes('D03') && !checkStationCall(call.time, call.number)) {
      A.push(['dial '+call.id, () => {
        add(s.viewedEvidence,call.id);
        return add(s.solvedQuestions,'phone_contact_01');
      }]);
    }
  }
  const avail=d=>d.unlockCondition?isConditionMet(d.unlockCondition,s):d.unlockedByDefault!==false;
  for(const d of docs){ if(avail(d)) A.push([`view ${d.id}`,()=>add(s.viewedEvidence,d.id)]);
    if(avail(d)&&s.viewedEvidence.includes(d.id)) for(const h of d.hotspots||[]) A.push([`hotspot ${h.id}`,()=>{let c=add(s.discoveredHotspots,h.id);if(h.resultEvidenceId)c=add(s.viewedEvidence,h.resultEvidenceId)||c;return c}]);}
  for(const iv of ivs){ if(iv.unlockCondition&&!isConditionMet(iv.unlockCondition,s)) continue;
    for(const q of iv.questions){ const sc={...s,presentedClues:s.presentedClues.filter(c=>c.startsWith(iv.id+':')).flatMap(c=>[c,c.split(':').pop()])}; if(q.unlockCondition&&!isConditionMet(q.unlockCondition,sc))continue;
      A.push([`ask ${q.id}`,()=>{let c=add(s.askedQuestions,q.id);if(q.unlockedEvidenceId)c=add(s.viewedEvidence,q.unlockedEvidenceId)||c;return c}]);}
    for(const c of s.viewedEvidence) A.push([`present ${iv.id}:${c}`,()=>add(s.presentedClues,`${iv.id}:x:${c}`)]);}
  for(const l of locs){ if(l.unlockCondition&&!isConditionMet(l.unlockCondition,s))continue;
    A.push([`explore ${l.id}`,()=>{let c=add(s.exploredLocations,l.id);if(l.linkedEvidenceId)c=add(s.viewedEvidence,l.linkedEvidenceId)||c;return c}]);}
  for(const q of term.questions){ if(q.unlockCondition&&!isConditionMet(q.unlockCondition,s))continue; A.push([`solve ${q.id}`,()=>add(s.solvedQuestions,q.id)]);}
  // deduction board
  const v=s.viewedEvidence;
  if(v.includes('P02')&&v.includes('P03')&&(v.includes('P06')||v.includes('D03')||v.includes('clue_ring_confirmed_stolen')))
    A.push(['deduction',()=>add(s.solvedQuestions,'archive_unlocked')]);
  if(s.solvedQuestions.includes('archive_unlocked'))
    for(const q of term.queries) for(const h of q.archiveHits||[]) A.push([`search ${q.id}`,()=>add(s.solvedQuestions,h)]);
  if(['Q01','archive_hit_A118','archive_hit_C204','archive_unlocked'].every(id=>s.solvedQuestions.includes(id)))
    A.push(['report',()=>add(s.solvedQuestions,'case_completed')]);
  return A;
}
function run(order){const s=mk();const log=[];let ch=true;
  while(ch){ch=false;let A=actions(s);if(order==='rand')A.sort(()=>Math.random()-.5);if(order==='rev')A.reverse();
    for(const [n,f] of A){ if(f()){log.push(n);ch=true;break} } }
  return {s,log};}
const spoilers=['D10','A01','A02','A03','N01'];
let bad=0;
for(const mode of ['fwd','rev',...Array(200).fill('rand')]){
  const {s,log}=run(mode);
  const dial = log.indexOf('dial C01');
  assert(dial > 0 && ['view D03','explore loc_bus_booth'].every(n => log.includes(n) && log.indexOf(n) < dial),
    'Both sources must be found before dialing');
  assert(contact.questions.every(q => log.indexOf('ask ' + q.id) > dial), 'Interview must follow the call');
  assert(locs.every(l => s.exploredLocations.includes(l.id)), 'Unreachable location');
  assert(ivs.every(i => i.questions.every(q => s.askedQuestions.includes(q.id))), 'Unreachable question');
  const reach=d=>d.unlockCondition?isConditionMet(d.unlockCondition,s):d.unlockedByDefault!==false;
  const unreachable=docs.filter(d=>!reach(d)).map(d=>d.id);
  if(unreachable.length){bad++;console.log(mode,'UNREACHABLE',unreachable)}
  // spoiler order: first index of archive actions vs deduction
  const iD=log.indexOf('deduction');
  const early=log.slice(0,iD).filter(x=>x.startsWith('search'));
  if(early.length){bad++;console.log('search before deduction',early)}
  const iQ=log.indexOf('solve Q01');
  if(iD<0 || iQ<0 || !['archive_hit_A118','archive_hit_C204'].every(x=>s.solvedQuestions.includes(x))) bad++;
  for (const id of spoilers) {
    const index=log.indexOf('view '+id);
    const required=id==='D10'?iQ:['A03','N01'].includes(id)?log.indexOf('report'):iD;
    if(index<=required) {bad++;console.log('unreachable or early',id)}
  }
  if(iQ>=0&&iQ<log.indexOf('view D04')) {bad++;console.log('Q01 before D04')}
}
console.log('issues:',bad);
const f=run('fwd');console.log('steps',f.log.length,'unsolved locs',locs.filter(l=>!f.s.exploredLocations.includes(l.id)).map(l=>l.id),
 'unasked',ivs.flatMap(i=>i.questions).filter(q=>!f.s.askedQuestions.includes(q.id)).map(q=>q.id));
// start state spoilers
const s0=mk();console.log('available at start:',docs.filter(d=>d.unlockedByDefault!==false&&!d.unlockCondition||isConditionMet(d.unlockCondition,s0)).map(d=>d.id).join(','));

if(bad) process.exitCode=1;

const {checkReport}=loadEngine('room12-report');
for (const answers of [
  [docs.find(d => d.id === 'D02').content.split('Причина смерти: ')[1].split(' (')[0], 'серебряное кольцо', '1 2 3', 'нет'],
  ['Удушение.', 'кольцо', '1–2–3', 'Нет'],
  ['Клару задушили', 'серебряное кольцо', 'один, два и три', 'Недостаточно доказательств'],
  ['Механическая асфиксия', 'колечко', '123', 'Нельзя']
]) assert(checkReport(answers).every(Boolean));
assert(!checkReport(['не удушение','не кольцо','3 2 1','Да']).some(Boolean));
assert(!checkReport([]).some(Boolean));
