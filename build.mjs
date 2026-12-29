import addFinder from './workspace.cjs';
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

const read = f => readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r\n/g,'\n')
const digest = text => createHash('sha256').update(text).digest('base64')
const script = "(() => {\n'use strict'\n" + read('src/locale.js').replace(/^export /gm,'') +
  '\n' + read('src/core.mjs').replace(/^import .*$/gm,'').replace(/^export /gm,'')
  + '\n' + read('src/app.js') + '\n})();'
const css = read('src/app.css')
const assets = {
  script,css,
  jsHash:digest(script),cssHash:digest(css),
  logo:'data:image/svg+xml;base64,' + Buffer.from(read('icon.svg')).toString('base64'),
  license:read('LICENSE').trim(),
  version:JSON.parse(read('package.json')).version,
  illustration:read('src/split.svg')
}
let page= read('src/page.html').replace(/\{\{(\w+)\}\}/g,(_,key) => {
  if (!Object.hasOwn(assets,key)) throw new Error('Unknown asset ' + key)
  return assets[key]
})
page = addFinder(page);
if (process.argv.includes('--stdout')) process.stdout.write(page)
else writeFileSync(new URL('LXModSplit.html',import.meta.url),page)
