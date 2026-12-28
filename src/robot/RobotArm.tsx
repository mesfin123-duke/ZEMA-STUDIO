import { useMemo } from 'react'
import * as THREE from 'three'

export default function RobotArm({ joints }: { joints: number[] }) {
  const a = useMemo(() => joints.map(v => THREE.MathUtils.degToRad(v)), [joints])
  const metal = (color: string) => <meshStandardMaterial color={color} metalness={0.68} roughness={0.28} />
  return <group position={[0, 0.12, 0]}>
    <mesh position={[0, .1, 0]} castShadow receiveShadow><cylinderGeometry args={[.75, .82, .2, 40]} />{metal('#26384a')}</mesh>
    <mesh position={[0, .22, 0]}><cylinderGeometry args={[.46, .46, .08, 32]} />{metal('#17b8a5')}</mesh>
    <group position={[0, .32, 0]} rotation={[0, a[0], 0]}>
      <mesh><sphereGeometry args={[.2, 24, 24]} />{metal('#718397')}</mesh>
      <group position={[0, .18, 0]} rotation={[0, 0, a[1]]}>
        <mesh position={[0, .58, 0]} castShadow><cylinderGeometry args={[.14, .18, 1.16, 24]} />{metal('#e1e8ef')}</mesh>
        <group position={[0, 1.16, 0]} rotation={[0, 0, a[2]]}>
          <mesh><sphereGeometry args={[.17, 24, 24]} />{metal('#718397')}</mesh>
          <mesh position={[0, .48, 0]} castShadow><cylinderGeometry args={[.11, .14, .96, 24]} />{metal('#cbd5df')}</mesh>
          <group position={[0, .96, 0]} rotation={[0, 0, a[3]]}>
            <mesh><sphereGeometry args={[.14, 24, 24]} />{metal('#718397')}</mesh>
            <mesh position={[0, .24, 0]}><cylinderGeometry args={[.09, .11, .48, 20]} />{metal('#e1e8ef')}</mesh>
            <group position={[0, .48, 0]} rotation={[0, a[4], a[5]]}>
              <mesh castShadow><boxGeometry args={[.24, .22, .24]} />{metal('#17b8a5')}</mesh>
              <mesh position={[0, .2, 0]}><boxGeometry args={[.3, .08, .14]} />{metal('#94a3b8')}</mesh>
            </group>
          </group>
        </group>
      </group>
    </group>
  </group>
}