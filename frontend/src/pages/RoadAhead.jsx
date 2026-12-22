import { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Radio,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  Navigation,
  RefreshCw,
  ShieldAlert,
  Loader2,
  Crosshair
} from 'lucide-react';
import {
  getActiveHazards,
  reportHazard,
  resolveHazard,
  startLocationTracking,
  stopLocationTracking,
  fetchCurrentPosition,
  getRoadAheadSocket
} from '../services/roadahead';

const HAZARD_TYPES = [
  'Heavy Fog',
  'Low Visibility',
  'Heavy Rain',
  'Accident',
  'Slippery Road',
  'Road Blockage',
  'Fallen Tree',
  'Other'
];

const SEVERITIES = ['Low', 'Medium', 'High'];

const RoadAhead = () => {
  const location = useLocation();
  const focusId = new URLSearchParams(location.search).get('focus');

  const [hazards, setHazards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tracking, setTracking] = useState(false);
  const [gps, setGps] = useState(null);
  const [gpsError, setGpsError] = useState(null);

  const [type, setType] = useState('Heavy Fog');
  const [severity, setSeverity] = useState('High');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [error, setError] = useState(null);
  const [selectedHazard, setSelectedHazard] = useState(null);

  const loadHazards = useCallback(async () => {
    try {
      const res = await getActiveHazards();
      if (res?.success) {
        setHazards(res.data || []);
        if (focusId) {
          const found = (res.data || []).find((h) => h.id === focusId);
          if (found) setSelectedHazard(found);
        }
      }
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not load active hazards.');
    } finally {
      setLoading(false);
    }
  }, [focusId]);

  useEffect(() => {
    getRoadAheadSocket();
    loadHazards();

    const onUpdated = (e) => {
      const updated = e.detail;
      if (!updated?.id) return;
      setHazards((prev) => {
        if (updated.status !== 'Active') {
          return prev.filter((h) => h.id !== updated.id);
        }
        const exists = prev.some((h) => h.id === updated.id);
        return exists
          ? prev.map((h) => (h.id === updated.id ? { ...h, ...updated } : h))
          : [updated, ...prev];
      });
    };

    const onExpired = (e) => {
      const id = e.detail?.id;
      if (id) setHazards((prev) => prev.filter((h) => h.id !== id));
    };

    window.addEventListener('roadahead-hazard-updated', onUpdated);
    window.addEventListener('roadahead-hazard-expired', onExpired);

    return () => {
      window.removeEventListener('roadahead-hazard-updated', onUpdated);
      window.removeEventListener('roadahead-hazard-expired', onExpired);
      stopLocationTracking();
    };
  }, [loadHazards]);

  const toggleTracking = () => {
    setGpsError(null);
    if (tracking) {
      stopLocationTracking();
      setTracking(false);
      return;
    }
    const ok = startLocationTracking({
      onPosition: (coords) => {
        setGps(coords);
        setGpsError(null);
      },
      onError: (msg) => {
        setGpsError(msg);
        setTracking(false);
      }
    });
    if (ok) setTracking(true);
  };

  const acquireOneTimeGps = async () => {
    setGpsError(null);
    try {
      const coords = await fetchCurrentPosition();
      setGps(coords);
    } catch (err) {
      setGpsError(err.message);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    let coords = gps;
    if (!coords) {
      try {
        coords = await fetchCurrentPosition();
        setGps(coords);
      } catch (err) {
        setGpsError(err.message);
        setError('Valid GPS coordinates are required. Please allow location access and retry.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await reportHazard({
        type,
        severity,
        description,
        latitude: coords.latitude,
        longitude: coords.longitude,
        heading: coords.heading
      });
      if (res?.success) {
        setDescription('');
        setFeedback(
          res.deduplicated
            ? 'Similar active hazard already reported nearby — confidence increased.'
            : `Hazard reported! ${res.alertedCount || 0} approaching driver(s) alerted.`
        );
        loadHazards();
      }
    } catch (err) {
      setError(err?.response?.data?.error || err.message || 'Failed to report hazard.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async (id) => {
    try {
      await resolveHazard(id);
      setHazards((prev) => prev.filter((h) => h.id !== id));
      if (selectedHazard?.id === id) setSelectedHazard(null);
    } catch (err) {
      setError(err?.response?.data?.error || 'Could not resolve hazard.');
    }
  };

  const mapTarget = selectedHazard || (gps ? { latitude: gps.latitude, longitude: gps.longitude, type: 'Your Location' } : null);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-rose-400 flex items-center gap-2.5">
            <Radio className="h-7 w-7 text-amber-400" />
            RoadAhead
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            Real-time vehicle-to-vehicle hazard alerts for drivers travelling behind you on the same corridor.
          </p>
        </div>

        <button
          onClick={toggleTracking}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 cursor-pointer self-start md:self-auto ${
            tracking
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 shadow-lg shadow-emerald-950/40'
              : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
          }`}
        >
          <span className={`h-2 w-2 rounded-full ${tracking ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
          {tracking ? 'Live GPS Tracking ON' : 'Enable Live GPS Tracking'}
        </button>
      </div>

      {/* GPS status & errors */}
      {gpsError && (
        <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-red-300 text-xs flex items-center justify-between gap-3">
          <span>{gpsError}</span>
          <button
            onClick={acquireOneTimeGps}
            className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 font-bold cursor-pointer shrink-0"
          >
            Retry GPS
          </button>
        </div>
      )}

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback}
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 text-red-300 text-xs font-semibold flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Report Hazard Form */}
        <form onSubmit={handleSubmit} className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              Report a Road Hazard
            </h2>
            <button
              type="button"
              onClick={acquireOneTimeGps}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-sky-300 flex items-center gap-1 cursor-pointer"
            >
              <Crosshair className="h-3.5 w-3.5" />
              {gps ? 'Refresh GPS' : 'Get GPS'}
            </button>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] font-mono text-slate-300 flex items-center justify-between">
            {gps ? (
              <span>
                Lat {gps.latitude.toFixed(5)}, Lng {gps.longitude.toFixed(5)}
                {gps.heading !== null ? ` · Hdg ${Math.round(gps.heading)}°` : ' · Hdg N/A'}
              </span>
            ) : (
              <span className="text-slate-500">No GPS position acquired yet (real GPS required — never fabricated)</span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] uppercase font-bold tracking-wider text-slate-400">Hazard Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-amber-500"
              >
                {HAZARD_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] uppercase font-bold tracking-wider text-slate-400">Severity</label>
              <div className="flex gap-1.5">
                {SEVERITIES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSeverity(s)}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      severity === s
                        ? s === 'High'
                          ? 'bg-red-500/25 border-red-400 text-red-200'
                          : s === 'Medium'
                            ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                            : 'bg-sky-500/25 border-sky-400 text-sky-200'
                        : 'bg-slate-950 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] uppercase font-bold tracking-wider text-slate-400">Description (optional)</label>
            <textarea
              rows={2}
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Dense fog near highway exit, visibility under 20m"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 hover:from-amber-400 hover:to-rose-500 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radio className="h-4 w-4" />}
            {submitting ? 'Broadcasting Alert...' : 'Report Hazard to Drivers Behind'}
          </button>
        </form>

        {/* Map View */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 flex flex-col gap-3 shadow-xl">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <MapPin className="h-4 w-4 text-sky-400" />
              Hazard Location Map
            </h2>
            {mapTarget && (
              <a
                href={`https://www.google.com/maps?q=${mapTarget.latitude},${mapTarget.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] font-bold text-sky-400 hover:text-sky-300 flex items-center gap-1"
              >
                Open in Google Maps <Navigation className="h-3 w-3" />
              </a>
            )}
          </div>

          {mapTarget ? (
            <iframe
              title="RoadAhead Hazard Map"
              className="w-full h-[260px] rounded-xl border border-slate-800 bg-slate-950"
              loading="lazy"
              src={`https://maps.google.com/maps?q=${mapTarget.latitude},${mapTarget.longitude}&z=13&output=embed`}
            />
          ) : (
            <div className="h-[260px] rounded-xl border border-dashed border-slate-800 bg-slate-950/60 flex flex-col items-center justify-center text-slate-500 text-xs text-center p-4">
              <MapPin className="h-8 w-8 mb-2 opacity-40" />
              Enable GPS tracking or select an active hazard below to preview its location on the map.
            </div>
          )}
        </div>
      </div>

      {/* Active Hazards List */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-white">
            Active Hazards ({hazards.length})
          </h2>
          <button
            onClick={loadHazards}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-300 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
        </div>

        {loading ? (
          <div className="py-8 text-center text-slate-400 text-xs">Loading active hazards...</div>
        ) : hazards.length === 0 ? (
          <div className="py-8 text-center text-slate-500 text-xs border border-dashed border-slate-800 rounded-xl">
            No active road hazards reported right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {hazards.map((h) => (
              <div
                key={h.id}
                onClick={() => setSelectedHazard(h)}
                className={`p-4 rounded-xl border transition-all cursor-pointer ${
                  selectedHazard?.id === h.id
                    ? 'bg-sky-950/30 border-sky-500/50'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white text-sm">{h.type}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold border ${
                        h.severity === 'High'
                          ? 'bg-red-500/15 border-red-500/40 text-red-300'
                          : h.severity === 'Medium'
                            ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                            : 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                      }`}>
                        {h.severity}
                      </span>
                      {h.confidence > 1 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                          {h.confidence}x confirmed
                        </span>
                      )}
                    </div>
                    {h.description && (
                      <p className="text-xs text-slate-400 mt-1">{h.description}</p>
                    )}
                    <div className="text-[11px] font-mono text-slate-500 mt-1.5">
                      {h.latitude.toFixed(4)}, {h.longitude.toFixed(4)} · Reported{' '}
                      {new Date(h.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>

                  {h.isOwner && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleResolve(h.id);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold cursor-pointer shrink-0"
                    >
                      Resolve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default RoadAhead;

