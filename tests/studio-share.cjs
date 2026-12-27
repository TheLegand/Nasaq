const path=require('node:path')
const fs=require('node:fs/promises')
const assert=require('node:assert/strict')
module.exports=async({page,app,profile,shot,click,btn,modal})=>{
  const deck=path.join(profile,'trip-preview.html')
  await click('جولة الخريطة')
  await click('تصدير الجولة')
  await modal.locator('.ns-export').waitFor()
  const boxes=modal.getByRole('checkbox')
  assert.equal(await boxes.count(),6)
  await click('إلغاء التحديد',modal)
  assert.equal(await btn('حفظ العرض',modal).isEnabled(),false)
  await click('تحديد الكل',modal)
  await modal.getByRole('checkbox',{name:'الميزانية'}).uncheck()
  await modal.getByRole('checkbox',{name:'تجهيزات السفر'}).uncheck()
  const title='ربيع في اليابان'
  await modal.getByLabel('عنوان العرض').fill(title)
  await shot('export')
  await app.evaluate(({session},dest)=>{
    global.testDeckState='pending'
    session.defaultSession.once('will-download',(_,item)=>{
      item.setSavePath(dest)
      item.once('done',(_,state)=>{global.testDeckState=state})
    })
  },deck)
  await click('حفظ العرض',modal)
  await page.locator('.ns-export').waitFor({state:'hidden'})
  for(let i=0;i<180;i++){
    const status=await app.evaluate(()=>global.testDeckState)
    if(status!=='pending'){assert.equal(status,'completed');break}
    await page.waitForTimeout(180)
  }
  const html=await fs.readFile(deck,'utf8')
  assert.equal((html.match(/<section /g)||[]).length,4)
  assert.match(html,/data:image\/webp;base64,/)
  assert.doesNotMatch(html,/<script|#note-|\$850|الميزانية|تجهيزات السفر|ضبط منبّه|تحديد مسار الرحلة|src="\.\//i)
  assert.match(html,/default-src 'none'/)
  const inspected=app.waitForEvent('window',{timeout:50000})
  await app.evaluate(({BrowserWindow},file)=>{
    const w=new BrowserWindow({show:false,width:1180,height:780,useContentSize:true,webPreferences:{
      sandbox:true,nodeIntegration:false,contextIsolation:true,partition:'offline-test',backgroundThrottling:false
    }})
    global.readOnlyDeck=w
    w.webContents.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_,cb)=>cb({cancel:true}))
    return w.loadFile(file)
  },deck)
  const reader=await inspected
  async function capture(name){
    await reader.evaluate(()=>document.fonts.ready)
    await reader.waitForTimeout(360)
    const png=await app.evaluate(async()=>{
      const image=await global.readOnlyDeck.webContents.capturePage()
      if(image.isEmpty())throw Error('Empty preview')
      return image.toPNG().toString('base64')
    })
    await fs.writeFile(path.join(path.dirname(profile),name+'.png'),Buffer.from(png,'base64'))
  }
  try{
    await reader.locator('article:visible').waitFor()
    assert.equal(await reader.title(),title)
    assert.equal(await reader.locator('article:visible').count(),1)
    assert.equal(await reader.locator('article:visible h1').innerText(),'رحلة اليابان')
    assert.equal(await reader.evaluate(async()=>{
      await Promise.all(Array.from(document.images,img=>img.decode()))
      return Array.from(document.images).every(img=>img.complete&&img.naturalWidth>20)&&
        Array.from(document.links).every(a=>/^#page-\d+$/.test(a.getAttribute('href')))
    }),true)
    await capture('offline')
    await reader.getByRole('link',{name:'التالي',exact:true}).click()
    assert.equal(await reader.locator('article:visible h1').innerText(),'أماكن للزيارة')
    await reader.locator('article:visible a').filter({hasText:'كيوتو'}).click()
    assert.equal(await reader.locator('article:visible h1').innerText(),'شوارع كيوتو')
    await reader.emulateMedia({media:'print'})
    assert.equal(await reader.locator('article:visible').count(),4)
    await reader.emulateMedia({media:'screen'})
    await app.evaluate(()=>global.readOnlyDeck.setContentSize(390,740))
    await reader.waitForFunction(()=>innerWidth===390)
    assert.equal(await reader.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true)
    await capture('offline-mobile')
    await fs.copyFile(deck,path.join(path.dirname(profile),'spring-in-japan.html'))
    console.log('PASS Standalone offline deck, embedded images, local navigation, omitted private cards, narrow layout and print')
  }finally{
    await app.evaluate(()=>{global.readOnlyDeck.destroy();delete global.readOnlyDeck})
  }
  await click('إنهاء الجولة')
}
