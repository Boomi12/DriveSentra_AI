import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, MapPin, X, Navigation } from 'lucide-react';
import { getRoadAheadSocket } from '../services/roadahead';

/**
 * Non-intrusive real-time RoadAhead hazard alert overlay.
 * Appears only when the backend hazard-matching engine delivers a targeted
 * alert for an active hazard ahead on the driver's route.
 */
const RoadAheadAlertOverlay = () => {
  const navigate = useNavigate();
  const [alerts, setAlerts] = useState([]);

  useEffect(() => {
    const token = localStorage.getItem('gd_token');
    if (token) getRoadAheadSocket();

    const onAlert = (e) => {
      const payload = e.detail;
      if (!payload?.hazard?.id) return;
      setAlerts((prev) => {
        if (prev.some((a) => a.hazard.id === payload.hazard.id)) return prev;
        return [payload, ...prev].slice(0, 3);
      });
    };

    const onExpiredOrUpdated = (e) => {
      const id = e.detail?.id;
      const status = e.detail?.status;
      if (!id) return;
      if (!status || status !== 'Active') {
        setAlerts((prev) => prev.filter((a) => a.hazard.id !== id));
      }
    };

    window.addEventListener('roadahead-alert', onAlert);
    window.addEventListener('roadahead-hazard-expired', onExpiredOrUpdated);
    window.addEventListener('roadahead-hazard-updated', onExpiredOrUpdated);
    return () => {
      window.removeEventListener('roadahead-alert', onAlert);
      window.removeEventListener('roadahead-hazard-expired', onExpiredOrUpdated);
      window.removeEventListener('roadahead-hazard-updated', onExpiredOrUpdated);
    };
  }, []);

  const dismiss = (id) => {
    setAlerts((prev) => prev.filter((a) => a.hazard.id !== id));
  };

  if (alerts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-3 w-[340px] max-w-[92vw]">
      {alerts.map((alert) => {
        const { hazard, distanceKm, headline, message, recommendations } = alert;
        const sevColor =
          hazard.severity === 'High'
            ? 'border-red-500/60 bg-red-950/95 shadow-red-950/50'
            : hazard.severity === 'Medium'
              ? 'border-amber-500/60 bg-slate-900/95 shadow-amber-950/40'
              : 'border-sky-500/60 bg-slate-900/95 shadow-sky-950/40';

        return (
          <div
            key={hazard.id}
            className={`rounded-2xl border p-4 shadow-2xl backdrop-blur-md text-xs animate-fade-in ${sevColor}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 animate-pulse" />
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                    Road Hazard Alert · {hazard.severity}
                  </div>
                  <div className="text-sm font-black text-white leading-tight">
                    {headline}
                  </div>
                </div>
              </div>
              <button
                onClick={() => dismiss(hazard.id)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/60 cursor-pointer"
                aria-label="Dismiss hazard alert"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-slate-200 mt-2">{message}</p>

            <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-300 font-mono">
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-sky-400" />
                ~{distanceKm} km ahead
              </span>
              <span className="text-slate-400">
                {new Date(hazard.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>

            {recommendations?.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-[11px] text-slate-200 list-disc list-inside">
                {recommendations.slice(0, 3).map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            )}

            <div className="mt-3 flex items-center gap-2">
              <button
                onClick={() => {
                  dismiss(hazard.id);
                  navigate(`/roadahead?focus=${hazard.id}`);
                }}
                className="flex-1 px-3 py-1.5 rounded-lg bg-sky-600/30 hover:bg-sky-600/50 border border-sky-400/40 text-sky-200 font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Navigation className="h-3.5 w-3.5" />
                View on Map
              </button>
              <button
                onClick={() => dismiss(hazard.id)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default RoadAheadAlertOverlay;

