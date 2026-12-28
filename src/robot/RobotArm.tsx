import { useMemo } from 'react'
import * as THREE from 'three'
import { calculateUR5 } from './ur5Kinematics'

type Props = { joints: number[]; gripperOpen?: boolean }

const COLORS = {
  base: '#263746',
  shell: '#aeb9c2',
  arm: '#8496a5',
  dark: '#263746',
  trim: '#d9e0e5',
  accent: '#16b7a5',
  black: '#17232e',
}

function orientY(start: THREE.Vector3, end: THREE.Vector3) {
  const direction = end.clone().sub(start)
  return {
    length: Math.max(direction.length(), 0.001),
    midpoint: start.clone().add(end).multiplyScalar(0.5),
    quaternion: new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.normalize(),
    ),
  }
}

function ArmLink({ start, end, index }: {
  start: THREE.Vector3
  end: THREE.Vector3
  index: number
}) {
  const pose = useMemo(() => orientY(start, end), [start, end])
  const upper = index === 1
  const radius = upper ? 0.066 : index === 2 ? 0.052 : 0.039
  const trimRadius = radius * 1.045
  return <group position={pose.midpoint} quaternion={pose.quaternion}>
    <mesh castShadow receiveShadow>
      <cylinderGeometry args={[radius * 0.88, radius, pose.length * 0.91, 40, 1]} />
      <meshStandardMaterial color={upper ? COLORS.arm : COLORS.shell} metalness={0.48} roughness={0.34} />
    </mesh>
    <mesh position={[0, pose.length * 0.43, 0]} castShadow>
      <cylinderGeometry args={[trimRadius, trimRadius * 0.96, pose.length * 0.08, 40]} />
      <meshStandardMaterial color={COLORS.trim} metalness={0.58} roughness={0.28} />
    </mesh>
    <mesh position={[0, -pose.length * 0.43, 0]} castShadow>
      <cylinderGeometry args={[trimRadius * 0.96, trimRadius, pose.length * 0.08, 40]} />
      <meshStandardMaterial color={COLORS.dark} metalness={0.62} roughness={0.3} />
    </mesh>
    {upper && <mesh position={[0, 0, radius * 0.82]} castShadow>
      <boxGeometry args={[radius * 1.3, pose.length * 0.62, radius * 0.32]} />
      <meshStandardMaterial color="#738796" metalness={0.4} roughness={0.4} />
    </mesh>}
  </group>
}

function JointHousing({ position, radius, index }: {
  position: THREE.Vector3
  radius: number
  index: number
}) {
  return <group position={position}>
    <mesh castShadow receiveShadow>
      <sphereGeometry args={[radius, 32, 24]} />
      <meshStandardMaterial color={index < 2 ? COLORS.shell : COLORS.arm} metalness={0.56} roughness={0.3} />
    </mesh>
    <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
      <cylinderGeometry args={[radius * 0.82, radius * 0.82, radius * 0.72, 32]} />
      <meshStandardMaterial color={COLORS.dark} metalness={0.7} roughness={0.26} />
    </mesh>
    <mesh rotation={[Math.PI / 2, 0, 0]}>
      <cylinderGeometry args={[radius * 0.56, radius * 0.56, radius * 0.76, 32]} />
      <meshStandardMaterial color={index === 5 ? COLORS.accent : COLORS.trim} metalness={0.65} roughness={0.25} />
    </mesh>
  </group>
}

export default function RobotArm({ joints, gripperOpen = true }: Props) {
  const model = useMemo(() => calculateUR5(joints), [joints])
  const points = model.jointOrigins

  return <group>
    {/* CB3-style pedestal and rotating base stack */}
    <mesh position={[0, 0.025, 0]} castShadow receiveShadow>
      <cylinderGeometry args={[0.105, 0.12, 0.05, 48]} />
      <meshStandardMaterial color={COLORS.black} metalness={0.72} roughness={0.3} />
    </mesh>
    <mesh position={[0, 0.075, 0]} castShadow>
      <cylinderGeometry args={[0.092, 0.105, 0.055, 48]} />
      <meshStandardMaterial color={COLORS.base} metalness={0.58} roughness={0.32} />
    </mesh>
    <mesh position={[0, 0.112, 0]} castShadow>
      <cylinderGeometry args={[0.074, 0.074, 0.022, 48]} />
      <meshStandardMaterial color={COLORS.trim} metalness={0.62} roughness={0.28} />
    </mesh>
    <mesh position={[0, 0.15, 0]} castShadow>
      <cylinderGeometry args={[0.065, 0.072, 0.065, 40]} />
      <meshStandardMaterial color={COLORS.shell} metalness={0.48} roughness={0.34} />
    </mesh>

    {/* Six-axis arm castings follow the DH joint origins. */}
    {points.slice(0, 6).map((point, index) => (
      <ArmLink key={`link-${index}`} start={point} end={points[index + 1]} index={index} />
    ))}
    {points.slice(1, 7).map((point, index) => (
      <JointHousing
        key={`joint-${index}`}
        position={point}
        radius={index === 0 ? 0.079 : index === 1 ? 0.073 : index < 3 ? 0.056 : 0.043}
        index={index}
      />
    ))}

    {/* Wrist flange and tool mounting face */}
    <group position={model.endEffector} quaternion={model.toolQuaternion}>
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.034, 0.041, 0.035, 40]} />
        <meshStandardMaterial color={COLORS.dark} metalness={0.7} roughness={0.28} />
      </mesh>
      <mesh position={[0, 0, 0.022]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.027, 0.027, 0.012, 40]} />
        <meshStandardMaterial color={COLORS.trim} metalness={0.72} roughness={0.24} />
      </mesh>
      <mesh position={[0, 0, 0.03]}>
        <cylinderGeometry args={[0.012, 0.012, 0.006, 24]} />
        <meshStandardMaterial color={COLORS.accent} metalness={0.5} roughness={0.3} />
      </mesh>
      {/* Visual parallel-jaw gripper attached to the UR5 tool flange. */}
      <group position={[0, 0, 0.065]}>
        <mesh position={[0, 0, 0.018]} castShadow>
          <boxGeometry args={[0.105, 0.09, 0.035]} />
          <meshStandardMaterial color="#344958" metalness={0.72} roughness={0.28} />
        </mesh>
        <mesh position={[0, 0, 0.041]} castShadow>
          <boxGeometry args={[0.075, 0.07, 0.012]} />
          <meshStandardMaterial color="#16b7a5" metalness={0.55} roughness={0.3} />
        </mesh>
        {[-1, 1].map(side => <group key={side} position={[side * (gripperOpen ? 0.075 : 0.035), 0, -0.025]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.016, 0.036, 0.09]} />
            <meshStandardMaterial color="#aeb9c2" metalness={0.65} roughness={0.3} />
          </mesh>
          <mesh position={[-side * 0.006, 0, -0.027]} castShadow>
            <boxGeometry args={[0.008, 0.032, 0.036]} />
            <meshStandardMaterial color="#263746" metalness={0.35} roughness={0.55} />
          </mesh>
          <mesh position={[-side * 0.006, 0, -0.027]}>
            <boxGeometry args={[0.008, 0.032, 0.036]} />
            <meshStandardMaterial color="#16b7a5" roughness={0.65} />
          </mesh>
        </group>)}
      </group>
    </group>
    <axesHelper args={[0.13]} position={model.endEffector} />
  </group>
}
