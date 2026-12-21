const $ = id => document.getElementById(id)
const esc = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const paths = {
  load:'M4 14v5h16v-5 M12 3v12m-5-5 5 5 5-5',
  open:'M3 7V5h7l2 2h8v3M3 8v11h16l3-8H7l-4 8',
  list:'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  right:'M4 12h16m-7-7 7 7-7 7',
  play:'M7 4v16l13-8Z',
  shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6',
  history:'M3 4v6h6M3.5 10a9 9 0 1 1 1 7M12 7v6l3 2',
  info:'M12 21a9 9 0 1 0 0-18 9 9 0 1 0 0 18M12 11v5m0-9v.5',
  pin:'M7 3h10l-1 8 3 3v1H5v-1l3-3ZM12 15v7',
  group:'M3 3h7v7H3ZM14 14h7v7h-7ZM14 6h4v4M6 14v4h4',
  check:'m4 12 5 5L20 6',
  pause:'M8 5v14m8-14v14',
  copy:'M9 8h11v13H9zM15 4V3H4v13h1',
  back:'M9 5 3 11l6 6M3 11h11q7 0 7 8',
  plus:'M5 12h14M12 5v14',
  cross:'M6 6l12 12M18 6 6 18',
  alert:'m12 3 10 17H2ZM12 9v4m0 3v.5',
  file:'M5 3v18h14V9l-6-6ZM13 3v6h6M9 13h6m-6 4h4'
}
function icon(name) {
  return name ? `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>` : ''
}
function btn(id,label,glyph='',kind='') {
  return `<button id="${id}" class="${kind}">${icon(glyph)}${label}</button>`
}
const outcome = {fail:'故障复现',ok:'运行正常',blocked:'无法启动',unsure:'无法判断'}
const phases = {
  full:['全部启用','先用原配置确认目标故障。若刚刚已经复现，可直接记录结果。'],
  fixed:['只留固定项','检查基础环境。没有固定项时，暂停清单里的全部模组。如果缺少必要前置，请先调整分组。'],
  first:['测试前半组','只启用下方的保留项，按相同步骤重试。之后还会检查另一半。'],
  second:['测试后半组','切换到另一半再试一次。两边都出错时，会分别继续排查。'],
  interaction:['检查组合冲突','分开测试未能解释合用时的故障。逐步减少启用项，检查哪些组合仍会复现。'],
  remainder:['复查剩余模组','暂时排除已找到的候选，再合测其余模组，检查是否还有其他故障。']
}
const demoNames = ['岚舟底座','薄荷灯塔','星盐风车','织波帆','雨巷邮筒','云涡镜','风铃码头','雾纸船']
const demoSymptom = '打开浮岛地图后画面变白'
let session = null, state = null, revisit = null
let units = [], raw = '', symptom = '', stage = 'home'
let selected = new Set(), query = '', result = '', note = '', menuAction = null
let change = 0, dirty = false

