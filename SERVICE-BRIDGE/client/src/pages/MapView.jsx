import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useLang } from '../i18n/LanguageContext.jsx';

export default function MapView({ center, centerLabel, items = [] }) {
  const { t } = useLang();
  const resolvedCenterLabel = centerLabel || t('searchCentre');
  const ref = useRef(null);
  const mapRef = useRef(null);
  const isTouch = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const [interactive, setInteractive] = useState(!isTouch);

  useEffect(() => {
    if (!ref.current || center?.lat == null || center?.lng == null) return;

    const map = L.map(ref.current, {
      scrollWheelZoom: false,
      dragging: !isTouch,
      touchZoom: !isTouch,
    }).setView([center.lat, center.lng], 13);
    mapRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    L.circleMarker([center.lat, center.lng], {
      radius: 8,
      color: '#1d4ed8',
      fillColor: '#3b82f6',
      fillOpacity: 0.9,
      weight: 2,
    })
      .addTo(map)
      .bindPopup(`<strong>${String(resolvedCenterLabel).replace(/[<>&]/g, '')}</strong>`);

    items.forEach((i) => {
      const coords = i.location?.coordinates;
      if (!Array.isArray(coords) || coords.length < 2) return;
      const [lng, lat] = coords;
      const popupEl = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = i.name || t('professional');
      popupEl.appendChild(strong);
      if (i.subtitle) {
        popupEl.appendChild(document.createElement('br'));
        popupEl.appendChild(document.createTextNode(i.subtitle));
      }
      if (i.distanceKm != null) {
        popupEl.appendChild(document.createElement('br'));
        popupEl.appendChild(document.createTextNode(`${i.distanceKm} ${t('kmAway')}`));
      }
      L.circleMarker([lat, lng], {
        radius: 8,
        color: '#114835',
        fillColor: '#165B43',
        fillOpacity: 0.9,
        weight: 2,
      })
        .addTo(map)
        .bindPopup(popupEl);
    });

    return () => {
      mapRef.current = null;
      map.remove();
    };
  }, [center?.lat, center?.lng, resolvedCenterLabel, items, isTouch, t]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (interactive) {
      map.dragging.enable();
      map.touchZoom.enable();
    } else {
      map.dragging.disable();
      map.touchZoom.disable();
    }
  }, [interactive]);

  return (
    <div style={{ position: 'relative' }}>
      <div ref={ref} style={{ height: 360, borderRadius: 16, overflow: 'hidden', zIndex: 0 }} />
      {isTouch && (
        <button
          type="button"
          className="btn ghost"
          onClick={() => setInteractive((v) => !v)}
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            zIndex: 400,
            minHeight: 34,
            padding: '5px 11px',
            fontSize: 12,
            boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
          }}
        >
          {interactive ? t('lockMapScroll') : t('moveMap')}
        </button>
      )}
    </div>
  );
}
