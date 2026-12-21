import { test } from 'node:test'
import assert from 'node:assert/strict'
import { start, lists, record, rewind, restore, review } from '../src/core.mjs'

function session(n=4) {
  return start(Array.from({length:n}, (_,i)=>({names:['月船'+i],fixed:false})), '开图后黑屏')
}
function run(...answers) {
  return answers.reduce((s,a)=>record(s,a), session())
}
test('both controls and both sibling groups are tested with fixed dependencies preserved',()=>{
  let s=start([{names:['根'],fixed:true},{names:['甲','乙'],fixed:false},{names:['丙'],fixed:false}])
  for (const [keep,pause,result] of [
    [['根','甲','乙','丙'],[],'fail'],
    [['根'],['甲','乙','丙'],'ok'],
    [['根','甲','乙'],['丙'],'ok'],
    [['根','丙'],['甲','乙'],'fail']
  ]) {
    assert.deepEqual(lists(s,review(s)?.next.on),{keep,pause})
    s=record(s,result)
  }
  assert.deepEqual(review(s).candidates,[{on:[2],round:4,controls:[2]}])
})
test('no reproduction or a failing fixed-only control stops attribution',()=>{
  assert.equal(review(run('ok'))?.status,'clean')
  const r=review(run('fail','fail'))
  assert.equal(r.status,'base')
  assert.deepEqual(r.candidates,[])
})
test('another launch error or missing dependency provides no evidence and repeats the same test',()=>{
  const s=run('fail','ok','blocked','unsure')
  const r=review(s)
  assert.deepEqual(r?.next.on,[0,1])
  assert.equal(r.history.length,4)
  assert.equal(r.history[2].result,'blocked')
  assert.equal(r.history[3].result,'unsure')
  assert.deepEqual(r.candidates,[])
})
test('retest conflicts stop conclusions, even if the earlier result was terminal',()=>{
  const s=run('fail','ok','ok','fail')
  const bad=record(s,'ok','环境变化',4)
  const r=review(bad)
  assert.equal(r?.status,'conflict')
  assert.deepEqual(r.conflict,[4,5])
  assert.deepEqual(r.candidates,[])
  assert.deepEqual(rewind(bad,4),run('fail','ok','ok'))
  assert.deepEqual(review(rewind(bad,5)),review(s))
  assert.equal(s.log.length,4)
  assert.equal(review(record(run('ok'),'fail','',1)).status,'conflict')
})
test('a failing subset against a passing superset invalidates monotone narrowing',()=>{
  // Failure in first half. Second half passes, then its previously untestable subset fails on recheck.
  const s=run('fail','ok','fail','ok','fail','ok','fail','fail','fail')
  assert.equal(review(s)?.status,'conflict')
  assert.deepEqual(review(s).conflict,[4,9])
})
function simulate(n, faults) {
  let s=session(n)
  const seen=new Set()
  for (let i=0;i<150;i++) {
    const r=review(s)
    assert.ok(r)
    if (!r.next) {
      assert.equal(r.status,'done')
      for (const c of r.candidates) {
        assert.deepEqual(r.history[c.round-1].on,c.on)
        assert.equal(r.history[c.round-1].result,'fail')
        assert.equal(c.controls.length,c.on.length)
        c.controls.forEach((round,j)=>{
          assert.deepEqual(r.history[round-1].on,c.on.filter(x=>x!==c.on[j]))
          assert.equal(r.history[round-1].result,'ok')
        })
      }
      return {found:r.candidates.map(c=>c.on),count:i}
    }
    const ids=r.next.on
    assert.ok(!seen.has(ids.join(',')),'unnecessary duplicate round')
    seen.add(ids.join(','))
    s=record(s,faults.some(f=>f.every(id=>ids.includes(id)))?'fail':'ok')
  }
  assert.fail('did not terminate')
}
test('single fault among 127 units is isolated in at most 17 trials including remainder',()=>{
  const {found,count}=simulate(127,[[105]])
  assert.deepEqual(found,[[105]])
  assert.ok(count<=17)
})
test('two independent failing halves both yield candidates',()=>{
  assert.deepEqual(simulate(5,[[0],[4]]).found,[[0],[4]])
})
test('a cross-half interaction can shrink to a non-contiguous pair or trio',()=>{
  assert.deepEqual(simulate(16,[[1,15]]).found,[[1,15]])
  assert.deepEqual(simulate(9,[[0,3,7]]).found,[[0,3,7]])
})
test('recheck remainder reveals interactions masked by another failure',()=>{
  const {found}=simulate(8,[[1],[2,7]])
  assert.deepEqual(found,[[1],[2,7]])
})
test('overlap produces a supported subset, not a fabricated second cause',()=>{
  const {found}=simulate(5,[[0,2],[2,4]])
  assert.equal(found.length,1)
  assert.ok(['0,2','2,4'].includes(found[0].join(',')))
})
test('round trip rebuilds exact next step and notes from answers only',()=>{
  const s=record(run('fail','ok','blocked'),'ok','改用副本')
  const copy=restore(JSON.stringify(s))
  assert.deepEqual(copy,s)
  assert.deepEqual(review(copy).next.on,[2,3])
  assert.equal(review(copy).history[3].note,'改用副本')
})
test('reject malformed, oversized, impossible and spoofed records before replacement',()=>{
  const s=session()
  const event={result:'ok',note:''}
  for (const patch of [
    {version:2},{format:'other'},{demo:'false'},{symptom:[]},{units:[]},{units:[null]},
    {units:[{names:['../x'],fixed:false}]},{units:[s.units[0],s.units[0]]},
    {log:[null]},{log:[{...event,result:'maybe'}]},{log:[event,event]},
    {log:[{...event,revisit:1}]},{log:[{...event,note:'a'.repeat(161)}]},
    {log:[{...event,on:[1]}]}, {log:Array(2049).fill(event)}, {candidates:[1]}
  ]) assert.throws(()=>restore(JSON.stringify({...s,...patch})),Error)
  for (const bad of ['null','[]','unfinished',' '.repeat(4300000)]) assert.throws(()=>restore(bad),/记录|文件/)
})
test('round and note bounds protect recovery and notes',()=>{
  const s=session(1)
  assert.throws(()=>rewind(s,0))
  assert.throws(()=>record(s,'invalid'))
  assert.throws(()=>record(s,'ok','a'.repeat(161)))
  const long={...s,log:Array(2048).fill({result:'unsure',note:''})}
  assert.equal(review(restore(JSON.stringify(long))).status,'limit')
  assert.throws(()=>record(long,'ok'))
})
