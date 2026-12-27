import test from 'node:test'
import assert from 'node:assert/strict'
import {startSession,pauseSession,resumeSession,remaining,validSession,clockFace} from '../src/focusModel.ts'

test('Focus sessions pause and resume without losing partial seconds or counting paused time',()=>{
  const running=startSession(25,'trip',10000,true)
  assert.equal(clockFace(remaining(running,10001)),'25:00')
  const paused=pauseSession(running,15755)
  assert.equal(paused.paused,1494245)
  assert.equal(clockFace(remaining(paused,99999999)),'24:55')
  const resumed=resumeSession(JSON.parse(JSON.stringify(paused)),123456789)
  assert.equal(remaining(resumed,123456790),1494244)
  assert.equal(remaining(resumed,999999999),0)
  assert.equal(remaining(resumed,-5000),1500000)
  assert.ok([running,paused,resumed].every(validSession))
})
test('Focus session persistence rejects malformed or conflicting clocks',()=>{
  const s=startSession(5,'',2000000,false)
  for(const invalid of [{paused:12},{until:NaN},{minutes:-1},{minutes:0},{chime:1},{noteId:false}])assert.equal(validSession({...s,...invalid}),false)
  assert.throws(()=>startSession(0,'',0,false))
  assert.equal(clockFace(500),'00:01')
  assert.equal(clockFace(0),'00:00')
})
