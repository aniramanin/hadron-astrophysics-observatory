import { localeTag } from '../i18n/i18n.ts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Crosshair,
  Eye,
  Keyboard,
  Maximize2,
  Minimize2,
  Moon,
  Focus,
  LocateFixed,
  MapPin,
  RotateCcw,
  Search,
  Sliders,
} from 'lucide-react';
import {
  DEEP_SKY_AND_FEATURED_STARS,
  OBSERVATORY_SITES,
  OPTICAL_FILTERS,
  OPTICAL_PRESETS,
} from './astronomy/catalog.ts';
import {
  azimuthCompassLabel,
  clampDec,
  eqToHor,
  formatDec,
  formatRA,
  formatTimeHMS,
  getLSTHours,
  normalizeHours,
} from './astronomy/coordinates.ts';
import { computeSolarSystemObjects, getSunEquatorial } from './astronomy/ephemeris.ts';
import {
  detectNetworkLocation,
  getTimezoneEstimatedSite,
  requestBrowserGPS,
} from './astronomy/geolocation.ts';
import {
  CapturedFrame,
  CelestialObject,
  ObservatorySite,
  OpticalFilterId,
  OpticalPresetId,
} from './astronomy/types.ts';
import { CaptureGalleryView } from './components/CaptureGalleryView.tsx';
import { AstrometryPanel } from './components/AstrometryPanel.tsx';
import { CatalogView } from './components/CatalogView.tsx';
import { SkyDomeMap } from './components/SkyDomeMap.tsx';
import { SkyMapCalendarView } from './components/SkyMapCalendarView.tsx';
import { TelemetryCharts } from './components/TelemetryCharts.tsx';
import {
  TelescopeViewport,
  TelescopeViewportHandle,
} from './components/TelescopeViewport.tsx';

type ActiveView = 'telescope' | 'map' | 'catalog' | 'gallery' | 'site';
type LeftTab = 'mount' | 'optics';

const STORAGE_FRAMES_KEY = 'obs_meridiano_frames_v1';
const STORAGE_SITE_KEY = 'obs_meridiano_site_v2';
const STORAGE_USER_LOC_KEY = 'obs_meridiano_user_loc_v1';

// Eyepieces: each one multiplies the telescope's base magnification.
const EYEPIECE_ZOOMS = [1, 2, 4, 8];

