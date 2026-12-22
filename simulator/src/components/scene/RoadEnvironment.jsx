import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useSimStore } from '../../store/useSimStore.js';

const ROAD_LENGTH = 260;
const DASH_COUNT = 26;
const LAMP_COUNT = 10;
const TREE_COUNT = 24;
const BUILDING_COUNT = 14;

export default function RoadEnvironment() {
  const dashesRef = useRef();
  const lampsRef = useRef();
  const treesRef = useRef();
  const buildingsRef = useRef();
  const barriersRef = useRef();
  const offsetRef = useRef(0);

  const weather = useSimStore((s) => s.environment.weather);
  const roadCondition = useSimStore((s) => s.environment.roadCondition);
  const lighting = useSimStore((s) => s.environment.lighting);
  const laneOffset = useSimStore((s) => s.vehicle.laneOffset);

  const isWet = ['wet', 'slippery'].includes(roadCondition) || ['light_rain', 'heavy_rain', 'storm'].includes(weather);
  const isNight = lighting === 'night';
  const isSunset = lighting === 'sunset';

  const treeSeeds = useMemo(
    () =>
      Array.from({ length: TREE_COUNT }, (_, i) => ({
        side: i % 2 === 0 ? -1 : 1,
        x: (i % 2 === 0 ? -1 : 1) * (10.5 + (i % 3) * 3.2),
        z: -((i / TREE_COUNT) * ROAD_LENGTH) + 10,
        scale: 0.85 + (i % 4) * 0.22
      })),
    []
  );

  const buildingSeeds = useMemo(
    () =>
      Array.from({ length: BUILDING_COUNT }, (_, i) => ({
        side: i % 2 === 0 ? -1 : 1,
        x: (i % 2 === 0 ? -1 : 1) * (20 + (i % 2) * 5.5),
        z: -((i / BUILDING_COUNT) * ROAD_LENGTH),
        w: 7 + (i % 3) * 2.5,
        h: 9 + (i % 5) * 4.5,
        d: 9 + (i % 3) * 2
      })),
    []
  );

  const roadColor = useMemo(() => {
    if (roadCondition === 'slippery') return '#364152';
    if (roadCondition === 'damaged') return '#2e2b29';
    if (isWet) return '#151b24';
    return '#1e2430';
  }, [roadCondition, isWet]);

  const groundColor = isNight ? '#0a120d' : isSunset ? '#25261e' : '#1f3622';

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const { speed, gear } = useSimStore.getState().vehicle;
    const mps = (speed / 3.6) * (gear === 'R' ? -1 : 1);
    offsetRef.current += mps * dt;

    // Scroll lane dashes
    if (dashesRef.current) {
      const spacing = 10;
      const children = dashesRef.current.children;
      for (let i = 0; i < children.length; i++) {
        const baseZ = -i * spacing + 10;
        let z = baseZ + (offsetRef.current % spacing);
        while (z > 15) z -= DASH_COUNT * spacing;
        children[i].position.z = z;
      }
    }

    // Scroll streetlamps
    if (lampsRef.current) {
      const spacing = 26;
      const children = lampsRef.current.children;
      for (let i = 0; i < children.length; i++) {
        const baseZ = -i * spacing + 8;
        let z = baseZ + (offsetRef.current % spacing);
        while (z > 18) z -= LAMP_COUNT * spacing;
        children[i].position.z = z;
      }
    }

    // Scroll trees
    if (treesRef.current) {
      const children = treesRef.current.children;
      for (let i = 0; i < children.length; i++) {
        let z = treeSeeds[i].z + (offsetRef.current % ROAD_LENGTH);
        while (z > 18) z -= ROAD_LENGTH;
        while (z < -ROAD_LENGTH + 18) z += ROAD_LENGTH;
        children[i].position.z = z;
      }
    }

    // Scroll buildings
    if (buildingsRef.current) {
      const children = buildingsRef.current.children;
      for (let i = 0; i < children.length; i++) {
        let z = buildingSeeds[i].z + (offsetRef.current % ROAD_LENGTH);
        while (z > 24) z -= ROAD_LENGTH;
        while (z < -ROAD_LENGTH + 24) z += ROAD_LENGTH;
        children[i].position.z = z;
      }
    }

    // Move road blockage barrier ahead subtly
    if (barriersRef.current && roadCondition === 'blockage') {
      const cycle = 95;
      let z = -65 + (offsetRef.current % cycle);
      if (z > -8) z -= cycle;
      barriersRef.current.position.z = z;
    }
  });

  return (
    <group position={[-laneOffset, 0, 0]}>
      {/* Ground plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, -ROAD_LENGTH / 2]} receiveShadow>
        <planeGeometry args={[180, ROAD_LENGTH + 80]} />
        <meshStandardMaterial color={groundColor} roughness={0.95} />
      </mesh>

      {/* Main 3-lane Asphalt Highway */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -ROAD_LENGTH / 2]} receiveShadow>
        <planeGeometry args={[12.8, ROAD_LENGTH + 60]} />
        <meshStandardMaterial
          color={roadColor}
          roughness={isWet ? 0.18 : roadCondition === 'damaged' ? 0.96 : 0.78}
          metalness={isWet ? 0.35 : 0.05}
        />
      </mesh>

      {/* Solid outer shoulder lines */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-6.0, 0.01, -ROAD_LENGTH / 2]}>
        <planeGeometry args={[0.18, ROAD_LENGTH + 60]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[6.0, 0.01, -ROAD_LENGTH / 2]}>
        <planeGeometry args={[0.18, ROAD_LENGTH + 60]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
      </mesh>

      {/* Guardrails */}
      {[-6.9, 6.9].map((x) => (
        <mesh key={x} position={[x, 0.48, -ROAD_LENGTH / 2]}>
          <boxGeometry args={[0.2, 0.35, ROAD_LENGTH + 40]} />
          <meshStandardMaterial color="#64748b" metalness={0.6} roughness={0.45} />
        </mesh>
      ))}

      {/* Scrolling dashed lane dividers (3 lanes => 2 dividers at x = -2 and +2) */}
      <group ref={dashesRef}>
        {Array.from({ length: DASH_COUNT }).map((_, i) => (
          <group key={i} position={[0, 0.015, -i * 10 + 10]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2.0, 0, 0]}>
              <planeGeometry args={[0.14, 4.2]} />
              <meshStandardMaterial color="#f8fafc" emissive={isNight ? '#cbd5e1' : '#000000'} emissiveIntensity={isNight ? 0.2 : 0} />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2.0, 0, 0]}>
              <planeGeometry args={[0.14, 4.2]} />
              <meshStandardMaterial color="#f8fafc" emissive={isNight ? '#cbd5e1' : '#000000'} emissiveIntensity={isNight ? 0.2 : 0} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Damaged road patches */}
      {roadCondition === 'damaged' && (
        <group>
          {[
            [-1.2, -22, 1.4, 2.2],
            [1.6, -42, 1.2, 1.8],
            [-0.4, -68, 1.7, 2.6],
            [0.8, -98, 1.1, 1.5]
          ].map(([x, z, w, l], i) => (
            <mesh key={i} rotation={[-Math.PI / 2, 0, 0.2 * i]} position={[x, 0.02, z]}>
              <planeGeometry args={[w, l]} />
              <meshStandardMaterial color="#181512" roughness={1} />
            </mesh>
          ))}
        </group>
      )}

      {/* Road blockage cones & barrier */}
      {roadCondition === 'blockage' && (
        <group ref={barriersRef} position={[0.4, 0, -55]}>
          <mesh position={[0, 0.55, 0]} castShadow>
            <boxGeometry args={[3.4, 0.9, 0.35]} />
            <meshStandardMaterial color="#f97316" emissive="#ea580c" emissiveIntensity={0.35} roughness={0.4} />
          </mesh>
          {[-1.5, 0, 1.5].map((cx) => (
            <mesh key={cx} position={[cx, 0.38, 1.1]} castShadow>
              <coneGeometry args={[0.24, 0.76, 12]} />
              <meshStandardMaterial color="#fb923c" emissive="#ea580c" emissiveIntensity={0.3} />
            </mesh>
          ))}
        </group>
      )}

      {/* Streetlamps */}
      <group ref={lampsRef}>
        {Array.from({ length: LAMP_COUNT }).map((_, i) => (
          <group key={i} position={[0, 0, -i * 26 + 8]}>
            {[-7.5, 7.5].map((x) => (
              <group key={x} position={[x, 0, 0]}>
                <mesh position={[0, 3.8, 0]}>
                  <cylinderGeometry args={[0.09, 0.13, 7.6, 8]} />
                  <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.35} />
                </mesh>
                <mesh position={[x < 0 ? 1.1 : -1.1, 7.5, 0]}>
                  <boxGeometry args={[2.2, 0.12, 0.25]} />
                  <meshStandardMaterial color="#334155" metalness={0.7} />
                </mesh>
                <mesh position={[x < 0 ? 1.9 : -1.9, 7.38, 0]}>
                  <boxGeometry args={[0.6, 0.08, 0.3]} />
                  <meshStandardMaterial
                    color={isNight || isSunset ? '#fef08a' : '#94a3b8'}
                    emissive={isNight ? '#fde047' : isSunset ? '#f59e0b' : '#000000'}
                    emissiveIntensity={isNight ? 2.4 : isSunset ? 0.9 : 0}
                  />
                </mesh>
              </group>
            ))}
          </group>
        ))}
      </group>

      {/* Roadside trees */}
      <group ref={treesRef}>
        {treeSeeds.map((t, i) => (
          <group key={i} position={[t.x, 0, t.z]} scale={t.scale}>
            <mesh position={[0, 1.3, 0]}>
              <cylinderGeometry args={[0.2, 0.3, 2.6, 7]} />
              <meshStandardMaterial color="#4a3728" roughness={0.95} />
            </mesh>
            <mesh position={[0, 3.6, 0]}>
              <coneGeometry args={[1.6, 3.8, 8]} />
              <meshStandardMaterial color={isNight ? '#0e2418' : '#1b4d2e'} roughness={0.85} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Distant buildings */}
      <group ref={buildingsRef}>
        {buildingSeeds.map((b, i) => (
          <group key={i} position={[b.x, b.h / 2 - 0.1, b.z]}>
            <mesh>
              <boxGeometry args={[b.w, b.h, b.d]} />
              <meshStandardMaterial
                color={isNight ? '#111827' : isSunset ? '#334155' : '#475569'}
                roughness={0.85}
                metalness={0.15}
              />
            </mesh>
            {isNight && (
              <mesh position={[b.side < 0 ? b.w / 2 + 0.02 : -b.w / 2 - 0.02, 0.5, 0]}>
                <planeGeometry args={[b.d * 0.6, b.h * 0.55]} />
                <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={0.35} transparent opacity={0.28} side={2} />
              </mesh>
            )}
          </group>
        ))}
      </group>
    </group>
  );
}

