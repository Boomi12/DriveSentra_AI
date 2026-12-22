import { useState } from 'react';
import { Radio, AlertTriangle, X, MapPin, CheckCircle2 } from 'lucide-react';
import { useSimStore } from '../../store/useSimStore.js';
import { computeVirtualPosition } from '../../physics/virtualCorridor.js';
import { reportSimHazard, pushSimLocationNow } from '../../services/socketClient.js';

const HAZARD_TYPES = [
  'Heavy Fog',
  'Heavy Rain',
  'Accident',
  'Slippery Road',
  'Road Blockage',
  'Fallen Tree',
  'Low Visibility',
  'Other'
];

export default function SimRoadAhead() {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState('Heavy Fog');
  const [severity, setSeverity] = useState('High');
  const [description, setDescription] = useState('');
  const [statusMsg, setStatusMsg] = useState(null);
  const [errMsg, setErrMsg] = useState(null);
  const [sending, setSending] = useState(false);

  const roadAheadSessionId = useSimStore((s) => s.roadAheadSessionId);
  const simVehicleId = useSimStore((s) => s.simVehicleId);
  const startOffsetKm = useSimStore((s) => s.startOffsetKm);
  const headingOverride = useSimStore((s) => s.headingOverride);
  const vehicle = useSimStore((s) => s.vehicle);
  const alerts = useSimStore((s) => s.roadAheadAlerts);

  const setRoadAheadSessionId = useSimStore((s) => s.setRoadAheadSessionId);
  const setStartOffsetKm = useSimStore((s) => s.setStartOffsetKm);
  const setHeadingOverride = useSimStore((s) => s.setHeadingOverride);
  const dismissAlert = useSimStore((s) => s.dismissRoadAheadAlert);

  const vpos = computeVirtualPosition({
    startOffsetKm,
    odometerKm: vehicle.odometerKm,
    laneOffsetM: vehicle.laneOffset,
    gear: vehicle.gear,
    headingOverride
  });

  const handleReport = async (e) => {
    e.preventDefault();
    setSending(true);
    setStatusMsg(null);
    setErrMsg(null);
    try {
      const res = await reportSimHazard({ type, severity, description });
      setDescription('');
      setStatusMsg(
        res.deduplicated
          ? 'Reinforced nearby simulated hazard.'
          : `Sent to ${res.alertedCount} approaching sim vehicle(s).`
      );
      setTimeout(() => setStatusMsg(null), 4000);
    } catch (err) {
      setErrMsg(err.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {/* Compact Cockpit Trigger Button (top-right inside viewport) */}
      <div className="absolute top-3 right-3 z-20 flex flex-col items-end gap-2">
        <button
          onClick={() => setOpen((o) => !o)}
          className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[11px] font-bold flex items-center gap-1.5 backdrop-blur-md shadow-lg cursor-pointer"
        >
          <Radio className="w-3.5 h-3.5 text-amber-400" />
          RoadAhead ({vpos.highwayKm.toFixed(1)} km · {vpos.heading}°)
        </button>

        {open && (
          <form
            onSubmit={handleReport}
            className="w-[270px] p-3.5 rounded-xl bg-slate-950/92 backdrop-blur-md border border-slate-700/80 shadow-2xl space-y-2.5 text-[11px]"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
              <span className="font-black uppercase tracking-wider text-amber-300">
                Sim RoadAhead V2V
              </span>
              <button type="button" onClick={() => setOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5 text-slate-400">
                <span className="text-[10px] font-bold">Session ID</span>
                <input
                  value={roadAheadSessionId}
                  onChange={(e) => {
                    setRoadAheadSessionId(e.target.value);
                    setTimeout(pushSimLocationNow, 50);
                  }}
                  className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white font-mono text-[10px]"
                />
              </label>
              <label className="space-y-0.5 text-slate-400">
                <span className="text-[10px] font-bold">Start km</span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="200"
                  value={startOffsetKm}
                  onChange={(e) => {
                    setStartOffsetKm(e.target.value);
                    setTimeout(pushSimLocationNow, 50);
                  }}
                  className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white font-mono text-[10px]"
                />
              </label>
            </div>

            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 bg-slate-900/70 px-2 py-1 rounded">
              <span>{vpos.latitude.toFixed(4)}, {vpos.longitude.toFixed(4)}</span>
              <button
                type="button"
                onClick={() => {
                  const next = headingOverride === 180 ? 0 : 180;
                  setHeadingOverride(next);
                  setTimeout(pushSimLocationNow, 50);
                }}
                className="text-sky-400 hover:text-sky-300 font-bold cursor-pointer"
                title="Toggle Northbound (0°) / Southbound (180°)"
              >
                {vpos.heading}° {vpos.heading === 180 ? 'S' : 'N'}
              </button>
            </div>

            <div className="text-[9px] font-mono text-slate-500">
              Vehicle: {simVehicleId} (isolated simulation only)
            </div>

            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-2 py-1.5 rounded bg-slate-900 border border-slate-700 text-white text-[11px]"
            >
              {HAZARD_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>

            <div className="flex gap-1">
              {['Low', 'Medium', 'High'].map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverity(sev)}
                  className={`flex-1 py-1 rounded text-[10px] font-bold border cursor-pointer ${
                    severity === sev
                      ? sev === 'High'
                        ? 'bg-red-500/30 border-red-400 text-red-200'
                        : sev === 'Medium'
                          ? 'bg-amber-500/30 border-amber-400 text-amber-200'
                          : 'bg-sky-500/30 border-sky-400 text-sky-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  {sev}
                </button>
              ))}
            </div>

            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={120}
              placeholder="Optional description..."
              className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white text-[10px]"
            />

            <button
              type="submit"
              disabled={sending}
              className="w-full py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-rose-600 hover:from-amber-400 hover:to-rose-500 text-white font-bold text-[11px] cursor-pointer disabled:opacity-60"
            >
              {sending ? 'Reporting...' : 'Report Hazard (Sim V2V)'}
            </button>

            {statusMsg && (
              <div className="flex items-center gap-1 text-emerald-300 text-[10px]">
                <CheckCircle2 className="w-3 h-3 shrink-0" /> {statusMsg}
              </div>
            )}
            {errMsg && <div className="text-red-400 text-[10px]">{errMsg}</div>}
          </form>
        )}
      </div>

      {/* Incoming Real-Time RoadAhead Hazard Alert Cards */}
      {alerts.length > 0 && (
        <div className="absolute top-14 left-3 z-20 flex flex-col gap-2 w-[300px] max-w-[85vw]">
          {alerts.map((alert) => (
            <div
              key={alert.hazard.id}
              className={`rounded-xl border p-3 backdrop-blur-md shadow-2xl text-[11px] ${
                alert.hazard.severity === 'High'
                  ? 'bg-red-950/90 border-red-500/70'
                  : 'bg-slate-900/92 border-amber-500/60'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 animate-pulse" />
                  <div>
                    <div className="text-[9px] font-black uppercase tracking-wider text-amber-300">
                      Sim RoadAhead · {alert.hazard.severity}
                    </div>
                    <div className="text-xs font-black text-white">{alert.headline}</div>
                  </div>
                </div>
                <button
                  onClick={() => dismissAlert(alert.hazard.id)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                  aria-label="Dismiss simulated alert"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="mt-1 flex items-center gap-1 text-[10px] font-mono text-sky-300">
                <MapPin className="w-3 h-3" /> ~{alert.distanceKm} km ahead
              </div>
              <ul className="mt-1 space-y-0.5 text-[10px] text-slate-200 list-disc list-inside">
                {(alert.recommendations || []).slice(0, 2).map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

