import { useMemo } from 'react'
import * as THREE from 'three'
import type { NavigationPoint } from './navigationEngine'

export default function MobileNavigationPath({ path }: { path: NavigationPoint[] }) {
  const geometry = useMemo(() => {
    const points = path.map(point => new THREE.Vector3(point.x, 0.035, point.z))
    const result = new THREE.BufferGeometry()
    result.setFromPoints(points)
    return result
  }, [path])
  if (path.length < 2) return null
  return <line geometry={geometry}><lineBasicMaterial color="#ffb454" linewidth={2} /></line>
}
