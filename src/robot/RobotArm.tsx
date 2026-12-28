import { useMemo } from 'react'
import * as THREE from 'three'
import { calculateUR5 } from './ur5Kinematics'

type Props = { joints: number[] }

function Link({ start, end, radius, color }: {
  start: THREE.Vector3
  end: THREE.Vector3
  radius: number
  color: string
}) {
  const direction = useMemo(() => end.clone().sub(start), [start, end])
  const midpoint = useMemo(() => start.clone().add(end).multiplyScalar(0.5), [start, end])
  const quaternion = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize()),
    [direction],
  )
  return <mesh position={midpoint} quaternion={quaternion} castShadow receiveShadow>
    <cylinderGeometry args={[radius, radius, Math.max(direction.length(), 0.001), 24]} />
    <meshStandardMaterial color={color} metalness={0.68} roughness={0.28} />
  </mesh>
}

export default function RobotArm({ joints }: Props) {
  const model = useMemo(() => calculateUR5(joints), [joints])
  const points = model.jointOrigins

  return <group>
    <mesh position={[0, 0.035, 0]} castShadow receiveShadow>
      <cylinderGeometry args={[0.105, 0.12, 0.07, 40]} />
      <meshStandardMaterial color="#26384a" metalness={0.68} roughness={0.28} />
    </mesh>
    <mesh position={[0, 0.078, 0]}>
      <cylinderGeometry args={[0.068, 0.068, 0.018, 32]} />
      <meshStandardMaterial color="#17b8a5" metalness={0.55} roughness={0.3} />
    </mesh>
    {points.slice(0, 6).map((point, index) => (
      <Link key={`link-${index}`} start={point} end={points[index + 1]} radius={index < 2 ? 0.052 : 0.035} color={index % 2 ? '#d5dee7' : '#8496a8'} />
    ))}
    {points.slice(1).map((point, index) => (
      <mesh key={`joint-${index}`} position={point} castShadow>
        <sphereGeometry args={[index === 5 ? 0.047 : 0.055, 24, 24]} />
        <meshStandardMaterial color={index === 5 ? '#17b8a5' : '#52677b'} metalness={0.72} roughness={0.25} />
      </mesh>
    ))}
    <mesh position={model.endEffector}>
      <sphereGeometry args={[0.018, 16, 16]} />
      <meshBasicMaterial color="#48e0c8" />
    </mesh>
    <axesHelper args={[0.13]} position={model.endEffector} />
  </group>
}
