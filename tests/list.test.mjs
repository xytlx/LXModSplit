import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseNames, regroup, start } from '../src/core.mjs'

test('paste handles copied paths, quoted lines, BOM, spaces and comma in a filename', () => {
  assert.deepEqual(parseNames('\uFEFF "mods\\晨, 风.jar" \r\n\n/files/野茶.zip\r冬泉'), ['晨, 风.jar', '野茶.zip', '冬泉'])
})
test('ambiguous names, paths without a name and controls cannot silently merge or disappear', () => {
  for (const bad of [' ', 'a\nA', 'e\u0301\né', 'one/x\ntwo/x', '\0x', '../', '..', 'ab\u202Ecd', 'a\n""']) {
    assert.throws(() => parseNames(bad), Error, JSON.stringify(bad))
  }
})
test('bound both batch size and individual names', () => {
  const batch = Array.from({length:512},(_,i)=>String(i)).join('\n')
  assert.equal(parseNames(batch)?.length,512)
  assert.throws(()=>parseNames(batch+'\nextra'),/512/)
  assert.throws(()=>parseNames('风'.repeat(261)),/260/)
})
test('merge non-adjacent units, pin and split without changing neighbours', () => {
  const units = ['甲','乙','丙','丁'].map(name=>({names:[name],fixed:false}))
  const merged = regroup(units,[2,0],'join')
  assert.deepEqual(merged, [{names:['甲','丙'],fixed:false}, units[1], units[3]])
  const locked = regroup(merged,[0],'pin')
  assert.equal(locked[0].fixed,true)
  assert.throws(()=>regroup(locked,[0,1],'join'),/固定/)
  assert.deepEqual(regroup(regroup(locked,[0],'unpin'),[0],'split'),[units[0],units[2],units[1],units[3]])
  assert.equal(units.length,4)
  assert.equal(merged[0].fixed,false)
})
test('invalid group edits and all-fixed sessions have a recovery message', () => {
  const units = [{names:['丙'],fixed:true}]
  assert.throws(()=>regroup(units,[],'pin'),/选/)
  assert.throws(()=>regroup(units,[0],'join'),/两|2/)
  assert.throws(()=>regroup(units,[2],'pin'))
  assert.throws(()=>start(units),/固定/)
})
