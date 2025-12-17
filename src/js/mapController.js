/**
 * Map Controller Module
 * Manages Leaflet map instance and view state
 */

const MapController = (function() {
  let map = null;
  
  /**
   * Initialize the map
   * @param {string} containerId - DOM element ID for map container
   * @param {Object} options - Map initialization options
   * @returns {L.Map} Leaflet map instance
   */
  function init(containerId, options = {}) {
    const defaultOptions = {
      center: [39.51, 116.73], // Default center (Langfang area)
      zoom: 13,
      zoomControl: true,
      doubleClickZoom: true,
      scrollWheelZoom: true,
      dragging: true
    };
    
    const mapOptions = { ...defaultOptions, ...options };
    
    map = L.map(containerId, mapOptions);
    
    // Add CartoDB Positron tile layer (灰白色底图)
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
      maxZoom: 19,
      subdomains: 'abcd'
    }).addTo(map);
    
    // Add OpenStreetMap tile layer as alternative
    // L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    //   attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    //   maxZoom: 19
    // }).addTo(map);
    
    // Add zoom control to top-left
    map.zoomControl.setPosition('topleft');
    
    return map;
  }
  
  /**
   * Get the map instance
   * @returns {L.Map|null} Leaflet map instance
   */
  function getMap() {
    return map;
  }
  
  /**
   * Set map view to specific center and zoom
   * @param {[number, number]} center - [lat, lon] center point
   * @param {number} zoom - Zoom level
   */
  function setView(center, zoom) {
    if (map) {
      map.setView(center, zoom);
    }
  }
  
  /**
   * Fit map view to bounds
   * @param {Bounds} bounds - Geographic bounds object
   * @param {Object} options - Fit bounds options
   */
  function fitBounds(bounds, options = {}) {
    if (!map || !bounds) return;
    
    const leafletBounds = L.latLngBounds(
      [bounds.minLat, bounds.minLon],
      [bounds.maxLat, bounds.maxLon]
    );
    
    const defaultOptions = {
      padding: [50, 50],
      maxZoom: 16
    };
    
    map.fitBounds(leafletBounds, { ...defaultOptions, ...options });
  }
  
  /**
   * Get current map center
   * @returns {[number, number]} [lat, lon] center point
   */
  function getCenter() {
    if (!map) return [0, 0];
    const center = map.getCenter();
    return [center.lat, center.lng];
  }
  
  /**
   * Get current zoom level
   * @returns {number} Zoom level
   */
  function getZoom() {
    if (!map) return 0;
    return map.getZoom();
  }
  
  /**
   * Calculate center point from bounds
   * @param {Bounds} bounds - Bounds object
   * @returns {[number, number]} Center point [lat, lon]
   */
  function calculateCenter(bounds) {
    if (!bounds) return [39.51, 116.73];
    
    const centerLat = (bounds.minLat + bounds.maxLat) / 2;
    const centerLon = (bounds.minLon + bounds.maxLon) / 2;
    
    return [centerLat, centerLon];
  }
  
  /**
   * Invalidate map size (call after container resize)
   */
  function invalidateSize() {
    if (map) {
      map.invalidateSize();
    }
  }
  
  // Public API
  return {
    init,
    getMap,
    setView,
    fitBounds,
    getCenter,
    getZoom,
    calculateCenter,
    invalidateSize
  };
})();

// Export for module systems if available
if (typeof module !== 'undefined' && module.exports) {
  module.exports = MapController;
}
