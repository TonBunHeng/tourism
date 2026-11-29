import travelService from './travelService';

export const CAMBODIA_PRESET_LOCATIONS = [
  { key: 'phnom_penh', name: 'Phnom Penh (Center)', lat: 11.5564, lng: 104.9282 },
  { key: 'siem_reap', name: 'Siem Reap (Pub Street / Angkor)', lat: 13.3548, lng: 103.8548 },
  { key: 'kampot', name: 'Kampot Riverside', lat: 10.6104, lng: 104.1815 },
  { key: 'sihanoukville', name: 'Sihanoukville Coast', lat: 10.6253, lng: 103.5234 },
  { key: 'battambang', name: 'Battambang Old Town', lat: 13.0957, lng: 103.2022 },
];

export const PROVINCE_FALLBACK_COORDS = {
  'phnom penh': { lat: 11.5564, lng: 104.9282 },
  'siem reap': { lat: 13.3633, lng: 103.8564 },
  'battambang': { lat: 13.0957, lng: 103.2022 },
  'kampot': { lat: 10.6104, lng: 104.1815 },
  'kep': { lat: 10.4833, lng: 104.3167 },
  'preah sihanouk': { lat: 10.6253, lng: 103.5234 },
  'sihanoukville': { lat: 10.6253, lng: 103.5234 },
  'koh kong': { lat: 11.6153, lng: 102.9838 },
  'kampong cham': { lat: 11.9934, lng: 105.4635 },
  'kampong thom': { lat: 12.7111, lng: 104.8887 },
  'kampong chhnang': { lat: 12.25, lng: 104.6667 },
  'kampong speu': { lat: 11.4533, lng: 104.5209 },
  'kandal': { lat: 11.2237, lng: 105.1259 },
  'takeo': { lat: 10.9908, lng: 104.785 },
  'prey veng': { lat: 11.4868, lng: 105.3253 },
  'svay rieng': { lat: 11.0879, lng: 105.7993 },
  'tboung khmum': { lat: 11.9089, lng: 105.6581 },
  'kratie': { lat: 12.4881, lng: 106.0188 },
  'stung treng': { lat: 13.5259, lng: 105.9683 },
  'ratanakiri': { lat: 13.7394, lng: 106.9873 },
  'mondulkiri': { lat: 12.4558, lng: 107.1881 },
  'preah vihear': { lat: 13.8073, lng: 104.9805 },
  'banteay meanchey': { lat: 13.5859, lng: 102.9737 },
  'oddar meanchey': { lat: 14.1818, lng: 103.5176 },
  'pailin': { lat: 12.8489, lng: 102.6093 },
  'pursat': { lat: 12.5388, lng: 103.9192 },
};

export const SMART_MAP_CATEGORIES = [
  { key: 'all', label: 'All Places' },
  { key: 'cafe', label: 'Cafes' },
  { key: 'restaurant', label: 'Restaurants' },
  { key: 'hotel', label: 'Hotels' },
  { key: 'temple', label: 'Temples' },
  { key: 'attraction', label: 'Attractions' },
  { key: 'park', label: 'Parks' },
];

export const TRANSPORT_MODES = [
  {
    key: 'walking',
    label: 'Walking',
    speedKmh: 4.8,
    supportsLiveRouting: true,
    osrmEndpoint: 'https://routing.openstreetmap.de/routed-foot/route/v1/driving',
  },
  {
    key: 'bicycle',
    label: 'Bicycle',
    speedKmh: 15,
    supportsLiveRouting: true,
    osrmEndpoint: 'https://routing.openstreetmap.de/routed-bike/route/v1/driving',
  },
  {
    key: 'motorcycle',
    label: 'Motorcycle',
    speedKmh: 38,
    supportsLiveRouting: true,
    osrmEndpoint: 'https://router.project-osrm.org/route/v1/driving',
    isEtaEstimated: true,
  },
  {
    key: 'car',
    label: 'Car',
    speedKmh: 34,
    supportsLiveRouting: true,
    osrmEndpoint: 'https://router.project-osrm.org/route/v1/driving',
  },
];

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=800&q=80';

const overpassCache = new Map();
const routeCache = new Map();

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(km) {
  if (km == null || Number.isNaN(km)) return '—';
  if (km < 1) return `${Math.max(10, Math.round(km * 1000))} m`;
  return `${km.toFixed(km >= 10 ? 1 : 2)} km`;
}

export function formatDuration(seconds) {
  if (!seconds || Number.isNaN(seconds)) return '1 min';
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
}

