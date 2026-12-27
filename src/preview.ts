import {fresh} from './model'
import {dayKey,shiftDay,type CalendarEvent} from './calendarModel'

// Only used by the isolated desktop preview on first launch.
// These are ordinary editable events without reminders. No sound is armed.
export function previewWorkspace(){
  const space=fresh()
  const date=new Date()
  function item(offset:number,title:string,start:string,end:string,calendarId:string,noteId:string):CalendarEvent{
    const day=dayKey(shiftDay(date,offset))
    return {id:crypto.randomUUID(),day,endDay:day,title,start,end,allDay:false,calendarId,
      noteId,repeat:'none',until:'',description:'موعد تجريبي في مساحة المعاينة',color:''}
  }
  space.calendar={...space.calendar,events:[
    item(0,'تحديد مسار الرحلة','09:30','10:15','personal','trip'),
    item(0,'مراجعة ميزانية السفر','13:00','13:30','work','money'),
    item(0,'تجهيز حقيبة السفر','18:00','18:45','study','packing'),
    item(1,'اختيار الأماكن على الخريطة','11:00','11:30','personal','places'),
    item(3,'قائمة المطاعم في كيوتو','17:00','17:20','study','food')
  ]}
  return space
}
