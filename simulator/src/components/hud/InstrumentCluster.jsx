import { useEffect, useState } from 'react';
import {
  Fuel,
  BatteryCharging,
  Thermometer,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Sun,
  CloudFog,
  Wrench,
  Zap
} from 'lucide-react';
import { useSimStore } from '../../store/useSimStore.js';
import { VEHICLE_PROFILES } from '../../physics/vehiclePhysics.js';

export default function InstrumentCluster() {
  const vehicle = useSimStore((s) => s.vehicle);
  const visibility = useSimStore((s) => s.environment.visibility);
  const [blink, setBlink] = useState(false);

  const anySignal = vehicle.leftSignal || vehicle.rightSignal || vehicle.hazardLights;
  useEffect(() => {
    if (!anySignal) {
      setBlink(false);
      return;
    }
    const id = setInterval(() => setBlink((b) => !b), 450);
    return () => clearInterval(id);
  }, [anySignal]);

  const profile = VEHICLE_PROFILES[vehicle.vehicleType] || VEHICLE_PROFILES.EV;
  const isEV = vehicle.vehicleType === 'EV';
  const speedRounded = Math.round(vehicle.speed);
  const rpmPct = Math.min(100, (vehicle.rpm / profile.maxRpm) * 100);
  const fuelPct = Math.round(vehicle.fuelOrBatteryLevel);
  const lowEnergy = isEV ? fuelPct <= 25 : fuelPct <= 20;
  const critEnergy = isEV ? fuelPct <= 10 : fuelPct <= 10;
  const highTemp = vehicle.engineTemp >= profile.redlineTemp - 8;
  const denseFog = visibility <= 35;

  const leftOn = (vehicle.leftSignal || vehicle.hazardLights) && blink;
  const rightOn = (vehicle.rightSignal || vehicle.hazardLights) && blink;

  return (
    <div className="pointer-events-none select-none w-full max-w-[540px] mx-auto px-3 py-2 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-slate-700/60 shadow-2xl shadow-black/60">
      {/* Warning / Tell-tale strip */}
      <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-slate-800/80 text-[10px]">
        <div className="flex items-center gap-2">
          <ArrowLeft className={`w-4 h-4 transition-colors ${leftOn ? 'text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.9)]' : 'text-slate-700'}`} />
          <Sun className={`w-3.5 h-3.5 ${vehicle.headlightsOn ? 'text-sky-400 drop-shadow-[0_0_6px_rgba(56,189,248,0.9)]' : 'text-slate-700'}`} title="Headlights" />
          <CloudFog className={`w-3.5 h-3.5 ${denseFog ? 'text-amber-400 animate-pulse' : 'text-slate-700'}`} title="Dense Fog" />
          <Wrench className={`w-3.5 h-3.5 ${vehicle.healthStatus !== 'good' ? (vehicle.healthStatus === 'critical' ? 'text-red-500 animate-pulse' : 'text-amber-400') : 'text-slate-700'}`} title="Vehicle Health" />
          <AlertTriangle className={`w-3.5 h-3.5 ${vehicle.hazardLights ? 'text-red-500 animate-pulse' : 'text-slate-700'}`} title="Hazards" />
        </div>

        <div className="flex items-center gap-2 font-mono font-bold tracking-wider">
          <span className="px-1.5 py-0.5 rounded bg-slate-800/90 text-sky-300 border border-slate-700/60">
            {vehicle.vehicleType}
          </span>
          {isEV && (
            <span className={`px-1.5 py-0.5 rounded border text-[9px] ${
              vehicle.motorStatus === 'REGEN'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                : vehicle.motorStatus === 'FAULT' || vehicle.motorStatus === 'DEPLETED'
                  ? 'bg-red-500/20 text-red-300 border-red-500/40'
                  : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
            }`}>
              <Zap className="w-2.5 h-2.5 inline mr-0.5" />
              {vehicle.motorStatus}
            </span>
          )}
        </div>

        <ArrowRight className={`w-4 h-4 transition-colors ${rightOn ? 'text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.9)]' : 'text-slate-700'}`} />
      </div>

      {/* Main gauges row */}
      <div className="grid grid-cols-3 items-center gap-3">
        {/* Left: RPM / Motor Load */}
        <div className="space-y-1">
          <div className="flex items-baseline justify-between text-[10px] text-slate-400 font-mono">
            <span>{isEV ? 'MOTOR' : 'RPM'}</span>
            <span className={rpmPct > 82 ? 'text-red-400 font-bold' : 'text-slate-200'}>
              {vehicle.rpm.toLocaleString()}
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden border border-slate-700/50">
            <div
              className={`h-full transition-all duration-100 rounded-full ${
                rpmPct > 85 ? 'bg-red-500' : rpmPct > 65 ? 'bg-amber-400' : isEV ? 'bg-sky-400' : 'bg-emerald-400'
              }`}
              style={{ width: `${rpmPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono pt-0.5">
            <span className="flex items-center gap-1">
              <Thermometer className={`w-3 h-3 ${highTemp ? 'text-red-400 animate-pulse' : 'text-slate-500'}`} />
              <span className={highTemp ? 'text-red-400 font-bold' : 'text-slate-300'}>
                {Math.round(vehicle.engineTemp)}°C
              </span>
            </span>
            <span className="text-slate-500">
              {vehicle.energyConsumption} {isEV ? 'kWh' : 'L'}/100
            </span>
          </div>
        </div>

        {/* Center: Digital Speedometer & Gear */}
        <div className="text-center border-x border-slate-800/70 px-2">
          <div className="text-4xl font-black font-mono leading-none tracking-tight text-white tabular-nums drop-shadow-[0_0_12px_rgba(56,189,248,0.35)]">
            {speedRounded}
          </div>
          <div className="text-[10px] font-bold tracking-[0.2em] text-sky-400 uppercase mt-0.5">
            km/h
          </div>
          <div className="flex items-center justify-center gap-1.5 mt-1">
            {['R', 'N', 'D'].map((g) => (
              <span
                key={g}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-all ${
                  vehicle.gear === g
                    ? g === 'R'
                      ? 'bg-red-500/30 text-red-300 border border-red-400/50'
                      : 'bg-sky-500/30 text-sky-200 border border-sky-400/50'
                    : 'text-slate-600'
                }`}
              >
                {g}
              </span>
            ))}
          </div>
        </div>

        {/* Right: Fuel / EV Battery & Range */}
        <div className="space-y-1">
          <div className="flex items-baseline justify-between text-[10px] text-slate-400 font-mono">
            <span className="flex items-center gap-1">
              {isEV ? (
                <BatteryCharging className={`w-3.5 h-3.5 ${critEnergy ? 'text-red-400 animate-pulse' : lowEnergy ? 'text-amber-400' : 'text-emerald-400'}`} />
              ) : (
                <Fuel className={`w-3.5 h-3.5 ${critEnergy ? 'text-red-400 animate-pulse' : lowEnergy ? 'text-amber-400' : 'text-amber-300'}`} />
              )}
              {isEV ? 'BATT' : 'FUEL'}
            </span>
            <span className={critEnergy ? 'text-red-400 font-bold' : lowEnergy ? 'text-amber-400 font-bold' : 'text-slate-200'}>
              {fuelPct}%
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden border border-slate-700/50">
            <div
              className={`h-full transition-all duration-150 rounded-full ${
                critEnergy ? 'bg-red-500' : lowEnergy ? 'bg-amber-400' : isEV ? 'bg-emerald-400' : 'bg-sky-400'
              }`}
              style={{ width: `${fuelPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono pt-0.5">
            <span className="text-slate-400">RNG</span>
            <span className={lowEnergy ? 'text-amber-300 font-bold' : 'text-slate-200'}>
              {vehicle.range} km
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

