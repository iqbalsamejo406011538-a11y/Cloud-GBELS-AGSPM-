import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMap,
  useMapsLibrary
} from '@vis.gl/react-google-maps';
import { QRCodeSVG } from 'qrcode.react';
import {
  MapPin,
  Search,
  LocateFixed,
  Navigation,
  Layers,
  Plus,
  Minus,
  ExternalLink,
  Share2,
  Copy,
  Check,
  QrCode,
  X,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Loader2,
  AlertCircle
} from 'lucide-react';

interface SchoolMapPickerProps {
  initialLat?: number;
  initialLng?: number;
  onLocationSelect?: (lat: number, lng: number) => void;
  apiKey?: string;
  height?: string;
  readOnly?: boolean;
  schoolName?: string;
  schoolAddress?: string;
  semisCode?: string;
  radiusFeet?: number;
  devicePosition?: { lat: number; lng: number; accuracyMeters?: number | null } | null;
  autoTrackDevice?: boolean;
}

type GoogleMapLayer = 'hybrid' | 'satellite' | 'roadmap' | 'terrain';

interface PlaceSuggestionItem {
  id: string;
  mainText: string;
  secondaryText: string;
  rawPrediction: any;
}

function dispatchQuotaExceeded(reason: unknown) {
  const msg = String((reason as any)?.message || reason || '');
  const status = (reason as any)?.status || (reason as any)?.code;
  if (
    status === 429 ||
    /OverQuotaMapError|QuotaExceeded|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT/i.test(msg)
  ) {
    window.dispatchEvent(
      new CustomEvent('gmp-quota-exceeded', { detail: { reason: msg } })
    );
  }
}

interface MapControlsProps {
  position: { lat: number; lng: number };
  devicePosition?: { lat: number; lng: number; accuracyMeters?: number | null } | null;
  radiusFeet: number;
  readOnly: boolean;
  mapType: GoogleMapLayer;
  setMapType: (t: GoogleMapLayer) => void;
  onNudge: (dLat: number, dLng: number) => void;
  onLocateGPS: () => void;
  isLocating: boolean;
}

