import type * as ortTypes from 'onnxruntime-web'

export type YoloDetection = {
  id: string
  label: string
  classId: number
  confidence: number
  bbox: { x: number; y: number; width: number; height: number }
}

export type YoloModel = ortTypes.InferenceSession

const INPUT_SIZE = 640
const COCO_LABELS = [
  'person','bicycle','car','motorcycle','airplane','bus','train','truck','boat','traffic light',
  'fire hydrant','stop sign','parking meter','bench','bird','cat','dog','horse','sheep','cow',
  'elephant','bear','zebra','giraffe','backpack','umbrella','handbag','tie','suitcase','frisbee',
  'skis','snowboard','sports ball','kite','baseball bat','baseball glove','skateboard','surfboard',
  'tennis racket','bottle','wine glass','cup','fork','knife','spoon','bowl','banana','apple',
  'sandwich','orange','broccoli','carrot','hot dog','pizza','donut','cake','chair','couch',
  'potted plant','bed','dining table','toilet','tv','laptop','mouse','remote','keyboard','cell phone',
  'microwave','oven','toaster','sink','refrigerator','book','clock','vase','scissors','teddy bear',
  'hair drier','toothbrush',
]

type Candidate = { x1:number; y1:number; x2:number; y2:number; score:number; classId:number }

function intersectionOverUnion(a: Candidate, b: Candidate) {
  const x1=Math.max(a.x1,b.x1), y1=Math.max(a.y1,b.y1)
  const x2=Math.min(a.x2,b.x2), y2=Math.min(a.y2,b.y2)
  const area=Math.max(0,x2-x1)*Math.max(0,y2-y1)
  const aa=Math.max(0,a.x2-a.x1)*Math.max(0,a.y2-a.y1)
  const ab=Math.max(0,b.x2-b.x1)*Math.max(0,b.y2-b.y1)
  return area/(aa+ab-area+1e-8)
}

function nonMaximumSuppression(items: Candidate[], threshold: number) {
  const sorted=[...items].sort((a,b)=>b.score-a.score)
  const kept:Candidate[]=[]
  while(sorted.length && kept.length<100) {
    const best=sorted.shift()!
    kept.push(best)
    for(let i=sorted.length-1;i>=0;i--) {
      if(sorted[i].classId===best.classId && intersectionOverUnion(best,sorted[i])>threshold) sorted.splice(i,1)
    }
  }
  return kept
}

export async function createYoloSession(modelBytes: ArrayBuffer): Promise<YoloModel> {
  const ort=await import('onnxruntime-web')
  ort.env.wasm.numThreads=1
  ort.env.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/'
  return ort.InferenceSession.create(modelBytes,{ executionProviders:['wasm'], graphOptimizationLevel:'all' })
}

export async function detectWithYolo(
  session:YoloModel,
  source:HTMLCanvasElement,
  confidenceThreshold=0.35,
):Promise<YoloDetection[]> {
  const inputName=session.inputNames[0]
  if(!inputName) throw new Error('The ONNX model has no input tensor.')
  const dims=session.inputMetadata[0]?.dimensions ?? []
  const inputHeight=typeof dims[dims.length-2]==='number' ? dims[dims.length-2] as number : INPUT_SIZE
  const inputWidth=typeof dims[dims.length-1]==='number' ? dims[dims.length-1] as number : INPUT_SIZE
  const knownDimensions=[inputWidth,inputHeight].filter(value=>value>0)
  const size=knownDimensions.length?Math.max(32,Math.min(1280,Math.max(...knownDimensions))):INPUT_SIZE
  const targetW=inputWidth>0?inputWidth:size, targetH=inputHeight>0?inputHeight:size
  const scale=Math.min(targetW/source.width,targetH/source.height)
  const drawW=Math.round(source.width*scale), drawH=Math.round(source.height*scale)
  const padX=Math.floor((targetW-drawW)/2), padY=Math.floor((targetH-drawH)/2)
  const canvas=document.createElement('canvas')
  canvas.width=targetW; canvas.height=targetH
  const context=canvas.getContext('2d',{willReadFrequently:true})
  if(!context) throw new Error('Could not prepare camera pixels for YOLO.')
  context.fillStyle='rgb(114,114,114)'
  context.fillRect(0,0,targetW,targetH)
  context.drawImage(source,padX,padY,drawW,drawH)
  const pixels=context.getImageData(0,0,targetW,targetH).data
  const plane=targetW*targetH
  const input=new Float32Array(plane*3)
  for(let i=0;i<plane;i++) {
    input[i]=pixels[i*4]/255
    input[plane+i]=pixels[i*4+1]/255
    input[plane*2+i]=pixels[i*4+2]/255
  }
  const ort=await import('onnxruntime-web')
  const tensor=new ort.Tensor('float32',input,[1,3,targetH,targetW])
  const output=await session.run({[inputName]:tensor})
  const outputName=session.outputNames[0]
  const result=outputName?output[outputName]:Object.values(output)[0]
  if(!result || !('data' in result) || !('dims' in result)) throw new Error('YOLO model returned an unsupported output tensor.')
  const values=result.data as Float32Array
  const shape=result.dims
  const last=shape[shape.length-1] ?? 0
  const second=shape[shape.length-2] ?? 0
  const rows=shape.length===3?shape[1]:second
  const cols=shape.length===3?shape[2]:last
  const channelFirst=shape.length===3 && second>last
  const count=channelFirst?cols:rows
  const channels=channelFirst?rows:cols
  const at=(row:number,col:number)=>channelFirst?values[col*count+row]:values[row*channels+col]
  const candidates:Candidate[]=[]
  for(let row=0;row<count;row++) {
    if(channels===6) {
      const score=at(row,4), classId=Math.round(at(row,5))
      if(score<confidenceThreshold) continue
      candidates.push({x1:at(row,0),y1:at(row,1),x2:at(row,2),y2:at(row,3),score,classId})
      continue
    }
    const hasObjectness=channels===85
    const classStart=hasObjectness?5:4
    let score=0,classId=0
    for(let c=classStart;c<channels;c++) if(at(row,c)>score) {score=at(row,c);classId=c-classStart}
    if(hasObjectness) score*=at(row,4)
    if(score<confidenceThreshold) continue
    const cx=at(row,0),cy=at(row,1),w=at(row,2),h=at(row,3)
    candidates.push({x1:cx-w/2,y1:cy-h/2,x2:cx+w/2,y2:cy+h/2,score,classId})
  }
  const selected=nonMaximumSuppression(candidates,0.45)
  return selected.map((box,index)=>{
    const x1=Math.max(0,Math.min(source.width,(box.x1-padX)/scale))
    const y1=Math.max(0,Math.min(source.height,(box.y1-padY)/scale))
    const x2=Math.max(0,Math.min(source.width,(box.x2-padX)/scale))
    const y2=Math.max(0,Math.min(source.height,(box.y2-padY)/scale))
    return {
      id:'yolo-'+box.classId+'-'+index,
      label:COCO_LABELS[box.classId] ?? 'class-'+box.classId,
      classId:box.classId,
      confidence:box.score,
      bbox:{x:x1/source.width,y:y1/source.height,width:Math.max(0,x2-x1)/source.width,height:Math.max(0,y2-y1)/source.height},
    }
  }).filter(item=>item.bbox.width>0 && item.bbox.height>0)
}
