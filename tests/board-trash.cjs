// Verify that deleting the final map does not silently invent a replacement.
// Every launch gets its own data directory, even against the installed build.
const { _electron: electron } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const path = require('node:path')
const version = require('../package.json').version
const exe = path.resolve(process.argv[2] || 'release/Nasaq-' + version + '/Nasaq.exe')
const out = path.resolve('output/board-trash')

async function test() {
  await fs.mkdir(out, {recursive:true})
  const profile = await fs.mkdtemp(path.join(out, 'profile-'))
  const app = await electron.launch({
    executablePath:exe, timeout:120000,
    args:['--user-data-dir=' + profile, '--mute-audio', '--disable-gpu', '--disable-features=CalculateNativeWinOcclusion']
  })
  try {
    assert.equal(await app.evaluate(({app}) => app.getPath('userData')), profile)
    const page = await app.firstWindow({timeout:80000})
    page.setDefaultTimeout(16000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const button = (name,root=page) => root.getByRole('button', {name,exact:true})
    const dialog = page.locator('dialog[open]').last()
    const nav = page.locator('.sidebar')
    const sidebar = nav.locator('.map-item .side-item')
    const title = page.locator('main .board-title')
    const canvas = page.locator('main .react-flow')
    const hero = page.locator('.react-flow__node[data-id="trip"]')
    const save = () => page.locator('.save-mark.ok').waitFor({state:'attached'})
    const trip = 'خريطتي'
    const goals = 'أهدافي الشخصية'
    const ideas = 'أفكار المشاريع'
    const create = page.locator('main').getByRole('button', {name:/خريطة جديدة/}).last()

    async function remove(name) {
      await button('تعديل ' + name).click()
      await button('حذف الخريطة',dialog).click()
      await button('نقل إلى السلة',dialog).click()
      await dialog.waitFor({state:'hidden'})
      await save()
    }
    async function checkTrash(names) {
      await button('سلة المحذوفات',nav).click()
      await page.locator('.library .board-row').first().waitFor()
      const rows = page.locator('.library .board-row')
      assert.equal(await rows.count(),names.length)
      for (const name of names) assert.equal(await button(name,rows).count(),1)
      assert.equal(await page.locator('.library-item').count(),0,'Deleted cards must stay inside their removed map')
    }
    async function checkEmpty(stage) {
      await save()
      const actual = {
        sidebar:await sidebar.allInnerTexts(),
        active:await title.allInnerTexts(),
        canvas:await canvas.isVisible(),
        emptyState:await page.getByRole('heading',{name:'لا توجد خرائط حاليًا'}).isVisible(),
        newMap:await create.isVisible()
      }
      console.log(stage,JSON.stringify(actual))
      if (actual.sidebar.length || actual.active.length || actual.canvas || !actual.emptyState || !actual.newMap) {
        errors.push(stage + ' should show an empty workspace and New map, got ' + JSON.stringify(actual))
      }
    }
    async function checkRestored() {
      await hero.waitFor()
      assert.deepEqual(await sidebar.allInnerTexts(),[trip])
      assert.equal(await title.innerText(),trip)
      assert.equal(await page.locator('.react-flow__node').count(),7)
      await page.locator('.react-flow__edge').first().waitFor()
      assert.equal(await page.locator('.react-flow__edge').count(),5)
      assert.equal(await hero.locator('.note-head b').innerText(),'رحلة اليابان')
      assert.equal(await page.locator('[data-id="packing"] input').last().isChecked(),true)
      await hero.locator('img').first().evaluate(image => image.decode())
    }

    await hero.waitFor({timeout:55000})
    await page.evaluate(() => localStorage.setItem('nasaq-check','off'))
    await page.locator('[data-id="packing"] input').last().check()
    await save()
    // The old fallback used this exact name, making a new, blank map look like the deleted one.
    await button('تعديل رحلة اليابان').click()
    await dialog.locator('input[type=text]').fill(trip)
    await button('حفظ',dialog).click()
    await save()
    await remove(ideas)
    assert.deepEqual(await sidebar.allInnerTexts(),[trip,goals])
    await button(goals, page.locator('.map-item')).click()
    await page.locator('[data-id="goals"]').first().waitFor()
    await remove(goals)
    await checkRestored()
    await remove(trip)
    await checkEmpty('After final deletion')
    await checkTrash([trip,goals,ideas])
    console.log('PASS Each removed map appears in Trash exactly once')
    await button('خريطة الملاحظات',nav).click()
    await page.reload()
    await checkEmpty('After reload')
    await page.screenshot({path:path.join(out,'empty.png')})
    if (await create.isVisible()) {
      await create.click()
      await dialog.locator('input[type=text]').waitFor()
      await page.keyboard.press('Escape')
      await dialog.waitFor({state:'hidden'})
      await checkEmpty('After cancelling New map')
    }
    await checkTrash([trip,goals,ideas])
    console.log('PASS Trash entries survive reload')
    assert.deepEqual(errors,[])
    const archive=path.join(profile,'trash-only.json')
    await app.evaluate(({session},file)=>{
      global.trashBackup='pending'
      session.defaultSession.once('will-download',(_,item)=>{
        item.setSavePath(file)
        item.once('done',(_,state)=>{global.trashBackup=state})
      })
    },archive)
    await button('المزيد').click()
    await button('نسخة احتياطية').click()
    for(let i=0;i<100;i++){
      if(await app.evaluate(()=>global.trashBackup!=='pending'))break
      await page.waitForTimeout(150)
    }
    assert.equal(await app.evaluate(()=>global.trashBackup),'completed')
    const backup=JSON.parse(await fs.readFile(archive,'utf8'))
    assert.equal(backup.active,'')
    assert.equal(backup.boards.length,3)
    assert.ok(backup.boards.every(b=>b.removed>0))
    const row = page.locator('.board-row').filter({has:button(trip)})
    await button('استعادة الخريطة',row).click()
    await save()
    await checkTrash([goals,ideas])
    await button(trip,page.locator('.map-item')).click()
    await checkRestored()
    await save()
    await page.reload()
    await checkRestored()
    await checkTrash([goals,ideas])
    assert.deepEqual(errors,[])
    console.log('PASS Empty maps, create/cancel, restore exactly once, checklist, wires and images after reload')
    await page.locator('input[accept=".json"]').setInputFiles(archive)
    await button('استبدال البيانات',dialog).click()
    await dialog.waitFor({state:'hidden'})
    await page.reload()
    await checkEmpty('After importing a backup with every map in Trash')
    await checkTrash([trip,goals,ideas])
    for(const name of [trip,goals,ideas]){
      await button('حذف نهائي', page.locator('.board-row').filter({has:button(name)})).click()
      await button('حذف نهائي', dialog).click()
      await dialog.waitFor({state:'hidden'})
      await save()
    }
    await page.reload()
    await checkEmpty('After permanently clearing all maps')
    await page.keyboard.press('Control+j')
    await page.getByLabel('نص الإضافة السريعة').fill('ملاحظة بعد مسح السلة')
    await button('حفظ الملاحظة',dialog).click()
    await save()
    await page.reload()
    await page.locator('.note-head b').filter({hasText:/^بعد مسح السلة$/}).waitFor()
    assert.equal(await sidebar.count(),1)
    assert.deepEqual(errors,[])
    console.log('PASS Empty workspace backup roundtrip, permanent removal and creating a first note by Quick capture')
  } finally {
    await app.close()
  }
}
test().catch(error => {console.error(String(error.stack || error).slice(0,1400));process.exitCode=1})