const SchoolRadiusCircle: React.FC<{
  center: { lat: number; lng: number };
  radiusFeet: number;
}> = ({ center, radiusFeet }) => {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const circleRef = useRef<any>(null);

  useEffect(() => {
    if (!map || !mapsLib?.Circle) return;
    const radiusMeters = radiusFeet / 3.280839895;

    if (!circleRef.current) {
      circleRef.current = new mapsLib.Circle({
        map,
        center,
        radius: radiusMeters,
        strokeColor: '#059669',
        strokeOpacity: 0.95,
        strokeWeight: 2.5,
        fillColor: '#10b981',
        fillOpacity: 0.16,
        clickable: false
      });
    } else {
      circleRef.current.setCenter(center);
      circleRef.current.setRadius(radiusMeters);
      circleRef.current.setMap(map);
    }
  }, [map, mapsLib, center.lat, center.lng, radiusFeet]);

  useEffect(() => {
    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, []);

  return null;
};

const MapOverlayControls: React.FC<MapControlsProps> = ({
  position,
  devicePosition,
  radiusFeet,
  readOnly,
  mapType,
  setMapType,
  onNudge,
  onLocateGPS,
  isLocating
}) => {
  const map = useMap();

  // Pan camera smoothly when Saved School Pin moves from outside controls
  useEffect(() => {
    if (!map) return;
    map.panTo(position);
  }, [map, position.lat, position.lng]);

  const handleZoom = (delta: number) => {
    if (!map) return;
    const current = map.getZoom() ?? 16;
    map.setZoom(Math.max(3, Math.min(21, current + delta)));
  };

  const liveDistanceFeet = useMemo(() => {
    if (!devicePosition) return null;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(devicePosition.lat - position.lat);
    const dLng = toRad(devicePosition.lng - position.lng);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(position.lat)) * Math.cos(toRad(devicePosition.lat)) * Math.sin(dLng / 2) ** 2;
    const distM = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(distM * 3.280839895);
  }, [devicePosition, position.lat, position.lng]);

  return (
    <>
      {/* Top-left auto live GPS legend + instant camera focus buttons (never edits saved pin) */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1 bg-slate-900/90 text-white px-2 py-1 rounded-xl border border-white/15 shadow-lg backdrop-blur-md text-[10px] font-bold">
        <button
          type="button"
          onClick={() => map?.panTo(position)}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg hover:bg-white/10 cursor-pointer"
          title="Center map on Saved School Pin"
        >
          <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
          <span>School ({radiusFeet}ft)</span>
        </button>
        <span className="text-white/25">|</span>
        {devicePosition ? (
          <button
            type="button"
            onClick={() => map?.panTo({ lat: devicePosition.lat, lng: devicePosition.lng })}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-blue-600/40 hover:bg-blue-600/70 text-blue-100 cursor-pointer"
            title="Pan map view to your live detected GPS spot"
          >
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse inline-block" />
            <span>
              Live: {liveDistanceFeet !== null ? `${liveDistanceFeet} ft` : 'GPS'}
            </span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-slate-300">
            <Loader2 size={10} className="animate-spin text-blue-400" />
            <span>Detecting Live GPS...</span>
          </span>
        )}
      </div>

      {/* Top-right layer switcher */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1 bg-slate-900/90 text-white p-1 rounded-xl border border-white/15 shadow-lg backdrop-blur-md">
        <Layers size={12} className="text-blue-400 ml-1.5 mr-0.5 hidden sm:block" />
        {(
          [
            { id: 'hybrid', label: 'Hybrid' },
            { id: 'satellite', label: 'Satellite' },
            { id: 'roadmap', label: 'Road' }
          ] as const
        ).map(layer => (
          <button
            key={layer.id}
            type="button"
            onClick={() => setMapType(layer.id)}
            className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
              mapType === layer.id
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            {layer.label}
          </button>
        ))}
      </div>

      {/* Bottom-left Locate GPS & Zoom */}
      <div className="absolute bottom-3 left-3 z-10 flex items-center gap-1.5">
        {!readOnly && (
          <button
            type="button"
            onClick={onLocateGPS}
            disabled={isLocating}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-bold shadow-lg border border-emerald-400/40 cursor-pointer"
            title="Copy current device spot into the School Pin coordinates"
          >
            {isLocating ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <LocateFixed size={13} />
            )}
            <span className="hidden sm:inline">
              {isLocating ? 'Reading Spot...' : 'Set Pin Here'}
            </span>
          </button>
        )}

        <div className="flex items-center bg-slate-900/90 text-white rounded-xl border border-white/15 shadow-lg overflow-hidden backdrop-blur-md">
          <button
            type="button"
            onClick={() => handleZoom(1)}
            className="p-2 hover:bg-white/10 transition-colors cursor-pointer"
            title="Zoom In"
          >
            <Plus size={13} />
          </button>
          <div className="w-px h-4 bg-white/15" />
          <button
            type="button"
            onClick={() => handleZoom(-1)}
            className="p-2 hover:bg-white/10 transition-colors cursor-pointer"
            title="Zoom Out"
          >
            <Minus size={13} />
          </button>
        </div>
      </div>

      {/* Bottom-right 10m D-Pad fine adjuster (edit mode only) */}
      {!readOnly && (
        <div
          className="absolute bottom-3 right-3 z-10 bg-slate-900/90 border border-white/15 rounded-xl p-1.5 shadow-lg backdrop-blur-md flex flex-col items-center gap-0.5 text-white"
          title="Fine-tune pin location (~10 meters per step)"
        >
          <button
            type="button"
            onClick={() => onNudge(0.0001, 0)}
            className="p-1 hover:bg-blue-600 rounded transition-colors cursor-pointer"
            title="Move North (~10m)"
          >
            <ArrowUp size={12} />
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onNudge(0, -0.0001)}
              className="p-1 hover:bg-blue-600 rounded transition-colors cursor-pointer"
              title="Move West (~10m)"
            >
              <ArrowLeft size={12} />
            </button>
            <span className="text-[8px] font-mono text-slate-300 px-0.5">10m</span>
            <button
              type="button"
              onClick={() => onNudge(0, 0.0001)}
              className="p-1 hover:bg-blue-600 rounded transition-colors cursor-pointer"
              title="Move East (~10m)"
            >
              <ArrowRight size={12} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNudge(-0.0001, 0)}
            className="p-1 hover:bg-blue-600 rounded transition-colors cursor-pointer"
            title="Move South (~10m)"
          >
            <ArrowDown size={12} />
          </button>
        </div>
      )}
    </>
  );
};

