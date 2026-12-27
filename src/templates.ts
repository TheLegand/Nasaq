import {t} from './i18n.ts'
import {board,palette,tile,uid,type Board,type Wire} from './model'
export const choices=[
  ['blank',t('صفحة فارغة','Blank map'),'layers'],['study',t('مذاكرة','Study'),'study'],['project',t('خطة مشروع','Project plan'),'work'],['week',t('أسبوعي','My week'),'target']
] as const
export type Layout=typeof choices[number][0]
const check=(items:string[])=>'<ul data-type="taskList">'+items.map(t=>'<li data-type="taskItem" data-checked="false"><label><input type="checkbox"><span></span></label><div><p>'+t+'</p></div></li>').join('')+'</ul>'
const lines=(...items:string[])=>'<ul>'+items.map(value=>'<li><p>'+value+'</p></li>').join('')+'</ul>'
const content={
  study:[
    ['book',t('ملخّص الدرس','Lesson summary'),lines(t('الفكرة الأساسية','Main idea'),t('مثال من الحياة','Real-life example'),t('معلومة جديدة','A new insight'))],
    ['idea',t('أسئلة للمراجعة','Review questions'),lines(t('كيف أشرح الفكرة لصديق؟','How would I explain it?'),t('ما الجزء الأصعب؟','What was hardest?'))],
    ['check',t('تطبيق عملي','Practice'),check([t('حلّ ٥ أسئلة','Answer 5 questions'),t('راجع الأخطاء','Review mistakes'),t('اكتب ملخّصًا من الذاكرة','Summarize from memory')])],
    ['star',t('مصادر','Resources'),lines(t('الكتاب والمحاضرات','Books and lectures'),t('روابط الشرح والتمارين','Guides and exercises'))]],
  project:[
    ['idea',t('مَن المستفيد؟','Who is it for?'),t('<p>حدّد المشكلة من وجهة نظر المستخدم، وارسم أول تجربة له.</p>','<p>Describe the problem from the user’s perspective. Sketch their first experience.</p>')],
    ['check',t('قبل البداية','Before we start'),check([t('تحديد نطاق المشروع','Define the scope'),t('جمع المراجع','Gather references'),t('توزيع المهام','Assign tasks')])],
    ['case',t('النسخة الأولى','First version'),check([t('تصميم نموذج بسيط','Build a prototype'),t('التجربة مع شخصين','Test with two people'),t('تعديل النموذج','Refine the design')])],
    ['star',t('بعد الإطلاق','After launch'),lines(t('تسجيل آراء المستخدمين','Collect user feedback'),t('ترتيب التحسينات حسب الأهمية','Prioritize improvements'))]],
  week:[
    ['star',t('أولوياتي','My priorities'),check([t('مهمة أساسية','A key task'),t('قرار لا يحتمل التأجيل','An urgent decision'),t('مهمة بسيطة','A quick task')])],
    ['flower',t('وقت لنفسي','Time for me'),lines(t('نزهة بلا هاتف','A walk without my phone'),t('تجربة هواية قديمة','Revisit an old hobby'),t('وقت مع العائلة','Family time'))],
    ['book',t('تعلّم','Learning'),check([t('قراءة فصل','Read a chapter'),t('كتابة أهم فكرتين','Write down two insights'),t('تجربة فكرة جديدة','Try a new idea')])],
    ['idea',t('مراجعة الأسبوع','Weekly review'),lines(t('ما الذي نجح؟','What worked?'),t('ما الذي أريد تغييره؟','What would I change?'))]]
}
export function createBoard(title:string,icon:string,layout:Layout):Board{
  const map=board(title,icon)
  if(layout==='blank')return map
  const center=tile(uid(),350,170,265,136,{title,icon:'target'===icon?'star':layout==='study'?'book':'case',html:'<p>'+({study:t('اكتب هنا أهم فكرة عايز تفتكرها.','What do I want to remember?'),project:t('ما النتيجة التي نريد تحقيقها؟','What do we want to achieve?'),week:t('حدّد هدفًا واحدًا للأسبوع.','Set one goal for this week.')})[layout]+'</p>'})
  const tones=['#17825e','#7151cb','#d58b17','#d24b72']
  const nodes=content[layout].map(([symbol,heading,html],i)=>tile(uid(),i%2?0:707,i>1?279:0,258,197,{title:heading,icon:symbol,html,color:palette[[2,1,3,4][i]],ink:tones[i]}))
  const edges:Wire[]=nodes.map((node,i)=>({id:uid(),type:'wire',source:center.id,target:node.id,sourceHandle:i%2?'l':'r',targetHandle:i%2?'r':'l',data:{color:tones[i]}}))
  return {...map,nodes:[center,...nodes],edges}
}
