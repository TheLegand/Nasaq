import type {Board,Tile} from './model'
export type Pattern='branches'|'grid'
type Box={x:number,y:number,width:number,height:number}
type Point={x:number,y:number}

export const canMove=(n:Tile)=>!n.data.removed&&!n.data.locked&&['note','photo'].includes(n.data.kind)

// Account for rotated photo corners and for the actual, manually resized cards.
export function rectangle(n:Tile):Box{
  const w=n.width!,h=n.height!,angle=(n.data.rotate||0)*Math.PI/180
  const s=Math.abs(Math.sin(angle)),c=Math.abs(Math.cos(angle))
  const width=w*c+h*s,height=h*c+w*s
  return {x:n.position.x+(w-width)/2,y:n.position.y+(h-height)/2,width,height}
}
function bounds(items:Box[]):Box{
  let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity
  for(const r of items){
    x=Math.min(x,r.x);y=Math.min(y,r.y)
    right=Math.max(right,r.x+r.width);bottom=Math.max(bottom,r.y+r.height)
  }
  return {x,y,width:right-x,height:bottom-y}
}

// A single translation preserves the chosen layout. Compute every vertical
// interval that would touch a pinned object, then choose the closest free gap.
function clearObstacles(moving:Box[],fixed:Box[],gap:number){
  const forbidden:[number,number][]=[]
  for(const a of moving)for(const b of fixed){
    if(a.x+a.width+gap<=b.x||a.x>=b.x+b.width+gap)continue
    forbidden.push([b.y-gap-a.y-a.height,b.y+b.height+gap-a.y])
  }
  forbidden.sort(([a],[b])=>a-b)
  let start=Infinity,end=-Infinity
  for(const [low,high] of forbidden){
    if(low>=end){
      if(start<0&&end>0)break
      start=low;end=high
    }else end=Math.max(end,high)
  }
  if(start>=0||end<=0)return 0
  return end<=-start?Math.ceil(end):Math.floor(start)
}

export function arrange(board:Board,pattern:Pattern,onlySelection=false,spacious=false,direction:'rtl'|'ltr'='rtl'){
  const cards=board.nodes.filter(n=>canMove(n)&&(!onlySelection||n.selected))
  const ids=new Set(cards.map(n=>n.id))
  const locked=board.nodes.filter(n=>!n.data.removed&&!ids.has(n.id))
  const byId=new Map(cards.map(n=>[n.id,n]))
  const links=new Map(cards.map(n=>[n.id,new Set<string>()]))
  for(const edge of board.edges){
    if(!ids.has(edge.source)||!ids.has(edge.target)||edge.source===edge.target)continue
    links.get(edge.source)!.add(edge.target);links.get(edge.target)!.add(edge.source)
  }
  const linked=cards.some(n=>links.get(n.id)!.size)
  if(cards.length<2)return {board,count:cards.length,linked}
  const boxes=new Map(cards.map(n=>[n.id,rectangle(n)]))
  const gap=spacious?86:44
  let rowStart=0
  const plan=new Map<string,Point>()
  function placeColumns(groups:Tile[][],grid:boolean){
    const columns=groups.map(items=>{
      let width=0,height=0
      for(const n of items){
        const box=boxes.get(n.id)!
        width=Math.max(width,box.width)
        height+=box.height+gap
      }
      return {items,width,height:height-gap}
    })
    const space=grid?gap:gap+52
    const width=columns.reduce((sum,c)=>sum+c.width+space,-space)
    const heights:number[]=[]
    if(grid)for(const column of columns)column.items.forEach((n,i)=>{
      heights[i]=Math.max(heights[i]||0,boxes.get(n.id)!.height)
    })
    const height=grid?heights.reduce((s,h)=>s+h+gap,-gap):columns.reduce((h,c)=>Math.max(h,c.height),0)
    let x=-width/2
    for(const column of columns){
      let y=rowStart+(grid?0:(height-column.height)/2)
      column.items.forEach((n,i)=>{
        const size=grid?heights[i]:boxes.get(n.id)!.height
        plan.set(n.id,{x:x+column.width/2,y:y+size/2})
        y+=size+gap
      })
      x+=column.width+space
    }
    rowStart+=height+gap*1.6
  }

  if(pattern==='branches'&&linked){
    const degree=(n:Tile)=>links.get(n.id)!.size
    const visited=new Set<string>()
    // Use a stable, high-degree root per component. Alternate right and left
    // branches, then keep descendants on their parent's side of the map.
    for(const root of [...cards].sort((a,b)=>degree(b)-degree(a))){
      if(!degree(root)||visited.has(root.id))continue
      const groups=new Map<number,Tile[]>()
      const queue=[{node:root,level:0}]
      visited.add(root.id)
      let side=1
      for(let i=0;i<queue.length;i++){
        const {node,level}=queue[i]
        if(!groups.has(level))groups.set(level,[])
        groups.get(level)!.push(node)
        for(const id of links.get(node.id)!){
          if(visited.has(id))continue
          visited.add(id)
          queue.push({node:byId.get(id)!,level:level===0?side:level+Math.sign(level)})
          if(level===0)side=-side
        }
      }
      placeColumns([...groups.entries()].sort(([a],[b])=>a-b).map(([,v])=>v),false)
    }
  }
  const loose=cards.filter(n=>!plan.has(n.id))
  if(loose.length){
    const size=Math.ceil(Math.sqrt(loose.length))
    const columns:Tile[][]=Array.from({length:size},()=>[])
    loose.forEach((n,i)=>columns[direction==='rtl'?size-1-i%size:i%size].push(n))
    placeColumns(columns,true)
  }
  const old=bounds([...boxes.values()])
  const at=(n:Tile)=>{
    const center=plan.get(n.id)!,box=boxes.get(n.id)!
    return {x:center.x-box.width/2,y:center.y-box.height/2,width:box.width,height:box.height}
  }
  const future=bounds(cards.map(at))
  const dx=old.x+old.width/2-(future.x+future.width/2)
  const dy=old.y+old.height/2-(future.y+future.height/2)
  const translated=cards.map(n=>{const box=at(n);return {...box,x:box.x+dx,y:box.y+dy}})
  const clear=clearObstacles(translated,locked.map(rectangle),28)
  const nodes=board.nodes.map(n=>{
    const p=plan.get(n.id)
    if(!p)return n
    return {...n,position:{x:Math.round(p.x+dx-n.width!/2),y:Math.round(p.y+dy+clear-n.height!/2)}}
  })
  const edges=board.edges.map(e=>{
    const a=plan.get(e.source),b=plan.get(e.target)
    if(!a||!b||e.source===e.target)return e
    const x=b.x-a.x,y=b.y-a.y
    const vertical=Math.abs(x)<1||(pattern==='grid'&&Math.abs(x)<Math.abs(y)*.65)
    const spread=pattern==='branches'&&Math.abs(y)>60&&links.get(e.source)!.size>=3
    const sourceHandle=vertical?(y>0?'b':'t'):(x>0?'r':'l')+(spread?(y>0?'2':'1'):'')
    const targetHandle=vertical?(y>0?'t':'b'):(x>0?'l':'r')
    return {...e,sourceHandle,targetHandle}
  })
  return {board:{...board,nodes,edges},count:cards.length,linked}
}
