import {asDate,dayKey,isDay,occurs,shiftDay,timeKey,calendarName,type CalendarData,type CalendarEvent} from './calendarModel.ts'
import {t} from './i18n.ts'
import {alarmAt,type Alarm} from './alarmModel.ts'
import type {Board,Tile} from './model'

export type CaptureKind = 'note'|'task'|'event'|'alarm'

// Controls use white labels. Keep the picked color in storage, adjusting
// only its rendered shade if a very bright custom accent obscures the text.
export function accentShade(hex:string){
  if(!/^#[a-f0-9]{6}$/i.test(hex))return '#6356e6'
  const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
  function linear(c:number){return c<=.04045?c/12.92:((c+.055)/1.055)**2.4}
  for(let percent=100;percent>=0;percent--){
    const color=rgb.map(c=>Math.round(c*percent/100))
    const light=color.reduce((sum,c,i)=>sum+[.2126,.7152,.0722][i]*linear(c/255),0)
    if(1.05/(light+.05)>=4.5)return percent===100?hex:'#'+color.map(c=>c.toString(16).padStart(2,'0')).join('')
  }
  return '#6356e6'
}
export type Capture = {
  kind: CaptureKind
  title: string
  day: string
  time: string
  explicitDay: boolean
  explicitTime: boolean
  error?: 'date'|'time'
}
const fold=(s:string)=>s.toLowerCase().normalize('NFKC')
  .replace(/[\u0640\u064B-\u065F\u0670\u200e\u200f]/gu,'')
  .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه')
  .replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)%16))
export const normalize=(s:string)=>fold(s).trim().replace(/\s+/g,' ')

// Read-only indexing fast path for simple paragraphs. Anything with entities,
// attributes, task boxes or media uses the full sanitized DOM parser instead.
export function simpleText(html:string){
  if(html.includes('&')||html.length>200000)return
  const text=html.replace(/<\/?(?:p|h[1-6]|br|li|ul|ol|blockquote|hr)\s*\/?>/gi,' ')
    .replace(/<\/?(?:strong|b|em|i|u|s|sup|sub|code)>/gi,'')
  if(!text.includes('<'))return text.replace(/\s+/g,' ').trim()
}

// Recover the original UTF-16 offsets even after removing vocalization,
// expanding ligatures or collapsing whitespace. Also used by the editor.
export function textMatches(text:string,term:string,limit=Infinity){
  const ranges:{from:number,to:number}[]=[]
  const needle=normalize(term)
  if(!needle||!normalize(text).includes(needle))return ranges
  const offsets:number[]=[]
  let flat='',pos=0
  for(const character of text){
    const value=fold(character).replace(/\s/g,' ')
    if(value&&!(value===' '&&flat.endsWith(' '))){
      flat+=value
      for(let j=0;j<value.length;j++)offsets.push(pos)
    }
    pos+=character.length
  }
  for(let i=flat.indexOf(needle);i>=0&&ranges.length<limit;i=flat.indexOf(needle,i+needle.length)){
    let end=i+needle.length
    while(end<offsets.length&&offsets[end]===offsets[end-1])end++
    const from=offsets[i],to=offsets[end]??text.length
    if(!ranges.length||ranges[ranges.length-1].to<=from)ranges.push({from,to})
  }
  return ranges
}

// The launcher indexes a sentence spanning list items as space-separated
// text. Keep one hit but decorate the text of each paragraph separately,
// without selecting or formatting checkbox controls or block boundaries.
export function blockMatches(blocks:{text:string,start:number}[],query:string){
  const ranges=textMatches(blocks.map(b=>b.text).join(' '),query)
  let cursor=0,base=0
  return ranges.flatMap(({from,to})=>{
    while(cursor<blocks.length&&base+blocks[cursor].text.length<=from){
      base+=blocks[cursor++].text.length+1
    }
    const spans:{from:number,to:number}[]=[]
    let offset=base
    for(let i=cursor;i<blocks.length&&offset<to;i++){
      const {text,start}=blocks[i]
      const left=Math.max(0,from-offset),right=Math.min(text.length,to-offset)
      if(right>left)spans.push({from:start+left,to:start+right})
      offset+=text.length+1
    }
    return spans.length?[{from:spans[0].from,to:spans[spans.length-1].to,spans}]:[]
  })
}

