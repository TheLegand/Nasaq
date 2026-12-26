import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,sign,createHash} from 'node:crypto'
import {mkdtemp,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import format from '../desktop/update-format.cjs'
import updates from '../desktop/updates.cjs'

const {privateKey,publicKey}=generateKeyPairSync('ed25519')
const artifact=Buffer.from('nasaq test installer bytes')
const manifest={version:'1.12.1',size:artifact.length,sha256:createHash('sha256').update(artifact).digest('hex'),notes:['تحديث جديد']}
manifest.signature=sign(null,format.payload(manifest),privateKey).toString('base64')
const feed=async()=>Response.json(manifest)

test('a verified stable release resolves only to our exact GitHub asset',async()=>{
  const r=await updates.checkRelease(feed,publicKey,'1.9.0')
  assert.equal(r.url,'https://github.com/TheLegand/Nasaq/releases/download/v1.12.1/Nasaq-Setup-1.12.1.exe')
  assert.equal(await updates.checkRelease(feed,publicKey,'1.12.1'),null)
  assert.equal(await updates.checkRelease(feed,publicKey,'1.13.0'),null)
})
test('invalid, altered, beta and missing update manifests are refused',async()=>{
  for(const value of [{version:'1.12.1-beta'},{version:'1.13.1'},{size:1},{sha256:'0'.repeat(64)},{notes:['changed']},{signature:''}]){
    await assert.rejects(updates.checkRelease(async()=>Response.json({...manifest,...value}),publicKey,'1.1.0'))
  }
  await assert.rejects(updates.checkRelease(async()=>new Response('',{status:404}),publicKey,'1.1.0'))
  await assert.rejects(updates.checkRelease(async()=>new Response('x'.repeat(16500)),publicKey,'1.1.0'))
})
test('GitHub API asset IDs stay on the designated repository and release tag',async()=>{
  const info={tag_name:'v1.12.1',assets:[{name:'update.json',id:55},{name:'Nasaq-Setup-1.12.1.exe',id:89,size:manifest.size}]}
  const request=async url=>Response.json(url.endsWith('/latest')?info:manifest)
  const result=await updates.checkRelease(request,publicKey,'1.1.0')
  assert.equal(result.asset,'https://api.github.com/repos/TheLegand/Nasaq/releases/assets/89')
  info.tag_name='v1.12.2'
  await assert.rejects(updates.checkRelease(request,publicKey,'1.1.0'))
})
test('streaming verifies size and digest and rechecks the file before installation',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'nasaq-test-'))
  try{
    const file=join(dir,'test')
    let pct=0
    await updates.transfer(new Response(artifact),file,manifest,p=>pct=p)
    assert.equal(pct,100)
    await writeFile(file,Buffer.alloc(artifact.length))
    await assert.rejects(updates.checkFile(file,manifest))
    for(const i of [-1,0,1]){
      await assert.rejects(updates.transfer(new Response(Buffer.alloc(artifact.length+i)),file+i,manifest,()=>{}))
    }
  }finally{await rm(dir,{recursive:true,force:true})}
})
