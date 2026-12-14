'use client';
import { observeMapMarkerFocus } from '@/lib/map-marker-focus';
import { finderCameraPadding } from '@/lib/finder-map';
import type { SpeedRoad } from '@/lib/road-speed-limit';
import { useEffect, useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
import type { Map as LeafletMap, Marker, Polyline } from 'leaflet';
import { drivingInsets } from '@/lib/driving-camera';
import { interpolateFix, measuredTransition, smoothUnmatchedPosition } from '@/lib/gps-animation';
import { createRoadPositionMarker, updateRoadPositionMarker } from '@/lib/road-position-marker';
import { autoPointCategories, type AutoPoint, type MapArea, type MapCameraTarget } from '@/lib/auto-points';
import type { GPSFix } from '@/lib/gps-tracking';
import { plannedRouteBounds, plannedRoutePaint, visualTrackGeometry, tripBounds, type RouteVariant } from '@/lib/road-map';
import 'leaflet/dist/leaflet.css';
/** Flat street tiles are the compatibility path for devices without WebGL. */
export default function RasterRoadMap({
  points,
  mappedRoads,
  position,
  active,
  visible=true,
  english,
  history,
  initialArea,
  cameraTarget,
  finder = false,
  onAreaChange,
  onUserExplore,
  autoPoints,
  onAutoPoint,
  onLocate,
  locating = false,
  locationError,
  plannedRoute,
  alternateRoutes,
  onSelectRoute,
  destination,
  routeStart,
  onDestination,
}: {
  points: GPSFix[];
  mappedRoads?: readonly SpeedRoad[];
  position?: GPSFix | null;
  active: boolean;
  visible?: boolean;
  english: boolean;
  history: boolean;
  initialArea?: MapArea;
  cameraTarget?: MapCameraTarget;
  finder?: boolean;
  onAreaChange?: (area: MapArea) => void;
  onUserExplore?: () => void;
  autoPoints?: AutoPoint[];
  onAutoPoint?: (id: string) => void;
  onLocate?: () => void;
  locating?: boolean;
  locationError?: string;
  plannedRoute?: [number, number][];
  alternateRoutes?: RouteVariant[];
  onSelectRoute?: (index:number)=>void;
  destination?: { latitude: number; longitude: number } | null;
  routeStart?: [number, number];
  onDestination?: (point: { latitude: number; longitude: number }) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    map = useRef<LeafletMap | null>(null),
    marker = useRef<Marker | null>(null),
    line = useRef<Polyline | null>(null),
    planned = useRef<Polyline | null>(null),
    plannedOutline = useRef<Polyline | null>(null),
    latest = useRef(points);
  latest.current = points;
  const exploreAction = useRef(onUserExplore);
  exploreAction.current = onUserExplore;
  const publishedArea=useRef(onAreaChange);publishedArea.current=onAreaChange;
  const initial=useRef(initialArea);initial.current=initialArea;
  const tracking=useRef(active);tracking.current=active;
  const trackUpdate=useRef<number|null>(null);
  const lastPan=useRef(0);

  const latestRoads=useRef(mappedRoads);
  latestRoads.current=mappedRoads;
  const latestPosition = useRef(position);
  latestPosition.current = position;
  const autoPointAction = useRef(onAutoPoint);
  autoPointAction.current = onAutoPoint;
  const destinationAction = useRef(onDestination);
  destinationAction.current = onDestination;
  const routeAction = useRef(onSelectRoute);
  routeAction.current = onSelectRoute;
  const shownRoute = useRef(false);
  const wasActive = useRef(false);
  const follow = useRef(true),
    [following, setFollowing] = useState(true),
    [tileError, setTileError] = useState(false),
    [ready, setReady] = useState(false);
  function showRoute() {
    const view = map.current;
    if (!view || !plannedRoute?.length) return;
    follow.current = false;
    setFollowing(false);
    const points = alternateRoutes?.length ? [...plannedRoute, ...alternateRoutes.flatMap(route => route.coordinates)] : plannedRoute;
    const [[west, south], [east, north]] = plannedRouteBounds(points);
    view.fitBounds([[south, west], [north, east]], { padding: [48, 48], maxZoom: 16, animate: false });
  }
  useEffect(() => {
    let disposed = false,
      resize: ResizeObserver | undefined;
    void import('leaflet')
      .then((L) => {
        if (disposed || !host.current) return;
        const initialArea=initial.current;
        const last = history ? latest.current.at(-1) : latestPosition.current,
          view = L.map(host.current, {
            zoomControl: false,
            attributionControl: true,
            preferCanvas: false,
            trackResize: false,
            // Avoid a pending Leaflet zoom transition after the map workspace unmounts.
            zoomAnimation: false,
          }).setView(initialArea ? [initialArea.latitude, initialArea.longitude] : last ? [last.latitude, last.longitude] : [45.9432, 24.9668], initialArea?.zoom ?? (last ? 16 : 6));
        map.current = view;
        L.control.zoom({ position: 'topright' }).addTo(view);
        const layer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          className: 'ac-dark-road-tiles',
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>' +
            (initialArea ? ' · <a href="https://www.openstreetmap.org/edit" target="_blank" rel="noopener noreferrer">' + (english ? 'Fix the map' : 'Corectează harta') + '</a>' : ''),
        });
        let loadedTile = false;
        layer.on('loading', () => { loadedTile = false; });
        layer.on('tileload', () => {
          loadedTile = true;
          if (!disposed) setTileError(false);
        });
        // Leaflet also emits load after a batch whose tiles all failed.
        layer.on('load', () => {
          if (!disposed) setTileError(!loadedTile);
        });
        layer.addTo(view);
        plannedOutline.current = L.polyline([], {
          color:plannedRoutePaint.day.outline,weight:11,lineCap:'round',lineJoin:'round',interactive:false,className:'rg-route-outline',
        }).addTo(view);
        planned.current = L.polyline([], {
          color:plannedRoutePaint.day.line,weight:7,lineCap:'round',lineJoin:'round',interactive:false,className:'rg-route-line',
        }).addTo(view);
        line.current = L.polyline(
          visualTrackGeometry(latest.current,latestRoads.current).features.map((f) =>
            f.geometry.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]),
          ),
          { color: history ? '#5AFFC4' : '#168a9d', weight: 4, lineCap: 'round', lineJoin: 'round' },
        ).addTo(view);
        if (history && last && latest.current.length > 1) {
          const first = latest.current[0];
          L.circleMarker([first.latitude, first.longitude], { radius: 6, color: '#20E6A2', fillOpacity: 1 }).addTo(view);
          L.circleMarker([last.latitude, last.longitude], { radius: 6, color: '#5AFFC4', fillOpacity: 1 }).addTo(view);
          const [sw, ne] = tripBounds(latest.current);
          view.fitBounds([[sw[1], sw[0]], [ne[1], ne[0]]], { padding: [48, 48], maxZoom: 16, animate: false });
        } else if (last) {
          marker.current = L.marker([last.latitude, last.longitude], {
            icon: L.divIcon({
              className: 'ac-road-marker-host',
              html: createRoadPositionMarker(english),
              iconSize: [30, 30],
              iconAnchor: [15, 15],
            }),
          }).addTo(view);
        }
        view.on('moveend', () => {
          if(disposed||map.current!==view||(tracking.current&&follow.current))return;
          const center = view.getCenter().wrap();
          publishedArea.current?.({ latitude: center.lat, longitude: center.lng, zoom: view.getZoom() });
        });
        view.on('click', ({ latlng }) => destinationAction.current?.({ longitude: latlng.wrap().lng, latitude: latlng.lat }));
        setReady(true);
        view.on('dragstart', () => {
          exploreAction.current?.();
          follow.current = false;
          setFollowing(false);
        });
        resize = new ResizeObserver(([entry]) => {
          if (!disposed && map.current === view && entry && entry.contentRect.width > 0 && entry.contentRect.height > 0) {
            // A debounced Leaflet moveend can run after removal of the map pane.
            view.invalidateSize({pan:false});
          }
        });
        resize.observe(host.current);
      })
      .catch(() => {
        if (!disposed) setTileError(true);
      });
    return () => {
      disposed = true;
      resize?.disconnect();
      if(trackUpdate.current!==null)window.clearTimeout(trackUpdate.current);
      trackUpdate.current=null;
      map.current?.remove();
      map.current = null;
      marker.current = null;
      line.current = null;
      planned.current = null;
      plannedOutline.current = null;
    };
  }, [english, history]);
  const acceptedFix = useRef<GPSFix | null>(null);
  const renderedFix = useRef<GPSFix | null>(null);
  useEffect(() => {
    const view = map.current,
      last = position;
    if (!view || history || !visible) return;
    if (!last) {
      if(active)return;
      marker.current?.remove();
      marker.current = null;
      return;
    }
    if (active && (last.accuracy > 50 || (acceptedFix.current && last.timestamp < acceptedFix.current.timestamp))) return;
    const duration = active ? measuredTransition(acceptedFix.current, last, window.matchMedia('(prefers-reduced-motion: reduce)').matches) : 0;
    if (duration === null) return;
    acceptedFix.current = last;
    if (!marker.current)
      void import('leaflet').then((L) => {
        if (map.current !== view || latestPosition.current !== last)
          return;
        if (marker.current) {
          marker.current.setLatLng([last.latitude, last.longitude]);
          return;
        }
        const element = createRoadPositionMarker(english);
        updateRoadPositionMarker(element, active, last, latest.current);
        marker.current = L.marker([last.latitude, last.longitude], {
          icon: L.divIcon({
            className: 'ac-road-marker-host',
            html: element,
            iconSize: [30, 30],
            iconAnchor: [15, 15],
          }),
        }).addTo(view);
      });
    if (active && !wasActive.current) {
      follow.current = true;
      setFollowing(true);
    }
    wasActive.current = active;
    updateRoadPositionMarker(marker.current?.getElement()?.querySelector<HTMLElement>('.ac-road-position'), active, last, latest.current);
    const from = renderedFix.current ?? last;
    const box = view.getContainer().getBoundingClientRect();
    const cockpit = view.getContainer().closest('.sd-live-cockpit');
    const header = cockpit?.querySelector('.rg-guidance-turn')?.getBoundingClientRect();
    const dock = cockpit?.querySelector('.sd-permanent-bottom:not([hidden])')?.getBoundingClientRect();
    const insets = active ? drivingInsets(box.height, header ? Math.max(0,header.bottom-box.top) : 0,
      dock && dock.top>box.top ? Math.max(0,box.bottom-dock.top) : 0) : {top:0,bottom:0};
    const offsetY = (insets.top-insets.bottom)/2;
    const began = performance.now();
    let frame = 0;
    const draw=(now:number)=>{
      if (map.current !== view) return;
      const progress = duration ? Math.min(1, (now - began) / duration) : 1;
      const point = active ? smoothUnmatchedPosition(from,last!,progress,false) : interpolateFix(from,last!,progress);
      const rendered=renderedFix.current;
      if(!rendered||point.latitude!==rendered.latitude||point.longitude!==rendered.longitude)
        marker.current?.setLatLng([point.latitude,point.longitude]);
      renderedFix.current=point;
      if(follow.current&&(progress===1||now-lastPan.current>=100)){
        const center=view.getCenter(),zoom=view.getZoom(),nextZoom=Math.max(15,zoom);
        const pixel=view.project([point.latitude,point.longitude],nextZoom);
        const targetCenter=view.unproject([pixel.x,pixel.y-offsetY],nextZoom);
        if(zoom<15||Math.abs(center.lat-targetCenter.lat)>1e-7||Math.abs(center.lng-targetCenter.lng)>1e-7){
          lastPan.current=now;
          view.setView(targetCenter,nextZoom,{animate:false});
        }
      }
      if (progress < 1) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [position, english, history, active, ready, visible]);
  useEffect(() => {
    if(!visible||!ready||trackUpdate.current!==null)return;
    trackUpdate.current=window.setTimeout(()=>{
      trackUpdate.current=null;
      line.current?.setLatLngs(visualTrackGeometry(latest.current,latestRoads.current).features.map(feature=>
        feature.geometry.coordinates.map(([lon,lat])=>[lat,lon] as [number,number])));
    },active?425:0);
  }, [points, mappedRoads, ready, active, visible]);
  useEffect(() => {
    const positions=plannedRoute?.map(([lon,lat])=>[lat,lon] as [number,number])??[];
    plannedOutline.current?.setLatLngs(positions);
    planned.current?.setLatLngs(positions);
    if (ready && plannedRoute?.length && !active && !shownRoute.current) showRoute();
    shownRoute.current = ready && !!plannedRoute?.length;
  }, [plannedRoute, ready]);
  useEffect(() => {
    const view = map.current;
    if (!view || !ready || !alternateRoutes?.length) return;
    let live = true;
    const lines: Polyline[] = [];
    void import('leaflet').then(L => {
      if (!live || map.current !== view) return;
      for (const route of alternateRoutes) {
        const overlay = L.polyline(route.coordinates.map(([lon,lat])=>[lat,lon]), {
          color:'#607797',weight:7,opacity:.9,dashArray:'12 4',bubblingMouseEvents:false,
        }).addTo(view);
        overlay.on('click',()=>routeAction.current?.(route.index));
        lines.push(overlay);
      }
      planned.current?.bringToFront();
    });
    return () => { live=false; lines.forEach(overlay=>overlay.remove()); };
  }, [alternateRoutes, ready]);
  useEffect(() => {
    const view = map.current;
    if (!view || !ready || !destination) return;
    let disposed = false;
    const pins: import('leaflet').CircleMarker[] = [];
    void import('leaflet').then(L => {
      if (disposed || map.current !== view) return;
      pins.push(L.circleMarker([destination.latitude, destination.longitude], { radius: 8, color: '#5AFFC4', fillOpacity: 1 }).addTo(view));
      if (routeStart) pins.push(L.circleMarker([routeStart[1], routeStart[0]], { radius: 7, color: '#76e3b1', fillOpacity: 1 }).addTo(view));
    });
    return () => { disposed = true; pins.forEach(pin => pin.remove()); };
  }, [destination, routeStart, ready]);
  useEffect(()=>{
    const view=map.current;
    if(!view||!cameraTarget||!ready)return;
    const animate=finder&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if ('bounds' in cameraTarget) {
      const [[west,south],[east,north]]=cameraTarget.bounds;
      const size=view.getSize();
      const padding=finderCameraPadding(size.x,size.y);
      view.fitBounds([[south,west],[north,east]],{paddingTopLeft:[padding.left,padding.top],paddingBottomRight:[padding.right,padding.bottom],
        maxZoom:cameraTarget.maxZoom,animate});
    } else {
      view.setView([cameraTarget.latitude,cameraTarget.longitude],cameraTarget.zoom,{animate});
    }
  },[cameraTarget,ready,finder]);
  useEffect(() => {
    const view = map.current;
    if (!view || !ready || !autoPoints?.length) return;
    const markerFocus = observeMapMarkerFocus(view.getContainer());
    let cancelled = false;
    const markers: Marker[] = [];
    void import('leaflet').then((L) => {
      if (cancelled || map.current !== view) return;
      for (const point of autoPoints) {
        const category = autoPointCategories[point.category];
        const label = point.name || (english ? category.english : category.label);
        const dot = document.createElement('span');
        dot.className = 'ac-auto-point-pin';
        dot.style.setProperty('--poi-color', category.color);
        if(point.mapOrigin)dot.dataset.originPin='true';
        if(point.mapUser){
          dot.dataset.userPin='true';
          if(point.mapAccuracyPixels!==undefined)dot.style.setProperty('--finder-gps-diameter',point.mapAccuracyPixels+'px');
        }
        if(point.mapSelected)dot.dataset.selectedPin='true';
        if(point.mapVehicle)dot.dataset.vehiclePin='true';
        dot.dataset.pointCategory=point.category;
        if(point.services?.[0])dot.dataset.pointSpecialty=point.services[0];
        if(point.mapCount){dot.dataset.clusterPin='true';dot.textContent=String(point.mapCount);}
        if(point.mapLabel){dot.dataset.pricePin='true';dot.textContent=point.mapLabel;}
        const pin = L.marker([point.latitude, point.longitude], {
          icon: L.divIcon({ className: 'ac-auto-point-leaflet', html: dot, iconSize: [20, 20] }),
          title: label, alt: label, keyboard: !point.mapOrigin, zIndexOffset: point.mapSelected?600:point.mapOrigin?450:0,
        }).on('click', () => autoPointAction.current?.(point.id)).addTo(view);
        markers.push(pin);
        const element = pin.getElement();
        if (!point.mapOrigin && element) markerFocus.add(element);
      }
    });
    return () => { cancelled = true; markerFocus.disconnect(); markers.forEach(pin => pin.remove()); };
  }, [autoPoints, ready, english]);
  return (
    <div className="ac-road-map" data-workspace-ui>
      <div
        ref={host}
        className="ac-road-map-canvas"
        aria-label={english ? 'Interactive street map' : 'Hartă rutieră interactivă'}
      />
      <span className="ac-road-map-status">
        {initialArea && active ? (english ? 'GPS · GUIDANCE' : 'GPS · GHIDARE') : history ? (english ? 'TRIP HISTORY' : 'TRASEU SALVAT') : active
          ? english
            ? 'GPS · RECORDING'
            : 'GPS · ÎNREGISTRARE'
          : english
            ? 'STREET MAP'
            : 'HARTĂ RUTIERĂ'}
      </span>
      {!history && (onLocate || active || position) && <button
        type="button"
        className="ac-road-map-center"
        aria-pressed={following}
        aria-label={english ? 'My location' : 'Poziția mea'}
        onClick={() => {
          follow.current = true;
          setFollowing(true);
          onLocate?.();
          const p = position;
          if (p) map.current?.setView([p.latitude, p.longitude], 16, { animate: false });
        }}
      >
        <Crosshair size={17}/><span>{locating && !position
          ? (english ? 'Finding position…' : 'Se caută poziția…')
          : (english ? 'My location' : 'Poziția mea')}</span>
      </button>}
      {!!plannedRoute?.length && <button type="button" className="ac-road-map-overview" onClick={showRoute}>
        {english ? 'Show full route' : 'Vezi traseul complet'}
      </button>}
      {!history && (position || locationError) && (
        <p className="ac-map-location-state" role="status">
          {locationError || (position && (english ? 'GPS accuracy ±' : 'Precizie GPS ±') + Math.round(position.accuracy) + ' m')}
        </p>
      )}
      {tileError && (
        <p className="ac-road-map-message" role="status">
          {english
            ? 'The basemap is unavailable. GPS recording can continue.'
            : 'Harta de fundal nu este disponibilă. Înregistrarea GPS poate continua.'}
        </p>
      )}
    </div>
  );
}