export function formatArrivalTime(seconds) {
  const etaDate = new Date(Date.now() + Math.max(60, seconds) * 1000);
  return etaDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function detectUserLocation(options = {}) {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject({
        code: 'unsupported',
        message: 'GPS geolocation is not supported in this browser.',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
      },
      (error) => {
        const codeMap = {
          1: 'permission_denied',
          2: 'unavailable',
          3: 'timeout',
        };
        const msgMap = {
          1: 'Location access was denied. Select a Cambodia city or click anywhere on the map to set your starting point.',
          2: 'Unable to determine GPS position. Select a city preset or click the map to set your location.',
          3: 'GPS lookup timed out. You can retry or pick a starting location on the map.',
        };
        reject({
          code: codeMap[error.code] || 'unavailable',
          message: msgMap[error.code] || 'Unable to detect GPS location.',
        });
      },
      {
        enableHighAccuracy: true,
        timeout: options.timeout ?? 9000,
        maximumAge: options.maximumAge ?? 60000,
      }
    );
  });
}

function classifyCategory(rawCategory = '', name = '', description = '') {
  const haystack = `${rawCategory} ${name} ${description}`.toLowerCase();
  if (/cafe|coffee|bakery|espresso|tea house|roastery/.test(haystack)) return 'cafe';
  if (/restaurant|dining|food|cuisine|bistro|eatery|noodle|kitchen|grill|bar/.test(haystack)) return 'restaurant';
  if (/hotel|resort|hostel|guesthouse|guest house|villa|lodge|inn|accommodation|stay/.test(haystack)) return 'hotel';
  if (/temple|wat\b|pagoda|angkor|shrine|monastery|sanctuary|heritage/.test(haystack)) return 'temple';
  if (/park|garden|forest|waterfall|beach|island|nature|reserve|mountain|lake|eco/.test(haystack)) return 'park';
  return 'attraction';
}

function getCategoryDisplayLabel(categoryKey, originalName) {
  if (originalName && typeof originalName === 'string' && originalName.trim()) {
    return originalName.trim();
  }
  const map = {
    cafe: 'Cafe',
    restaurant: 'Restaurant',
    hotel: 'Hotel',
    temple: 'Temple & Heritage',
    park: 'Park & Nature',
    attraction: 'Attraction',
  };
  return map[categoryKey] || 'Attraction';
}

function resolveCoords(item) {
  const lat = Number(item.latitude ?? item.lat);
  const lng = Number(item.longitude ?? item.lon ?? item.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 && lng !== 0) {
    return { lat, lng, hasExactCoords: true };
  }

  const provName = String(
    item.province?.name || item.province_name || item.province || item.address || ''
  ).toLowerCase();

  for (const [key, coords] of Object.entries(PROVINCE_FALLBACK_COORDS)) {
    if (provName.includes(key)) {
      return { lat: coords.lat, lng: coords.lng, hasExactCoords: false };
    }
  }

  return null;
}

export function normalizeAngkorPlace(place) {
  const coords = resolveCoords(place);
  if (!coords) return null;

  const rawCat = place.category?.name || place.category_name || '';
  const categoryKey = classifyCategory(rawCat, place.name, place.description);

  return {
    id: `place-${place.id}`,
    rawId: place.id,
    source: 'angkor',
    entityType: 'place',
    detailPath: `/destinations/${place.id}`,
    name: place.name || 'Cambodian Destination',
    categoryKey,
    categoryLabel: getCategoryDisplayLabel(categoryKey, rawCat),
    address:
      place.address ||
      place.province?.name ||
      place.province_name ||
      'Cambodia',
    province: place.province?.name || place.province_name || '',
    rating: Number(place.rating) || 4.6,
    reviewsCount: Number(place.reviews_count) || 0,
    imageUrl: place.image_url || place.image || FALLBACK_IMAGE,
    description:
      place.description ||
      'Explore this cultural and scenic landmark across Cambodia.',
    price: place.price || null,
    lat: coords.lat,
    lng: coords.lng,
    hasExactCoords: coords.hasExactCoords,
  };
}

