import { useEffect, useRef, useState } from 'react'
import { ZemaMuJoCoUR5, type UR5PhysicsTelemetry } from './mujocoUR5Engine'

export default function MuJoCoUR5PhysicsPanel({active,joints,onJoints,onRunningChange}:{active:boolean;joints:number[];onJoints:(values:number[])=>void;onRunningChange:(running:boolean)=>void}) {
  const engineRef=useRef<ZemaMuJoCoUR5|null>(null)
  const runningRef=useRef(false)
  const targetRef=useRef(joints)
  // Physics feedback updates the displayed joint state every frame. Do not
  // mistake that feedback for a new user command and overwrite the targets.
  const lastPhysicsOutputRef=useRef<number[]|null>(null)
  const [running,setRunning]=useState(false)
  const [status,setStatus]=useState('Loading MuJoCo WebAssembly…')
  const [telemetry,setTelemetry]=useState<UR5PhysicsTelemetry|null>(null)
  const [error,setError]=useState('')
  if (lastPhysicsOutputRef.current !== joints) targetRef.current=joints
  useEffect(()=>{
    if(!active)return
    let cancelled=false,frame=0,previous=0
    let engine:ZemaMuJoCoUR5|null=null
    setStatus('Compiling six-joint UR5 CB3 dynamics model…')
    void ZemaMuJoCoUR5.create(targetRef.current).then(created=>{
      if(cancelled){created.dispose();return}
      engine=created;engineRef.current=created;setStatus('MuJoCo ready · six actuated revolute joints')
      const animate=(now:number)=>{
        if(cancelled)return
        if(runningRef.current&&engine){
          const dt=previous?Math.min((now-previous)/1000,0.05):1/60
          engine.setTargets(targetRef.current)
          const result=engine.step(dt)
          lastPhysicsOutputRef.current=result.joints
          onJoints(result.joints);setTelemetry(result.telemetry)
        }
        previous=now;frame=requestAnimationFrame(animate)
      }
      frame=requestAnimationFrame(animate)
    }).catch(reason=>{if(!cancelled){setError(reason instanceof Error?reason.message:String(reason));setStatus('MuJoCo failed to initialize')}})
    return ()=>{cancelled=true;cancelAnimationFrame(frame);runningRef.current=false;setRunning(false);onRunningChange(false);engine?.dispose();engineRef.current=null}
  },[active,onJoints,onRunningChange])
  const toggle=()=>{const next=!runningRef.current;runningRef.current=next;setRunning(next);onRunningChange(next);setStatus(next?'UR5 rigid-body dynamics running':'Physics paused')}
  const reset=()=>{engineRef.current?.reset(targetRef.current);setTelemetry(null);setStatus('Physics state reset')}
  if(!active)return null
  return <section style={{margin:'12px 0',padding:12,border:'1px solid #2c4555',borderRadius:9,background:'#101b25',color:'#b9cbd6',fontSize:11}}>
    <div style={{display:'flex',justifyContent:'space-between',gap:8,alignItems:'center',marginBottom:9}}><b style={{color:'#e2edf3',letterSpacing:1}}>UR5 CB3 · MUJOCO DYNAMICS</b><span style={{color:error?'#ff8f8f':running?'#5ce0a2':'#8ca4b2'}}>{running?'● RUNNING':'● PAUSED'}</span></div>
    <div style={{marginBottom:9}}>{status}</div>
    <div style={{display:'flex',gap:7,marginBottom:10}}><button className="run" onClick={toggle} disabled={!engineRef.current}>{running?'Pause physics':'Start physics'}</button><button className="secondary" onClick={reset} disabled={!engineRef.current}>Reset physics</button></div>
    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:6}}>
      <span>Simulation time <b>{telemetry?telemetry.time.toFixed(2)+' s':'0.00 s'}</b></span><span>Contacts <b>{telemetry?.contacts??0}</b></span>
      <span>Peak joint speed <b>{telemetry?Math.max(...telemetry.jointVelocities.map(Math.abs)).toFixed(1)+' °/s':'—'}</b></span><span>Peak motor torque <b>{telemetry?Math.max(...telemetry.actuatorForces.map(Math.abs)).toFixed(1)+' Nm':'—'}</b></span>
    </div>
    {error&&<p style={{color:'#ff9b9b',overflowWrap:'anywhere'}}>{error}</p>}
    <p style={{color:'#849aa8',lineHeight:1.45,marginBottom:0}}>Six revolute joints · gravity · link inertia · torque-limited position servos · contact solver. Approximate MJCF geometry and inertias; not manufacturer-validated CB3 dynamics.</p>
  </section>
}
