export type WorkcellCollider = {
  id: string
  name: string
  x: number
  z: number
  width: number
  depth: number
  height: number
  color: string
  kind: 'workbench' | 'storage' | 'platform' | 'conveyor' | 'rack' | 'sort-pad'
}

/** Shared static workcell geometry used by the Three.js view and MuJoCo UR5 model.
 * Coordinates use the Three.js ground plane: X and Z in metres, Y is height.
 */
export const WORKCELL_COLLIDERS: WorkcellCollider[] = [
  { id:'workbench-east', name:'East workbench', x:0.85, z:0.65, width:0.45, depth:0.45, height:0.36, color:'#526777', kind:'workbench' },
  { id:'storage-west', name:'West storage block', x:-0.9, z:-0.55, width:0.6, depth:0.35, height:0.24, color:'#806d52', kind:'storage' },
  { id:'low-platform', name:'South platform', x:0.15, z:-1.05, width:0.85, depth:0.28, height:0.16, color:'#365c61', kind:'platform' },
  { id:'conveyor-center', name:'Central conveyor', x:-0.25, z:0.72, width:0.9, depth:0.28, height:0.2, color:'#354b58', kind:'conveyor' },
  { id:'parts-rack', name:'Parts storage rack', x:-0.95, z:0.75, width:0.42, depth:0.38, height:0.72, color:'#6d6255', kind:'rack' },
  { id:'sort-bin-a-pad', name:'Sort destination A', x:0.55, z:0.45, width:0.30, depth:0.30, height:0.12, color:'#287e69', kind:'sort-pad' },
  { id:'sort-bin-b-pad', name:'Sort destination B', x:0.55, z:-0.45, width:0.30, depth:0.30, height:0.12, color:'#a06d32', kind:'sort-pad' },
]
