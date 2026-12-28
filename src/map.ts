// The map of a route: OpenStreetMap tiles below the route and the rider. Tiles load only for the part on screen.
import { circleMarker, Control, DomEvent, DomUtil, map as leaflet, polyline, tileLayer, type LatLngTuple } from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { trackUntil, type TrackPoint } from './route.ts';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const CREDIT = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>';

/** With `follow`, the map keeps the rider in view when zoomed in, until it is dragged. */
export function routeMap(el: HTMLElement, follow: boolean) {
  // The arrow keys shift gears, so the map must not take them.
  const map = leaflet(el, { keyboard: false, zoomSnap: 0.5, attributionControl: false }).setView([0, 0], 2);
  new Control.Attribution({ prefix: false }).addTo(map);
  tileLayer(TILES, { maxZoom: 19, attribution: CREDIT }).addTo(map);
  const line = (className: string) => polyline([], { className, interactive: false, smoothFactor: 0.5 }).addTo(map);
  const dot = (className: string, radius: number) => circleMarker([0, 0], { className, radius, interactive: false }).addTo(map);
  const casing = line('casing'), way = line('way'), done = line('done');
  const start = dot('end', 5), finish = dot('end', 5), here = dot('here', 8);

  let track: TrackPoint[] | undefined, whole = true, following = follow, fitting = false, zooming = false;
  const showAll = () => {
    whole = true; following = follow;
    if (!track || !el.clientWidth || !el.clientHeight) return; // hidden, so tried again once it has a size
    fitting = true;
    map.fitBounds(way.getBounds(), { padding: [18, 18], animate: false });
    fitting = false;
  };
  const keepInView = () => {
    if (!whole && following && !zooming) map.panInside(here.getLatLng(), { padding: [el.clientWidth / 4, el.clientHeight / 4], animate: false });
  };
  map.on('zoomstart', () => { zooming = true; if (!fitting) whole = false; });
  map.on('zoomend', () => { zooming = false; keepInView(); });
  map.on('dragstart', () => { whole = following = false; });
  new ResizeObserver(() => { map.invalidateSize({ animate: false }); if (whole) showAll(); }).observe(el);

  const Buttons = Control.extend({
    onAdd() {
      const bar = DomUtil.create('div', 'leaflet-bar');
      const add = (text: string, title: string, click: () => void) => {
        const a = DomUtil.create('a', '', bar);
        a.href = '#'; a.role = 'button'; a.title = a.ariaLabel = title; a.textContent = text;
        DomEvent.on(a, 'click', e => { DomEvent.stop(e); click(); });
      };
      add('⤢', 'Show the whole route', showAll);
      if (follow) add('◎', 'Follow my position', () => {
        whole = false; following = true;
        map.setView(here.getLatLng(), Math.max(map.getZoom(), 15));
      });
      DomEvent.disableClickPropagation(bar);
      return bar;
    },
  });
  new Buttons({ position: 'topleft' }).addTo(map);

  return {
    show(next: TrackPoint[]) {
      if (next === track) return;
      track = next;
      const points = track.map(([, lat, lon]): LatLngTuple => [lat, lon]);
      casing.setLatLngs(points); way.setLatLngs(points);
      start.setLatLng(points[0]); finish.setLatLng(points.at(-1)!);
      showAll();
    },
    showAll,
    move(distance: number) {
      if (!track) return;
      const ridden = trackUntil(track, distance);
      done.setLatLngs(ridden); here.setLatLng(ridden.at(-1)!);
      keepInView();
    },
  };
}
