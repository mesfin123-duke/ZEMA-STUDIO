import { useEffect, useRef, useState } from 'react'
import { ZemaMuJoCoMobile, type PhysicsTelemetry } from './mujocoMobileEngine'
import type { MobilePose } from './mobileDrive'

export default function MuJoCoPhysicsPanel({ active, wheelSpeeds, onPose, onRunningChange }: {
  active: boolean
  wheelSpeeds: [number, number]
  onPose: (pose: MobilePose) => void
  onRunningChange: (running: boolean) => void
}) {
  const engineRef = useRef<ZemaMuJoCoMobile | null>(null)
  const runningRef = useRef(false)
  const wheelRef = useRef(wheelSpeeds)
  const [status, setStatus] = useState('Loading MuJoCo WebAssembly…')
  const [running, setRunning] = useState(false)
  const [telemetry, setTelemetry] = useState<PhysicsTelemetry | null>(null)
  const [error, setError] = useState('')
  wheelRef.current = wheelSpeeds

  useEffect(() => {
    if (!active) return
    let cancelled = false
    let frame = 0
    let previous = 0
    let engine: ZemaMuJoCoMobile | null = null
    setStatus('Loading official MuJoCo WASM engine…')
    void ZemaMuJoCoMobile.create().then(created => {
      if (cancelled) { created.dispose(); return }
      engine = created
      engineRef.current = created
      setStatus('MuJoCo ready · rigid-body dynamics and contact solver')
      const animate = (now: number) => {
        if (cancelled) return
        if (runningRef.current && engine) {
          const dt = previous ? Math.min((now - previous) / 1000, 0.05) : 1 / 60
          engine.setWheelSpeeds(wheelRef.current[0], wheelRef.current[1])
          const result = engine.step(dt)
          onPose(result.pose)
          setTelemetry(result.telemetry)
        }
        previous = now
        frame = requestAnimationFrame(animate)
      }
      frame = requestAnimationFrame(animate)
    }).catch(reason => {
      if (!cancelled) {
        const message = reason instanceof Error ? reason.message : String(reason)
        setError(message)
        setStatus('MuJoCo failed to initialize')
      }
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      runningRef.current = false
      setRunning(false)
      onRunningChange(false)
      engine?.dispose()
      engineRef.current = null
    }
  }, [active, onPose, onRunningChange])

  const toggle = () => {
    const next = !runningRef.current
    runningRef.current = next
    setRunning(next)
    onRunningChange(next)
    setStatus(next ? 'Physics simulation running' : 'Physics paused')
  }
  const reset = () => {
    engineRef.current?.reset()
    setTelemetry(null)
    onPose({ x: 0, z: 0, heading: 0 })
    setStatus('Physics state reset')
  }

  if (!active) return null
  return <section style={{ margin: '12px 0', padding: 12, border: '1px solid #2c4555', borderRadius: 9, background: '#101b25', color: '#b9cbd6', fontSize: 11 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center', marginBottom: 9 }}>
      <b style={{ color: '#e2edf3', letterSpacing: 1 }}>MUJOCO PHYSICS ENGINE</b>
      <span style={{ color: error ? '#ff8f8f' : running ? '#5ce0a2' : '#8ca4b2' }}>{running ? '● RUNNING' : '● PAUSED'}</span>
    </div>
    <div style={{ marginBottom: 9 }}>{status}</div>
    <div style={{ display: 'flex', gap: 7, marginBottom: 10 }}>
      <button className="run" onClick={toggle} disabled={!engineRef.current}>{running ? 'Pause physics' : 'Start physics'}</button>
      <button className="secondary" onClick={reset} disabled={!engineRef.current}>Reset physics</button>
    </div>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
      <span>Simulation time <b>{telemetry ? telemetry.time.toFixed(2) + ' s' : '0.00 s'}</b></span>
      <span>Contacts <b>{telemetry?.contacts ?? 0}</b></span>
      <span>Base height <b>{telemetry ? telemetry.height.toFixed(3) + ' m' : '—'}</b></span>
      <span>Wheel speed <b>{telemetry ? telemetry.leftWheelSpeed.toFixed(1) + ' / ' + telemetry.rightWheelSpeed.toFixed(1) : '—'}</b></span>
    </div>
    {error && <p style={{ color: '#ff9b9b', overflowWrap: 'anywhere', marginBottom: 0 }}>{error}</p>}
    <p style={{ color: '#849aa8', lineHeight: 1.45, marginBottom: 0 }}>Official MuJoCo WebAssembly · gravity · rigid-body inertia · wheel motors · ground contact · obstacle collision. This physics mode currently drives the differential-drive model only.</p>
  </section>
}
