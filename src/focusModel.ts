export type Session={minutes:number,noteId:string,until:number,paused:number,chime:boolean}
export function startSession(minutes:number,noteId:string,now:number,chime:boolean):Session{
  if(!Number.isInteger(minutes)||minutes<1||minutes>180)throw Error('Invalid session duration')
  return {minutes,noteId,until:now+minutes*60000,paused:0,chime}
}
export function validSession(value:unknown):value is Session{
  if(!value||typeof value!=='object')return false
  const s=value as Session
  return Number.isInteger(s.minutes)&&s.minutes>0&&s.minutes<=180&&
    Number.isSafeInteger(s.until)&&s.until>=0&&s.until<253402300800000&&
    Number.isSafeInteger(s.paused)&&s.paused>=0&&s.paused<=s.minutes*60000&&
    !(s.until&&s.paused)&&typeof s.noteId==='string'&&typeof s.chime==='boolean'
}
export const remaining=(s:Session,now:number)=>s.paused||Math.max(0,Math.min(s.minutes*60000,s.until-now))
export const pauseSession=(s:Session,now:number)=>({...s,paused:remaining(s,now),until:0})
export const resumeSession=(s:Session,now:number)=>s.paused?{...s,until:now+s.paused,paused:0}:s
export function clockFace(ms:number){
  const s=Math.max(0,Math.ceil(ms/1000))
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')
}
