// Optional post-release smoke test. Requires public GitHub access and a packaged build.
// Runs only in empty profiles, never installs or opens a downloaded executable.
const { _electron: electron }=require('playwright')
const fs=require('node:fs/promises')
const path=require('node:path')
const assert=require('node:assert/strict')
const {parseManifest}=require('../desktop/update-format.cjs')
const {checkFile}=require('../desktop/updates.cjs')
const {version}=require('../package.json')
const out=path.resolve('output/playwright')
const built=path.resolve('release','Nasaq-'+version)

async function smoke(download){
  const temp=await fs.mkdtemp(path.join(out,'live-update-'))
  const profile=path.join(temp,'profile')
  const folder=download?path.join(temp,'client'):built
  if(download){
    // Simulate an earlier version in a throwaway copy of the current updater.
    await fs.cp(built,folder,{recursive:true})
    const file=path.join(folder,'resources/app/package.json')
    const copy=JSON.parse(await fs.readFile(file,'utf8'))
    copy.version='0.0.0'
    await fs.writeFile(file,JSON.stringify(copy))
  }
  const app=await electron.launch({executablePath:path.join(folder,'Nasaq.exe'),args:['--user-data-dir='+profile,'--mute-audio'],timeout:90000})
  try{
    const page=await app.firstWindow()
    const button=name=>page.getByRole('button',{name,exact:true})
    const action=name=>page.evaluate(name=>window.nasaq.updates.action(name),name)
    const waitPhase=async(phases,timeout)=>{
      const deadline=Date.now()+timeout
      let state
      do{
        state=await action('status')
        if(phases.includes(state.phase))return state
        await page.waitForTimeout(400)
      }while(Date.now()<deadline)
      throw Error('Timed out waiting for '+phases.join('/')+' from '+state.phase)
    }
    const shot=name=>page.screenshot({path:path.join(out,name+'.png')})
    await button('الإعدادات').click()
    await button('التحديثات').click()
    // Let the actual automatic check run.
    let status=await waitPhase(['error','available','latest'],70000)
    if(status.phase==='error')status=await action('check')
    console.log('Client',status.current,'state',status.phase,'offer',status.version)
    await shot(download?'updates-offer':'updates-live')
    assert.equal(status.current,download?'0.0.0':version)
    assert.equal(status.phase,download?'available':'latest')
    if(download){
      const release=parseManifest(JSON.parse(await fs.readFile('release-artifacts/update.json','utf8')),await fs.readFile('desktop/update-public.pem'))
      assert.equal(status.version,version)
      assert.equal(status.size,release.size)
      assert.deepEqual(status.notes,release.notes)
      await page.getByRole('button',{name:/تنزيل التحديث/}).click()
      await waitPhase(['error','ready'],1250000)
      await shot('updates-download')
      assert.equal((await action('status')).phase,'ready')
      await button('حفظ وتثبيت التحديث').waitFor()
      await checkFile(path.join(profile,'updates',release.filename),release)
      console.log('Download verified against local signed release',release.size,release.sha256)
    }
  }finally{
    await app.close()
    await fs.rm(temp,{recursive:true,force:true,maxRetries:4})
  }
}

async function run(){
  await fs.mkdir(out,{recursive:true})
  await smoke(false)
  if(process.argv.includes('--download'))await smoke(true)
}
run().catch(e=>{console.error(e);process.exitCode=1})
