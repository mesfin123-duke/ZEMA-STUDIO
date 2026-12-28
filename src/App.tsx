import { useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, Environment, Grid, OrbitControls } from '@react-three/drei'
import { Activity, Box, Code2, Cpu, FolderOpen, Gauge, Grid3X3, Layers3, Move3D, Play, RotateCcw, Save, Settings2, SlidersHorizontal, Square, Terminal, Undo2, Redo2 } from 'lucide-react'
import RobotArm from './robot/RobotArm'

const initial = [0, 18, -28, 12, 24, 0]
const names = ['Base rotation', 'Shoulder', 'Elbow', 'Wrist 1', 'Wrist 2', 'Wrist 3']

function Scene({ joints }: { joints: number[] }) {
  return <>
    <color attach="background" args={['#0d1520']} />
    <ambientLight intensity={0.75} />
    <directionalLight position={[5, 8, 5]} intensity={2.2} castShadow />
    <directionalLight position={[-5, 4, -4]} intensity={0.8} color="#79b9d8" />
    <RobotArm joints={joints} />
    <Grid args={[20, 20]} cellSize={.5} cellThickness={.55} cellColor="#263747" sectionSize={2} sectionColor="#3a5667" fadeDistance={22} infiniteGrid />
    <ContactShadows position={[0, .01, 0]} opacity={.42} scale={12} blur={2.5} far={4} />
    <Environment preset="city" />
    <OrbitControls makeDefault target={[0, 1.2, 0]} minDistance={2.5} maxDistance={12} />
  </>
}

export default function App() {
  const [joints, setJoints] = useState(initial)
  const [running, setRunning] = useState(false)
  const [tab, setTab] = useState<'joints' | 'console'>('joints')
  const update = (i: number, v: number) => setJoints(old => old.map((x, j) => i === j ? v : x))
  return <main className="app">
    <header className="topbar">
      <div className="brand"><div className="brand-icon"><Cpu size={19}/></div><div><b>ZEMA <em>STUDIO</em></b><small>ROBOTICS WORKSPACE</small></div></div>
      <div className="project"><i/> Untitled Project</div>
      <div className="actions"><button className="icon"><Undo2/></button><button className="icon"><Redo2/></button><button className="secondary"><FolderOpen size={15}/> Open</button><button className="secondary"><Save size={15}/> Save</button><button className="run" onClick={() => setRunning(v => !v)}>{running ? <Square size={14}/> : <Play size={14}/>} {running ? 'Pause' : 'Run'}</button></div>
    </header>
    <div className="layout">
      <aside className="left">
        <div className="label">PROJECT</div>
        <div className="tree"><b><FolderOpen size={15}/> Untitled Project</b><span className="chosen"><Box size={15}/> UR5 Robot <small>6 DOF</small></span><span><Layers3 size={15}/> World</span><span><Activity size={15}/> Lighting</span></div>
        <hr/><div className="label">ROBOT LIBRARY</div>
        <div className="library selected"><Move3D/><span><b>UR5</b><small>Universal Robots · 6 DOF</small></span><i>ADDED</i></div>
        <div className="library"><Box/><span><b>TurtleBot</b><small>Mobile robot · 2 DOF</small></span></div>
        <div className="library"><Cpu/><span><b>Custom Robot</b><small>Import URDF model</small></span></div>
        <hr/><div className="label">SCENE TOOLS</div>
        <div className="toolrow"><Grid3X3/> Grid & axes <i className="toggle"/></div>
        <div className="toolrow"><Gauge/> Physics <small>PHASE 2</small></div>
        <div className="toolrow"><Code2/> Script editor <small>SOON</small></div>
      </aside>
      <section className="workspace">
        <div className="toolbar"><span><Move3D/> <SlidersHorizontal/> </span><b><i/> 3D VIEWPORT / PERSPECTIVE</b><button><Settings2 size={15}/> World</button></div>
        <div className="viewport"><Canvas shadows camera={{ position: [4.8, 3.8, 5.5], fov: 42 }} dpr={[1, 2]}><Scene joints={joints}/></Canvas><div className="hud"><small>ACTIVE MODEL</small><b>UR5 · 6 AXIS ARM</b><span>Universal Robots / CB-series class</span></div><div className="viewport-status"><i/> {running ? 'SIMULATION RUNNING' : 'READY · INTERACTIVE VIEW'}</div></div>
        <div className="bottom"><nav><button className={tab === 'joints' ? 'active' : ''} onClick={() => setTab('joints')}><SlidersHorizontal/> Joint controls</button><button className={tab === 'console' ? 'active' : ''} onClick={() => setTab('console')}><Terminal/> Console</button><small>DRAG TO ORBIT · SCROLL TO ZOOM</small></nav>
          {tab === 'joints' ? <div className="joint-grid">{names.map((n, i) => <label key={n}><span>{n}<b>{joints[i]}°</b></span><input type="range" min="-180" max="180" value={joints[i]} onChange={e => update(i, Number(e.target.value))}/><small>J{i + 1} · -180° <i>+180°</i></small></label>)}</div> : <div className="console"><b>INFO</b> ZEMA Studio initialized. UR5 visual model loaded. MuJoCo integration is planned for Phase 2.</div>}
        </div>
      </section>
      <aside className="right">
        <small className="eyebrow">INSPECTOR</small><h2>UR5 Robot</h2>
        <section><h3>TRANSFORM</h3><p>Position X <b>0.00 m</b></p><p>Position Y <b>0.00 m</b></p><p>Position Z <b>0.00 m</b></p></section>
        <section><h3>ROBOT CONFIGURATION</h3><p>Robot type <b>Articulated</b></p><p>Degrees of freedom <b>6</b></p><p>Model status <b className="good">Loaded</b></p><p>Physics <b className="pending">Not connected</b></p></section>
        <section><h3>JOINT SUMMARY</h3>{names.map((n, i) => <p key={n}>J{i + 1} <small>{n}</small><b>{joints[i]}°</b></p>)}</section>
        <button className="reset" onClick={() => { setJoints(initial); setRunning(false) }}><RotateCcw/> Reset robot pose</button>
        <div className="note"><Activity/><span><b>Simulation engine</b><small>MuJoCo integration is planned for Phase 2. Current joint controls update the 3D model directly.</small></span></div>
      </aside>
    </div>
    <footer><span>● Workspace ready</span><span>WORLD: METERS · DEGREES</span><span>WEBGL · THREE.JS</span><span>ZEMA STUDIO © 2026</span></footer>
  </main>
}