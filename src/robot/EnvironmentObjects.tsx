import { WORKCELL_COLLIDERS } from './workcellGeometry'

export default function EnvironmentObjects() {
  return <group>
    {WORKCELL_COLLIDERS.map(item => <mesh key={item.id} position={[item.x, item.height / 2, item.z]} castShadow receiveShadow>
      <boxGeometry args={[item.width, item.height, item.depth]}/>
      <meshStandardMaterial color={item.color} roughness={0.8} metalness={item.kind === 'conveyor' ? 0.35 : 0.08}/>
    </mesh>)}
    <mesh position={[0, 0.015, 0]} receiveShadow><boxGeometry args={[2.8, 0.03, 2.8]}/><meshStandardMaterial color="#17232b" roughness={1}/></mesh>
  </group>
}
