/**
 * Road Renderer Module
 * Renders road polylines on the map with style based on road type
 */

const RoadRenderer = (function() {
  
  /**
   * Road type style configuration
   * 优化颜色以在灰白色底图上清晰显示
   */
  const roadStyles = {
    motorway: { color: '#d32f2f', weight: 6, name: '高速公路' },
    motorway_link: { color: '#d32f2f', weight: 5, name: '高速匝道' },
    trunk: { color: '#f57c00', weight: 5, name: '国道' },
    trunk_link: { color: '#f57c00', weight: 4, name: '国道匝道' },
    primary: { color: '#fbc02d', weight: 5, name: '省道' },
    primary_link: { color: '#fbc02d', weight: 4, name: '省道匝道' },
    secondary: { color: '#fdd835', weight: 4, name: '县道' },
    secondary_link: { color: '#fdd835', weight: 3, name: '县道匝道' },
    tertiary: { color: '#ffeb3b', weight: 4, name: '乡道' },
    tertiary_link: { color: '#ffeb3b', weight: 3, name: '乡道匝道' },
    residential: { color: '#9e9e9e', weight: 3, name: '居民区道路' },
    living_street: { color: '#bdbdbd', weight: 3, name: '生活街道' },
    service: { color: '#9e9e9e', weight: 2, name: '服务道路' },
    unclassified: { color: '#9e9e9e', weight: 3, name: '未分类道路' },
    footway: { color: '#e91e63', weight: 2, name: '人行道', dashArray: '2,4' },
    cycleway: { color: '#2196f3', weight: 2, name: '自行车道', dashArray: '4,4' },
    path: { color: '#795548', weight: 2, name: '小路', dashArray: '2,4' },
    default: { color: '#757575', weight: 3, name: '其他道路' }
  };
  
  /**
   * Get style for a road based on its highway type
   * @param {Road} road - Road object
   * @returns {Object} Leaflet polyline style options
   */
  function getStyle(road) {
    const typeStyle = roadStyles[road.type] || roadStyles.default;
    
    return {
      color: typeStyle.color,
      weight: typeStyle.weight,
      opacity: 1.0,  // 增加不透明度
      lineCap: 'round',
      lineJoin: 'round',
      dashArray: typeStyle.dashArray || null
    };
  }
  
  /**
   * Get highlight style for hover effect
   * @returns {Object} Leaflet polyline style options
   */
  function getHighlightStyle() {
    return {
      color: '#ff4444',
      weight: 6,
      opacity: 1
    };
  }
  
  /**
   * Get road type display name
   * @param {string} type - Highway type
   * @returns {string} Display name in Chinese
   */
  function getRoadTypeName(type) {
    const style = roadStyles[type] || roadStyles.default;
    return style.name;
  }
  
  /**
   * Create popup content for road
   * @param {Road} road - Road object
   * @returns {string} HTML content for popup
   */
  function createPopupContent(road) {
    let content = '<div class="road-popup">';
    content += `<h4>${road.name || '未命名道路'}</h4>`;
    content += `<p><strong>类型:</strong> ${getRoadTypeName(road.type)}</p>`;
    content += `<p><strong>ID:</strong> ${road.id}</p>`;
    
    // Add relevant tags
    const displayTags = ['lanes', 'maxspeed', 'surface', 'oneway'];
    displayTags.forEach(tag => {
      if (road.tags[tag]) {
        const label = getTagLabel(tag);
        content += `<p><strong>${label}:</strong> ${road.tags[tag]}</p>`;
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
      'lanes': '车道数',
      'maxspeed': '限速',
      'surface': '路面',
      'oneway': '单行道'
    };
    return labels[tag] || tag;
  }
  
  /**
   * Render a single road as a polyline
   * @param {Road} road - Road object
   * @param {L.Map} map - Leaflet map instance (optional)
   * @returns {L.Polyline} Leaflet polyline layer
   */
  function render(road, map = null) {
    const style = getStyle(road);
    const polyline = L.polyline(road.coordinates, style);
    
    // Add popup
    polyline.bindPopup(createPopupContent(road));
    
    // Store original style for mouseout
    const originalStyle = { ...style };
    
    // Add hover effects
    polyline.on('mouseover', function() {
      this.setStyle(getHighlightStyle());
      this.bringToFront();
    });
    
    polyline.on('mouseout', function() {
      this.setStyle(originalStyle);
    });
    
    // Store road data on the polyline
    polyline.roadData = road;
    
    if (map) {
      polyline.addTo(map);
    }
    
    return polyline;
  }
  
  /**
   * Render multiple roads and return a layer group
   * @param {Road[]} roads - Array of road objects
   * @returns {L.LayerGroup} Layer group containing all road polylines
   */
  function renderAll(roads) {
    const layers = roads.map(road => render(road));
    return L.layerGroup(layers);
  }
  
  /**
   * Get coordinates from a rendered polyline (for testing)
   * @param {L.Polyline} polyline - Leaflet polyline
   * @returns {Array} Array of [lat, lon] coordinates
   */
  function getCoordinates(polyline) {
    const latLngs = polyline.getLatLngs();
    return latLngs.map(ll => [ll.lat, ll.lng]);
  }
  
  // Public API
  return {
    render,
    renderAll,
    getStyle,
    getHighlightStyle,
    getRoadTypeName,
    getCoordinates,
    createPopupContent,
    roadStyles
  };
})();

// Export for module systems if available
if (typeof module !== 'undefined' && module.exports) {
  module.exports = RoadRenderer;
}
