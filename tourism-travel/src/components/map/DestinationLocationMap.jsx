import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, LocateFixed, Navigation, ExternalLink } from 'lucide-react';
import { normalizeAngkorPlace } from '../../services/smartMapService';

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const EXACT_ZOOM = 15;
const APPROX_ZOOM = 11;

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseCoordinateString(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const match = raw.match(
    /(-?\d+(?:\.\d+)?)\s*°?\s*([NS])?\s*[,;\s]+\s*(-?\d+(?:\.\d+)?)\s*°?\s*([EW])?/i
  );
  if (!match) return null;

  let lat = Number(match[1]);
  let lng = Number(match[3]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  if (match[2]?.toUpperCase() === 'S') lat = -Math.abs(lat);
  if (match[4]?.toUpperCase() === 'W') lng = -Math.abs(lng);
  if (lat === 0 && lng === 0) return null;

  return { lat, lng };
}

function resolveDestinationPoint(place) {
  if (!place) return null;

  const normalized = normalizeAngkorPlace(place);
  if (normalized?.hasExactCoords) {
    return normalized;
  }

  const parsed = parseCoordinateString(place.coordinates);
  if (parsed) {
    return {
      ...(normalized || {}),
      name: place.name || 'Cambodian Destination',
      categoryLabel:
        place.category?.name ||
        (typeof place.category === 'string' ? place.category : place.category_name) ||
        'Heritage & Cultural',
      address:
        place.location ||
        place.address ||
        place.province?.name ||
        place.province_name ||
        'Cambodia',
      lat: parsed.lat,
      lng: parsed.lng,
      hasExactCoords: true,
    };
  }

  return normalized;
}

function createDestinationPinIcon(label = 'D') {
  const letter = escapeHtml(String(label).charAt(0).toUpperCase() || 'D');
  return L.divIcon({
    className: 'destination-map-pin-icon',
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    popupAnchor: [0, -19],
    html: `
      <div style="
        width:38px;
        height:38px;
        border-radius:9999px;
        background:#002D62;
        border:3px solid #ffffff;
        box-shadow:0 0 0 5px rgba(0, 45, 98, 0.22), 0 4px 12px rgba(15, 23, 42, 0.35);
        display:flex;
        align-items:center;
        justify-content:center;
        color:#ffffff;
        font-weight:800;
        font-size:14px;
        font-family:Inter,sans-serif;
      ">
        ${letter}
      </div>
    `,
  });
}

export default function DestinationLocationMap({ place }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerLayerRef = useRef(null);

  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );

  const point = useMemo(() => resolveDestinationPoint(place), [place]);

  // Sync map tile filter with Light / Dark mode toggle
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    containerRef.current.classList.toggle('smart-map-dark', isDark);
  }, [isDark]);

  // Initialize Leaflet map and render destination marker
  useEffect(() => {
    if (!containerRef.current || !point) return undefined;

    if (mapRef.current && mapRef.current.getContainer() !== containerRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
    }

    if (!mapRef.current) {
      const map = L.map(containerRef.current, {
        center: [point.lat, point.lng],
        zoom: point.hasExactCoords ? EXACT_ZOOM : APPROX_ZOOM,
        zoomControl: false,
        scrollWheelZoom: false,
      });

      L.control.zoom({ position: 'bottomright' }).addTo(map);

      L.tileLayer(OSM_TILES, {
        attribution: TILE_ATTRIBUTION,
        maxZoom: 19,
      }).addTo(map);

      const markerLayer = L.layerGroup().addTo(map);

      mapRef.current = map;
      markerLayerRef.current = markerLayer;
    }

    const map = mapRef.current;
    const markerLayer = markerLayerRef.current;
    const targetZoom = point.hasExactCoords ? EXACT_ZOOM : APPROX_ZOOM;

    map.setView([point.lat, point.lng], targetZoom, { animate: false });
    markerLayer.clearLayers();

    const marker = L.marker([point.lat, point.lng], {
      icon: createDestinationPinIcon(point.categoryLabel || point.name),
    });

    marker.bindPopup(`
      <div style="font-family:Inter,sans-serif;min-width:170px;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#2563eb;">
          ${escapeHtml(point.categoryLabel)}
        </div>
        <div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:2px;">
          ${escapeHtml(point.name)}
        </div>
        <div style="font-size:11px;color:#64748b;margin-top:2px;">
          ${escapeHtml(point.address)}
        </div>
      </div>
    `);

    marker.addTo(markerLayer);

    return undefined;
  }, [point]);

  // Clean up map instance on unmount
  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerLayerRef.current = null;
      }
    };
  }, []);

  if (!point) return null;

  const formattedCoords =
    place?.coordinates ||
    `${Math.abs(point.lat).toFixed(4)}° ${point.lat >= 0 ? 'N' : 'S'}, ${Math.abs(point.lng).toFixed(4)}° ${point.lng >= 0 ? 'E' : 'W'}`;

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${point.lat},${point.lng}`)}`;

  const handleRecenter = () => {
    if (!mapRef.current) return;
    mapRef.current.flyTo([point.lat, point.lng], point.hasExactCoords ? EXACT_ZOOM : APPROX_ZOOM, {
      duration: 0.45,
    });
  };

  return (
    <div className="p-6 rounded-md bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <MapPin size={17} className="text-[#002D62] dark:text-blue-400 shrink-0" />
              <span>Location & Map</span>
            </h3>
            {!point.hasExactCoords && (
              <span className="px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-[10px] font-bold">
                Approximate Area
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
            {point.address} • <span className="font-mono text-[11px]">{formattedCoords}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/smart-map"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800 hover:bg-slate-100 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition"
          >
            <Navigation size={13} className="text-[#002D62] dark:text-blue-400" />
            <span>Open Smart Map</span>
          </Link>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#002D62] hover:bg-[#001f44] text-white text-xs font-semibold transition shadow-xs"
          >
            <span>Get Directions</span>
            <ExternalLink size={12} />
          </a>
        </div>
      </div>

      <div className="relative w-full h-[280px] sm:h-[340px] rounded-md overflow-hidden border border-slate-200 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-800 z-0">
        <div ref={containerRef} className="w-full h-full" />

        <button
          type="button"
          onClick={handleRecenter}
          title="Recenter on destination"
          className="absolute top-3 right-3 z-[400] p-2 rounded-md bg-white/95 dark:bg-zinc-900/95 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 border border-slate-200 dark:border-zinc-700 shadow-md transition cursor-pointer"
        >
          <LocateFixed size={15} className="text-[#002D62] dark:text-blue-400" />
        </button>
      </div>
    </div>
  );
}
