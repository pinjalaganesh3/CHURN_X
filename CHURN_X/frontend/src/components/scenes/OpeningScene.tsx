import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useSettings } from '../../hooks/useSettings'

const vertexShader = `
  attribute vec3 aCloud;
  attribute float aAccent;
  uniform float uTime;
  uniform float uMorph;
  uniform float uScroll;
  varying float vAccent;
  varying float vLight;
  void main() {
    float delay = aAccent * .18;
    float morph = smoothstep(delay, 1., uMorph);
    vec3 transformed = mix(aCloud, position, morph);
    transformed += normalize(position) * sin(uTime * .55 + position.y * 4.) * .018;
    transformed.y += uScroll * .35;
    vec4 viewPosition = modelViewMatrix * vec4(transformed, 1.);
    gl_Position = projectionMatrix * viewPosition;
    gl_PointSize = (2.2 + aAccent * 1.7) * (7. / -viewPosition.z);
    vAccent = aAccent;
    vLight = .35 + .65 * max(0., dot(normalize(position), normalize(vec3(-.4, .7, 1.))));
  }
`

const fragmentShader = `
  varying float vAccent;
  varying float vLight;
  void main() {
    float distanceToCenter = distance(gl_PointCoord, vec2(.5));
    if (distanceToCenter > .5) discard;
    float alpha = smoothstep(.5, .12, distanceToCenter);
    vec3 silver = vec3(.72, .75, .78) * vLight;
    vec3 orange = vec3(1., .35, .14);
    vec3 color = mix(silver, orange, step(.86, vAccent));
    gl_FragColor = vec4(color, alpha * .88);
  }
`

function randomGenerator(seed = 42) {
  let value = seed
  return () => { value = (value * 16807) % 2147483647; return (value - 1) / 2147483646 }
}

function IntelligenceSphere({ intro }: { intro: boolean }) {
  const points = useRef<THREE.Points>(null)
  const group = useRef<THREE.Group>(null)
  const material = useRef<THREE.ShaderMaterial>(null)
  const { reducedMotion } = useSettings()
  const { viewport } = useThree()
  const count = viewport.width < 6 ? 900 : 1600
  const geometry = useMemo(() => {
    const random = randomGenerator()
    const sphere = new Float32Array(count * 3)
    const cloud = new Float32Array(count * 3)
    const accents = new Float32Array(count)
    for (let index = 0; index < count; index++) {
      const y = 1 - (index / (count - 1)) * 2
      const radius = Math.sqrt(1 - y * y)
      const theta = Math.PI * (3 - Math.sqrt(5)) * index
      sphere[index * 3] = Math.cos(theta) * radius * 1.8
      sphere[index * 3 + 1] = y * 1.8
      sphere[index * 3 + 2] = Math.sin(theta) * radius * 1.8
      cloud[index * 3] = (random() - .5) * 10
      cloud[index * 3 + 1] = (random() - .5) * 7
      cloud[index * 3 + 2] = (random() - .5) * 8
      accents[index] = random()
    }
    const buffer = new THREE.BufferGeometry()
    buffer.setAttribute('position', new THREE.BufferAttribute(sphere, 3))
    buffer.setAttribute('aCloud', new THREE.BufferAttribute(cloud, 3))
    buffer.setAttribute('aAccent', new THREE.BufferAttribute(accents, 1))
    return buffer
  }, [count])
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uMorph: { value: reducedMotion ? 1 : 0 }, uScroll: { value: 0 } }), [])

  useFrame((state, delta) => {
    if (!material.current || !group.current) return
    material.current.uniforms.uTime.value = state.clock.elapsedTime
    material.current.uniforms.uMorph.value = THREE.MathUtils.damp(material.current.uniforms.uMorph.value, 1, 2.2, delta)
    material.current.uniforms.uScroll.value = Math.min(window.scrollY / 900, 1)
    if (!reducedMotion) {
      group.current.rotation.y += delta * (intro ? .08 : .045)
      group.current.rotation.x = THREE.MathUtils.damp(group.current.rotation.x, state.pointer.y * .13, 3, delta)
      group.current.rotation.z = THREE.MathUtils.damp(group.current.rotation.z, -state.pointer.x * .08, 3, delta)
    }
  })

  return <group ref={group} rotation={[.12, 0, -.08]}>
    <points ref={points} geometry={geometry}>
      <shaderMaterial ref={material} args={[{ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }]} />
    </points>
    <mesh scale={1.01}><icosahedronGeometry args={[1.79, 2]} /><meshStandardMaterial color="#AEB4BA" wireframe transparent opacity={.055} metalness={.9} roughness={.25} /></mesh>
    <mesh rotation={[Math.PI / 2.6, .2, 0]}><torusGeometry args={[2.15, .006, 4, 160]} /><meshBasicMaterial color="#FF5924" transparent opacity={.45} /></mesh>
  </group>
}

export default function OpeningScene({ intro = false }: { intro?: boolean }) {
  const { lowPerformance, reducedMotion } = useSettings()
  return <Canvas dpr={lowPerformance ? 1 : [1, 1.5]} camera={{ position: [0, 0, intro ? 6.7 : 6], fov: 45 }} gl={{ antialias: !lowPerformance, alpha: true, powerPreference: 'high-performance' }} frameloop={reducedMotion ? 'demand' : 'always'}>
    <ambientLight intensity={.4} /><directionalLight position={[3, 4, 5]} intensity={2} color="#E8E8E8" /><pointLight position={[-3, -1, 2]} intensity={8} color="#FF5924" />
    <IntelligenceSphere intro={intro} />
  </Canvas>
}
