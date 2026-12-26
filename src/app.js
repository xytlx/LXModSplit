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
const outcome = () => ({fail:lx("Problem returned","故障复现"),ok:lx("Works normally","运行正常"),blocked:lx("Could not launch","无法启动"),unsure:lx("Not sure","无法判断")})
const phases = () => ({
  full:[lx("All mods on","全部启用"),lx("Confirm the same problem with the original setup. If it just happened, record that result.","先用原配置确认目标故障。若刚刚已经复现，可直接记录结果。")],
  fixed:[lx("Pinned mods only","只留固定项"),lx("Check the base setup. When nothing is pinned, pause every listed mod. Adjust groups first if dependencies are missing.","检查基础环境。没有固定项时，暂停清单里的全部模组。如果缺少必要前置，请先调整分组。")],
  first:[lx("Test the first half","测试前半组"),lx("Keep only the listed mods on. Try the same steps. The other half comes next.","只启用下方的保留项，按相同步骤重试。之后还会检查另一半。")],
  second:[lx("Test the second half","测试后半组"),lx("Switch to the other half. If both fail, each side will be checked separately.","切换到另一半再试一次。两边都出错时，会分别继续排查。")],
  interaction:[lx("Check for a conflict","检查组合冲突"),lx("Neither half explains the problem alone. Reduce the enabled set to see which combinations still fail.","分开测试未能解释合用时的故障。逐步减少启用项，检查哪些组合仍会复现。")],
  remainder:[lx("Check the remaining mods","复查剩余模组"),lx("Leave the candidates off and run the remaining mods together to check for other problems.","暂时排除已找到的候选，再合测其余模组，检查是否还有其他故障。")]
})
const exampleNames = [
  [
    "Breeze Base",
    "Mint Beacon",
    "Salt Windmill",
    "Woven Sail",
    "Rain Post",
    "Cloud Mirror",
    "Chime Harbor",
    "Paper Boat"
  ],
  [
    "岚舟底座",
    "薄荷灯塔",
    "星盐风车",
    "织波帆",
    "雨巷邮筒",
    "云涡镜",
    "风铃码头",
    "雾纸船"
  ]
]
const demoControls = names => names.map((name,i)=>({names:[name],fixed:i===0}))
const isDemoList = items => exampleNames.some(names=>JSON.stringify(items)===JSON.stringify(demoControls(names)))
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
function modal(title,body,action=null,label=lx("OK","确定")) {
  menuAction = action
  $('modal').innerHTML = `<h2 id="modalTitle">${title}</h2>${body}
    <div class="row end">${btn('cancel',action ? lx("Cancel","取消") : lx("Close","关闭"))}
    ${action ? btn('accept',label,'','primary') : ''}</div>`
  $('modal').showModal()
}
function confirmReplace(title,action) {
  if (stage === 'home' && !raw.trim() && !symptom.trim()) return action()
  modal(title,lx("<p>This replaces the current page contents. Cancel and export your record first to keep progress. Copy a list that you have not started testing.<\/p>","<p>继续会替换当前页面的内容。需要保留进度时，请先取消并导出记录。未开始排查的清单可先复制保存。<\/p>"),action,lx("Continue","继续"))
}
function restoreHelp() {
  const original = session ? session.units.flatMap(u=>u.names) : []
  modal(lx("Restore your setup","怎样恢复原状"),`${lx("<ol class=\"guide\"><li>Exit the game. If you tested a copy, switch back to your original setup and saved games.<\/li><li>If you changed the original, restore switches, order, versions and settings from your backup. Check items outside the list too.<\/li><li>Verify your save backup. Confirm the setup launches on a copy without overwriting the original.<\/li><\/ol><p>The tool never switches mods. Rewinding a record only changes this plan.<\/p>","<ol class=\"guide\">\n    <li>先退出游戏。若用测试副本，切回原来的配置和存档。<\/li>\n    <li>若改了原配置，按测试前的截图或备份逐一还原开关、顺序、版本和设置。没有加入清单的项目也要核对。<\/li>\n    <li>核对存档备份，再在副本上确认能正常启动。排查期间不要覆盖原存档。<\/li><\/ol>\n    <p>本页不会切换模组。退回记录只会更改这里的方案。<\/p>\n    ")}${original.length ? `${lx("<details><summary>Original list · ","<details><summary>起始清单 · ")}${original.length}${lx(" mods (assumed enabled)<\/summary><ul>"," 个（假定原先都启用）<\/summary>\n    <ul>")}${original.map(n=>`<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}`)
}

function render() {
  change++
  notify('')
  const active = Boolean(session)
  $('menu').innerHTML = btn('load',lx("Import record","导入记录"),'open','link') +
    (active ? btn('save',lx("Export record","导出记录"),'load','soft') + btn('new',session.demo?lx("Exit demo","退出演示"):lx("New test","新排查"),'plus','link') : '') +
    btn('restoreHelp',lx("Restore guide","恢复原状"),'history','link') + (stage==='home' ? btn('quickDemo',lx("Try demo","体验演示"),'play','link') : '')
  const index = ['home','groups','test','end'].indexOf(stage)
  const steps = [lx("Add list","添加清单"),lx("Set groups","设置分组"),lx("Test rounds","逐轮测试"),lx("Results","查看结果")]
  $('main').innerHTML = `${lx("<ol class=\"steps\" aria-label=\"Troubleshooting steps\">","<ol class=\"steps\" aria-label=\"排查步骤\">")}${steps.map((name,i)=>
    `<li class="${i<index?'past':''}" ${i===index?'aria-current="step"':''}><b>${i<index?icon('check'):i+1}</b>${name}</li>`
  ).join('')}</ol>` + (stage === 'home' ? home() : stage === 'groups' ? groups() : workspace())
  updateExpand()
  $('main').focus({preventScroll:true})
  window.scrollTo(0,0)
}
function home() {
  return `${lx("<div class=\"intro\"><h1>Find the mods behind a problem<\/h1><p>See which mods to keep or pause each round. Test them yourself, then record the result here.<\/p><\/div><div class=\"landing\"><section class=\"card input\"><div class=\"row between\"><h2><label for=\"names\">Add enabled mods<\/label><\/h2><span id=\"count\">","<div class=\"intro\"><h1>模组故障分组排查助手<\/h1>\n    <p>每轮告诉你保留哪些模组、暂停哪些。你在游戏里手动测试，回来记录结果。<\/p><\/div>\n  <div class=\"landing\">\n    <section class=\"card input\">\n      <div class=\"row between\"><h2><label for=\"names\">添加模组清单<\/label><\/h2><span id=\"count\">")}${countLines()}${lx("<\/span><\/div><p class=\"hint\">Enter one name per line, up to 512 mods.<\/p><textarea id=\"names\" spellcheck=\"false\" autocomplete=\"off\" placeholder=\"Paste names or choose files below&#10;Mint Beacon.jar&#10;Rain Post.jar\">","<\/span><\/div>\n      <p class=\"hint\">只列当前启用的模组。每行一个名称，最多 512 个。<\/p>\n      <textarea id=\"names\" spellcheck=\"false\" autocomplete=\"off\" placeholder=\"在这里粘贴名称，或用下方按钮添加&#10;例如&#10;薄荷灯塔.jar&#10;雨巷邮筒.jar\">")}${esc(raw)}</textarea>
      <div class="row inputs">${btn('pick',lx("Choose mod files","选择模组文件"),'open') + btn('read',lx("Read TXT list","读入 TXT 清单"),'file')}${lx("<\/div><p class=\"hint small\">Only filenames are read from mods. Use UTF-8 for a TXT list.<\/p><label class=\"field\" for=\"symptom\">Problem to reproduce <span>Optional<\/span><\/label><input id=\"symptom\" value=\"","<\/div>\n      <p class=\"hint small\">模组文件仅读取名称。TXT 清单请用 UTF-8 编码。<\/p>\n      <label class=\"field\" for=\"symptom\">要排查的故障 <span>选填<\/span><\/label>\n      <input id=\"symptom\" value=\"")}${esc(symptom)}${lx("\" maxlength=\"160\" placeholder=\"For example, a white screen after opening the map\" autocomplete=\"off\"><button id=\"prepare\" class=\"primary large\">Set groups ","\" maxlength=\"160\" placeholder=\"例如，进入地图后画面变白\" autocomplete=\"off\">\n      <button id=\"prepare\" class=\"primary large\">下一步，设置分组 ")}${icon('right')}${lx("<\/button><\/section><aside class=\"side\"><div class=\"demo\"><span class=\"eyebrow\">Guided demo<\/span>","<\/button>\n    <\/section>\n    <aside class=\"side\">\n      <div class=\"demo\">\n        <span class=\"eyebrow\">新手演示<\/span>")}${$('art').innerHTML}${lx("<h2>Try a sample problem<\/h2><p>Eight fictional mods and a map that turns white. Simulate each round to find a possible conflict without opening a game.<\/p>","\n        <h2>先试一次虚构故障<\/h2>\n        <p>8 个虚构模组，一张变白的地图。跟着模拟结果找出可疑组合，无需打开游戏。<\/p>\n        ")}${btn('demo',lx("Try demo","体验演示"),'play','light')}
      </div>
      <div class="safety">${icon('shield')}${lx("<div><strong>Make a backup first<\/strong><p>Save a screenshot of your setup. Test a copy. This tool never uploads or moves files or switches mods.<\/p><\/div><\/div><\/aside><\/div>","<div><strong>开始前先备份<\/strong>\n        <p>截屏留存原配置，在副本中测试。工具不上传、不移动文件，也不替你开关模组。<\/p><\/div><\/div>\n    <\/aside>\n  <\/div>")}`
}
function countLines() {
  return raw.split(/\r\n?|\n/).filter(line=>line.trim()).length+lx(" lines"," 行")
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
      <span class="tag ${u.fixed?'purple':''}">${u.fixed?lx("Pinned","固定"):u.names.length>1?lx("Group","组合"):lx("To test","待测")}</span></label>`
  }).join('')
  return items || lx("<p>No matches. Check the name or clear your search.<\/p>","<p>没有匹配项，请换个名称或清空搜索。<\/p>")
}
function groups() {
  const fixed = units.filter(u=>u.fixed).length
  return `${lx("<div class=\"intro\"><h1>Which mods belong together?<\/h1><p>Start right away if you know of no dependencies. Keep the game version, settings and test steps the same throughout.<\/p><\/div><section class=\"card\"><div class=\"tips\"><div><strong>","<div class=\"intro\"><h1>哪些模组需要一起启用？<\/h1>\n    <p>如果没有已知依赖，可以直接开始。排查期间保持游戏版本、配置和测试步骤一致。<\/p><\/div>\n    <section class=\"card\">\n      <div class=\"tips\"><div><strong>")}${icon('pin')}${lx(" Pin requirements<\/strong><p>Select mods that must stay on for every test. Choose Pin selected.<\/p><\/div><div><strong>"," 固定前置<\/strong><p>勾选每轮都必须启用的模组，点「固定所选」。<\/p><\/div>\n      <div><strong>")}${icon('group')}${lx(" Group dependencies<\/strong><p>Select mods that must switch together. Choose Group selected.<\/p><\/div><\/div><div class=\"row between\"><h2>Units · "," 手动组合<\/strong><p>把必须同时开关的模组勾在一起，点「组合所选」。<\/p><\/div><\/div>\n      <div class=\"row between\"><h2>共 ")}${units.length}${lx("  · Pinned "," 个测试单元 · 已固定 ")}${fixed}${lx("<\/h2><input id=\"search\" type=\"search\" value=\""," 个<\/h2>\n        <input id=\"search\" type=\"search\" value=\"")}${esc(query)}${lx("\" aria-label=\"Search mods\" placeholder=\"Search mods\"><\/div><div class=\"row toolbar\">","\" aria-label=\"搜索模组\" placeholder=\"搜索模组\"><\/div>\n      <div class=\"row toolbar\">\n        ")}${btn('pin',lx("Pin selected","固定所选"),'pin')+btn('join',lx("Group selected","组合所选"),'group')+btn('unpin',lx("Unpin","取消固定"))+btn('split',lx("Split selected","拆开所选"))}
        ${btn('clearSelection',lx("0 selected · Clear","已选 0 项 · 清空"),'','link')}${lx("<\/div><div id=\"units\" tabindex=\"0\" aria-label=\"Mod groups\">","\n      <\/div>\n      <div id=\"units\" tabindex=\"0\" aria-label=\"分组清单\">")}${showGroupList()}${lx("<\/div><p class=\"hint\">Dependencies are not detected. Check the mod instructions if unsure.<\/p><div class=\"row between actions\">","<\/div>\n      <p class=\"hint\">工具不判断依赖。拿不准时先查看模组说明，确认后再测。<\/p>\n      <div class=\"row between actions\">")}${btn('back',lx("Back to list","返回清单"),'back')+btn('start',lx("Start testing","开始排查"),'right','primary')}</div>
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
  return start(demoControls(lx(...exampleNames)),lx("Opening the floating map turns the screen white","打开浮岛地图后画面变白"),true)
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
    <div class="row between"><h2>${icon(glyph)}${title} · ${names.length}${lx("<\/h2>"," 个<\/h2>\n      ")}${names.length?btn('copy'+id,lx("Copy","复制"),'copy','link'):''}</div>
    <ul tabindex="0" aria-label="${title}${lx(" list\">","清单\">")}${names.map(n=>`<li><bdi>${esc(n)}</bdi>${fixed.has(n)?lx("<span class=\"tag purple\">Pinned<\/span>","<span class=\"tag purple\">固定<\/span>"):''}</li>`).join('') || lx("<li>None<\/li>","<li>无<\/li>")}</ul>
    <button class="expand" id="expand${id}${lx("\" aria-expanded=\"false\">Show all<\/button><\/section>","\" aria-expanded=\"false\">展开全部<\/button>\n  <\/section>")}`
}
function workspace() {
  const trial = nextTrial()
  const last = state.history.at(-1)
  let body
  if (trial) {
    const {keep,pause} = lists(session,trial.on)
    const [title,help] = phases()[trial.phase]
    const demoReady = session.demo && isDemoList(units)
    const needsHelp = last && ['blocked','unsure'].includes(last.result)
    body = `${lx("<div class=\"intro\"><h1>Round ","<div class=\"intro\"><h1>第 ")}${session.log.length+1}${lx("  · "," 轮 · ")}${revisit?lx("Retest round ","复测第 ")+revisit+lx(""," 轮"):title}</h1>
      <p>${revisit?lx("A retest keeps the earlier result. Conflicting observations pause the diagnosis.","复测不会覆盖旧结果。如果两次结果不一致，将暂停判断。"):help}</p></div>
      ${needsHelp ? `${lx("<p class=\"warning\">Previous result · ","<p class=\"warning\">上轮")}${outcome()[last.result]}${lx(". The list has not narrowed. Check dependencies and versions. Export first, then choose Edit groups to change the setup.<\/p>","，没有缩小范围。请检查依赖与版本。若需要改动固定项或组合，先导出记录，再点「调整分组」。<\/p>")}` : ''}
      <div class="card plan">
        <div class="row between"><strong>${session.demo?lx("Demo · No game needed","虚构演示 · 无需开游戏"):lx("Exit the game and set each mod manually in your test copy","退出游戏后，在测试副本中按完整清单手动开关模组")}</strong>
        ${revisit ? btn('cancelRevisit',lx("Cancel retest","取消复测"),'back','link') : ''}</div>
        <div class="pair">${column('keep',lx("Keep on","保留"),keep,'check')+column('pause',lx("Pause","暂停"),pause,'pause')}</div>
        ${demoReady? `${lx("<div class=\"simulation\"><span>Use the sample result or choose an outcome below.<\/span>","<div class=\"simulation\"><span>按演示情境自动填入本轮结果，或在下方自己选择。<\/span>")}${btn('simulate',lx("Simulate round","模拟本轮结果"),'play','primary')}</div>`:''}${lx("<h2>What happened?<\/h2><p class=\"hint\">If the original problem was the same launch error, choose Problem returned. For a different launch error, choose Could not launch.<\/p><div class=\"answers\" role=\"group\" aria-label=\"Test outcome\">","\n        <h2>这次测试怎么样？<\/h2>\n        <p class=\"hint\">若原故障就是无法启动且报错相同，选「故障复现」。其他启动错误选「无法启动」。<\/p>\n        <div class=\"answers\" role=\"group\" aria-label=\"本轮结果\">\n        ")}${Object.entries(outcome()).map(([key,name],i)=>`<button id="${key}" aria-pressed="false">${icon(['cross','check','alert','info'][i])}${name}</button>`).join('')}${lx("<\/div><div class=\"row feedback\"><input id=\"note\" maxlength=\"160\" autocomplete=\"off\" aria-label=\"Round note\" placeholder=\"Optional note (avoid personal details)\">","<\/div>\n        <div class=\"row feedback\">\n          <input id=\"note\" maxlength=\"160\" autocomplete=\"off\" aria-label=\"本轮备注\" placeholder=\"本轮备注（选填，避免填写私人信息）\">\n          ")}${btn('submit',lx("Record result","记录结果"),'right','primary')}
        </div>
      </div>`
  } else body = summary()
  const label = session.demo ? lx("<span class=\"tag purple\">Demo<\/span>","<span class=\"tag purple\">虚构演示<\/span>") : ''
  return `<div class="row between context">
      <div>${label}${lx(" Problem · <strong>"," 排查目标 · <strong>")}${esc(symptom||lx("The same issue as before","原先遇到的同一故障"))}</strong></div>
      <div class="row">${last ? btn('undo',lx("Undo last round","退回上一轮"),'back','link'):''}${btn('edit',lx("Edit groups","调整分组"),'group','link')}</div>
    </div>${last ? `${lx("<p class=\"trail\">Last test · Round ","<p class=\"trail\">上轮 · 第 ")}${last.round}${lx("  · "," 轮 · ")}${outcome()[last.result]}${['blocked','unsure'].includes(last.result)?lx(" (inconclusive)","（不作判断依据）"):''}</p>` : ''}${body}${historyPanel()}`
}
function summary() {
  const explanations = {
    clean:[lx("Problem did not return","原故障没有复现"),lx("Everything worked with all mods on. Check versions, saves and test steps. Repeat round 1.","全部启用时运行正常，暂时无法定位。请核对版本、存档和触发步骤，再复测第 1 轮。")],
    base:[lx("The base setup also fails","基础环境也会复现"),lx("The same issue occurred with all unpinned mods off. Check the base game, pinned mods, settings and saves.","暂停所有待测项后仍有同一故障。先检查游戏本体、固定项、配置和存档，无法归因于某个待测项。")],
    conflict:[lx("Conflicting results","测试结果存在矛盾"),`${lx("Rounds ","第 ")}${state.conflict?.join(lx(" and "," 轮和第 "))}${lx(" disagree. Conditions may have changed, the problem may be intermittent or mods could mask it. Review the log and rewind an incorrect round or start over."," 轮不一致。可能是故障偶发、模组互相抵消或测试条件改变。暂停判断，请核对下方记录，退回有误的一轮，或另开排查。")}`],
    limit:[lx("Record limit reached","已达到记录上限"),lx("Export your record. Use a shorter list for a new test. The evidence is insufficient.","请导出本次记录，缩小清单后另开排查。当前证据不足，不能下结论。")],
    done:[lx("Candidates found · ","找到 ")+state.candidates.length+lx(""," 个候选"),lx("The remaining mods worked together. These candidates reproduced the problem with your pinned mods and setup. Other causes or overlapping conflicts may exist.","暂停这些候选后，其余模组合测正常。下方仅列出在当前固定项和环境下复现过的配置，不能认定唯一原因，也可能遗漏共享模组的其他冲突。")]
  }
  const [title,help] = explanations[state.status]
  return `<section id="summary" class="card">
    <h1>${title}</h1><p>${help}</p>
    ${state.status==='done' ? state.candidates.map((c,i)=>`${lx("<article><h2>Candidate ","<article>\n      <h2>候选 ")}${i+1} · ${c.on.length>1?lx("Possible interaction","组合冲突待核实"):units[c.on[0]].names.length>1?lx("Review this manual group","手动组合待拆分"):lx("Check this mod","单项待核实")}</h2>
      ${c.on.map((id,j)=>`<div class="row between evidence"><strong>${units[id].names.map(esc).join(' + ')}${lx("<\/strong><span>Worked without this unit · Round ","<\/strong><span>去掉这一项后正常 · 第 ")}${c.controls[j]}${lx("<\/span><\/div>"," 轮<\/span><\/div>")}`).join('')}${lx("<p>Round ","\n      <p>第 ")}${c.round}${lx(" reproduced the problem with the items above"," 轮，启用上述项目")}${units.some(u=>u.fixed)?lx(" and pinned mods","和固定项"):''}${lx(".<\/p>","时复现。<\/p>\n      ")}${c.on.some(id=>units[id].names.length>1)?lx("<p>Manually grouped mods were tested together. Check their dependencies before separating them.<\/p>","<p>手动组合中的模组始终一起开关，未拆测。请先核对依赖关系。<\/p>"):''}
      </article>`).join('') : ''}
    ${state.status==='done'?lx("<p>Retest the candidate and its working comparison on a copy. Check dependencies and versions. Keep your mod files.<\/p>","<p>建议在副本上分别复测候选与对应的正常配置，核查前置和版本。不要据此删除模组。<\/p>"):''}${lx("<p>See Restore guide after testing. Export before you close this page.<\/p>","\n    <p>测试结束后，点顶部「恢复原状」查看还原步骤。关闭前请导出记录。<\/p>\n    ")}${btn('saveEnd',lx("Export test record","导出排查记录"),'load','primary')}
    </section>`
}
function historyPanel() {
  const history = state.history
  if (!history.length) return ''
  const recent = history.slice(-25).reverse()
  return `${lx("<section class=\"card history\"><h2>Test history · ","<section class=\"card history\"><h2>测试记录 · ")}${history.length}${lx(" rounds<\/h2><p class=\"hint\">Expand a round to compare lists, retest or correct a result. Exported records contain names, groups, descriptions and notes. Store them privately.<\/p><div id=\"rows\">"," 轮<\/h2>\n    <p class=\"hint\">展开可对照清单、复测或更正。导出的记录包含名称、分组、描述和备注，请妥善保管。<\/p>\n    <div id=\"rows\">")}${recent.map(historyRow).join('')}</div>
    ${history.length>25?btn('more',lx("Earlier rounds","查看更早记录"),'','link'):''}
    </section>`
}
function historyRow(row) {
  return `<details><summary id="row${row.round}" data-row="${row.round}${lx("\">Round ","\">第 ")}${row.round}${lx("  · "," 轮 · ")}${row.revisit?lx("Retest round ","复测第 ")+row.revisit+lx(""," 轮"):phases()[row.phase][0]} <strong>${outcome()[row.result]}</strong></summary></details>`
}
function detail(row) {
  const {keep,pause} = lists(session,row.on)
  return `<div class="detail">
    ${row.note?`${lx("<p>Note · ","<p>备注 · ")}${esc(row.note)}</p>`:''}${lx("<p>Keep on · ","\n    <p>保留 · ")}${keep.map(esc).join(lx(', ','、'))||lx("None","无")}${lx("<\/p><p>Pause · ","<\/p><p>暂停 · ")}${pause.map(esc).join(lx(', ','、'))||lx("None","无")}</p>
    <div class="row">${!state.conflict && session.log.length<maxRounds?btn('revisit'+row.round,lx("Retest this round","复测这轮"),'history'):''}
    ${btn('rewind'+row.round,lx("Rewind to this round","退回这轮"),'back')}</div></div>`
}

function undo(round) {
  modal(lx("Rewind to round ","退回第 ")+round+lx("?"," 轮？"),lx("<p>This discards results from this round onward. Cancel and export first to keep your progress. This does not change the game.<\/p>","<p>将撤回这一轮及之后的反馈。需要保留时，请先取消并导出记录。游戏中的开关不会改变。<\/p>"),()=>{
    const entry = state.history[round-1]
    begin(rewind(session,round))
    if (entry.revisit) openRetry(entry.revisit)
    if ($('note')) $('note').value = note = entry.note
  },lx("Rewind","退回更正"))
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
  notify(lx("Check your downloads for the JSON record. It contains names, groups, descriptions and submitted notes.","已请求下载 JSON 记录，请在浏览器下载列表中核对。记录包含名称、分组、描述和已提交的备注。"),false)
}
async function copy(which) {
  const text = lists(session,nextTrial().on)[which].join('\n')
  try {
    await navigator.clipboard.writeText(text)
    notify(lx("Copied the ","已复制")+(which==='keep'?lx("Keep on","保留"):lx("Pause","暂停"))+lx(" list.","清单。"),false)
  } catch {
    modal(lx("Copy manually","请手动复制"),`${lx("<textarea id=\"manual\" readonly aria-label=\"Copy list\">","<textarea id=\"manual\" readonly aria-label=\"复制清单\">")}${esc(text)}</textarea>`)
    $('manual').select()
  }
}

function submit(answer) {
  if (!answer) return notify(lx("Choose a result first.","请先选择一项测试结果。"))
  begin(record(session,answer,note,revisit??undefined))
}
function act(id) {
  if (Object.hasOwn(outcome(),id)) {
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
    case 'quickDemo': case 'demo': confirmReplace(lx("Switch to the demo?","切换到虚构演示？"),()=>begin(demoSession())); break
    case 'prepare': prepare(); break
    case 'back':
      raw = units.flatMap(u=>u.names).join('\n')
      stage = 'home'
      render()
      notify(lx("Changing names or order will reset pinned items and groups.","修改名称或顺序后，需要重新设置固定项和组合。"),false)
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
      b.textContent = expanded ? lx("Collapse","收起清单") : lx("Show all","展开全部")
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
      modal(lx("Return to group settings?","回到分组设置？"),lx("<p>Keep the names and groups, clear results and start with all mods on. Export your current record first. A demo will become a manual test.<\/p>","<p>保留名称和分组，清空测试结果，重新从全部启用开始。请先导出需要保留的记录。演示清单将转为手动排查。<\/p>"),()=>{
        stage = 'groups'
        state = session = revisit = null
        selected.clear()
        query = ''
        dirty = true
        render()
      },lx("Edit groups","重新分组"))
      break
    case 'new': confirmReplace(lx("Start a new test?","开始新的排查？"),()=>{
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
    $('clearSelection').textContent=lx("","已选 ")+selected.size+lx(" selected · Clear"," 项 · 清空")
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
      requireValue(files.length<=512,lx("Select up to 512 files.","最多选择 512 个文件。"))
      value = checkNames(files.map(f=>f.name)).join('\n')
    } else {
      const isRecord = t.id==='import'
      requireValue(isRecord ? /\.json$/i.test(first.name) : /\.txt$/i.test(first.name),
        isRecord?lx("Choose an exported JSON record.","请选择导出的 JSON 记录。"):lx("Choose a UTF-8 TXT list.","请选择 UTF-8 编码的 TXT 清单。"))
      requireValue(first.size <= (isRecord?4194304:524288),lx("File too large. Check your selection.","文件过大，请核对选择的文件。"))
      value = await first.text()
      requireValue(revision===change,lx("The page changed. Select the file again.","页面内容已变动，请重新选择文件。"))
      if (isRecord) {
        const data = restore(value)
        confirmReplace(lx("Import this record?","导入这份记录？"),()=>begin(data,true))
        return
      }
      requireValue(value.trim() && !/[\u0000\ufffd]/.test(value),lx("The list is empty or unreadable. Use a UTF-8 TXT file.","清单为空或无法读取，请使用 UTF-8 编码的 TXT 文件。"))
    }
    raw = [raw,value].filter(Boolean).join('\n')
    $('names').value = raw
    $('count').textContent = countLines()
    dirty = true
    change++
    notify('')
  } catch (e) {
    notify(e instanceof DOMException ? lx("Could not read this file. Check it and try again.","无法读取文件，请核对文件是否可用后重试。") : e.message)
  }
})
window.addEventListener('beforeunload',e=>{
  if (dirty && !session?.demo) { e.preventDefault(); e.returnValue = true }
})
// Render application text only. Lists, test outcomes, notes and imported records keep their original values.
lxInstall(()=>{
  const pos = scrollY
  const offset = $('units')?.scrollTop || 0
  const open = [...document.querySelectorAll('#rows details[open] summary')].map(e=>e.id)
  const visible = $('rows')?.childElementCount || 0
  const expanded = [...document.querySelectorAll('button.expand[aria-expanded=true]')].map(e=>e.id)
  render()
  if ($('note')) $('note').value = note
  if (result && $(result)) $(result).setAttribute('aria-pressed','true')
  if ($('clearSelection')) $('clearSelection').textContent=lx("","已选 ")+selected.size+lx(" selected · Clear"," 项 · 清空")
  if ($('units')) $('units').scrollTop=offset
  while ($('more') && $('rows').childElementCount<visible) act('more')
  for (const id of expanded) if ($(id)) act(id)
  for (const id of open) $(id)?.click()
  $(lx('en','zh')).focus({preventScroll:true})
  window.scrollTo(0,pos)
})
render()
