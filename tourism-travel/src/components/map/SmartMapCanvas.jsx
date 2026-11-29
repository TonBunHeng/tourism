import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Maximize2, Crosshair } from 'lucide-react';

const CATEGORY_COLORS = {
  cafe: '#b45309',
  restaurant: '#e11d48',
  hotel: '#4f46e5',
  temple: '#d97706',
  attraction: '#002D62',
  park: '#059669',
};

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createPinIcon(place, isSelected) {
  const color = CATEGORY_COLORS[place.categoryKey] || CATEGORY_COLORS.attraction;
  const size = isSelected ? 36 : 28;
  const ring = isSelected ? '0 0 0 4px rgba(37, 99, 235, 0.35)' : '0 3px 10px rgba(15, 23, 42, 0.35)';

  return L.divIcon({
    className: 'smart-map-pin-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
    html: `
      <div style="
        width:${size}px;
        height:${size}px;
        border-radius:9999px;
        background:${color};
        border:2.5px solid #ffffff;
        box-shadow:${ring};
        display:flex;
        align-items:center;
        justify-content:center;
        color:#ffffff;
        font-weight:800;
        font-size:${isSelected ? 13 : 11}px;
        transition:transform 0.15s ease;
        transform:${isSelected ? 'scale(1.08)' : 'scale(1)'};
      ">
        ${escapeHtml((place.categoryLabel || place.name || 'P').charAt(0).toUpperCase())}
      </div>
    `,
  });
}

function createUserLocationIcon() {
  return L.divIcon({
    className: 'smart-map-user-icon',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `
      <div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
        <span style="
          position:absolute;
          width:24px;
          height:24px;
          border-radius:9999px;
          background:rgba(37, 99, 235, 0.25);
          border:1px solid rgba(37, 99, 235, 0.45);
        "></span>
        <span style="
          width:12px;
          height:12px;
          border-radius:9999px;
          background:#2563eb;
          border:2.5px solid #ffffff;
          box-shadow:0 2px 6px rgba(0,0,0,0.35);
        "></span>
      </div>
    `,
  });
}

