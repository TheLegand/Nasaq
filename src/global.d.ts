interface ReleaseState {
  current:string
  phase:'idle'|'checking'|'latest'|'available'|'downloading'|'ready'|'installing'|'error'
  checked:number
  version?:string
  size?:number
  notes?:string[]
  progress?:number
}
interface Window {
  nasaq?: {
    preview?: boolean
    startup?: {
      get: () => Promise<boolean>
      set: (enabled: boolean) => Promise<boolean>
    }
    setLanguage: (language: 'ar' | 'en') => void
    ring: (title:string)=>void
    quit: ()=>void
    tray: (enabled:boolean)=>void
    updates?: {
      action:(action:'check'|'status'|'download'|'install'|'releases')=>Promise<ReleaseState>
      listen:(fn:(value:ReleaseState)=>void)=>()=>void
    }
  }
}
