import { useEffect, useRef, useState } from 'react'
import { ZemaMuJoCoUR5, type UR5PhysicsTelemetry } from './mujocoUR5Engine'

type Props = {
  active: boolean
  joints: number[]
  gripperOpen: boolean
  onJoints: (values: number[]) => void
  onObjectPosition: (position: [number, number, number]) => void
  onConveyorPackagePosition: (position: [number,number,number]) => void
  conveyorRunning: boolean
  conveyorSpeed: number
  onConveyorRunningChange: (running: boolean) => void
  onConveyorSpeedChange: (speed: number) => void
  productionCommand: { id:number; action:'start'|'resume'|'complete'|'finish'; destination:'A'|'B' } | null
  onProductionAction: (action:'start'|'resume'|'complete'|'finish',destination:'A'|'B') => void
  onRunPickAndPlace: (destination:'A'|'B') => void
  onCancelPickAndPlace: () => void
  pickAndPlaceRunning: boolean
  onProductionTelemetry: (value: Pick<UR5PhysicsTelemetry,'opticalInfeed'|'opticalPickup'|'opticalExit'|'productionAuto'|'packagesDetected'|'packagesCompleted'|'activePackageId'|'sortBinA'|'sortBinB'|'cycleTime'|'lastCycleTime'|'sortingDestination'>) => void
  onGraspTelemetry: (telemetry: Pick<UR5PhysicsTelemetry, 'toolForce' | 'toolTorque' | 'leftPadForce' | 'rightPadForce' | 'graspQuality' | 'graspStatus' | 'graspStableSeconds'>) => void
  onRunningChange: (running: boolean) => void
  onSafetyTelemetry: (telemetry: Pick<UR5PhysicsTelemetry, 'safetyState' | 'safetyReason' | 'peakJointSpeed' | 'peakJointTorque' | 'toolForceMagnitude' | 'toolTorqueMagnitude' | 'selfCollisionCount' | 'environmentCollisionCount' | 'workcellCollisionCount' | 'objectCollisionCount' | 'intendedGraspContacts' | 'collisionEvents'>) => void
  emergencyStopRequest: boolean
  onSafetyReset: () => void
}