export default function SmartMapCanvas({
  userLocation,
  places = [],
  selectedPlace = null,
  routes = [],
  selectedRouteId = null,
  isPickingOrigin = false,
  onTogglePickOrigin,
  onPickOriginCoords,
  onSelectPlace,
  onStartNavigation,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const userLayerRef = useRef(null);
  const routesLayerRef = useRef(null);

  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  // Sync map tiles with Angkor Verse Light / Dark mode toggle
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const initialCenter = userLocation
      ? [userLocation.lat, userLocation.lng]
      : [11.5564, 104.9282];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: 13,
      zoomControl: false,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const tileLayer = L.tileLayer(OSM_TILES, {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 19,
    }).addTo(map);

    const routesLayer = L.layerGroup().addTo(map);
    const markersLayer = L.layerGroup().addTo(map);
    const userLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tileLayer;
    routesLayerRef.current = routesLayer;
    markersLayerRef.current = markersLayer;
    userLayerRef.current = userLayer;

    return () => {
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      routesLayerRef.current = null;
      markersLayerRef.current = null;
      userLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update map container dark class when dark mode toggles
  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.classList.toggle('smart-map-dark', isDark);
  }, [isDark]);

  // Handle click-to-set origin mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return undefined;

    const handleClick = (e) => {
      if (isPickingOrigin && onPickOriginCoords) {
        onPickOriginCoords({ lat: e.latlng.lat, lng: e.latlng.lng });
      }
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [isPickingOrigin, onPickOriginCoords]);

  // Render user location marker
  useEffect(() => {
    const layer = userLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();
    if (!userLocation) return;

    const marker = L.marker([userLocation.lat, userLocation.lng], {
      icon: createUserLocationIcon(),
      zIndexOffset: 1000,
    });

    marker.bindTooltip('Your Location', { direction: 'top', offset: [0, -10] });
    marker.addTo(layer);

    if (routes.length === 0 && !selectedPlace) {
      map.setView([userLocation.lat, userLocation.lng], Math.max(map.getZoom(), 13), { animate: true });
    }
  }, [userLocation, routes.length, selectedPlace]);

  // Render place markers
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;

    layer.clearLayers();
    places.forEach((place) => {
      const isSelected = selectedPlace?.id === place.id;
      const marker = L.marker([place.lat, place.lng], {
        icon: createPinIcon(place, isSelected),
        zIndexOffset: isSelected ? 900 : 100,
      });

      const ratingHtml = place.rating
        ? `<div style="font-size:11px;font-weight:700;color:#d97706;margin-top:2px;">★ ${Number(place.rating).toFixed(1)}</div>`
        : '';

      const popupContainer = document.createElement('div');
      popupContainer.style.minWidth = '190px';
      popupContainer.innerHTML = `
        <div style="font-family:Inter,sans-serif;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#2563eb;">
            ${escapeHtml(place.categoryLabel)}
          </div>
          <div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:2px;">
            ${escapeHtml(place.name)}
          </div>
          <div style="font-size:11px;color:#64748b;margin-top:2px;">
            ${escapeHtml(place.address)}
          </div>
          ${ratingHtml}
          <button data-nav-btn="1" style="
            margin-top:8px;
            width:100%;
            padding:6px 10px;
            border-radius:6px;
            background:#002D62;
            color:#ffffff;
            border:none;
            font-size:11px;
            font-weight:700;
            cursor:pointer;
          ">Navigate Here</button>
        </div>
      `;

      const navBtn = popupContainer.querySelector('[data-nav-btn="1"]');
      if (navBtn) {
        navBtn.addEventListener('click', () => {
          onSelectPlace?.(place);
          onStartNavigation?.(place);
          marker.closePopup();
        });
      }

      marker.bindPopup(popupContainer);
      marker.on('click', () => {
        onSelectPlace?.(place);
      });

      marker.addTo(layer);
    });
  }, [places, selectedPlace, onSelectPlace, onStartNavigation]);

  // Pan smoothly to selected place when no route is drawn
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPlace || routes.length > 0) return;
    map.flyTo([selectedPlace.lat, selectedPlace.lng], Math.max(map.getZoom(), 14), {
      duration: 0.55,
    });
  }, [selectedPlace, routes.length]);

  // Draw route polylines and fit bounds
  useEffect(() => {
    const layer = routesLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();
    if (!routes || routes.length === 0) return;

    // Draw non-selected routes underneath
    routes
      .filter((r) => r.id !== selectedRouteId)
      .forEach((route) => {
        if (!route.coordinates?.length) return;
        L.polyline(route.coordinates, {
          color: isDark ? '#64748b' : '#94a3b8',
          weight: 4,
          opacity: 0.65,
          dashArray: '6, 8',
        }).addTo(layer);
      });

    // Draw active route on top
    const activeRoute = routes.find((r) => r.id === selectedRouteId) || routes[0];
    if (activeRoute?.coordinates?.length) {
      const polyline = L.polyline(activeRoute.coordinates, {
        color: isDark ? '#3b82f6' : '#002D62',
        weight: 6,
        opacity: 0.92,
        dashArray: activeRoute.isOfflineFallback ? '8, 8' : undefined,
      }).addTo(layer);

      const bounds = polyline.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 });
      }
    }
  }, [routes, selectedRouteId, isDark]);

  const handleRecenterUser = () => {
    if (!mapRef.current || !userLocation) return;
    mapRef.current.flyTo([userLocation.lat, userLocation.lng], 14, { duration: 0.5 });
  };

  const handleFitRoute = () => {
    const map = mapRef.current;
    if (!map || routes.length === 0) return;
    const activeRoute = routes.find((r) => r.id === selectedRouteId) || routes[0];
    if (activeRoute?.coordinates?.length) {
      const bounds = L.latLngBounds(activeRoute.coordinates);
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 });
      }
    }
  };

  return (
    <div className="smart-map-container relative w-full h-full min-h-[420px] lg:min-h-[680px] rounded-md overflow-hidden border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-900 shadow-sm z-0">
      <div
        ref={containerRef}
        className={`w-full h-full min-h-[420px] lg:min-h-[680px] ${isPickingOrigin ? 'cursor-crosshair' : ''}`}
      />

      {/* Picking origin banner */}
      {isPickingOrigin && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[400] px-3.5 py-2 rounded-full bg-[#002D62] text-white text-xs font-bold shadow-lg flex items-center gap-2 whitespace-nowrap">
          <Crosshair size={14} />
          <span>Click anywhere on the map to set your starting location</span>
        </div>
      )}

      {/* Top-right floating map controls */}
      <div className="absolute top-3 right-3 z-[400] flex flex-col gap-2">
        <button
          type="button"
          onClick={handleRecenterUser}
          title="Center on my location"
          className="p-2.5 rounded-md bg-white/95 dark:bg-zinc-900/95 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700 shadow-md transition cursor-pointer"
        >
          <LocateFixed size={16} className="text-blue-600 dark:text-blue-400" />
        </button>

        {onTogglePickOrigin && (
          <button
            type="button"
            onClick={onTogglePickOrigin}
            title="Click map to set starting point"
            className={`p-2.5 rounded-md border shadow-md transition cursor-pointer ${
              isPickingOrigin
                ? 'bg-[#002D62] text-white border-[#002D62]'
                : 'bg-white/95 dark:bg-zinc-900/95 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 border-slate-200 dark:border-zinc-700'
            }`}
          >
            <Crosshair size={16} />
          </button>
        )}

        {routes.length > 0 && (
          <button
            type="button"
            onClick={handleFitRoute}
            title="Fit route to screen"
            className="p-2.5 rounded-md bg-white/95 dark:bg-zinc-900/95 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700 shadow-md transition cursor-pointer"
          >
            <Maximize2 size={16} />
          </button>
        )}
      </div>

      {/* Category Color Legend */}
      <div className="hidden sm:flex flex-wrap items-center gap-2.5 absolute bottom-3 left-3 z-[400] px-3 py-1.5 rounded-md bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md border border-slate-200/80 dark:border-zinc-800 text-[10px] font-semibold text-slate-700 dark:text-zinc-300 shadow-sm">
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#2563eb]" /> You</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#b45309]" /> Cafe</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#e11d48]" /> Dining</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#4f46e5]" /> Hotel</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#d97706]" /> Temple</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#059669]" /> Park</span>
        <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-[#002D62]" /> Attraction</span>
      </div>
    </div>
  );
}
