/* ZEMA Studio isolated Python runtime.
 * This classic worker is deliberately terminated on Stop, so CPU-bound Python
 * cannot block the UI thread or ignore cancellation.
 */
let pyodide = null;
let stopped = false;
let nextRequestId = 0;
const pendingCommands = new Map();
let snapshot = {
  odometry: { x: 0, z: 0, heading: 0 },
  lidar: Array(36).fill(4),
  ultrasonic: 2,
  camera: "[]",
  yolo: "[]",
  navigation: "idle",
  forceTorque: "{}"
};
function send(type, payload) { self.postMessage({ type, ...payload }); }
function command(name, args = []) { send("command", { name, args }); }
function requestCommand(name, args = []) {
  const requestId = ++nextRequestId;
  return new Promise((resolve, reject) => {
    pendingCommands.set(requestId, { resolve, reject });
    send("command", { name, args, requestId });
  });
}
async function loadPython() {
  if (pyodide) return pyodide;
  importScripts("https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js");
  pyodide = await loadPyodide({ indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/" });
  pyodide.setStdout({ batched: text => send("stdout", { text }) });
  pyodide.setStderr({ batched: text => send("stderr", { text }) });
  return pyodide;
}
self.onmessage = async event => {
  const message = event.data || {};
  if (message.type === "snapshot") { snapshot = { ...snapshot, ...message.value }; return; }
  if (message.type === "commandResult") {
    const pending = pendingCommands.get(message.requestId);
    if (!pending) return;
    pendingCommands.delete(message.requestId);
    if (message.ok) pending.resolve();
    else pending.reject(new Error(message.message || "Robot command failed."));
    return;
  }
  if (message.type === "stop") {
    stopped = true;
    for (const pending of pendingCommands.values()) pending.reject(new Error("Program stopped by user."));
    pendingCommands.clear();
    return;
  }
  if (message.type !== "run") return;
  stopped = false;
  try {
    const runtime = await loadPython();
    if (stopped) throw new Error("Program stopped by user.");
    runtime.globals.set("zemaMoveJoints", values => command("moveJoints", [values && values.toJs ? Array.from(values.toJs()) : Array.from(values || [])]));
    runtime.globals.set("zemaSetJoint", (index, angle) => command("setJoint", [Number(index), Number(angle)]));
    runtime.globals.set("zemaMoveLinear", (x, y, z) => command("moveLinear", [Number(x), Number(y), Number(z)]));
    runtime.globals.set("zemaSetGripper", opening => command("setGripper", [Number(opening)]));
    runtime.globals.set("zemaDrive", (left, right) => command("drive", [Number(left), Number(right)]));
    runtime.globals.set("zemaNavigateTo", (x, z) => { command("navigateTo", [Number(x), Number(z)]); return true; });
    runtime.globals.set("zemaCancelNavigation", () => command("cancelNavigation"));
    runtime.globals.set("zemaWait", seconds => new Promise(resolve => setTimeout(resolve, Math.max(0, Math.min(30, Number(seconds) * 1000)))));
    runtime.globals.set("zemaReadOdometry", () => JSON.stringify(snapshot.odometry));
    runtime.globals.set("zemaLidarScan", () => JSON.stringify(snapshot.lidar));
    runtime.globals.set("zemaUltrasonicRead", () => snapshot.ultrasonic);
    runtime.globals.set("zemaCameraDetections", () => snapshot.camera);
    runtime.globals.set("zemaYoloDetections", () => snapshot.yolo);
    runtime.globals.set("zemaNavigationStatus", () => snapshot.navigation);
    runtime.globals.set("zemaForceTorqueStatus", () => snapshot.forceTorque);
    runtime.globals.set("zemaSafetyStatus", () => snapshot.safety || "{}");
    runtime.globals.set("zemaProductionStatus", () => typeof snapshot.production === "string" ? snapshot.production : JSON.stringify(snapshot.production || {}));
    runtime.globals.set("zemaEmergencyStop", () => command("emergencyStop"));
    runtime.globals.set("zemaConveyorStart", () => command("conveyorStart"));
    runtime.globals.set("zemaConveyorStop", () => command("conveyorStop"));
    runtime.globals.set("zemaConveyorSetSpeed", speed => command("conveyorSetSpeed", [Number(speed)]));
    runtime.globals.set("zemaProductionStart", () => command("productionStart"));
    runtime.globals.set("zemaProductionResume", () => command("productionResume"));
    runtime.globals.set("zemaProductionComplete", destination => command("productionComplete", [String(destination)]));
    runtime.globals.set("zemaPickAndPlace", destination => requestCommand("pickAndPlace", [String(destination)]));
    runtime.globals.set("zemaCancelPickAndPlace", () => command("cancelPickAndPlace"));
    await runtime.runPythonAsync(`
def move_joints(angles):
    """Set all robot joints in degrees, or wheel inputs for mobile robot."""
    zemaMoveJoints(angles)
def set_joint(index, angle):
    """Set one zero-based joint in degrees."""
    zemaSetJoint(index, angle)
def move_linear(x, y, z):
    """Set a Cartesian target in metres (built-in UR5 only)."""
    zemaMoveLinear(x, y, z)
def set_gripper(opening):
    """Set parallel gripper opening: 1.0 open, 0.0 closed."""
    zemaSetGripper(max(0.0, min(1.0, float(opening))))
def gripper_open():
    set_gripper(1.0)
def gripper_close():
    set_gripper(0.0)
def log(message):
    print(message)
async def wait(seconds):
    """Yield to the browser while waiting; Stop can terminate this worker."""
    await zemaWait(seconds)
def drive(left, right):
    """Set differential-drive wheel speeds in rad/s."""
    zemaDrive(left, right)
def odometry():
    import json
    return json.loads(zemaReadOdometry())
def lidar_scan():
    import json
    return json.loads(zemaLidarScan())
def ultrasonic_read():
    return float(zemaUltrasonicRead())
def camera_detections():
    import json
    return json.loads(zemaCameraDetections())
def yolo_detections():
    import json
    return json.loads(zemaYoloDetections())
def navigate_to(x, z):
    return bool(zemaNavigateTo(float(x), float(z)))
def cancel_navigation():
    zemaCancelNavigation()
def navigation_status():
    return str(zemaNavigationStatus())
def grasp_status():
    """Return live bilateral finger-contact and grasp-validation telemetry."""
    import json
    return json.loads(zemaForceTorqueStatus())
def tool_wrench():
    """Return tool force (N) and torque (Nm) in the tool sensor frame."""
    import json
    return json.loads(zemaForceTorqueStatus())
def safety_status():
    """Return current UR5 simulation safety state and threshold telemetry."""
    import json
    return json.loads(zemaSafetyStatus())
def emergency_stop():
    """Latch the UR5 simulation emergency stop. Not a physical safety function."""
    zemaEmergencyStop()
def production_status():
    """Read simulated optical sensors, package counts, active ID and cycle time."""
    import json
    return json.loads(zemaProductionStatus())
def conveyor_start():
    """Start the built-in UR5 workcell conveyor."""
    zemaConveyorStart()
def conveyor_stop():
    """Stop the built-in UR5 workcell conveyor."""
    zemaConveyorStop()
def conveyor_set_speed(speed):
    """Set conveyor speed in metres per second (0.02 to 0.30)."""
    zemaConveyorSetSpeed(max(0.02, min(0.30, float(speed))))
def production_start():
    """Enable automatic production mode and run the conveyor until pickup sensor."""
    zemaProductionStart()
def production_resume():
    """Resume conveyor after the robot has handled the package."""
    zemaProductionResume()
async def pick_and_place(destination="A"):
    """Run and wait for the built-in UR5 pick, grasp, lift and place sequence."""
    if str(destination).upper() not in ("A", "B"):
        raise ValueError("destination must be 'A' or 'B'")
    await zemaPickAndPlace(str(destination).upper())
def cancel_pick_and_place():
    """Cancel the active pick-and-place sequence and stop the conveyor."""
    zemaCancelPickAndPlace()
def production_complete(destination="A"):
    """Record the package as sorted to bin A or B, then resume conveyor."""
    if str(destination).upper() not in ("A", "B"):
        raise ValueError("destination must be 'A' or 'B'")
    zemaProductionComplete(str(destination).upper())
`);
    if (stopped) throw new Error("Program stopped by user.");
    // Run editor programs inside an async function so top-level editor awaits
    // (for example: await wait(1), await pick_and_place("A")) are valid Python.
    const userCode = String(message.code || "").replace(/\\r\\n?/g, "\\n");
    const indentedCode = userCode.split("\\n").map(line => "    " + line).join("\\n");
    await runtime.runPythonAsync("async def __zema_user_main__():\\n" + (indentedCode || "    pass") + "\\n");
    if (stopped) throw new Error("Program stopped by user.");
    await runtime.runPythonAsync("__zema_user_main__()");
    if (!stopped) send("finished", {});
  } catch (error) {
    send(stopped ? "stopped" : "failed", { message: error && error.message ? error.message : String(error) });
  }
};
