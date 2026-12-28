import * as THREE from 'three'
import type { CollisionObstacle } from './collisionEngine'

export type CameraDetection = {
  objectId: string
  label: string
  x: number
  z: number
  width: number
  depth: number
  bbox: { x: number; y: number; width: number; height: number }
  confidence: number
  distance: number
}

export type CameraTrack = CameraDetection & {
  trackId: string
  velocityX: number
  velocityZ: number
  age: number
  lastSeen: number
}

export function detectCameraObjects(
  camera: THREE.Camera,
  obstacles: CollisionObstacle[],
  viewport: { width: number; height: number },
): CameraDetection[] {
  camera.updateMatrixWorld(true)
  const cameraPosition = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld)
  const detections: CameraDetection[] = []
  for (const obstacle of obstacles) {
    const points: THREE.Vector3[] = []
    for (const x of [-1, 1]) for (const y of [0, 1]) for (const z of [-1, 1]) {
      points.push(new THREE.Vector3(
        obstacle.x + x * obstacle.width / 2,
        0.04 + y * 0.24,
        obstacle.z + z * obstacle.depth / 2,
      ).project(camera))
    }
    const visible = points.filter(p => p.z >= -1 && p.z <= 1)
    if (visible.length < 2) continue
    const minX = Math.max(-1, Math.min(...visible.map(p => p.x)))
    const maxX = Math.min(1, Math.max(...visible.map(p => p.x)))
    const minY = Math.max(-1, Math.min(...visible.map(p => p.y)))
    const maxY = Math.min(1, Math.max(...visible.map(p => p.y)))
    if (maxX <= minX || maxY <= minY) continue
    const center = new THREE.Vector3(obstacle.x, 0.16, obstacle.z)
    const distance = center.distanceTo(cameraPosition)
    if (distance > 4.5) continue
    detections.push({
      objectId: obstacle.id,
      label: obstacle.name,
      x: obstacle.x,
      z: obstacle.z,
      width: obstacle.width,
      depth: obstacle.depth,
      bbox: {
        x: ((minX + 1) / 2) * viewport.width,
        y: ((1 - maxY) / 2) * viewport.height,
        width: ((maxX - minX) / 2) * viewport.width,
        height: ((maxY - minY) / 2) * viewport.height,
      },
      confidence: Math.max(0.55, Math.min(0.99, 0.97 - distance * 0.035)),
      distance,
    })
  }
  return detections
}

/** Alpha-beta style world-coordinate tracker keyed by simulator object identity. */
export function updateCameraTracks(
  previous: CameraTrack[],
  detections: CameraDetection[],
  timestamp: number,
): CameraTrack[] {
  const dtFor = (track: CameraTrack) => Math.max(0.02, (timestamp - track.lastSeen) / 1000)
  const next = detections.map(detection => {
    const old = previous.find(track => track.objectId === detection.objectId)
    if (!old) {
      return {
        ...detection,
        trackId: 'trk-' + detection.objectId,
        velocityX: 0,
        velocityZ: 0,
        age: 1,
        lastSeen: timestamp,
      }
    }
    const dt = dtFor(old)
    const measuredVX = (detection.x - old.x) / dt
    const measuredVZ = (detection.z - old.z) / dt
    return {
      ...detection,
      bbox: {
        x: old.bbox.x * 0.25 + detection.bbox.x * 0.75,
        y: old.bbox.y * 0.25 + detection.bbox.y * 0.75,
        width: old.bbox.width * 0.25 + detection.bbox.width * 0.75,
        height: old.bbox.height * 0.25 + detection.bbox.height * 0.75,
      },
      trackId: old.trackId,
      velocityX: old.velocityX * 0.65 + measuredVX * 0.35,
      velocityZ: old.velocityZ * 0.65 + measuredVZ * 0.35,
      age: old.age + 1,
      lastSeen: timestamp,
    }
  })
  return [...next, ...previous.filter(track => timestamp - track.lastSeen < 700 && !detections.some(d => d.objectId === track.objectId))]
}