interface PlacesSearchBarProps {
  onSelectCoordinates: (lat: number, lng: number, label?: string) => void;
}

const PlacesSearchBar: React.FC<PlacesSearchBarProps> = ({ onSelectCoordinates }) => {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<PlaceSuggestionItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const sessionTokenRef = useRef<any>(null);
  const lastFetchedKeyRef = useRef<string>('');
  const searchWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (placesLib && !sessionTokenRef.current && placesLib.AutocompleteSessionToken) {
      sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
    }
  }, [placesLib]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Coordinate quick parser ("24.3948, 68.2231")
  const parseDirectCoordinates = (input: string): { lat: number; lng: number } | null => {
    const m = input
      .trim()
      .match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (!m) return null;
    const lat = parseFloat(m[1]);
    const lng = parseFloat(m[2]);
    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return null;
    }
    return { lat, lng };
  };

  useEffect(() => {
    const trimmed = query.trim();
    setSearchError(null);

    if (trimmed.length < 3) {
      setSuggestions([]);
      setDropdownOpen(false);
      lastFetchedKeyRef.current = '';
      return;
    }

    // Skip Places API when raw coordinates entered
    if (parseDirectCoordinates(trimmed)) {
      setSuggestions([]);
      setDropdownOpen(false);
      return;
    }

    if (!placesLib?.AutocompleteSuggestion) return;

    const timer = window.setTimeout(async () => {
      const fetchKey = `places:${trimmed.toLowerCase()}`;
      if (lastFetchedKeyRef.current === fetchKey) return;
      lastFetchedKeyRef.current = fetchKey;

      setIsSearching(true);
      try {
        if (!sessionTokenRef.current && placesLib.AutocompleteSessionToken) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: sessionTokenRef.current
        });
        const items: PlaceSuggestionItem[] = (res?.suggestions || [])
          .filter((s: any) => s?.placePrediction)
          .slice(0, 6)
          .map((s: any, idx: number) => ({
            id: s.placePrediction.placeId || `pred-${idx}`,
            mainText:
              s.placePrediction.mainText?.text ||
              s.placePrediction.text?.text ||
              'Place',
            secondaryText: s.placePrediction.secondaryText?.text || '',
            rawPrediction: s.placePrediction
          }));
        setSuggestions(items);
        setDropdownOpen(items.length > 0);
      } catch (err) {
        dispatchQuotaExceeded(err);
        setSearchError('Place search temporarily unavailable.');
        setSuggestions([]);
        setDropdownOpen(false);
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [query, placesLib]);

  const handlePickSuggestion = async (item: PlaceSuggestionItem) => {
    try {
      setIsSearching(true);
      const place = item.rawPrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location']
      });
      if (place?.location) {
        const lat =
          typeof place.location.lat === 'function'
            ? place.location.lat()
            : Number(place.location.lat);
        const lng =
          typeof place.location.lng === 'function'
            ? place.location.lng()
            : Number(place.location.lng);
        if (!isNaN(lat) && !isNaN(lng)) {
          onSelectCoordinates(lat, lng, item.mainText);
          setQuery(item.mainText);
          setDropdownOpen(false);
        }
      }
      if (placesLib?.AutocompleteSessionToken) {
        sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
      }
    } catch (err) {
      dispatchQuotaExceeded(err);
      setSearchError('Could not load coordinates for that place.');
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const coords = parseDirectCoordinates(query);
    if (coords) {
      onSelectCoordinates(coords.lat, coords.lng);
      setDropdownOpen(false);
      return;
    }
    if (suggestions.length > 0) {
      handlePickSuggestion(suggestions[0]);
    }
  };

  return (
    <div ref={searchWrapRef} className="relative">
      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search village, taluka, city, or enter lat, lng (e.g. 24.3948, 68.2231)..."
            className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs"
          />
          {isSearching && (
            <Loader2
              size={13}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-blue-600 animate-spin"
            />
          )}
        </div>
        <button
          type="submit"
          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs cursor-pointer shrink-0"
        >
          Go
        </button>
      </form>

      {searchError && (
        <p className="mt-1 text-[10.5px] text-amber-700 font-semibold flex items-center gap-1">
          <AlertCircle size={12} />
          {searchError}
        </p>
      )}

      {dropdownOpen && suggestions.length > 0 && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-30 overflow-hidden divide-y divide-slate-100">
          {suggestions.map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => handlePickSuggestion(item)}
              className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50 transition-colors flex items-start gap-2.5 cursor-pointer"
            >
              <MapPin size={14} className="text-rose-600 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900 truncate">
                  {item.mainText}
                </p>
                {item.secondaryText && (
                  <p className="text-[10.5px] text-slate-500 truncate">
                    {item.secondaryText}
                  </p>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const SchoolMapPicker: React.FC<SchoolMapPickerProps> = ({
  initialLat = 24.3948,
  initialLng = 68.2231,
  onLocationSelect,
  apiKey,
  height = '420px',
  readOnly = false,
  schoolName = 'School Location',
  schoolAddress = '',
  semisCode = '',
  radiusFeet = 100,
  devicePosition = null,
  autoTrackDevice = true
}) => {
  const radiusMeters = radiusFeet / 3.280839895;
  const effectiveKey = useMemo(
    () => apiKey || (import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY || '',
    [apiKey]
  );

  const safeInitialLat = Number.isFinite(Number(initialLat)) ? Number(initialLat) : 24.3948;
  const safeInitialLng = Number.isFinite(Number(initialLng)) ? Number(initialLng) : 68.2231;

  const [position, setPosition] = useState<{ lat: number; lng: number }>({
    lat: safeInitialLat,
    lng: safeInitialLng
  });
  const [autoDevicePos, setAutoDevicePos] = useState<{
    lat: number;
    lng: number;
    accuracyMeters?: number | null;
  } | null>(null);
  const [mapType, setMapType] = useState<GoogleMapLayer>('hybrid');
  const [infoOpen, setInfoOpen] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [showQrModal, setShowQrModal] = useState(false);

  // Automatic live device GPS watcher for map display (online & offline, never overwrites saved school pin)
  useEffect(() => {
    if (devicePosition || !autoTrackDevice) return;
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;

    try {
      const cachedRaw = window.localStorage.getItem('gbels_last_gps_fix_v1');
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
          setAutoDevicePos({
            lat: parsed.lat,
            lng: parsed.lng,
            accuracyMeters: typeof parsed.accuracyMeters === 'number' ? parsed.accuracyMeters : null
          });
        }
      }
    } catch {
      // Ignore cached GPS parse failure
    }

    const applyFix = (pos: GeolocationPosition) => {
      const acc = typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
        ? pos.coords.accuracy
        : null;
      setAutoDevicePos({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracyMeters: acc
      });
    };

    navigator.geolocation.getCurrentPosition(applyFix, () => {}, {
      enableHighAccuracy: false,
      maximumAge: 30000,
      timeout: 8000
    });
    navigator.geolocation.getCurrentPosition(applyFix, () => {}, {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 45000
    });
    const watchId = navigator.geolocation.watchPosition(applyFix, () => {}, {
      enableHighAccuracy: true,
      maximumAge: 8000,
      timeout: 60000
    });
    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [devicePosition, autoTrackDevice]);

  const effectiveDevicePosition = devicePosition || autoDevicePos;

  const liveDistanceInfo = useMemo(() => {
    if (!effectiveDevicePosition) return null;
    const toRad = (d: number) => (d * Math.PI) / 180;
    const dLatM = (effectiveDevicePosition.lat - position.lat) * 111320;
    const dLngM =
      (effectiveDevicePosition.lng - position.lng) *
      111320 *
      Math.cos(toRad(position.lat));
    const distMeters = Math.hypot(dLatM, dLngM);
    const distFeet = distMeters * 3.280839895;
    const norm = Math.max(0.001, distMeters);
    const scalePx = distFeet <= radiusFeet
      ? (distFeet / radiusFeet) * 50
      : Math.min(80, 56 + ((distFeet - radiusFeet) / Math.max(radiusFeet, 100)) * 22);
    return {
      distFeet: Math.round(distFeet),
      isInside: distFeet <= radiusFeet,
      dxPx: (dLngM / norm) * scalePx,
      dyPx: -(dLatM / norm) * scalePx
    };
  }, [effectiveDevicePosition, position.lat, position.lng, radiusFeet]);

  useEffect(() => {
    const nextLat = Number(initialLat);
    const nextLng = Number(initialLng);
    if (Number.isFinite(nextLat) && Number.isFinite(nextLng)) {
      setPosition(prev =>
        Math.abs(prev.lat - nextLat) > 1e-7 || Math.abs(prev.lng - nextLng) > 1e-7
          ? { lat: nextLat, lng: nextLng }
          : prev
      );
    }
  }, [initialLat, initialLng]);

  const updateCoordinates = useCallback(
    (lat: number, lng: number) => {
      const fixedLat = Number(lat.toFixed(6));
      const fixedLng = Number(lng.toFixed(6));
      setPosition({ lat: fixedLat, lng: fixedLng });
      if (onLocationSelect) {
        onLocationSelect(fixedLat, fixedLng);
      }
    },
    [onLocationSelect]
  );

  const handleNudge = useCallback(
    (dLat: number, dLng: number) => {
      updateCoordinates(position.lat + dLat, position.lng + dLng);
    },
    [position.lat, position.lng, updateCoordinates]
  );

  const handleLocateGPS = useCallback(() => {
    if (!navigator.geolocation) {
      setCopiedMsg('GPS geolocation is not supported on this device.');
      window.setTimeout(() => setCopiedMsg(null), 2500);
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        updateCoordinates(pos.coords.latitude, pos.coords.longitude);
        setIsLocating(false);
        const accFt =
          typeof pos.coords.accuracy === 'number' && Number.isFinite(pos.coords.accuracy)
            ? Math.round(pos.coords.accuracy * 3.28084)
            : null;
        if (accFt !== null && accFt > 250) {
          setCopiedMsg(`Coarse GPS (±${accFt} ft) — click Save or retry outdoors`);
        } else {
          setCopiedMsg(accFt !== null ? `Pin set (±${accFt} ft GPS) — click Save!` : 'Pin updated — click Save!');
        }
        window.setTimeout(() => setCopiedMsg(null), 3500);
      },
      () => {
        setIsLocating(false);
        setCopiedMsg('Could not access GPS permission.');
        window.setTimeout(() => setCopiedMsg(null), 2500);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
  }, [updateCoordinates]);

  const googleMapsUrl = `https://www.google.com/maps?q=${position.lat.toFixed(6)},${position.lng.toFixed(6)}`;

  const showToast = (msg: string) => {
    setCopiedMsg(msg);
    window.setTimeout(() => setCopiedMsg(null), 2500);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(googleMapsUrl);
      showToast('Google Maps link copied!');
    } catch {
      showToast(googleMapsUrl);
    }
  };

  const handleCopyFullAddress = async () => {
    const details = [
      schoolName,
      semisCode ? `SEMIS: ${semisCode}` : '',
      schoolAddress ? `Address: ${schoolAddress}` : '',
      `Coordinates: ${position.lat.toFixed(6)}, ${position.lng.toFixed(6)}`,
      `Map Link: ${googleMapsUrl}`
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(details);
      showToast('Address & coordinates copied!');
    } catch {
      showToast('Copied coordinates.');
    }
  };

  const handleShareLocation = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${schoolName} Location`,
          text: `${schoolName}${schoolAddress ? ` — ${schoolAddress}` : ''} (${position.lat.toFixed(6)}, ${position.lng.toFixed(6)})`,
          url: googleMapsUrl
        });
        return;
      } catch {
        // Fallback to copying link
      }
    }
    await handleCopyLink();
  };

  const mapBody = (
    <div className="space-y-2.5">
      {/* Search bar (when interactive & Maps key active) */}
      {!readOnly && effectiveKey && (
        <PlacesSearchBar
          onSelectCoordinates={(lat, lng) => updateCoordinates(lat, lng)}
        />
      )}

      {/* Map Canvas Container */}
      <div
        className="relative w-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 shadow-xs"
        style={{ height }}
      >
        {effectiveKey ? (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            defaultCenter={position}
            defaultZoom={17}
            mapTypeId={mapType}
            gestureHandling="greedy"
            disableDefaultUI={true}
            style={{ width: '100%', height }}
            onClick={ev => {
              if (readOnly || !ev?.detail?.latLng) return;
              updateCoordinates(ev.detail.latLng.lat, ev.detail.latLng.lng);
            }}
          >
            <SchoolRadiusCircle center={position} radiusFeet={radiusFeet} />

            {effectiveDevicePosition &&
              Number.isFinite(effectiveDevicePosition.lat) &&
              Number.isFinite(effectiveDevicePosition.lng) && (
                <AdvancedMarker
                  position={{ lat: effectiveDevicePosition.lat, lng: effectiveDevicePosition.lng }}
                  title={`Your Live Device GPS (${effectiveDevicePosition.lat.toFixed(6)}, ${effectiveDevicePosition.lng.toFixed(6)})`}
                >
                  <Pin
                    background="#2563eb"
                    borderColor="#ffffff"
                    glyphColor="#ffffff"
                  />
                </AdvancedMarker>
              )}

            <AdvancedMarker
              position={position}
              draggable={!readOnly}
              title={schoolName}
              onClick={() => setInfoOpen(true)}
              onDragEnd={ev => {
                if (readOnly || !ev?.latLng) return;
                const lat =
                  typeof ev.latLng.lat === 'function'
                    ? ev.latLng.lat()
                    : Number(ev.latLng.lat);
                const lng =
                  typeof ev.latLng.lng === 'function'
                    ? ev.latLng.lng()
                    : Number(ev.latLng.lng);
                if (!isNaN(lat) && !isNaN(lng)) {
                  updateCoordinates(lat, lng);
                }
              }}
            >
              <Pin
                background="#dc2626"
                borderColor="#ffffff"
                glyphColor="#ffffff"
              />
            </AdvancedMarker>

            {infoOpen && (
              <InfoWindow
                position={position}
                onCloseClick={() => setInfoOpen(false)}
              >
                <div className="p-1 text-xs max-w-[230px] space-y-1 text-slate-900">
                  <p className="font-bold leading-snug">{schoolName}</p>
                  {schoolAddress && (
                    <p className="text-[11px] text-slate-600">{schoolAddress}</p>
                  )}
                  <p className="font-mono text-[10.5px] font-bold text-blue-700 tabular-nums">
                    {position.lat.toFixed(6)}, {position.lng.toFixed(6)}
                  </p>
                  <p className="text-[10px] font-bold text-emerald-700">
                    Saved School Radius: {radiusFeet} ft ({radiusMeters.toFixed(1)} m)
                  </p>
                </div>
              </InfoWindow>
            )}

            <MapOverlayControls
              position={position}
              devicePosition={effectiveDevicePosition}
              radiusFeet={radiusFeet}
              readOnly={readOnly}
              mapType={mapType}
              setMapType={setMapType}
              onNudge={handleNudge}
              onLocateGPS={handleLocateGPS}
              isLocating={isLocating}
            />
          </GoogleMap>
        ) : (
          /* Safe Offline / Missing-Key Coordinate Mode with Live GPS Radar */
          <div className="relative w-full h-full bg-gradient-to-br from-slate-900 via-slate-950 to-blue-950 text-white flex flex-col items-center justify-center p-4 text-center space-y-2 overflow-hidden">
            <div className="relative flex items-center justify-center my-1">
              <div className="relative w-32 h-32 rounded-full border-2 border-dashed border-emerald-400/80 bg-emerald-500/10 flex items-center justify-center">
                <div className="w-10 h-10 rounded-xl bg-rose-600/35 border border-rose-400/60 flex items-center justify-center shadow-lg" title="Saved School Pin">
                  <MapPin size={18} className="text-rose-400" />
                </div>
                {liveDistanceInfo && (
                  <div
                    className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full bg-blue-500 border-2 border-white shadow-md animate-pulse"
                    style={{
                      left: `calc(50% + ${liveDistanceInfo.dxPx.toFixed(1)}px)`,
                      top: `calc(50% + ${liveDistanceInfo.dyPx.toFixed(1)}px)`
                    }}
                    title={`Your Live GPS: ${liveDistanceInfo.distFeet} ft from Saved School`}
                  />
                )}
              </div>
              <span className="absolute -bottom-2 px-2 py-0.5 rounded-full bg-emerald-950/95 border border-emerald-400/60 text-[9.5px] font-mono font-bold text-emerald-300">
                {radiusFeet} ft ({radiusMeters.toFixed(1)} m) Saved Radius
              </span>
            </div>
            <div className="pt-1">
              <p className="text-xs font-bold">{schoolName}</p>
              {schoolAddress && (
                <p className="text-[10px] text-slate-300 mt-0.5 max-w-sm line-clamp-1">
                  {schoolAddress}
                </p>
              )}
            </div>
            <div className="px-3 py-1 rounded-lg bg-white/10 border border-white/15 font-mono text-[10.5px] text-emerald-300 font-bold tabular-nums">
              🔴 Saved Pin: {position.lat.toFixed(6)}, {position.lng.toFixed(6)}
            </div>
            {effectiveDevicePosition &&
              Number.isFinite(effectiveDevicePosition.lat) &&
              Number.isFinite(effectiveDevicePosition.lng) ? (
                <div className="px-3 py-0.5 rounded-lg bg-blue-500/20 border border-blue-400/35 font-mono text-[10px] text-blue-200 font-semibold tabular-nums">
                  🔵 Live GPS: {effectiveDevicePosition.lat.toFixed(6)}, {effectiveDevicePosition.lng.toFixed(6)}
                  {liveDistanceInfo ? ` · ${liveDistanceInfo.distFeet} ft away` : ''}
                </div>
              ) : (
                <div className="px-3 py-0.5 rounded-lg bg-white/5 border border-white/10 text-[10px] text-slate-300">
                  Auto-detecting live device GPS (offline ready)...
                </div>
              )}
            {!readOnly && (
              <button
                type="button"
                onClick={handleLocateGPS}
                disabled={isLocating}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                title="Copy current device GPS spot into the School Pin inputs"
              >
                <LocateFixed size={13} />
                {isLocating ? 'Reading Spot...' : 'Set School Pin Here'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-2.5">
      {effectiveKey ? <APIProvider apiKey={effectiveKey}>{mapBody}</APIProvider> : mapBody}

      {/* Share Location & Quick Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Navigation size={13} className="text-blue-600 shrink-0" />
          <span className="font-mono text-[11px] font-bold text-slate-700 tabular-nums truncate">
            {position.lat.toFixed(6)}, {position.lng.toFixed(6)}
          </span>
          {copiedMsg && (
            <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-200 px-2 py-0.5 rounded-md">
              <Check size={11} />
              {copiedMsg}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
            title="Copy Google Maps Link"
          >
            <Copy size={11} />
            Copy Link
          </button>

          <button
            type="button"
            onClick={handleCopyFullAddress}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
            title="Copy Address & Coordinates"
          >
            <MapPin size={11} />
            Copy Address
          </button>

          <button
            type="button"
            onClick={handleShareLocation}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
            title="Share Location"
          >
            <Share2 size={11} />
            Share
          </button>

          <button
            type="button"
            onClick={() => setShowQrModal(!showQrModal)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-[11px] font-bold transition-colors cursor-pointer"
            title="Show Location QR Code"
          >
            <QrCode size={11} />
            QR
          </button>

          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold transition-colors"
            title="Open in Google Maps"
          >
            <ExternalLink size={11} />
            Maps
          </a>
        </div>
      </div>

      {/* Location QR Code Popover Card */}
      {showQrModal && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-md flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-2 bg-white border border-slate-200 rounded-xl shrink-0">
              <QRCodeSVG value={googleMapsUrl} size={96} />
            </div>
            <div className="space-y-1 text-xs">
              <p className="font-bold text-slate-900">{schoolName}</p>
              <p className="text-[11px] text-slate-500">
                Scan this QR code with any phone camera to open exact directions in Google Maps.
              </p>
              <p className="font-mono text-[10.5px] font-bold text-blue-700 tabular-nums">
                {googleMapsUrl}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowQrModal(false)}
            className="self-start sm:self-center p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
            title="Close QR Code"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
};
