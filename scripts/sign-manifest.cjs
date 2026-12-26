'use strict'
// Windows account-bound private key. The app receives only the public verifier.
const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')
const {generateKeyPairSync,createPrivateKey,createHash,sign}=require('node:crypto')
const {parseManifest,payload}=require('../desktop/update-format.cjs')
const {version}=require('../package.json')
const root=path.resolve(__dirname,'..')
const publicFile=path.join(root,'desktop','update-public.pem')
const keyHome=path.join(process.env.LOCALAPPDATA,'Nasaq-Release')
const privateFile=path.join(keyHome,'release-v1.dpapi')
const dpapi=(method,input)=>execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
  "Add-Type -AssemblyName System.Security; $b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); $s=[System.Security.Cryptography.ProtectedData]::"+method+"($b,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Write([Convert]::ToBase64String($s))"],
  {input,windowsHide:true,encoding:'utf8'}).trim()

if(process.argv.includes('--init')){
  if(fs.existsSync(publicFile)||fs.existsSync(privateFile))throw Error('Key already provisioned. Never overwrite it.')
  const {publicKey,privateKey}=generateKeyPairSync('ed25519')
  const locked=dpapi('Protect',privateKey.export({format:'der',type:'pkcs8'}).toString('base64'))
  fs.mkdirSync(keyHome,{recursive:true})
  fs.writeFileSync(privateFile,locked,{flag:'wx'})
  fs.writeFileSync(publicFile,publicKey.export({format:'pem',type:'spki'}),{flag:'wx'})
  console.log('Release signing provisioned for this Windows account')
}else{
  const folder=path.join(root,'release-artifacts')
  const exe=fs.readFileSync(path.join(folder,'Nasaq-Setup-'+version+'.exe'))
  const manifest={version,size:exe.length,sha256:createHash('sha256').update(exe).digest('hex'),notes:require('./release-notes.json')[version]}
  const key=createPrivateKey({key:Buffer.from(dpapi('Unprotect',fs.readFileSync(privateFile,'utf8')),'base64'),type:'pkcs8',format:'der'})
  manifest.signature=sign(null,payload(manifest),key).toString('base64')
  parseManifest(manifest,fs.readFileSync(publicFile))
  fs.writeFileSync(path.join(folder,'update.json'),JSON.stringify(manifest,null,2))
  console.log('Verified release',version,manifest.size,manifest.sha256)
}
