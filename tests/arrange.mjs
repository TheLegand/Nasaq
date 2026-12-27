import {test} from 'node:test'
import assert from 'node:assert/strict'
import {arrange,rectangle} from '../src/arrange.ts'
function tile(id,patch={}){
  return {id,width:186+id*9,height:144+(id%7)*17,position:{x:0,y:0},data:{kind:id%3?'photo':'note',rotate:id%3?-5:0,...patch}}
}
function forest(count){
  const nodes=Array.from({length:count},(_,i)=>tile(i))
  const edges=[]
  for(let i=1;i<count-2;i++){
    if(i%17===0)continue
    edges.push({id:'line-'+i,source:Math.floor((i-1)/4),target:i,data:{text:'صلة',color:'#215955'}})
    if(i%4===0)edges.push({id:'back-'+i,source:i,target:0})
  }
  nodes.push(tile(count,{locked:true}),tile(count+1,{kind:'drawing'}),tile(count+2,{removed:1}))
  return {nodes,edges}
}
const intersects=(l,r)=>l.x<r.x+r.width&&l.x+l.width>r.x&&l.y<r.y+r.height&&l.y+l.height>r.y
for(const mode of ['grid','branches']){
  test(mode+' avoids overlapping rotated cards, handles cycles and leaves locked, removed and decorative elements untouched',()=>{
    const board=forest(75)
    const copy=structuredClone(board)
    const {board:preview,count,linked}=arrange(board,mode)
    assert.equal(count,75)
    assert.equal(linked,true)
    assert.deepEqual(board,copy)
    assert.deepEqual(preview.nodes.slice(-3),board.nodes.slice(-3))
    assert.deepEqual(preview.nodes.map(n=>n.data),board.nodes.map(n=>n.data))
    assert.deepEqual(preview.edges.map(e=>[e.id,e.source,e.target,e.data]),board.edges.map(e=>[e.id,e.source,e.target,e.data]))
    const visible=preview.nodes.filter(n=>!n.data.removed).map(rectangle)
    for(let i=0;i<count;i++)for(let j=i+1;j<visible.length;j++){
      assert.equal(intersects(visible[i],visible[j]),false,'collision '+i+' and '+j)
    }
  })
  test(mode+' makes a stable plan for selected notes only, even when surrounded by fixed items',()=>{
    const original=forest(13)
    original.nodes.forEach((n,i)=>{n.position={x:i*86,y:i%3*152};n.selected=i%2===0})
    const result=arrange(original,mode,true,true)
    assert.equal(result.count,7)
    assert.equal(result.board.nodes[3],original.nodes[3])
    assert.equal(result.board.nodes[12].selected,true)
    const stable=arrange(result.board,mode,true,true)
    result.board.nodes.forEach((n,i)=>{
      const next=stable.board.nodes[i]
      assert.ok(Math.abs(n.position.x-next.position.x)<=1&&Math.abs(n.position.y-next.position.y)<=1)
    })
  })
}
test('A single card does not move. Unlinked boards use a right-to-left grid.',()=>{
  const one=forest(1)
  assert.equal(arrange(one,'grid').board,one)
  const map=forest(3)
  const plan=arrange(map,'branches')
  assert.equal(plan.linked,false)
  assert.ok(plan.board.nodes[0].position.x>plan.board.nodes[1].position.x)
})
