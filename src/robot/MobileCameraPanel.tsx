import { useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { COLLISION_OBSTACLES } from './collisionEngine'
import type { DynamicObstacle } from './dynamicObstacleEngine'
import { detectCameraObjects, updateCameraTracks, type CameraTrack } from './cameraVisionEngine'
import { createYoloSession, detectWithYolo, type YoloDetection, type YoloModel } from './yoloEngine'
import type { MobilePose } from './mobileDrive'

function CameraScene({ pose, obstacles, onTracks, onCanvas }: {
  pose: MobilePose
  obstacles: DynamicObstacle[]
  onTracks: (tracks: CameraTrack[]) => void
  onCanvas: (canvas: HTMLCanvasElement) => void
}) {
  const { camera, size, gl } = useThree()
  const tracksRef = useRef<CameraTrack[]>([])
  const lastFrameRef = useRef(0)
  useEffect(()=>{onCanvas(gl.domElement)},[gl,onCanvas])
  useFrame(() => {
    const directionX = Math.sin(pose.heading)
    const directionZ = Math.cos(pose.heading)
    camera.position.set(pose.x, 0.48, pose.z)
    camera.lookAt(pose.x + directionX * 2, 0.28, pose.z + directionZ * 2)
    camera.updateProjectionMatrix()
    const now = performance.now()
    if (now - lastFrameRef.current < 160) return
    lastFrameRef.current = now
    const detections = detectCameraObjects(camera, [...COLLISION_OBSTACLES, ...obstacles], size)
    tracksRef.current = updateCameraTracks(tracksRef.current, detections, now)
    onTracks(tracksRef.current)
  })
  return <>
    <color attach="background" args={['#111b26']} />
    <ambientLight intensity={1.1} />
    <directionalLight position={[2, 5, 1]} intensity={1.5} />
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
      <planeGeometry args={[4, 4]} />
      <meshStandardMaterial color="#263542" />
    </mesh>
    {[...COLLISION_OBSTACLES, ...obstacles].map(item => <mesh key={item.id} position={[item.x, 0.13, item.z]}>
      <boxGeometry args={[item.width, 0.26, item.depth]} />
      <meshStandardMaterial color={'dynamic' in item && item.dynamic ? '#e49a42' : '#607d91'} roughness={0.8} />
    </mesh>)}
  </>
}

export default function MobileCameraPanel({ active, pose, obstacles, onTracks, onYoloDetections }: {
  active: boolean
  pose: MobilePose
  obstacles: DynamicObstacle[]
  onTracks: (tracks: CameraTrack[]) => void
  onYoloDetections: (detections: YoloDetection[]) => void
}) {
  const [tracks, setTracks] = useState<CameraTrack[]>([])
  const [yoloDetections,setYoloDetections]=useState<YoloDetection[]>([])
  const [modelStatus,setModelStatus]=useState('No YOLO model loaded')
  const [modelError,setModelError]=useState('')
  const [inferenceMs,setInferenceMs]=useState(0)
  const [modelReady,setModelReady]=useState(false)
  const canvasRef=useRef<HTMLCanvasElement|null>(null)
  const sessionRef=useRef<YoloModel|null>(null)
  const inferenceBusy=useRef(false)
  const cameraTracks = tracks.filter(track => performance.now() - track.lastSeen < 700)
  const handleCanvas=(canvas:HTMLCanvasElement)=>{canvasRef.current=canvas}
  const loadModel=async(file?:File)=>{
    if(!file)return
    setModelError('');setModelReady(false);setModelStatus('Loading ONNX model…');setYoloDetections([])
    try{
      const bytes=await file.arrayBuffer()
      const session=await createYoloSession(bytes)
      sessionRef.current=session
      setModelReady(true)
      setModelStatus('YOLO active · '+file.name)
    }catch(error){
      sessionRef.current=null
      setYoloDetections([]);onYoloDetections([])
      setModelStatus('Model load failed')
      setModelError(error instanceof Error?error.message:String(error))
    }
  }
  useEffect(()=>{
    if(!active||!modelReady)return
    const timer=window.setInterval(async()=>{
      const canvas=canvasRef.current
      const session=sessionRef.current
      if(!canvas||!session||inferenceBusy.current)return
      inferenceBusy.current=true
      const started=performance.now()
      try{
        const found=await detectWithYolo(session,canvas)
        setYoloDetections(found)
        setInferenceMs(performance.now()-started)
      }catch(error){
        setModelError(error instanceof Error?error.message:String(error))
        setModelStatus('Inference error')
        setModelReady(false)
      }finally{inferenceBusy.current=false}
    },650)
    return()=>window.clearInterval(timer)
  },[active,modelReady,onYoloDetections])
  return <section style={{ margin: '14px 0', padding: 0, border: '1px solid #263747', borderRadius: 9, overflow: 'hidden', background: '#101a24' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 11px', fontSize: 10, letterSpacing: 1, color: '#a9bdca' }}>
      <b>ROBOT RGB CAMERA</b><span style={{ color: active ? '#5bd6a0' : '#8496a3' }}>{active ? 'LIVE · VIRTUAL' : 'MOBILE ROBOT ONLY'}</span>
    </div>
    <div style={{ position: 'relative', width: '100%', height: 174, background: '#111b26' }}>
      {active ? <>
        <Canvas gl={{preserveDrawingBuffer:true,antialias:true}} camera={{ position: [0, 0.48, 0], fov: 72, near: 0.04, far: 5 }} dpr={[1, 1.5]}>
          <CameraScene pose={pose} obstacles={obstacles} onTracks={(next) => { setTracks(next); onTracks(next) }} onCanvas={handleCanvas}/>
        </Canvas>
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
          {modelReady ? yoloDetections.map(d=> <div key={d.id} style={{position:'absolute',boxSizing:'border-box',border:'2px solid #bd91ff',left:d.bbox.x*100+'%',top:d.bbox.y*100+'%',width:d.bbox.width*100+'%',height:d.bbox.height*100+'%'}}><span style={{position:'absolute',left:-1,top:-15,whiteSpace:'nowrap',background:'#39245b',color:'#f1e6ff',padding:'2px 4px',fontSize:9}}>{d.label} {(d.confidence*100).toFixed(0)}%</span></div>) :
            cameraTracks.map(track => <div key={track.trackId} style={{ position: 'absolute', boxSizing: 'border-box', border: '1px solid #52e3ad', left: track.bbox.x * 100 + '%', top: track.bbox.y * 100 + '%', width: track.bbox.width * 100 + '%', height: track.bbox.height * 100 + '%' }}><span style={{ position: 'absolute', left: -1, top: -15, whiteSpace: 'nowrap', background: '#123c35', color: '#b9ffe4', padding: '2px 4px', fontSize: 9 }}>{track.label} · SIM</span></div>)}
          <span style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', color: '#a5c8d8', opacity: 0.6 }}>+</span>
          <span style={{ position: 'absolute', right: 7, bottom: 5, color: modelReady?'#c9a6ff':'#70e6b3', fontSize: 9 }}>● {modelReady?'YOLO INFERENCE':'SIM PERCEPTION'}</span>
        </div>
      </> : <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: '#8295a3', fontSize: 11 }}>Select Differential Drive to activate the robot camera.</div>}
    </div>
    <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap',padding:'9px 11px',fontSize:10,color:'#9eb2bf'}}>
      <label style={{display:'inline-flex',alignItems:'center',gap:6,cursor:'pointer',background:'#1b2b39',padding:'6px 8px',borderRadius:5,color:'#d5e4ed'}}>
        Load YOLO ONNX
        <input type="file" accept=".onnx,application/octet-stream" style={{display:'none'}} onChange={e=>{void loadModel(e.target.files?.[0]);e.currentTarget.value=''}}/>
      </label>
      <span>{modelStatus}</span>
      {modelReady&&<span>{yoloDetections.length} detections · {inferenceMs.toFixed(0)} ms</span>}
    </div>
    {modelError&&<div style={{padding:'0 11px 9px',fontSize:10,color:'#ff9b9b',overflowWrap:'anywhere'}}>{modelError}</div>}
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '0 11px 9px', fontSize: 10, color: '#9eb2bf' }}>
      <b style={{ color: modelReady?'#c9a6ff':'#63ddb0' }}>{modelReady?yoloDetections.length:cameraTracks.length} {modelReady?'YOLO DETECTIONS':'SIM TRACKS'}</b>
      {(modelReady?yoloDetections.map(d=>({key:d.id,text:d.label+' · '+(d.confidence*100).toFixed(0)+'%'})):cameraTracks.slice(0,3).map(t=>({key:t.trackId,text:t.label+' · '+t.distance.toFixed(2)+' m'}))).map(item=><span key={item.key}>{item.text}</span>)}
      {!modelReady&&!cameraTracks.length&&<span>No objects currently in camera view.</span>}
    </div>
  </section>
}
