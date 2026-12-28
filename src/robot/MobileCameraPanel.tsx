import { useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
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

export default function MobileCameraPanel({ active, pose, obstacles }: {
  active: boolean
  pose: MobilePose
  obstacles: DynamicObstacle[]
  onTracks: (tracks: CameraTrack[]) => void
}) {
  const [tracks, setTracks] = useState<CameraTrack[]>([])
  const cameraTracks = tracks.filter(track => performance.now() - track.lastSeen < 700)
  return <section className="camera-panel">
    <div className="camera-heading"><b>ROBOT RGB CAMERA</b><span>{active ? 'LIVE · 10 FPS PERCEPTION' : 'MOBILE ROBOT ONLY'}</span></div>
    <div className="camera-feed">
      {active ? <>
        <Canvas camera={{ position: [0, 0.48, 0], fov: 72, near: 0.04, far: 5 }} dpr={[1, 1.5]}>
          <CameraScene pose={pose} obstacles={obstacles} onTracks={(next) => { setTracks(next); onTracks(next) }}/>
        </Canvas>
        <div className="camera-overlay">
          {cameraTracks.map(track => <div key={track.trackId} className="camera-box" style={{
            left: track.bbox.x * 100 + '%',
            top: track.bbox.y * 100 + '%',
            width: track.bbox.width * 100 + '%',
            height: track.bbox.height * 100 + '%',
          }}><span>{track.label} · {(track.confidence * 100).toFixed(0)}%</span></div>)}
          <span className="camera-crosshair">+</span>
        </div>
      </> : <div className="camera-placeholder">Select Differential Drive to activate the robot camera.</div>}
    </div>
    <div className="camera-tracks">
      <div><b>{cameraTracks.length}</b><small>VISIBLE TRACKS</small></div>
      {cameraTracks.slice(0, 3).map(track => <div key={track.trackId} className="track-row">
        <span>{track.label}</span><small>{track.distance.toFixed(2)} m · vx {track.velocityX.toFixed(2)} m/s</small>
      </div>)}
      {!cameraTracks.length && <small className="camera-empty">No objects currently in camera view.</small>}
    </div>
  </section>
}
