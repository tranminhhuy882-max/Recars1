import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { api, apiFileUrl } from '../../services/api';
import { DELIVERY_ORIGIN_POINT } from '../../../../shared/delivery.mjs';
import './deliveryMap.css';

const attribution = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors | <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> | <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a>';
const pinIcon = L.divIcon({ className: 'delivery-map-pin', html: '<span></span>', iconSize: [30, 38], iconAnchor: [15, 38] });

export default function DeliveryMap({ point, onPointChange, onSuggestedAddress, routeGeometry, disabled = false, readOnly = false }) {
  const canvas = useRef(null), mapRef = useRef(null), markerRef = useRef(null), routeRef = useRef(null), tileRef = useRef(null);
  const callbacks = useRef({ onPointChange, onSuggestedAddress, disabled, readOnly });
  callbacks.current = { onPointChange, onSuggestedAddress, disabled, readOnly };
  const [config, setConfig] = useState(null), [configError, setConfigError] = useState(''), [retry, setRetry] = useState(0);
  const [tileError, setTileError] = useState(false);
  const [query, setQuery] = useState(''), [results, setResults] = useState([]), [searchBusy, setSearchBusy] = useState(false), [searchError, setSearchError] = useState('');
  const [addressLabel, setAddressLabel] = useState(''), [reverseBusy, setReverseBusy] = useState(false);
  const [coordinateText, setCoordinateText] = useState(''), [coordinateError, setCoordinateError] = useState('');
  const searchRequest = useRef(null), searchSequence = useRef(0);

  useEffect(() => {
    const request = new AbortController();
    setConfigError('');
    api('/delivery/map', { signal: request.signal }).then(setConfig).catch((error) => { if (!request.signal.aborted) setConfigError(error.message); });
    return () => request.abort();
  }, [retry]);

  useEffect(() => {
    if (!config || !canvas.current) return;
    const origin = config.originPoint || DELIVERY_ORIGIN_POINT;
    const map = L.map(canvas.current, { scrollWheelZoom: false, maxZoom: 19, minZoom: 5 }).setView([origin.latitude, origin.longitude], 12);
    mapRef.current = map;
    const layer = L.tileLayer(apiFileUrl('/delivery/tiles/{z}/{x}/{y}.png'), { attribution, maxZoom: 19, crossOrigin: 'use-credentials' }).addTo(map);
    tileRef.current = layer;
    let loaded = 0, failed = 0;
    layer.on('loading', () => { loaded = 0; failed = 0; });
    layer.on('tileload', () => { loaded++; });
    layer.on('tileerror', () => { failed++; setTileError(true); });
    layer.on('load', () => setTileError(failed > 0 && loaded === 0));
    if (config.freeZone) L.geoJSON(config.freeZone, { interactive: false, style: { color: '#3b8861', weight: 2, fillColor: '#79c79d', fillOpacity: .16 } }).addTo(map);
    L.circleMarker([origin.latitude, origin.longitude], { radius: 7, color: '#fff', weight: 3, fillColor: '#6c4ab5', fillOpacity: 1 })
      .addTo(map).bindTooltip('Đại học Quy Nhơn · Điểm xuất phát');
    map.on('click', (event) => {
      if (!callbacks.current.disabled && !callbacks.current.readOnly)
        callbacks.current.onPointChange?.({ latitude: event.latlng.lat, longitude: event.latlng.lng });
    });
    let resizeFrame;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        map.invalidateSize({ pan: false });
        const route = routeRef.current, marker = markerRef.current;
        if (route?.getBounds().isValid()) {
          const bounds = route.getBounds().extend([origin.latitude, origin.longitude]);
          if (marker) bounds.extend(marker.getLatLng());
          map.fitBounds(bounds, { padding: [35, 35], maxZoom: 16, animate: false });
        } else if (marker) map.panTo(marker.getLatLng(), { animate: false });
      });
    });
    observer.observe(canvas.current);
    return () => { observer.disconnect(); cancelAnimationFrame(resizeFrame); map.remove(); mapRef.current = null; markerRef.current = null; routeRef.current = null; tileRef.current = null; };
  }, [config]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!point) { markerRef.current?.remove(); markerRef.current = null; return; }
    const location = [point.latitude, point.longitude];
    if (!markerRef.current) {
      const marker = L.marker(location, { icon: pinIcon, draggable: !readOnly && !disabled, autoPan: true,
        title: readOnly ? 'Điểm giao xe đã xác nhận' : 'Điểm nhận xe; kéo ghim để thay đổi', alt: 'Ghim nhận xe' }).addTo(map);
      marker.on('dragend', () => {
        if (!callbacks.current.disabled && !callbacks.current.readOnly) {
          const position = marker.getLatLng();
          callbacks.current.onPointChange?.({ latitude: position.lat, longitude: position.lng });
        }
      });
      markerRef.current = marker;
    } else markerRef.current.setLatLng(location);
    if (readOnly || disabled) markerRef.current.dragging?.disable(); else markerRef.current.dragging?.enable();
    if (!map.getBounds().contains(location)) map.setView(location, 15);
  }, [config, point, readOnly, disabled]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    routeRef.current?.remove(); routeRef.current = null;
    if (routeGeometry) {
      const layer = L.geoJSON(routeGeometry, { interactive: false, style: { color: '#1475ae', weight: 5, opacity: .85 } }).addTo(map);
      routeRef.current = layer;
      if (layer.getBounds().isValid()) {
        const bounds = layer.getBounds();
        if (point) bounds.extend([point.latitude, point.longitude]);
        bounds.extend([config.originPoint.latitude, config.originPoint.longitude]);
        map.fitBounds(bounds, { padding: [35, 35], maxZoom: 16, animate: false });
      }
    } else if (readOnly && point) map.setView([point.latitude, point.longitude], 15);
  }, [config, routeGeometry, readOnly, point]);

  useEffect(() => {
    setAddressLabel('');
    if (!point || readOnly) { setReverseBusy(false); return; }
    const request = new AbortController();
    setReverseBusy(true);
    const timer = setTimeout(() => {
      api('/delivery/reverse', { method: 'POST', body: { deliveryPoint: point }, signal: request.signal }).then((result) => {
        if (request.signal.aborted) return;
        setAddressLabel(result.address);
        if (result.address) callbacks.current.onSuggestedAddress?.(result.address);
      }).catch(() => { /* Ghim vẫn hợp lệ để khách nhập địa chỉ và thử báo phí; không thay bằng tâm khu vực. */ })
        .finally(() => { if (!request.signal.aborted) setReverseBusy(false); });
    }, 500);
    return () => { clearTimeout(timer); request.abort(); };
  }, [point, readOnly]);
  useEffect(() => () => { searchSequence.current++; searchRequest.current?.abort(); }, []);

  const search = async () => {
    searchRequest.current?.abort();
    const current = ++searchSequence.current, request = new AbortController(); searchRequest.current = request;
    setSearchBusy(true); setSearchError(''); setResults([]);
    try {
      const result = await api('/delivery/search?text=' + encodeURIComponent(query.trim()), { signal: request.signal });
      if (current !== searchSequence.current) return;
      setResults(result.locations);
      if (!result.locations.length) setSearchError('Chưa tìm thấy địa điểm khớp tên. Bạn vẫn có thể phóng to bản đồ và bấm đúng nơi nhận xe.');
    } catch (error) { if (current === searchSequence.current) setSearchError(error.message); }
    finally { if (current === searchSequence.current) setSearchBusy(false); }
  };
  const chooseResult = (result) => {
    if (disabled) return;
    setResults([]);
    mapRef.current?.setView([result.latitude, result.longitude], result.navigational ? 14 : 17);
    onPointChange(result.navigational ? null : { latitude: result.latitude, longitude: result.longitude });
    if (!result.navigational) onSuggestedAddress?.(result.address);
  };
  const placeCoordinate = () => {
    const match = coordinateText.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (!match || Math.abs(Number(match[1])) > 90 || Math.abs(Number(match[2])) > 180) { setCoordinateError('Nhập vĩ độ, kinh độ hợp lệ, ví dụ 13.76, 109.22.'); return; }
    setCoordinateError('');
    const value = { latitude: Number(match[1]), longitude: Number(match[2]) };
    onPointChange(value); mapRef.current?.setView([value.latitude, value.longitude], 16);
  };

  return <div className="delivery-map">
    {!readOnly && <div className="delivery-map-search">
      <label className="field"><span>Tìm khu vực hoặc địa điểm</span><input value={query} maxLength={300} placeholder="Ví dụ: Tuy Phước, An Nhơn…" disabled={disabled}
        onChange={(event) => { searchSequence.current++; searchRequest.current?.abort(); setSearchBusy(false); setQuery(event.target.value); setResults([]); setSearchError(''); }}
        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (query.trim().length >= 3 && !searchBusy && !disabled) search(); } }} /></label>
      <button type="button" className="btn outline" disabled={query.trim().length < 3 || searchBusy || disabled} onClick={search}>{searchBusy ? 'Đang tìm…' : 'Tìm trên bản đồ'}</button>
      {searchError && <p className="small-text" role="status">{searchError}</p>}
      {results.length > 0 && <ul className="delivery-map-results" aria-label="Địa điểm gợi ý">{results.map((result) => <li key={result.key}>
        <button type="button" disabled={disabled} onClick={() => chooseResult(result)}><strong>{result.address}</strong><span>{result.note}</span></button>
      </li>)}</ul>}
    </div>}
    {!config && !configError && <p className="small-text" role="status">Đang tải bản đồ…</p>}
    {configError && <p className="error" role="alert">{configError} <button type="button" className="text-link" onClick={() => setRetry((value) => value + 1)}>Thử tải lại</button></p>}
    <div ref={canvas} className="delivery-map-canvas" role="region" aria-label={readOnly ? 'Bản đồ nơi giao xe đã xác nhận' : 'Bản đồ chọn điểm nhận xe; dùng phím mũi tên để di chuyển'} />
    {tileError && <p className="error small-text" role="alert">Chưa tải được nền bản đồ. <button type="button" className="text-link" onClick={() => { setTileError(false); tileRef.current?.redraw(); }}>Thử lại</button></p>}
    <div className="delivery-map-legend"><span><i className="free-zone-key" />Vùng giao miễn phí</span><span><i className="origin-key" />Điểm xuất phát</span><span><i className="route-key" />Tuyến ô tô</span></div>
    {!readOnly && <>
      <p className="small-text">Bấm trên bản đồ hoặc kéo ghim đến đúng nơi nhận xe. Gợi ý địa chỉ có thể chưa chính xác đến số nhà.</p>
      <button type="button" className="text-link" disabled={disabled || !config} onClick={() => {
        const center = mapRef.current?.getCenter();
        if (center) onPointChange({ latitude: center.lat, longitude: center.lng });
      }}>Đặt ghim ở giữa bản đồ</button>
      <p className="delivery-map-position small-text" role="status">{point ? `Ghim đã chọn: ${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}` : 'Chưa chọn điểm nhận xe.'}</p>
      {reverseBusy && <p className="small-text" role="status">Đang tra địa chỉ gần ghim…</p>}
      {addressLabel && <p className="small-text muted">Địa chỉ gợi ý từ ghim: {addressLabel}</p>}
      <details className="small-text delivery-map-coordinates"><summary>Nhập tọa độ nếu cần</summary>
        <label className="field"><span>Vĩ độ, kinh độ</span><input value={coordinateText} onChange={(event) => setCoordinateText(event.target.value)} placeholder="Ví dụ: 13.76, 109.22" disabled={disabled} maxLength={60}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (!disabled && coordinateText.trim()) placeCoordinate(); } }} /></label>
        <button type="button" className="btn outline" disabled={disabled || !coordinateText.trim()} onClick={placeCoordinate}>Đặt ghim theo tọa độ</button>
        {coordinateError && <p className="error" role="alert">{coordinateError}</p>}
      </details>
    </>}
  </div>;
}
