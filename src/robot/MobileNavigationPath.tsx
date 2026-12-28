import { useMemo } from 'react'
import * as THREE from 'three'
import type { NavigationPoint } from './navigationEngine'

export default function MobileNavigationPath({ path }: { path: NavigationPoint[] }) {
  const line = useMemo(() => {
    const points = path.map(point => new THREE.Vector3(point.x, 0.035, point.z))
    const geometry = new THREE.BufferGeometry().setFromPoints(points)
    const material = new THREE.LineBasicMaterial({ color: '#ffb454' })
    return new THREE.Line(geometry, material)
  }, [path])
  if (path.length < 2) return null
  return <primitive object={line} />
}
