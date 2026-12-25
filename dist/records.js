// UUID records are the durable model. Numeric handles exist only in the current
// screen projection, for the original form options and click handlers.
const Records=(()=>{
 const uid=()=>crypto.randomUUID()
 const formatters=new Map()
 function local(zone,time=Date.now()){
  if(!formatters.has(zone)){
   if(formatters.size>=64)formatters.clear()
   formatters.set(zone,new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23',minute:'2-digit',second:'2-digit'}))
  }
  return formatters.get(zone).format(new Date(time)).replace(' ','T')
 }
 function offsetDay(day,n){return new Date(Date.parse(day+'T12:00Z')+86400000*n).toISOString().slice(0,10)}
 function utc(zone,day,clock){
  const parts=/^(\d{1,2}):(\d\d)(?::(\d\d))?\s*([ap]m)?$/i.exec(clock)
  if(!parts)throw Error('time')
  let [,h,m,s='00',period]=parts
  if(period)h=String(h%12+(/^p/i.test(period)?12:0))
  const target=day+'T'+h.padStart(2,'0')+':'+m+':'+s
  const base=Date.parse(target+'Z')
  let t=base
  for(let i=0;i<3;i++){
   const at=local(zone,t)
   if(at===target)return new Date(t).toISOString()
   t+=base-Date.parse(at+'Z')
  }
  throw Error('Invalid local time')
 }
 const collections=['caregivers','animals','medical','messages','tasks','reports','repeats']
 function encode(v){
  v.memberIds??=[]
  const caregivers=v.members.map((name,i)=>({id:v.memberIds[i]??=uid(),name,role:v.roles[i]||'',duty:v.responsibilities[i]||'',inactive:!!v.inactive[i]}))
  const medical=[]
  const animals=v.pets.map(p=>{
   p.uid??=uid()
   for(let r of p.health||[]){
    r.uid??=uid()
    const {uid:id,...rest}=r
    medical.push({id,animal:p.uid,...rest})
   }
   const {uid:id,health,photo,docs,...rest}=p
   return {id,...rest}
  })
  const ref=(list,i)=>list[i]?.id??null
  const messages=v.messages.map(m=>{
   m.uid??=uid()
   if(m.authorId===undefined)m.authorId=ref(caregivers,v.members.indexOf(m.by))
   return {id:m.uid,author:m.authorId,by:m.by,text:m.text,time:m.time,importDay:m.importDay||'',evidence:m.evidence||'',distinction:m.distinction||''}
  })
  function taskRow(t){
   return {id:t.uid??=uid(),animal:ref(animals,t.pet),owner:ref(caregivers,t.owner),label:t.label,time:t.time,
    done:!!t.done,cancelled:!!t.cancelled,source:ref(messages,t.source),exception:t.exception||''}
  }
  const tasks=v.tasks.map(taskRow)
  const reports=v.med.map(r=>({id:r.uid??=uid(),message:ref(messages,r.id),author:ref(caregivers,r.author),animal:ref(animals,r.pet),
   outcome:r.outcome||'',confirmation:ref(messages,r.confirmation),followUp:ref(messages,r.followUp)}))
  const repeats=(v.repeats||[]).map(r=>({id:r.uid??=uid(),message:ref(messages,r.id),animal:ref(animals,r.pet),
   source:ref(messages,r.source),existing:ref(tasks,r.existing),editingTask:ref(tasks,r.editingTask),proposed:taskRow(r.proposed),
   label:r.label,time:r.time,closed:!!r.closed}))
  return {caregivers,animals,medical,messages,tasks,reports,repeats,block:v.block??null,triedMeal:!!v.triedMeal,triedMed:!!v.triedMed}
 }
 function view(data,zone,day,previous){
  const {caregivers:c,animals:a,messages:m,tasks:t}=data
  const map=list=>{const lookup=new Map(list.map((x,i)=>[x.id,i]));return id=>lookup.get(id)??-1}
  const person=map(c),pet=map(a),msg=map(m),task=map(t)
  const extra=k=>(data[k]||[]).filter(x=>x.open).map(x=>({...x,pet:x.animal?pet(x.animal):-1,msg:msg(x.message)}))
  const row=r=>({uid:r.id,pet:pet(r.animal),owner:person(r.owner),time:r.time,label:r.label,done:r.done,cancelled:r.cancelled,source:msg(r.source),exception:r.exception,day:r.day,blockA:r.blockA})
  return {...data.info,zone,day,checkedReviews:true,asks:previous?.asks||[],block:data.block??undefined,
   concerns:extra('concerns'),proposals:extra('proposals'),
   triedMeal:data.triedMeal,triedMed:data.triedMed,memberIds:c.map(x=>x.id),members:c.map(x=>x.name),
   speaker:Math.max(0,person(previous?.memberIds[previous.speaker])),roles:c.map(x=>x.role),responsibilities:c.map(x=>x.duty),inactive:c.map(x=>x.inactive),
   pets:a.map(({id,createdAt,updatedAt,...p})=>{
    const before=previous?.pets.find(x=>x.uid===id)
    return {...p,uid:id,docs:before?.docs,photo:before?.photo,health:data.medical.filter(r=>r.animal===id).map(({id,animal,createdAt,updatedAt,author,at,followAt,...r})=>({...r,uid:id}))}
   }),
   messages:m.map(r=>({uid:r.id,by:r.by,text:r.text,time:r.time,authorId:r.author,importDay:r.importDay,evidence:r.evidence,distinction:r.distinction,day:r.day,at:r.at})),
   tasks:t.map(row),
   med:data.reports.map(r=>({uid:r.id,id:msg(r.message),pet:r.animal?pet(r.animal):null,author:person(r.author),outcome:r.outcome||undefined,confirmation:msg(r.confirmation)<0?undefined:msg(r.confirmation),followUp:msg(r.followUp)<0?undefined:msg(r.followUp)})),
   repeats:data.repeats.map(r=>({uid:r.id,id:msg(r.message),pet:pet(r.animal),source:msg(r.source),existing:task(r.existing),editingTask:task(r.editingTask),proposed:row(r.proposed),label:r.label,time:r.time,closed:r.closed}))
  }
 }
 function diff(before,after){
  const changes=[]
  for(const group of collections){
   const rows=new Map(before[group].map(r=>[r.id,r]))
   for(const value of after[group]){
    const old=rows.get(value.id)
    if(!old||JSON.stringify(old)!==JSON.stringify(value))changes.push({group,value})
   }
  }
  for(const group of ['block','triedMeal','triedMed'])if(before[group]!==after[group])changes.push({group,value:after[group]})
  return changes
 }
 return {uid,local,offsetDay,utc,collections,encode,view,diff}
})()
