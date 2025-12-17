/**
 * Main Application Entry Point
 * Initializes the patrol route visualization system
 */

const App = (function() {
  // Configuration - 更新路径引用，指向上级目录的GISDATA
  const config = {
    osmFilePath: '../GISDATA/OSM/map.osm',
    mapContainerId: 'map'
  };
  
  // DOM Elements
  let loadingOverlay = null;
  let errorMessage = null;
  let errorText = null;
  let buildingCountEl = null;
  let roadCountEl = null;
  let buildingLayerCheckbox = null;
  let roadLayerCheckbox = null;
  let toggle3dBtn = null;
  let cesiumContainer = null;
  
  // State
  let is3dMode = false;
  let appOsmData = null;
  
  /**
   * Initialize DOM element references
   */
  function initDOMElements() {
    loadingOverlay = document.getElementById('loadingOverlay');
    errorMessage = document.getElementById('errorMessage');
    errorText = document.getElementById('errorText');
    buildingCountEl = document.getElementById('buildingCount');
    roadCountEl = document.getElementById('roadCount');
    buildingLayerCheckbox = document.getElementById('buildingLayer');
    roadLayerCheckbox = document.getElementById('roadLayer');
    toggle3dBtn = document.getElementById('toggle3dBtn');
    cesiumContainer = document.getElementById('cesiumContainer');
  }
  
  /**
   * Show loading overlay
   */
  function showLoading() {
    if (loadingOverlay) {
      loadingOverlay.classList.remove('hidden');
    }
  }
  
  /**
   * Hide loading overlay
   */
  function hideLoading() {
    if (loadingOverlay) {
      loadingOverlay.classList.add('hidden');
    }
  }
  
  /**
   * Show error message
   * @param {string} message - Error message to display
   */
  function showError(message) {
    hideLoading();
    if (errorMessage && errorText) {
      errorText.textContent = message;
      errorMessage.classList.remove('hidden');
    }
    console.error('Application Error:', message);
  }
  
  /**
   * Update statistics display
   * @param {number} buildingCount - Number of buildings
   * @param {number} roadCount - Number of roads
   */
  function updateStats(buildingCount, roadCount) {
    if (buildingCountEl) buildingCountEl.textContent = buildingCount;
    if (roadCountEl) roadCountEl.textContent = roadCount;
  }
  
  /**
   * Set up layer control event handlers
   */
  function setupLayerControls() {
    if (buildingLayerCheckbox) {
      buildingLayerCheckbox.addEventListener('change', function() {
        LayerController.setLayerVisibility('buildings', this.checked);
      });
    }
    
    if (roadLayerCheckbox) {
      roadLayerCheckbox.addEventListener('change', function() {
        LayerController.setLayerVisibility('roads', this.checked);
      });
    }
  }
  
  /**
   * Set up 3D view toggle button
   */
  function setup3dToggle() {
    console.log('setup3dToggle called');
    console.log('toggle3dBtn:', toggle3dBtn);
    
    if (!toggle3dBtn) {
      console.error('toggle3dBtn not found!');
      return;
    }
    
    console.log('Adding click listener to toggle3dBtn');
    toggle3dBtn.addEventListener('click', function() {
      console.log('3D button clicked!');
      toggle3dMode();
    });
    
    console.log('3D toggle setup complete');
  }
  
  /**
   * Toggle between 2D and 3D view
   */
  function toggle3dMode() {
    if (!appOsmData) {
      console.error('OSM data not loaded');
      return;
    }
    
    is3dMode = !is3dMode;
    
    if (is3dMode) {
      enter3dMode();
    } else {
      exit3dMode();
    }
  }
  
  /**
   * Enter 3D mode
   */
  function enter3dMode() {
    console.log('Entering 3D mode...');
    console.log('OSM Data:', appOsmData);
    
    try {
      const mapEl = document.getElementById('map');
      if (mapEl) mapEl.style.display = 'none';
      
      if (cesiumContainer) {
        cesiumContainer.classList.remove('hidden');
      }
      
      console.log('使用Three.js 3D渲染器...');
      ThreeJS3DRenderer.init('cesiumContainer', appOsmData.bounds);
      
      if (appOsmData.areas && appOsmData.areas.length > 0) {
        ThreeJS3DRenderer.addAreas(appOsmData.areas);
      }
      
      if (appOsmData.waterways && appOsmData.waterways.length > 0) {
        ThreeJS3DRenderer.addWaterways(appOsmData.waterways);
      }
      
      if (appOsmData.railways && appOsmData.railways.length > 0) {
        ThreeJS3DRenderer.addRailways(appOsmData.railways);
      }
      
      ThreeJS3DRenderer.addRoads(appOsmData.roads);
      ThreeJS3DRenderer.addBuildings(appOsmData.buildings);
      
      if (appOsmData.pois && appOsmData.pois.length > 0) {
        ThreeJS3DRenderer.addPOIs(appOsmData.pois);
      }
      
      console.log('所有OSM数据已加载到3D场景');
      
      if (toggle3dBtn) {
        toggle3dBtn.classList.add('active');
        toggle3dBtn.innerHTML = '<span class="btn-icon">🗺️</span><span class="btn-text">2D</span>';
      }
      
      const layerControl = document.querySelector('.layer-control');
      if (layerControl) layerControl.style.display = 'none';
      
      const statsPanel2d = document.querySelector('.stats-panel');
      if (statsPanel2d) statsPanel2d.style.display = 'none';
      
      console.log('3D mode entered successfully!');
    } catch (error) {
      console.error('Error entering 3D mode:', error);
      is3dMode = false;
      
      const mapEl = document.getElementById('map');
      if (mapEl) mapEl.style.display = 'block';
      
      if (cesiumContainer) {
        cesiumContainer.classList.add('hidden');
      }
      
      showError('进入3D模式失败: ' + error.message);
    }
  }
  
  /**
   * Exit 3D mode
   */
  function exit3dMode() {
    console.log('Exiting 3D mode...');
    
    try {
      if (typeof ThreeJS3DRenderer !== 'undefined' && ThreeJS3DRenderer.destroy) {
        ThreeJS3DRenderer.destroy();
      }
    } catch (e) {
      console.warn('销毁Three.js渲染器失败:', e);
    }
    
    if (cesiumContainer) {
      cesiumContainer.classList.add('hidden');
    }
    
    const mapEl = document.getElementById('map');
    if (mapEl) mapEl.style.display = 'block';
    
    if (toggle3dBtn) {
      toggle3dBtn.classList.remove('active');
      toggle3dBtn.innerHTML = '<span class="btn-icon">🌐</span><span class="btn-text">3D</span>';
    }
    
    const layerControl = document.querySelector('.layer-control');
    if (layerControl) layerControl.style.display = 'block';
    
    const statsPanel2d = document.querySelector('.stats-panel');
    if (statsPanel2d) statsPanel2d.style.display = 'block';
  }
  
  /**
   * Load OSM file
   * @returns {Promise<string>} OSM XML content
   */
  async function loadOSMFile() {
    try {
      const response = await fetch(config.osmFilePath);
      
      if (!response.ok) {
        throw new Error(`无法加载OSM文件: HTTP ${response.status}`);
      }
      
      return await response.text();
    } catch (error) {
      if (error.message.includes('Failed to fetch')) {
        throw new Error('网络连接失败，无法加载OSM文件');
      }
      throw error;
    }
  }
  
  /**
   * Initialize the application
   */
  async function init() {
    console.log('Initializing Patrol Route Visualization System...');
    
    initDOMElements();
    showLoading();
    
    try {
      const map = MapController.init(config.mapContainerId);
      LayerController.init(map);
      
      console.log('Loading OSM file...');
      const osmXml = await loadOSMFile();
      
      console.log('Parsing OSM data...');
      const osmData = OSMParser.parse(osmXml);
      
      console.log(`Parsed: ${osmData.nodes.size} nodes, ${osmData.ways.length} ways`);
      console.log(`Found: ${osmData.buildings.length} buildings, ${osmData.roads.length} roads`);
      console.log(`Found: ${osmData.pois.length} POIs, ${osmData.areas.length} areas, ${osmData.railways.length} railways, ${osmData.waterways.length} waterways`);
      
      appOsmData = osmData;
      window.osmData = osmData;
      
      if (osmData.bounds) {
        MapController.fitBounds(osmData.bounds);
      }
      
      console.log('Rendering roads...');
      LayerController.addRoadLayer(osmData.roads);
      
      console.log('Rendering buildings...');
      LayerController.addBuildingLayer(osmData.buildings);
      
      updateStats(osmData.buildings.length, osmData.roads.length);
      setupLayerControls();
      
      console.log('Setting up 3D toggle...');
      setup3dToggle();
      console.log('3D toggle setup complete');
      
      hideLoading();
      
      console.log('Application initialized successfully!');
      
    } catch (error) {
      showError(error.message || '加载数据时发生未知错误');
    }
  }
  
  return {
    init,
    config
  };
})();

document.addEventListener('DOMContentLoaded', function() {
  App.init();
});
