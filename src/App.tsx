import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, Environment, Grid, OrbitControls } from '@react-three/drei'
import { Activity, Box, Code2, Cpu, Crosshair, FolderOpen, Gauge, Grid3X3, Layers3, Move3D, Play, RotateCcw, Save, Settings2, SlidersHorizontal, Square, Terminal, Undo2, Redo2 } from 'lucide-react'
import RobotModel, { type RobotKind } from './robot/RobotModel'
import { runPythonProgram } from './robot/pythonRuntime'
import { calculateUR5 } from './robot/ur5Kinematics'
import { applyURDFJointValues, parseURDF, type LoadedURDF } from './robot/urdfLoader'
import { solveUR5PositionIK } from './robot/ur5InverseKinematics'
import { UR5_CB3_SPEC } from './robot/ur5CB3'
import { resetMobilePose, type MobilePose } from './robot/mobileDrive'
import { integrateMobileWithCollisions } from './robot/collisionEngine'
import { getDynamicObstacles, type DynamicObstacle } from './robot/dynamicObstacleEngine'
import MobileCameraPanel from './robot/MobileCameraPanel'
import MuJoCoPhysicsPanel from './robot/MuJoCoPhysicsPanel'
import MuJoCoUR5PhysicsPanel from './robot/MuJoCoUR5PhysicsPanel'
import TrajectoryPanel, { type TrajectoryRequest } from './robot/TrajectoryPanel'
import type { CameraTrack } from './robot/cameraVisionEngine'
import type { YoloDetection } from './robot/yoloEngine'
import DynamicEnvironmentObjects from './robot/DynamicEnvironmentObjects'
import EnvironmentObjects from './robot/EnvironmentObjects'
import { DEFAULT_SENSOR_CONFIG, readUltrasonic, scanLidar, type LidarReading } from './robot/sensorEngine'
import MobileSensorRays from './robot/MobileSensorRays'
import MobileNavigationPath from './robot/MobileNavigationPath'
import { computeNavigationCommand, pathIntersectsObstacles, planNavigationPath, type NavigationPoint, type NavigationStatus } from './robot/navigationEngine'

const initial = [0, -90, 0, -90, 0, 0]
const names = ['Base rotation', 'Shoulder', 'Elbow', 'Wrist 1', 'Wrist 2', 'Wrist 3']
const limits = UR5_CB3_SPEC.jointLimitsDegrees
const ur5PythonExample = [
  '# UR5 CB3 single-cycle pick-and-place',
  '# Start UR5 MuJoCo physics in the Inspector before running.',
  '# The conveyor feeds one package to the optical pickup sensor.',
  'import time',
  '',
  'DESTINATION = "A"  # Change to "B" for the second bin.',
  'PICKUP_TIMEOUT = 90.0',
  'POLL_INTERVAL = 0.2',
  '',
  'log("UR5 pick-and-place: initializing")',
  'conveyor_set_speed(0.06)',
  'production_start()',
  'started = time.time()',
  'package_ready = False',
  '',
  'while time.time() - started < PICKUP_TIMEOUT:',
  '    safety = safety_status()',
  '    if safety.get("safetyState") != "NORMAL":',
  '        conveyor_stop()',
  '        raise RuntimeError("Safety stop: " + str(safety.get("safetyReason", safety.get("safetyState"))))',
  '    state = production_status()',
  '    if state.get("opticalPickup") and state.get("activePackageId", 0) > 0:',
  '        package_ready = True',
  '        log("Package " + str(state["activePackageId"]) + " detected. Starting pick.")',
  '        break',
  '    await wait(POLL_INTERVAL)',
  '',
  'if not package_ready:',
  '    conveyor_stop()',
  '    raise TimeoutError("No package reached the pickup sensor within 90 seconds.")',
  '',
  'try:',
  '    await pick_and_place(DESTINATION)',
  '    conveyor_stop()',
  '    log("Pick-and-place cycle completed successfully at bin " + DESTINATION + ".")',
  'except Exception as error:',
  '    conveyor_stop()',
  '    cancel_pick_and_place()',
  '    log("Pick-and-place failed: " + str(error))',
  '    raise',
].join('\\n')

function Scene({ joints, model, target, robotKind, mobilePose, lidarReadings, navigationPath, dynamicObstacles, gripperOpen, graspObjectPosition, conveyorPackagePosition, conveyorRunning, conveyorSpeed }: { joints: number[]; model: LoadedURDF | null; target: [number, number, number]; robotKind: RobotKind; mobilePose: MobilePose; lidarReadings: LidarReading[]; navigationPath: NavigationPoint[]; dynamicObstacles: DynamicObstacle[]; gripperOpen: boolean; graspObjectPosition: [number, number, number]; conveyorPackagePosition: [number,number,number]; conveyorRunning: boolean; conveyorSpeed: number }) {
  return <>
    <color attach="background" args={['#0d1520']} />
    <ambientLight intensity={0.75} />
    <directionalLight position={[5, 8, 5]} intensity={2.2} castShadow />
    <directionalLight position={[-5, 4, -4]} intensity={0.8} color="#79b9d8" />
    {model ? <primitive object={model.group} /> : <RobotModel kind={robotKind} joints={joints} mobilePose={mobilePose} gripperOpen={gripperOpen} />}
    <EnvironmentObjects conveyorRunning={conveyorRunning} conveyorSpeed={conveyorSpeed}/>
    {robotKind === 'mobile' && !model && <DynamicEnvironmentObjects obstacles={dynamicObstacles} />}
    {robotKind === 'mobile' && !model && <MobileSensorRays pose={mobilePose} readings={lidarReadings} />}
    {robotKind === 'mobile' && !model && <MobileNavigationPath path={navigationPath} />}
    {robotKind === 'ur5' && !model && <><mesh position={target}><sphereGeometry args={[0.025, 20, 16]} /><meshBasicMaterial color="#ffb454" /></mesh><mesh position={conveyorPackagePosition} castShadow receiveShadow><boxGeometry args={[0.11,0.09,0.11]}/><meshStandardMaterial color="#e97832" metalness={0.18} roughness={0.48}/></mesh></>}
    <Grid args={[4, 4]} cellSize={.1} cellThickness={.55} cellColor="#263747" sectionSize={.5} sectionColor="#3a5667" fadeDistance={5} infiniteGrid />
    <ContactShadows position={[0, .001, 0]} opacity={.42} scale={2.5} blur={2.5} far={1.5} />
    <Suspense fallback={null}><Environment preset="city" /></Suspense>
    <OrbitControls makeDefault target={[0, .55, 0]} minDistance={.7} maxDistance={4} />
  </>
}

