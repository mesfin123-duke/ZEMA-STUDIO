export type PythonRobotBridge = {
  moveJoints: (angles: number[]) => void
  setJoint: (index: number, angle: number) => void
  moveLinear: (x: number, y: number, z: number) => void
  setGripper: (opening: number) => void
  log: (message: string) => void
  wait: (seconds: number) => Promise<void>
  drive: (left: number, right: number) => void
  readOdometry: () => { x: number; z: number; heading: number }
  readLidar: () => number[]
  readUltrasonic: () => number
  readCameraDetections: () => string
  readYoloDetections: () => string
  navigateTo: (x: number, z: number) => boolean
  cancelNavigation: () => void
  readNavigationStatus: () => string
  readForceTorqueStatus: () => string
  readSafetyStatus: () => string
  emergencyStop: () => void
  setConveyorRunning: (running: boolean) => void
  setConveyorSpeed: (speed: number) => void
  productionAction: (action:'start'|'resume'|'complete'|'finish', destination:'A'|'B') => void
  runPickAndPlace: (destination:'A'|'B') => Promise<void>
  cancelPickAndPlace: () => void
  readProductionStatus: () => string
}

type WorkerMessage = { type: string; text?: string; message?: string; name?: string; args?: unknown[]; requestId?: number }

export async function runPythonProgram(code: string, bridge: PythonRobotBridge, signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('Python program stopped by user.')
  const workerUrl = '/zema-python-worker.js'
  const worker = new Worker(workerUrl)
  let snapshotTimer: number | undefined
  let settled = false

  const snapshot = () => ({
    odometry: bridge.readOdometry(),
    lidar: bridge.readLidar(),
    ultrasonic: bridge.readUltrasonic(),
    camera: bridge.readCameraDetections(),
    yolo: bridge.readYoloDetections(),
    navigation: bridge.readNavigationStatus(),
    forceTorque: bridge.readForceTorqueStatus(),
    safety: bridge.readSafetyStatus(),
    production: bridge.readProductionStatus(),
  })

  return await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      if (snapshotTimer !== undefined) window.clearInterval(snapshotTimer)
      signal?.removeEventListener('abort', onAbort)
      worker.onmessage = null
      worker.onerror = null
      worker.terminate()
    }
    const finish = (error?: Error) => {
      if (settled) return
      settled = true
      cleanup()
      if (error) reject(error)
      else resolve()
    }
    const onAbort = () => { bridge.cancelPickAndPlace(); finish(new Error('Python program stopped by user.')) }

    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data
      if (message.type === 'stdout') { bridge.log(message.text ?? ''); return }
      if (message.type === 'stderr') { bridge.log('ERROR: ' + (message.text ?? '')); return }
      if (message.type === 'command') {
        const args = message.args ?? []
        try {
          switch (message.name) {
            case 'moveJoints': bridge.moveJoints(args[0] as number[]); break
            case 'setJoint': bridge.setJoint(Number(args[0]), Number(args[1])); break
            case 'moveLinear': bridge.moveLinear(Number(args[0]), Number(args[1]), Number(args[2])); break
            case 'setGripper': bridge.setGripper(Number(args[0])); break
            case 'drive': bridge.drive(Number(args[0]), Number(args[1])); break
            case 'navigateTo': bridge.navigateTo(Number(args[0]), Number(args[1])); break
            case 'cancelNavigation': bridge.cancelNavigation(); break
            case 'emergencyStop': bridge.emergencyStop(); break
            case 'conveyorStart': bridge.setConveyorRunning(true); break
            case 'conveyorStop': bridge.setConveyorRunning(false); break
            case 'conveyorSetSpeed': bridge.setConveyorSpeed(Number(args[0])); break
            case 'productionStart': bridge.productionAction('start','A'); break
            case 'productionResume': bridge.productionAction('resume','A'); break
            case 'productionComplete': bridge.productionAction('complete',String(args[0]).toUpperCase()==='B'?'B':'A'); break
            case 'productionFinish': bridge.productionAction('finish',String(args[0]).toUpperCase()==='B'?'B':'A'); break
            case 'pickAndPlace': {
              const destination = String(args[0]).toUpperCase()==='B'?'B':'A'
              if (message.requestId === undefined) { void bridge.runPickAndPlace(destination); break }
              void bridge.runPickAndPlace(destination).then(
                () => worker.postMessage({ type: 'commandResult', requestId: message.requestId, ok: true }),
                error => worker.postMessage({ type: 'commandResult', requestId: message.requestId, ok: false, message: error instanceof Error ? error.message : String(error) }),
              )
              break
            }
            case 'cancelPickAndPlace': bridge.cancelPickAndPlace(); break
          }
        } catch (error) {
          bridge.log('Bridge error: ' + (error instanceof Error ? error.message : String(error)))
        }
        return
      }
      if (message.type === 'finished') { bridge.log('Program finished.'); finish(); return }
      if (message.type === 'stopped') { finish(new Error('Python program stopped by user.')); return }
      if (message.type === 'failed') { finish(new Error(message.message ?? 'Python execution failed.')); return }
    }
    worker.onerror = event => finish(new Error(event.message || 'Python worker failed.'))
    signal?.addEventListener('abort', onAbort, { once: true })
    snapshotTimer = window.setInterval(() => {
      if (!settled) worker.postMessage({ type: 'snapshot', value: snapshot() })
    }, 100)
    worker.postMessage({ type: 'snapshot', value: snapshot() })
    worker.postMessage({ type: 'run', code })
  })
}
