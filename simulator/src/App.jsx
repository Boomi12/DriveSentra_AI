import { useEffect, useState } from 'react';
import CockpitScene from './components/scene/CockpitScene.jsx';
import CockpitOverlay from './components/hud/CockpitOverlay.jsx';
import InstrumentCluster from './components/hud/InstrumentCluster.jsx';
import TouchControls from './components/hud/TouchControls.jsx';
import SimRoadAhead from './components/hud/SimRoadAhead.jsx';
import EnvironmentPanel from './components/panel/EnvironmentPanel.jsx';
import { useSimStore } from './store/useSimStore.js';
import { startRealtimeBridge, stopRealtimeBridge, publishNow } from './services/socketClient.js';

export default function App() {
  const [panelOpen, setPanelOpen] = useState(true);

  useEffect(() => {
    startRealtimeBridge();
    return () => stopRealtimeBridge();
  }, []);

  // Keyboard driving controls
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const store = useSimStore.getState();
      const k = e.key.toLowerCase();

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
      }

      if (k === 'w' || k === 'arrowup') {
        store.setInput('throttle', true);
      } else if (k === 's' || k === 'arrowdown') {
        store.setInput('brake', true);
      } else if (k === 'a' || k === 'arrowleft') {
        store.setInput('left', true);
      } else if (k === 'd' && e.shiftKey) {
        store.setGear('D');
        publishNow();
      } else if (k === 'd' || k === 'arrowright') {
        store.setInput('right', true);
      } else if (k === 'r') {
        store.setGear('R');
        publishNow();
      } else if (k === 'n') {
        store.setGear('N');
        publishNow();
      } else if (k === 'f') {
        store.setGear('D');
        publishNow();
      } else if (k === 'l') {
        store.toggleHeadlights();
        publishNow();
      } else if (k === 'q') {
        store.toggleLeftSignal();
        publishNow();
      } else if (k === 'e') {
        store.toggleRightSignal();
        publishNow();
      } else if (k === 'h') {
        store.toggleHazardLights();
        publishNow();
      }
    };

    const onKeyUp = (e) => {
      const store = useSimStore.getState();
      const k = e.key.toLowerCase();
      if (k === 'w' || k === 'arrowup') store.setInput('throttle', false);
      else if (k === 's' || k === 'arrowdown') store.setInput('brake', false);
      else if (k === 'a' || k === 'arrowleft') store.setInput('left', false);
      else if (k === 'd' || k === 'arrowright') store.setInput('right', false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  return (
    <div className="w-screen h-screen flex flex-col bg-slate-950 overflow-hidden">
      <CockpitOverlay panelOpen={panelOpen} onTogglePanel={() => setPanelOpen((p) => !p)} />

      <div className="flex-1 flex min-h-0 relative">
        {/* Main 3D Cockpit Viewport */}
        <main className="flex-1 relative min-w-0 h-full overflow-hidden">
          <CockpitScene />
          <SimRoadAhead />

          {/* Floating Instrument Cluster & On-Screen Controls */}
          <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2 pointer-events-none z-10">
            <InstrumentCluster />
            <TouchControls />
          </div>

          {/* Subtle keyboard hint */}
          <div className="hidden xl:block absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-slate-950/65 backdrop-blur-sm border border-slate-800/80 text-[10px] font-mono text-slate-400 pointer-events-none z-10">
            W/↑ Gas · S/↓ Brake · A/D or ←/→ Steer · R/N/F(Shift+D) Gear · L Lights · Q/E Signal · H Hazard
          </div>
        </main>

        {/* Separate Environment Control Panel */}
        {panelOpen && <EnvironmentPanel />}
      </div>
    </div>
  );
}

