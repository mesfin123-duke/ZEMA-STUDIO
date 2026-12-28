import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, Environment, Grid, OrbitControls } from '@react-three/drei'
import { Activity, Box, Code2, Cpu, FolderOpen, Gauge, Grid3X3, Layers3, Move3D, Play, RotateCcw, Save, Settings2, SlidersHorizontal, Square, Terminal, Undo2, Redo2 } from 'lucide-react'
import RobotArm from './robot/RobotArm'
import { calculateUR5 } from './robot/ur5Kinematics'
import { applyURDFJointValues, parseURDF, type LoadedURDF } from './robot/urdfLoader'

const initial = [0, -90, 0, -90, 0, 0]
const names = ['Base rotation', 'Shoulder', 'Elbow', 'Wrist 1', 'Wrist 2', 'Wrist 3']
const limits = [[-360, 360], [-360, 360], [-360, 360], [-360, 360], [-360, 360], [-360, 360]]

function Scene({ joints, model }: { joints: number[]; model: LoadedURDF | null }) {
  return <>
    <color attach="background" args={['#0d1520']} />
    <ambientLight intensity={0.75} />
    <directionalLight position={[5, 8, 5]} intensity={2.2} castShadow />
    <directionalLight position={[-5, 4, -4]} intensity={0.8} color="#79b9d8" />
    {model ? <primitive object={model.group} /> : <RobotArm joints={joints} />}
    <Grid args={[4, 4]} cellSize={.1} cellThickness={.55} cellColor="#263747" sectionSize={.5} sectionColor="#3a5667" fadeDistance={5} infiniteGrid />
    <ContactShadows position={[0, .001, 0]} opacity={.42} scale={2.5} blur={2.5} far={1.5} />
    <Environment preset="city" />
    <OrbitControls makeDefault target={[0, .35, 0]} minDistance={.7} maxDistance={4} />
  </>
}

