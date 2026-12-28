import { COLLISION_OBSTACLES, COLLISION_WORLD } from './collisionEngine'

export default function EnvironmentObjects() {
  return <group>
    {COLLISION_OBSTACLES.map(item => <mesh key={item.id} position={[item.x, item.id === 'workbench-east' ? 0.18 : item.id === 'storage-west' ? 0.12 : 0.08, item.z]} castShadow receiveShadow>
      <boxGeometry args={[item.width, item.id === 'workbench-east' ? 0.36 : item.id === 'storage-west' ? 0.24 : 0.16, item.depth]}/>
      <meshStandardMaterial color={item.id === 'workbench-east' ? '#526777' : item.id === 'storage-west' ? '#806d52' : '#365c61'} roughness={0.8}/>
    </mesh>)}
    <mesh position={[0, 0.015, 0]} receiveShadow><boxGeometry args={[COLLISION_WORLD.maxX - COLLISION_WORLD.minX, 0.03, COLLISION_WORLD.maxZ - COLLISION_WORLD.minZ]}/><meshStandardMaterial color="#17232b" roughness={1}/></mesh>
  </group>
}
