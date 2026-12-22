import { useSimStore } from '../../store/useSimStore.js';
import SteeringWheel from './SteeringWheel.jsx';
import PedalsAndControls from './PedalsAndControls.jsx';

export default function CarInterior() {
  const headlightsOn = useSimStore((s) => s.vehicle.headlightsOn);
  const lighting = useSimStore((s) => s.environment.lighting);
  const isNight = lighting === 'night';

  return (
    <group>
      {/* Main curved upper dashboard deck */}
      <mesh position={[0, 0.92, -0.96]} receiveShadow>
        <boxGeometry args={[2.15, 0.24, 0.62]} />
        <meshStandardMaterial color="#111827" roughness={0.62} metalness={0.14} />
      </mesh>

      {/* Lower dashboard shell */}
      <mesh position={[0, 0.66, -0.84]}>
        <boxGeometry args={[2.1, 0.34, 0.42]} />
        <meshStandardMaterial color="#0b1120" roughness={0.72} metalness={0.1} />
      </mesh>

      {/* Ambient LED dashboard light strip */}
      <mesh position={[0, 0.985, -0.665]}>
        <boxGeometry args={[1.92, 0.012, 0.016]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#0ea5e9"
          emissiveIntensity={isNight ? 2.2 : 0.9}
        />
      </mesh>

      {/* Instrument cluster hood behind steering wheel */}
      <mesh position={[-0.36, 1.07, -0.84]} rotation={[0.12, 0, 0]}>
        <boxGeometry args={[0.56, 0.14, 0.26]} />
        <meshStandardMaterial color="#0f172a" roughness={0.55} metalness={0.2} />
      </mesh>
      {/* Subtle dark glass backing for cluster */}
      <mesh position={[-0.36, 1.045, -0.72]}>
        <planeGeometry args={[0.48, 0.1]} />
        <meshStandardMaterial color="#020617" emissive="#0c4a6e" emissiveIntensity={0.35} roughness={0.15} metalness={0.6} />
      </mesh>

      {/* Center infotainment bezel */}
      <mesh position={[0.18, 1.04, -0.74]} rotation={[-0.14, -0.1, 0]}>
        <boxGeometry args={[0.38, 0.22, 0.03]} />
        <meshStandardMaterial color="#020617" metalness={0.6} roughness={0.2} />
      </mesh>
      <mesh position={[0.18, 1.04, -0.724]} rotation={[-0.14, -0.1, 0]}>
        <planeGeometry args={[0.34, 0.18]} />
        <meshStandardMaterial color="#0f172a" emissive="#1d4ed8" emissiveIntensity={isNight ? 0.55 : 0.25} />
      </mesh>

      {/* Center console tunnel */}
      <mesh position={[0.04, 0.56, -0.35]}>
        <boxGeometry args={[0.36, 0.28, 1.1]} />
        <meshStandardMaterial color="#0f172a" roughness={0.65} metalness={0.18} />
      </mesh>

      {/* Left & Right A-Pillars framing the windshield */}
      <mesh position={[-1.02, 1.38, -0.72]} rotation={[0.42, 0, -0.22]}>
        <boxGeometry args={[0.09, 0.95, 0.1]} />
        <meshStandardMaterial color="#0f172a" roughness={0.7} />
      </mesh>
      <mesh position={[1.02, 1.38, -0.72]} rotation={[0.42, 0, 0.22]}>
        <boxGeometry args={[0.09, 0.95, 0.1]} />
        <meshStandardMaterial color="#0f172a" roughness={0.7} />
      </mesh>

      {/* Upper roof header */}
      <mesh position={[0, 1.82, -0.45]}>
        <boxGeometry args={[2.12, 0.12, 0.34]} />
        <meshStandardMaterial color="#090d16" roughness={0.85} />
      </mesh>

      {/* Rearview mirror */}
      <group position={[0, 1.63, -0.58]}>
        <mesh position={[0, 0.08, -0.02]}>
          <boxGeometry args={[0.025, 0.14, 0.025]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh>
          <boxGeometry args={[0.26, 0.075, 0.03]} />
          <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.017]}>
          <planeGeometry args={[0.23, 0.056]} />
          <meshStandardMaterial color="#1e293b" metalness={0.95} roughness={0.08} />
        </mesh>
      </group>

      {/* Left & Right Side Mirrors */}
      <group position={[-1.12, 1.12, -0.82]} rotation={[0, 0.28, 0]}>
        <mesh>
          <boxGeometry args={[0.22, 0.12, 0.08]} />
          <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.45} />
        </mesh>
        <mesh position={[0, 0, 0.042]}>
          <planeGeometry args={[0.19, 0.095]} />
          <meshStandardMaterial color="#334155" metalness={0.92} roughness={0.1} />
        </mesh>
      </group>
      <group position={[1.12, 1.12, -0.82]} rotation={[0, -0.28, 0]}>
        <mesh>
          <boxGeometry args={[0.22, 0.12, 0.08]} />
          <meshStandardMaterial color="#1e293b" roughness={0.4} metalness={0.45} />
        </mesh>
        <mesh position={[0, 0, 0.042]}>
          <planeGeometry args={[0.19, 0.095]} />
          <meshStandardMaterial color="#334155" metalness={0.92} roughness={0.1} />
        </mesh>
      </group>

      {/* Car hood visible slightly above dashboard edge */}
      <mesh position={[0, 0.85, -1.78]} rotation={[0.04, 0, 0]}>
        <boxGeometry args={[1.95, 0.08, 1.25]} />
        <meshStandardMaterial color="#1e293b" metalness={0.68} roughness={0.28} />
      </mesh>

      {/* Real-time Headlight Beams illuminating the road */}
      {headlightsOn && (
        <>
          <spotLight
            position={[-0.7, 0.72, -1.6]}
            angle={0.45}
            penumbra={0.65}
            distance={85}
            intensity={isNight ? 45 : 16}
            color="#fef9c3"
            target-position={[-0.7, 0, -24]}
          />
          <spotLight
            position={[0.7, 0.72, -1.6]}
            angle={0.45}
            penumbra={0.65}
            distance={85}
            intensity={isNight ? 45 : 16}
            color="#fef9c3"
            target-position={[0.7, 0, -24]}
          />
        </>
      )}

      {/* Interactive 3D Steering Wheel & Animated Foot Pedals */}
      <SteeringWheel />
      <PedalsAndControls />
    </group>
  );
}

