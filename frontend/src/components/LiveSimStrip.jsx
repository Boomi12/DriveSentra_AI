import { useEffect, useState } from 'react';
import { initSimSyncListener, getLatestSimState } from '../services/simSync';

/**
 * Read-only banner displayed strictly when an external 3D Cockpit Simulator
 * session is actively broadcasting telemetry through the shared backend.
 * Contains no simulator route, page, or navigation link.
 */
const LiveSimStrip = () => {
  const [sim, setSim] = useState(() => getLatestSimState());

  useEffect(() => {
    initSimSyncListener();
    const onUpdate = (e) => setSim(e.detail || null);
    window.addEventListener('sim-live-update', onUpdate);
    return () => window.removeEventListener('sim-live-update', onUpdate);
  }, []);

  if (!sim || !sim.isSimulation) return null;

  const v = sim.vehicle || {};
  const env = sim.environment || {};
  const risk = sim.riskAssessment || { score: 0, level: 'Low' };
  const isEV = v.vehicleType === 'EV';

  return (
    <div className="mb-4 px-4 py-2.5 rounded-2xl bg-sky-950/50 border border-sky-500/40 flex flex-wrap items-center justify-between gap-3 text-xs shadow-lg shadow-sky-950/40">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/40 text-sky-300 font-mono font-bold text-[10px] uppercase tracking-wider flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-sky-400 animate-pulse" />
          Live Simulation Data
        </span>
        <span className="font-mono text-[11px] text-slate-400">
          {sim.simulationSessionId}
        </span>
        <span className="text-slate-300">
          <strong className="text-white">{Math.round(v.speed || 0)} km/h</strong>
          {' · '}
          {v.vehicleType || 'EV'} ({Math.round(v.fuelOrBatteryLevel ?? 0)}%)
          {' · '}
          <span className="capitalize">{(env.weather || 'clear').replace('_', ' ')}</span>
          {' · '}
          Vis {env.visibility ?? 100}%
          {' · '}
          <span className="capitalize">{env.roadCondition || 'dry'} road</span>
        </span>
      </div>

      <div className="flex items-center gap-2 font-mono text-[11px]">
        <span className={`px-2 py-0.5 rounded-md border font-bold ${
          risk.level === 'Critical'
            ? 'bg-red-500/20 border-red-500/50 text-red-300'
            : risk.level === 'High'
              ? 'bg-orange-500/20 border-orange-500/40 text-orange-300'
              : risk.level === 'Medium'
                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
        }`}>
          Risk {risk.score}/100 ({risk.level})
        </span>
        {sim.emergencySosActive && (
          <span className="px-2 py-0.5 rounded-md bg-red-600/30 border border-red-400/60 text-red-200 font-bold animate-pulse">
            SIM SOS (No Dispatch)
          </span>
        )}
        <span className="text-slate-500 text-[10px]">
          Isolated from real {isEV ? 'EV' : 'vehicle'} data
        </span>
      </div>
    </div>
  );
};

export default LiveSimStrip;

