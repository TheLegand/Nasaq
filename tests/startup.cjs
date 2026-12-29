// Exercise the packaged app with a real read, then fake only the OS login item API.
// Never change the Windows account's sign-in preferences, even in an isolated profile.
const { _electron: electron }=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs/promises')
const out=path.resolve('output/startup')
const exe=path.resolve(process.argv[2]||'release/Nasaq-'+require('../package.json').version+'/Nasaq.exe')

async function test(){
  await fs.mkdir(out,{recursive:true})
  const profile=await fs.mkdtemp(path.join(out,'profile-'))
  const app=await electron.launch({executablePath:exe,timeout:120000,
    args:['--user-data-dir='+profile,'--mute-audio','--disable-gpu','--disable-features=CalculateNativeWinOcclusion']})
  try{
    assert.equal(await app.evaluate(({app})=>app.getPath('userData')),profile)
    const p=await app.firstWindow({timeout:80000})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(15000)
    await p.locator('[data-id=trip]').first().waitFor({timeout:60000})
    await p.evaluate(()=>localStorage.setItem('nasaq-check','off'))
    const real=await app.evaluate(({app})=>app.getLoginItemSettings().launchItems
      .some(item=>item.name==='com.nasaq.desktop'&&item.scope==='user'&&item.enabled))
    assert.equal(await p.evaluate(()=>window.nasaq.startup.get()),real)
    console.log('PASS Native read through desktop bridge')
    const mocked=await app.evaluate(({app})=>{
      const state=globalThis.startupTest={enabled:false,writes:[],deny:false,disabled:false}
      const write=options=>{
        state.writes.push(options)
        if(!state.deny) {state.enabled=options.openAtLogin;state.disabled=false}
      }
      app.setLoginItemSettings=write
      app.getLoginItemSettings=()=>({launchItems:[
        {name:'unrelated',scope:'user',enabled:true},
        {name:'com.nasaq.desktop',scope:'machine',enabled:true},
        ...(state.enabled?[{name:'com.nasaq.desktop',scope:'user',enabled:!state.disabled}]:[])
      ]})
      return app.setLoginItemSettings===write
    })
    assert.ok(mocked,'Must never use the system setter in tests')
    const writes=()=>app.evaluate(()=>globalThis.startupTest.writes)
    const btn=name=>p.getByRole('button',{name,exact:true})
    const control=name=>p.getByRole('switch',{name,exact:true})
    const ar='تشغيل نَسَق عند تسجيل الدخول إلى ويندوز'
    const en='Start Nasaq with Windows'
    async function expectSwitch(name,on) {
      const row=control(name)
      await row.waitFor()
      await p.waitForFunction(([label,expected])=>Array.from(document.querySelectorAll('label.pref-row'))
        .some(el=>el.innerText.trim()===label && el.querySelector('input:enabled')?.checked===expected),[name,on])
      assert.equal(await row.isChecked(),on)
    }
    await btn('الإعدادات').click()
    await expectSwitch(ar,false)
    assert.deepEqual(await writes(),[])
    await p.evaluate(()=>window.nasaq.startup.set('yes').then(()=>{throw new Error('Unexpected success')},()=>{}))
    assert.deepEqual(await writes(),[])
    await control(ar).click()
    await expectSwitch(ar,true)
    assert.deepEqual(await writes(),[{name:'com.nasaq.desktop',openAtLogin:true}])
    await p.screenshot({path:path.join(out,'ar.png')})
    await btn('English').click()
    await btn('Settings').click()
    await expectSwitch(en,true)
    await p.screenshot({path:path.join(out,'en.png')})
    console.log('PASS Opt-in, strict IPC and Arabic/English switch states')
    await app.evaluate(()=>{globalThis.startupTest.disabled=true})
    await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
    await expectSwitch(en,false)
    assert.equal((await writes()).length,1)
    await control(en).click()
    await expectSwitch(en,true)
    await control(en).click()
    await expectSwitch(en,false)
    assert.deepEqual((await writes()).map(x=>x.openAtLogin),[true,true,false])
    await app.evaluate(()=>{globalThis.startupTest.deny=true})
    await control(en).click()
    await p.getByRole('alert').filter({hasText:'Windows startup'}).waitFor()
    await expectSwitch(en,false)
    await btn('Retry').click()
    await btn('Retry').waitFor({state:'hidden'})
    assert.equal((await writes()).length,4)
    assert.deepEqual(errors,[])
    console.log('PASS Focus refresh, disable, rejected OS change and retry (simulated writes)')
  }finally{await app.close()}
}
test().catch(e=>{console.error(e.stack.slice(0,980));process.exitCode=1})
