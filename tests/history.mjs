import {test} from 'node:test'
import assert from 'node:assert/strict'
import {snapshot,sameContent,retention,sizeOf,perNote,maximumBytes,maximumEntries} from '../src/historyModel.ts'

test('Snapshots contain editor content, not workspace identity, links or visibility flags',()=>{
  const card={id:'test',journalDay:'2027-01-02',title:'أفكاري',html:'<p>مسودة</p>',color:'#fff1cb',locked:true,removed:12}
  const saved=snapshot(card)
  assert.deepEqual(saved,{title:'أفكاري',html:'<p>مسودة</p>',color:'#fff1cb',cover:undefined})
  assert.equal(sameContent(saved,{...card,title:'مسودة'}),false)
  assert.equal(sameContent(saved,{...card,cover:'./fuji.webp'}),false)
  assert.equal(sameContent(saved,{...card,id:'other',locked:false}),true)
  assert.ok(sizeOf(saved)>0)
})
const items=(n,group='a')=>Array.from({length:n},(_,i)=>({id:group+i,noteId:group,at:i,bytes:1000,reason:'edit'}))
test('History is bounded per note and globally, retaining the most recent eligible entries',()=>{
  const list=[...items(perNote+2),...items(6,'b')]
  const {kept,removed}=retention(list)
  assert.equal(kept.length,perNote+6)
  assert.deepEqual(removed,['a'+perNote,'a'+(perNote+1)])
  const large=items(maximumEntries+12).map(v=>({...v,noteId:v.id}))
  assert.equal(retention(large).kept.length,maximumEntries)
  const [a,b,c]=items(3)
  assert.deepEqual(retention([{...a,bytes:maximumBytes-1000},{...b,bytes:5000},c]).removed,['a1'])
  assert.deepEqual(retention([{...a,bytes:maximumBytes+1}]).kept,[])
})
