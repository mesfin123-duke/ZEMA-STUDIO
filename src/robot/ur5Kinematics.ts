import * as THREE from 'three'

import { UR5_CB3_SPEC } from './ur5CB3'

// Standard DH dimensions for the original-generation UR5 CB3.
const { d: D, a: A, alpha: ALPHA } = UR5_CB3_SPEC.dh

export type UR5Kinematics = {
  frames: THREE.Matrix4[]
  jointOrigins: THREE.Vector3[]
  endEffector: THREE.Vector3
  toolQuaternion: THREE.Quaternion
}

function dh(theta: number, d: number, a: number, alpha: number) {
  const ct = Math.cos(theta), st = Math.sin(theta)
  const ca = Math.cos(alpha), sa = Math.sin(alpha)
  return new THREE.Matrix4().set(
    ct, -st * ca, st * sa, a * ct,
    st, ct * ca, -ct * sa, a * st,
    0, sa, ca, d,
    0, 0, 0, 1,
  )
}

// Convert the robot's Z-up DH coordinates into the Y-up Three.js scene.
const DH_TO_SCENE = new THREE.Matrix4().set(
  1, 0, 0, 0,
  0, 0, 1, 0,
  0, -1, 0, 0,
  0, 0, 0, 1,
)
const SCENE_TO_DH = DH_TO_SCENE.clone().transpose()

const UR5_BASE_HEIGHT = 0.12

export function toSceneVector(point: THREE.Vector3) {
  // Keep the DH base frame at the physical pedestal top, matching MuJoCo.
  return new THREE.Vector3(point.x, point.z + UR5_BASE_HEIGHT, -point.y)
}

export function calculateUR5(jointsDegrees: number[]): UR5Kinematics {
  const angles = Array.from({ length: 6 }, (_, i) =>
    THREE.MathUtils.degToRad(jointsDegrees[i] ?? 0),
  )
  const transform = new THREE.Matrix4()
  const frames: THREE.Matrix4[] = [transform.clone()]
  const jointOrigins: THREE.Vector3[] = [toSceneVector(new THREE.Vector3())]

  for (let i = 0; i < 6; i += 1) {
    transform.multiply(dh(angles[i], D[i], A[i], ALPHA[i]))
    frames.push(transform.clone())
    const origin = new THREE.Vector3().setFromMatrixPosition(transform)
    jointOrigins.push(toSceneVector(origin))
  }

  const sceneToolFrame = DH_TO_SCENE.clone().multiply(transform).multiply(SCENE_TO_DH)
  sceneToolFrame.setPosition(0, 0, 0)
  return {
    frames,
    jointOrigins,
    endEffector: jointOrigins[jointOrigins.length - 1].clone(),
    toolQuaternion: new THREE.Quaternion().setFromRotationMatrix(sceneToolFrame),
  }
}
