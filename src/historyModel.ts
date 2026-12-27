import type {Card} from './model'

export type RevisionBody=Pick<Card,'title'|'html'|'color'|'cover'>
export type RevisionInfo={
  id:string, noteId:string, at:number, bytes:number,
  reason:'edit'|'manual'|'restore'
}
export const perNote=12
export const maximumBytes=64*1024*1024
export const maximumEntries=200

// Copy just what the editor can change. A restore must never move a tile or
// bring back a deletion flag, a different ID, or yesterday's wire connections.
export function snapshot(note:RevisionBody):RevisionBody{
  return {title:note.title,html:note.html,color:note.color,cover:note.cover}
}
export function sameContent(a:RevisionBody,b:RevisionBody){
  return a.title===b.title&&a.html===b.html&&a.color===b.color&&a.cover===b.cover
}
export function sizeOf(note:RevisionBody){
  return (note.title.length+note.html.length+note.color.length+(note.cover||'').length)*2+512
}

// Newest-first insertion order is reliable even if the system clock changes.
export function retention(list:RevisionInfo[]){
  const kept:RevisionInfo[]=[],removed:string[]=[]
  const counts=new Map<string,number>()
  let total=0
  for(const entry of list){
    const count=counts.get(entry.noteId)||0
    if(count>=perNote||total+entry.bytes>maximumBytes||kept.length>=maximumEntries){
      removed.push(entry.id)
    }else{
      total+=entry.bytes
      counts.set(entry.noteId,count+1)
      kept.push(entry)
    }
  }
  return {kept,removed}
}
