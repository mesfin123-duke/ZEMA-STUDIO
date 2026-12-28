import { useMemo } from 'react'
export default function EnvironmentObjects() {
  const blocks = useMemo(() => [
    { position: [0.85, 0.18, 0.65] as [number, number, number], size: [0.45, 0.36, 0.45] as [number, number, number], color: '#526777' },
    { position: [-0.9, 0.12, -0.55] as [number, number, number], size: [0.6, 0.24, 0.35] as [number, number, number], color: '#806d52' },
    { position: [0.15, 0.08, -1.05] as [number, number, number], size: [0.85, 0.16, 0.28] as [number, number, number], color: '#365c61' },
  ], [])
  return <group>
    {blocks.map((item, i) => <mesh key={i} position={item.position} castShadow receiveShadow>
      <boxGeometry args={item.size}/><meshStandardMaterial color={item.color} roughness={0.8}/>
    </mesh>)}
    <mesh position={[0, 0.015, 0]} receiveShadow><boxGeometry args={[2.8, 0.03, 2.8]}/><meshStandardMaterial color="#17232b" roughness={1}/></mesh>
  </group>
}
