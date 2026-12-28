import * as THREE from 'three'

export type URDFJointControl = {
  name: string
  type: string
  axis: THREE.Vector3
  lower: number
  upper: number
  motion: THREE.Group
}

export type LoadedURDF = {
  group: THREE.Group
  joints: URDFJointControl[]
  robotName: string
  unsupportedMeshes: number
}

const vector = (value: string | null, fallback: [number, number, number]) => {
  const parts = (value ?? '').trim().split(/\s+/).map(Number)
  return parts.length === 3 && parts.every(Number.isFinite) ? parts as [number, number, number] : fallback
}

function originTransform(element: Element | null) {
  const group = new THREE.Group()
  if (!element) return group
  const xyz = vector(element.getAttribute('xyz'), [0, 0, 0])
  const rpy = vector(element.getAttribute('rpy'), [0, 0, 0])
  group.position.set(...xyz)
  group.rotation.set(rpy[0], rpy[1], rpy[2], 'XYZ')
  return group
}

function materialFor(link: Element) {
  const materialName = link.querySelector('visual material')?.getAttribute('name')
  const color = materialName ? link.ownerDocument.querySelector(`material[name="${materialName}"] color`) : null
  const rgbaRaw = color?.getAttribute('rgba')?.trim().split(/\\s+/).map(Number) ?? []
  const rgba = rgbaRaw.length >= 3 && rgbaRaw.slice(0, 3).every(Number.isFinite) ? rgbaRaw : [0.68, 0.73, 0.79]
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(rgba[0], rgba[1], rgba[2]),
    metalness: 0.35,
    roughness: 0.42,
  })
}

function buildLinkVisuals(link: Element, unsupported: { meshes: number }) {
  const group = new THREE.Group()
  group.name = link.getAttribute('name') ?? 'link'
  const material = materialFor(link)

  link.querySelectorAll(':scope > visual').forEach((visual) => {
    const visualGroup = originTransform(visual.querySelector('origin'))
    const geometry = visual.querySelector('geometry')
    if (!geometry) return
    let meshGeometry: THREE.BufferGeometry | null = null
    const box = geometry.querySelector('box')
    const cylinder = geometry.querySelector('cylinder')
    const sphere = geometry.querySelector('sphere')
    if (box) {
      const size = vector(box.getAttribute('size'), [0.1, 0.1, 0.1])
      meshGeometry = new THREE.BoxGeometry(...size)
    } else if (cylinder) {
      const radius = Number(cylinder.getAttribute('radius') ?? 0.05)
      const length = Number(cylinder.getAttribute('length') ?? 0.1)
      meshGeometry = new THREE.CylinderGeometry(radius, radius, length, 32)
    } else if (sphere) {
      meshGeometry = new THREE.SphereGeometry(Number(sphere.getAttribute('radius') ?? 0.05), 24, 16)
    } else if (geometry.querySelector('mesh')) {
      unsupported.meshes += 1
    }
    if (meshGeometry) {
      const mesh = new THREE.Mesh(meshGeometry, material.clone())
      mesh.castShadow = true
      mesh.receiveShadow = true
      visualGroup.add(mesh)
    }
    group.add(visualGroup)
  })
  return group
}

export function parseURDF(xml: string): LoadedURDF {
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  const parserError = document.querySelector('parsererror')
  if (parserError) throw new Error('The selected file is not valid XML.')
  const robot = document.querySelector('robot')
  if (!robot) throw new Error('No <robot> element was found in this URDF file.')

  const links = new Map<string, THREE.Group>()
  const linkElements = Array.from(robot.querySelectorAll(':scope > link'))
  const unsupported = { meshes: 0 }
  linkElements.forEach((link) => {
    const name = link.getAttribute('name')
    if (name) links.set(name, buildLinkVisuals(link, unsupported))
  })

  const joints: URDFJointControl[] = []
  const childLinks = new Set<string>()
  const jointElements = Array.from(robot.querySelectorAll(':scope > joint'))
  const jointRecords = jointElements.map((joint) => {
    const parent = joint.querySelector('parent')?.getAttribute('link') ?? ''
    const child = joint.querySelector('child')?.getAttribute('link') ?? ''
    const type = joint.getAttribute('type') ?? 'fixed'
    const jointName = joint.getAttribute('name') ?? `joint-${joints.length + 1}`
    const origin = originTransform(joint.querySelector('origin'))
    const motion = new THREE.Group()
    origin.add(motion)
    const axisValues = vector(joint.querySelector('axis')?.getAttribute('xyz') ?? null, [1, 0, 0])
    const axis = new THREE.Vector3(...axisValues).normalize()
    const limit = joint.querySelector('limit')
    const lower = THREE.MathUtils.radToDeg(Number(limit?.getAttribute('lower') ?? '-3.14159'))
    const upper = THREE.MathUtils.radToDeg(Number(limit?.getAttribute('upper') ?? '3.14159'))
    if (type === 'revolute' || type === 'continuous') {
      joints.push({ name: jointName, type, axis, lower: type === 'continuous' ? -360 : lower, upper: type === 'continuous' ? 360 : upper, motion })
    }
    if (type === 'prismatic') {
      joints.push({ name: jointName, type, axis, lower: Number(limit?.getAttribute('lower') ?? -0.1), upper: Number(limit?.getAttribute('upper') ?? 0.1), motion })
    }
    childLinks.add(child)
    return { parent, child, type, origin, motion }
  })

  let roots = 0
  const attach = (linkName: string, parent: THREE.Group) => {
    const link = links.get(linkName)
    if (!link) return
    parent.add(link)
    jointRecords.filter((record) => record.parent === linkName).forEach((record) => {
      const child = links.get(record.child)
      if (!child) return
      link.add(record.origin)
      record.motion.add(child)
      attach(record.child, record.motion)
    })
  }

  const group = new THREE.Group()
  group.name = robot.getAttribute('name') ?? 'Imported URDF'
  links.forEach((_, name) => {
    if (!childLinks.has(name)) {
      roots += 1
      attach(name, group)
    }
  })
  if (!roots) throw new Error('Could not identify a root link. Check the URDF parent/child relationships.')
  if (joints.length === 0) throw new Error('No movable revolute, continuous, or prismatic joints were found.')
  return { group, joints, robotName: group.name, unsupportedMeshes: unsupported.meshes }
}

export function applyURDFJointValues(model: LoadedURDF, values: number[]) {
  model.joints.forEach((joint, index) => {
    const value = THREE.MathUtils.degToRad(values[index] ?? 0)
    if (joint.type === 'prismatic') joint.motion.position.copy(joint.axis).multiplyScalar(THREE.MathUtils.degToRad(values[index] ?? 0))
    else joint.motion.quaternion.setFromAxisAngle(joint.axis, value)
  })
}
