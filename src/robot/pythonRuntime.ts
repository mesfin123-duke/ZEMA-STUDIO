type PyodideInstance = {
  runPythonAsync: (code: string) => Promise<unknown>
  setStdout: (options: { batched: (text: string) => void }) => void
  setStderr: (options: { batched: (text: string) => void }) => void
  globals: { set: (name: string, value: unknown) => void }
}
declare global {
  interface Window { loadPyodide?: (options: { indexURL: string }) => Promise<PyodideInstance>; __zemaPyodide?: PyodideInstance }
}
let runtimePromise: Promise<PyodideInstance> | null = null
async function loadRuntime() {
  if (window.__zemaPyodide) return window.__zemaPyodide
  if (!runtimePromise) {
    runtimePromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-zema-pyodide]')
      if (existing) { existing.addEventListener('load', () => resolve(), { once: true }); existing.addEventListener('error', () => reject(new Error('Could not load the Python runtime.')), { once: true }); return }
      const script = document.createElement('script')
      script.src = 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js'
      script.async = true
      script.dataset.zemaPyodide = 'true'
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Could not download Pyodide. Check your internet connection and retry.'))
      document.head.appendChild(script)
    }).then(async () => {
      if (!window.loadPyodide) throw new Error('Python runtime loaded without its initializer.')
      window.__zemaPyodide = await window.loadPyodide({ indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/' })
      return window.__zemaPyodide
    })
  }
  return runtimePromise
}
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
}
export async function runPythonProgram(code: string, bridge: PythonRobotBridge, signal?: AbortSignal) {
  const pyodide = await loadRuntime()
  pyodide.setStdout({ batched: bridge.log })
  pyodide.setStderr({ batched: message => bridge.log('ERROR: ' + message) })
  const checkStop = () => { if (signal?.aborted) throw new Error('Python program stopped by user.') }
  pyodide.globals.set('zemaCheckStop', checkStop)
  pyodide.globals.set('zemaMoveJoints', (values: any) => bridge.moveJoints(values?.toJs ? Array.from(values.toJs()) : Array.from(values)))
  pyodide.globals.set('zemaSetJoint', bridge.setJoint)
  pyodide.globals.set('zemaMoveLinear', bridge.moveLinear)
  pyodide.globals.set('zemaSetGripper', bridge.setGripper)
  pyodide.globals.set('zemaWait', bridge.wait)
  pyodide.globals.set('zemaDrive', bridge.drive)
  pyodide.globals.set('zemaReadOdometry', bridge.readOdometry)
  pyodide.globals.set('zemaLidarScan', bridge.readLidar)
  pyodide.globals.set('zemaUltrasonicRead', bridge.readUltrasonic)
  pyodide.globals.set('zemaCameraDetections', bridge.readCameraDetections)
  pyodide.globals.set('zemaYoloDetections', bridge.readYoloDetections)
  pyodide.globals.set('zemaNavigateTo', bridge.navigateTo)
  pyodide.globals.set('zemaCancelNavigation', bridge.cancelNavigation)
  pyodide.globals.set('zemaNavigationStatus', bridge.readNavigationStatus)
  await pyodide.runPythonAsync(`def check_stop():
    """Raise an exception when the Stop button is pressed."""
    zemaCheckStop()
def move_joints(angles):
    """Set all robot joints in degrees."""
    check_stop()
    zemaMoveJoints(angles)
def set_joint(index, angle):
    """Set one zero-based joint in degrees."""
    check_stop()
    zemaSetJoint(index, angle)
def move_linear(x, y, z):
    """Set a Cartesian target in metres (UR5 only)."""
    check_stop()
    zemaMoveLinear(x, y, z)
def set_gripper(opening):
    """Set parallel gripper opening: 1.0 fully open, 0.0 closed."""
    check_stop()
    value = max(0.0, min(1.0, float(opening)))
    zemaSetGripper(value)
def gripper_open():
    """Open the UR5 parallel gripper."""
    set_gripper(1.0)
def gripper_close():
    """Close the UR5 parallel gripper."""
    set_gripper(0.0)
def log(message):
    print(message)
async def wait(seconds):
    """Pause the running program without freezing the browser."""
    check_stop()
    await zemaWait(seconds)
    check_stop()
def drive(left, right):
    """Set differential-drive wheel angular speeds in rad/s (mobile robot only)."""
    check_stop()
    zemaDrive(left, right)
def odometry():
    """Return estimated mobile robot x, z (metres) and heading (radians)."""
    check_stop()
    return zemaReadOdometry()
def lidar_scan():
    """Return 36 LiDAR range readings in metres, starting forward and rotating clockwise."""
    check_stop()
    return list(zemaLidarScan())
def ultrasonic_read():
    """Return the front ultrasonic distance in metres (maximum 2 m)."""
    check_stop()
    return float(zemaUltrasonicRead())
def camera_detections():
    \"\"\"Return visible camera tracks with world position, confidence, range and estimated velocity.\"\"\"
    import json
    check_stop()
    return json.loads(zemaCameraDetections())
def yolo_detections():
    """Return image-based YOLO detections and normalized bounding boxes."""
    import json
    check_stop()
    return json.loads(zemaYoloDetections())
def navigate_to(x, z):
    """Plan and start autonomous navigation to a world X/Z goal in metres (mobile robot only)."""
    check_stop()
    return bool(zemaNavigateTo(float(x), float(z)))
def cancel_navigation():
    """Stop autonomous navigation and cancel its active goal."""
    zemaCancelNavigation()
def navigation_status():
    """Return idle, navigating, arrived, blocked, or no_path."""
    check_stop()
    return str(zemaNavigationStatus())
`)
  await pyodide.runPythonAsync(code)
}
