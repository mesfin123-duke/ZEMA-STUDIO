import { useMemo } from 'react'
import * as THREE from 'three'
import { calculateUR5 } from './ur5Kinematics'

type Props = { joints: number[]; gripperOpen?: boolean }

const MAT = {
  shell: '#d7dde0',
  shellLight: '#edf0f1',
  graphite: '#27343d',
  graphite2: '#3c4b55',
  steel: '#87959d',
  teal: '#16a995',
  rubber: '#20292f',
  warning: '#e7a34a',
}

function RoundedLink({ start, end, length, radius, endRadius = radius, color = MAT.shell }: {
  start: THREE.Vector3; end: THREE.Vector3; length: number; radius: number; endRadius?: number; color?: string
}) {
  const pose = useMemo(() => {
    const delta = end.clone().sub(start)
    const length = Math.max(delta.length(), 0.001)
    return {
      position: start.clone().add(end).multiplyScalar(0.5),
      length,
      quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()),
    }
  }, [start.x,start.y,start.z,end.x,end.y,end.z])
  const geometry = useMemo(() => {
    const half = Math.max(0.01, length * 0.5)
    const r = Math.min(radius, half * 0.72)
    const re = Math.min(endRadius, half * 0.72)
    const profile = [
      new THREE.Vector2(0, -half),
      new THREE.Vector2(re * 0.72, -half),
      new THREE.Vector2(re, -half + r * 0.45),
      new THREE.Vector2(r * 0.96, half - r * 0.45),
      new THREE.Vector2(r * 0.72, half),
      new THREE.Vector2(0, half),
    ]
    return new THREE.LatheGeometry(profile, 40)
  }, [length, radius, endRadius])
  return <mesh geometry={geometry} position={pose.position} quaternion={pose.quaternion} castShadow receiveShadow>
    <meshStandardMaterial color={color} metalness={0.42} roughness={0.34}/>
  </mesh>
}

function CableSegment({ start, end }: { start: THREE.Vector3; end: THREE.Vector3 }) {
  const pose = useMemo(() => {
    const delta = end.clone().sub(start)
    return {
      position: start.clone().add(end).multiplyScalar(0.5),
      length: Math.max(delta.length(), 0.001),
      quaternion: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), delta.normalize()),
    }
  }, [start.x,start.y,start.z,end.x,end.y,end.z])
  return <mesh position={pose.position} quaternion={pose.quaternion} scale={[1,pose.length,1]} castShadow>
    <cylinderGeometry args={[0.009,0.009,1,10]}/>
    <meshStandardMaterial color={MAT.rubber} roughness={0.82}/>
  </mesh>
}

function JointModule({ position, axis, radius, depth = 0.075 }: {
  position: THREE.Vector3; axis: THREE.Vector3; radius: number; depth?: number
}) {
  const rotation = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), axis.clone().normalize()), [axis.x,axis.y,axis.z])
  return <group position={position} quaternion={rotation}>
    <mesh castShadow receiveShadow>
      <cylinderGeometry args={[radius, radius * 0.94, depth, 48]}/>
      <meshStandardMaterial color={MAT.graphite} metalness={0.76} roughness={0.27}/>
    </mesh>
    <mesh position={[0, depth * 0.34, 0]} castShadow>
      <cylinderGeometry args={[radius * 0.88, radius * 0.88, depth * 0.22, 48]}/>
      <meshStandardMaterial color={MAT.steel} metalness={0.82} roughness={0.23}/>
    </mesh>
    <mesh position={[0, depth * 0.49, 0]} castShadow>
      <cylinderGeometry args={[radius * 0.73, radius * 0.73, depth * 0.08, 48]}/>
      <meshStandardMaterial color={MAT.graphite2} metalness={0.68} roughness={0.3}/>
    </mesh>
    <mesh position={[0, -depth * 0.51, 0]} castShadow>
      <cylinderGeometry args={[radius * 0.82, radius * 0.82, depth * 0.12, 40]}/>
      <meshStandardMaterial color={MAT.teal} metalness={0.48} roughness={0.34}/>
    </mesh>
  </group>
}

function FastenerRing({ position, radius, axis }: { position: THREE.Vector3; radius: number; axis: THREE.Vector3 }) {
  const rotation = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1), axis.clone().normalize()), [axis.x,axis.y,axis.z])
  return <mesh position={position} quaternion={rotation}>
    <torusGeometry args={[radius, 0.004, 8, 40]}/>
    <meshStandardMaterial color={MAT.steel} metalness={0.85} roughness={0.22}/>
  </mesh>
}