export function matchedTerm(text:string,query:string){
  const t=normalize(text),q=normalize(query)
  return t.includes(q)?query.trim():q.split(' ').find(w=>t.includes(w))||''
}

export function excerpt(text:string,query:string){
  const word=matchedTerm(text,query)
  if(!word)return ''
  const at=textMatches(text,word,1)[0]?.from||0
  const start=Math.max(0,at-26),end=Math.min(text.length,start+Math.max(95,word.length+45))
  return (start?'…':'')+text.slice(start,end)+(end<text.length?'…':'')
}

// Compile a search once per keystroke. The launcher can reuse normalized
// card text across keystrokes without parsing the HTML again.
export function ranker(query:string) {
  const q=normalize(query)
  const terms=q.split(' ')
  return function rank(t:string,b:string,board=''){
    if(!q)return 1
    if(t===q)return 1000
    if(t.startsWith(q))return 850
    if(t.includes(q))return 700
    let hits=0
    for(const word of terms){
      if(t.includes(word))hits++
      else if(!b.includes(word)&&!board.includes(word))return 0
    }
    return 100+Math.round(300*hits/terms.length)+(b.includes(q)||board.includes(q)?60:0)
  }
}
export function score(title:string,body:string,query:string) {
  return ranker(query)(normalize(title),normalize(body))
}

const commands = new Map<string,CaptureKind>([
  ['مهمه','task'],['انجز','task'],['task','task'],
  ['ملاحظه','note'],['فكره','note'],['note','note'],
  ['موعد','event'],['حدث','event'],['event','event'],['reminder','alarm'],
  ['فكرني','alarm'],['ذكرني','alarm'],['تذكير','alarm'],['نبهني','alarm'],['تنبيه','alarm'],['منبه','alarm'],['alarm','alarm']
])
const weekdays=['الاحد','الاثنين','الثلاثاء','الاربعاء','الخميس','الجمعه','السبت']
const weekNames=['sunday','monday','tuesday','wednesday','thursday','friday','saturday']
const pm=/^(?:م|مساء|مسا|مساءا|بالليل|بليل|العصر|عصرا|ظهر|الظهر|ظهرا|pm)$/
const am=/^(?:ص|صباح|الصبح|صباحا|am)$/
const numbers=new Map<string,number>([
  ['واحد',1],['واحده',1],['اتنين',2],['اثنين',2],['تلاته',3],['ثلاثه',3],['اربعه',4],['خمسه',5],
  ['سته',6],['سبعه',7],['تمانيه',8],['ثمانيه',8],['تسعه',9],['عشره',10],['حداشر',11],['اتناشر',12],
])
const clockKey=(d:Date)=>timeKey(d.getHours()*60+d.getMinutes())

