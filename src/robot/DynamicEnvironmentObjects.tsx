import type { DynamicObstacle } from './dynamicObstacleEngine'

export default function DynamicEnvironmentObjects({ obstacles }: { obstacles: DynamicObstacle[] }) {
  return <group>
    {obstacles.map(item => <mesh key={item.id} position={[item.x, 0.13, item.z]} castShadow receiveShadow>
      <boxGeometry args={[item.width, 0.26, item.depth]} />
      <meshStandardMaterial color="#e49a42" emissive="#6b3510" emissiveIntensity={0.22} roughness={0.72} />
    </mesh>)}
  </group>
}
