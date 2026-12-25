// Transport only. The browser does not receive or persist the guest credential.
const Relay=(()=>{
 let pending=false,queue=null,loaded=false
 const snapshots=new Map()
 const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
 async function api(payload){
  const response=await fetch('/api',{method:'POST',cache:'no-store',credentials:'same-origin',
   headers:{'Content-Type':'application/json','X-Fauna':'1'},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)})
  if(!response.ok)throw Object.assign(new Error('save'),{status:response.status})
  return response.json()
 }
 function defer(action){
  if(!queue)return false
  queue.push(action);return true
 }
 function lock(value){
  pending=value
  $('app').inert=value||!!tour
  $('modal').inert=value
 }
 async function run(request,success,rollback=()=>{}){
  if(pending)return
  lock(true)
  let data
  try{data=await request()}
  catch(e){
   lock(false);queue=null;rollback()
   toast('Not saved. Try again.')
   if(e.status===401)loaded=false
   return
  }
  lock(false);success(data)
 }
 function install(row,prior){
  const key=row.slot
  const value=Records.view(row.data,row.zone,row.day,prior)
  snapshots.set(key,row)
  db.list[key]=value
  histories.set(key,row.undo?[{label:row.undo}]:[])
  return value
 }
 function enter(row,initialTab,showTour=true){
  scope=row.slot;s=install(row,db.list[scope]);resume()
  nav(initialTab)
  if(showTour)offerTour()
 }
 function init(next){
  const stateBefore=history.state
  run(()=>api({op:'load'}),data=>{
   db={...blank(),until:data.until}
   try{
    const prefs=JSON.parse(sessionStorage.getItem('frPreview')||'{}')
    Object.assign(db,{user:prefs.user,toured:prefs.toured,later:prefs.later})
   }catch{}
   snapshots.clear();histories.clear()
   for(const row of data.list)install(row)
   loaded=true
   if(next)return next()
   if(stateBefore?.scope&&db.list[stateBefore.scope]){
    env=stateBefore.env;kind=stateBefore.kind;scope=stateBefore.scope
    s=db.list[scope];resume();tab=stateBefore.tab||0;page='space';render()
   }else if(location.hash==='#shelter'){env='demo';open('shelter',0)}
   else{history.replaceState(state(),'');render()}
  })
 }
 function open(key,initialTab=0,input){
  if(!loaded)return init(()=>open(key,initialTab,input))
  const row=snapshots.get(key)
  run(()=>api(row?{op:'read',id:row.id}:{op:'create',slot:key,zone:zone(),input}),value=>enter(value,initialTab))
 }
 function command(op,row=snapshots.get(scope)){
  return {op,id:row.id,revision:row.revision,day:row.day}
 }
 function undoOrReset(op){
  const label=snapshots.get(scope).undo
  run(()=>api(command(op)),row=>{
   closeBox()
   if(row.deleted){delete db.list[scope];histories.delete(scope);snapshots.delete(scope);s=null;scope='';return go('choose')}
   s=install(row,op==='reset'?null:s);resume()
   if(op==='reset'){nav(0);offerTour()}
   else{render();toast('Undone · '+label)}
  })
 }
 // Restore objects in place, including references held by the form callbacks.
 function restore(target,copy){
  for(const k of Object.keys(target))if(!(k in copy))delete target[k]
  for(const [k,v] of Object.entries(copy)){
   if(v&&typeof v==='object'&&target[k]&&typeof target[k]==='object')restore(target[k],v)
   else target[k]=v
  }
  if(Array.isArray(copy))target.length=copy.length
 }
 function change(fn){
  if(pending)return
  const old=structuredClone(s),before=Records.encode(old),key=scope
  const ui={tab,filter,chatRole}
  const backup=[...s.tasks],animals=[...s.pets]
  queue=[]
  fn()
  const label=describeChange(old)
  const row=snapshots.get(key)
  const after=Records.encode(s)
  const changes=Records.diff(before,after)
  const draft=s
  function rollback(){
   draft.tasks.splice(0,draft.tasks.length,...backup);draft.pets.splice(0,draft.pets.length,...animals)
   restore(draft,old);tab=ui.tab;filter=ui.filter;chatRole=ui.chatRole
  }
  const action=command('change',row)
  // A new, independent message may be sent after midnight. Existing task
  // confirmations keep their original day and cannot cross the boundary.
  if(changes.every(x=>['messages','reports'].includes(x.group)&&!before[x.group].some(y=>y.id===x.value.id)))action.day=today()
  run(()=>api({...action,changes,label}),result=>{
   const deferred=queue;queue=null
   const next=install(result,draft)
   if(scope!==key)return
   s=next;resume();closeBox();render()
   for(const effect of deferred)effect()
  },rollback)
 }
 function previewProfile(profile){
  const keys=Object.keys(db.list).filter(key=>key.startsWith('local'))
  run(async()=>{
   for(const key of keys){
    const row=snapshots.get(key)
    const owner=Records.encode(db.list[key]).caregivers[0]
    if(owner.name===profile.name)continue
    const updated=await api({...command('change',row),label:'caregiver update',changes:[{group:'caregivers',value:{...owner,name:profile.name}}]})
    const saved=install(updated,db.list[key])
    if(key===scope){s=saved;resume()}
   }
  },()=>{
   db.user=profile;save();closeBox();render();toast('Profile updated in this tab')
  })
 }
 function end(){
  run(()=>api({op:'end'}),()=>{
   for(const url of uploads.values())URL.revokeObjectURL(url)
   uploads.clear();snapshots.clear();histories.clear()
   db=blank();save();loaded=false;go('welcome')
  })
 }
 function tick(){
  if(pending)return
  if(db.until<=Date.now()){
   stopTour();db=blank();save();snapshots.clear();histories.clear();loaded=false;go('welcome');toast('The guest session expired.')
   init();return
  }
  if(page==='space'&&s&&s.day!==today()){
   if($('editor')?.dirty||$('paste')?.value||document.querySelector('input[name=note]')?.value){
    // Never re-date an open draft. The server rejects a stale workspace day.
    renderDayChange();return
   }
   if(!tour)run(()=>api({op:'read',id:snapshots.get(scope).id}),row=>enter(row,tab,false))
  }
 }
 function renderDayChange(){
  const row=snapshots.get(scope)
  if(!row)return
  const day=today()
  if(row.day===day||s.draftDay===day)return
  s.draftDay=day
  s.block=undefined
  if(!$('modal').open){
   const input=document.querySelector('input[name=note]'),draft=input?.value
   render()
   if(draft)document.querySelector('input[name=note]').value=draft
  }
 }
 function today(){return Records.local(s?.zone||zone()).slice(0,10)}
 function time(){return Records.local(s?.zone||zone()).slice(11,16)}
 return {init,open,change,end,previewProfile,defer,undoOrReset,tick,today,time,busy:()=>pending}
})()
