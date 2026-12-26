import {board,palette,tile,uid,type Board,type Wire} from './model'
export const choices=[
  ['blank','صفحة فارغة','layers'],['study','مذاكرة','study'],['project','خطة مشروع','work'],['week','أسبوعي','target']
] as const
export type Layout=typeof choices[number][0]
const check=(items:string[])=>'<ul data-type="taskList">'+items.map(t=>'<li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>'+t+'</p></div></li>').join('')+'</ul>'
const lines=(...items:string[])=>'<ul>'+items.map(value=>'<li><p>'+value+'</p></li>').join('')+'</ul>'
const content={
  study:[
    ['book','ملخّص الدرس',lines('الفكرة الأساسية','مثال من الحياة','معلومة جديدة')],
    ['idea','أسئلة للمراجعة',lines('كيف أشرح الفكرة لصديق؟','ما الجزء الأصعب؟')],
    ['check','تطبيق عملي',check(['حلّ ٥ أسئلة','راجع الأخطاء','اكتب ملخّصًا من الذاكرة'])],
    ['star','مصادر',lines('الكتاب والمحاضرات','روابط الشرح والتمارين')]],
  project:[
    ['idea','مَن المستفيد؟','<p>حدّد المشكلة من وجهة نظر المستخدم، وارسم أول تجربة له.</p>'],
    ['check','قبل البداية',check(['تحديد نطاق المشروع','جمع المراجع','توزيع المهام'])],
    ['case','النسخة الأولى',check(['تصميم نموذج بسيط','التجربة مع شخصين','تعديل النموذج'])],
    ['star','بعد الإطلاق',lines('تسجيل آراء المستخدمين','ترتيب التحسينات حسب الأهمية')]],
  week:[
    ['star','أولوياتي',check(['مهمة أساسية','قرار لا يحتمل التأجيل','مهمة بسيطة'])],
    ['flower','وقت لنفسي',lines('نزهة بلا هاتف','تجربة هواية قديمة','وقت مع العائلة')],
    ['book','تعلّم',check(['قراءة فصل','كتابة أهم فكرتين','تجربة فكرة جديدة'])],
    ['idea','مراجعة الأسبوع',lines('ما الذي نجح؟','ما الذي أريد تغييره؟')]]
}
export function createBoard(title:string,icon:string,layout:Layout):Board{
  const map=board(title,icon)
  if(layout==='blank')return map
  const center=tile(uid(),350,170,265,136,{title,icon:'target'===icon?'star':layout==='study'?'book':'case',html:'<p>'+({study:'اكتب هنا أهم فكرة عايز تفتكرها.',project:'ما النتيجة التي نريد تحقيقها؟',week:'حدّد هدفًا واحدًا للأسبوع.'})[layout]+'</p>'})
  const tones=['#17825e','#7151cb','#d58b17','#d24b72']
  const nodes=content[layout].map(([symbol,heading,html],i)=>tile(uid(),i%2?0:707,i>1?279:0,258,197,{title:heading,icon:symbol,html,color:palette[[2,1,3,4][i]],ink:tones[i]}))
  const edges:Wire[]=nodes.map((node,i)=>({id:uid(),type:'wire',source:center.id,target:node.id,sourceHandle:i%2?'l':'r',targetHandle:i%2?'r':'l',data:{color:tones[i]}}))
  return {...map,nodes:[center,...nodes],edges}
}
