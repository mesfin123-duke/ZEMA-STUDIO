import { useMemo } from 'react'
import * as THREE from 'three'
import { calculateUR5 } from './ur5Kinematics'

type Props = { joints: number[]; gripperOpen?: boolean }

function Link({ start, end, radius, color }: {
  start: THREE.Vector3
  end: THREE.Vector3
  radius: number
  color: string
}) {
  const pose = useMemo(() => {
    const delta = end.clone().sub(start)
    return {
      position: start.clone().add(end).multiplyScalar(0.5),
      length: Math.max(delta.length(), 0.001),
      quaternion: new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0), delta.normalize(),
      ),
    }
  }, [start.x,start.y,start.z,end.x,end.y,end.z])
  return <mesh position={pose.position} quaternion={pose.quaternion} castShadow receiveShadow>
    <cylinderGeometry args={[radius, radius, pose.length, 32]} />
    <meshStandardMaterial color={color} metalness={0.62} roughness={0.3} />
  </mesh>
}

function Joint({ position, radius = 0.075 }: { position: THREE.Vector3; radius?: number }) {
  return <mesh position={position} castShadow receiveShadow>
    <sphereGeometry args={[radius, 28, 20]} />
    <meshStandardMaterial color="#aebbc4" metalness={0.72} roughness={0.26} />
  </mesh>
}

function Gripper({ position, quaternion, open }: {
  position: THREE.Vector3
  quaternion: THREE.Quaternion
  open: boolean
}) {
  // Match the MuJoCo gripper slide geometry: 40 mm travel per jaw.
  const gap = open ? 0.075 : 0.035
  return <group position={position} quaternion={quaternion}>
    <mesh position={[0,0,0.025]} castShadow>
      <cylinderGeometry args={[0.052,0.06,0.07,36]} />
      <meshStandardMaterial color="#344957" metalness={0.7} roughness={0.28}/>
    </mesh>
    <mesh position={[0,0,0.075]} castShadow>
      <boxGeometry args={[0.12,0.10,0.035]}/>
      <meshStandardMaterial color="#16a995" metalness={0.5} roughness={0.3}/>
    </mesh>
    {[-1,1].map(side=><group key={side} position={[side*gap,0,-0.025]}>
      <mesh castShadow>
        <boxGeometry args={[0.016,0.036,0.09]}/>
        <meshStandardMaterial color="#c1cbd2" metalness={0.65} roughness={0.3}/>
      </mesh>
      <mesh position={[side*-0.006,0,-0.027]} castShadow>
        <boxGeometry args={[0.008,0.032,0.036]}/>
        <meshStandardMaterial color="#253746" roughness={0.55}/>
      </mesh>
    </group>)}
  </group>
}

export default function RobotArm({ joints, gripperOpen = true }: Props) {
  const model = useMemo(() => calculateUR5(joints), [joints])
  const p = model.jointOrigins
  const tool = p[6]
  return <group>
    {/* Visible, responsive UR5 CB3 kinematic envelope. Link dimensions follow
        the original CB3 DH specification; the model is not manufacturer CAD. */}
    <mesh position={[0,0.045,0]} castShadow receiveShadow>
      <cylinderGeometry args={[0.16,0.18,0.09,48]}/>
      <meshStandardMaterial color="#263b49" metalness={0.68} roughness={0.3}/>
    </mesh>
    <mesh position={[0,0.12,0]} castShadow>
      <cylinderGeometry args={[0.115,0.13,0.07,40]}/>
      <meshStandardMaterial color="#aab7c0" metalness={0.72} roughness={0.27}/>
    </mesh>
    <Link start={p[0].clone().setY(0.14)} end={p[1]} radius={0.105} color="#aebbc4"/>
    <Link start={p[1]} end={p[2]} radius={0.085} color="#16a995"/>
    <Link start={p[2]} end={p[3]} radius={0.067} color="#b7c2ca"/>
    <Link start={p[3]} end={p[4]} radius={0.058} color="#8799a5"/>
    <Link start={p[4]} end={p[5]} radius={0.052} color="#b8c3ca"/>
    <Link start={p[5]} end={p[6]} radius={0.046} color="#8799a5"/>
    {p.slice(1).map((point,i)=><Joint key={i} position={point} radius={i===0?0.09:i===1?0.075:0.055}/>)}
    <Gripper position={tool} quaternion={model.toolQuaternion} open={gripperOpen}/>
  </group>
}
