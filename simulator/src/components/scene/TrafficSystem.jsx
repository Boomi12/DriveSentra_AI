import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useSimStore } from '../../store/useSimStore.js';

const MAX_CARS = 12;
const CAR_COLORS = ['#dc2626', '#2563eb', '#e2e8f0', '#475569', '#059669', '#d97706', '#334155', '#7c3aed'];
const LANES = [-3.9, 0, 3.9];

export default function TrafficSystem() {
  const groupRef = useRef();
  const trafficDensity = useSimStore((s) => s.environment.trafficDensity);
  const lighting = useSimStore((s) => s.environment.lighting);
  const laneOffset = useSimStore((s) => s.vehicle.laneOffset);
  const isNight = lighting === 'night' || lighting === 'sunset';

  const activeCount = useMemo(() => {
    if (trafficDensity <= 10) return 0;
    return Math.max(1, Math.min(MAX_CARS, Math.round((trafficDensity / 100) * MAX_CARS)));
  }, [trafficDensity]);

  const cars = useMemo(
    () =>
      Array.from({ length: MAX_CARS }, (_, i) => ({
        id: i,
        lane: LANES[i % 3 === 1 && i < 3 ? 0 : i % 3], // keep player's initial center lane mostly clear on first spawn
        z: -24 - i * 19,
        baseSpeed: 42 + (i % 4) * 10, // km/h
        color: CAR_COLORS[i % CAR_COLORS.length],
        isSuv: i % 3 === 0
      })),
    []
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const { speed, gear } = useSimStore.getState().vehicle;
    const { traffic } = useSimStore.getState().environment;
    const playerMps = (speed / 3.6) * (gear === 'R' ? -1 : 1);
    const trafficSpeedScale = traffic === 'congested' ? 0.35 : traffic === 'heavy' ? 0.6 : traffic === 'moderate' ? 0.85 : 1.0;

    if (!groupRef.current) return;
    const children = groupRef.current.children;
    for (let i = 0; i < cars.length; i++) {
      const mesh = children[i];
      if (!mesh) continue;
      if (i >= activeCount) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      const car = cars[i];
      const carMps = (car.baseSpeed * trafficSpeedScale) / 3.6;
      const rel = playerMps - carMps;
      car.z += rel * dt;

      if (car.z > 14) {
        car.z = -170 - (i % 4) * 15;
      } else if (car.z < -200) {
        car.z = -18 - (i % 3) * 12;
      }
      mesh.position.z = car.z;
    }
  });

  return (
    <group ref={groupRef} position={[-laneOffset, 0, 0]}>
      {cars.map((car) => (
        <group key={car.id} position={[car.lane, 0, car.z]}>
          {/* Body */}
          <mesh position={[0, car.isSuv ? 0.72 : 0.6, 0]} castShadow>
            <boxGeometry args={[1.85, car.isSuv ? 0.78 : 0.62, 4.2]} />
            <meshStandardMaterial color={car.color} metalness={0.55} roughness={0.32} />
          </mesh>
          {/* Cabin */}
          <mesh position={[0, car.isSuv ? 1.32 : 1.12, -0.15]} castShadow>
            <boxGeometry args={[1.55, car.isSuv ? 0.56 : 0.46, 2.2]} />
            <meshStandardMaterial color="#0f172a" metalness={0.85} roughness={0.18} />
          </mesh>
          {/* Wheels */}
          {[
            [-0.92, 0.32, 1.3],
            [0.92, 0.32, 1.3],
            [-0.92, 0.32, -1.3],
            [0.92, 0.32, -1.3]
          ].map(([wx, wy, wz], wi) => (
            <mesh key={wi} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.32, 0.32, 0.24, 12]} />
              <meshStandardMaterial color="#111827" roughness={0.9} />
            </mesh>
          ))}
          {/* Taillights (glowing red facing driver) */}
          {[-0.65, 0.65].map((tx) => (
            <mesh key={tx} position={[tx, 0.68, 2.11]}>
              <boxGeometry args={[0.36, 0.14, 0.04]} />
              <meshStandardMaterial
                color="#ef4444"
                emissive="#ef4444"
                emissiveIntensity={isNight ? 3.0 : 1.1}
              />
            </mesh>
          ))}
          {/* Headlights (front facing away) */}
          {[-0.65, 0.65].map((hx) => (
            <mesh key={hx} position={[hx, 0.64, -2.11]}>
              <boxGeometry args={[0.34, 0.14, 0.04]} />
              <meshStandardMaterial
                color="#fef9c3"
                emissive="#fde047"
                emissiveIntensity={isNight ? 2.4 : 0.4}
              />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