// Parsing is a preview, never a side effect. Only explicitly timed actions consume a clock.
// Keep the user's original spelling and numerals in every unconsumed part of the title.
export function parseCapture(text:string,fallback:CaptureKind,now:Date,selectedDay?:string,lockKind=false):Capture {
  const raw=text.trim().split(/\s+/)
  const words=raw.map(w=>normalize(w).replace(/^[،,]+|[،,:.]+$/g,''))
  const remind=words[0]==='remind'&&words[1]==='me'
  const implied=lockKind?undefined:remind?'alarm':commands.get(words[0])
  const kind=implied??fallback
  const today=dayKey(now)
  const result:Capture={kind,title:text.trim(),day:selectedDay||today,time:'09:00',explicitDay:false,explicitTime:false}
  if(kind==='note'){
    if(implied)result.title=text.trim().replace(/^\S+\s*/,'')
    return result
  }
  const used=new Set<number>()
  function take(at:number,length=1){for(let i=at;i<at+length;i++)used.add(i)}
  if(implied)take(0,remind?2:1)
  const timed=kind==='event'||kind==='alarm'
  let relative=false
  for(let i=0;i<words.length;i++){
    if(used.has(i))continue
    const word=words[i], next=words[i+1]||'', third=words[i+2]||''
    let delta:number|undefined, width=1
    if(['النهارده','النهاردا','اليوم','نهارده','نهاردا','today'].includes(word))delta=0
    else if(['بكره','بكرا','غدا','غد','tomorrow'].includes(word))delta=1
    else if(word==='بعد'&&['بكره','بكرا','غدا','غد'].includes(next)){delta=2;width=2}
    else if(/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(word)||/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(word)){
      const parts=word.split(/[-/]/)
      if(parts[2].length===4)parts.reverse()
      const date=parts.map(v=>v.padStart(2,'0')).join('-')
      if(result.explicitDay||!isDay(date))result.error='date'
      else {result.day=date;result.explicitDay=true;take(i);if(words[i-1]==='يوم'||words[i-1]==='on')take(i-1)}
      continue
    }else if(weekdays.includes(word)||weekNames.includes(word)){
      delta=(Math.max(weekdays.indexOf(word),weekNames.indexOf(word))-now.getDay()+7)%7||7
      if(words[i-1]==='next')take(i-1)
      if(['القادم','القادمه','الجاي','الجايه'].includes(next))width++
    }
    if(delta!==undefined){
      if(result.explicitDay)result.error='date'
      else{
        result.day=dayKey(shiftDay(now,delta));result.explicitDay=true
        take(i,width)
        if(words[i-2]==='on'&&words[i-1]==='next')take(i-2)
        if(words[i-1]==='يوم'||words[i-1]==='on')take(i-1)
      }
      continue
    }
    if(!timed)continue
    if(word==='بعد'||word==='in'){
      let mins=0, count=3
      if(['ساعه','ساعتين'].includes(next)){mins=next==='ساعه'?60:120;count=2}
      else if(next==='دقيقه'||next==='دقيقتين'){mins=next==='دقيقه'?1:2;count=2}
      else if(['نص','نصف','ربع'].includes(next)&&third==='ساعه')mins=next==='ربع'?15:30
      else if(/^\d+$/.test(next)&&/^(?:د|دقيقه|دقائق|دقايق|ساعه|ساعات|min|minutes?|hours?)$/.test(third)){
        mins=Number(next)*(/^(?:س|hour)/.test(third)?60:1)
        if(!mins||mins>525600){result.error='time';continue}
      }
      if(mins){
        if(mins>=60&&['ونص','ونصف','وربع'].includes(words[i+count])){
          mins+=words[i+count]==='وربع'?15:30
          count++
        }
        if(result.explicitDay||result.explicitTime){result.error='time';continue}
        const then=new Date(now.getTime()+mins*60000)
        result.day=dayKey(then);result.time=clockKey(then)
        result.explicitDay=true;result.explicitTime=true;relative=true;take(i,count);continue
      }
    }
    const hourWord=['الساعه','ساعه','at'].includes(words[i-1])
    const numeric=numbers.has(word)?String(numbers.get(word)):word
    const match=/^(\d{1,2})(?::(\d{1,2}))?(ص|م|am|pm)?$/.exec(numeric)
    if(!match)continue
    const extra=next==='و'?next+third:next
    const plus=['ونص','ونصف','وربع'].includes(extra)
    const followsDate=result.explicitDay&&used.has(i-1)&&!result.explicitTime&&!next
    if(!followsDate&&!hourWord&&!match[2]&&!match[3]&&!am.test(next)&&!pm.test(next)&&!plus)continue
    if(result.explicitTime){result.error='time';continue}
    let hour=Number(match[1]),min=Number(match[2]||0)
    if((match[2]&&match[2].length!==2)||hour>23||min>59){result.error='time';continue}
    let end=i
    if(plus){
      if(match[2]){result.error='time';continue}
      min=extra==='وربع'?15:30;end+=next==='و'?2:1
    }
    const suffix=match[3]||words[end+1]||''
    if(am.test(suffix)||pm.test(suffix)){
      if(hour<1||hour>12){result.error='time';continue}
      hour=hour%12+(pm.test(suffix)?12:0)
      if(!match[3])end++
    }
    if(hourWord)take(i-1)
    take(i,end-i+1)
    result.time=timeKey(hour*60+min)
    result.explicitTime=true
  }
  if(timed){
    if(!result.explicitTime&&result.day===today&&!result.explicitDay){
      const then=new Date(now)
      then.setSeconds(0,0)
      then.setMinutes(kind==='alarm'?now.getMinutes()+6:Math.floor(now.getMinutes()/30)*30+30)
      result.day=dayKey(then);result.time=clockKey(then)
    }else if(!relative&&(!selectedDay||selectedDay===today)&&!result.explicitDay&&result.time<=clockKey(now)){
      result.day=dayKey(shiftDay(now,1))
    }
    const wall=new Date(result.day+'T'+result.time+':00')
    if(dayKey(wall)!==result.day||clockKey(wall)!==result.time)result.error='time'
  }
  result.title=raw.filter((_,i)=>!used.has(i)).join(' ').replace(/^[،,:\s]+|[،,\s]+$/g,'')
  if(implied&&remind)result.title=result.title.replace(/^to\s+/i,'')
  return result
}

