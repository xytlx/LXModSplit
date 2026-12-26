import {lx} from './locale.js';
const maxRounds = 2048
const invalidChar = /[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2066-\u2069\ufffd]/
const invalid = () => lx("Invalid record. Select the complete JSON file exported by this tool.","记录内容有误，请选择由本工具导出的完整 JSON 文件。")

function requireValue(ok, message = invalid()) {
  if (!ok) throw new Error(message)
}

function checkNames(names) {
  requireValue(names.length, lx("Enter one mod name per line.","请先添加模组名称，每行一个。"))
  requireValue(names.length <= 512, lx("Use up to 512 mods. Shorten the list.","最多添加 512 个模组，请缩小清单。"))
  const seen = new Set()
  for (const name of names) {
    requireValue(typeof name === 'string' && name.length <= 260, lx("Limit each name to 260 characters.","单个名称最多 260 个字符，请缩短后重试。"))
    requireValue(/[^\p{Cf}\p{Z}\p{Mn}]/u.test(name) && name === name.trim() && !/[\\/]/.test(name) && !invalidChar.test(name)
      && name !== '.' && name !== '..' && name.isWellFormed(), lx("Check for empty names, paths or invisible characters. Enter one name per line.","请检查空名称、路径或隐藏字符，每行填写一个有效名称。"))
    const key = name.normalize('NFC').toLowerCase()
    requireValue(!seen.has(key), lx("Duplicate name “","名称重复「") + name + lx("”. Remove the duplicate or distinguish the two names. Letter case is ignored.","」。请删除重复行或添加区分文字，大小写不作区分。"))
    seen.add(key)
  }
  return names
}

export function parseNames(text) {
  requireValue(typeof text === 'string' && text.length <= 524288, lx("List too large. Shorten it and retry.","清单过大，请缩短后重试。"))
  const lines = text.split(/\r\n?|\n/).map(s => s.trim()).filter(Boolean)
  return checkNames(lines.map(line => line.replace(/^"(.*)"$/, '$1').split(/[\\/]/).pop().trim()))
}

export function regroup(units, indices, action) {
  const selected = new Set(indices)
  requireValue(selected.size && indices.every(i => Number.isInteger(i) && units[i]), lx("Select at least one item.","请先勾选要操作的项目。"))
  const group = units.filter((_,i) => selected.has(i))
  if (action === 'join') {
    requireValue(group.length >= 2, lx("Select at least two items to group.","请至少勾选两项再组合。"))
    requireValue(group.every(u => u.fixed === group[0].fixed), lx("Pinned and unpinned items cannot be combined. Match their pin states first.","固定项和待测项不能直接组合，请先统一固定状态。"))
  }
  return units.flatMap((u,i) => {
    if (!selected.has(i)) return [u]
    if (action === 'join') return u === group[0] ? [{names:group.flatMap(g => g.names), fixed:u.fixed}] : []
    if (action === 'split') return u.names.map(name => ({names:[name], fixed:u.fixed}))
    requireValue(['pin','unpin'].includes(action))
    return [{...u, fixed:action === 'pin'}]
  })
}

function validText(value) {
  return typeof value === 'string' && value.length <= 160 && !invalidChar.test(value) && value.isWellFormed()
}

export function start(units, symptom = '', demo = false) {
  requireValue(Array.isArray(units) && units.length <= 512 && typeof demo === 'boolean')
  const clean = units.map(unit => {
    requireValue(unit && Array.isArray(unit.names) && unit.names.length && typeof unit.fixed === 'boolean')
    return {names:[...unit.names], fixed:unit.fixed}
  })
  checkNames(clean.flatMap(u => u.names))
  requireValue(clean.some(u => !u.fixed), lx("All items are pinned. Unpin at least one for testing.","全部已固定，请至少取消一项固定，留下可测试的模组。"))
  requireValue(validText(symptom), lx("Limit the problem description to 160 characters. Remove invisible characters.","故障描述最多 160 字，请去掉隐藏字符。"))
  return {format:'LXModSplit', version:1, demo, symptom, units:clean, log:[]}
}
// Only variable unit indexes enter the search. Fixed units are always kept.
export function lists(session, on) {
  const selected = new Set(on)
  const keep = [], pause = []
  session.units.forEach((unit,i) => {
    const list = unit.fixed || selected.has(i) ? keep : pause
    list.push(...unit.names)
  })
  return {keep,pause}
}

