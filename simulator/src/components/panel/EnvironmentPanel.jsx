import {
  CloudRain,
  CloudFog,
  Car,
  Route,
  Sun,
  Gauge,
  User,
  AlertTriangle
} from 'lucide-react';
import { useSimStore } from '../../store/useSimStore.js';
import { publishNow } from '../../services/socketClient.js';

function Chip({ active, onClick, children, danger }) {
  return (
    <button
      onClick={onClick}
      className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-all cursor-pointer ${
        active
          ? danger
            ? 'bg-red-500/30 border-red-400 text-red-200'
            : 'bg-sky-500/25 border-sky-400 text-sky-200'
          : 'bg-slate-900/70 border-slate-700/70 text-slate-400 hover:text-white hover:border-slate-500'
      }`}
    >
      {children}
    </button>
  );
}

export default function EnvironmentPanel() {
  const vehicle = useSimStore((s) => s.vehicle);
  const environment = useSimStore((s) => s.environment);
  const driver = useSimStore((s) => s.driver);
  const riskAssessment = useSimStore((s) => s.riskAssessment);

  const setWeather = useSimStore((s) => s.setWeather);
  const setRainIntensity = useSimStore((s) => s.setRainIntensity);
  const setFogDensity = useSimStore((s) => s.setFogDensity);
  const setTraffic = useSimStore((s) => s.setTraffic);
  const setTrafficDensity = useSimStore((s) => s.setTrafficDensity);
  const setRoadCondition = useSimStore((s) => s.setRoadCondition);
  const setLighting = useSimStore((s) => s.setLighting);
  const setFuelOrBattery = useSimStore((s) => s.setFuelOrBattery);
  const setEngineTemp = useSimStore((s) => s.setEngineTemp);
  const setHealthStatus = useSimStore((s) => s.setHealthStatus);
  const setDriverFatigue = useSimStore((s) => s.setDriverFatigue);
  const setDriverDistraction = useSimStore((s) => s.setDriverDistraction);

  const applyAndSync = (fn) => (...args) => {
    fn(...args);
    setTimeout(publishNow, 0);
  };

  const isEV = vehicle.vehicleType === 'EV';

  return (
    <aside className="w-[300px] lg:w-[320px] shrink-0 h-full bg-slate-950/95 border-l border-slate-800/90 flex flex-col overflow-hidden z-20">
      <div className="px-4 py-3 border-b border-slate-800/80">
        <h2 className="text-xs font-black uppercase tracking-widest text-sky-400">
          Environment Control Panel
        </h2>
        <p className="text-[11px] text-slate-400 mt-0.5">
          Live scenario controls synced directly to DriveSentra AI.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto sim-scroll p-4 space-y-5 text-xs">
        {/* WEATHER */}
        <section className="space-y-2">
          <div className="flex items-center gap-1.5 font-bold text-slate-200 uppercase tracking-wider text-[10px]">
            <CloudRain className="w-3.5 h-3.5 text-sky-400" /> Weather
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              ['clear', 'Clear'],
              ['cloudy', 'Cloudy'],
              ['light_rain', 'Light Rain'],
              ['heavy_rain', 'Heavy Rain'],
              ['storm', 'Storm']
            ].map(([val, label]) => (
              <Chip
                key={val}
                active={environment.weather === val}
                danger={val === 'storm'}
                onClick={() => applyAndSync(setWeather)(val)}
              >
                {label}
              </Chip>
            ))}
          </div>
          <div className="space-y-1 pt-1">
            <div className="flex justify-between text-[11px] text-slate-400 font-mono">
              <span>Rainfall Intensity</span>
              <span className="text-sky-300">{environment.rainIntensity}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={environment.rainIntensity}
              onChange={(e) => applyAndSync(setRainIntensity)(Number(e.target.value))}
              className="sim-slider"
            />
          </div>
        </section>

        {/* FOG & VISIBILITY */}
        <section className="space-y-2 pt-3 border-t border-slate-800/70">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-bold text-slate-200 uppercase tracking-wider text-[10px]">
              <CloudFog className="w-3.5 h-3.5 text-slate-300" /> Fog & Visibility
            </div>
            <span className={`text-[10px] font-mono font-bold ${environment.visibility <= 35 ? 'text-amber-400' : 'text-emerald-300'}`}>
              VIS {environment.visibility}%
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="100"
            value={environment.fogDensity}
            onChange={(e) => applyAndSync(setFogDensity)(Number(e.target.value))}
            className="sim-slider"
          />
          {environment.visibility <= 35 && (
            <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[10px] font-bold">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              Dense Fog Alert — visibility critically reduced
            </div>
          )}
        </section>

        {/* TRAFFIC */}
        <section className="space-y-2 pt-3 border-t border-slate-800/70">
          <div className="flex items-center gap-1.5 font-bold text-slate-200 uppercase tracking-wider text-[10px]">
            <Car className="w-3.5 h-3.5 text-indigo-400" /> Traffic
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              ['low', 'Low'],
              ['moderate', 'Moderate'],
              ['heavy', 'Heavy'],
              ['congested', 'Congested']
            ].map(([val, label]) => (
              <Chip
                key={val}
                active={environment.traffic === val}
                danger={val === 'congested'}
                onClick={() => applyAndSync(setTraffic)(val)}
              >
                {label}
              </Chip>
            ))}
          </div>
          <div className="space-y-1 pt-1">
            <div className="flex justify-between text-[11px] text-slate-400 font-mono">
              <span>Traffic Density</span>
              <span className="text-indigo-300">{environment.trafficDensity}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={environment.trafficDensity}
              onChange={(e) => applyAndSync(setTrafficDensity)(Number(e.target.value))}
              className="sim-slider"
            />
          </div>
        </section>

        {/* ROAD CONDITIONS */}
        <section className="space-y-2 pt-3 border-t border-slate-800/70">
          <div className="flex items-center gap-1.5 font-bold text-slate-200 uppercase tracking-wider text-[10px]">
            <Route className="w-3.5 h-3.5 text-amber-400" /> Road Conditions
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              ['dry', 'Dry'],
              ['wet', 'Wet'],
              ['slippery', 'Slippery'],
              ['damaged', 'Damaged'],
              ['blockage', 'Blockage']
            ].map(([val, label]) => (
              <Chip
                key={val}
                active={environment.roadCondition === val}
                danger={val === 'blockage' || val === 'slippery'}
                onClick={() => applyAndSync(setRoadCondition)(val)}
              >
                {label}
              </Chip>
            ))}
          </div>
        </section>

        {/* LIGHTING */}
        <section className="space-y-2 pt-3 border-t border-slate-800/70">
          <div className="flex items-center gap-1.5 font-bold text-slate-200 uppercase tracking-wider text-[10px]">
            <Sun className="w-3.5 h-3.5 text-amber-300" /> Lighting
          </div>
          <div className="flex gap-1.5">
            {[
              ['day', 'Day'],
              ['sunset', 'Sunset'],
              ['night', 'Night']
            ].map(([val, label]) => (
              <Chip
                key={val}
                active={environment.lighting === val}
                onClick={() => applyAndSync(setLighting)(val)}
              >
                {label}
              </Chip>
            ))}
          </div>
        </section>

        {/* VEHICLE CONDITIONS */}
        <section className="space-y-2.5 pt-3 border-t border-slate-800/70">
          <div className="flex items-center gap-1.5 font-bold text-slate-200 uppercase tracking-wider text-[10px]">
            <Gauge className="w-3.5 h-3.5 text-emerald-400" /> Vehicle Conditions
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400 font-mono">
              <span>{isEV ? 'EV Battery' : 'Fuel Level'}</span>
              <span className={vehicle.fuelOrBatteryLevel <= 15 ? 'text-red-400 font-bold' : 'text-emerald-300'}>
                {Math.round(vehicle.fuelOrBatteryLevel)}% ({vehicle.range} km)
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={Math.round(vehicle.fuelOrBatteryLevel)}
              onChange={(e) => applyAndSync(setFuelOrBattery)(Number(e.target.value))}
              className="sim-slider"
            />
            <div className="flex gap-1.5 pt-0.5">
              <Chip onClick={() => applyAndSync(setFuelOrBattery)(20)}>Low (20%)</Chip>
              <Chip danger onClick={() => applyAndSync(setFuelOrBattery)(7)}>Critical (7%)</Chip>
              <Chip onClick={() => applyAndSync(setFuelOrBattery)(85)}>Full (85%)</Chip>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400 font-mono">
              <span>Engine / Motor Temp</span>
              <span className={vehicle.engineTemp >= 105 ? 'text-red-400 font-bold' : 'text-slate-200'}>
                {Math.round(vehicle.engineTemp)}°C
              </span>
            </div>
            <input
              type="range"
              min="30"
              max="125"
              value={Math.round(vehicle.engineTemp)}
              onChange={(e) => applyAndSync(setEngineTemp)(Number(e.target.value))}
              className="sim-slider"
            />
          </div>

          <div className="flex gap-1.5">
            {[
              ['good', 'Good'],
              ['warning', 'Warning'],
              ['critical', 'Critical Fault']
            ].map(([val, label]) => (
              <Chip
                key={val}
                active={vehicle.healthStatus === val}
                danger={val === 'critical'}
                onClick={() => applyAndSync(setHealthStatus)(val)}
              >
                {label}
              </Chip>
            ))}
          </div>
        </section>

        {/* DRIVER STATE */}
        <section className="space-y-2 pt-3 border-t border-slate-800/70">
          <div className="flex items-center gap-1.5 font-bold text-slate-200 uppercase tracking-wider text-[10px]">
            <User className="w-3.5 h-3.5 text-purple-400" /> Driver Telemetry
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-slate-400 font-mono">
              <span>Fatigue Level</span>
              <span className={driver.fatigueLevel > 70 ? 'text-red-400 font-bold' : 'text-slate-200'}>
                {driver.fatigueLevel}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={driver.fatigueLevel}
              onChange={(e) => applyAndSync(setDriverFatigue)(Number(e.target.value))}
              className="sim-slider"
            />
          </div>
          <div className="flex gap-1.5">
            <Chip
              active={driver.distractionStatus === 'focused'}
              onClick={() => applyAndSync(setDriverDistraction)('focused')}
            >
              Focused
            </Chip>
            <Chip
              danger
              active={driver.distractionStatus === 'distracted'}
              onClick={() => applyAndSync(setDriverDistraction)('distracted')}
            >
              Distracted
            </Chip>
          </div>
        </section>

        {/* LIVE RISK SUMMARY */}
        <section className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>Backend Risk Score</span>
            <span className={`font-mono ${
              riskAssessment.level === 'Critical' ? 'text-red-400' :
              riskAssessment.level === 'High' ? 'text-orange-400' :
              riskAssessment.level === 'Medium' ? 'text-amber-300' : 'text-emerald-400'
            }`}>
              {riskAssessment.score}/100 ({riskAssessment.level})
            </span>
          </div>
          <ul className="space-y-0.5 text-[11px] text-slate-300 list-disc list-inside">
            {(riskAssessment.factors || []).slice(0, 4).map((f, i) => (
              <li key={i} className="truncate" title={f}>{f}</li>
            ))}
          </ul>
        </section>
      </div>
    </aside>
  );
}

