import L from 'leaflet'

// CARTO's free basemaps now return an "API key required" tile for every
// request (checked 2026-12-09), so the map uses OpenStreetMap's standard tiles,
// darkened in CSS (.kr-dark-tiles in index.css) to sit in the dark UI.
// shortcut: OSM's public tile server is for light use only; move to a keyed
// provider (MapTiler, Stadia) if map traffic grows.
export function addBaseTiles(map) {
  return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
    className: 'kr-dark-tiles',
  }).addTo(map)
}
