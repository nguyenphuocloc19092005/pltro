/**
 * Standard OpenStreetMap tiles: free, no API key (CARTO now requires a key at high zoom levels).
 * Tiles are desaturated with the `muted-tiles` CSS class so price pins stay the loudest element.
 * OSM tile usage policy: light use only, attribution required; switch to a hosted provider for production.
 */
export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
export const TILE_MAX_ZOOM = 19;
