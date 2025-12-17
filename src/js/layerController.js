/**
 * Layer Controller Module
 * Manages map layers and their visibility
 */

const LayerController = (function() {
  let map = null;
  const layers = {
    buildings: null,
    roads: null
  };
  const visibility = {
    buildings: true,
    roads: true
  };
  
  /**
   * Initialize the layer controller with a map instance
   * @param {L.Map} mapInstance - Leaflet map instance
   */
  function init(mapInstance) {
    map = mapInstance;
  }
  
  /**
   * Add building layer to the map
   * @param {Building[]} buildings - Array of building objects
   * @returns {L.LayerGroup} Building layer group
   */
  function addBuildingLayer(buildings) {
    if (layers.buildings) {
      map.removeLayer(layers.buildings);
    }
    
    layers.buildings = BuildingRenderer.renderAll(buildings);
    
    if (visibility.buildings) {
      layers.buildings.addTo(map);
    }
    
    return layers.buildings;
  }
  
  /**
   * Add road layer to the map
   * @param {Road[]} roads - Array of road objects
   * @returns {L.LayerGroup} Road layer group
   */
  function addRoadLayer(roads) {
    if (layers.roads) {
      map.removeLayer(layers.roads);
    }
    
    layers.roads = RoadRenderer.renderAll(roads);
    
    if (visibility.roads) {
      layers.roads.addTo(map);
    }
    
    return layers.roads;
  }
  
  /**
   * Toggle layer visibility
   * @param {string} layerName - Layer name ('buildings' or 'roads')
   * @returns {boolean} New visibility state
   */
  function toggleLayer(layerName) {
    if (!layers[layerName] || !map) return visibility[layerName];
    
    visibility[layerName] = !visibility[layerName];
    
    if (visibility[layerName]) {
      layers[layerName].addTo(map);
    } else {
      map.removeLayer(layers[layerName]);
    }
    
    return visibility[layerName];
  }
  
  /**
   * Set layer visibility explicitly
   * @param {string} layerName - Layer name
   * @param {boolean} visible - Visibility state
   */
  function setLayerVisibility(layerName, visible) {
    if (!layers[layerName] || !map) return;
    
    visibility[layerName] = visible;
    
    if (visible) {
      if (!map.hasLayer(layers[layerName])) {
        layers[layerName].addTo(map);
      }
    } else {
      if (map.hasLayer(layers[layerName])) {
        map.removeLayer(layers[layerName]);
      }
    }
  }
  
  /**
   * Check if a layer is visible
   * @param {string} layerName - Layer name
   * @returns {boolean} Visibility state
   */
  function isLayerVisible(layerName) {
    return visibility[layerName] || false;
  }
  
  /**
   * Get a layer by name
   * @param {string} layerName - Layer name
   * @returns {L.LayerGroup|null} Layer group or null
   */
  function getLayer(layerName) {
    return layers[layerName] || null;
  }
  
  /**
   * Get all layers
   * @returns {Object} Object containing all layers
   */
  function getAllLayers() {
    return { ...layers };
  }
  
  /**
   * Remove all layers from the map
   */
  function clearAllLayers() {
    Object.keys(layers).forEach(layerName => {
      if (layers[layerName] && map) {
        map.removeLayer(layers[layerName]);
        layers[layerName] = null;
      }
    });
  }
  
  // Public API
  return {
    init,
    addBuildingLayer,
    addRoadLayer,
    toggleLayer,
    setLayerVisibility,
    isLayerVisible,
    getLayer,
    getAllLayers,
    clearAllLayers
  };
})();

// Export for module systems if available
if (typeof module !== 'undefined' && module.exports) {
  module.exports = LayerController;
}