function notify(text, error = true) {
  const box = $('message')
  box.hidden = !text
  box.textContent = text
  box.className = error ? 'warning' : 'notice'
  if (text) box.focus()
}
function modal(title,body,action=null,label='确定') {
  menuAction = action
  $('modal').innerHTML = `<h2 id="modalTitle">${title}</h2>${body}
    <div class="row end">${btn('cancel',action ? '取消' : '关闭')}
    ${action ? btn('accept',label,'','primary') : ''}</div>`
  $('modal').showModal()
}
function confirmReplace(title,action) {
  if (stage === 'home' && !raw.trim() && !symptom.trim()) return action()
  modal(title,'<p>继续会替换当前页面的内容。需要保留进度时，请先取消并导出记录。未开始排查的清单可先复制保存。</p>',action,'继续')
}
function restoreHelp() {
  const original = session ? session.units.flatMap(u=>u.names) : []
  modal('怎样恢复原状',`<ol class="guide">
    <li>先退出游戏。若用测试副本，切回原来的配置和存档。</li>
    <li>若改了原配置，按测试前的截图或备份逐一还原开关、顺序、版本和设置。没有加入清单的项目也要核对。</li>
    <li>核对存档备份，再在副本上确认能正常启动。排查期间不要覆盖原存档。</li></ol>
    <p>本页不会切换模组。退回记录只会更改这里的方案。</p>
    ${original.length ? `<details><summary>起始清单 · ${original.length} 个（假定原先都启用）</summary>
    <ul>${original.map(n=>`<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}`)
}

function render() {
  change++
  notify('')
  const active = Boolean(session)
  $('menu').innerHTML = btn('load','导入记录','open','link') +
    (active ? btn('save','导出记录','load','soft') + btn('new',session.demo?'退出演示':'新排查','plus','link') : '') +
    btn('restoreHelp','恢复原状','history','link') + (stage==='home' ? btn('quickDemo','体验演示','play','link') : '')
  const index = ['home','groups','test','end'].indexOf(stage)
  const steps = ['添加清单','设置分组','逐轮测试','查看结果']
  $('main').innerHTML = `<ol class="steps" aria-label="排查步骤">${steps.map((name,i)=>
    `<li class="${i<index?'past':''}" ${i===index?'aria-current="step"':''}><b>${i<index?icon('check'):i+1}</b>${name}</li>`
  ).join('')}</ol>` + (stage === 'home' ? home() : stage === 'groups' ? groups() : workspace())
  updateExpand()
  $('main').focus({preventScroll:true})
  window.scrollTo(0,0)
}
function home() {
  return `<div class="intro"><h1>模组故障分组排查助手</h1>
    <p>每轮告诉你保留哪些模组、暂停哪些。你在游戏里手动测试，回来记录结果。</p></div>
  <div class="landing">
    <section class="card input">
      <div class="row between"><h2><label for="names">添加模组清单</label></h2><span id="count">${countLines()}</span></div>
      <p class="hint">只列当前启用的模组。每行一个名称，最多 512 个。</p>
      <textarea id="names" spellcheck="false" autocomplete="off" placeholder="在这里粘贴名称，或用下方按钮添加&#10;例如&#10;薄荷灯塔.jar&#10;雨巷邮筒.jar">${esc(raw)}</textarea>
      <div class="row inputs">${btn('pick','选择模组文件','open') + btn('read','读入 TXT 清单','file')}</div>
      <p class="hint small">模组文件仅读取名称。TXT 清单请用 UTF-8 编码。</p>
      <label class="field" for="symptom">要排查的故障 <span>选填</span></label>
      <input id="symptom" value="${esc(symptom)}" maxlength="160" placeholder="例如，进入地图后画面变白" autocomplete="off">
      <button id="prepare" class="primary large">下一步，设置分组 ${icon('right')}</button>
    </section>
    <aside class="side">
      <div class="demo">
        <span class="eyebrow">新手演示</span>${$('art').innerHTML}
        <h2>先试一次虚构故障</h2>
        <p>8 个虚构模组，一张变白的地图。跟着模拟结果找出可疑组合，无需打开游戏。</p>
        ${btn('demo','体验演示','play','light')}
      </div>
      <div class="safety">${icon('shield')}<div><strong>开始前先备份</strong>
        <p>截屏留存原配置，在副本中测试。工具不上传、不移动文件，也不替你开关模组。</p></div></div>
    </aside>
  </div>`
}
function countLines() {
  return raw.split(/\r\n?|\n/).filter(line=>line.trim()).length+' 行'
}
function prepare() {
  const names = parseNames(raw)
  const flat = units.flatMap(u=>u.names)
  if (flat.length !== names.length || names.some((n,i)=>n!==flat[i])) {
    units = names.map(name=>({names:[name],fixed:false}))
  }
  raw = names.join('\n')
  stage = 'groups'
  selected.clear()
  query = ''
  render()
}
function showGroupList() {
  const items = units.map((u,i)=>{
    if (!u.names.some(n=>n.toLowerCase().includes(query.toLowerCase()))) return ''
    return `<label class="unit" for="unit${i}">
      <input id="unit${i}" type="checkbox" data-index="${i}" ${selected.has(i)?'checked':''}>
      <span>${u.names.map(n=>`<bdi>${esc(n)}</bdi>`).join('')}</span>
      <span class="tag ${u.fixed?'purple':''}">${u.fixed?'固定':u.names.length>1?'组合':'待测'}</span></label>`
  }).join('')
  return items || '<p>没有匹配项，请换个名称或清空搜索。</p>'
}
function groups() {
  const fixed = units.filter(u=>u.fixed).length
  return `<div class="intro"><h1>哪些模组需要一起启用？</h1>
    <p>如果没有已知依赖，可以直接开始。排查期间保持游戏版本、配置和测试步骤一致。</p></div>
    <section class="card">
      <div class="tips"><div><strong>${icon('pin')} 固定前置</strong><p>勾选每轮都必须启用的模组，点「固定所选」。</p></div>
      <div><strong>${icon('group')} 手动组合</strong><p>把必须同时开关的模组勾在一起，点「组合所选」。</p></div></div>
      <div class="row between"><h2>共 ${units.length} 个测试单元 · 已固定 ${fixed} 个</h2>
        <input id="search" type="search" value="${esc(query)}" aria-label="搜索模组" placeholder="搜索模组"></div>
      <div class="row toolbar">
        ${btn('pin','固定所选','pin')+btn('join','组合所选','group')+btn('unpin','取消固定')+btn('split','拆开所选')}
        ${btn('clearSelection','已选 0 项 · 清空','','link')}
      </div>
      <div id="units" tabindex="0" aria-label="分组清单">${showGroupList()}</div>
      <p class="hint">工具不判断依赖。拿不准时先查看模组说明，确认后再测。</p>
      <div class="row between actions">${btn('back','返回清单','back')+btn('start','开始排查','right','primary')}</div>
    </section>`
}
function begin(data, saved=false) {
  session = data
  units = data.units
  symptom = data.symptom
  raw = units.flatMap(u=>u.names).join('\n')
  state = review(session)
  stage = state.next ? 'test' : 'end'
  revisit = null
  result = note = ''
  dirty = !saved
  render()
}
function demoSession() {
  return start(demoNames.map((name,i)=>({names:[name],fixed:i===0})),demoSymptom,true)
}
function nextTrial() {
  return revisit ? state.history[revisit-1] : state.next
}

function updateExpand() {
  for (const list of document.querySelectorAll('.column ul')) {
    list.nextElementSibling.hidden = !list.classList.contains('expanded') && list.scrollHeight <= list.clientHeight
  }
}
window.addEventListener('resize',updateExpand)
function column(id,title,names,glyph) {
  const fixed = new Set(units.filter(u=>u.fixed).flatMap(u=>u.names))
  return `<section class="column ${id}" id="${id}">
    <div class="row between"><h2>${icon(glyph)}${title} · ${names.length} 个</h2>
      ${names.length?btn('copy'+id,'复制','copy','link'):''}</div>
    <ul tabindex="0" aria-label="${title}清单">${names.map(n=>`<li><bdi>${esc(n)}</bdi>${fixed.has(n)?'<span class="tag purple">固定</span>':''}</li>`).join('') || '<li>无</li>'}</ul>
    <button class="expand" id="expand${id}" aria-expanded="false">展开全部</button>
  </section>`
}
function workspace() {
  const trial = nextTrial()
  const last = state.history.at(-1)
  let body
  if (trial) {
    const {keep,pause} = lists(session,trial.on)
    const [title,help] = phases[trial.phase]
    const demoReady = session.demo && JSON.stringify(units) === JSON.stringify(demoSession().units)
    const needsHelp = last && ['blocked','unsure'].includes(last.result)
    body = `<div class="intro"><h1>第 ${session.log.length+1} 轮 · ${revisit?'复测第 '+revisit+' 轮':title}</h1>
      <p>${revisit?'复测不会覆盖旧结果。如果两次结果不一致，将暂停判断。':help}</p></div>
      ${needsHelp ? `<p class="warning">上轮${outcome[last.result]}，没有缩小范围。请检查依赖与版本。若需要改动固定项或组合，先导出记录，再点「调整分组」。</p>` : ''}
      <div class="card plan">
        <div class="row between"><strong>${session.demo?'虚构演示 · 无需开游戏':'退出游戏后，在测试副本中按完整清单手动开关模组'}</strong>
        ${revisit ? btn('cancelRevisit','取消复测','back','link') : ''}</div>
        <div class="pair">${column('keep','保留',keep,'check')+column('pause','暂停',pause,'pause')}</div>
        ${demoReady? `<div class="simulation"><span>按演示情境自动填入本轮结果，或在下方自己选择。</span>${btn('simulate','模拟本轮结果','play','primary')}</div>`:''}
        <h2>这次测试怎么样？</h2>
        <p class="hint">若原故障就是无法启动且报错相同，选「故障复现」。其他启动错误选「无法启动」。</p>
        <div class="answers" role="group" aria-label="本轮结果">
        ${Object.entries(outcome).map(([key,name],i)=>`<button id="${key}" aria-pressed="false">${icon(['cross','check','alert','info'][i])}${name}</button>`).join('')}</div>
        <div class="row feedback">
          <input id="note" maxlength="160" autocomplete="off" aria-label="本轮备注" placeholder="本轮备注（选填，避免填写私人信息）">
          ${btn('submit','记录结果','right','primary')}
        </div>
      </div>`
  } else body = summary()
  const label = session.demo ? '<span class="tag purple">虚构演示</span>' : ''
  return `<div class="row between context">
      <div>${label} 排查目标 · <strong>${esc(symptom||'原先遇到的同一故障')}</strong></div>
      <div class="row">${last ? btn('undo','退回上一轮','back','link'):''}${btn('edit','调整分组','group','link')}</div>
    </div>${last ? `<p class="trail">上轮 · 第 ${last.round} 轮 · ${outcome[last.result]}${['blocked','unsure'].includes(last.result)?'（不作判断依据）':''}</p>` : ''}${body}${historyPanel()}`
}
function summary() {
  const explanations = {
    clean:['原故障没有复现','全部启用时运行正常，暂时无法定位。请核对版本、存档和触发步骤，再复测第 1 轮。'],
    base:['基础环境也会复现','暂停所有待测项后仍有同一故障。先检查游戏本体、固定项、配置和存档，无法归因于某个待测项。'],
    conflict:['测试结果存在矛盾',`第 ${state.conflict?.join(' 轮和第 ')} 轮不一致。可能是故障偶发、模组互相抵消或测试条件改变。暂停判断，请核对下方记录，退回有误的一轮，或另开排查。`],
    limit:['已达到记录上限','请导出本次记录，缩小清单后另开排查。当前证据不足，不能下结论。'],
    done:['找到 '+state.candidates.length+' 个候选','暂停这些候选后，其余模组合测正常。下方仅列出在当前固定项和环境下复现过的配置，不能认定唯一原因，也可能遗漏共享模组的其他冲突。']
  }
  const [title,help] = explanations[state.status]
  return `<section id="summary" class="card">
    <h1>${title}</h1><p>${help}</p>
    ${state.status==='done' ? state.candidates.map((c,i)=>`<article>
      <h2>候选 ${i+1} · ${c.on.length>1?'组合冲突待核实':units[c.on[0]].names.length>1?'手动组合待拆分':'单项待核实'}</h2>
      ${c.on.map((id,j)=>`<div class="row between evidence"><strong>${units[id].names.map(esc).join(' ＋ ')}</strong><span>去掉这一项后正常 · 第 ${c.controls[j]} 轮</span></div>`).join('')}
      <p>第 ${c.round} 轮，启用上述项目${units.some(u=>u.fixed)?'和固定项':''}时复现。</p>
      ${c.on.some(id=>units[id].names.length>1)?'<p>手动组合中的模组始终一起开关，未拆测。请先核对依赖关系。</p>':''}
      </article>`).join('') : ''}
    ${state.status==='done'?'<p>建议在副本上分别复测候选与对应的正常配置，核查前置和版本。不要据此删除模组。</p>':''}
    <p>测试结束后，点顶部「恢复原状」查看还原步骤。关闭前请导出记录。</p>
    ${btn('saveEnd','导出排查记录','load','primary')}
    </section>`
}
function historyPanel() {
  const history = state.history
  if (!history.length) return ''
  const recent = history.slice(-25).reverse()
  return `<section class="card history"><h2>测试记录 · ${history.length} 轮</h2>
    <p class="hint">展开可对照清单、复测或更正。导出的记录包含名称、分组、描述和备注，请妥善保管。</p>
    <div id="rows">${recent.map(historyRow).join('')}</div>
    ${history.length>25?btn('more','查看更早记录','','link'):''}
    </section>`
}
function historyRow(row) {
  return `<details><summary id="row${row.round}" data-row="${row.round}">第 ${row.round} 轮 · ${row.revisit?'复测第 '+row.revisit+' 轮':phases[row.phase][0]} <strong>${outcome[row.result]}</strong></summary></details>`
}
function detail(row) {
  const {keep,pause} = lists(session,row.on)
  return `<div class="detail">
    ${row.note?`<p>备注 · ${esc(row.note)}</p>`:''}
    <p>保留 · ${keep.map(esc).join('、')||'无'}</p><p>暂停 · ${pause.map(esc).join('、')||'无'}</p>
    <div class="row">${!state.conflict && session.log.length<maxRounds?btn('revisit'+row.round,'复测这轮','history'):''}
    ${btn('rewind'+row.round,'退回这轮','back')}</div></div>`
}

function undo(round) {
  modal('退回第 '+round+' 轮？','<p>将撤回这一轮及之后的反馈。需要保留时，请先取消并导出记录。游戏中的开关不会改变。</p>',()=>{
    const entry = state.history[round-1]
    begin(rewind(session,round))
    if (entry.revisit) openRetry(entry.revisit)
    if ($('note')) $('note').value = note = entry.note
  },'退回更正')
}
function openRetry(round) {
  revisit = round
  stage = 'test'
  result = note = ''
  render()
}
function save() {
  const file = new Blob([JSON.stringify(session,null,2)],{type:'application/json'})
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = 'LXModSplit-'+(session.demo?'demo-':'')+new Date().toISOString().replace(/[:.]/g,'-')+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  dirty = false
  notify('已请求下载 JSON 记录，请在浏览器下载列表中核对。记录包含名称、分组、描述和已提交的备注。',false)
}
async function copy(which) {
  const text = lists(session,nextTrial().on)[which].join('\n')
  try {
    await navigator.clipboard.writeText(text)
    notify('已复制'+(which==='keep'?'保留':'暂停')+'清单。',false)
  } catch {
    modal('请手动复制',`<textarea id="manual" readonly aria-label="复制清单">${esc(text)}</textarea>`)
    $('manual').select()
  }
}

function submit(answer) {
  if (!answer) return notify('请先选择一项测试结果。')
  begin(record(session,answer,note,revisit??undefined))
}
function act(id) {
  if (Object.hasOwn(outcome,id)) {
    result = id
    for (const b of document.querySelectorAll('.answers button')) b.setAttribute('aria-pressed',String(b.id===id))
    notify('')
    return
  }
  if (['pin','unpin','join','split','clearSelection'].includes(id)) {
    const pos = $('units').scrollTop
    if (id!=='clearSelection') units = regroup(units,[...selected],id)
    selected.clear()
    dirty = true
    render()
    $('units').scrollTop = pos
    $(id).focus()
    return
  }
  if (/^revisit\d+$/.test(id)) return openRetry(Number(id.slice(7)))
  if (/^rewind\d+$/.test(id)) return undo(Number(id.slice(6)))
  switch (id) {
    case 'load': $('import').click(); break
    case 'pick': $('files').click(); break
    case 'read': $('txt').click(); break
    case 'restoreHelp': restoreHelp(); break
    case 'license': modal('LXModSplit · MIT',$('terms').innerHTML); break
    case 'cancel': $('modal').close(); break
    case 'accept': $('modal').close(); menuAction(); break
    case 'quickDemo': case 'demo': confirmReplace('切换到虚构演示？',()=>begin(demoSession())); break
    case 'prepare': prepare(); break
    case 'back':
      raw = units.flatMap(u=>u.names).join('\n')
      stage = 'home'
      render()
      notify('修改名称或顺序后，需要重新设置固定项和组合。',false)
      break
    case 'start': begin(start(units,symptom)); break
    case 'simulate': {
      const on = nextTrial().on
      submit(on.includes(2) && on.includes(5) ? 'fail' : 'ok')
      break
    }
    case 'submit': submit(result); break
    case 'undo': undo(session.log.length); break
    case 'saveEnd': case 'save': save(); break
    case 'copykeep': case 'copypause': copy(id.slice(4)); break
    case 'expandkeep': case 'expandpause': {
      const b = $(id)
      const expanded = b.previousElementSibling.classList.toggle('expanded')
      b.setAttribute('aria-expanded',String(expanded))
      b.textContent = expanded ? '收起清单' : '展开全部'
      break
    }
    case 'cancelRevisit': begin(session,!dirty); break
    case 'more': {
      const first = Number($('rows').lastElementChild.firstElementChild.dataset.row)
      const earlier = state.history.slice(Math.max(0,first-26),first-1).reverse()
      $('rows').insertAdjacentHTML('beforeend',earlier.map(historyRow).join(''))
      $('row'+(first-1)).focus()
      if (first<=26) $('more').remove()
      break
    }
    case 'edit':
      modal('回到分组设置？','<p>保留名称和分组，清空测试结果，重新从全部启用开始。请先导出需要保留的记录。演示清单将转为手动排查。</p>',()=>{
        stage = 'groups'
        state = session = revisit = null
        selected.clear()
        query = ''
        dirty = true
        render()
      },'重新分组')
      break
    case 'new': confirmReplace('开始新的排查？',()=>{
      session = state = revisit = null
      units = []
      raw = symptom = ''
      dirty = false
      stage = 'home'
      render()
    }); break
  }
}

document.addEventListener('click',event=>{
  const b = event.target.closest('button')
  if (b) {
    try { act(b.id) } catch (e) { notify(e.message) }
  }
  const row = event.target.closest('summary[data-row]')
  if (row && !row.nextElementSibling) row.insertAdjacentHTML('afterend',detail(state.history[Number(row.dataset.row)-1]))
})
document.addEventListener('input',e=>{
  const t = e.target
  switch (t.id) {
    case 'names': raw = t.value; $('count').textContent = countLines(); dirty = true; change++; break
    case 'symptom': symptom = t.value; dirty = true; change++; break
    case 'note': note = t.value; dirty = true; break
    case 'search':
      query = t.value
      $('units').innerHTML = showGroupList()
      break
  }
  if (t.dataset.index !== undefined) {
    const index = Number(t.dataset.index)
    if (t.checked) selected.add(index)
    else selected.delete(index)
    $('clearSelection').textContent='已选 '+selected.size+' 项 · 清空'
  }
})
document.addEventListener('change',async e=>{
  const t = e.target
  if (t.type!=='file' || !t.files.length) return
  const files = [...t.files]
  t.value = ''
  const first = files[0], revision = change
  try {
    let value
    if (t.id==='files') {
      requireValue(files.length<=512,'最多选择 512 个文件。')
      value = checkNames(files.map(f=>f.name)).join('\n')
    } else {
      const isRecord = t.id==='import'
      requireValue(isRecord ? /\.json$/i.test(first.name) : /\.txt$/i.test(first.name),
        isRecord?'请选择导出的 JSON 记录。':'请选择 UTF-8 编码的 TXT 清单。')
      requireValue(first.size <= (isRecord?4194304:524288),'文件过大，请核对选择的文件。')
      value = await first.text()
      requireValue(revision===change,'页面内容已变动，请重新选择文件。')
      if (isRecord) {
        const data = restore(value)
        confirmReplace('导入这份记录？',()=>begin(data,true))
        return
      }
      requireValue(value.trim() && !/[\u0000\ufffd]/.test(value),'清单为空或无法读取，请使用 UTF-8 编码的 TXT 文件。')
    }
    raw = [raw,value].filter(Boolean).join('\n')
    $('names').value = raw
    $('count').textContent = countLines()
    dirty = true
    change++
    notify('')
  } catch (e) {
    notify(e instanceof DOMException ? '无法读取文件，请核对文件是否可用后重试。' : e.message)
  }
})
window.addEventListener('beforeunload',e=>{
  if (dirty && !session?.demo) { e.preventDefault(); e.returnValue = true }
})
render()
