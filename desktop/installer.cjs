const {version}=require('../package.json')
const {execFileSync}=require('node:child_process')
const folder='release/Nasaq-'+version
const metadata=require('../'+folder+'/resources/app/package.json')
if(metadata.version!==version||!metadata.nasaqDesktopBuild)throw Error('Run npm run package first')
execFileSync(process.execPath,[
  require.resolve('electron-builder/cli.js'),'--prepackaged',folder,'--win','nsis','--x64','--publish','never',
  '--config','desktop/installer.json','--config.win.icon='+folder+'/resources/app/dist/Nasaq.ico'
],{stdio:'inherit',env:{...process.env,ELECTRON_BUILDER_COMPRESSION_LEVEL:'3'}})
