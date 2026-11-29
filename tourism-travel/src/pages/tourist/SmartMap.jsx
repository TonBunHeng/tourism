import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Map as MapIcon,
  Navigation,
  LocateFixed,
  Search,
  X,
  Star,
  MapPin,
  Route,
  Sparkles,
  Coffee,
  Utensils,
  Hotel,
  Landmark,
  Trees,
  Compass,
  Footprints,
  Bike,
  Motorbike,
  Car,
  AlertCircle,
  ArrowRight,
  RefreshCw,
  List,
  Info,
  ChevronDown,
  Clock,
  RotateCcw,
} from 'lucide-react';
import SmartMapCanvas from '../../components/map/SmartMapCanvas';
import LoadingSpinner, { CircularSpinner } from '../../components/common/LoadingSpinner';
import EmptyState from '../../components/common/EmptyState';
import Badge from '../../components/common/Badge';
import {
  CAMBODIA_PRESET_LOCATIONS,
  SMART_MAP_CATEGORIES,
  TRANSPORT_MODES,
  detectUserLocation,
  fetchAngkorCatalogPlaces,
  fetchNearbyOsmPlaces,
  mergeAndDeduplicatePlaces,
  haversineDistanceKm,
  formatDistance,
  formatDuration,
  fetchSmartRoutes,
  applySpeedToRouteResult,
} from '../../services/smartMapService';

const RADIUS_OPTIONS = [
  { value: 0, label: 'All Distances' },
  { value: 2, label: 'Within 2 km' },
  { value: 5, label: 'Within 5 km' },
  { value: 15, label: 'Within 15 km' },
];

const MODE_ICON_MAP = {
  walking: Footprints,
  bicycle: Bike,
  motorcycle: Motorbike,
  car: Car,
};

const AI_RECOMMENDATION_POOL = [
  {
    key: 'nearest_cafe',
    label: 'Nearest Cafe',
    icon: Coffee,
    category: 'cafe',
  },
  {
    key: 'nearby_restaurants',
    label: 'Nearby Restaurants',
    icon: Utensils,
    category: 'restaurant',
  },
  {
    key: 'nearby_hotels',
    label: 'Hotels Near Me',
    icon: Hotel,
    category: 'hotel',
  },
  {
    key: 'attractions_5km',
    label: 'Attractions < 5 km',
    icon: Landmark,
    category: 'attraction_or_temple',
  },
  {
    key: 'nearest_temple',
    label: 'Nearby Temples',
    icon: Landmark,
    category: 'temple',
  },
  {
    key: 'parks_nature',
    label: 'Parks & Nature',
    icon: Trees,
    category: 'park',
  },
  {
    key: 'random_discovery',
    label: 'Surprise Spot',
    icon: Compass,
    category: null,
  },
  {
    key: 'fastest_route',
    label: 'Fastest Route',
    icon: Route,
    category: null,
  },
];

const RECENT_STORAGE_KEY = 'smart_map_recent_places';
const RECENT_BACKUP_STORAGE_KEY = 'smart_map_recent_places_backup';
const RECENT_RESTORE_WINDOW_MS = 60 * 1000;

