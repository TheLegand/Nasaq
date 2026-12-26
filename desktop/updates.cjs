'use strict'
const path = require('node:path')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { Readable, Transform } = require('node:stream')
const { pipeline } = require('node:stream/promises')
const { newer, parseManifest, source } = require('./update-format.cjs')

async function checkFile(file, release) {
  const stat=await fs.promises.lstat(file)
  if (!stat.isFile() || stat.size!==release.size) throw Error('size')
  const hash=createHash('sha256')
  for await(const block of fs.createReadStream(file)) hash.update(block)
  if (hash.digest('hex')!==release.sha256) throw Error('digest')
}

async function transfer(response, file, release, progress) {
  let total=0,last=-1
  const limiter=new Transform({transform(chunk,_,done){
    total+=chunk.length
    if(total>release.size){done(Error('size'));return}
    const pct=Math.floor(total*100/release.size)
    if(last!==pct){last=pct;progress(pct)}
    done(null,chunk)
  }})
  await pipeline(Readable.fromWeb(response.body),limiter,fs.createWriteStream(file,{flags:'wx'}))
  await checkFile(file,release)
}

async function readJson(response,limit){
  if(!response.ok)throw Error('http')
  let raw=''
  const decoder=new TextDecoder()
  for await(const chunk of response.body){
    raw+=decoder.decode(chunk,{stream:true})
    if(raw.length>limit)throw Error('length')
  }
  return JSON.parse(raw+decoder.decode())
}
const api='https://api.github.com/repos/TheLegand/Nasaq/releases'
const assetHeaders={Accept:'application/octet-stream'}
async function checkRelease(fetchUrl,publicKey,current){
  const get=(url,headers)=>fetchUrl(url,{cache:'no-store',signal:AbortSignal.timeout(18000),headers})
  let info,manifest
  const asset=id=>{
    if(!Number.isSafeInteger(id)||id<=0)throw Error('asset')
    return api+'/assets/'+id
  }
  try{
    info=await readJson(await get(api+'/latest',{Accept:'application/vnd.github+json'}),262144)
    const file=info.assets.find(x=>x.name==='update.json')
    manifest=await readJson(await get(asset(file.id),assetHeaders),16384)
  }catch{
    // GitHub may throttle anonymous API clients on shared connections.
    info=null
    manifest=await readJson(await get(source+'/latest/download/update.json'),16384)
  }
  const release=parseManifest(manifest,publicKey)
  if(info){
    if(info.tag_name!=='v'+release.version||info.draft||info.prerelease)throw Error('version')
    const exe=info.assets.find(x=>x.name===release.filename)
    if(!exe||exe.size!==release.size)throw Error('missing')
    release.asset=asset(exe.id)
  }
  return newer(release.version,current)?release:null
}

function connectUpdates(win,trusted){
  const {app,ipcMain,net,shell}=require('electron')
  const publicKey=fs.readFileSync(path.join(__dirname,'update-public.pem'))
  const current=app.getVersion()
  const folder=path.join(app.getPath('userData'),'updates')
  const fetchUrl=(url,options)=>net.fetch(url,{...options,credentials:'omit'})
  let release=null
  let state={phase:'idle',current,checked:0}
  function emit(phase,extra={}){
    state={phase,current,checked:state.checked,...(release&&{version:release.version,size:release.size,notes:release.notes}),...extra}
    if(!win.isDestroyed())win.webContents.send('updates:state',state)
  }
  const failed=()=>emit('error')
  ipcMain.handle('updates:action',async(event,action)=>{
    if(!trusted(event))throw Error('Unauthorized')
    if(action==='status'||['checking','downloading','installing'].includes(state.phase))return state
    if(action==='check'){
      if(state.phase==='ready')return state
      release=null
      emit('checking')
      try{
        release=await checkRelease(fetchUrl,publicKey,current)
        emit(release?'available':'latest',{checked:Date.now()})
      }catch{failed()}
    }else if(action==='download'&&release&&state.phase==='available'){
      const file=path.join(folder,release.filename)
      const part=file+'.part'
      emit('downloading',{progress:0})
      try{
        await fs.promises.mkdir(folder,{recursive:true})
        await fs.promises.rm(part,{force:true})
        const response=await fetchUrl(release.asset||release.url,{headers:assetHeaders,signal:AbortSignal.timeout(20*60*1000)})
        if(!response.ok||!response.body)throw Error('http')
        await transfer(response,part,release,progress=>emit('downloading',{progress}))
        await fs.promises.rename(part,file)
        emit('ready')
      }catch{
        await fs.promises.rm(part,{force:true}).catch(()=>{})
        failed()
      }
    }else if(action==='install'&&release&&state.phase==='ready'){
      emit('installing')
      try{
        const file=path.join(folder,release.filename)
        await checkFile(file,release)
        const error=await shell.openPath(file)
        if(error)throw Error('launch')
        app.quit()
      }catch{failed()}
    }else if(action==='releases'){
      await shell.openExternal(source+'/latest')
    }
    return state
  })
  // Keep only packages that could still be used on this device.
  fs.promises.readdir(folder).then(async names=>{
    for(const name of names){
      const match=/^Nasaq-Setup-(\d+\.\d+\.\d+)\.exe$/.exec(name)
      if(match&&!newer(match[1],current))await fs.promises.unlink(path.join(folder,name))
    }
  }).catch(()=>{})
}
module.exports={connectUpdates,checkRelease,transfer,checkFile}
