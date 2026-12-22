import {
  Play,
  Pause,
  RotateCcw,
  Wifi,
  WifiOff,
  SlidersHorizontal,
  Shield,
  AlertTriangle
} from 'lucide-react';
import { useSimStore } from '../../store/useSimStore.js';
import { publishNow, emitReset } from '../../services/socketClient.js';

export default function CockpitOverlay({ panelOpen, onTogglePanel }) {
  const running = useSimStore((s) => s.running);
  const simulationSessionId = useSimStore((s) => s.simulationSessionId);
  const connectionStatus = useSimStore((s) => s.connectionStatus);
  const vehicleType = useSimStore((s) => s.vehicle.vehicleType);
  const riskAssessment = useSimStore((s) => s.riskAssessment);
  const toggleRunning = useSimStore((s) => s.toggleRunning);
  const setVehicleType = useSimStore((s) => s.setVehicleType);
  const resetSimulation = useSimStore((s) => s.resetSimulation);

  const handleToggleRun = () => {
    toggleRunning();
    setTimeout(publishNow, 0);
  };

  const handleReset = async () => {
    const oldId = simulationSessionId;
    await emitReset(oldId);
    resetSimulation();
    setTimeout(publishNow, 150);
  };

  const handleVehicleChange = (type) => {
    setVehicleType(type);
    setTimeout(publishNow, 0);
  };

  const riskColor =
    riskAssessment.level === 'Critical'
      ? 'bg-red-500/25 border-red-500/60 text-red-300'
      : riskAssessment.level === 'High'
        ? 'bg-orange-500/20 border-orange-500/50 text-orange-300'
        : riskAssessment.level === 'Medium'
          ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
          : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300';

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-slate-950/75 backdrop-blur-md border-b border-slate-800/80 z-30">
      {/* Brand + Session Badge */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-500/25">
            <Shield className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="text-xs font-black tracking-wider text-white leading-none">
              DRIVESENTRA <span className="text-sky-400">3D COCKPIT</span>
            </div>
            <div className="text-[10px] font-mono text-slate-400 mt-0.5">
              {simulationSessionId} · <span className="text-amber-300">SIMULATION</span>
            </div>
          </div>
        </div>

        {/* Vehicle Type Selector */}
        <div className="hidden sm:flex items-center bg-slate-900/90 border border-slate-700/70 rounded-lg p-0.5">
          {['EV', 'Petrol', 'Diesel'].map((t) => (
            <button
              key={t}
              onClick={() => handleVehicleChange(t)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                vehicleType === t
                  ? 'bg-sky-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Center / Right Actions */}
      <div className="flex items-center gap-2">
        {/* Live Risk Score Pill */}
        <div className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold ${riskColor}`}>
          <AlertTriangle className="w-3.5 h-3.5" />
          RISK {riskAssessment.score} ({riskAssessment.level})
        </div>

        {/* Connection Status */}
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${
            connectionStatus === 'connected'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : connectionStatus === 'connecting'
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-red-500/15 border-red-500/40 text-red-300'
          }`}
        >
          {connectionStatus === 'connected' ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          <span className="capitalize hidden sm:inline">{connectionStatus}</span>
        </div>

        {/* Start / Pause */}
        <button
          onClick={handleToggleRun}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border ${
            running
              ? 'bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/30'
              : 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400/40 text-white shadow-lg shadow-emerald-500/20'
          }`}
        >
          {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {running ? 'Pause' : 'Start Drive'}
        </button>

        {/* Reset */}
        <button
          onClick={handleReset}
          title="Reset simulation session (never touches real user data)"
          className="px-2.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reset</span>
        </button>

        {/* Toggle separate Environment Panel */}
        <button
          onClick={onTogglePanel}
          className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
            panelOpen
              ? 'bg-sky-600/30 border-sky-400/60 text-sky-200'
              : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Environment</span>
        </button>
      </div>
    </header>
  );
}

