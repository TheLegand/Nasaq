import type { Node, Edge } from '@xyflow/react'
import { defaultCalendar, type CalendarData } from './calendarModel'
import type { Alarm } from './alarmModel'

export const palette = ['#ffffff','#eee9ff','#dff5eb','#fff1cb','#ffe6e9','#dfeeff','#ffebd9','#fce3f9']
export const inks = ['#272c42','#6b5bea','#208665','#e88621','#e95278','#3788ed','#9b53d9','#ffffff']
export const shapes = ['rectangle','ellipse','diamond','triangle','hexagon','star','heart','cloud','arrow','bubble','parallelogram','pentagon'] as const
export type Shape = typeof shapes[number]
export type Card = {
  kind:'note'|'photo'|'shape'|'text'|'drawing'|'plane'
  title:string
  html:string
  color:string
  cover?:string
  icon?:string
  ink?:string
  size?:number
  stroke?:number
  shape?:Shape
  drawing?:string
  box?:string
  frame?:boolean
  rotate?:number
  favorite?:boolean
  journalDay?:string
  locked?:boolean
  removed?:number
  updated:number
}
export type Tile = Node<Card, 'tile'>
export type Wire = Edge<{color:string, dashed?:boolean, arrow?:boolean, line?:'curve'|'smooth'|'line',text?:string},'wire'>
export type Board = {id:string,title:string,icon:string,favorite?:boolean,removed?:number,nodes:Tile[],edges:Wire[],bg:'dots'|'grid'|'plain',paper?:string,journal?:boolean}
export type Space = {version:1, boards:Board[], active:string, calendar:CalendarData, alarms:Alarm[], tray:boolean, accent:string}
export const uid=()=>crypto.randomUUID()
export function tile(id:string,x:number,y:number,width:number,height:number,fields:Partial<Card>):Tile {
  return {id,type:'tile',position:{x,y},width,height,data:{kind:'note',title:'',html:'',color:'#ffffff',updated:Date.now(),...fields}}
}
export function board(title:string,icon:string):Board{
  return {id:uid(),title,icon,nodes:[],edges:[],bg:'dots'}
}

const tasks = ['حجز تذاكر الطيران','تأكيد حجز الفندق','شراء شريحة إنترنت','تجهيز حقيبة السفر']
function trip():Board {
  const nodes = [
    tile('trip',350,146,310,244,{title:'رحلة اليابان',icon:'japan',cover:'./fuji.webp',html:'<p>5 – 16 أبريل 2027</p>'}),
    tile('places',749,15,258,197,{title:'أماكن للزيارة',icon:'pin',color:palette[2],ink:'#1a966e',
      html:'<ul><li><p><strong>طوكيو</strong> – برج سكاي تري</p></li><li><p><a href="#note-kyoto">كيوتو</a> – غابة الخيزران</p></li><li><p><strong>أوساكا</strong> – قلعة أوساكا</p></li><li><p><strong>نارا</strong> – حديقة الغزلان</p></li></ul>'}),
    tile('money',20,20,245,185,{title:'الميزانية',icon:'wallet',color:palette[1],ink:'#7855d6',
      html:'<p>الطيران <strong>$850</strong></p><p>الإقامة <strong>$600</strong></p><p>الأكل والمواصلات <strong>$400</strong></p><hr><p>الإجمالي <strong>$1,850</strong></p>'}),
    tile('kyoto',27,323,236,210,{kind:'photo',title:'شوارع كيوتو',cover:'./kyoto.webp',frame:true,rotate:-5}),
    tile('packing',748,314,259,200,{title:'تجهيزات السفر',icon:'check',color:palette[4],ink:'#df5977',
      html:'<ul data-type="taskList">'+tasks.map((task,i)=>'<li data-type="taskItem" data-checked="'+(i<2)+'"><label><input type="checkbox" '+(i<2?'checked':'')+'><span></span></label><div><p>'+task+'</p></div></li>').join('')+'</ul>'}),
    tile('food',363,463,284,121,{title:'أكلات لازم أجرّبها',icon:'bowl',color:palette[3],ink:'#d38a15',html:'<p>رامن، سوشي، تاكوياكي، وآيس كريم <span style="color:#287d44"><strong>الماتشا</strong></span> في كيوتو!</p>'}),
    tile('plane',381,0,231,103,{kind:'plane',ink:'#7265d9'}),
  ]
  const wires = [['places','r1','l','#68bf9e'],['money','l1','r','#b097f7'],['kyoto','l2','r','#79adf4'],['packing','r2','l','#f793a9'],['food','b','t','#efb24e']]
  const edges:Wire[] = wires.map(([target,sourceHandle,targetHandle,color])=>({id:'to'+target,type:'wire',source:'trip',target,sourceHandle,targetHandle,data:{color}}))
  return {...board('رحلة اليابان','plane'),id:'japan',nodes,edges,favorite:true}
}

export function fresh():Space{
  const goals=board('أهدافي الشخصية','target')
  goals.nodes=[tile('goals',0,0,258,159,{title:'عاداتي اليومية',icon:'star',color:palette[3],html:'<ul><li><p>قراءة عشر صفحات</p></li><li><p>المشي لمدة نصف ساعة</p></li><li><p>كتابة اليوميات</p></li></ul>'})]
  return {version:1, boards:[trip(),goals,board('أفكار المشاريع','idea')],active:'japan',calendar:defaultCalendar,alarms:[],tray:true,accent:'#6356e6'}
}
