import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'

test('rebuilt single file matches the committed copy and carries license, version and icon',()=>{
  assert.ok(existsSync('LXModSplit.html'),'missing offline entry')
  const page=readFileSync('LXModSplit.html','utf8')
  const rebuilt=execFileSync(process.execPath,['build.mjs','--stdout'],{encoding:'utf8'})
  assert.equal(rebuilt===page,true,'run node build.mjs after changes')
  assert.ok(page.includes(readFileSync('LICENSE','utf8').trim()))
  assert.ok(page.includes(JSON.parse(readFileSync('package.json','utf8')).version))
  assert.ok(page.includes(Buffer.from(readFileSync('icon.svg')).toString('base64')))
  assert.doesNotMatch(page,/<(?:script|link|img)[^>]*\b(?:src|href)\s*=\s*["'](?:https?:|\/\/|\.\.?\/)/i)
})
