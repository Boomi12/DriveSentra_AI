import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useSimStore } from '../../store/useSimStore.js';
import CarInterior from './CarInterior.jsx';
import RoadEnvironment from './RoadEnvironment.jsx';
import TrafficSystem from './TrafficSystem.jsx';
import WeatherEffects from './WeatherEffects.jsx';

function PhysicsLoop() {
  const camBaseRef = useRef({ x: -0.36, y: 1.26, z: -0.04 });

  useFrame(({ camera, clock }, delta) => {
    const store = useSimStore.getState();
    store.tickPhysics(delta);

    // Subtle suspension shake on speed & damaged roads
    const { speed } = store.vehicle;
    const { roadCondition } = store.environment;
    const t = clock.getElapsedTime();
    const bump = roadCondition === 'damaged' ? 0.018 : 0.002;
    const shake = Math.min(1, speed / 90) * bump;
    camera.position.x = camBaseRef.current.x + Math.sin(t * 17) * shake * 0.4;
    camera.position.y = camBaseRef.current.y + Math.sin(t * 23) * shake;
    camera.position.z = camBaseRef.current.z;
    camera.lookAt(-0.18 + store.vehicle.steeringAngle * 0.14, 1.04, -18);
  });

  return null;
}

export default function CockpitScene() {
  const lighting = useSimStore((s) => s.environment.lighting);
  const weather = useSimStore((s) => s.environment.weather);
  const fogDensity = useSimStore((s) => s.environment.fogDensity);

  const isNight = lighting === 'night';
  const isSunset = lighting === 'sunset';
  const isOvercast = ['cloudy', 'light_rain', 'heavy_rain', 'storm'].includes(weather);

  const skyColor = isNight
    ? '#050816'
    : isSunset
      ? (isOvercast ? '#2e2230' : '#4a2b3d')
      : weather === 'storm'
        ? '#1e293b'
        : isOvercast
          ? '#475569'
          : '#38bdf8';

  const fogColor = isNight
    ? '#090e1c'
    : isSunset
      ? '#4b2f3d'
      : isOvercast
        ? '#64748b'
        : '#93c5fd';

  const fogFar = Math.max(18, 175 - fogDensity * 1.55);
  const fogNear = Math.max(4, fogFar * 0.18);

  const ambientIntensity = isNight ? 0.25 : isSunset ? 0.55 : weather === 'storm' ? 0.45 : isOvercast ? 0.65 : 0.95;
  const sunIntensity = isNight ? 0.2 : isSunset ? 1.1 : weather === 'storm' ? 0.35 : isOvercast ? 0.7 : 1.75;
  const sunColor = isNight ? '#60a5fa' : isSunset ? '#fdba74' : '#ffffff';

  return (
    <div className="w-full h-full absolute inset-0">
      <Canvas
        shadows
        camera={{ fov: 62, near: 0.1, far: 300, position: [-0.36, 1.26, -0.04] }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <color attach="background" args={[skyColor]} />
        <fog attach="fog" args={[fogColor, fogNear, fogFar]} />

        <ambientLight intensity={ambientIntensity} />
        <directionalLight
          position={[isSunset ? -25 : 14, isSunset ? 12 : 28, -22]}
          intensity={sunIntensity}
          color={sunColor}
          castShadow
        />
        {/* Soft interior dashboard fill light so cockpit stays readable at night */}
        <pointLight position={[-0.2, 1.28, -0.32]} intensity={isNight ? 0.75 : 0.45} distance={3} color={isNight ? '#38bdf8' : '#e2e8f0'} />

        <PhysicsLoop />
        <RoadEnvironment />
        <TrafficSystem />
        <WeatherEffects />
        <CarInterior />
      </Canvas>
    </div>
  );
}

