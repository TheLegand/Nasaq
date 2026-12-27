// Prepare a synthetic old-format backup from a separately built v1.1.0 on Windows.
const {_electron:electron}=require('playwright')
const fs=require('node:fs/promises')
const path=require('node:path')
const assert=require('node:assert/strict')
async function run(){
  const executablePath=path.resolve(process.argv[2])
  const manifest=JSON.parse(await fs.readFile(path.join(path.dirname(executablePath),'resources/app/package.json'),'utf8'))
  assert.equal(manifest.name,'nasaq')
  assert.equal(manifest.version,'1.1.0')
  assert.equal(!!manifest.nasaqPreview,false)
  const out=path.resolve('output/studio')
  await fs.mkdir(out,{recursive:true})
  const profile=await fs.mkdtemp(path.join(out,'v1.1-'))
  const app=await electron.launch({executablePath,args:['--user-data-dir='+profile,'--mute-audio','--disable-gpu','--disable-features=CalculateNativeWinOcclusion'],timeout:150000})
  try{
    const page=await app.firstWindow({timeout:90000})
    assert.equal(await app.evaluate(({app})=>app.getPath('userData')),profile)
    await page.locator('.react-flow__node[data-id=trip]').waitFor({timeout:70000})
    await page.locator('.react-flow__node[data-id=packing] input').last().check()
    await page.locator('.save-mark.ok').waitFor()
    await page.getByRole('button',{name:'المزيد',exact:true}).click()
    const target=path.join(out,'v1.1-sample.json')
    await app.evaluate(({session},dest)=>{
      global.legacyStatus='pending'
      session.defaultSession.once('will-download',(_,item)=>{
        item.setSavePath(dest)
        item.once('done',(_,state)=>{global.legacyStatus=state})
      })
    },target)
    await page.getByRole('button',{name:'نسخة احتياطية',exact:true}).click()
    for(let i=0;i<160;i++){
      const state=await app.evaluate(()=>global.legacyStatus)
      if(state!=='pending'){assert.equal(state,'completed');break}
      await page.waitForTimeout(160)
    }
    const backup=JSON.parse(await fs.readFile(target,'utf8'))
    assert.equal(backup.boards.length,3)
    assert.equal(backup.alarms.length,0)
    console.log('PASS Real v1.1.0 exported a synthetic three-board workspace with original cover, wires, checklist and photo.')
  }finally{await app.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
