import {test} from 'node:test'
import assert from 'node:assert/strict'
import {review, start, restore} from '../src/core.mjs'

const unit = (_,i)=>({names:['霜舟'+i],fixed:false})
function ids(mask) {
  return [0,1,2,3].filter(i=>mask & (1<<i))
}

test('all 166 nonconstant monotone fault families on four units yield supported, disjoint witnesses',()=>{
  // A family consists of inclusion-minimal failing sets. Enumerate possible
  // families directly, rejecting redundant supersets without using the planner.
  let count = 0
  for(let bits=1;bits<32768;bits++){
    const family = []
    for(let i=1;i<=15;i++) if (bits & (1<<(i-1))) family.push(i)
    if (family.some(x=>family.some(y=>x!==y && (x & y)===x))) continue
    count++
    const s=start(Array.from({length:4},unit))
    const faults=family.map(ids)
    let r=review(s)
    while(r.next) {
      assert.ok(s.log.length<16)
      const fails=faults.some(f=>f.every(id=>r.next.on.includes(id)))
      s.log.push({result:fails?'fail':'ok',note:''})
      r=review(s)
    }
    assert.equal(r.status,'done')
    const found=new Set()
    for(const {on} of r.candidates) {
      assert.ok(faults.some(f=>f.join()===on.join()))
      for(const id of on) {
        assert.ok(!found.has(id))
        found.add(id)
      }
    }
    assert.ok(faults.every(f=>f.some(id=>found.has(id))),'uncovered fault')
    assert.deepEqual(review(restore(JSON.stringify(s))),r)
  }
  assert.equal(count,166)
})

test('a 512-unit all-failing trace isolates all 512 candidates and still fits an export',()=>{
  const s=start(Array.from({length:512},unit))
  // Full, empty, then both children of every non-leaf node fail.
  s.log=[{result:'fail',note:''},{result:'ok',note:''},
    ...Array(1022).fill({result:'fail',note:'手动复现'})]
  const r=review(restore(JSON.stringify(s)))
  assert.equal(r.status,'done')
  assert.equal(r.candidates.length,512)
  assert.equal(new Set(r.candidates.flatMap(c=>c.on)).size,512)
})

test('unit names must be visible and cannot contain line breaks or malformed characters',()=>{
  for(const name of ['a\nb','a\rb','\u200d','\u2060','\u200c','a\u0000','\ud800']) {
    assert.throws(()=>start([{fixed:false,names:[name]}]),Error,JSON.stringify(name))
  }
})