export function normalizeAngkorBusiness(biz) {
  const coords = resolveCoords(biz);
  if (!coords) return null;

  const rawCat = biz.category?.name || '';
  const categoryKey = classifyCategory(rawCat, biz.name, biz.description);

  return {
    id: `biz-${biz.id}`,
    rawId: biz.id,
    source: 'angkor',
    entityType: 'business',
    detailPath: `/businesses/${biz.id}`,
    name: biz.name || 'Local Partner',
    categoryKey,
    categoryLabel: getCategoryDisplayLabel(categoryKey, rawCat),
    address: biz.address || biz.province?.name || 'Cambodia',
    province: biz.province?.name || '',
    rating: Number(biz.rating) || 4.5,
    reviewsCount: Number(biz.review_count ?? biz.reviews_count) || 0,
    imageUrl: biz.cover_image_url || biz.image_url || FALLBACK_IMAGE,
    description:
      biz.description ||
      'Verified Cambodian hospitality partner offering local stays, dining, or tours.',
    price: biz.price_range || null,
    lat: coords.lat,
    lng: coords.lng,
    hasExactCoords: coords.hasExactCoords,
  };
}

export async function fetchAngkorCatalogPlaces() {
  const [placesRes, businessesRes] = await Promise.allSettled([
    travelService.getPlaces({ per_page: 100 }),
    travelService.getBusinesses({ per_page: 50 }),
  ]);

  const items = [];

  if (placesRes.status === 'fulfilled' && placesRes.value?.success) {
    const rawPlaces =
      placesRes.value.data?.places ||
      placesRes.value.data?.data ||
      placesRes.value.data ||
      [];
    if (Array.isArray(rawPlaces)) {
      rawPlaces.forEach((p) => {
        const normalized = normalizeAngkorPlace(p);
        if (normalized) items.push(normalized);
      });
    }
  }

  if (businessesRes.status === 'fulfilled' && businessesRes.value?.success) {
    const rawBusinesses =
      businessesRes.value.data?.businesses ||
      businessesRes.value.data?.data ||
      (Array.isArray(businessesRes.value.data) ? businessesRes.value.data : []);
    if (Array.isArray(rawBusinesses)) {
      rawBusinesses.forEach((b) => {
        const normalized = normalizeAngkorBusiness(b);
        if (normalized) items.push(normalized);
      });
    }
  }

  const anySucceeded =
    (placesRes.status === 'fulfilled' && Boolean(placesRes.value?.success)) ||
    (businessesRes.status === 'fulfilled' && Boolean(businessesRes.value?.success));

  return { items, backendReachable: anySucceeded };
}

function mapOsmTagsToCategory(tags = {}) {
  if (tags.amenity === 'cafe') return 'cafe';
  if (tags.amenity === 'restaurant') return 'restaurant';
  if (['hotel', 'guest_house', 'hostel', 'resort'].includes(tags.tourism)) return 'hotel';
  if (tags.amenity === 'place_of_worship' || tags.historic === 'temple') return 'temple';
  if (['park', 'garden', 'nature_reserve'].includes(tags.leisure) || tags.natural === 'beach') {
    return 'park';
  }
  return 'attraction';
}