export default function App() {
  const [joints, setJoints] = useState(initial)
  const [trajectoryRequest, setTrajectoryRequest] = useState<TrajectoryRequest | null>(null)
  const trajectoryRequestId = useRef(0)
  const [robotKind, setRobotKind] = useState<RobotKind>('ur5')
  const [gripperOpen, setGripperOpen] = useState(true)
  const [graspObjectPosition, setGraspObjectPosition] = useState<[number, number, number]>([0, 0.035, 0.42])
  const [conveyorPackagePosition, setConveyorPackagePosition] = useState<[number,number,number]>([-0.58,0.245,0.72])
  const [conveyorRunning, setConveyorRunning] = useState(false)
  const [conveyorSpeed, setConveyorSpeed] = useState(0.12)
  const productionTelemetryRef = useRef({opticalInfeed:false,opticalPickup:false,opticalExit:false,productionAuto:false,packagesDetected:0,packagesCompleted:0,activePackageId:0,sortBinA:0,sortBinB:0,cycleTime:0,lastCycleTime:0,sortingDestination:'A' as 'A'|'B'})
  const handleProductionTelemetry = useCallback((value: typeof productionTelemetryRef.current) => { productionTelemetryRef.current = value },[])
  const [productionCommand, setProductionCommand] = useState<{id:number;action:'start'|'resume'|'complete'|'finish';destination:'A'|'B'}|null>(null)
  const productionCommandId = useRef(0)
  const sendProductionAction = useCallback((action:'start'|'resume'|'complete'|'finish',destination:'A'|'B'='A') => setProductionCommand({id:++productionCommandId.current,action,destination}),[])

  const ur5PhysicsRunningRef=useRef(false)
  const modelRef=useRef<LoadedURDF|null>(null)
  const [pickAndPlaceRunning,setPickAndPlaceRunning]=useState(false)
  const sequenceAbortRef=useRef<AbortController|null>(null)
  const trajectoryStatusRef=useRef('Idle')
  const jointsRef=useRef(joints)
  jointsRef.current=joints
  const trajectoryStatusCallback=useCallback((status:string)=>{trajectoryStatusRef.current=status},[])
  const appendProductionLog=useCallback((message:string)=>setPythonOutput(old=>old+'\n'+message),[])
  const cancelPickAndPlace=useCallback(()=>{
    sequenceAbortRef.current?.abort()
    sequenceAbortRef.current=null
    setPickAndPlaceRunning(false)
    setConveyorRunning(false)
    appendProductionLog('Pick-and-place cancelled; conveyor stopped.')
  },[appendProductionLog])
  const runPickAndPlace=useCallback(async(destination:'A'|'B')=>{
    if(sequenceAbortRef.current)return
    if(!ur5PhysicsRunningRef.current||robotKind!=='ur5'||modelRef.current){appendProductionLog('Start built-in UR5 MuJoCo physics first.');return}
    if(!productionTelemetryRef.current.opticalPickup||productionTelemetryRef.current.activePackageId<=0){appendProductionLog('Waiting for a package at the pickup sensor.');return}
    if(safetyTelemetryRef.current.safetyState!=='NORMAL'){appendProductionLog('Sequence blocked by safety state '+safetyTelemetryRef.current.safetyState);return}
    const controller=new AbortController()
    sequenceAbortRef.current=controller
    setPickAndPlaceRunning(true)
    const signal=controller.signal
    const pause=async(ms:number)=>{
      const until=Date.now()+ms
      while(Date.now()<until){
        if(signal.aborted)throw new Error('Sequence cancelled')
        if(safetyTelemetryRef.current.safetyState!=='NORMAL')throw new Error('Safety stop: '+safetyTelemetryRef.current.safetyState)
        await new Promise(resolve=>window.setTimeout(resolve,50))
      }
    }
    const moveTo=async(point:{x:number;y:number;z:number},label:string)=>{
      if(signal.aborted)throw new Error('Sequence cancelled')
      const ik=solveUR5PositionIK(point,jointsRef.current,{maxIterations:240,tolerance:0.012})
      if(!ik.converged)throw new Error(label+' target unreachable; IK residual '+(ik.error*1000).toFixed(1)+' mm')
      trajectoryStatusRef.current='Queued'
      setTrajectoryRequest({id:++trajectoryRequestId.current,target:ik.joints})
      const deadline=Date.now()+18000
      while(['Queued','Running','Paused','Idle'].includes(trajectoryStatusRef.current)){
        if(signal.aborted)throw new Error('Sequence cancelled')
        if(safetyTelemetryRef.current.safetyState!=='NORMAL')throw new Error('Safety stop during '+label)
        if(Date.now()>deadline)throw new Error('Trajectory timeout during '+label)
        await new Promise(resolve=>window.setTimeout(resolve,60))
      }
      if(trajectoryStatusRef.current!=='Completed')throw new Error('Trajectory failed during '+label+': '+trajectoryStatusRef.current)
      jointsRef.current=ik.joints
    }
    try{
      setConveyorRunning(false)
      const pkg=conveyorPackagePosition
      appendProductionLog('Package '+productionTelemetryRef.current.activePackageId+' detected. Pick-and-place to destination '+destination+'.')
      await moveTo({x:pkg[0],y:pkg[1]+0.19,z:pkg[2]},'approach')
      await moveTo({x:pkg[0],y:pkg[1]+0.075,z:pkg[2]},'grasp')
      setGripperOpen(false)
      await pause(1200)
      if(graspTelemetryRef.current.graspStatus!=='STABLE_GRASP')throw new Error('Bilateral grasp not confirmed ('+graspTelemetryRef.current.graspStatus+'). Adjust tool alignment before retrying.')
      appendProductionLog('Stable bilateral finger contact confirmed.')
      await moveTo({x:pkg[0],y:pkg[1]+0.27,z:pkg[2]},'lift')
      const pad=destination==='A'?{x:0.55,z:0.45}:{x:0.55,z:-0.45}
      await moveTo({x:pad.x,y:0.36,z:pad.z},'transfer')
      await moveTo({x:pad.x,y:0.245,z:pad.z},'place')
      setGripperOpen(true)
      await pause(900)
      sendProductionAction('finish',destination)
      appendProductionLog('Package released at destination '+destination+'. Production count updated.')
      await pause(250)
      sendProductionAction('resume','A')
    }catch(error){
      setConveyorRunning(false)
      setGripperOpen(true)
      appendProductionLog('Sequence stopped: '+(error instanceof Error?error.message:String(error)))
    }finally{
      sequenceAbortRef.current=null
      setPickAndPlaceRunning(false)
    }
  },[robotKind,appendProductionLog,conveyorPackagePosition,setTrajectoryRequest,setConveyorRunning,setGripperOpen,sendProductionAction])

  const graspTelemetryRef = useRef({toolForce:[0,0,0] as [number,number,number],toolTorque:[0,0,0] as [number,number,number],leftPadForce:0,rightPadForce:0,graspQuality:0,graspStatus:'NO_CONTACT' as 'NO_CONTACT'|'SINGLE_CONTACT'|'UNBALANCED'|'STABLE_GRASP',graspStableSeconds:0})
  const handleGraspTelemetry = useCallback((value: typeof graspTelemetryRef.current) => { graspTelemetryRef.current = value }, [])
  const safetyTelemetryRef = useRef({safetyState:'NORMAL' as 'NORMAL'|'PROTECTIVE_STOP'|'EMERGENCY_STOP',safetyReason:'',peakJointSpeed:0,peakJointTorque:0,toolForceMagnitude:0,toolTorqueMagnitude:0,selfCollisionCount:0,environmentCollisionCount:0,workcellCollisionCount:0,objectCollisionCount:0,intendedGraspContacts:0,collisionEvents:[] as Array<{kind:string;geomA:string;geomB:string;penetration:number}>})
  const handleSafetyTelemetry = useCallback((value: typeof safetyTelemetryRef.current) => { safetyTelemetryRef.current = value }, [])
  const [mobilePose, setMobilePose] = useState<MobilePose>(resetMobilePose)
  const [physicsRunning, setPhysicsRunning] = useState(false)
  const [ur5PhysicsRunning, setUr5PhysicsRunning] = useState(false)
  const [emergencyStopRequest, setEmergencyStopRequest] = useState(false)
  const handleUR5PhysicsJoints = useCallback((values: number[]) => setJoints(values), [])
  const handleGraspObjectPosition = useCallback((position: [number, number, number]) => setGraspObjectPosition(position), [])
  const handleConveyorPackagePosition = useCallback((position: [number,number,number]) => setConveyorPackagePosition(position), [])
  const handleUR5PhysicsRunning = useCallback((value: boolean) => setUr5PhysicsRunning(value), [])
  const handlePhysicsPose = useCallback((pose: MobilePose) => setMobilePose(pose), [])
  const handlePhysicsRunning = useCallback((value: boolean) => setPhysicsRunning(value), [])
  const [collisionMessage, setCollisionMessage] = useState('No collision')
  const [dynamicObstacles, setDynamicObstacles] = useState<DynamicObstacle[]>(() => getDynamicObstacles(0))
  const dynamicObstaclesRef = useRef<DynamicObstacle[]>(getDynamicObstacles(0))
  const [cameraTracks, setCameraTracks] = useState<CameraTrack[]>([])
  const [yoloDetections, setYoloDetections] = useState<YoloDetection[]>([])
  const handleYoloDetections = useCallback((detections: YoloDetection[]) => setYoloDetections(detections), [])
  const cameraTracksRef = useRef<CameraTrack[]>([])
  const handleCameraTracks = useCallback((tracks: CameraTrack[]) => {
    cameraTracksRef.current = tracks
    setCameraTracks(tracks)
  }, [])
  const getPlanningObstacles = (moving: DynamicObstacle[]) => {
    const observed = cameraTracksRef.current
      .filter(track => track.objectId.startsWith('moving-') && Date.now() - track.lastSeen < 700)
      .map(track => ({ id: track.objectId, name: track.label, x: track.x, z: track.z, width: track.width, depth: track.depth }))
    return moving.map(item => observed.find(track => track.id === item.id) ?? item)
  }
  const simulationTimeRef = useRef(0)
  const lastReplanTimeRef = useRef(-1)
  const [lidarReadings, setLidarReadings] = useState<LidarReading[]>(() => scanLidar(resetMobilePose(), undefined, getDynamicObstacles(0)))
  const [ultrasonicDistance, setUltrasonicDistance] = useState(() => readUltrasonic(resetMobilePose(), undefined, getDynamicObstacles(0)))
  const [navigationInfo, setNavigationInfo] = useState<{ status: NavigationStatus; distance: number; pathPoints: number; expandedNodes: number; goal: NavigationPoint | null }>({ status: 'idle', distance: 0, pathPoints: 0, expandedNodes: 0, goal: null })
  const navigationRef = useRef<{ status: NavigationStatus; path: NavigationPoint[]; waypointIndex: number; goal: NavigationPoint | null; expandedNodes: number }>({ status: 'idle', path: [], waypointIndex: 0, goal: null, expandedNodes: 0 })
  const mobilePoseRef = useRef<MobilePose>(resetMobilePose())
  const wheelCommand = useRef({ left: 0, right: 0 })
  const [pythonCode, setPythonCode] = useState(ur5PythonExample)
  const [pythonOutput, setPythonOutput] = useState('Python console ready. Run a program to control the selected robot.')
  const [pythonBusy, setPythonBusy] = useState(false)
  const pythonAbortRef = useRef<AbortController | null>(null)
  const [running, setRunning] = useState(false)
  const [tab, setTab] = useState<'joints' | 'console' | 'target' | 'code'>('joints')
  const [target, setTarget] = useState<[number, number, number]>(() => { const p = calculateUR5(initial).endEffector; return [p.x, p.y, p.z] })
  const [ikMessage, setIkMessage] = useState('Set a reachable XYZ target, then solve.')
  const [model, setModel] = useState<LoadedURDF | null>(null)
  ur5PhysicsRunningRef.current=ur5PhysicsRunning
  modelRef.current=model
  const [importError, setImportError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const projectInput = useRef<HTMLInputElement>(null)
  const undoStack = useRef<number[][]>([])
  const redoStack = useRef<number[][]>([])
  useEffect(() => { if (model) applyURDFJointValues(model, joints) }, [model, joints])
  useEffect(() => { mobilePoseRef.current = mobilePose }, [mobilePose])
  useEffect(() => {
    if (!running || (robotKind === 'ur5' && !model && ur5PhysicsRunning)) return
    const started = Date.now()
    const timer = window.setInterval(() => {
      const t = (Date.now() - started) / 1000
      setJoints(model
        ? model.joints.map((joint, i) => Math.max(joint.lower, Math.min(joint.upper, 22 * Math.sin(t * 0.7 + i * 0.65))))
        : initial.map((home, i) => home + 22 * Math.sin(t * 0.7 + i * 0.65)))
    }, 33)
    return () => window.clearInterval(timer)
  }, [running, model, robotKind, ur5PhysicsRunning])
  useEffect(() => {
    if (robotKind !== 'mobile' || model || physicsRunning) return
    let previous = performance.now()
    const timer = window.setInterval(() => {
      const now = performance.now()
      const dt = Math.min((now - previous) / 1000, 0.05)
      previous = now
      simulationTimeRef.current += dt
      const movingNow = getDynamicObstacles(simulationTimeRef.current)
      dynamicObstaclesRef.current = movingNow
      setDynamicObstacles(movingNow)
      let command = wheelCommand.current
      if (navigationRef.current.status === 'navigating' && navigationRef.current.path.length) {
        const nav = navigationRef.current
        const planningObstacles = getPlanningObstacles(movingNow)
        if (pathIntersectsObstacles(nav.path, nav.waypointIndex, planningObstacles) && simulationTimeRef.current - lastReplanTimeRef.current > 0.45) {
          lastReplanTimeRef.current = simulationTimeRef.current
          const replacement = nav.goal ? planNavigationPath(mobilePoseRef.current, nav.goal, planningObstacles) : null
          if (replacement) {
            nav.path = replacement.path
            nav.waypointIndex = 0
            nav.expandedNodes = replacement.expandedNodes
          } else {
            nav.status = 'blocked'
            command = { left: 0, right: 0 }
            wheelCommand.current = { left: 0, right: 0 }
            setNavigationInfo(info => ({ ...info, status: 'blocked' }))
          }
        }
      }
      if (navigationRef.current.status === 'navigating' && navigationRef.current.path.length) {
        const control = computeNavigationCommand(mobilePoseRef.current, navigationRef.current.path, navigationRef.current.waypointIndex)
        navigationRef.current.waypointIndex = control.waypointIndex
        navigationRef.current.status = control.status
        command = control.command
        setNavigationInfo({ status: control.status, distance: control.distanceToGoal, pathPoints: navigationRef.current.path.length, expandedNodes: navigationRef.current.expandedNodes, goal: navigationRef.current.goal })
      }
      const result = integrateMobileWithCollisions(mobilePoseRef.current, command, dt, movingNow)
      if (result.collided && navigationRef.current.status === 'navigating') {
        navigationRef.current.status = 'blocked'
        wheelCommand.current = { left: 0, right: 0 }
        setNavigationInfo(info => ({ ...info, status: 'blocked' }))
      }
      if (navigationRef.current.status === 'arrived' || navigationRef.current.status === 'blocked') wheelCommand.current = { left: 0, right: 0 }
      mobilePoseRef.current = result.pose
      setMobilePose(result.pose)
      setCollisionMessage(result.collided ? 'Collision: ' + result.obstacle : 'No collision')
      setLidarReadings(scanLidar(result.pose, DEFAULT_SENSOR_CONFIG, movingNow))
      setUltrasonicDistance(readUltrasonic(result.pose, DEFAULT_SENSOR_CONFIG, movingNow))
    }, 33)
    return () => window.clearInterval(timer)
  }, [robotKind, model, physicsRunning])
  const activeNames = model ? model.joints.map(j => j.name) : robotKind === 'planar2r' ? ['Shoulder', 'Elbow'] : robotKind === 'mobile' ? ['Left wheel speed', 'Right wheel speed'] : names
  const activeLimits = model ? model.joints.map(j => [j.lower, j.upper]) : robotKind === 'mobile' ? [[-8, 8], [-8, 8]] : robotKind === 'planar2r' ? [[-180, 180], [-180, 180]] : limits
  const importFile = async (file?: File) => {
    if (!file) return
    try {
      const parsed = parseURDF(await file.text())
      setModel(parsed)
      undoStack.current = []; redoStack.current = []; setJoints(parsed.joints.map(() => 0))
      setRunning(false)
      setTab('joints')
      setImportError(parsed.unsupportedMeshes ? parsed.unsupportedMeshes + ' mesh visual(s) need STL/DAE asset support; primitive geometry was loaded.' : '')
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Could not import this URDF file.')
    }
  }
  const fk = useMemo(() => calculateUR5(joints), [joints])
  const update = (i: number, v: number) => { if (robotKind === 'mobile' && navigationRef.current.status === 'navigating') cancelNavigation(); setJoints(old => {
    undoStack.current.push([...old])
    if (undoStack.current.length > 80) undoStack.current.shift()
    redoStack.current = []
    const next = old.map((x, j) => i === j ? v : x)
    if (robotKind === 'mobile') wheelCommand.current = { left: next[0] ?? 0, right: next[1] ?? 0 }
    return next
  }) }
  const undo = () => {
    const previous = undoStack.current.pop()
    if (!previous) return
    redoStack.current.push([...joints])
    setJoints(previous)
    setRunning(false)
  }
  const redo = () => {
    const next = redoStack.current.pop()
    if (!next) return
    undoStack.current.push([...joints])
    setJoints(next)
    setRunning(false)
  }
  const savePose = () => {
    const payload = { project: 'ZEMA Studio', version: 3, gripperOpen, robot: model?.robotName ?? (robotKind === 'ur5' ? 'UR5 CB3' : robotKind === 'planar2r' ? 'Planar 2R' : 'Differential Drive'), units: { jointAngles: 'degrees', position: 'metres' }, joints, mobilePose, wheelCommand: wheelCommand.current, endEffector: !model && robotKind === 'ur5' ? position : null, savedAt: new Date().toISOString() }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'zema-studio-project.json'
    anchor.click()
    URL.revokeObjectURL(url)
  }
  const importProject = async (file?: File) => {
    if (!file) return
    try {
      const data = JSON.parse(await file.text()) as { project?: string; robot?: string; joints?: number[]; gripperOpen?: boolean; mobilePose?: MobilePose; wheelCommand?: { left: number; right: number } }
      if (data.project !== 'ZEMA Studio' || !Array.isArray(data.joints)) throw new Error('This is not a valid ZEMA Studio project file.')
      const kind: RobotKind = data.robot === 'Planar 2R' ? 'planar2r' : data.robot === 'Differential Drive' ? 'mobile' : 'ur5'
      setModel(null); setRobotKind(kind); setJoints(data.joints.map(Number)); setGripperOpen(data.gripperOpen ?? true); setRunning(false)
      const pose = data.mobilePose ?? resetMobilePose()
      setMobilePose(pose); mobilePoseRef.current = pose
      wheelCommand.current = data.wheelCommand ?? { left: 0, right: 0 }
      setImportError('Project loaded: ' + data.robot)
      setTab('joints')
    } catch (error) { setImportError(error instanceof Error ? error.message : 'Could not load project file.') }
  }
  const solveTarget = () => {
    if (model) { setIkMessage('Position IK currently supports the built-in UR5 model.'); return }
    const result = solveUR5PositionIK({ x: target[0], y: target[1], z: target[2] }, joints)
    undoStack.current.push([...joints]); redoStack.current = []; setJoints(result.joints)
    setIkMessage(`${result.converged ? 'Target reached' : 'Best solution found'} · residual ${(result.error * 1000).toFixed(1)} mm · ${result.iterations} iterations`)
  }
  const position = fk.endEffector
  const chooseRobot = (kind: RobotKind) => { cancelNavigation(); setMobilePose(resetMobilePose()); wheelCommand.current = { left: 0, right: 0 }; setModel(null); setRobotKind(kind); setRunning(false); setGripperOpen(true); setJoints(kind === 'ur5' ? initial : [0, 0]); setPythonCode(kind === 'mobile' ? 'drive(3.0, 3.0)\\nawait wait(2)\\ndrive(0.0, 0.0)\\nlog(odometry())' : kind === 'planar2r' ? 'move_joints([45, -30])\\nlog(\"Planar arm command sent\")' : ur5PythonExample); setTab('joints'); setImportError('') }
  const startNavigation = (x: number, z: number) => {
    if (robotKind !== 'mobile' || model) return false
    const goal = { x: Number(x), z: Number(z) }
    if (!Number.isFinite(goal.x) || !Number.isFinite(goal.z) || goal.x < -1.4 || goal.x > 1.4 || goal.z < -1.4 || goal.z > 1.4) return false
    const plan = planNavigationPath(mobilePoseRef.current, goal, getPlanningObstacles(dynamicObstaclesRef.current))
    wheelCommand.current = { left: 0, right: 0 }
    if (!plan) {
      navigationRef.current = { status: 'no_path', path: [], waypointIndex: 0, goal, expandedNodes: 0 }
      setNavigationInfo({ status: 'no_path', distance: 0, pathPoints: 0, expandedNodes: 0, goal })
      return false
    }
    navigationRef.current = { status: 'navigating', path: plan.path, waypointIndex: 0, goal, expandedNodes: plan.expandedNodes }
    setNavigationInfo({ status: 'navigating', distance: Math.hypot(goal.x - mobilePoseRef.current.x, goal.z - mobilePoseRef.current.z), pathPoints: plan.path.length, expandedNodes: plan.expandedNodes, goal })
    return true
  }
  const cancelNavigation = () => {
    navigationRef.current = { status: 'idle', path: [], waypointIndex: 0, goal: null, expandedNodes: 0 }
    wheelCommand.current = { left: 0, right: 0 }
    setNavigationInfo({ status: 'idle', distance: 0, pathPoints: 0, expandedNodes: 0, goal: null })
  }
  const stopProgram = () => {
    const controller = pythonAbortRef.current
    if (!controller) return
    controller.abort()
    pythonAbortRef.current = null
    // Freeze the arm at its latest measured pose; stop every active workcell action.
    wheelCommand.current = { left: 0, right: 0 }
    setRunning(false)
    if (robotKind === 'mobile') setJoints([0, 0])
    else setJoints([...jointsRef.current])
    cancelPickAndPlace()
    setConveyorRunning(false)
    cancelNavigation()
    setPythonOutput(old => old + "\nSTOP: Python worker terminated; arm target held; conveyor and mobile drive stopped.\n")
  }
  const runProgram = async () => {
    if (pythonAbortRef.current) return
    const controller = new AbortController()
    pythonAbortRef.current = controller
    setPythonBusy(true); setRunning(false); setPythonOutput('Starting browser Python runtime...\n')
    const log = (message: string) => setPythonOutput(old => old + message + (message.endsWith('\n') ? '' : '\n'))
    try {
      await runPythonProgram(pythonCode, {
        moveJoints: (angles) => {
          if (model) { log('Python joint control for imported URDF models is not enabled yet.'); return }
          if (!Array.isArray(angles) || angles.length < activeNames.length) { log('move_joints requires at least ' + activeNames.length + ' numeric joint values.'); return }
          const next = Array.from({ length: activeNames.length }, (_, i) => {
            const value = Number(angles[i])
            if (!Number.isFinite(value)) throw new Error('Joint ' + i + ' target is not a finite number.')
            return Math.max(activeLimits[i][0], Math.min(activeLimits[i][1], value))
          })
          setRunning(false)
          setJoints(next)
          if (robotKind === 'mobile') wheelCommand.current = { left: next[0] ?? 0, right: next[1] ?? 0 }
          log('Python applied ' + next.length + ' joint targets: [' + next.map(v => v.toFixed(1)).join(', ') + '] degrees.')
        },
        setJoint: (index, angle) => { if (index < 0 || index >= activeNames.length) { log('Joint index out of range.'); return }; setJoints(old => { const next = old.map((v,i) => i === index ? Math.max(activeLimits[i][0], Math.min(activeLimits[i][1], Number(angle))) : v); if (robotKind === 'mobile') wheelCommand.current = { left: next[0] ?? 0, right: next[1] ?? 0 }; return next }) },
        setGripper: (opening) => { if (robotKind !== 'ur5' || model) { log('The built-in UR5 CB3 gripper is available only on the built-in UR5.'); return }; const open = Number(opening) >= 0.5; setGripperOpen(open); log(open ? 'Gripper opened.' : 'Gripper closed.') },
        moveLinear: (x,y,z) => { if (robotKind !== 'ur5' || model) { log('move_linear is currently available for the built-in UR5 only.'); return }; const result = solveUR5PositionIK({x:Number(x),y:Number(y),z:Number(z)}, joints); setJoints(result.joints); log('IK ' + (result.converged ? 'converged' : 'best effort') + ' · error ' + (result.error*1000).toFixed(1) + ' mm') },
        log,
        wait: (seconds) => new Promise((resolve, reject) => {
          if (controller.signal.aborted) { reject(new Error('Python program stopped by user.')); return }
          const timer = window.setTimeout(() => { controller.signal.removeEventListener('abort', onAbort); resolve() }, Math.max(0, Math.min(30, Number(seconds)*1000)))
          const onAbort = () => { window.clearTimeout(timer); reject(new Error('Python program stopped by user.')) }
          controller.signal.addEventListener('abort', onAbort, { once: true })
        }),
        drive: (left, right) => { if (robotKind !== 'mobile' || model) { log('drive(left, right) is only available for the built-in differential-drive robot.'); return }; cancelNavigation(); wheelCommand.current = { left: Number(left), right: Number(right) }; setJoints([Number(left), Number(right)]); log('Wheel speeds set · left ' + Number(left).toFixed(2) + ' rad/s · right ' + Number(right).toFixed(2) + ' rad/s') },
        navigateTo: (x, z) => { if (robotKind !== 'mobile' || model) { log('navigate_to(x, z) requires the built-in differential-drive robot.'); return false }; const ok = startNavigation(x, z); log(ok ? 'Navigation path planned. Goal: (' + x.toFixed(2) + ', ' + z.toFixed(2) + ')' : 'No safe path found. Check that the goal is inside the free workspace.'); return ok },
        cancelNavigation,
        readNavigationStatus: () => navigationRef.current.status,
        readForceTorqueStatus: () => JSON.stringify(graspTelemetryRef.current),
        readSafetyStatus: () => JSON.stringify(safetyTelemetryRef.current),
        readProductionStatus: () => JSON.stringify(productionTelemetryRef.current),
        emergencyStop: () => { setEmergencyStopRequest(true); log('Simulation emergency-stop request sent.'); },
        setConveyorRunning: (enabled) => { if(robotKind!=='ur5'||model){log('Conveyor controls require the built-in UR5 workcell.');return};setConveyorRunning(enabled);log(enabled?'Conveyor started.':'Conveyor stopped.'); },
        setConveyorSpeed: (speed) => { if(robotKind!=='ur5'||model){log('Conveyor controls require the built-in UR5 workcell.');return};const next=Math.max(0.02,Math.min(0.30,Number(speed)));setConveyorSpeed(next);log('Conveyor speed set to '+next.toFixed(2)+' m/s.'); },
        runPickAndPlace: (destination) => runPickAndPlace(destination),
        cancelPickAndPlace,
        productionAction: (action,destination) => { if(robotKind!=='ur5'||model){log('Production-line controls require the built-in UR5 workcell.');return};sendProductionAction(action,destination);setConveyorRunning(true);log('Production-line command: '+action+(action==='complete'?' → bin '+destination:'')); },
        readOdometry: () => ({ ...mobilePoseRef.current }),
        readLidar: () => scanLidar(mobilePoseRef.current, DEFAULT_SENSOR_CONFIG, dynamicObstaclesRef.current).map(reading => reading.distance),
        readUltrasonic: () => readUltrasonic(mobilePoseRef.current, DEFAULT_SENSOR_CONFIG, dynamicObstaclesRef.current),
        readCameraDetections: () => JSON.stringify(cameraTracksRef.current.filter(track => Date.now() - track.lastSeen < 700).map(track => ({ id: track.trackId, label: track.label, x: track.x, z: track.z, confidence: track.confidence, distance: track.distance, velocity_x: track.velocityX, velocity_z: track.velocityZ }))),
        readYoloDetections: () => JSON.stringify(yoloDetections),
      }, controller.signal)
      log('Program finished.')
    } catch (error) { log(controller.signal.aborted ? 'Program stopped by user.' : 'Python error: ' + (error instanceof Error ? error.message : String(error))) }
    finally { if (pythonAbortRef.current === controller) pythonAbortRef.current = null; setPythonBusy(false) }
  }
  return <main className="app">
    <header className="topbar">
      <div className="brand"><div className="brand-icon"><Cpu size={19}/></div><div><b>ZEMA <em>STUDIO</em></b><small>ROBOTICS WORKSPACE</small></div></div>
      <div className="project"><i/> {model ? model.robotName : robotKind === 'ur5' ? 'UR5 CB3 Kinematics Lab' : robotKind === 'planar2r' ? 'Planar 2R Robot Lab' : 'Differential Drive Robot Lab'}</div>
      <div className="industrial-status"><span><i/> SIMULATION ONLINE</span><span>ENGINE: WEBASSEMBLY</span><span className="not-certified">NOT SAFETY-CERTIFIED</span></div>
      <div className="actions"><button className="icon" title="Undo joint change" onClick={undo}><Undo2/></button><button className="icon" title="Redo joint change" onClick={redo}><Redo2/></button><button className="secondary" onClick={() => fileInput.current?.click()}><FolderOpen size={15}/> Import URDF</button><input ref={fileInput} type="file" accept=".urdf,.xml,text/xml" hidden onChange={e => importFile(e.target.files?.[0])}/><button className="secondary" onClick={() => projectInput.current?.click()}><FolderOpen size={15}/> Open project</button><input ref={projectInput} type="file" accept=".json,application/json" hidden onChange={e => importProject(e.target.files?.[0])}/><button className="secondary" onClick={savePose}><Save size={15}/> Save project</button><button className="run" onClick={() => setRunning(v => !v)}>{running ? <Square size={14}/> : <Play size={14}/>} {running ? 'Pause' : 'Run'}</button></div>
    </header>
    <div className="layout">
      <aside className="left">
        <div className="label">PROJECT</div>
        <div className="tree"><b><FolderOpen size={15}/> {model ? model.robotName : 'UR5 CB3 Kinematics Lab'}</b><span className="chosen"><Box size={15}/> {model ? model.robotName : 'UR5 CB3'} <small>{activeNames.length} DOF</small></span><span><Layers3 size={15}/> World</span><span><Activity size={15}/> Lighting</span></div>
        <hr/><div className="label">ROBOT LIBRARY</div>
        <button className={'library ' + (!model && robotKind === 'ur5' ? 'selected' : '')} onClick={() => chooseRobot('ur5')}><Move3D/><span><b>UR5 CB3</b><small>Industrial arm · 6 DOF</small></span>{!model && robotKind === 'ur5' && <i>ACTIVE</i>}</button>
        <button className={'library ' + (!model && robotKind === 'planar2r' ? 'selected' : '')} onClick={() => chooseRobot('planar2r')}><Box/><span><b>Planar 2R</b><small>Educational arm · 2 DOF</small></span>{!model && robotKind === 'planar2r' && <i>ACTIVE</i>}</button>
        <button className={'library ' + (!model && robotKind === 'mobile' ? 'selected' : '')} onClick={() => chooseRobot('mobile')}><Cpu/><span><b>Differential Drive</b><small>Mobile robot · 2 wheels</small></span>{!model && robotKind === 'mobile' && <i>ACTIVE</i>}</button>
        <button className={'library ' + (model ? 'selected' : '')} onClick={() => fileInput.current?.click()}><FolderOpen/><span><b>Import URDF</b><small>Load a custom robot</small></span></button>
        <hr/><div className="label">SCENE TOOLS</div>
        <div className="toolrow"><Grid3X3/> Grid & axes <i className="toggle"/></div>
        <div className="toolrow"><Gauge/> MuJoCo physics <small>WASM</small></div>
        <button className="toolrow tool-button" onClick={() => setTab('code')}><Code2/> Python script editor <small>READY</small></button>
      </aside>
      <section className="workspace">
        <div className="toolbar"><span><Move3D/> <SlidersHorizontal/> </span><b><i/> 3D VIEWPORT / PERSPECTIVE</b><button><Settings2 size={15}/> World</button></div>
        <div className="viewport"><Canvas shadows camera={{ position: [1.8, 1.35, 2.1], fov: 42 }} dpr={[1, 1.5]}><Scene joints={joints} model={model} target={target} robotKind={robotKind} mobilePose={mobilePose} lidarReadings={lidarReadings} navigationPath={navigationRef.current.path} dynamicObstacles={dynamicObstacles} gripperOpen={gripperOpen} graspObjectPosition={graspObjectPosition} conveyorPackagePosition={conveyorPackagePosition} conveyorRunning={conveyorRunning} conveyorSpeed={conveyorSpeed}/></Canvas><div className="hud"><small>ACTIVE MODEL</small><b>{model ? model.robotName : robotKind === 'ur5' ? 'UR5 CB3 · 6 AXIS ARM' : robotKind === 'planar2r' ? 'PLANAR 2R · 2 AXIS ARM' : 'DIFFERENTIAL DRIVE · MOBILE'}</b><span>{model ? 'Imported URDF model' : robotKind === 'ur5' ? 'UR5 CB3 standard DH forward kinematics' : robotKind === 'planar2r' ? 'Two-link planar kinematics' : 'Differential-drive kinematics · live odometry'}</span>{robotKind === 'mobile' && !model && <span>{collisionMessage}</span>}</div><div className="viewport-status"><i/> {physicsRunning || ur5PhysicsRunning ? 'MUJOCO PHYSICS RUNNING' : running ? 'KINEMATICS RUNNING' : 'SIMULATION READY'}</div></div>
        <div className="bottom"><nav><button className={tab === 'joints' ? 'active' : ''} onClick={() => setTab('joints')}><SlidersHorizontal/> Joint controls</button><button className={tab === 'target' ? 'active' : ''} onClick={() => setTab('target')}><Crosshair/> XYZ target</button><button className={tab === 'console' ? 'active' : ''} onClick={() => setTab('console')}><Terminal/> Console</button><button className={tab === 'code' ? 'active' : ''} onClick={() => setTab('code')}><Code2/> Python</button><small>{robotKind === 'mobile' ? 'WHEEL SPEEDS IN RAD/S · POSITION IN METRES' : 'JOINT INPUTS IN DEGREES · MODEL DIMENSIONS IN METRES'}</small></nav>
          {tab === 'code' ? <div className="python-panel"><div className="python-editor"><div className="python-toolbar"><b>PYTHON 3 · ISOLATED WEB WORKER</b><div className="python-actions"><button className="run" onClick={runProgram} disabled={pythonBusy}>{pythonBusy ? 'Running…' : '▶ Run program'}</button><button className="secondary" onClick={stopProgram} disabled={!pythonBusy}><Square size={13}/> Stop</button></div></div><textarea spellCheck={false} value={pythonCode} onChange={e => setPythonCode(e.target.value)} placeholder={'# Control the selected robot\nmove_joints([0, -90, -90, -90, 90, 0])\nlog("Robot command sent")'}/></div><pre className="python-output">{pythonOutput}</pre></div> : tab === 'joints' ? <div className="joint-grid">{activeNames.map((n, i) => <label key={n}><span>{n}<b>{(joints[i] ?? 0).toFixed(1)}{robotKind === 'mobile' ? ' rad/s' : '°'}</b></span><input type="range" min={activeLimits[i][0]} max={activeLimits[i][1]} step={robotKind === 'mobile' ? '0.1' : '1'} value={joints[i] ?? 0} onChange={e => update(i, Number(e.target.value))}/><small>{robotKind === 'mobile' ? (i === 0 ? 'LEFT WHEEL · ' : 'RIGHT WHEEL · ') : 'J' + (i + 1) + ' · '}{activeLimits[i][0].toFixed(0)}{robotKind === 'mobile' ? ' rad/s' : '°'} <i>{activeLimits[i][1].toFixed(0)}{robotKind === 'mobile' ? ' rad/s' : '°'}</i></small></label>)}</div> : tab === 'target' ? <div className="target-panel"><div className="target-fields">{(['X', 'Y', 'Z'] as const).map((axis, index) => <label key={axis}>{axis} <small>METRES</small><input type="number" step="0.01" value={target[index]} onChange={e => setTarget(old => old.map((v, i) => i === index ? Number(e.target.value) : v) as [number, number, number])}/></label>)}</div><button className="run" onClick={solveTarget} disabled={!!model || robotKind !== 'ur5'}> <Crosshair size={14}/> Solve position IK</button><span>{ikMessage}</span></div> : <div className="console"><b>FK + IK ENGINE</b> Standard Denavit–Hartenberg forward kinematics plus damped-least-squares position inverse kinematics. The IK solver controls XYZ position only; tool orientation is not constrained. Physics and collision solving are not connected yet.</div>}
        </div>
      </section>
      <aside className="right">
        <small className="eyebrow">INSPECTOR</small><h2>{model ? model.robotName : robotKind === 'ur5' ? 'UR5 CB3' : robotKind === 'planar2r' ? 'Planar 2R' : 'Differential Drive'}</h2>
        <MobileCameraPanel active={robotKind === 'mobile' && !model} pose={mobilePose} obstacles={dynamicObstacles} onTracks={handleCameraTracks} onYoloDetections={handleYoloDetections}/>
        <MuJoCoPhysicsPanel active={robotKind === 'mobile' && !model} wheelSpeeds={[wheelCommand.current.left, wheelCommand.current.right]} onPose={handlePhysicsPose} onRunningChange={handlePhysicsRunning}/>
        <TrajectoryPanel active={robotKind === 'ur5' && !model} joints={joints} request={trajectoryRequest} onJoints={setJoints} onStatus={trajectoryStatusCallback}/>
        <MuJoCoUR5PhysicsPanel active={robotKind === 'ur5' && !model} joints={joints} gripperOpen={gripperOpen} onJoints={handleUR5PhysicsJoints} onObjectPosition={handleGraspObjectPosition} onConveyorPackagePosition={handleConveyorPackagePosition} conveyorRunning={conveyorRunning} conveyorSpeed={conveyorSpeed} onConveyorRunningChange={setConveyorRunning} onConveyorSpeedChange={setConveyorSpeed} productionCommand={productionCommand} onProductionAction={sendProductionAction} onRunPickAndPlace={runPickAndPlace} onCancelPickAndPlace={cancelPickAndPlace} pickAndPlaceRunning={pickAndPlaceRunning} onProductionTelemetry={handleProductionTelemetry} onGraspTelemetry={handleGraspTelemetry} onSafetyTelemetry={handleSafetyTelemetry} emergencyStopRequest={emergencyStopRequest} onSafetyReset={() => setEmergencyStopRequest(false)} onRunningChange={handleUR5PhysicsRunning}/>
        {!model && robotKind === 'ur5' && <section><h3>PARALLEL GRIPPER</h3><p>State <b className={gripperOpen ? 'good' : ''}>{gripperOpen ? 'OPEN' : 'CLOSED'}</b></p><div style={{display:'flex',gap:7}}><button className="secondary" onClick={() => setGripperOpen(true)} disabled={gripperOpen}>Open gripper</button><button className="run" onClick={() => setGripperOpen(false)} disabled={!gripperOpen}>Close gripper</button></div><p style={{color:'#849aa8',lineHeight:1.45}}>Two-finger gripper attached to the tool flange. Open/close commands drive MuJoCo slide actuators when physics is running; the conveyor package is the same free body used for finger contact, grasp validation, lifting and placement. This is a simplified simulation, not a calibrated gripper.</p></section>}
        {model ? <section><h3>IMPORTED MODEL</h3><p>Robot name <b>{model.robotName}</b></p><p>Movable joints <b>{model.joints.length}</b></p><p>Unsupported meshes <b>{model.unsupportedMeshes}</b></p></section>  : robotKind === 'ur5' ? <section><h3>END-EFFECTOR POSITION</h3><p>X <b>{position.x.toFixed(4)} m</b></p><p>Y <b>{position.y.toFixed(4)} m</b></p><p>Z <b>{position.z.toFixed(4)} m</b></p></section> : <section><h3>MODEL TYPE</h3><p>Robot <b>{robotKind === 'planar2r' ? 'Planar 2R' : 'Differential drive'}</b></p><p>Control inputs <b>{activeNames.length}</b></p></section>}
        <section><h3>VIRTUAL SENSORS</h3><p>LiDAR <b>36 beams · 360°</b></p><p>Camera detections <b>{yoloDetections.length} YOLO · {cameraTracks.filter(track => Date.now() - track.lastSeen < 700).length} sim</b></p><p>Moving objects <b>{dynamicObstacles.length} simulated</b></p><p>Front ultrasonic <b>{ultrasonicDistance.toFixed(2)} m</b></p><p>Nearest return <b>{Math.min(...lidarReadings.map(reading => reading.distance)).toFixed(2)} m</b></p></section>
        <section><h3>AUTONOMOUS NAVIGATION</h3><p>Replanning <b>Live · obstacle-aware</b></p><p>Status <b className={navigationInfo.status === 'navigating' ? 'good' : navigationInfo.status === 'blocked' || navigationInfo.status === 'no_path' ? 'pending' : ''}>{navigationInfo.status.toUpperCase()}</b></p><p>Goal <b>{navigationInfo.goal ? navigationInfo.goal.x.toFixed(2) + ', ' + navigationInfo.goal.z.toFixed(2) + ' m' : '—'}</b></p><p>Distance <b>{navigationInfo.status === 'idle' ? '—' : navigationInfo.distance.toFixed(2) + ' m'}</b></p><p>Path / A* nodes <b>{navigationInfo.pathPoints} / {navigationInfo.expandedNodes}</b></p><div className="navigation-actions"><button className="secondary" onClick={() => startNavigation(-0.2, 1.0)} disabled={robotKind !== 'mobile' || !!model}>Demo goal</button><button className="secondary" onClick={cancelNavigation} disabled={navigationInfo.status === 'idle'}>Stop navigation</button></div></section>
        <section><h3>COLLISION STATUS</h3><p>Mobile collision model <b>{robotKind === 'mobile' && !model ? 'Active · circle vs AABB' : 'Mobile robot only'}</b></p><p>Contact <b className={collisionMessage.startsWith('Collision:') ? 'pending' : 'good'}>{robotKind === 'mobile' && !model ? collisionMessage : '—'}</b></p></section>
        <section><h3>ENGINEERING READINESS</h3><p>Execution mode <b className="good">Browser simulation</b></p><p>Dynamics <b>{(robotKind === 'ur5' ? ur5PhysicsRunning : physicsRunning) ? 'MuJoCo active' : 'Available · paused'}</b></p><p>Motion validation <b className="pending">Not certified</b></p><p>Hardware connection <b>Not connected</b></p><p>Safety scope <b>Software simulation only</b></p></section>
        <section><h3>ROBOT CONFIGURATION</h3><p>Robot type <b>{model ? 'URDF' : robotKind === 'ur5' ? 'UR5 CB3' : robotKind === 'planar2r' ? 'Planar 2R' : 'Differential drive'}</b></p><p>Degrees of freedom <b>{activeNames.length} {robotKind === 'mobile' ? 'wheel inputs' : 'joints'}</b></p><p>Kinematics <b className="good">{model ? 'URDF joints' : robotKind === 'ur5' ? 'Active · DH' : 'Visual model active'}</b></p><p>Physics <b className={physicsRunning ? 'good' : 'pending'}>{(robotKind === 'ur5' ? ur5PhysicsRunning : physicsRunning) ? 'MuJoCo · running' : 'MuJoCo · ready / paused'}</b></p></section>
        <section><h3>JOINT SUMMARY</h3>{activeNames.map((n, i) => <p key={n}>J{i + 1} <small>{n}</small><b>{(joints[i] ?? 0).toFixed(1)}°</b></p>)}</section>
        <button className="reset" onClick={() => { cancelNavigation(); undoStack.current.push([...joints]); redoStack.current = []; setJoints(model ? model.joints.map(() => 0) : robotKind === 'ur5' ? initial : [0, 0]); setMobilePose(resetMobilePose()); setGripperOpen(true); setGraspObjectPosition([0, 0.035, 0.42]); setCollisionMessage('No collision'); wheelCommand.current = { left: 0, right: 0 }; setRunning(false) }}><RotateCcw/> Reset robot pose</button>
        <div className="note"><Activity/><span><b>{model ? 'URDF model loaded' : 'Forward kinematics enabled'}</b><small>{model ? 'Primitive link geometry and revolute/continuous joints are supported. External mesh files and prismatic joints are not yet implemented.' : 'Joint angles are evaluated with the UR5 standard DH parameter set. The rendered UR5 CB3 is a procedural visual model, not official manufacturer CAD geometry.'}</small></span></div>{importError && <div className="import-message">{importError}</div>}
      </aside>
    </div>
    <footer><span>● Kinematics ready</span><span>WORLD: METRES · DEGREES</span><span>WEBGL · THREE.JS</span><span>ZEMA STUDIO © 2026</span></footer>
  </main>
}
