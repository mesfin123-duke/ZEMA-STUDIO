import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { Group } from 'three'
import { WORKCELL_COLLIDERS } from './workcellGeometry'

export default function EnvironmentObjects({ conveyorRunning = false, conveyorSpeed = 0.12 }: { conveyorRunning?: boolean; conveyorSpeed?: number }) {
  const slats = useRef<Group>(null)
  useFrame((_, delta) => {
    if (!slats.current || !conveyorRunning) return
    for (const slat of slats.current.children) {
      slat.position.x += conveyorSpeed * delta
      if (slat.position.x > 0.45) slat.position.x -= 0.9
    }
  })
  return <group>
    {WORKCELL_COLLIDERS.map(item => <mesh key={item.id} position={[item.x, item.height / 2, item.z]} castShadow receiveShadow>
      <boxGeometry args={[item.width, item.height, item.depth]}/>
      <meshStandardMaterial color={item.color} roughness={0.8} metalness={item.kind === 'conveyor' ? 0.35 : 0.08}/>
    </mesh>)}
    <group ref={slats} position={[-0.25, 0.205, 0.72]}>
      {Array.from({ length: 10 }, (_, index) => <mesh key={index} position={[(index - 4.5) * 0.09, 0, 0]} receiveShadow>
        <boxGeometry args={[0.012, 0.006, 0.25]}/>
        <meshStandardMaterial color="#9aadb6" metalness={0.55} roughness={0.42}/>
      </mesh>)}
    </group>
    <mesh position={[0, 0.015, 0]} receiveShadow><boxGeometry args={[2.8, 0.03, 2.8]}/><meshStandardMaterial color="#17232b" roughness={1}/></mesh>
  </group>
}
