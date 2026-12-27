import {t} from './i18n.ts'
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

const tasks = [t('حجز تذاكر الطيران','Book flights'),t('تأكيد حجز الفندق','Confirm hotel booking'),t('شراء شريحة إنترنت','Buy a data SIM'),t('تجهيز حقيبة السفر','Pack my suitcase')]
function trip():Board {
  const nodes = [
    tile('trip',350,146,310,244,{title:t('رحلة اليابان','Trip to Japan'),icon:'japan',cover:'./fuji.webp',html:t('<p>5 – 16 أبريل 2027</p>','<p>April 5–16, 2027</p>')}),
    tile('places',749,15,258,197,{title:t('أماكن للزيارة','Places to visit'),icon:'pin',color:palette[2],ink:'#1a966e',
      html:t('<ul><li><p><strong>طوكيو</strong> – برج سكاي تري</p></li><li><p><a href="#note-kyoto">كيوتو</a> – غابة الخيزران</p></li><li><p><strong>أوساكا</strong> – قلعة أوساكا</p></li><li><p><strong>نارا</strong> – حديقة الغزلان</p></li></ul>','<ul><li><p><strong>Tokyo</strong> – Skytree</p></li><li><p><a href="#note-kyoto">Kyoto</a> – Bamboo grove</p></li><li><p><strong>Osaka</strong> – Osaka Castle</p></li><li><p><strong>Nara</strong> – Deer park</p></li></ul>')}),
    tile('money',20,20,245,185,{title:t('الميزانية','Budget'),icon:'wallet',color:palette[1],ink:'#7855d6',
      html:t('<p>الطيران <strong>$850</strong></p><p>الإقامة <strong>$600</strong></p><p>الأكل والمواصلات <strong>$400</strong></p><hr><p>الإجمالي <strong>$1,850</strong></p>','<p>Flights <strong>$850</strong></p><p>Hotels <strong>$600</strong></p><p>Food and travel <strong>$400</strong></p><hr><p>Total <strong>$1,850</strong></p>')}),
    tile('kyoto',27,323,236,210,{kind:'photo',title:t('شوارع كيوتو','Streets of Kyoto'),cover:'./kyoto.webp',frame:true,rotate:-5}),
    tile('packing',748,314,259,200,{title:t('تجهيزات السفر','Travel checklist'),icon:'check',color:palette[4],ink:'#df5977',
      html:'<ul data-type="taskList">'+tasks.map((task,i)=>'<li data-type="taskItem" data-checked="'+(i<2)+'"><label><input type="checkbox" '+(i<2?'checked':'')+'><span></span></label><div><p>'+task+'</p></div></li>').join('')+'</ul>'}),
    tile('food',363,463,284,121,{title:t('أكلات لازم أجرّبها','Foods to try'),icon:'bowl',color:palette[3],ink:'#d38a15',html:t('<p>رامن، سوشي، تاكوياكي، وآيس كريم <span style="color:#287d44"><strong>الماتشا</strong></span> في كيوتو!</p>','<p>Ramen, sushi, takoyaki and <span style="color:#287d44"><strong>matcha</strong></span> ice cream in Kyoto!</p>')}),
    tile('plane',381,0,231,103,{kind:'plane',ink:'#7265d9'}),
  ]
  const wires = [['places','r1','l','#68bf9e'],['money','l1','r','#b097f7'],['kyoto','l2','r','#79adf4'],['packing','r2','l','#f793a9'],['food','b','t','#efb24e']]
  const edges:Wire[] = wires.map(([target,sourceHandle,targetHandle,color])=>({id:'to'+target,type:'wire',source:'trip',target,sourceHandle,targetHandle,data:{color}}))
  return {...board(t('رحلة اليابان','Trip to Japan'),'plane'),id:'japan',nodes,edges,favorite:true}
}

export function fresh():Space{
  const goals=board(t('أهدافي الشخصية','Personal goals'),'target')
  goals.nodes=[tile('goals',0,0,258,159,{title:t('عاداتي اليومية','Daily habits'),icon:'star',color:palette[3],html:t('<ul><li><p>قراءة عشر صفحات</p></li><li><p>المشي لمدة نصف ساعة</p></li><li><p>كتابة اليوميات</p></li></ul>','<ul><li><p>Read ten pages</p></li><li><p>Walk for 30 minutes</p></li><li><p>Write in my journal</p></li></ul>')})]
  return {version:1, boards:[trip(),goals,board(t('أفكار المشاريع','Project ideas'),'idea')],active:'japan',calendar:defaultCalendar,alarms:[],tray:true,accent:'#6356e6'}
}