export default function TelescopeObservatoryApp() {
  const viewportRef = useRef<TelescopeViewportHandle>(null);

  const [activeView, setActiveView] = useState<ActiveView>('telescope');
  const [leftTab, setLeftTab] = useState<LeftTab>('mount');

  const [userSite, setUserSite] = useState<ObservatorySite>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_USER_LOC_KEY);
      if (saved) return JSON.parse(saved) as ObservatorySite;
    } catch {
      // ignore
    }
    return getTimezoneEstimatedSite();
  });
  const [geoSource, setGeoSource] = useState<'gps' | 'network' | 'timezone'>('timezone');
  const [geoDetecting, setGeoDetecting] = useState<boolean>(false);
  const [geoAccuracyM, setGeoAccuracyM] = useState<number | null>(null);
  const [geoMessage, setGeoMessage] = useState<string | null>(null);

  const [siteId, setSiteId] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_SITE_KEY) || 'user_location';
    } catch {
      return 'user_location';
    }
  });
  const [customSite, setCustomSite] = useState<ObservatorySite>({
    id: 'custom',
    name: 'Local Personalizado',
    region: 'Coordenadas Manuais',
    lat: -23.5505,
    lon: -46.6333,
    elevationM: 760,
    bortle: 4,
  });

  const activeSite = useMemo(() => {
    if (siteId === 'user_location') return userSite;
    if (siteId === 'custom') return customSite;
    return OBSERVATORY_SITES.find((s) => s.id === siteId) || userSite;
  }, [siteId, userSite, customSite]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SITE_KEY, siteId);
    } catch {
      // ignore storage errors
    }
  }, [siteId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_USER_LOC_KEY, JSON.stringify(userSite));
    } catch {
      // ignore storage errors
    }
  }, [userSite]);

  const detectRealLocation = useCallback(async (activateUserSite = true) => {
    setGeoDetecting(true);
    setGeoMessage(null);
    try {
      const gpsRes = await requestBrowserGPS();
      setUserSite(gpsRes.site);
      setGeoSource('gps');
      setGeoAccuracyM(gpsRes.accuracyMeters ?? null);
      if (activateUserSite) setSiteId('user_location');
      setGeoDetecting(false);
      return;
    } catch {
      const netRes = await detectNetworkLocation();
      if (netRes) {
        setUserSite(netRes.site);
        setGeoSource('network');
        setGeoAccuracyM(null);
        if (activateUserSite) setSiteId('user_location');
        setGeoMessage('GPS indisponível ou negado; usando localização aproximada pela rede.');
      } else {
        setGeoSource('timezone');
        setGeoAccuracyM(null);
        setGeoMessage('Usando localização estimada pelo fuso horário do dispositivo.');
      }
      setGeoDetecting(false);
    }
  }, []);

  useEffect(() => {
    void detectRealLocation(false);
  }, [detectRealLocation]);

  const [realNowMs, setRealNowMs] = useState<number>(() => Date.now());
  const [timeOffsetHours, setTimeOffsetHours] = useState<number>(0);
  const [ignoreDaylight, setIgnoreDaylight] = useState<boolean>(true);

  useEffect(() => {
    const id = window.setInterval(() => {
      setRealNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const simTimeMs = realNowMs + timeOffsetHours * 3600000;
  const simDate = useMemo(() => new Date(simTimeMs), [simTimeMs]);
  const lstHours = useMemo(
    () => getLSTHours(simDate, activeSite.lon),
    [simDate, activeSite.lon]
  );

  const solarSystemObjects = useMemo(
    () => computeSolarSystemObjects(simDate),
    [simDate]
  );
  const allCatalogObjects = useMemo(
    () => [...solarSystemObjects, ...DEEP_SKY_AND_FEATURED_STARS],
    [solarSystemObjects]
  );

  const sunHor = useMemo(() => {
    const sunEq = getSunEquatorial(simDate);
    return eqToHor(sunEq.raHours, sunEq.decDeg, activeSite.lat, lstHours);
  }, [simDate, activeSite.lat, lstHours]);

  const initialMount = useMemo(() => {
    const nowLst = getLSTHours(new Date(), activeSite.lon);
    let best = DEEP_SKY_AND_FEATURED_STARS[0];
    let bestAlt = -90;
    for (const o of DEEP_SKY_AND_FEATURED_STARS) {
      const h = eqToHor(o.raHours, o.decDeg, activeSite.lat, nowLst);
      if (h.altDeg > bestAlt) {
        bestAlt = h.altDeg;
        best = o;
      }
    }
    return best;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [mountRaHours, setMountRaHours] = useState<number>(initialMount.raHours);
  const [mountDecDeg, setMountDecDeg] = useState<number>(initialMount.decDeg);
  const [slewTarget, setSlewTarget] = useState<{
    raHours: number;
    decDeg: number;
  } | null>(null);
  const [selectedObject, setSelectedObject] = useState<CelestialObject | null>(
    initialMount
  );
  const [trackingEnabled, setTrackingEnabled] = useState<boolean>(true);
  const [quickSearch, setQuickSearch] = useState<string>('');

  const [presetId, setPresetId] = useState<OpticalPresetId>('newtonian_200');
  const [filterId, setFilterId] = useState<OpticalFilterId>('visible');
  const [zoomFactor, setZoomFactor] = useState<number>(1.0);
  const [focusMm, setFocusMm] = useState<number>(0.0);
  const [exposureSec, setExposureSec] = useState<number>(4.0);
  const [stackFrames, setStackFrames] = useState<number>(4);
  const [seeingArcsec, setSeeingArcsec] = useState<number>(1.4);

  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showConstellations, setShowConstellations] = useState<boolean>(true);
  const [showReticle, setShowReticle] = useState<boolean>(true);
  const [showBahtinov, setShowBahtinov] = useState<boolean>(false);
  const [showLabels, setShowLabels] = useState<boolean>(true);

  // Night vision: astronomers use red light so their eyes stay dark-adapted.
  const [nightMode, setNightMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('hadron_night_mode') === '1';
    } catch {
      return false;
    }
  });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showShortcuts, setShowShortcuts] = useState<boolean>(false);
  const [showAstrometry, setShowAstrometry] = useState<boolean>(false);
  const ocularRef = useRef<HTMLDivElement>(null);

  const [capturedFrames, setCapturedFrames] = useState<CapturedFrame[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_FRAMES_KEY);
      return raw ? (JSON.parse(raw) as CapturedFrame[]) : [];
    } catch {
      return [];
    }
  });
  const [captureNotice, setCaptureNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FRAMES_KEY, JSON.stringify(capturedFrames));
    } catch {
      // ignore quota limits
    }
  }, [capturedFrames]);

  const activePreset = useMemo(
    () => OPTICAL_PRESETS.find((p) => p.id === presetId) || OPTICAL_PRESETS[2],
    [presetId]
  );
  const activeFilter = useMemo(
    () => OPTICAL_FILTERS.find((f) => f.id === filterId) || OPTICAL_FILTERS[0],
    [filterId]
  );

  useEffect(() => {
    if (!slewTarget) return;
    let rafId = 0;

    const step = () => {
      let reached = false;
      setMountRaHours((prevRa) => {
        let diffRa = slewTarget.raHours - prevRa;
        if (diffRa > 12) diffRa -= 24;
        if (diffRa < -12) diffRa += 24;
        if (Math.abs(diffRa) < 0.002) {
          reached = true;
          return slewTarget.raHours;
        }
        return normalizeHours(prevRa + diffRa * 0.14);
      });

      setMountDecDeg((prevDec) => {
        const diffDec = slewTarget.decDeg - prevDec;
        if (Math.abs(diffDec) < 0.02 && reached) {
          return slewTarget.decDeg;
        }
        if (Math.abs(diffDec) >= 0.02) {
          reached = false;
        }
        return clampDec(prevDec + diffDec * 0.14);
      });

      if (reached) {
        setSlewTarget(null);
      } else {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [slewTarget]);

  useEffect(() => {
    if (trackingEnabled || slewTarget) return;
    const interval = window.setInterval(() => {
      setMountRaHours((prev) => normalizeHours(prev + (1 / 3600) * 0.4));
    }, 100);
    return () => window.clearInterval(interval);
  }, [trackingEnabled, slewTarget]);

  const handleSlewToObject = useCallback((obj: CelestialObject) => {
    setSelectedObject(obj);
    setSlewTarget({ raHours: obj.raHours, decDeg: obj.decDeg });
    setActiveView('telescope');
  }, []);

  const handlePanMount = useCallback((newRa: number, newDec: number) => {
    setSlewTarget(null);
    setMountRaHours(newRa);
    setMountDecDeg(newDec);
  }, []);

  const nudgeMount = (dRaDeg: number, dDecDeg: number) => {
    setSlewTarget(null);
    const cosDec = Math.max(0.2, Math.cos((mountDecDeg * Math.PI) / 180));
    setMountRaHours((prev) => normalizeHours(prev + (dRaDeg / cosDec) / 15));
    setMountDecDeg((prev) => clampDec(prev + dDecDeg));
  };

  const handleCaptureFrame = () => {
    if (activeView !== 'telescope') {
      setActiveView('telescope');
      return;
    }
    const dataUrl = viewportRef.current?.captureFrame();
    if (!dataUrl) return;

    const fwhm = Number((seeingArcsec + Math.abs(focusMm) * 1.45).toFixed(2));
    const targetTitle = selectedObject
      ? selectedObject.name
      : `Campo RA ${formatRA(mountRaHours).slice(0, 5)}`;
    const targetDesig = selectedObject
      ? selectedObject.designation
      : formatDec(mountDecDeg);

    const newFrame: CapturedFrame = {
      id: `frame_${Date.now()}`,
      objectName: targetTitle,
      designation: targetDesig,
      capturedAtIso: new Date().toISOString(),
      siteName: activeSite.name,
      presetName: activePreset.name,
      filterName: activeFilter.name,
      raHours: mountRaHours,
      decDeg: mountDecDeg,
      exposureSec,
      stackFrames,
      fwhmArcsec: fwhm,
      imageDataUrl: dataUrl,
      notes: selectedObject?.notes || '',
    };

    setCapturedFrames((prev) => [newFrame, ...prev]);
    setCaptureNotice(`Frame de ${targetTitle} salvo no Diário`);
    window.setTimeout(() => setCaptureNotice(null), 3200);
  };

  const mountHor = useMemo(
    () => eqToHor(mountRaHours, mountDecDeg, activeSite.lat, lstHours),
    [mountRaHours, mountDecDeg, activeSite.lat, lstHours]
  );

  const quickTargets = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    return allCatalogObjects
      .map((obj) => ({
        obj,
        altDeg: eqToHor(obj.raHours, obj.decDeg, activeSite.lat, lstHours).altDeg,
      }))
      .filter((item) => {
        if (!q) return true;
        return (
          item.obj.name.toLowerCase().includes(q) ||
          item.obj.designation.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aVis = a.altDeg > 0 ? 1 : 0;
        const bVis = b.altDeg > 0 ? 1 : 0;
        if (aVis !== bVis) return bVis - aVis;
        return b.altDeg - a.altDeg;
      });
  }, [allCatalogObjects, activeSite.lat, lstHours, quickSearch]);

  // Base magnification of the optical tube (e.g. "67× · Céu Profundo" → 67).
  const baseMagnification = Number.parseFloat(activePreset.magnificationLabel) || 1;
  const effectiveFov = activePreset.fovDeg / zoomFactor;
  // Each arrow press moves about 1/6 of the visible field, at any magnification.
  const nudgeStepDeg = Math.max(0.005, effectiveFov / 6);
  const activeEyepieceIdx = EYEPIECE_ZOOMS.findIndex((z) => Math.abs(z - zoomFactor) < 0.01);

  useEffect(() => {
    try {
      localStorage.setItem('hadron_night_mode', nightMode ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  }, [nightMode]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(document.fullscreenElement === ocularRef.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const node = ocularRef.current;
    if (!node) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (node.requestFullscreen) {
      void node.requestFullscreen().catch(() => undefined);
    }
  }, []);

  const captureRef = useRef<() => void>(() => undefined);
  const nudgeRef = useRef<(dRa: number, dDec: number) => void>(() => undefined);
  const nudgeStepRef = useRef<number>(0.2);

  // Keyboard control of the telescope.
  useEffect(() => {
    if (activeView !== 'telescope') return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const step = nudgeStepRef.current;
      let handled = true;
      switch (e.key) {
        case 'ArrowUp': nudgeRef.current(0, step); break;
        case 'ArrowDown': nudgeRef.current(0, -step); break;
        case 'ArrowLeft': nudgeRef.current(step, 0); break;
        case 'ArrowRight': nudgeRef.current(-step, 0); break;
        case '+': case '=':
          setZoomFactor((z) => Math.min(8, Number((z * 1.25).toFixed(2)))); break;
        case '-': case '_':
          setZoomFactor((z) => Math.max(0.4, Number((z / 1.25).toFixed(2)))); break;
        case '0': setZoomFactor(1); break;
        case '1': case '2': case '3': case '4':
          setZoomFactor(EYEPIECE_ZOOMS[Number(e.key) - 1]); break;
        case 'c': case 'C': captureRef.current(); break;
        case 'f': case 'F': toggleFullscreen(); break;
        case 'n': case 'N': setNightMode((v) => !v); break;
        case 'g': case 'G': setShowGrid((v) => !v); break;
        case 'l': case 'L': setShowLabels((v) => !v); break;
        case 'k': case 'K': setShowConstellations((v) => !v); break;
        case 't': case 'T': setTrackingEnabled((v) => !v); break;
        case '?': setShowShortcuts((v) => !v); break;
        case 'Escape':
          if (showShortcuts) setShowShortcuts(false);
          else setSelectedObject(null);
          break;
        default: handled = false;
      }
      if (handled) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [activeView, toggleFullscreen, showShortcuts]);
  const fwhmArcsec = Number((seeingArcsec + Math.abs(focusMm) * 1.45).toFixed(2));

  captureRef.current = handleCaptureFrame;
  nudgeRef.current = nudgeMount;
  nudgeStepRef.current = nudgeStepDeg;

  return (
    <div className={`telescope-lab-root${nightMode ? ' night-vision' : ''} h-full min-h-[600px] flex flex-col bg-[#050505] text-slate-100`}>
      {/* Sub-header for Telescope Observatory Modes */}
      <header className="flex items-center justify-between gap-8 px-6 py-2.5 border-b border-slate-800 bg-[#0A0A0A] shrink-0">
        <button
          type="button"
          onClick={() => setActiveView('telescope')}
          className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0 text-left cursor-pointer"
        >
          <span className="text-[17px] font-semibold tracking-tight">Telescópio</span>
          <span className="hidden lg:inline text-xs font-normal text-slate-500">Céu real · DSS2</span>
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          <button
            type="button"
            onClick={() => setActiveView('telescope')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'telescope'
                ? 'text-cyan-400 border-cyan-400'
                : 'text-slate-400 border-transparent hover:text-slate-100'
            }`}
          >
            Telescópio
          </button>
          <button
            type="button"
            onClick={() => setActiveView('map')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'map'
                ? 'text-cyan-400 border-cyan-400'
                : 'text-slate-400 border-transparent hover:text-slate-100'
            }`}
          >
            Mapa e Calendário
          </button>
          <button
            type="button"
            onClick={() => setActiveView('catalog')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'catalog'
                ? 'text-cyan-400 border-cyan-400'
                : 'text-slate-400 border-transparent hover:text-slate-100'
            }`}
          >
            Catálogo
          </button>
          <button
            type="button"
            onClick={() => setActiveView('gallery')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'gallery'
                ? 'text-cyan-400 border-cyan-400'
                : 'text-slate-400 border-transparent hover:text-slate-100'
            }`}
          >
            Diário ({capturedFrames.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView('site')}
            className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'site'
                ? 'text-cyan-400 border-cyan-400'
                : 'text-slate-400 border-transparent hover:text-slate-100'
            }`}
          >
            Local e Tempo
          </button>
        </nav>

        <div className="shrink-0 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setNightMode((v) => !v)}
            title="Modo noturno (luz vermelha) — tecla N"
            aria-label="Modo noturno (luz vermelha)"
            aria-pressed={nightMode}
            className={`tele-tool-btn${nightMode ? ' is-on' : ''}`}
          >
            <Moon className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowShortcuts((v) => !v)}
            title="Atalhos de teclado — tecla ?"
            aria-label="Atalhos de teclado"
            className={`tele-tool-btn hidden md:inline-flex${showShortcuts ? ' is-on' : ''}`}
          >
            <Keyboard className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowAstrometry(true)}
            title="Montar pacote de imagens do Pan-STARRS e abrir no Astrometry da LIASTRA"
            className="tele-astro-btn"
          >
            <span className="tele-astro-dot" aria-hidden="true" />
            <span className="hidden sm:inline">Astrometry</span>
            <span className="sm:hidden">Astro</span>
          </button>
          <button
            type="button"
            onClick={handleCaptureFrame}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{activeView === 'telescope' ? 'Capturar Frame' : 'Abrir Ocular'}</span>
          </button>
        </div>
      </header>

      <div className="flex md:hidden items-center justify-around border-b border-slate-800 bg-[#0A0A0A] px-2 py-1.5 text-xs shrink-0">
        <button
          type="button"
          onClick={() => setActiveView('telescope')}
          className={`px-2 py-1 whitespace-nowrap ${activeView === 'telescope' ? 'text-cyan-400 font-semibold' : 'text-slate-400'}`}
        >
          Telescópio
        </button>
        <button
          type="button"
          onClick={() => setActiveView('map')}
          className={`px-2 py-1 whitespace-nowrap ${activeView === 'map' ? 'text-cyan-400 font-semibold' : 'text-slate-400'}`}
        >
          Mapa
        </button>
        <button
          type="button"
          onClick={() => setActiveView('catalog')}
          className={`px-2 py-1 whitespace-nowrap ${activeView === 'catalog' ? 'text-cyan-400 font-semibold' : 'text-slate-400'}`}
        >
          Catálogo
        </button>
        <button
          type="button"
          onClick={() => setActiveView('gallery')}
          className={`px-2 py-1 whitespace-nowrap ${activeView === 'gallery' ? 'text-cyan-400 font-semibold' : 'text-slate-400'}`}
        >
          Diário ({capturedFrames.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveView('site')}
          className={`px-2 py-1 whitespace-nowrap ${activeView === 'site' ? 'text-cyan-400 font-semibold' : 'text-slate-400'}`}
        >
          Local
        </button>
      </div>

      {/* Top Telemetry Ribbon */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-6 py-2 border-b border-slate-800 bg-[#0D0D0D] text-xs font-mono shrink-0">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <div>
            <span className="text-slate-500 mr-1.5">RA</span>
            <span className="text-slate-100">{formatRA(mountRaHours)}</span>
          </div>
          <div>
            <span className="text-slate-500 mr-1.5">DEC</span>
            <span className="text-slate-100">{formatDec(mountDecDeg)}</span>
          </div>
          <div>
            <span className="text-slate-500 mr-1.5">ALT / AZ</span>
            <span className={mountHor.altDeg >= 0 ? 'text-cyan-400' : 'text-rose-400'}>
              {mountHor.altDeg.toFixed(1)}°
            </span>
            <span className="text-slate-400 ml-1.5">
              {mountHor.azDeg.toFixed(1)}° ({azimuthCompassLabel(mountHor.azDeg)})
            </span>
          </div>
          <div>
            <span className="text-slate-500 mr-1.5">TSL</span>
            <span className="text-slate-200">{formatTimeHMS(lstHours)}</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {captureNotice && (
            <span className="text-emerald-400 font-sans font-medium">
              ● {captureNotice}
            </span>
          )}
          <button
            type="button"
            onClick={() => setActiveView('site')}
            className="hidden sm:inline-flex items-center gap-1.5 text-slate-300 hover:text-cyan-300 font-sans transition-colors cursor-pointer"
            title="Configurar localização real (GPS) e horário"
          >
            <MapPin className="w-3.5 h-3.5 text-cyan-400" />
            <span>{activeSite.name}</span>
            <span className="text-slate-600">·</span>
            <span className="font-mono text-slate-200">
              {simDate.toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTrackingEnabled((v) => !v)}
            className={`px-2.5 py-1 border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              trackingEnabled
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-400'
            }`}
          >
            {trackingEnabled ? '● Rastreamento Sideral' : '■ Rastreamento Parado'}
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      {activeView === 'telescope' && (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
          <aside className="w-full lg:w-[340px] border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#0A0A0A] flex flex-col shrink-0 max-h-[48vh] lg:max-h-none">
            <div className="grid grid-cols-2 border-b border-slate-800 p-1 bg-[#0B0B0B] shrink-0">
              <button
                type="button"
                onClick={() => setLeftTab('mount')}
                className={`py-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  leftTab === 'mount'
                    ? 'bg-slate-800 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Montagem e Alvos</span>
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('optics')}
                className={`py-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  leftTab === 'optics'
                    ? 'bg-slate-800 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Óptica e Sensor</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto obs-scroll p-4 space-y-5">
              {leftTab === 'mount' ? (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-slate-300">
                        Controle Manual da Montagem
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        passo {nudgeStepDeg < 0.1 ? `${(nudgeStepDeg * 60).toFixed(1)}′` : `${nudgeStepDeg.toFixed(2)}°`}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 max-w-[200px] mx-auto mb-3">
                      <div />
                      <button
                        type="button"
                        onClick={() => nudgeMount(0, nudgeStepDeg)}
                        className="py-2 bg-[#151515] hover:bg-slate-800 border border-slate-800 flex items-center justify-center text-slate-200 cursor-pointer"
                        title="Mover para Norte (+Dec)"
                        aria-label="Mover para Norte"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <div />

                      <button
                        type="button"
                        onClick={() => nudgeMount(nudgeStepDeg, 0)}
                        className="py-2 bg-[#151515] hover:bg-slate-800 border border-slate-800 flex items-center justify-center text-slate-200 cursor-pointer"
                        title="Mover para Leste (+RA)"
                        aria-label="Mover para Leste"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedObject) {
                            setSlewTarget({
                              raHours: selectedObject.raHours,
                              decDeg: selectedObject.decDeg,
                            });
                          }
                        }}
                        className="py-2 bg-[#151515] hover:bg-slate-800 border border-slate-800 text-[10px] font-mono text-amber-400 cursor-pointer"
                        title="Centralizar objeto selecionado"
                      >
                        CENTRAR
                      </button>
                      <button
                        type="button"
                        onClick={() => nudgeMount(-nudgeStepDeg, 0)}
                        className="py-2 bg-[#151515] hover:bg-slate-800 border border-slate-800 flex items-center justify-center text-slate-200 cursor-pointer"
                        title="Mover para Oeste (-RA)"
                        aria-label="Mover para Oeste"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>

                      <div />
                      <button
                        type="button"
                        onClick={() => nudgeMount(0, -nudgeStepDeg)}
                        className="py-2 bg-[#151515] hover:bg-slate-800 border border-slate-800 flex items-center justify-center text-slate-200 cursor-pointer"
                        title="Mover para Sul (-Dec)"
                        aria-label="Mover para Sul"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                      <div />
                    </div>

                    <div className="flex items-center justify-between mt-4 mb-2">
                      <span className="text-xs font-medium text-slate-300">Ocular · Aumento</span>
                      <span className="text-[11px] font-mono text-slate-500">
                        campo {effectiveFov < 1 ? `${(effectiveFov * 60).toFixed(1)}′` : `${effectiveFov.toFixed(2)}°`}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-1 bg-[#0b0b0b] p-1 border border-slate-800">
                      {EYEPIECE_ZOOMS.map((z, idx) => (
                        <button
                          key={z}
                          type="button"
                          onClick={() => setZoomFactor(z)}
                          title={`Aumento ${Math.round(baseMagnification * z)}× — tecla ${idx + 1}`}
                          aria-pressed={activeEyepieceIdx === idx}
                          className={`py-1.5 text-[11px] font-mono transition-colors cursor-pointer ${
                            activeEyepieceIdx === idx
                              ? 'bg-slate-800 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {Math.round(baseMagnification * z)}×
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-800">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-slate-300">
                        Alvos Rápidos (GoTo)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {quickTargets.filter((t) => t.altDeg > 0).length} visíveis
                      </span>
                    </div>

                    <div className="relative mb-2.5">
                      <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={quickSearch}
                        onChange={(e) => setQuickSearch(e.target.value)}
                        placeholder="Filtrar planeta, Messier, estrela..."
                        className="w-full bg-[#050505] border border-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
                      />
                    </div>

                    <div className="space-y-1">
                      {quickTargets.map(({ obj, altDeg }) => {
                        const isSel = selectedObject?.id === obj.id;
                        return (
                          <button
                            key={obj.id}
                            type="button"
                            onClick={() => handleSlewToObject(obj)}
                            className={`w-full text-left px-3 py-2 border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                              isSel
                                ? 'bg-slate-800/80 border-cyan-500/50'
                                : 'bg-[#0B0B0B] border-slate-800/80 hover:border-slate-700 hover:bg-slate-800/40'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-slate-100 truncate">
                                {obj.name}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate">
                                {obj.designation} · mag {obj.magnitude.toFixed(1)}
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-mono shrink-0 ${
                                altDeg > 15
                                  ? 'text-emerald-400'
                                  : altDeg > 0
                                    ? 'text-amber-400'
                                    : 'text-slate-500'
                              }`}
                            >
                              {altDeg.toFixed(0)}°
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-2">
                      Tubo Óptico e Ocular
                    </label>
                    <div className="space-y-1.5">
                      {OPTICAL_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setPresetId(p.id);
                            setZoomFactor(1.0);
                          }}
                          className={`w-full text-left px-3 py-2 border transition-colors cursor-pointer ${
                            presetId === p.id
                              ? 'bg-slate-800/80 border-cyan-500/50'
                              : 'bg-[#0B0B0B] border-slate-800/80 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-100 truncate">
                              {p.name}
                            </span>
                            <span className="text-[11px] font-mono text-cyan-400 shrink-0">
                              {p.fovDeg}°
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {p.magnificationLabel}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-800">
                    <label className="block text-xs font-medium text-slate-300 mb-2">
                      Roda de Filtros Espectrais
                    </label>
                    <select
                      value={filterId}
                      onChange={(e) => setFilterId(e.target.value as OpticalFilterId)}
                      className="w-full bg-[#050505] border border-slate-800 px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
                    >
                      {OPTICAL_FILTERS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name} ({f.wavelengthLabel})
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                      {activeFilter.description}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                        <Focus className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Focalizador Micrométrico</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setFocusMm(0)}
                        className="text-[11px] text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Autofoco</span>
                      </button>
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] font-mono text-slate-400 mb-1">
                        <span>Desvio: {focusMm >= 0 ? '+' : ''}{focusMm.toFixed(2)} mm</span>
                        <span className={Math.abs(focusMm) < 0.35 ? 'text-emerald-400' : 'text-amber-400'}>
                          FWHM {fwhmArcsec.toFixed(2)}&Prime;
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-4}
                        max={4}
                        step={0.1}
                        value={focusMm}
                        onChange={(e) => setFocusMm(parseFloat(e.target.value))}
                        className="w-full obs-slider"
                      />
                    </div>

                    <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                      <span>Máscara de Bahtinov (auxiliar de foco)</span>
                      <input
                        type="checkbox"
                        checked={showBahtinov}
                        onChange={(e) => setShowBahtinov(e.target.checked)}
                        className="accent-cyan-500"
                      />
                    </label>
                  </div>

                  <div className="pt-4 border-t border-slate-800 space-y-3">
                    <div>
                      <div className="flex justify-between text-[11px] font-mono text-slate-400 mb-1">
                        <span className="font-sans text-slate-300">Exposição do Sensor</span>
                        <span className="text-cyan-400">{exposureSec.toFixed(1)} s</span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={30}
                        step={0.2}
                        value={exposureSec}
                        onChange={(e) => setExposureSec(parseFloat(e.target.value))}
                        className="w-full obs-slider"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] font-mono text-slate-400 mb-1">
                        <span className="font-sans text-slate-300">Empilhamento Ao Vivo</span>
                        <span className="text-cyan-400">{stackFrames} frames</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={16}
                        step={1}
                        value={stackFrames}
                        onChange={(e) => setStackFrames(parseInt(e.target.value, 10))}
                        className="w-full obs-slider"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] font-mono text-slate-400 mb-1">
                        <span className="font-sans text-slate-300">Turbulência (Seeing)</span>
                        <span className="text-slate-200">{seeingArcsec.toFixed(1)}&Prime;</span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={3.5}
                        step={0.1}
                        value={seeingArcsec}
                        onChange={(e) => setSeeingArcsec(parseFloat(e.target.value))}
                        className="w-full obs-slider"
                      />
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-800 space-y-2 text-xs text-slate-300">
                    <div className="font-medium text-slate-300 mb-1 flex items-center gap-1.5">
                      <Eye className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Guias e Camadas</span>
                    </div>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Grade Equatorial (RA / Dec)</span>
                      <input
                        type="checkbox"
                        checked={showGrid}
                        onChange={(e) => setShowGrid(e.target.checked)}
                        className="accent-cyan-500"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Linhas de Constelações</span>
                      <input
                        type="checkbox"
                        checked={showConstellations}
                        onChange={(e) => setShowConstellations(e.target.checked)}
                        className="accent-cyan-500"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Retículo Óptico Central</span>
                      <input
                        type="checkbox"
                        checked={showReticle}
                        onChange={(e) => setShowReticle(e.target.checked)}
                        className="accent-cyan-500"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Rótulos de Estrelas e Planetas</span>
                      <input
                        type="checkbox"
                        checked={showLabels}
                        onChange={(e) => setShowLabels(e.target.checked)}
                        className="accent-cyan-500"
                      />
                    </label>
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Simular Céu Escuro (ignorar dia)</span>
                      <input
                        type="checkbox"
                        checked={ignoreDaylight}
                        onChange={(e) => setIgnoreDaylight(e.target.checked)}
                        className="accent-amber-500"
                      />
                    </label>
                  </div>
                </>
              )}
            </div>
          </aside>

          <main className="flex-1 flex flex-col min-w-0 min-h-0">
            <div ref={ocularRef} className="tele-ocular relative flex-1 flex min-h-0">
              <button
                type="button"
                onClick={toggleFullscreen}
                title={isFullscreen ? 'Sair da tela cheia — tecla F' : 'Tela cheia — tecla F'}
                aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
                className="tele-fs-btn"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              {showAstrometry && (
                <AstrometryPanel
                  raHours={mountRaHours}
                  decDeg={mountDecDeg}
                  target={selectedObject ? selectedObject.name : `Campo RA ${formatRA(mountRaHours).slice(0, 8)} Dec ${formatDec(mountDecDeg).slice(0, 7)}`}
                  onClose={() => setShowAstrometry(false)}
                />
              )}
              {showShortcuts && (
                <div className="tele-shortcuts" role="dialog" aria-label="Atalhos de teclado">
                  <div className="tele-shortcuts-head">
                    <span>Atalhos de teclado</span>
                    <button type="button" onClick={() => setShowShortcuts(false)} aria-label="Fechar">✕</button>
                  </div>
                  <dl>
                    <dt><kbd>←</kbd><kbd>↑</kbd><kbd>→</kbd><kbd>↓</kbd></dt><dd>Mover o telescópio</dd>
                    <dt><kbd>1</kbd>–<kbd>4</kbd></dt><dd>Trocar ocular (aumento)</dd>
                    <dt><kbd>+</kbd><kbd>−</kbd><kbd>0</kbd></dt><dd>Zoom / zoom original</dd>
                    <dt><kbd>C</kbd></dt><dd>Capturar frame</dd>
                    <dt><kbd>F</kbd></dt><dd>Tela cheia</dd>
                    <dt><kbd>N</kbd></dt><dd>Modo noturno</dd>
                    <dt><kbd>G</kbd></dt><dd>Grade de coordenadas</dd>
                    <dt><kbd>K</kbd></dt><dd>Constelações</dd>
                    <dt><kbd>L</kbd></dt><dd>Nomes dos objetos</dd>
                    <dt><kbd>T</kbd></dt><dd>Rastreamento sideral</dd>
                    <dt><kbd>Esc</kbd></dt><dd>Fechar ficha do objeto</dd>
                  </dl>
                </div>
              )}

              <TelescopeViewport
                ref={viewportRef}
                centerRaHours={mountRaHours}
                centerDecDeg={mountDecDeg}
                onPanMount={handlePanMount}
                zoomFactor={zoomFactor}
                onZoomChange={setZoomFactor}
                preset={activePreset}
                filter={filterId}
                site={activeSite}
                lstHours={lstHours}
                simTimeMs={simTimeMs}
                sunAltDeg={sunHor.altDeg}
                ignoreDaylight={ignoreDaylight}
                focusMm={focusMm}
                exposureSec={exposureSec}
                stackFrames={stackFrames}
                seeingArcsec={seeingArcsec}
                showGrid={showGrid}
                showConstellations={showConstellations}
                showReticle={showReticle}
                showBahtinov={showBahtinov}
                showLabels={showLabels}
                catalogObjects={allCatalogObjects}
                selectedObject={selectedObject}
                onSelectObject={setSelectedObject}
                isSlewing={Boolean(slewTarget)}
              />

              {selectedObject && (
                <div className="hidden sm:block absolute bottom-3 right-3 w-[320px] bg-[#0A0A0A]/95 border border-slate-800 p-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-sm font-semibold text-slate-100 truncate">
                        {selectedObject.name}
                      </h2>
                      <div className="text-[11px] font-mono text-amber-400 mt-0.5">
                        {selectedObject.designation} · {selectedObject.spectralOrType}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedObject(null)}
                      className="text-slate-500 hover:text-slate-200 px-1.5 py-0.5 cursor-pointer"
                      aria-label="Fechar ficha do objeto"
                    >
                      ✕
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-300 mt-2 leading-relaxed">
                    {selectedObject.notes}
                  </p>

                  <div className="grid grid-cols-[auto_auto_1fr] gap-x-4 gap-y-2 mt-3 pt-2.5 border-t border-slate-800 font-mono text-[11px]">
                    <div>
                      <span className="text-slate-500 block">Magnitude</span>
                      <span className="text-slate-100">{selectedObject.magnitude.toFixed(1)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Diâmetro</span>
                      <span className="text-slate-100">{selectedObject.sizeArcmin.toFixed(1)}&prime;</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Distância</span>
                      <span className="text-slate-100 block break-words">{selectedObject.distanceLabel}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => setSlewTarget({ raHours: selectedObject.raHours, decDeg: selectedObject.decDeg })}
                      className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 font-medium transition-colors cursor-pointer"
                    >
                      Centralizar
                    </button>
                    {selectedObject.category === 'planet' && (
                      <button
                        type="button"
                        onClick={() => {
                          setPresetId('sct_280');
                          setZoomFactor(6.0);
                          setSlewTarget({ raHours: selectedObject.raHours, decDeg: selectedObject.decDeg });
                        }}
                        className="flex-1 py-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 font-medium transition-colors cursor-pointer"
                      >
                        Zoom Planetário
                      </button>
                    )}
                    {selectedObject.bestFilter !== filterId && (
                      <button
                        type="button"
                        onClick={() => setFilterId(selectedObject.bestFilter)}
                        className="flex-1 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-medium transition-colors cursor-pointer"
                      >
                        Filtro Ideal
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <TelemetryCharts
              centerRaHours={mountRaHours}
              centerDecDeg={mountDecDeg}
              selectedObject={selectedObject}
              site={activeSite}
              simTimeMs={simTimeMs}
              focusMm={focusMm}
              seeingArcsec={seeingArcsec}
              exposureSec={exposureSec}
              stackFrames={stackFrames}
              filter={filterId}
            />
          </main>
        </div>
      )}

      {activeView === 'map' && (
        <SkyMapCalendarView
          site={activeSite}
          simDate={simDate}
          lstHours={lstHours}
          mountRaHours={mountRaHours}
          mountDecDeg={mountDecDeg}
          catalogObjects={allCatalogObjects}
          onSlewToCoords={(ra, dec, matchedObj) => {
            setSelectedObject(matchedObj || null);
            setSlewTarget({ raHours: ra, decDeg: dec });
            setActiveView('telescope');
          }}
          onSimulateDate={(targetDate) => {
            const diffHours = (targetDate.getTime() - realNowMs) / 3600000;
            setTimeOffsetHours(Number(diffHours.toFixed(2)));
          }}
          onResetTimeToNow={() => setTimeOffsetHours(0)}
        />
      )}

      {activeView === 'catalog' && (
        <CatalogView
          objects={allCatalogObjects}
          site={activeSite}
          lstHours={lstHours}
          onSlewToObject={handleSlewToObject}
        />
      )}

      {activeView === 'gallery' && (
        <CaptureGalleryView
          frames={capturedFrames}
          onDeleteFrame={(id) =>
            setCapturedFrames((prev) => prev.filter((f) => f.id !== id))
          }
          onPointToFrame={(ra, dec) => {
            setSelectedObject(null);
            setSlewTarget({ raHours: ra, decDeg: dec });
            setActiveView('telescope');
          }}
        />
      )}

      {activeView === 'site' && (
        <div className="flex-1 overflow-y-auto obs-scroll p-6 bg-[#050505]">
          <div className="max-w-[1360px] mx-auto space-y-6">
            <div className="border-b border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">
                  Localização Real e Tempo Astronômico
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Veja o Mapa do Céu acima de você atualizar ao vivo conforme sua posição GPS, mapa mundial e horário.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void detectRealLocation(true)}
                disabled={geoDetecting}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{geoDetecting ? 'Detectando GPS...' : 'Usar Minha Localização (GPS)'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
              <div className="xl:col-span-5 xl:sticky xl:top-0">
                <SkyDomeMap
                  site={activeSite}
                  simDate={simDate}
                  lstHours={lstHours}
                  mountRaHours={mountRaHours}
                  mountDecDeg={mountDecDeg}
                  catalogObjects={allCatalogObjects}
                  onSlewToCoords={(ra, dec, matchedObj) => {
                    setSelectedObject(matchedObj || null);
                    setSlewTarget({ raHours: ra, decDeg: dec });
                    setActiveView('telescope');
                  }}
                  title="Mapa do Céu ao Vivo (Estilo Stellarium)"
                  minHeightPx={390}
                />
              </div>

              <div className="xl:col-span-7 space-y-5">
                <div
                  onClick={() => setSiteId('user_location')}
                  className={`p-5 border transition-colors cursor-pointer ${
                    siteId === 'user_location'
                      ? 'bg-[#141414] border-cyan-500/70'
                      : 'bg-[#0A0A0A] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-medium text-cyan-400">
                        {geoSource === 'gps'
                          ? '● GPS do Dispositivo Ativo'
                          : geoSource === 'network'
                            ? '▲ Localização Detectada pela Rede'
                            : '▲ Localização Estimada por Fuso Horário'}
                        {siteId === 'user_location' && (
                          <span className="text-slate-400 font-normal ml-2">· Selecionada no telescópio</span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-slate-100 mt-1">
                        {userSite.name}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">{userSite.region}</p>
                    </div>

                    <div className="grid grid-cols-3 gap-4 text-xs font-mono">
                      <div>
                        <span className="text-slate-500 block text-[11px]">Latitude</span>
                        <span className="text-slate-100">{userSite.lat.toFixed(4)}°</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[11px]">Longitude</span>
                        <span className="text-slate-100">{userSite.lon.toFixed(4)}°</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[11px]">Altitude / Precisão</span>
                        <span className="text-slate-100">
                          {userSite.elevationM} m{geoAccuracyM ? ` · ±${geoAccuracyM}m` : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  {geoMessage && (
                    <p className="text-[11px] text-amber-300 mt-3 pt-2.5 border-t border-slate-800/80">
                      {geoMessage}
                    </p>
                  )}
                </div>

                <div className="p-4 bg-[#0A0A0A] border border-slate-800 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="text-xs font-medium text-slate-200 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Relógio Local e Tempo Sideral</span>
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Fuso do dispositivo: {Intl.DateTimeFormat().resolvedOptions().timeZone} · Desloque horas para planejar a noite.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTimeOffsetHours(0)}
                      className="px-3 py-1.5 text-xs border border-slate-700 text-cyan-300 hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      Sincronizar Agora
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 font-mono text-xs">
                    <div className="p-2.5 bg-[#050505] border border-slate-800">
                      <span className="text-[10px] text-slate-500 block">Hora Local</span>
                      <span className="text-slate-100 text-sm font-semibold">
                        {simDate.toLocaleTimeString(localeTag())}
                      </span>
                    </div>
                    <div className="p-2.5 bg-[#050505] border border-slate-800">
                      <span className="text-[10px] text-slate-500 block">Tempo Sideral (TSL)</span>
                      <span className="text-cyan-400 text-sm font-semibold">
                        {formatTimeHMS(lstHours)}
                      </span>
                    </div>
                    <div className="p-2.5 bg-[#050505] border border-slate-800">
                      <span className="text-[10px] text-slate-500 block">Altura do Sol</span>
                      <span className={sunHor.altDeg < -6 ? 'text-emerald-400 text-sm font-semibold' : 'text-amber-400 text-sm font-semibold'}>
                        {sunHor.altDeg.toFixed(1)}°
                      </span>
                    </div>
                    <div className="p-2.5 bg-[#050505] border border-slate-800">
                      <span className="text-[10px] text-slate-500 block">Condição</span>
                      <span className="text-slate-200 text-sm font-sans font-medium">
                        {sunHor.altDeg > 0
                          ? 'Dia Solar'
                          : sunHor.altDeg > -12
                            ? 'Crepúsculo'
                            : 'Noite Astronômica'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs font-mono text-slate-300 mb-1.5">
                      <span>
                        Deslocamento: {timeOffsetHours >= 0 ? '+' : ''}{timeOffsetHours.toFixed(1)} h
                      </span>
                      <span className="text-amber-400">
                        {simDate.toLocaleDateString(localeTag())} · {simDate.toLocaleTimeString(localeTag())}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={timeOffsetHours}
                      onChange={(e) => setTimeOffsetHours(parseFloat(e.target.value))}
                      className="w-full obs-slider"
                    />
                  </div>

                  <label className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs text-slate-300 cursor-pointer">
                    <span>Modo Céu Escuro permanente (permite observar estrelas e nebulosas mesmo durante o dia)</span>
                    <input
                      type="checkbox"
                      checked={ignoreDaylight}
                      onChange={(e) => setIgnoreDaylight(e.target.checked)}
                      className="accent-amber-500"
                    />
                  </label>
                </div>

                <div>
                  <h3 className="text-xs font-medium text-slate-300 mb-3 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Ou Escolha Outro Observatório / Coordenadas Manuais</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {OBSERVATORY_SITES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSiteId(s.id)}
                        className={`text-left p-4 border transition-colors cursor-pointer ${
                          siteId === s.id
                            ? 'bg-slate-800/70 border-cyan-500/60'
                            : 'bg-[#0A0A0A] border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-100">{s.name}</span>
                          <span className="text-xs font-mono text-amber-400">
                            Bortle {s.bortle}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-1">{s.region}</div>
                        <div className="text-[11px] font-mono text-slate-400 mt-2">
                          Lat {s.lat.toFixed(4)}° · Lon {s.lon.toFixed(4)}° · {s.elevationM} m
                        </div>
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => setSiteId('custom')}
                      className={`text-left p-4 border transition-colors cursor-pointer ${
                        siteId === 'custom'
                          ? 'bg-slate-800/70 border-cyan-500/60'
                          : 'bg-[#0A0A0A] border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-100">
                          Coordenadas Manuais
                        </span>
                        <span className="text-xs font-mono text-cyan-400">
                          Bortle {customSite.bortle}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        Defina latitude, longitude e poluição luminosa abaixo
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-2">
                        Lat {customSite.lat.toFixed(2)}° · Lon {customSite.lon.toFixed(2)}°
                      </div>
                    </button>
                  </div>
                </div>

                {siteId === 'custom' && (
                  <div className="p-4 bg-[#0A0A0A] border border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Latitude (°)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={-90}
                        max={90}
                        value={customSite.lat}
                        onChange={(e) =>
                          setCustomSite((prev) => ({
                            ...prev,
                            lat: Math.max(-90, Math.min(90, parseFloat(e.target.value) || 0)),
                          }))
                        }
                        className="w-full bg-[#050505] border border-slate-800 px-3 py-1.5 text-xs font-mono text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Longitude (°)</label>
                      <input
                        type="number"
                        step="0.01"
                        min={-180}
                        max={180}
                        value={customSite.lon}
                        onChange={(e) =>
                          setCustomSite((prev) => ({
                            ...prev,
                            lon: Math.max(-180, Math.min(180, parseFloat(e.target.value) || 0)),
                          }))
                        }
                        className="w-full bg-[#050505] border border-slate-800 px-3 py-1.5 text-xs font-mono text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Escala Bortle (1–9)</label>
                      <input
                        type="number"
                        min={1}
                        max={9}
                        value={customSite.bortle}
                        onChange={(e) =>
                          setCustomSite((prev) => ({
                            ...prev,
                            bortle: Math.max(1, Math.min(9, parseInt(e.target.value, 10) || 4)),
                          }))
                        }
                        className="w-full bg-[#050505] border border-slate-800 px-3 py-1.5 text-xs font-mono text-slate-100"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