export async function fetchNearbyOsmPlaces(lat, lng, radiusMeters = 5000) {
  const cacheKey = `${lat.toFixed(2)}:${lng.toFixed(2)}:${radiusMeters}`;
  if (overpassCache.has(cacheKey)) {
    return overpassCache.get(cacheKey);
  }

  const query = `
    [out:json][timeout:8];
    (
      node["amenity"~"^(cafe|restaurant|place_of_worship)$"]["name"](around:${radiusMeters},${lat},${lng});
      way["amenity"~"^(cafe|restaurant|place_of_worship)$"]["name"](around:${radiusMeters},${lat},${lng});
      node["tourism"~"^(hotel|guest_house|resort|attraction|museum|viewpoint)$"]["name"](around:${radiusMeters},${lat},${lng});
      way["tourism"~"^(hotel|guest_house|resort|attraction|museum|viewpoint)$"]["name"](around:${radiusMeters},${lat},${lng});
      node["leisure"~"^(park|garden)$"]["name"](around:${radiusMeters},${lat},${lng});
      way["leisure"~"^(park|garden)$"]["name"](around:${radiusMeters},${lat},${lng});
    );
    out center 45;
  `;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);

  try {
    const response = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Overpass HTTP ${response.status}`);
    }

    const json = await response.json();
    const elements = Array.isArray(json?.elements) ? json.elements : [];

    const mapped = elements
      .map((el) => {
        const elLat = el.lat ?? el.center?.lat;
        const elLng = el.lon ?? el.center?.lon;
        const tags = el.tags || {};
        if (!Number.isFinite(elLat) || !Number.isFinite(elLng) || !tags.name) {
          return null;
        }

        const categoryKey = mapOsmTagsToCategory(tags);
        const addressParts = [
          tags['addr:housenumber'],
          tags['addr:street'],
          tags['addr:suburb'] || tags['addr:district'],
          tags['addr:city'] || 'Cambodia',
        ].filter(Boolean);

        return {
          id: `osm-${el.type}-${el.id}`,
          rawId: el.id,
          source: 'osm',
          entityType: 'osm',
          detailPath: null,
          name: tags.name,
          categoryKey,
          categoryLabel: getCategoryDisplayLabel(categoryKey),
          address: addressParts.join(', '),
          province: tags['addr:city'] || '',
          rating: null,
          reviewsCount: 0,
          imageUrl: null,
          description:
            tags.description ||
            tags.cuisine
              ? `${getCategoryDisplayLabel(categoryKey)}${tags.cuisine ? ` • ${tags.cuisine.replace(/;/g, ', ')}` : ''} discovered nearby on OpenStreetMap.`
              : `${getCategoryDisplayLabel(categoryKey)} discovered nearby on OpenStreetMap.`,
          price: null,
          lat: Number(elLat),
          lng: Number(elLng),
          hasExactCoords: true,
        };
      })
      .filter(Boolean);

    overpassCache.set(cacheKey, mapped);
    return mapped;
  } finally {
    clearTimeout(timer);
  }
}

export function mergeAndDeduplicatePlaces(angkorPlaces, osmPlaces) {
  const merged = [...angkorPlaces];
  for (const osmItem of osmPlaces) {
    const osmName = osmItem.name.toLowerCase().trim();
    const duplicate = merged.some((existing) => {
      const distKm = haversineDistanceKm(existing.lat, existing.lng, osmItem.lat, osmItem.lng);
      const existingName = existing.name.toLowerCase().trim();
      return distKm < 0.12 && (existingName === osmName || existingName.includes(osmName) || osmName.includes(existingName));
    });
    if (!duplicate) {
      merged.push(osmItem);
    }
  }
  return merged;
}

function classifyOsrmRoutes(rawRoutes, modeConfig, options = {}) {
  const { isEstimated = false, estimationNote = '', providerLabel = 'OSRM Routing' } = options;

  const parsed = rawRoutes.map((route, idx) => {
    const distanceKm = (route.distance || 0) / 1000;
    let durationSeconds = route.duration || 0;

    if (modeConfig.key === 'motorcycle') {
      // Motorcycle on urban/inter-city Cambodian roads averages ~18% faster than car in city congestion
      durationSeconds = Math.max(60, Math.round(durationSeconds * 0.82));
    } else if (options.overrideSpeedKmh) {
      durationSeconds = Math.max(60, Math.round((distanceKm / options.overrideSpeedKmh) * 3600));
    }

    const coordinates = Array.isArray(route.geometry?.coordinates)
      ? route.geometry.coordinates.map(([lon, lat]) => [lat, lon])
      : [];

    return {
      rawIndex: idx,
      distanceKm,
      durationSeconds,
      coordinates,
      summary: route.legs?.[0]?.summary || '',
    };
  });

  if (parsed.length === 0) return [];

  let fastestIdx = 0;
  let shortestIdx = 0;
  parsed.forEach((r, idx) => {
    if (r.durationSeconds < parsed[fastestIdx].durationSeconds) fastestIdx = idx;
    if (r.distanceKm < parsed[shortestIdx].distanceKm) shortestIdx = idx;
  });

  let altCounter = 0;
  return parsed.map((r, idx) => {
    const isFastest = idx === fastestIdx;
    const isShortest = idx === shortestIdx;

    let kind = 'alternative';
    let label = `Alternative Route ${++altCounter}`;
    if (isFastest && isShortest) {
      kind = 'fastest';
      label = 'Fastest & Shortest Route';
    } else if (isFastest) {
      kind = 'fastest';
      label = 'Fastest Route';
    } else if (isShortest) {
      kind = 'shortest';
      label = 'Shortest Route';
    }

    return {
      id: `${modeConfig.key}-${kind}-${idx}`,
      kind,
      label,
      isFastest,
      isShortest,
      distanceKm: r.distanceKm,
      durationSeconds: r.durationSeconds,
      etaText: formatArrivalTime(r.durationSeconds),
      coordinates: r.coordinates,
      summary: r.summary,
      providerLabel,
      isEstimated,
      estimationNote,
    };
  });
}

async function queryOsrm(baseEndpoint, origin, destination) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const url = `${baseEndpoint}/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&alternatives=3`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Routing HTTP ${res.status}`);
    const data = await res.json();
    if (data.code !== 'Ok' || !Array.isArray(data.routes) || data.routes.length === 0) {
      throw new Error(data.message || 'No routes returned');
    }
    return data.routes;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchSmartRoutes(origin, destination, modeKey = 'car') {
  const modeConfig = TRANSPORT_MODES.find((m) => m.key === modeKey) || TRANSPORT_MODES[3];
  const cacheKey = `${modeKey}:${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}->${destination.lat.toFixed(4)},${destination.lng.toFixed(4)}`;
  if (routeCache.has(cacheKey)) {
    return routeCache.get(cacheKey);
  }

  let result = null;

  try {
    const rawRoutes = await queryOsrm(modeConfig.osrmEndpoint, origin, destination);
    const routes = classifyOsrmRoutes(rawRoutes, modeConfig, {
      isEstimated: Boolean(modeConfig.isEtaEstimated),
      estimationNote: modeConfig.isEtaEstimated
        ? 'Motorcycle profile uses live OSRM road geometry with estimated motorcycle travel time.'
        : '',
      providerLabel:
        modeKey === 'walking'
          ? 'OpenStreetMap Foot Routing'
          : modeKey === 'bicycle'
            ? 'OpenStreetMap Bicycle Routing'
            : 'OSRM Road Routing',
    });

    result = {
      mode: modeKey,
      routes,
      isEstimated: Boolean(modeConfig.isEtaEstimated),
      isOfflineFallback: false,
      notice: modeConfig.isEtaEstimated
        ? 'Motorcycle routes use the live road network with estimated motorbike speed & ETA.'
        : null,
    };
  } catch {
    // Secondary fallback for walking/bicycle: try car road network with mode speed estimation
    if (modeKey === 'walking' || modeKey === 'bicycle') {
      try {
        const roadRoutes = await queryOsrm('https://router.project-osrm.org/route/v1/driving', origin, destination);
        const routes = classifyOsrmRoutes(roadRoutes, modeConfig, {
          isEstimated: true,
          overrideSpeedKmh: modeConfig.speedKmh,
          estimationNote: `Dedicated ${modeConfig.label.toLowerCase()} routing was unavailable; showing road corridor with estimated ${modeConfig.label.toLowerCase()} ETA.`,
          providerLabel: 'OSRM Road Network (Estimated ETA)',
        });

        result = {
          mode: modeKey,
          routes,
          isEstimated: true,
          isOfflineFallback: false,
          notice: `Live ${modeConfig.label.toLowerCase()} routing server was busy; showing road path with estimated ${modeConfig.label.toLowerCase()} travel time.`,
        };
      } catch {
        // Fall through to offline geodesic estimation
      }
    }

    if (!result) {
      const straightKm = haversineDistanceKm(origin.lat, origin.lng, destination.lat, destination.lng);
      // Apply typical 1.25x road detour multiplier for realistic offline estimation
      const estimatedKm = straightKm * 1.25;
      const estimatedSec = Math.max(60, Math.round((estimatedKm / modeConfig.speedKmh) * 3600));

      result = {
        mode: modeKey,
        isEstimated: true,
        isOfflineFallback: true,
        notice: 'Live routing service unreachable — showing direct path with estimated distance and travel time.',
        routes: [
          {
            id: `${modeKey}-estimated-0`,
            kind: 'fastest',
            label: 'Estimated Direct Route',
            isFastest: true,
            isShortest: true,
            distanceKm: estimatedKm,
            durationSeconds: estimatedSec,
            etaText: formatArrivalTime(estimatedSec),
            coordinates: [
              [origin.lat, origin.lng],
              [destination.lat, destination.lng],
            ],
            summary: 'Direct estimated path',
            providerLabel: 'Estimated (Offline Fallback)',
            isEstimated: true,
            estimationNote: 'Routing API unreachable; travel time and distance are estimated.',
          },
        ],
      };
    }
  }

  routeCache.set(cacheKey, result);
  return result;
}

export function applySpeedToRouteResult(routeResult, customSpeedKmh = 0) {
  if (!routeResult) return null;
  const speed = Number(customSpeedKmh) || 0;
  if (speed <= 0) return routeResult;

  const updatedRoutes = (routeResult.routes || []).map((route) => {
    const durationSeconds = Math.max(60, Math.round((route.distanceKm / speed) * 3600));
    return {
      ...route,
      durationSeconds,
      etaText: formatArrivalTime(durationSeconds),
      isEstimated: true,
      estimationNote: `Travel time estimated using your selected speed (${speed} km/h).`,
    };
  });

  return {
    ...routeResult,
    routes: updatedRoutes,
    isEstimated: true,
    notice: `Travel time and arrival are estimated using your custom speed of ${speed} km/h.`,
  };
}