function loadRecentPlaces() {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecentPlaces(list) {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

function loadClearedBackup() {
  try {
    const raw = localStorage.getItem(RECENT_BACKUP_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    if (typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= Date.now()) {
      localStorage.removeItem(RECENT_BACKUP_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveClearedBackup(backup) {
  try {
    if (!backup) {
      localStorage.removeItem(RECENT_BACKUP_STORAGE_KEY);
    } else {
      localStorage.setItem(RECENT_BACKUP_STORAGE_KEY, JSON.stringify(backup));
    }
  } catch {
    // Ignore storage errors
  }
}

function pickRandomAiRecommendations(count = 5) {
  const pool = [...AI_RECOMMENDATION_POOL];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

export default function SmartMap() {
  // User GPS / Anchor Location
  const [userLocation, setUserLocation] = useState({
    lat: CAMBODIA_PRESET_LOCATIONS[0].lat,
    lng: CAMBODIA_PRESET_LOCATIONS[0].lng,
  });
  const [locationSource, setLocationSource] = useState('preset'); // 'gps' | 'preset' | 'manual'
  const [gpsStatus, setGpsStatus] = useState('detecting'); // 'detecting' | 'ready' | 'error'
  const [gpsError, setGpsError] = useState('');
  const [isPickingOrigin, setIsPickingOrigin] = useState(false);

  // Places & Discovery
  const [catalogPlaces, setCatalogPlaces] = useState([]);
  const [osmPlaces, setOsmPlaces] = useState([]);
  const [isLoadingPlaces, setIsLoadingPlaces] = useState(true);
  const [isLoadingNearbyOsm, setIsLoadingNearbyOsm] = useState(false);
  const [catalogError, setCatalogError] = useState('');

  // Filters & Selection
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [radiusKm, setRadiusKm] = useState(0);
  const [selectedPlace, setSelectedPlace] = useState(null);

  // AI Recommendation state (randomized each time Smart Map opens)
  const [aiPicks, setAiPicks] = useState(() => pickRandomAiRecommendations(5));
  const [activeAiKey, setActiveAiKey] = useState(null);
  const [aiInsight, setAiInsight] = useState(null);
  const hasAutoSpotlightRef = useRef(false);

  // Navigation & Routing state
  const [navigationTarget, setNavigationTarget] = useState(null);
  const [transportMode, setTransportMode] = useState('car');
  const [customSpeedKmh, setCustomSpeedKmh] = useState(0); // 0 = Auto (OSRM/mode default), 1..120 = custom km/h
  const [routeResult, setRouteResult] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [isRouting, setIsRouting] = useState(false);
  const [routeError, setRouteError] = useState('');

  // Responsive mobile view switcher
  const [mobileView, setMobileView] = useState('map');

  // Recent viewed / navigated places
  const [recentPlaces, setRecentPlaces] = useState(() => loadRecentPlaces());
  const [clearedBackup, setClearedBackup] = useState(() => loadClearedBackup());
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!clearedBackup) return undefined;
    const interval = window.setInterval(() => {
      const current = Date.now();
      if (current >= clearedBackup.expiresAt) {
        setClearedBackup(null);
        saveClearedBackup(null);
        window.clearInterval(interval);
      } else {
        setNowMs(current);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [clearedBackup]);

  const restoreSecondsLeft =
    clearedBackup && clearedBackup.expiresAt > nowMs
      ? Math.max(1, Math.ceil((clearedBackup.expiresAt - nowMs) / 1000))
      : 0;

  const recordRecentPlace = useCallback((place, actionType = 'viewed') => {
    if (!place || !place.id) return;
    setRecentPlaces((prev) => {
      const entry = {
        id: place.id,
        rawId: place.rawId,
        source: place.source,
        entityType: place.entityType,
        detailPath: place.detailPath || null,
        name: place.name,
        categoryKey: place.categoryKey,
        categoryLabel: place.categoryLabel,
        address: place.address,
        province: place.province,
        rating: place.rating,
        reviewsCount: place.reviewsCount || 0,
        imageUrl: place.imageUrl || null,
        description: place.description,
        lat: place.lat,
        lng: place.lng,
        actionType,
        visitedAt: new Date().toISOString(),
      };
      const next = [entry, ...prev.filter((item) => item.id !== place.id)].slice(0, 6);
      saveRecentPlaces(next);
      return next;
    });
  }, []);

  // 1. Detect GPS on mount
  const handleDetectGps = useCallback(async () => {
    setGpsStatus('detecting');
    setGpsError('');
    try {
      const coords = await detectUserLocation();
      setUserLocation({ lat: coords.lat, lng: coords.lng });
      setLocationSource('gps');
      setGpsStatus('ready');
    } catch (err) {
      setGpsStatus('error');
      setGpsError(err?.message || 'Unable to detect GPS location.');
    }
  }, []);

  useEffect(() => {
    handleDetectGps();
  }, [handleDetectGps]);

  // 2. Load Angkor Verse catalog places & businesses
  const loadCatalog = useCallback(async () => {
    setIsLoadingPlaces(true);
    setCatalogError('');
    try {
      const { items, backendReachable } = await fetchAngkorCatalogPlaces();
      setCatalogPlaces(items);
      if (!backendReachable && items.length === 0) {
        setCatalogError('Unable to load Angkor Verse directory right now. Nearby OpenStreetMap places remain available.');
      }
    } catch {
      setCatalogError('Unable to load Angkor Verse places. Please try again.');
    } finally {
      setIsLoadingPlaces(false);
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // 3. Load nearby OpenStreetMap POIs around userLocation
  const loadNearbyOsm = useCallback(async (loc) => {
    if (!loc) return;
    setIsLoadingNearbyOsm(true);
    try {
      const nearby = await fetchNearbyOsmPlaces(loc.lat, loc.lng, 5000);
      setOsmPlaces(nearby);
    } catch {
      // Non-fatal: keep Angkor Verse catalog places
    } finally {
      setIsLoadingNearbyOsm(false);
    }
  }, []);

  useEffect(() => {
    loadNearbyOsm(userLocation);
  }, [userLocation, loadNearbyOsm]);

  // 4. Merge & enrich with distance from userLocation
  const allPlacesWithDistance = useMemo(() => {
    const merged = mergeAndDeduplicatePlaces(catalogPlaces, osmPlaces);
    return merged
      .map((item) => ({
        ...item,
        distanceKm: haversineDistanceKm(userLocation.lat, userLocation.lng, item.lat, item.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [catalogPlaces, osmPlaces, userLocation]);

  // 5. Filter places by search, category, and radius
  const filteredPlaces = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return allPlacesWithDistance.filter((p) => {
      if (selectedCategory !== 'all') {
        if (selectedCategory === 'attraction_or_temple') {
          if (p.categoryKey !== 'attraction' && p.categoryKey !== 'temple' && p.categoryKey !== 'park') {
            return false;
          }
        } else if (p.categoryKey !== selectedCategory) {
          return false;
        }
      }

      if (radiusKm > 0 && p.distanceKm > radiusKm) {
        return false;
      }

      if (query) {
        const haystack = `${p.name} ${p.categoryLabel} ${p.address} ${p.province}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }, [allPlacesWithDistance, selectedCategory, radiusKm, searchTerm]);

  // 6. Compute routes whenever navigationTarget, userLocation, or transportMode changes
  const computeNavigationRoutes = useCallback(
    async (origin, target, mode, preferFastest = true) => {
      if (!origin || !target) return;
      setIsRouting(true);
      setRouteError('');
      try {
        const res = await fetchSmartRoutes(origin, target, mode);
        setRouteResult(res);
        if (res?.routes?.length > 0) {
          const preferred = preferFastest
            ? res.routes.find((r) => r.isFastest) || res.routes[0]
            : res.routes[0];
          setSelectedRouteId(preferred.id);
        } else {
          setSelectedRouteId(null);
        }
      } catch {
        setRouteError('Unable to calculate a route right now. Please try another destination.');
        setRouteResult(null);
        setSelectedRouteId(null);
      } finally {
        setIsRouting(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!navigationTarget) {
      setRouteResult(null);
      setSelectedRouteId(null);
      return;
    }
    computeNavigationRoutes(userLocation, navigationTarget, transportMode, true);
  }, [navigationTarget, userLocation, transportMode, computeNavigationRoutes]);

  const handleSelectPlace = useCallback(
    (place) => {
      setSelectedPlace(place);
      recordRecentPlace(place, 'viewed');
    },
    [recordRecentPlace]
  );

  const handleStartNavigation = useCallback(
    (place) => {
      setSelectedPlace(place);
      setNavigationTarget(place);
      setMobileView('map');
      recordRecentPlace(place, 'navigated');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [recordRecentPlace]
  );

  const handleClearRecent = () => {
    if (recentPlaces.length === 0) return;
    const now = Date.now();
    const backup = {
      items: recentPlaces,
      expiresAt: now + RECENT_RESTORE_WINDOW_MS,
    };
    setNowMs(now);
    setClearedBackup(backup);
    saveClearedBackup(backup);
    setRecentPlaces([]);
    saveRecentPlaces([]);
  };

  const handleRestoreRecent = () => {
    if (!clearedBackup || clearedBackup.expiresAt <= Date.now()) {
      setClearedBackup(null);
      saveClearedBackup(null);
      return;
    }
    setRecentPlaces((prev) => {
      const existingIds = new Set(prev.map((item) => item.id));
      const restored = clearedBackup.items.filter((item) => !existingIds.has(item.id));
      const next = [...prev, ...restored].slice(0, 6);
      saveRecentPlaces(next);
      return next;
    });
    setClearedBackup(null);
    saveClearedBackup(null);
  };

  const handleClearNavigation = () => {
    setNavigationTarget(null);
    setRouteResult(null);
    setSelectedRouteId(null);
    setRouteError('');
  };

  const handlePresetChange = (e) => {
    const preset = CAMBODIA_PRESET_LOCATIONS.find((p) => p.key === e.target.value);
    if (!preset) return;
    setUserLocation({ lat: preset.lat, lng: preset.lng });
    setLocationSource('preset');
    setGpsError('');
  };

  const handlePickOriginCoords = useCallback((coords) => {
    setUserLocation(coords);
    setLocationSource('manual');
    setIsPickingOrigin(false);
    setGpsError('');
  }, []);

  const clearAllFilters = () => {
    setSearchTerm('');
    setSelectedCategory('all');
    setRadiusKm(0);
    setActiveAiKey(null);
    setAiInsight(null);
  };

  const hasActiveFilters = Boolean(searchTerm || selectedCategory !== 'all' || radiusKm > 0 || activeAiKey);

  // 7. Auto-show a fresh random AI Pick spotlight whenever Smart Map opens
  const pickRandomSpotlight = useCallback((placesList) => {
    if (!placesList || placesList.length === 0) return;
    const nearbyPool = placesList.filter((p) => p.distanceKm <= 15);
    const candidates = nearbyPool.length > 0 ? nearbyPool.slice(0, 15) : placesList.slice(0, 15);
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    if (!pick) return;

    setSelectedPlace(pick);
    setAiInsight({
      title: `AI Spotlight: ${pick.name}`,
      summary: `${pick.categoryLabel} • ${formatDistance(pick.distanceKm)} away • ${pick.address}${pick.rating ? ` • ★ ${pick.rating.toFixed(1)}` : ''}`,
    });
  }, []);

  useEffect(() => {
    if (!isLoadingPlaces && allPlacesWithDistance.length > 0 && !hasAutoSpotlightRef.current) {
      hasAutoSpotlightRef.current = true;
      pickRandomSpotlight(allPlacesWithDistance);
    }
  }, [isLoadingPlaces, allPlacesWithDistance, pickRandomSpotlight]);

  const handleShuffleAiPicks = () => {
    setAiPicks(pickRandomAiRecommendations(5));
    setActiveAiKey(null);
    pickRandomSpotlight(allPlacesWithDistance);
  };

  // 8. Handle AI Smart Recommendations
  const handleAiRecommendation = async (rec) => {
    setActiveAiKey(rec.key);

    if (rec.key === 'random_discovery') {
      const pool = allPlacesWithDistance.slice(0, 20);
      if (pool.length === 0) {
        setAiInsight({
          title: 'No Places Available Yet',
          summary: 'Wait for nearby places to finish loading or adjust your location.',
        });
        return;
      }
      const pick = pool[Math.floor(Math.random() * pool.length)];
      setSelectedCategory('all');
      setRadiusKm(0);
      setSearchTerm('');
      setSelectedPlace(pick);
      setAiInsight({
        title: `Surprise Discovery: ${pick.name}`,
        summary: `${pick.categoryLabel} • ${formatDistance(pick.distanceKm)} away • ${pick.address}${pick.rating ? ` • ★ ${pick.rating.toFixed(1)}` : ''}`,
      });
      return;
    }

    if (rec.key === 'fastest_route') {
      const target = selectedPlace || navigationTarget || filteredPlaces[0] || allPlacesWithDistance[0];
      if (!target) {
        setAiInsight({
          title: 'No Destination Available',
          summary: 'Load nearby places or select a destination first to compute the fastest route.',
        });
        return;
      }

      setSelectedPlace(target);
      setNavigationTarget(target);
      setTransportMode('car');
      setMobileView('map');
      setAiInsight({
        title: `Fastest Route to ${target.name}`,
        summary: `Calculating the fastest road route from your location (${formatDistance(target.distanceKm)} away). Switch between Walking, Bicycle, Motorcycle, and Car below.`,
      });
      return;
    }

    if (rec.key === 'attractions_5km') {
      setSelectedCategory('all');
      setRadiusKm(5);
      setSearchTerm('');
      const nearbyAttractions = allPlacesWithDistance.filter(
        (p) =>
          p.distanceKm <= 5 &&
          ['attraction', 'temple', 'park'].includes(p.categoryKey)
      );

      if (nearbyAttractions.length > 0) {
        const top = [...nearbyAttractions].sort(
          (a, b) => (b.rating || 4.0) - a.distanceKm * 0.15 - ((a.rating || 4.0) - b.distanceKm * 0.15)
        )[0];
        setSelectedPlace(top);
        setAiInsight({
          title: `${nearbyAttractions.length} Attractions Found Within 5 km`,
          summary: `Top AI pick: ${top.name} (${formatDistance(top.distanceKm)}${top.rating ? `, ★ ${top.rating.toFixed(1)}` : ''}).`,
        });
      } else {
        setAiInsight({
          title: 'No Attractions Within 5 km',
          summary: 'Try expanding the distance filter or selecting a Cambodia city such as Siem Reap or Phnom Penh.',
        });
      }
      return;
    }

    const catKey = rec.category;
    setSelectedCategory(catKey);
    setRadiusKm(0);
    setSearchTerm('');

    const matches = allPlacesWithDistance.filter((p) => p.categoryKey === catKey);
    if (matches.length > 0) {
      const best =
        rec.key === 'nearest_cafe'
          ? matches[0]
          : [...matches].slice(0, 6).sort((a, b) => (b.rating || 4.2) - (a.rating || 4.2) || a.distanceKm - b.distanceKm)[0];

      setSelectedPlace(best);
      const labelMap = {
        nearest_cafe: `Nearest Cafe: ${best.name}`,
        nearby_restaurants: `Recommended Restaurant: ${best.name}`,
        nearby_hotels: `Nearby Hotel: ${best.name}`,
        nearest_temple: `Nearby Temple: ${best.name}`,
        parks_nature: `Park & Nature Pick: ${best.name}`,
      };
      setAiInsight({
        title: labelMap[rec.key] || `AI Pick: ${best.name}`,
        summary: `${formatDistance(best.distanceKm)} away • ${best.address}${best.rating ? ` • ★ ${best.rating.toFixed(1)}` : ''}.`,
      });
    } else {
      setAiInsight({
        title: `No ${rec.label} Found Nearby`,
        summary: 'No matching places were found around this point. Try moving your origin on the map or selecting another city.',
      });
    }
  };

  const effectiveRouteResult = useMemo(() => {
    return applySpeedToRouteResult(routeResult, customSpeedKmh);
  }, [routeResult, customSpeedKmh]);

  const activeRoute = useMemo(() => {
    if (!effectiveRouteResult?.routes?.length) return null;
    return effectiveRouteResult.routes.find((r) => r.id === selectedRouteId) || effectiveRouteResult.routes[0];
  }, [effectiveRouteResult, selectedRouteId]);

  const activePresetValue = useMemo(() => {
    const match = CAMBODIA_PRESET_LOCATIONS.find(
      (p) => Math.abs(p.lat - userLocation.lat) < 0.001 && Math.abs(p.lng - userLocation.lng) < 0.001
    );
    return match ? match.key : '';
  }, [userLocation]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Page Title & GPS Status (matching Destinations / Businesses standard) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#002D62] dark:text-blue-400 uppercase tracking-wider mb-1">
            Explore Cambodia
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Smart Map &amp; Route Explorer
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1">
            Discover nearby cafes, hotels, restaurants, temples, and attractions with multi-mode navigation across Cambodia.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs font-medium text-slate-600 dark:text-zinc-300 shadow-2xs">
            <span
              className={`w-2 h-2 rounded-full ${
                locationSource === 'gps'
                  ? 'bg-emerald-500'
                  : locationSource === 'manual'
                    ? 'bg-blue-500'
                    : 'bg-amber-500'
              }`}
            />
            {locationSource === 'gps'
              ? 'Live GPS Active'
              : locationSource === 'manual'
                ? 'Custom Map Pin'
                : 'City Location'}
          </span>

          <button
            type="button"
            onClick={handleDetectGps}
            disabled={gpsStatus === 'detecting'}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#002D62] hover:bg-[#001f44] disabled:opacity-60 text-white text-xs font-bold transition shadow-xs cursor-pointer"
          >
            {gpsStatus === 'detecting' ? (
              <CircularSpinner size={14} className="text-white" />
            ) : (
              <LocateFixed size={14} />
            )}
            <span>{gpsStatus === 'detecting' ? 'Detecting GPS...' : 'Detect My GPS'}</span>
          </button>
        </div>
      </div>

      {/* GPS / Catalog Notices */}
      {(gpsError || catalogError) && (
        <div className="space-y-3">
          {gpsError && (
            <div className="p-3.5 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{gpsError}</span>
              </div>
              <button
                type="button"
                onClick={() => setGpsError('')}
                className="text-amber-600 hover:text-amber-800 dark:text-amber-400 cursor-pointer shrink-0"
                aria-label="Dismiss GPS notice"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {catalogError && (
            <div className="p-3.5 rounded-md bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{catalogError}</span>
              </div>
              <button
                type="button"
                onClick={loadCatalog}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-800 font-semibold text-rose-700 dark:text-rose-300 cursor-pointer shrink-0"
              >
                <RefreshCw size={12} />
                <span>Retry</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Unified Filter & AI Recommendations Control Bar (matching Destinations / Businesses) */}
      <div className="p-4 rounded-md bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-sm space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {/* Keyword Search */}
          <div className="lg:col-span-2 relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search place name, cafe, temple, hotel..."
              className="w-full pl-9 pr-9 py-2.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#002D62] transition-colors"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Starting City / Origin Filter */}
          <div className="relative">
            <select
              value={activePresetValue}
              onChange={handlePresetChange}
              aria-label="Select starting Cambodia city"
              className="w-full pl-3.5 pr-9 py-2.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs sm:text-sm text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#002D62] appearance-none cursor-pointer transition-colors"
            >
              <option value="">
                {locationSource === 'gps'
                  ? `My GPS (${userLocation.lat.toFixed(2)}, ${userLocation.lng.toFixed(2)})`
                  : locationSource === 'manual'
                    ? `Map Pin (${userLocation.lat.toFixed(2)}, ${userLocation.lng.toFixed(2)})`
                    : 'Select Starting City'}
              </option>
              {CAMBODIA_PRESET_LOCATIONS.map((loc) => (
                <option key={loc.key} value={loc.key}>
                  {loc.name}
                </option>
              ))}
            </select>
            <ChevronDown size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>

          {/* Category Filter */}
          <div className="relative">
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setActiveAiKey(null);
              }}
              aria-label="Filter by place category"
              className="w-full pl-3.5 pr-9 py-2.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs sm:text-sm text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#002D62] appearance-none cursor-pointer transition-colors"
            >
              {SMART_MAP_CATEGORIES.map((cat) => (
                <option key={cat.key} value={cat.key}>
                  {cat.label}
                </option>
              ))}
            </select>
            <ChevronDown size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>

          {/* Distance Radius Filter */}
          <div className="relative">
            <select
              value={radiusKm}
              onChange={(e) => setRadiusKm(Number(e.target.value))}
              aria-label="Filter by distance radius"
              className="w-full pl-3.5 pr-9 py-2.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 text-xs sm:text-sm text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-[#002D62] appearance-none cursor-pointer transition-colors"
            >
              {RADIUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          </div>
        </div>

        {/* AI Recommendations Pill Row & Counter (matching Min Rating row in Destinations) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/80 dark:border-zinc-800 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-500 dark:text-zinc-400 flex items-center gap-1">
              <Sparkles size={13} className="text-amber-500" />
              <span>AI Picks:</span>
            </span>
            {aiPicks.map((rec) => {
              const Icon = rec.icon;
              const active = activeAiKey === rec.key;
              return (
                <button
                  key={rec.key}
                  type="button"
                  onClick={() => handleAiRecommendation(rec)}
                  className={`px-2.5 py-1 rounded-md border text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'border-[#002D62] dark:border-blue-500 bg-blue-50 dark:bg-blue-950/60 text-[#002D62] dark:text-blue-400 font-bold'
                      : 'border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Icon size={12} />
                  <span>{rec.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleShuffleAiPicks}
              title="Randomize AI Picks"
              className="px-2 py-1 rounded-md border border-slate-200 dark:border-zinc-700 text-slate-500 dark:text-zinc-400 hover:text-[#002D62] dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-zinc-800 transition cursor-pointer flex items-center gap-1"
            >
              <RefreshCw size={11} />
              <span>Random</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            {isLoadingNearbyOsm && (
              <span className="text-[11px] text-slate-400 dark:text-zinc-500 flex items-center gap-1.5">
                <CircularSpinner size={12} />
                <span>Scanning nearby...</span>
              </span>
            )}
            <span className="text-slate-500 dark:text-zinc-400">
              Showing <strong className="text-slate-800 dark:text-zinc-200">{filteredPlaces.length}</strong> places
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <X size={13} />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* AI Recommendation Insight Banner */}
        {aiInsight && (
          <div className="p-3 rounded-md bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/50 flex items-start justify-between gap-3 text-xs">
            <div className="flex items-start gap-2">
              <Sparkles size={14} className="text-[#002D62] dark:text-blue-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-slate-900 dark:text-white">{aiInsight.title}</div>
                <div className="text-slate-600 dark:text-zinc-300 mt-0.5">{aiInsight.summary}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setAiInsight(null);
                setActiveAiKey(null);
              }}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer shrink-0"
              aria-label="Clear AI insight"
            >
              <X size={14} />
            </button>
          </div>
        )}
      </div>

      {/* Mobile View Switcher */}
      <div className="flex lg:hidden rounded-md bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 p-1 gap-1 shadow-xs">
        <button
          type="button"
          onClick={() => setMobileView('map')}
          className={`flex-1 py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            mobileView === 'map'
              ? 'bg-[#002D62] text-white'
              : 'text-slate-600 dark:text-zinc-300'
          }`}
        >
          <MapIcon size={14} />
          <span>Map View</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileView('list')}
          className={`flex-1 py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            mobileView === 'list'
              ? 'bg-[#002D62] text-white'
              : 'text-slate-600 dark:text-zinc-300'
          }`}
        >
          <List size={14} />
          <span>Places &amp; Routes ({filteredPlaces.length})</span>
        </button>
      </div>

      {/* Main Split Workspace: Interactive Map + Nearby Places & Smart Navigation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Map */}
        <div
          className={`lg:col-span-7 lg:sticky lg:top-28 ${
            mobileView === 'map' ? 'block' : 'hidden lg:block'
          }`}
        >
          <SmartMapCanvas
            userLocation={userLocation}
            places={filteredPlaces.slice(0, 60)}
            selectedPlace={selectedPlace}
            routes={effectiveRouteResult?.routes || []}
            selectedRouteId={activeRoute?.id || null}
            isPickingOrigin={isPickingOrigin}
            onTogglePickOrigin={() => setIsPickingOrigin((prev) => !prev)}
            onPickOriginCoords={handlePickOriginCoords}
            onSelectPlace={handleSelectPlace}
            onStartNavigation={handleStartNavigation}
          />
        </div>

        {/* Right: Smart Navigation, Selected Details & Nearby List */}
        <div
          className={`lg:col-span-5 space-y-6 ${
            mobileView === 'list' ? 'block' : 'hidden lg:block'
          }`}
        >
          {/* Active Smart Navigation Card */}
          {navigationTarget && (
            <div className="p-5 rounded-md bg-white dark:bg-zinc-900 border border-[#002D62]/30 dark:border-blue-500/40 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-zinc-800">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#002D62] dark:text-blue-400">
                    Smart Navigation
                  </div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white truncate mt-0.5">
                    To: {navigationTarget.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleClearNavigation}
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                  title="Close navigation"
                >
                  <X size={15} />
                </button>
              </div>

              {/* 4 Transportation Mode Buttons */}
              <div className="grid grid-cols-4 gap-2">
                {TRANSPORT_MODES.map((mode) => {
                  const Icon = MODE_ICON_MAP[mode.key] || Car;
                  const active = transportMode === mode.key;
                  return (
                    <button
                      key={mode.key}
                      type="button"
                      onClick={() => {
                        setTransportMode(mode.key);
                        setCustomSpeedKmh(0);
                      }}
                      className={`py-2.5 px-2 rounded-md border text-xs font-bold flex flex-col items-center gap-1 transition cursor-pointer ${
                        active
                          ? 'bg-[#002D62] text-white border-[#002D62] shadow-xs'
                          : 'bg-slate-50 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-700'
                      }`}
                    >
                      <Icon size={15} />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Speed Selector (0 = Auto, 1..120 km/h) — only for Motorcycle & Car */}
              {(transportMode === 'motorcycle' || transportMode === 'car') && (
                <div className="p-3 rounded-md bg-slate-50 dark:bg-zinc-800/70 border border-slate-200/80 dark:border-zinc-700 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="smart-map-speed-range" className="text-xs font-bold text-slate-700 dark:text-zinc-200">
                      Travel Speed (km/h)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={customSpeedKmh}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          const clamped = Number.isFinite(raw) ? Math.max(0, Math.min(120, Math.round(raw))) : 0;
                          setCustomSpeedKmh(clamped);
                        }}
                        aria-label="Travel speed in km/h"
                        className="w-16 px-2 py-1 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-bold text-right text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#002D62]"
                      />
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                        {customSpeedKmh === 0 ? 'km/h (Auto)' : 'km/h'}
                      </span>
                    </div>
                  </div>

                  <input
                    id="smart-map-speed-range"
                    type="range"
                    min={0}
                    max={120}
                    step={1}
                    value={customSpeedKmh}
                    onChange={(e) => setCustomSpeedKmh(Number(e.target.value))}
                    className="w-full accent-[#002D62] dark:accent-blue-500 cursor-pointer"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                    {[0, 15, 30, 45, 60, 80, 100, 120].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setCustomSpeedKmh(val)}
                        className={`px-2 py-0.5 rounded border font-semibold transition cursor-pointer ${
                          customSpeedKmh === val
                            ? 'bg-[#002D62] text-white border-[#002D62]'
                            : 'bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {val === 0 ? '0 (Auto)' : `${val}`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isRouting ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                  <CircularSpinner size={16} />
                  <span>Calculating {transportMode} routes...</span>
                </div>
              ) : routeError ? (
                <div className="p-3 rounded-md bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-xs text-rose-700 dark:text-rose-300">
                  {routeError}
                </div>
              ) : effectiveRouteResult ? (
                <div className="space-y-3">
                  {activeRoute && (
                    <div className="grid grid-cols-3 gap-2 p-3 rounded-md bg-slate-50 dark:bg-zinc-800/80 border border-slate-200/80 dark:border-zinc-700">
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">Distance</div>
                        <div className="text-sm font-black text-slate-900 dark:text-white">
                          {formatDistance(activeRoute.distanceKm)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">Travel Time</div>
                        <div className="text-sm font-black text-[#002D62] dark:text-blue-400">
                          {formatDuration(activeRoute.durationSeconds)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-bold uppercase text-slate-400">Est. Arrival</div>
                        <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                          {activeRoute.etaText}
                        </div>
                      </div>
                    </div>
                  )}

                  {effectiveRouteResult.notice && (
                    <div className="p-2.5 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
                      <Info size={13} className="shrink-0 mt-0.5" />
                      <span>{effectiveRouteResult.notice}</span>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                      Route Options ({effectiveRouteResult.routes.length})
                    </div>
                    {effectiveRouteResult.routes.map((route) => {
                      const isSelected = route.id === activeRoute?.id;
                      return (
                        <button
                          key={route.id}
                          type="button"
                          onClick={() => setSelectedRouteId(route.id)}
                          className={`w-full text-left p-3 rounded-md border transition cursor-pointer flex items-center justify-between gap-2 ${
                            isSelected
                              ? 'bg-blue-50/70 dark:bg-blue-950/30 border-[#002D62] dark:border-blue-500'
                              : 'bg-white dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800/60'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {route.label}
                              </span>
                              {route.isEstimated && (
                                <Badge variant="warning" size="xs">Estimated</Badge>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                              {route.summary ? `Via ${route.summary}` : route.providerLabel}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-xs font-black text-[#002D62] dark:text-blue-400">
                              {formatDuration(route.durationSeconds)}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {formatDistance(route.distanceKm)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Selected Place Detail Card */}
          {selectedPlace && (
            <div className="rounded-md bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs overflow-hidden">
              <div className="relative h-40 w-full overflow-hidden bg-slate-100 dark:bg-zinc-800">
                {selectedPlace.imageUrl ? (
                  <img
                    src={selectedPlace.imageUrl}
                    alt={selectedPlace.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-slate-400">
                    <MapPin size={28} />
                  </div>
                )}
                <div className="absolute top-3 left-3">
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#002D62] text-white shadow-md">
                    {selectedPlace.categoryLabel}
                  </span>
                </div>
                {selectedPlace.rating && (
                  <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-black/60 backdrop-blur-md text-amber-300 text-xs font-bold flex items-center gap-1">
                    <Star size={12} className="fill-amber-300" />
                    <span>{Number(selectedPlace.rating).toFixed(1)}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPlace(null)}
                  className="absolute top-3 right-3 p-1.5 rounded-md bg-black/50 text-white hover:bg-black/70 transition cursor-pointer"
                  aria-label="Close selected place"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {selectedPlace.name}
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400 mt-1">
                      <MapPin size={13} className="text-[#002D62] dark:text-blue-400 shrink-0" />
                      <span>{selectedPlace.address}</span>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                    {formatDistance(selectedPlace.distanceKm)}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed line-clamp-3">
                  {selectedPlace.description}
                </p>

                <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleStartNavigation(selectedPlace)}
                    className="flex-1 py-2 px-4 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
                  >
                    <Navigation size={13} />
                    <span>Navigate Here</span>
                  </button>

                  {selectedPlace.detailPath && (
                    <Link
                      to={selectedPlace.detailPath}
                      className="py-2 px-4 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition shadow-2xs"
                    >
                      <span>Details</span>
                      <ArrowRight size={13} />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Nearby Places List */}
          <div className="rounded-md bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-sm font-black text-slate-900 dark:text-white">
                Nearby Places ({filteredPlaces.length})
              </span>
              <span className="text-xs text-slate-400 dark:text-zinc-500">
                Sorted by distance
              </span>
            </div>

            {isLoadingPlaces ? (
              <div className="py-12">
                <LoadingSpinner text="Discovering places around Cambodia..." />
              </div>
            ) : filteredPlaces.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  icon={MapPin}
                  title="No matching places found"
                  description="Try clearing your search, switching category, or expanding the distance filter."
                  action={
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="px-4 py-2 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  }
                />
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-zinc-800 max-h-[460px] overflow-y-auto">
                {filteredPlaces.slice(0, 40).map((place) => {
                  const isSelected = selectedPlace?.id === place.id;
                  return (
                    <div
                      key={place.id}
                      className={`p-4 transition flex items-start gap-3 ${
                        isSelected
                          ? 'bg-blue-50/60 dark:bg-blue-950/25'
                          : 'hover:bg-slate-50 dark:hover:bg-zinc-800/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectPlace(place)}
                        className="flex items-start gap-3 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="w-16 h-16 rounded-md overflow-hidden bg-slate-100 dark:bg-zinc-800 shrink-0 flex items-center justify-center">
                          {place.imageUrl ? (
                            <img
                              src={place.imageUrl}
                              alt={place.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <MapPin size={18} className="text-slate-400" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#002D62] dark:text-blue-400 truncate">
                              {place.categoryLabel}
                            </span>
                            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                              {formatDistance(place.distanceKm)}
                            </span>
                          </div>
                          <div className="text-sm font-bold text-slate-900 dark:text-white truncate mt-0.5">
                            {place.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                            {place.address}
                          </div>
                          {place.rating && (
                            <div className="flex items-center gap-1 text-xs font-semibold text-amber-500 mt-1">
                              <Star size={11} className="fill-amber-400 text-amber-400" />
                              <span>{Number(place.rating).toFixed(1)}</span>
                            </div>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartNavigation(place)}
                        title={`Navigate to ${place.name}`}
                        className="px-3 py-2 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold transition shrink-0 cursor-pointer self-center shadow-2xs"
                      >
                        Go
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Places Section (under Map and Nearby Places) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-[#002D62] dark:text-blue-400 uppercase tracking-wider mb-0.5 flex items-center gap-1.5">
              <Clock size={13} />
              <span>History</span>
            </div>
            <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
              Recent Places
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {restoreSecondsLeft > 0 && (
              <button
                type="button"
                onClick={handleRestoreRecent}
                className="py-2 px-3 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-[#002D62] dark:text-blue-400 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
              >
                <RotateCcw size={13} />
                <span>Restore ({restoreSecondsLeft}s)</span>
              </button>
            )}

            {recentPlaces.length > 0 && (
              <button
                type="button"
                onClick={handleClearRecent}
                className="py-2 px-3 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:border-rose-200 dark:hover:border-rose-900/60 text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
              >
                <X size={13} />
                <span>Clear Recent</span>
              </button>
            )}
          </div>
        </div>

        {recentPlaces.length === 0 ? (
          <div className="p-6 rounded-md bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs text-center">
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
              {restoreSecondsLeft > 0 ? (
                <>
                  Recent places cleared. You can restore them within <strong>{restoreSecondsLeft}s</strong> using the <strong>Restore</strong> button above.
                </>
              ) : (
                <>
                  No recent places yet. Tap any location on the map or click <strong>Go</strong> in Nearby Places to save it here.
                </>
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {recentPlaces.map((recent) => {
              const distKm = haversineDistanceKm(userLocation.lat, userLocation.lng, recent.lat, recent.lng);
              return (
                <div
                  key={recent.id}
                  className="group rounded-md bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 overflow-hidden shadow-xs hover:shadow-lg transition-all duration-300 flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-40 w-full overflow-hidden bg-slate-100 dark:bg-zinc-800">
                      {recent.imageUrl ? (
                        <img
                          src={recent.imageUrl}
                          alt={recent.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-400">
                          <MapPin size={28} />
                        </div>
                      )}
                      <div className="absolute top-3 left-3 flex items-center gap-1.5">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#002D62] text-white shadow-md">
                          {recent.categoryLabel}
                        </span>
                        <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-white/90 dark:bg-zinc-900/90 text-slate-700 dark:text-zinc-200 shadow-xs">
                          {recent.actionType === 'navigated' ? 'Navigated' : 'Viewed'}
                        </span>
                      </div>
                      {recent.rating && (
                        <div className="absolute bottom-3 left-3 px-2 py-1 rounded-md bg-black/60 backdrop-blur-md text-amber-300 text-xs font-bold flex items-center gap-1">
                          <Star size={12} className="fill-amber-300" />
                          <span>{Number(recent.rating).toFixed(1)}</span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-500 dark:text-zinc-400 flex items-center gap-1 truncate">
                          <MapPin size={12} className="text-[#002D62] dark:text-blue-400 shrink-0" />
                          <span className="truncate">{recent.address}</span>
                        </span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                          {formatDistance(distKm)}
                        </span>
                      </div>
                      <h3 className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                        {recent.name}
                      </h3>
                    </div>
                  </div>

                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleStartNavigation({ ...recent, distanceKm: distKm })}
                      className="flex-1 py-2 px-3 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
                    >
                      <Navigation size={13} />
                      <span>Navigate</span>
                    </button>
                    {recent.detailPath && (
                      <Link
                        to={recent.detailPath}
                        className="py-2 px-3 rounded-md border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-700 text-slate-800 dark:text-zinc-200 text-xs font-semibold flex items-center gap-1 transition shadow-2xs"
                      >
                        <span>Details</span>
                        <ArrowRight size={13} />
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