export default function MuJoCoUR5PhysicsPanel({active,joints,gripperOpen,onJoints,onObjectPosition,onConveyorPackagePosition,conveyorRunning,conveyorSpeed,onConveyorRunningChange,onConveyorSpeedChange,productionCommand,onProductionAction,onRunPickAndPlace,onCancelPickAndPlace,pickAndPlaceRunning,onProductionTelemetry,onGraspTelemetry,onRunningChange,onSafetyTelemetry,emergencyStopRequest,onSafetyReset}:Props) {
  const engineRef=useRef<ZemaMuJoCoUR5|null>(null)
  const runningRef=useRef(false)
  const targetRef=useRef(joints)
  const gripperOpenRef=useRef(gripperOpen)
  const conveyorRunningRef=useRef(conveyorRunning)
  const conveyorSpeedRef=useRef(conveyorSpeed)
  const lastPhysicsOutputRef=useRef<number[]|null>(null)
  const [running,setRunning]=useState(false)
  const [status,setStatus]=useState('Loading MuJoCo WebAssembly…')
  const [telemetry,setTelemetry]=useState<UR5PhysicsTelemetry|null>(null)
  const [error,setError]=useState('')
  if (lastPhysicsOutputRef.current !== joints) targetRef.current=joints
  gripperOpenRef.current=gripperOpen
  conveyorRunningRef.current=conveyorRunning
  conveyorSpeedRef.current=conveyorSpeed
  useEffect(()=>{
    if(!active)return
    let cancelled=false,frame=0,previous=0
    let engine:ZemaMuJoCoUR5|null=null
    setStatus('Compiling UR5 dynamics, gripper slides and grasp object…')
    void ZemaMuJoCoUR5.create(targetRef.current).then(created=>{
      if(cancelled){created.dispose();return}
      engine=created;engineRef.current=created;setStatus('MuJoCo ready · 6 arm joints + 2 gripper slides')
      const animate=(now:number)=>{
        if(cancelled)return
        if((runningRef.current||conveyorRunningRef.current)&&engine){
          const dt=previous?Math.min((now-previous)/1000,0.05):1/60
          engine.setTargets(targetRef.current)
          engine.setGripperOpening(gripperOpenRef.current?1:0)
          engine.setConveyorSpeed(conveyorSpeedRef.current)
          const result=engine.step(dt)
          lastPhysicsOutputRef.current=result.joints
          onConveyorRunningChange(result.telemetry.conveyorRunning);onProductionTelemetry({opticalInfeed:result.telemetry.opticalInfeed,opticalPickup:result.telemetry.opticalPickup,opticalExit:result.telemetry.opticalExit,productionAuto:result.telemetry.productionAuto,packagesDetected:result.telemetry.packagesDetected,packagesCompleted:result.telemetry.packagesCompleted,activePackageId:result.telemetry.activePackageId,sortBinA:result.telemetry.sortBinA,sortBinB:result.telemetry.sortBinB,cycleTime:result.telemetry.cycleTime,lastCycleTime:result.telemetry.lastCycleTime,sortingDestination:result.telemetry.sortingDestination});onJoints(result.joints);onObjectPosition(result.telemetry.objectPosition);onConveyorPackagePosition(result.telemetry.conveyorPackagePosition);onGraspTelemetry({toolForce:result.telemetry.toolForce,toolTorque:result.telemetry.toolTorque,leftPadForce:result.telemetry.leftPadForce,rightPadForce:result.telemetry.rightPadForce,graspQuality:result.telemetry.graspQuality,graspStatus:result.telemetry.graspStatus,graspStableSeconds:result.telemetry.graspStableSeconds});onSafetyTelemetry({safetyState:result.telemetry.safetyState,safetyReason:result.telemetry.safetyReason,peakJointSpeed:result.telemetry.peakJointSpeed,peakJointTorque:result.telemetry.peakJointTorque,toolForceMagnitude:result.telemetry.toolForceMagnitude,toolTorqueMagnitude:result.telemetry.toolTorqueMagnitude,selfCollisionCount:result.telemetry.selfCollisionCount,environmentCollisionCount:result.telemetry.environmentCollisionCount,workcellCollisionCount:result.telemetry.workcellCollisionCount,objectCollisionCount:result.telemetry.objectCollisionCount,intendedGraspContacts:result.telemetry.intendedGraspContacts,collisionEvents:result.telemetry.collisionEvents});setTelemetry(result.telemetry)
        }
        previous=now;frame=requestAnimationFrame(animate)
      }
      frame=requestAnimationFrame(animate)
    }).catch(reason=>{if(!cancelled){setError(reason instanceof Error?reason.message:String(reason));setStatus('MuJoCo failed to initialize')}})
    return ()=>{cancelled=true;cancelAnimationFrame(frame);runningRef.current=false;setRunning(false);onRunningChange(false);engine?.dispose();engineRef.current=null;onConveyorRunningChange(false)}
  },[active,onJoints,onObjectPosition,onConveyorPackagePosition,onGraspTelemetry,onRunningChange,onSafetyTelemetry])
  useEffect(()=>{engineRef.current?.setConveyorRunning(conveyorRunning)},[conveyorRunning])
  useEffect(()=>{
    if(!productionCommand||!engineRef.current)return
    if(productionCommand.action==='start')engineRef.current.startProduction()
    else if(productionCommand.action==='resume')engineRef.current.resumeProduction()
    else if(productionCommand.action==='finish') engineRef.current.finishProduction(productionCommand.destination)
    else engineRef.current.completeProduction(productionCommand.destination)
    onConveyorRunningChange(true)
  },[productionCommand,onConveyorRunningChange])
  useEffect(()=>{if(emergencyStopRequest&&engineRef.current){engineRef.current.emergencyStop();setStatus('EMERGENCY STOP LATCHED · drive commands disabled')}},[emergencyStopRequest,onRunningChange])
  const toggle=()=>{const next=!runningRef.current;if(!next)onConveyorRunningChange(false);runningRef.current=next;setRunning(next);onRunningChange(next);setStatus(next?'UR5 + gripper contact dynamics running':'Physics paused · conveyor stopped')}
  const reset=()=>{engineRef.current?.reset(targetRef.current);onConveyorRunningChange(false);setTelemetry(null);onSafetyReset();setStatus('Physics, conveyor and safety latch reset')}
  const emergencyStop=()=>{engineRef.current?.emergencyStop();setStatus('EMERGENCY STOP LATCHED · drive commands disabled')}
  if(!active)return null
  return <section style={{margin:'12px 0',padding:12,border:'1px solid #2c4555',borderRadius:9,background:'#101b25',color:'#b9cbd6',fontSize:11}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center',marginBottom:9}}><b style={{color:'#e2edf3',letterSpacing:1}}>UR5 CB3 · MUJOCO CONTACT</b><span style={{color:error?'#ff8f8f':running?'#5ce0a2':'#8ca4b2'}}>{running?'● RUNNING':'● PAUSED'}</span></div>
    <div style={{marginBottom:9}}>{status}</div>
    <div style={{padding:9,marginBottom:10,border:'1px solid #385363',borderRadius:7,background:'#142632'}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}><b style={{color:'#e3edf2'}}>CONVEYOR CONTROL</b><span style={{color:conveyorRunning?'#5ce0a2':'#8ca4b2'}}>{conveyorRunning?(running?'● MOVING':'● ARMED · PHYSICS PAUSED'):'● STOPPED'}</span></div><div style={{display:'flex',alignItems:'center',gap:8,marginTop:7}}><button className={conveyorRunning?'secondary':'run'} onClick={()=>onConveyorRunningChange(!conveyorRunning)} disabled={!engineRef.current||(!running&&!conveyorRunning)}>{conveyorRunning?'Stop conveyor':'Start conveyor'}</button><label style={{flex:1}}>Speed <b>{conveyorSpeed.toFixed(2)} m/s</b><input aria-label="Conveyor speed" type="range" min="0.02" max="0.30" step="0.01" value={conveyorSpeed} onChange={event=>onConveyorSpeedChange(Number(event.target.value))} style={{display:'block',width:'100%'}}/></label></div><small style={{color:'#91a7b5'}}>Package recirculates at the end of the conveyor track.</small></div>
    <div style={{padding:9,marginBottom:10,border:'1px solid #385363',borderRadius:7,background:'#142632'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}><b style={{color:'#e3edf2'}}>INTELLIGENT PRODUCTION LINE</b><span style={{color:telemetry?.productionAuto?'#5ce0a2':'#8ca4b2'}}>{telemetry?.productionAuto?'AUTO MODE':'MANUAL MODE'}</span></div>
      <div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:8}}>
        <button className="run" onClick={()=>onProductionAction('start','A')} disabled={!running||!engineRef.current}>Auto start</button>
        <button className="secondary" onClick={()=>onProductionAction('resume','A')} disabled={!running||!engineRef.current}>Resume line</button>
        <button className="secondary" onClick={()=>onProductionAction('complete','A')} disabled={!running||!telemetry?.opticalPickup}>Sort to A</button>
        <button className="secondary" onClick={()=>onProductionAction('complete','B')} disabled={!running||!telemetry?.opticalPickup}>Sort to B</button>
        <button className="run" onClick={()=>onRunPickAndPlace('A')} disabled={!running||!telemetry?.opticalPickup||pickAndPlaceRunning||telemetry?.safetyState!=='NORMAL'}>{pickAndPlaceRunning?'Sequence running…':'Auto pick → A'}</button>
        <button className="run" onClick={()=>onRunPickAndPlace('B')} disabled={!running||!telemetry?.opticalPickup||pickAndPlaceRunning||telemetry?.safetyState!=='NORMAL'}>Auto pick → B</button>
        <button className="secondary" onClick={onCancelPickAndPlace} disabled={!pickAndPlaceRunning}>Cancel sequence</button>
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:6,marginTop:9}}>
        {(['opticalInfeed','opticalPickup','opticalExit'] as const).map((key,index)=><div key={key} style={{padding:6,borderRadius:5,background:telemetry?.[key]?'#174b3b':'#20313d',color:telemetry?.[key]?'#75e5b6':'#a4b6c0',textAlign:'center'}}><b>{['INFEED','PICKUP','EXIT'][index]}</b><div>{telemetry?.[key]?'BEAM BLOCKED':'CLEAR'}</div></div>)}
      </div>
      <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:6,marginTop:8}}>
        <span>Detected <b>{telemetry?.packagesDetected??0}</b></span><span>Completed <b>{telemetry?.packagesCompleted??0}</b></span><span>Active ID <b>{telemetry?.activePackageId||'—'}</b></span>
        <span>Bin A <b>{telemetry?.sortBinA??0}</b></span><span>Bin B <b>{telemetry?.sortBinB??0}</b></span><span>Cycle <b>{(telemetry?.cycleTime??0).toFixed(1)} s</b></span>
      </div>
      <small style={{display:'block',marginTop:7,color:'#91a7b5'}}>Optical beams are simulated from package position. Auto mode stops at pickup. Auto pick moves the UR5 through approach, grasp, lift and placement above the destination pads. Simulated bilateral finger contact validates the grasp; cancel or safety trips stop the sequence.</small>
    </div>
    <div style={{display:'flex',gap:7,marginBottom:10}}><button className="run" onClick={toggle} disabled={!engineRef.current}>{running?'Pause physics':'Start physics'}</button><button className="secondary" onClick={reset} disabled={!engineRef.current}>Reset / clear safety</button><button onClick={emergencyStop} disabled={!engineRef.current || !running} style={{background:'#a51f2b',color:'#fff',fontWeight:800}}>EMERGENCY STOP</button></div>
    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:6}}>
      <span>Self collisions <b>{telemetry?.selfCollisionCount??0}</b></span><span>Environment collisions <b>{telemetry?.environmentCollisionCount??0}</b></span><span>Workcell collisions <b>{telemetry?.workcellCollisionCount??0}</b></span>
      <span>Unintended object hits <b>{telemetry?.objectCollisionCount??0}</b></span><span>Gripper/object contacts <b>{telemetry?.intendedGraspContacts??0}</b></span>
      <span>Simulation time <b>{telemetry?telemetry.time.toFixed(2)+' s':'0.00 s'}</b></span><span>Package X <b>{telemetry?telemetry.conveyorPackagePosition[0].toFixed(2)+' m':'—'}</b></span><span>Conveyor <b>{telemetry?.conveyorRunning?'RUNNING':'STOPPED'}</b></span><span>Contact pairs <b>{telemetry?.contacts??0}</b></span>
      <span>Peak joint speed <b>{telemetry?Math.max(...telemetry.jointVelocities.map(Math.abs)).toFixed(1)+' °/s':'—'}</b></span><span>Peak arm torque <b>{telemetry?Math.max(...telemetry.actuatorForces.map(Math.abs)).toFixed(1)+' Nm':'—'}</b></span>
      <span>Jaw opening <b>{telemetry?telemetry.gripperOpening.toFixed(1)+' mm':gripperOpen?'130 mm':'50 mm'}</b></span><span>Jaw force <b>{telemetry?Math.max(...telemetry.gripperForces.map(Math.abs)).toFixed(1)+' N':'—'}</b></span>
      <span>Tool force X/Y/Z <b>{telemetry?telemetry.toolForce.map(v=>v.toFixed(2)).join(' / ')+' N':'—'}</b></span><span>Tool torque X/Y/Z <b>{telemetry?telemetry.toolTorque.map(v=>v.toFixed(3)).join(' / ')+' Nm':'—'}</b></span>
      <span>Left / right pad <b>{telemetry?telemetry.leftPadForce.toFixed(2)+' / '+telemetry.rightPadForce.toFixed(2)+' N':'—'}</b></span><span>Grasp balance <b>{telemetry?(telemetry.graspQuality*100).toFixed(0)+'%':'—'}</b></span>
    </div>
    {telemetry&&<div style={{marginTop:9,padding:8,borderRadius:6,background:'#1c2a35',color:'#c0d0d9'}}><b>COLLISION DIAGNOSTICS</b>{telemetry.collisionEvents.length===0?<div>No classified collision contacts detected.</div>:telemetry.collisionEvents.map((event,index)=><div key={index} style={{marginTop:3,color:event.kind==='GRASP_CONTACT'?'#7ddfba':'#ff9c9c'}}>{event.kind.replace(/_/g,' ')} · {event.geomA} ↔ {event.geomB} · penetration {event.penetration.toFixed(4)} m</div>)}</div>}{telemetry&&<div style={{marginTop:9,padding:8,borderRadius:6,background:telemetry.safetyState==='NORMAL'?'#153b30':'#5a2025',color:telemetry.safetyState==='NORMAL'?'#73e3b1':'#ffd0d0'}}><b>SAFETY: {telemetry.safetyState.replace('_',' ')}</b><div>{telemetry.safetyReason||'All configured simulation thresholds within limits'}</div><div>Tool |F| {telemetry.toolForceMagnitude.toFixed(1)} / 150 N · |T| {telemetry.toolTorqueMagnitude.toFixed(2)} / 25 Nm</div><div>Peak joint torque {telemetry.peakJointTorque.toFixed(1)} / 110 Nm · speed {telemetry.peakJointSpeed.toFixed(1)} / 220 °/s</div></div>}{telemetry&&<div style={{marginTop:9,padding:8,borderRadius:6,background:telemetry.graspStatus==='STABLE_GRASP'?'#153b30':'#1c2a35',color:telemetry.graspStatus==='STABLE_GRASP'?'#73e3b1':'#c0d0d9'}}><b>GRASP CHECK: {telemetry.graspStatus.replace('_',' ')}</b><div style={{marginTop:3}}>Bilateral contact must remain balanced for 0.5 s. Stable timer: {telemetry.graspStableSeconds.toFixed(2)} s</div></div>}{error&&<p style={{color:'#ff9b9b',overflowWrap:'anywhere'}}>{error}</p>}
    <p style={{color:'#849aa8',lineHeight:1.45,marginBottom:0}}>UR5 self-collision + shared MuJoCo workcell collision geometry · workbench, storage, platform, conveyor and parts rack · intended gripper-pad contact excluded from collision trips. Approximate simulation only. Contact pairs include all model contacts, not only object grasp contacts. Approximate geometry and actuator values; not manufacturer-validated or safety-rated.</p>
  </section>
}
