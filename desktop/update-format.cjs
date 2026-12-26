'use strict'
const { verify } = require('node:crypto')
const source = 'https://github.com/TheLegand/Nasaq/releases'
const versionRE = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/
const maxBytes = 512 * 1024 * 1024

function newer(candidate, current) {
  if (![candidate,current].every(v=>typeof v==='string' && versionRE.test(v))) throw Error('Invalid version')
  const right=current.split('.').map(Number)
  const left=candidate.split('.').map(Number)
  for(let i=0;i<3;i++)if(left[i]!==right[i])return left[i]>right[i]
  return false
}

function payload({version,size,sha256,notes}) {
  if (typeof version!=='string'||!versionRE.test(version)||!Number.isSafeInteger(size)||size<=0||size>maxBytes||
    typeof sha256!=='string'||!(/^[a-f0-9]{64}$/).test(sha256)||
    !Array.isArray(notes)||notes.length>12||notes.some(n=>typeof n!=='string'||n.length>350)) throw Error('Invalid release')
  return Buffer.from(JSON.stringify({app:'com.nasaq.desktop',platform:'win32-x64',version,size,sha256,notes}),'utf8')
}

function parseManifest(manifest,publicKey) {
  const {version,size,sha256,notes,signature}=manifest
  const bytes=payload(manifest)
  if(typeof signature!=='string'||!verify(null,bytes,publicKey,Buffer.from(signature,'base64'))) throw Error('Invalid release signature')
  const filename='Nasaq-Setup-'+version+'.exe'
  return {version,size,sha256,notes,filename,url:source+'/download/v'+version+'/'+filename}
}
module.exports={source,newer,payload,parseManifest}
