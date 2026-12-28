import { useMemo, type ReactNode } from 'react'
import * as THREE from 'three'
import { useLoader } from '@react-three/fiber'
import { ColladaLoader } from 'three/examples/jsm/loaders/ColladaLoader'

type Props = { joints: number[]; gripperOpen?: boolean }

const MODEL_URLS = [
  '/models/ur5-cb3/Base.dae',
  '/models/ur5-cb3/Shoulder.dae',
  '/models/ur5-cb3/UpperArm.dae',
  '/models/ur5-cb3/Forearm.dae',
  '/models/ur5-cb3/Wrist1.dae',
  '/models/ur5-cb3/Wrist2.dae',
  '/models/ur5-cb3/Wrist3.dae',
]

const URDF_TO_SCENE = new THREE.Matrix4().makeRotationX(-Math.PI / 2)
const SCENE_TO_URDF = URDF_TO_SCENE.clone().transpose()

function scenePosition(x: number, y: number, z: number): [number, number, number] {
  return [x, z, -y]
}

function sceneAxis(x: number, y: number, z: number) {
  return new THREE.Vector3(x, z, -y).normalize()
}

// URDF fixed-axis roll/pitch/yaw, converted from Z-up robot coordinates
// into the Y-up Three.js scene coordinates.
function sceneRpy(roll: number, pitch: number, yaw: number) {
  const sourceRotation = new THREE.Matrix4().makeRotationFromEuler(
    new THREE.Euler(roll, pitch, yaw, 'XYZ'),
  )
  const converted = URDF_TO_SCENE.clone().multiply(sourceRotation).multiply(SCENE_TO_URDF)
  return new THREE.Quaternion().setFromRotationMatrix(converted)
}

function Joint({ xyz, rpy = [0, 0, 0], axis, angle, children }: {
  xyz: [number, number, number]
  rpy?: [number, number, number]
  axis: [number, number, number]
  angle: number
  children: ReactNode
}) {
  const originRotation = useMemo(() => sceneRpy(...rpy), [rpy[0], rpy[1], rpy[2]])
  const jointRotation = useMemo(
    () => new THREE.Quaternion().setFromAxisAngle(sceneAxis(...axis), angle),
    [axis[0], axis[1], axis[2], angle],
  )
  return <group position={scenePosition(...xyz)} quaternion={originRotation}>
    <group quaternion={jointRotation}>{children}</group>
  </group>
}

function Gripper({ open }: { open: boolean }) {
  const gap = open ? 0.046 : 0.012
  const fingerLength = 0.105
  return <group>
    {/* Tool adapter and mounting plate, dimensions in metres. */}
    <mesh position={[0, 0, 0.018]} castShadow receiveShadow>
      <cylinderGeometry args={[0.032, 0.032, 0.012, 40]} />
      <meshStandardMaterial color="#303b45" metalness={0.78} roughness={0.27} />
    </mesh>
    <mesh position={[0, 0, 0.035]} castShadow>
      <boxGeometry args={[0.085, 0.075, 0.022]} />
      <meshStandardMaterial color="#354957" metalness={0.68} roughness={0.3} />
    </mesh>
    <mesh position={[0, 0, 0.049]} castShadow>
      <boxGeometry args={[0.066, 0.056, 0.006]} />
      <meshStandardMaterial color="#16a995" metalness={0.5} roughness={0.32} />
    </mesh>
    {[-1, 1].map(side => (
      <group key={side} position={[side * gap, 0, 0.052]}>
        <mesh position={[0, 0, -fingerLength / 2]} castShadow receiveShadow>
          <boxGeometry args={[0.012, 0.018, fingerLength]} />
          <meshStandardMaterial color="#aeb9c2" metalness={0.68} roughness={0.3} />
        </mesh>
        <mesh position={[-side * 0.007, 0, -fingerLength + 0.012]} castShadow>
          <boxGeometry args={[0.006, 0.022, 0.026]} />
          <meshStandardMaterial color="#263746" roughness={0.55} />
        </mesh>
        <mesh position={[-side * 0.007, 0, -fingerLength + 0.012]}>
          <boxGeometry args={[0.002, 0.018, 0.022]} />
          <meshStandardMaterial color="#16b7a5" roughness={0.65} />
        </mesh>
      </group>
    ))}
  </group>
}

export default function RobotArm({ joints, gripperOpen = true }: Props) {
  const colladas = useLoader(ColladaLoader, MODEL_URLS)
  const [base, shoulder, upperArm, forearm, wrist1, wrist2, wrist3] = useMemo(
    () => colladas.map(model => model.scene.clone(true)),
    [colladas],
  )
  const q = Array.from({ length: 6 }, (_, i) =>
    THREE.MathUtils.degToRad(joints[i] ?? 0),
  )

  return <group>
    {/* The imported CAD links use the URDF link frames. The DAE loader
        normalizes each Z-up asset; joint origins below are the UR5 URDF values. */}
    <primitive object={base} />
    <Joint xyz={[0, 0, 0.089159]} axis={[0, 0, 1]} angle={q[0]}>
      <primitive object={shoulder} />
      <Joint xyz={[0, 0.13585, 0]} rpy={[0, Math.PI / 2, 0]} axis={[0, 1, 0]} angle={q[1]}>
        <primitive object={upperArm} />
        <Joint xyz={[0, -0.1197, 0.425]} axis={[0, 1, 0]} angle={q[2]}>
          <primitive object={forearm} />
          <Joint xyz={[0, 0, 0.39225]} rpy={[0, Math.PI / 2, 0]} axis={[0, 1, 0]} angle={q[3]}>
            <primitive object={wrist1} />
            <Joint xyz={[0, 0.093, 0]} axis={[0, 0, 1]} angle={q[4]}>
              <primitive object={wrist2} />
              <Joint xyz={[0, 0, 0.09465]} axis={[0, 1, 0]} angle={q[5]}>
                <primitive object={wrist3} />
                {/* UR5 tool0/ee frame: 82.3 mm along wrist-3 Y, then 90° yaw. */}
                <Joint xyz={[0, 0.0823, 0]} rpy={[0, 0, Math.PI / 2]} axis={[0, 0, 1]} angle={0}>
                  <Gripper open={gripperOpen} />
                </Joint>
              </Joint>
            </Joint>
          </Joint>
        </Joint>
      </Joint>
    </Joint>
  </group>
}
