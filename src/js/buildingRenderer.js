/**
 * Building Renderer Module
 * Renders building polygons on the map
 */

const BuildingRenderer = (function() {
  
  /**
   * Get default style for buildings
   * @param {Building} building - Building object
   * @returns {Object} Leaflet polygon style options
   */
  function getStyle(building) {
    return {
      fillColor: '#d4a373',
      fillOpacity: 0.6,
      color: '#8b6914',
      weight: 1,
      opacity: 1
    };
  }
  
  /**
   * Get highlight style for hover effect
   * @returns {Object} Leaflet polygon style options
   */
  function getHighlightStyle() {
    return {
      fillColor: '#ff6b6b',
      fillOpacity: 0.8,
      color: '#c92a2a',
      weight: 2,
      opacity: 1
    };
  }
  
  /**
   * Create popup content for building
   * @param {Building} building - Building object
   * @returns {string} HTML content for popup
   */
  function createPopupContent(building) {
    let content = '<div class="building-popup">';
    content += `<h4>${building.name || '未命名建筑'}</h4>`;
    content += `<p><strong>ID:</strong> ${building.id}</p>`;
    
    // Add relevant tags
    const displayTags = ['building', 'building:levels', 'height', 'addr:street', 'addr:housenumber'];
    displayTags.forEach(tag => {
      if (building.tags[tag]) {
        const label = getTagLabel(tag);
        content += `<p><strong>${label}:</strong> ${building.tags[tag]}</p>`;
      }
    });
    
    content += '</div>';
    return content;
  }
  
  /**
   * Get display label for tag key
   * @param {string} tag - Tag key
   * @returns {string} Display label
   */
  function getTagLabel(tag) {
    const labels = {
      'building': '类型',
      'building:levels': '层数',
      'height': '高度',
      'addr:street': '街道',
      'addr:housenumber': '门牌号'
    };
    return labels[tag] || tag;
  }
  
  /**
   * Render a single building as a polygon
   * @param {Building} building - Building object
   * @param {L.Map} map - Leaflet map instance (optional, for direct adding)
   * @returns {L.Polygon} Leaflet polygon layer
   */
  function render(building, map = null) {
    const polygon = L.polygon(building.coordinates, getStyle(building));
    
    // Add popup
    polygon.bindPopup(createPopupContent(building));
    
    // Add hover effects
    polygon.on('mouseover', function() {
      this.setStyle(getHighlightStyle());
      this.bringToFront();
    });
    
    polygon.on('mouseout', function() {
      this.setStyle(getStyle(building));
    });
    
    // Store building data on the polygon
    polygon.buildingData = building;
    
    if (map) {
      polygon.addTo(map);
    }
    
    return polygon;
  }
  
  /**
   * Render multiple buildings and return a layer group
   * @param {Building[]} buildings - Array of building objects
   * @returns {L.LayerGroup} Layer group containing all building polygons
   */
  function renderAll(buildings) {
    const layers = buildings.map(building => render(building));
    return L.layerGroup(layers);
  }
  
  /**
   * Get coordinates from a rendered polygon (for testing)
   * @param {L.Polygon} polygon - Leaflet polygon
   * @returns {Array} Array of [lat, lon] coordinates
   */
  function getCoordinates(polygon) {
    const latLngs = polygon.getLatLngs()[0]; // Get outer ring
    return latLngs.map(ll => [ll.lat, ll.lng]);
  }
  
  // Public API
  return {
    render,
    renderAll,
    getStyle,
    getHighlightStyle,
    getCoordinates,
    createPopupContent
  };
})();

// Export for module systems if available
if (typeof module !== 'undefined' && module.exports) {
  module.exports = BuildingRenderer;
}
