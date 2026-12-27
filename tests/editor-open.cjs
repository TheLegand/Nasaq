const { _electron: electron } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const version = require('../package.json').version
const exe = path.resolve(process.argv[2] || 'release/Nasaq-'+version+'/Nasaq.exe')
const out = path.resolve('output/editor-check')
async function test(){
  await fs.mkdir(out,{recursive:true})
  const profile=await fs.mkdtemp(path.join(out,'profile-'))
  const app=await electron.launch({executablePath:exe,args:['--user-data-dir='+profile,'--mute-audio','--disable-gpu','--disable-features=CalculateNativeWinOcclusion'],timeout:120000})
  try {
    assert.equal(await app.evaluate(({app})=>app.getPath('userData')),profile)
    const p=await app.firstWindow({timeout:80000})
    const errors=[]
    p.setDefaultTimeout(14000)
    p.on('pageerror',e=>{console.log((e.stack||e.message).slice(0,1300));errors.push(e.message)})
    p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,450))})
    const goals=p.locator('.react-flow__node[data-id=goals]')
    const more=goals.locator('button.note-more')
    const editor=p.locator('.ne-dialog')
    const rich=editor.locator('.rich-text[contenteditable=true]')
    const button=(name,root=p)=>root.getByRole('button',{name,exact:true})
    const open=async()=>{
      await more.click()
      try{await rich.waitFor({timeout:6000})}catch(e){
        console.log('Root length',await p.locator('#root').innerText().then(s=>s.length))
        await p.screenshot({path:path.join(out,'failure.png')})
        throw e
      }
      assert.equal(await editor.getByLabel('عنوان الملاحظة').inputValue(),'عاداتي اليومية')
      assert.equal(await rich.locator('li').count(),3)
      await button('إغلاق',editor).click()
      await editor.waitFor({state:'hidden'})
    }
    await p.locator('[data-id=trip]').first().waitFor({timeout:55000})
    await p.evaluate(()=>localStorage.setItem('nasaq-check','off'))
    await button('الوضع الداكن').click()
    await p.locator('button').filter({hasText:'أهدافي الشخصية'}).first().click()
    await more.waitFor()
    await open()
    console.log('PASS first edit via ellipsis on daily habits')
    for(let i=0;i<3;i++){
      await p.reload()
      await more.waitFor({timeout:30000})
      await open()
    }
    await more.click()
    await rich.waitFor()
    await rich.press('Control+End')
    await p.keyboard.insertText(' | تعديل محفوظ')
    await p.locator('.save-mark.ok').waitFor()
    await button('إغلاق',editor).click()
    await p.reload()
    await more.click()
    await rich.waitFor()
    assert.match(await rich.innerText(),/تعديل محفوظ/)
    assert.deepEqual(errors,[])
    console.log('PASS three cold reloads, edit, persistence and reopen, no renderer errors')
  }finally{await app.close()}
}
test().catch(e=>{console.error(String(e.stack||e).slice(0,800));process.exitCode=1})
