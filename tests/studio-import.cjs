const fs=require('node:fs/promises')
const path=require('node:path')
const assert=require('node:assert/strict')
module.exports=async({page,click,note,byId,modal,save,profile})=>{
  const original=JSON.parse(await fs.readFile(path.join(path.dirname(profile),'v1.1-sample.json'),'utf8'))
  async function restore(space){
    const source=page.locator('input[accept=".json"]')
    await source.setInputFiles({name:'legacy-sample.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(space))})
    await click('استبدال البيانات',modal)
    await modal.waitFor({state:'hidden'})
    await save()
    await byId('trip').waitFor({timeout:65000})
  }
  await restore(original)
  await page.reload()
  await byId('trip').waitFor({timeout:70000})
  assert.equal(await byId('packing').locator('input').last().isChecked(),true)
  assert.equal(await page.locator('.react-flow__edge').count(),5)
  assert.equal(await byId('places').locator('a[href="#note-kyoto"]').innerText(),'كيوتو')
  for(const id of ['trip','kyoto']){
    await byId(id).locator('img').first().evaluate(async image=>image.decode())
  }
  await click('يومي')
  assert.equal(await page.getByRole('checkbox',{name:'تجهيز حقيبة السفر'}).isChecked(),true)
  assert.equal(await page.locator('.ns-event').count(),0)
  await click('خريطة الملاحظات')
  console.log('PASS Imported genuine 1.1.0 backup after relaunch: checked state, links, covers, five wires, no injected demo appointments.')
  const perf=[]
  for(const n of [100,1000,5000]){
    const space=structuredClone(original)
    const group={...space.boards[2],id:'sample-archive',title:'مكتبة تجريبية',nodes:[],edges:[]}
    for(let i=0;i<n;i++){
      const target=i===n-1
      group.nodes.push({id:'file-'+i,type:'tile',width:260,height:185,position:{x:(i%12)*310,y:Math.floor(i/12)*240},
        data:{kind:'note',title:'ملاحظات الدرس '+i,color:'#ffffff',updated:1700000000000+i,html:'<h2>أفكار المحاضرة</h2><p>الموضوع الأساسي للدرس هو التخطيط للعام الجديد والتعاون بين أفراد الفريق.</p><p>اقتراح '+i+' ومراجعة النقاط السابقة في الاجتماع.</p>'+(target?'<p>المحطة الخاصة في نهاية الطريق</p>':'')}})
    }
    space.boards.push(group)
    const started=performance.now()
    await restore(space)
    await page.waitForTimeout(400)
    const open=performance.now()
    await page.keyboard.press('Control+k')
    const field=page.getByLabel('البحث في المساحة')
    await field.waitFor()
    const populated=performance.now()
    await field.fill('المحطة الخاصة')
    await page.getByRole('option').filter({hasText:'المحطة الخاصة'}).waitFor()
    const found=performance.now()
    await field.press('Enter')
    await note.locator('.ne-hit-current').waitFor()
    assert.equal(await note.getByLabel('عنوان الملاحظة').inputValue(),'ملاحظات الدرس '+(n-1))
    const opened=performance.now()
    const metrics={additionalNotes:n,restoreMs:Math.round(open-started-400),paletteMs:Math.round(populated-open),searchMs:Math.round(found-populated),openMs:Math.round(opened-found)}
    console.log('PASS',metrics)
    perf.push(metrics)
    await click('إغلاق',note)
  }
  await fs.writeFile(path.join(path.dirname(profile),'measurements.json'),JSON.stringify(perf,null,2))
}
