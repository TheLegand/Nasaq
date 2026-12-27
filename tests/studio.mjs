import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseCapture,normalize,score,alarmDay,agenda,onRoute,excerpt,textMatches,matchedTerm,overlapping,accentShade,blockMatches,ranker} from '../src/studioModel.ts'
import {dayKey,defaultCalendar} from '../src/calendarModel.ts'
import {newAlarm} from '../src/alarmModel.ts'
import {simpleText} from '../src/studioModel.ts'
test('Quick text-only indexing keeps inline words together and defers rich text to the DOM',()=>{
  assert.equal(simpleText('<h2>أفكار</h2><p>القطا<strong>ر</strong> السريع</p><p>اليابان</p>'),'أفكار القطار السريع اليابان')
  assert.equal(simpleText('x &amp; y'),undefined)
  assert.equal(simpleText('<a href="#note-trip">رحلة</a>'),undefined)
  assert.equal(simpleText('<ul data-type="taskList"></ul>'),undefined)
})

const now=new Date(2026,11,31,22,47,20)
test('English capture parses reminders and keeps mixed-language titles',()=>{
  const a=parseCapture('Remind me tomorrow at 5:30 pm to check my booking','note',now)
  assert.equal(a.title,'check my booking')
  assert.equal(a.kind,'alarm')
  assert.equal(a.time,'17:30')
  assert.equal(a.day,'2027-01-01')
  const b=parseCapture('Event Project review on Thursday at 3 pm','note',now)
  assert.equal(b.kind,'event')
  assert.equal(b.day,'2027-01-07')
  assert.equal(b.time,'15:00')
  assert.equal(b.title,'Project review')
  assert.equal(parseCapture('Task مراجعة الرحلة on Monday','note',now).title,'مراجعة الرحلة')
  assert.equal(parseCapture('Reminder in 20 minutes Board the train','note',now).time,'23:07')
  assert.equal(parseCapture('Remind me tomorrow at 5 pm','note',now,undefined,true).title,'Remind me tomorrow at 5 pm')
})
test('Arabic cross-paragraph search maps one result to separate rich text ranges',()=>{
  const lines=[{text:'الشَّاي',start:4},{text:'',start:17},{text:'محطّة ٢',start:21},{text:'محطة ٢',start:40}]
  const hits=blockMatches(lines,'الشاي محطة')
  assert.deepEqual(hits,[{from:4,to:26,spans:[{from:4,to:4+lines[0].text.length},{from:21,to:26}]}])
  assert.deepEqual(blockMatches(lines,'محطه 2').map(h=>h.from),[21,40])
  assert.deepEqual(blockMatches(lines,'غير متاح'),[])
  assert.deepEqual(blockMatches([],'محطة'),[])
})
test('one reusable normalized search accepts terms across a note title, its body, and its board',()=>{
  const rank=ranker('حجز اليابان ٣')
  assert.ok(rank('حجز الرحله','الساعه 3','رحله اليابان')>0)
  assert.equal(rank('حجز الرحله','الساعه 3','رحله القاهره'),0)
  assert.equal(ranker('حجز')('حجز','عنوان','اليابان'),1000)
})
test('Bright custom controls have a legible shade while the default and dark colors stay unchanged',()=>{
  assert.equal(accentShade('#6356e6'),'#6356e6')
  assert.equal(accentShade('#123456'),'#123456')
  assert.notEqual(accentShade('#FFFFFF'),'#FFFFFF')
  assert.match(accentShade('#ffff00'),/^#[\da-f]{4}00$/)
})
const read=(text,kind='note')=>parseCapture(text,kind,now)
test('Quick capture understands Arabic clock phrases and preserves the title',()=>{
  const a=read('فكّرني بكرة الساعة ٥ ونص مساءً أراجع الحجز')
  assert.equal(a.kind,'alarm')
  assert.equal(a.title,'أراجع الحجز')
  assert.equal(a.day,'2027-01-01')
  assert.equal(a.time,'17:30')
  const b=read('موعد اجتماع الفريق بعد بكرة ١١:٣٠ ص')
  assert.equal(b.kind,'event')
  assert.equal(b.day,'2027-01-02')
  assert.equal(b.time,'11:30')
  assert.equal(b.title,'اجتماع الفريق')
  assert.equal(read('موعد مراجعة بكرة 5م').time,'17:00')
  assert.equal(read('تذكير الدواء الساعة ١٢ صباحًا').time,'00:00')
  assert.equal(read('تذكير بعد ساعة مراجعة').time,'23:47')
  assert.equal(read('تذكير بعد ٩٠ دقيقة راحة').day,'2027-01-01')
  assert.equal(read('تذكير بعد نص ساعة القراءة').time,'23:17')
})
test('Clock-only rolls to tomorrow, explicit dates stay explicit and invalid clocks can be corrected',()=>{
  assert.equal(read('تنبيه 08:00 صحّيني').day,'2027-01-01')
  assert.equal(read('منبه النهاردة 08:00').day,'2026-12-31')
  assert.equal(read('موعد الأحد الساعة ٩ صباحا').day,'2027-01-03')
  assert.equal(read('موعد 2027-01-03 ورشة الرسم').day,'2027-01-03')
  assert.equal(read('موعد ٢٥:٧٠ اختبار').error,'time')
  assert.equal(read('موعد 2027-02-29 تجربة').error,'date')
  assert.equal(read('موعد الساعة ١٣م تجربة').error,'time')
  assert.equal(read('موعد 9:5 عرض').error,'time')
})
test('Egyptian spoken hours, relative durations and explicit day/month/year dates stay editable',()=>{
  assert.equal(read('فكرني بكرة الساعة خمسة و نص مساءً أراجع الحجز').time,'17:30')
  assert.equal(read('فكّرني بعد ساعتين وربع أراجع الدرس').time,'01:02')
  assert.equal(read('موعد يوم ١٦/٤/٢٠٢٧ الساعة تلاتة العصر').day,'2027-04-16')
  assert.equal(read('موعد زيارة بكرة ٥').time,'05:00')
  assert.equal(read('موعد يوم ١٦/٤/٢٠٢٧ ٩ص اليابان').title,'اليابان')
  assert.equal(read('موعد يوم ٣١/٤/٢٠٢٧ سفر').error,'date')
  assert.equal(read('موعد مراجعة ٣/٤ المحتوى').title,'مراجعة ٣/٤ المحتوى')
  assert.equal(read('alarm in 15 minutes Stretch').time,'23:02')
  assert.equal(parseCapture('منبه الصبح 8:00 مراجعة','note',now,'2026-12-31').day,'2027-01-01')
})
test('Notes, numbers and deliberate entry choices do not silently schedule anything',()=>{
  const n=read('أفكار بكرة 5م')
  assert.equal(n.kind,'note')
  assert.equal(n.title,'أفكار بكرة 5م')
  assert.equal(read('ملاحظة موعد اجتماع الساعة ٦').title,'موعد اجتماع الساعة ٦')
  assert.equal(read('مهمة شراء ٣ تذاكر بكرة').title,'شراء ٣ تذاكر')
  assert.equal(read('مهمة شراء ٣ تذاكر بكرة').day,'2027-01-01')
  assert.equal(read('موعد مراجعة فصل 4').title,'مراجعة فصل 4')
  assert.equal(parseCapture('موعد اجتماع بكرة','note',now,undefined,true).title,'موعد اجتماع بكرة')
  assert.equal(parseCapture('تجهيز الورق','task',now,'2027-01-03').day,'2027-01-03')
})
test('Search tolerates vocalization, alef variants, tatweel, Eastern digits and multiple terms',()=>{
  assert.equal(normalize('إِعْــدَاد ١۲'),normalize('اعداد 12'))
  assert.ok(score('رحلة اليابان','تكاليف','اليابان تكاليف')>0)
  assert.ok(score('الميزانية','','الميزانيه')>score('خطة السفر','الميزانية','الميزانيه'))
  assert.equal(score('رحلة اليابان','تكاليف','تكاليف ألمانيا'),0)
})
test('Editor and command palette match the same original Arabic text without moving characters',()=>{
  const raw='🚋  إِعْــدَاد  ١۲، المَدينةُ. المدينة'
  const matches=term=>textMatches(raw,term).map(({from,to})=>raw.slice(from,to))
  assert.deepEqual(matches('اعداد 12'),['إِعْــدَاد  ١۲'])
  assert.deepEqual(matches('المدينه'),['المَدينةُ','المدينة'])
  assert.deepEqual(matches('🚋'),['🚋'])
  assert.deepEqual(matches('  َ '),[])
  assert.equal(matchedTerm('تأكيد الحجز','رحلة الحجز'),'الحجز')
  const long='السَّلامُ '.repeat(100)+'الحَجْز'+' العودة'.repeat(50)
  assert.match(excerpt(long,'الحجز'),/^….*الحَجْز.*…$/)
  assert.equal(excerpt(long,'ألمانيا'),'')
})
test('Agenda respects visibility, repetition, pauses, date boundaries and alarm snooze',()=>{
  const event={id:'event',title:'المذاكرة',calendarId:'study',day:'2026-12-24',endDay:'2026-12-24',start:'18:30',end:'20:00',allDay:false,repeat:'weekly',until:'2027-01-08',noteId:'',description:'',color:''}
  const hidden={...event,id:'hidden',calendarId:'work'}
  const data={...defaultCalendar,events:[event,hidden],calendars:defaultCalendar.calendars.map(c=>({...c,visible:c.id!=='work'}))}
  const alarm={...newAlarm('مراجعة',+now+1800000),armedAt:+now}
  assert.deepEqual(agenda(data,[alarm],dayKey(now)).map(x=>x.id),['event',alarm.id])
  assert.deepEqual(agenda(data,[{...alarm,enabled:false}],'2027-01-07').map(x=>x.id),['event'])
  assert.equal(agenda(data,[alarm],'2027-01-14').length,0)
  assert.equal(alarmDay({...alarm,days:[4]},'2027-01-07'),'23:18')
  assert.equal(alarmDay({...alarm,snoozedUntil:+now+86400000},'2027-01-01'),'22:47')
  assert.equal(alarmDay({...alarm,days:[4]},'2026-12-24'),null)
})
test('Nested appointments flag each collision but adjacent items, alarms and all-day rows remain clear',()=>{
  const row=(time,end,allDay=false)=>({time,event:{start:time,end,allDay}})
  const a=row('08:00','12:00'),b=row('08:30','09:00'),c=row('11:30','12:00')
  const list=[row('','23:59',true),a,b,{time:'09:15',alarm:{}},c,row('12:00','13:00')]
  assert.deepEqual(overlapping(list),new Set([a,b,c]))
})
test('A map walkthrough follows connections, skips removed nodes and visits disconnected material once',()=>{
  const nodes=['leaf','root','b','c','other','gone'].map(id=>({id,data:{kind:'note',title:id,removed:id==='gone'?1:undefined}}))
  const edges=[['root','b'],['root','leaf'],['b','c'],['c','root'],['other','gone']].map(([source,target])=>({source,target}))
  assert.deepEqual(onRoute({nodes,edges}).map(n=>n.id),['root','b','leaf','c','other'])
  assert.equal(onRoute({nodes,edges},'b')[0].id,'b')
  assert.deepEqual(onRoute({nodes:[],edges:[]}),[])
})
