import {Component,type ReactNode} from 'react'
import {Modal} from './ui'
import {t} from './i18n'

type Props = {children: ReactNode; close: () => void; retry: () => void}

// A renderer or chunk failure must not unmount the workspace, alarm service,
// or the in-memory copy of any changes waiting to be written to the device.
export class EditorBoundary extends Component<Props,{failed:boolean}> {
  state = {failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    if(!this.state.failed)return this.props.children
    return <Modal title={t('تعذّر عرض الملاحظة','Could not display the note')} close={this.props.close}>
      <div className="fields">
        <p role="alert">{t('تعطّل المحرّر. يمكنك إعادة المحاولة أو الرجوع إلى مساحة العمل وتنزيل نسخة احتياطية.','The editor stopped working. Try opening the note again or return to your workspace to download a backup.')}</p>
        <div className="modal-actions">
          <button className="secondary" onClick={this.props.close}>{t('العودة للمساحة','Back to workspace')}</button>
          <button className="primary" onClick={this.props.retry}>{t('إعادة المحاولة','Try again')}</button>
        </div>
      </div>
    </Modal>
  }
}
