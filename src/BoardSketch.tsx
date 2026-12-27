import {t} from './i18n.ts'
import {useMemo} from 'react'
import type {Board,Tile} from './model'
import {PlaneArt,ShapeArt} from './Tiles'

type Props={board:Board,active?:string,move?:(id:string)=>void,notesOnly?:boolean}
const w=(node:Tile)=>node.width||220
const h=(node:Tile)=>node.height||140
const cx=(node:Tile)=>node.position.x+w(node)/2
const cy=(node:Tile)=>node.position.y+h(node)/2

// A read-only sketch should not create another flow editor or duplicate its interactions.
// The adjacent list provides the keyboard and screen-reader equivalent of this view.
export function BoardSketch({board,active,move,notesOnly}:Props){
  const diagram=useMemo(()=>{
    const nodes=board.nodes.filter(n=>!n.data.removed&&(!notesOnly||['note','photo'].includes(n.data.kind)))
    const lookup=new Map(nodes.map(n=>[n.id,n]))
    if(!nodes.length)return
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity
    for(const n of nodes){
      left=Math.min(left,n.position.x)
      top=Math.min(top,n.position.y)
      right=Math.max(right,n.position.x+w(n))
      bottom=Math.max(bottom,n.position.y+h(n))
    }
    const pad=Math.max(16,Math.max(right-left,bottom-top)*.065)
    const viewBox=[left-pad,top-pad,right-left+2*pad,bottom-top+2*pad].join(' ')
    const lines=board.edges.map(e=>{
      const a=lookup.get(e.source),b=lookup.get(e.target)
      if(!a||!b)return null
      const x=cx(a),y=cy(a),xx=cx(b),yy=cy(b)
      const mid=(x+xx)/2
      return <path key={e.id} stroke={e.data?.color||'#b4acdd'} fill="none" strokeWidth={1.7}
        vectorEffect="non-scaling-stroke" strokeDasharray={e.data?.dashed?'4 4':undefined}
        d={e.data?.line==='line'?'M'+x+' '+y+'L'+xx+' '+yy:'M'+x+' '+y+'C'+[mid,y,mid,yy,xx,yy].join(' ')}/>
    })
    return {nodes,viewBox,lines}
  },[board,notesOnly])
  if(!diagram)return null
  return <svg className="ns-sketch" viewBox={diagram.viewBox} aria-hidden="true" focusable="false">
    {diagram.lines}
    {diagram.nodes.map(n=>{
      const {data:d,position:{x,y}}=n
      const width=w(n),height=h(n),r=Math.min(width,height)*.09
      if(!['note','photo'].includes(d.kind)){
        const ink=d.ink||'#7666d2'
        return <svg key={n.id} x={x} y={y} width={width} height={height} overflow="visible">
          {d.kind==='plane'?<PlaneArt ink={ink}/>:d.kind==='shape'?<ShapeArt shape={d.shape||'rectangle'} fill={d.color} stroke={ink} w={d.stroke||3}/>:
            d.kind==='drawing'?<svg width="100%" height="100%" viewBox={d.box} preserveAspectRatio="none"><polyline stroke={ink} strokeWidth={d.stroke||3} fill="none" points={d.drawing}/></svg>:
            <rect x="12%" y="35%" width="76%" height="20%" rx="4" fill={ink}/>}
        </svg>
      }
      const coverHeight=d.kind==='photo'?height*.84:height*.60
      const lit=active===n.id
      return <g key={n.id} data-tile={n.id} className={lit?'ns-lit':''}
        transform={'translate('+x+' '+y+') rotate('+(d.rotate||0)+' '+width/2+' '+height/2+')'}
        onClick={move?()=>move(n.id):undefined} style={{cursor:move?'pointer':undefined}}>
        <title>{d.title||t('بدون عنوان','Untitled')}</title>
        <rect width={width} height={height} rx={r} fill={d.color} stroke={lit?'#6656ec':'#29224c30'}
          strokeWidth={lit?2.8:1} vectorEffect="non-scaling-stroke"/>
        <g pointerEvents="none">
          {d.cover?<image href={d.cover} x={width*.044} y={height*.05} width={width*.912} height={coverHeight} preserveAspectRatio="xMidYMid slice"/>:
            <>
              <rect x={width*.29} y={height*.21} width={width*.58} height={height*.097} rx={r*.38} fill={d.ink||'#393451'} opacity={.78}/>
              <rect x={width*.14} y={height*.47} width={width*.73} height={height*.06} rx={r*.31} fill="#36394a" opacity={.31}/>
            </>}
          {d.kind!=='photo'&&<rect x={width*.39} y={height*(d.cover ? .78:.68)} width={width*.48}
            height={height*.062} rx={r*.31} fill="#36394a" opacity={d.cover ? .54:.31}/>}
        </g>
      </g>
    })}
  </svg>
}