export function alarmDay(alarm:Alarm,day:string): string|null {
  if(!alarm.enabled)return null
  const at=new Date(alarmAt(alarm))
  const first=dayKey(at)
  if(first===day)return clockKey(at)
  if(alarm.days.length&&day>first&&day>=alarm.date&&alarm.days.includes(asDate(day).getDay()))return alarm.time
  return null
}

export type Entry={id:string,title:string,time:string,color:string,label:string,noteId:string,event?:CalendarEvent,alarm?:Alarm}
// Entries are ordered by start time. The furthest ending interval contains
// any later start that conflicts with a previous one, even for nested events.
export function overlapping(entries:Entry[]){
  const conflicts=new Set<Entry>()
  let furthest:Entry|undefined
  for(const row of entries){
    if(!row.event||row.event.allDay)continue
    const end=furthest?.event?.end
    if(furthest&&end&&row.time<end){conflicts.add(row);conflicts.add(furthest)}
    if(!end||end<row.event.end)furthest=row
  }
  return conflicts
}
export function agenda(calendar:CalendarData,alarms:Alarm[],day:string):Entry[]{
  const date=asDate(day)
  const visible=new Map(calendar.calendars.filter(c=>c.visible).map(c=>[c.id,c]))
  const result:Entry[]=[]
  for(const event of calendar.events){
    const c=visible.get(event.calendarId)
    if(c&&occurs(event,date))result.push({id:event.id,title:event.title,time:event.allDay?'':event.start,color:event.color||c.color,label:calendarName(c),noteId:event.noteId,event})
  }
  for(const alarm of alarms){
    const time=alarmDay(alarm,day)
    if(time)result.push({id:alarm.id,title:alarm.title,time,color:'#cc6b31',label:t('منبّه','Alarm'),noteId:alarm.noteId||'',alarm})
  }
  return result.sort((a,b)=>a.time.localeCompare(b.time))
}

// Breadth-first, in the order the wires were created. Isolated notes still get a slide.
export function onRoute(board:Board,start?:string):Tile[]{
  const nodes=board.nodes.filter(n=>!n.data.removed&&['note','photo'].includes(n.data.kind))
  const byId=new Map(nodes.map(n=>[n.id,n]))
  const links=new Map(nodes.map(n=>[n.id,[] as string[]]))
  for(const e of board.edges){
    if(!byId.has(e.source)||!byId.has(e.target))continue
    links.get(e.source)!.push(e.target)
    links.get(e.target)!.push(e.source)
  }
  const result:Tile[]=[],visited=new Set<string>()
  function visit(id:string){
    if(!visited.has(id)&&byId.has(id)){visited.add(id);result.push(byId.get(id)!)}
  }
  let index=0
  function walk(id:string){
    visit(id)
    while(index<result.length)for(const next of links.get(result[index++].id)!)visit(next)
  }
  if(start)walk(start)
  for(const n of [...nodes].sort((a,b)=>links.get(b.id)!.length-links.get(a.id)!.length))walk(n.id)
  return result
}
