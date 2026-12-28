import { useMemo } from 'react'
import * as THREE from 'three'
import RobotArm from './RobotArm'

export type RobotKind = 'ur5' | 'planar2r' | 'mobile'
export type MobilePose = { x: number; z: number; heading: number }

function Link({ start, end, radius = 0.045, color = '#9aaab5' }: { start: THREE.Vector3; end: THREE.Vector3; radius?: number; color?: string }) {
  const pose = useMemo(() => {
    const direction = end.clone().sub(start)
    return { midpoint: start.clone().add(end).multiplyScalar(.5), length: Math.max(direction.length(), .001), rotation: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()) }
  }, [start, end])
  return <mesh position={pose.midpoint} quaternion={pose.rotation} castShadow receiveShadow>
    <cylinderGeometry args={[radius, radius, pose.length, 28]} />
    <meshStandardMaterial color={color} metalness={.45} roughness={.35} />
  </mesh>
}

function Planar2R({ joints }: { joints: number[] }) {
  const a = THREE.MathUtils.degToRad(joints[0] ?? 0)
  const b = THREE.MathUtils.degToRad(joints[1] ?? 0)
  const p0 = new THREE.Vector3(0, .16, 0)
  const p1 = new THREE.Vector3(Math.sin(a) * .48, .16, Math.cos(a) * .48)
  const p2 = new THREE.Vector3(p1.x + Math.sin(a + b) * .38, .16, p1.z + Math.cos(a + b) * .38)
  return <group>
    <mesh position={[0, .07, 0]} castShadow><cylinderGeometry args={[.14, .16, .12, 36]}/><meshStandardMaterial color="#344958" metalness={.5}/></mesh>
    <Link start={p0} end={p1} radius={.055} color="#16a995"/>
    <Link start={p1} end={p2} radius={.043} color="#b2c0c9"/>
    {[p0,p1,p2].map((p,i)=><mesh key={i} position={p} castShadow><sphereGeometry args={[i===0?.09:.065,24,18]}/><meshStandardMaterial color={i===2?'#16a995':'#d0d8de'} metalness={.55}/></mesh>)}
    <mesh position={p2}><sphereGeometry args={[.035,16,12]}/><meshStandardMaterial color="#ffb454"/></mesh>
  </group>
}

function MobileRobot({ pose }: { pose: MobilePose }) {
  return <group position={[pose.x, 0, pose.z]} rotation={[0, pose.heading, 0]}>
    <mesh position={[0,.13,0]} castShadow receiveShadow><boxGeometry args={[.38,.18,.48]}/><meshStandardMaterial color="#2c5364" metalness={.45} roughness={.38}/></mesh>
    <mesh position={[0,.235,-.02]} castShadow><boxGeometry args={[.25,.06,.28]}/><meshStandardMaterial color="#aab8c2" metalness={.5}/></mesh>
    {[-1,1].map(side=><group key={side} position={[side*.205,.085,0]} rotation={[0,0,Math.PI/2]}>
      <mesh castShadow><cylinderGeometry args={[.085,.085,.045,28]}/><meshStandardMaterial color="#17232e" roughness={.85}/></mesh>
      <mesh><cylinderGeometry args={[.045,.045,.047,24]}/><meshStandardMaterial color="#8fa1ad" metalness={.6}/></mesh>
    </group>)}
    <mesh position={[0,.25,.19]} castShadow><boxGeometry args={[.12,.08,.08]}/><meshStandardMaterial color="#16a995" emissive="#0b4b43"/></mesh>
    <axesHelper args={[.28]}/>
  </group>
}

export default function RobotModel({ kind, joints, mobilePose = { x: 0, z: 0, heading: 0 }, gripperOpen = true }: { kind: RobotKind; joints: number[]; mobilePose?: MobilePose; gripperOpen?: boolean }) {
  if (kind === 'planar2r') return <Planar2R joints={joints}/>
  if (kind === 'mobile') return <MobileRobot pose={mobilePose}/>
  return <RobotArm joints={joints} gripperOpen={gripperOpen}/>
}