// Replayable protocol v1. A generator yields only an unobserved configuration.
// The caller supplies a valid observation or leaves that request pending.
function* protocol(units, evidence, candidates) {
  const all = units.flatMap((u,i) => u.fixed ? [] : [i])
  const lookup = on => evidence.get(on.join(','))
  function* trial(on,phase) {
    if (!lookup(on)) yield {on,phase}
    return lookup(on).result === 'fail'
  }

  // Two passing halves can still fail together. Remove chunks, then individual
  // units. Each accepted deletion is backed by a smaller failing observation.
  function* minimize(on) {
    let parts = 2
    while (on.length > 1) {
      let reduced = false
      for (let i = 0; i < parts; i++) {
        const from = Math.floor(i * on.length / parts)
        const to = Math.floor((i+1) * on.length / parts)
        const rest = on.slice(0,from).concat(on.slice(to))
        if (yield* trial(rest,'interaction')) {
          on = rest
          parts = Math.min(on.length,Math.max(2,parts-1))
          reduced = true
          break
        }
      }
      if (!reduced) {
        if (parts === on.length) break
        parts = Math.min(on.length,parts*2)
      }
    }
    return on
  }

  function* investigate(on) {
    if (on.length > 1) {
      const mid = Math.floor(on.length / 2)
      const left = on.slice(0,mid), right = on.slice(mid)
      const first = yield* trial(left,'first')
      const second = yield* trial(right,'second')
      if (first) yield* investigate(left)
      if (second) yield* investigate(right)
      if (first || second) return
      on = yield* minimize(on)
    }
    const controls = on.map(id => lookup(on.filter(i => i !== id)).round)
    candidates.push({on,round:lookup(on).round,controls})
  }

  if (!(yield* trial(all,'full'))) return 'clean'
  if (yield* trial([],'fixed')) return 'base'
  let remaining = all
  do {
    yield* investigate(remaining)
    const found = new Set(candidates.flatMap(c => c.on))
    remaining = all.filter(i => !found.has(i))
  } while (yield* trial(remaining,'remainder'))
  return 'done'
}

function fields(obj, allowed) {
  requireValue(obj && typeof obj === 'object' && !Array.isArray(obj)
    && Object.keys(obj).every(k => allowed.includes(k)))
}

export function review(session) {
  const evidence = new Map(), candidates = [], history = []
  const search = protocol(session.units,evidence,candidates)
  let step = search.next(), conflict = null
  requireValue(Array.isArray(session.log) && session.log.length <= maxRounds)
  for (const event of session.log) {
    fields(event,['result','note','revisit'])
    const {result,note,revisit} = event
    requireValue(!conflict && validText(note) && ['ok','fail','blocked','unsure'].includes(result))
    const retry = revisit !== undefined
    requireValue(retry ? Number.isInteger(revisit) && revisit > 0 && revisit <= history.length : !step.done)
    const {on,phase} = retry ? history[revisit-1] : step.value
    const round = history.length + 1
    history.push({...event,phase,on,round})
    if (result === 'blocked' || result === 'unsure') continue

    // A failing subset of a passing configuration contradicts monotonicity,
    // including a direct mismatch on retest. Stop before inferring any cause.
    const mask = on.reduce((bits,i) => bits | (1n << BigInt(i)),0n)
    for (const prev of evidence.values()) {
      if (prev.result === result) continue
      const failed = result === 'fail' ? mask : prev.mask
      const passed = result === 'ok' ? mask : prev.mask
      if ((failed & passed) === failed) {
        conflict = [prev.round,round]
        break
      }
    }
    if (conflict) continue
    const key = on.join(',')
    if (!evidence.has(key)) evidence.set(key,{mask,result,round})
    if (!step.done && key === step.value.on.join(',')) step = search.next()
  }
  const status = conflict ? 'conflict' : !step.done && history.length >= maxRounds ? 'limit'
    : step.done ? step.value : 'test'
  return {history, status, conflict, candidates:conflict ? [] : candidates,
    next:status === 'test' ? step.value : null}
}

export function record(session,result,note = '',revisit) {
  requireValue(validText(note), lx("Limit each note to 160 characters. Remove invisible characters.","备注最多 160 字，请去掉隐藏字符。"))
  const event = revisit === undefined ? {result,note} : {result,note,revisit}
  const pending = {...session,log:[...session.log,event]}
  review(pending)
  return pending
}

export function rewind(session,round) {
  requireValue(Number.isInteger(round) && round > 0 && round <= session.log.length)
  return {...session,log:session.log.slice(0,round-1)}
}

export function restore(text) {
  requireValue(typeof text === 'string' && text.length <= 4194304)
  let data
  try { data = JSON.parse(text) } catch { throw new Error(invalid()) }
  fields(data,['format','version','demo','symptom','units','log'])
  requireValue(data.format === 'LXModSplit' && data.version === 1 && typeof data.demo === 'boolean'
    && validText(data.symptom) && Array.isArray(data.units))
  for (const u of data.units) fields(u,['names','fixed'])
  const session = start(data.units,data.symptom,data.demo)
  session.log = data.log
  review(session)
  return session
}
