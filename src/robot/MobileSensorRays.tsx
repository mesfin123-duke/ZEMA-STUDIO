import { useMemo } from 'react'
import * as THREE from 'three'
import type { MobilePose } from './mobileDrive'
import type { LidarReading } from './sensorEngine'

export default function MobileSensorRays({ pose, readings }: { pose: MobilePose; readings: LidarReading[] }) {
  const geometry = useMemo(() => {
    const points: number[] = []
    for (const reading of readings) {
      const angle = pose.heading + reading.angle * Math.PI / 180
      points.push(pose.x, 0.055, pose.z, pose.x + Math.sin(angle) * reading.distance, 0.055, pose.z + Math.cos(angle) * reading.distance)
    }
    const result = new THREE.BufferGeometry()
    result.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    return result
  }, [pose.x, pose.z, pose.heading, readings])
  return <lineSegments geometry={geometry}><lineBasicMaterial color="#36d6bd" transparent opacity={0.72} /></lineSegments>
}
