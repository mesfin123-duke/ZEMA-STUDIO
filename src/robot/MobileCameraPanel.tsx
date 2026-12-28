import { useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { COLLISION_OBSTACLES } from './collisionEngine'
import type { DynamicObstacle } from './dynamicObstacleEngine'
import { detectCameraObjects, updateCameraTracks, type CameraTrack } from './cameraVisionEngine'
import type { MobilePose } from './mobileDrive'

function CameraScene({ pose, obstacles, onTracks }: {
  pose: MobilePose
  obstacles: DynamicObstacle[]
  onTracks: (tracks: CameraTrack[]) => void
}) {
  const { camera, size } = useThree()
  const tracksRef = useRef<CameraTrack[]>([])
  const lastFrameRef = useRef(0)
  useFrame(() => {
    const directionX = Math.sin(pose.heading)
    const directionZ = Math.cos(pose.heading)
    camera.position.set(pose.x, 0.48, pose.z)
    camera.lookAt(pose.x + directionX * 2, 0.28, pose.z + directionZ * 2)
    camera.updateProjectionMatrix()
    const now = performance.now()
    if (now - lastFrameRef.current < 110) return
    lastFrameRef.current = now
    const detections = detectCameraObjects(camera, [...COLLISION_OBSTACLES, ...obstacles], size)
    tracksRef.current = updateCameraTracks(tracksRef.current, detections, now)
    onTracks(tracksRef.current)
  })
  return <>
    <color attach="background" args={['#111b26']} />
    <ambientLight intensity={1.1} />
    <directionalLight position={[2, 5, 1]} intensity={1.5} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
      <planeGeometry args={[4, 4]} />
      <meshStandardMaterial color="#263542" />
    </mesh>
    {[...COLLISION_OBSTACLES, ...obstacles].map(item => <mesh key={item.id} position={[item.x, 0.13, item.z]}>
      <boxGeometry args={[item.width, 0.26, item.depth]} />
      <meshStandardMaterial color={'dynamic' in item && item.dynamic ? '#e49a42' : '#607d91'} roughness={0.8} />
    </mesh>)}
  </>
}

export default function MobileCameraPanel({ active, pose, obstacles, onTracks }: {
  active: boolean
  pose: MobilePose
  obstacles: DynamicObstacle[]
  onTracks: (tracks: CameraTrack[]) => void
}) {
  const [tracks, setTracks] = useState<CameraTrack[]>([])
  const cameraTracks = tracks.filter(track => performance.now() - track.lastSeen < 700)
  return <section style={{ margin: '14px 0', padding: 0, border: '1px solid #263747', borderRadius: 9, overflow: 'hidden', background: '#101a24' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 11px', fontSize: 10, letterSpacing: 1, color: '#a9bdca' }}>
      <b>ROBOT RGB CAMERA</b><span style={{ color: active ? '#5bd6a0' : '#8496a3' }}>{active ? 'LIVE · VIRTUAL' : 'MOBILE ROBOT ONLY'}</span>
    </div>
    <div style={{ position: 'relative', width: '100%', height: 174, background: '#111b26' }}>
      {active ? <>
        <Canvas camera={{ position: [0, 0.48, 0], fov: 72, near: 0.04, far: 5 }} dpr={[1, 1.5]}>
          <CameraScene pose={pose} obstacles={obstacles} onTracks={(next) => { setTracks(next); onTracks(next) }}/>
        </Canvas>
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
          {cameraTracks.map(track => <div key={track.trackId} style={{
            position: 'absolute', boxSizing: 'border-box', border: '1px solid #52e3ad',
            left: track.bbox.x * 100 + '%', top: track.bbox.y * 100 + '%',
            width: track.bbox.width * 100 + '%', height: track.bbox.height * 100 + '%',
          }}><span style={{ position: 'absolute', left: -1, top: -15, whiteSpace: 'nowrap', background: '#123c35', color: '#b9ffe4', padding: '2px 4px', fontSize: 9 }}>{track.label} {(track.confidence * 100).toFixed(0)}%</span></div>)}
          <span style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', color: '#a5c8d8', opacity: 0.6 }}>+</span>
          <span style={{ position: 'absolute', right: 7, bottom: 5, color: '#70e6b3', fontSize: 9 }}>● PERCEPTION ACTIVE</span>
        </div>
      </> : <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: '#8295a3', fontSize: 11 }}>Select Differential Drive to activate the robot camera.</div>}
    </div>
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '9px 11px', fontSize: 10, color: '#9eb2bf' }}>
      <b style={{ color: '#63ddb0' }}>{cameraTracks.length} VISIBLE TRACKS</b>
      {cameraTracks.slice(0, 3).map(track => <span key={track.trackId}>{track.label} · {track.distance.toFixed(2)} m · vx {track.velocityX.toFixed(2)}</span>)}
      {!cameraTracks.length && <span>No objects currently in camera view.</span>}
    </div>
  </section>
}
