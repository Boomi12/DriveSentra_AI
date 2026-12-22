import {
  ArrowLeft,
  ArrowRight,
  Sun,
  AlertTriangle,
  ShieldAlert,
  ChevronUp,
  OctagonX
} from 'lucide-react';
import { useSimStore } from '../../store/useSimStore.js';
import { publishNow } from '../../services/socketClient.js';

export default function TouchControls() {
  const vehicle = useSimStore((s) => s.vehicle);
  const emergencySosActive = useSimStore((s) => s.emergencySosActive);
  const setInput = useSimStore((s) => s.setInput);
  const setGear = useSimStore((s) => s.setGear);
  const toggleHeadlights = useSimStore((s) => s.toggleHeadlights);
  const toggleLeftSignal = useSimStore((s) => s.toggleLeftSignal);
  const toggleRightSignal = useSimStore((s) => s.toggleRightSignal);
  const toggleHazardLights = useSimStore((s) => s.toggleHazardLights);
  const toggleEmergencySos = useSimStore((s) => s.toggleEmergencySos);

  const holdProps = (key) => ({
    onPointerDown: (e) => {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      setInput(key, true);
    },
    onPointerUp: () => setInput(key, false),
    onPointerLeave: () => setInput(key, false),
    onPointerCancel: () => setInput(key, false)
  });

  const withSync = (fn) => () => {
    fn();
    setTimeout(publishNow, 0);
  };

  return (
    <div className="flex flex-wrap items-end justify-between gap-3 px-4 pb-3 pointer-events-none">
      {/* Left: Steering buttons & Lighting / Signal switches */}
      <div className="flex flex-col gap-2 pointer-events-auto">
        <div className="flex items-center gap-1.5 bg-slate-950/75 backdrop-blur-md p-1.5 rounded-xl border border-slate-700/60">
          <button
            onClick={withSync(toggleLeftSignal)}
            title="Left indicator (Q)"
            className={`p-2 rounded-lg border text-xs transition-all cursor-pointer ${
              vehicle.leftSignal ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300' : 'bg-slate-900/70 border-slate-700/60 text-slate-400 hover:text-white'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            onClick={withSync(toggleRightSignal)}
            title="Right indicator (E)"
            className={`p-2 rounded-lg border text-xs transition-all cursor-pointer ${
              vehicle.rightSignal ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300' : 'bg-slate-900/70 border-slate-700/60 text-slate-400 hover:text-white'
            }`}
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={withSync(toggleHeadlights)}
            title="Headlights (L)"
            className={`p-2 rounded-lg border text-xs transition-all cursor-pointer ${
              vehicle.headlightsOn ? 'bg-sky-500/25 border-sky-400 text-sky-300' : 'bg-slate-900/70 border-slate-700/60 text-slate-400 hover:text-white'
            }`}
          >
            <Sun className="w-4 h-4" />
          </button>
          <button
            onClick={withSync(toggleHazardLights)}
            title="Hazards (H)"
            className={`p-2 rounded-lg border text-xs transition-all cursor-pointer ${
              vehicle.hazardLights ? 'bg-amber-500/25 border-amber-400 text-amber-300' : 'bg-slate-900/70 border-slate-700/60 text-slate-400 hover:text-white'
            }`}
          >
            <AlertTriangle className="w-4 h-4" />
          </button>
          <button
            onClick={withSync(toggleEmergencySos)}
            title="Simulated SOS (No real SMS/email sent)"
            className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
              emergencySosActive
                ? 'bg-red-600/80 border-red-400 text-white animate-pulse'
                : 'bg-slate-900/70 border-red-500/40 text-red-400 hover:bg-red-500/20'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            SOS
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            {...holdProps('left')}
            className="w-16 h-12 rounded-xl bg-slate-950/80 hover:bg-slate-800/90 active:bg-sky-600/40 border border-slate-700/70 text-slate-200 flex items-center justify-center shadow-lg cursor-pointer"
            aria-label="Steer Left"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            {...holdProps('right')}
            className="w-16 h-12 rounded-xl bg-slate-950/80 hover:bg-slate-800/90 active:bg-sky-600/40 border border-slate-700/70 text-slate-200 flex items-center justify-center shadow-lg cursor-pointer"
            aria-label="Steer Right"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Right: Gear Selector + Brake & Accelerator Pedals */}
      <div className="flex items-end gap-2.5 pointer-events-auto">
        <div className="flex flex-col gap-1 bg-slate-950/80 backdrop-blur-md p-1.5 rounded-xl border border-slate-700/60">
          {['R', 'N', 'D'].map((g) => (
            <button
              key={g}
              onClick={withSync(() => setGear(g))}
              className={`w-10 h-8 rounded-lg text-xs font-mono font-black transition-all cursor-pointer border ${
                vehicle.gear === g
                  ? g === 'R'
                    ? 'bg-red-500/30 border-red-400 text-red-200'
                    : 'bg-sky-500/30 border-sky-400 text-sky-200'
                  : 'bg-slate-900/60 border-transparent text-slate-400 hover:text-white'
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        <button
          {...holdProps('brake')}
          className="w-16 h-20 rounded-xl bg-gradient-to-b from-red-900/80 to-red-950/90 active:from-red-600 active:to-red-800 border border-red-500/50 text-red-100 flex flex-col items-center justify-center gap-1 shadow-xl cursor-pointer select-none"
        >
          <OctagonX className="w-5 h-5" />
          <span className="text-[10px] font-bold tracking-wider uppercase">Brake</span>
        </button>

        <button
          {...holdProps('throttle')}
          className="w-16 h-24 rounded-xl bg-gradient-to-b from-emerald-800/80 to-slate-950/90 active:from-emerald-500 active:to-emerald-700 border border-emerald-400/50 text-emerald-100 flex flex-col items-center justify-center gap-1 shadow-xl cursor-pointer select-none"
        >
          <ChevronUp className="w-6 h-6" />
          <span className="text-[10px] font-bold tracking-wider uppercase">Gas</span>
        </button>
      </div>
    </div>
  );
}