function Gripper({ position, quaternion, open }: {
  position: THREE.Vector3; quaternion: THREE.Quaternion; open: boolean
}) {
  const gap = open ? 0.052 : 0.012
  return <group position={position} quaternion={quaternion}>
    {/* ISO-style tool flange and adapter */}
    <mesh position={[0,0,0.012]} rotation={[Math.PI / 2,0,0]} castShadow>
      <cylinderGeometry args={[0.038,0.038,0.024,48]}/>
      <meshStandardMaterial color={MAT.graphite} metalness={0.82} roughness={0.25}/>
    </mesh>
    <mesh position={[0,0,0.044]} rotation={[Math.PI / 2,0,0]} castShadow>
      <cylinderGeometry args={[0.044,0.044,0.018,48]}/>
      <meshStandardMaterial color={MAT.steel} metalness={0.88} roughness={0.2}/>
    </mesh>
    {/* Parallel gripper head is mounted 90 degrees forward from the flange axis. */}
    <group position={[0,0,0.079]} rotation={[0,Math.PI/2,0]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.116,0.092,0.058]}/>
        <meshStandardMaterial color={MAT.graphite2} metalness={0.62} roughness={0.3}/>
      </mesh>
      <mesh position={[0,0,0.032]} castShadow>
        <boxGeometry args={[0.086,0.068,0.012]}/>
        <meshStandardMaterial color={MAT.teal} metalness={0.45} roughness={0.32}/>
      </mesh>
      {[-1,1].map(side=><group key={side} position={[side*gap,0,-0.064]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.018,0.032,0.105]}/>
          <meshStandardMaterial color={MAT.steel} metalness={0.78} roughness={0.26}/>
        </mesh>
        <mesh position={[side*-0.006,0,0.046]} castShadow>
          <boxGeometry args={[0.009,0.034,0.035]}/>
          <meshStandardMaterial color={MAT.rubber} roughness={0.88}/>
        </mesh>
      </group>)}
    </group>
  </group>
}

export default function RobotArm({ joints, gripperOpen = true }: Props) {
  const model = useMemo(() => calculateUR5(joints), [joints])
  const p = model.jointOrigins
  const axes = useMemo(() => model.frames.slice(0,6).map(frame => {
    const z = new THREE.Vector3().setFromMatrixColumn(frame,2)
    return new THREE.Vector3(z.x,z.z,-z.y).normalize()
  }), [model])
  const shoulderAxis = axes[1] ?? new THREE.Vector3(1,0,0)
  const elbowAxis = axes[2] ?? shoulderAxis
  const cablePoints = useMemo(() => {
    const offset = (point: THREE.Vector3) => point.clone().add(new THREE.Vector3(0.035,0.018,0.018))
    return [offset(p[1]),offset(p[2]),offset(p[3]),offset(p[4]),offset(p[5])]
  }, [p])
  return <group>
    {/* Fixed mounting plate and rotating base pedestal */}
    <mesh position={[0,0.018,0]} castShadow receiveShadow>
      <cylinderGeometry args={[0.17,0.18,0.036,64]}/>
      <meshStandardMaterial color={MAT.graphite} metalness={0.72} roughness={0.3}/>
    </mesh>
    <mesh position={[0,0.058,0]} castShadow receiveShadow>
      <cylinderGeometry args={[0.142,0.155,0.052,64]}/>
      <meshStandardMaterial color={MAT.shell} metalness={0.48} roughness={0.32}/>
    </mesh>
    <mesh position={[0,0.091,0]} castShadow>
      <cylinderGeometry args={[0.115,0.135,0.022,64]}/>
      <meshStandardMaterial color={MAT.graphite2} metalness={0.75} roughness={0.27}/>
    </mesh>
    <mesh position={[0,0.112,0]} castShadow>
      <cylinderGeometry args={[0.104,0.112,0.025,64]}/>
      <meshStandardMaterial color={MAT.shellLight} metalness={0.42} roughness={0.34}/>
    </mesh>

    {/* DH base frame is offset in forward kinematics to the pedestal top. */}
    {/* Six visible joint drive modules follow the DH joint axes. */}
    {p.slice(0,6).map((point,index)=><group key={index}>
      <JointModule position={point} axis={axes[index]} radius={[0.105,0.092,0.078,0.065,0.058,0.052][index]} depth={[0.085,0.082,0.074,0.062,0.055,0.05][index]}/>
      <FastenerRing position={point.clone().add(axes[index].clone().multiplyScalar(0.046))} radius={[0.083,0.073,0.061,0.05,0.044,0.039][index]} axis={axes[index]}/>
    </group>)}

    {/* Precision cast housings and tapered arm shells */}
    <RoundedLink start={p[0]} end={p[1]} length={0.089159} radius={0.105} endRadius={0.092} color={MAT.shell}/>
    <RoundedLink start={p[1]} end={p[2]} length={0.425} radius={0.084} endRadius={0.074} color={MAT.shellLight}/>
    <RoundedLink start={p[2]} end={p[3]} length={0.39225} radius={0.068} endRadius={0.058} color={MAT.shell}/>
    <RoundedLink start={p[3]} end={p[4]} length={0.10915} radius={0.057} endRadius={0.051} color={MAT.graphite2}/>
    <RoundedLink start={p[4]} end={p[5]} length={0.09465} radius={0.05} endRadius={0.045} color={MAT.shellLight}/>
    <RoundedLink start={p[5]} end={p[6]} length={0.0823} radius={0.044} endRadius={0.039} color={MAT.graphite2}/>

    {/* Motor end caps and machined wrist collars */}
    {[p[2],p[3],p[4],p[5]].map((point,index)=><mesh key={index} position={point} castShadow>
      <sphereGeometry args={[0.043-index*0.004,28,20]}/>
      <meshStandardMaterial color={index%2?MAT.graphite:MAT.shell} metalness={0.72} roughness={0.28}/>
    </mesh>)}
    {cablePoints.slice(0,-1).map((point,index)=><CableSegment key={index} start={point} end={cablePoints[index+1]}/>)}
    <Gripper position={model.endEffector} quaternion={model.toolQuaternion} open={gripperOpen}/>
  </group>
}
