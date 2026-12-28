import { useEffect, useRef, useState } from 'react'
import { DEFAULT_UR5_ACCELERATION_LIMITS, DEFAULT_UR5_VELOCITY_LIMITS, planJointTrajectory, sampleJointTrajectory, type JointTrajectory } from './trajectoryEngine'

export type TrajectoryRequest = { id: number; target: number[] }
type Props = {
  active: boolean
  joints: number[]
  request: TrajectoryRequest | null
  onJoints: (values: number[]) => void
  onStatus?: (status: string) => void
}

export default function TrajectoryPanel({ active, joints, request, onJoints, onStatus }: Props) {
  const [trajectory, setTrajectory] = useState<JointTrajectory | null>(null)
  const [status, setStatus] = useState('Idle')
  const [progress, setProgress] = useState(0)
  const [duration, setDuration] = useState(0)
  const [paused, setPaused] = useState(false)
  const frameRef = useRef(0)
  const startTimeRef = useRef(0)
  const elapsedBeforePauseRef = useRef(0)
  const trajectoryRef = useRef<JointTrajectory | null>(null)
  const pausedRef = useRef(false)
  const lastRequestRef = useRef(0)

  const updateStatus = (next: string) => { setStatus(next); onStatus?.(next) }
  const start = (plan: JointTrajectory) => {
    cancelAnimationFrame(frameRef.current)
    trajectoryRef.current = plan
    setTrajectory(plan)
    setDuration(plan.duration)
    setProgress(0)
    setPaused(false)
    pausedRef.current = false
    elapsedBeforePauseRef.current = 0
    startTimeRef.current = performance.now()
    updateStatus('Running')
    const tick = (now: number) => {
      if (pausedRef.current || !trajectoryRef.current) return
      const elapsed = (now - startTimeRef.current) / 1000
      const sample = sampleJointTrajectory(trajectoryRef.current, elapsed)
      onJoints(sample.positions)
      setProgress(sample.progress)
      if (sample.progress >= 1) {
        trajectoryRef.current = null
        setTrajectory(null)
        updateStatus('Completed')
        return
      }
      frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
  }
  const cancel = (label = 'Cancelled') => {
    cancelAnimationFrame(frameRef.current)
    trajectoryRef.current = null
    setTrajectory(null)
    setPaused(false)
    pausedRef.current = false
    elapsedBeforePauseRef.current = 0
    updateStatus(label)
  }
  useEffect(() => {
    if (!active || !request || request.id === lastRequestRef.current) return
    lastRequestRef.current = request.id
    try {
      const plan = planJointTrajectory(request.target, request.target, [], [], [])
      void plan
    } catch { /* The validated plan below uses the current joint state. */ }
    try {
      const plan = planJointTrajectory(joints, request.target, Array.from({ length: 6 }, () => [-360, 360] as [number, number]))
      start(plan)
    } catch (error) {
      updateStatus(error instanceof Error ? error.message : 'Trajectory planning failed')
    }
  }, [active, request])
  useEffect(() => () => cancelAnimationFrame(frameRef.current), [])
  if (!active) return null

  const pause = () => {
    if (!trajectoryRef.current || pausedRef.current) return
    elapsedBeforePauseRef.current = Math.min(trajectoryRef.current.duration, (performance.now() - startTimeRef.current) / 1000)
    pausedRef.current = true
    setPaused(true)
    cancelAnimationFrame(frameRef.current)
    updateStatus('Paused')
  }
  const resume = () => {
    if (!trajectoryRef.current || !pausedRef.current) return
    pausedRef.current = false
    setPaused(false)
    startTimeRef.current = performance.now() - elapsedBeforePauseRef.current * 1000
    updateStatus('Running')
    const tick = (now: number) => {
      if (pausedRef.current || !trajectoryRef.current) return
      const sample = sampleJointTrajectory(trajectoryRef.current, (now - startTimeRef.current) / 1000)
      onJoints(sample.positions)
      setProgress(sample.progress)
      if (sample.progress >= 1) {
        trajectoryRef.current = null
        setTrajectory(null)
        updateStatus('Completed')
        return
      }
      frameRef.current = requestAnimationFrame(tick)
    }
    frameRef.current = requestAnimationFrame(tick)
  }
  return <section style={{ margin: '12px 0', padding: 12, border: '1px solid #2c4555', borderRadius: 9, background: '#101b25', color: '#b9cbd6', fontSize: 11 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}><b style={{ color: '#e2edf3', letterSpacing: 1 }}>JOINT TRAJECTORY · PHASE 2.2</b><span>{status}</span></div>
    <div style={{ height: 6, background: '#243746', borderRadius: 6, overflow: 'hidden', marginBottom: 8 }}><div style={{ width: (progress * 100) + '%', height: '100%', background: '#51c6a5' }} /></div>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 9 }}><span>Progress {(progress * 100).toFixed(0)}%</span><span>Duration {duration.toFixed(2)} s</span></div>
    <div style={{ display: 'flex', gap: 7 }}>
      <button className="run" onClick={paused ? resume : pause} disabled={!trajectory}>{paused ? 'Resume' : 'Pause'}</button>
      <button className="secondary" onClick={() => cancel()} disabled={!trajectory}>Cancel</button>
    </div>
    <p style={{ color: '#849aa8', lineHeight: 1.45, marginBottom: 0 }}>Quintic joint-space interpolation · UR5 default limits: 90–120°/s and 180–240°/s². Limits are configurable in the trajectory engine source; not controller-certified.</p>
  </section>
}