export default function App() {
  const [joints, setJoints] = useState(initial)
  const [running, setRunning] = useState(false)
  const [tab, setTab] = useState<'joints' | 'console'>('joints')
  const [model, setModel] = useState<LoadedURDF | null>(null)
  const [importError, setImportError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  useEffect(() => { if (model) applyURDFJointValues(model, joints) }, [model, joints])
  const activeNames = model ? model.joints.map(j => j.name) : names
  const activeLimits = model ? model.joints.map(j => [j.lower, j.upper]) : limits
  const importFile = async (file?: File) => {
    if (!file) return
    try {
      const parsed = parseURDF(await file.text())
      setModel(parsed)
      setJoints(parsed.joints.map(() => 0))
      setRunning(false)
      setTab('joints')
      setImportError(parsed.unsupportedMeshes ? parsed.unsupportedMeshes + ' mesh visual(s) need STL/DAE asset support; primitive geometry was loaded.' : '')
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Could not import this URDF file.')
    }
  }
  const fk = useMemo(() => calculateUR5(joints), [joints])
  const update = (i: number, v: number) => setJoints(old => old.map((x, j) => i === j ? v : x))
  const position = fk.endEffector
  return <main className="app">
    <header className="topbar">
      <div className="brand"><div className="brand-icon"><Cpu size={19}/></div><div><b>ZEMA <em>STUDIO</em></b><small>ROBOTICS WORKSPACE</small></div></div>
      <div className="project"><i/> UR5 Kinematics Lab</div>
      <div className="actions"><button className="icon"><Undo2/></button><button className="icon"><Redo2/></button><button className="secondary" onClick={() => fileInput.current?.click()}><FolderOpen size={15}/> Import URDF</button><input ref={fileInput} type="file" accept=".urdf,.xml,text/xml" hidden onChange={e => importFile(e.target.files?.[0])}/><button className="secondary"><Save size={15}/> Save</button><button className="run" onClick={() => setRunning(v => !v)}>{running ? <Square size={14}/> : <Play size={14}/>} {running ? 'Pause' : 'Run'}</button></div>
    </header>
    <div className="layout">
      <aside className="left">
        <div className="label">PROJECT</div>
        <div className="tree"><b><FolderOpen size={15}/> {model ? model.robotName : 'UR5 Kinematics Lab'}</b><span className="chosen"><Box size={15}/> {model ? model.robotName : 'UR5 Robot'} <small>{activeNames.length} DOF</small></span><span><Layers3 size={15}/> World</span><span><Activity size={15}/> Lighting</span></div>
        <hr/><div className="label">ROBOT LIBRARY</div>
        <div className="library selected"><Move3D/><span><b>UR5</b><small>Universal Robots · 6 DOF</small></span><i>ACTIVE</i></div>
        <div className="library"><Box/><span><b>TurtleBot</b><small>Mobile robot · 2 DOF</small></span></div>
        <div className="library"><Cpu/><span><b>Custom Robot</b><small>URDF import · planned</small></span></div>
        <hr/><div className="label">SCENE TOOLS</div>
        <div className="toolrow"><Grid3X3/> Grid & axes <i className="toggle"/></div>
        <div className="toolrow"><Gauge/> Physics <small>PHASE 2</small></div>
        <div className="toolrow"><Code2/> Script editor <small>SOON</small></div>
      </aside>
      <section className="workspace">
        <div className="toolbar"><span><Move3D/> <SlidersHorizontal/> </span><b><i/> 3D VIEWPORT / PERSPECTIVE</b><button><Settings2 size={15}/> World</button></div>
        <div className="viewport"><Canvas shadows camera={{ position: [1.8, 1.35, 2.1], fov: 42 }} dpr={[1, 2]}><Scene joints={joints} model={model}/></Canvas><div className="hud"><small>ACTIVE MODEL</small><b>{model ? model.robotName : 'UR5 · 6 AXIS ARM'}</b><span>{model ? 'Imported URDF model' : 'Standard DH forward kinematics'}</span></div><div className="viewport-status"><i/> {running ? 'SIMULATION RUNNING' : 'KINEMATICS ACTIVE'}</div></div>
        <div className="bottom"><nav><button className={tab === 'joints' ? 'active' : ''} onClick={() => setTab('joints')}><SlidersHorizontal/> Joint controls</button><button className={tab === 'console' ? 'active' : ''} onClick={() => setTab('console')}><Terminal/> Console</button><small>JOINT INPUTS IN DEGREES · MODEL DIMENSIONS IN METRES</small></nav>
          {tab === 'joints' ? <div className="joint-grid">{activeNames.map((n, i) => <label key={n}><span>{n}<b>{(joints[i] ?? 0).toFixed(1)}°</b></span><input type="range" min={activeLimits[i][0]} max={activeLimits[i][1]} step="1" value={joints[i] ?? 0} onChange={e => update(i, Number(e.target.value))}/><small>J{i + 1} · {activeLimits[i][0].toFixed(0)}° <i>{activeLimits[i][1].toFixed(0)}°</i></small></label>)}</div> : <div className="console"><b>FK ENGINE</b> Standard Denavit–Hartenberg transform chain evaluated for six revolute joints. End-effector position updates with each joint input. Physics and collision solving are not connected yet.</div>}
        </div>
      </section>
      <aside className="right">
        <small className="eyebrow">INSPECTOR</small><h2>{model ? model.robotName : 'UR5 Robot'}</h2>
        {model ? <section><h3>IMPORTED MODEL</h3><p>Robot name <b>{model.robotName}</b></p><p>Movable joints <b>{model.joints.length}</b></p><p>Unsupported meshes <b>{model.unsupportedMeshes}</b></p></section> : <section><h3>END-EFFECTOR POSITION</h3><p>X <b>{position.x.toFixed(4)} m</b></p><p>Y <b>{position.y.toFixed(4)} m</b></p><p>Z <b>{position.z.toFixed(4)} m</b></p></section>}
        <section><h3>ROBOT CONFIGURATION</h3><p>Robot type <b>{model ? 'URDF' : 'UR5'}</b></p><p>Degrees of freedom <b>{activeNames.length} revolute</b></p><p>Kinematics <b className="good">{model ? 'URDF joints' : 'Active · DH'}</b></p><p>Physics <b className="pending">Not connected</b></p></section>
        <section><h3>JOINT SUMMARY</h3>{activeNames.map((n, i) => <p key={n}>J{i + 1} <small>{n}</small><b>{(joints[i] ?? 0).toFixed(1)}°</b></p>)}</section>
        <button className="reset" onClick={() => { setJoints(model ? model.joints.map(() => 0) : initial); setRunning(false) }}><RotateCcw/> Reset robot pose</button>
        <div className="note"><Activity/><span><b>{model ? 'URDF model loaded' : 'Forward kinematics enabled'}</b><small>{model ? 'Primitive link geometry and revolute/continuous joints are supported. External mesh files and prismatic joints are not yet implemented.' : 'Joint angles are evaluated with the UR5 standard DH parameter set. The rendered links are a simplified kinematic visualization, not official CAD geometry.'}</small></span></div>{importError && <div className="import-message">{importError}</div>}
      </aside>
    </div>
    <footer><span>● Kinematics ready</span><span>WORLD: METRES · DEGREES</span><span>WEBGL · THREE.JS</span><span>ZEMA STUDIO © 2026</span></footer>
  </main>
}
