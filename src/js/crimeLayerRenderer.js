/**
 * Crime Layer Renderer Module
 * Renders crime data and hotspots on the map
 */

const CrimeLayerRenderer = (function() {
  // Layer groups
  let crimeMarkersLayer = null;
  let hotspotsLayer = null;
  let patrolRoutesLayer = null;
  let map = null;
  
  // Crime type colors
  const CRIME_COLORS = {
    theft: '#3498db',      // 蓝色 - 盗窃
    robbery: '#e74c3c',    // 红色 - 抢劫
    fraud: '#9b59b6',      // 紫色 - 诈骗
    assault: '#e67e22',    // 橙色 - 袭击
    vandalism: '#f1c40f',  // 黄色 - 破坏公物
    burglary: '#1abc9c'    // 青色 - 入室盗窃
  };
  
  // Patrol vehicle colors
  const VEHICLE_COLORS = [
    '#e74c3c',  // 红色
    '#3498db',  // 蓝色
    '#2ecc71',  // 绿色
    '#9b59b6',  // 紫色
    '#f39c12',  // 橙色
    '#1abc9c'   // 青色
  ];
  
  /**
   * Initialize the renderer
   * @param {L.Map} leafletMap - Leaflet map instance
   */
  function init(leafletMap) {
    map = leafletMap;
    
    // Create layer groups
    crimeMarkersLayer = L.layerGroup().addTo(map);
    hotspotsLayer = L.layerGroup().addTo(map);
    patrolRoutesLayer = L.layerGroup().addTo(map);
  }
  
  /**
   * Render crime records as markers
   * @param {Array} records - Crime records from API
   */
  function renderCrimeMarkers(records) {
    if (!crimeMarkersLayer) return;
    
    // Clear existing markers
    crimeMarkersLayer.clearLayers();
    
    records.forEach(record => {
      const color = CRIME_COLORS[record.crime_type] || '#95a5a6';
      
      // Create circle marker
      const marker = L.circleMarker(
        [record.offset_lat, record.offset_lon],
        {
          radius: 4 + record.severity,
          fillColor: color,
          color: '#fff',
          weight: 1,
          opacity: 0.8,
          fillOpacity: 0.6
        }
      );
      
      // Add popup
      marker.bindPopup(`
        <div class="crime-popup">
          <h4>${getCrimeTypeName(record.crime_type)}</h4>
          <p><strong>严重程度:</strong> ${record.severity}/5</p>
          <p><strong>时间:</strong> ${formatTimestamp(record.timestamp)}</p>
          <p><strong>位置:</strong> ${record.offset_lat.toFixed(6)}, ${record.offset_lon.toFixed(6)}</p>
        </div>
      `);
      
      crimeMarkersLayer.addLayer(marker);
    });
    
    console.log(`Rendered ${records.length} crime markers`);
  }
  
  /**
   * Render hotspots as circles
   * @param {Array} hotspots - Hotspot data from API
   */
  function renderHotspots(hotspots) {
    if (!hotspotsLayer) return;
    
    // Clear existing hotspots
    hotspotsLayer.clearLayers();
    
    hotspots.forEach((hotspot, index) => {
      // Convert radius from degrees to meters (approximate)
      const radiusMeters = hotspot.radius * 111000;
      
      // Create circle
      const circle = L.circle(
        [hotspot.center_lat, hotspot.center_lon],
        {
          radius: Math.max(radiusMeters, 100),  // Minimum 100m radius
          fillColor: getHotspotColor(hotspot.crime_count),
          color: '#c0392b',
          weight: 2,
          opacity: 0.8,
          fillOpacity: 0.3
        }
      );
      
      // Add popup
      circle.bindPopup(`
        <div class="hotspot-popup">
          <h4>热点区域 #${index + 1}</h4>
          <p><strong>犯罪数量:</strong> ${hotspot.crime_count}</p>
          <p><strong>半径:</strong> ${radiusMeters.toFixed(0)}m</p>
          <p><strong>密度:</strong> ${hotspot.density.toFixed(2)}</p>
          <p><strong>中心:</strong> ${hotspot.center_lat.toFixed(6)}, ${hotspot.center_lon.toFixed(6)}</p>
        </div>
      `);
      
      hotspotsLayer.addLayer(circle);
      
      // Add center marker
      const centerMarker = L.marker(
        [hotspot.center_lat, hotspot.center_lon],
        {
          icon: L.divIcon({
            className: 'hotspot-center-icon',
            html: `<div style="background: #c0392b; color: white; border-radius: 50%; width: 24px; height: 24px; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 12px;">${index + 1}</div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12]
          })
        }
      );
      
      hotspotsLayer.addLayer(centerMarker);
    });
    
    console.log(`Rendered ${hotspots.length} hotspots`);
  }
  
  /**
   * Render patrol routes as polylines
   * @param {Array} routes - Route data from API
   */
  function renderPatrolRoutes(routes) {
    if (!patrolRoutesLayer) return;
    
    // Clear existing routes
    patrolRoutesLayer.clearLayers();
    
    routes.forEach((route, index) => {
      const color = VEHICLE_COLORS[index % VEHICLE_COLORS.length];
      
      // Extract coordinates from waypoints
      const coordinates = route.waypoints.map(wp => [wp.lat, wp.lon]);
      
      // Create polyline
      const polyline = L.polyline(coordinates, {
        color: color,
        weight: 4,
        opacity: 0.8,
        dashArray: '10, 5'
      });
      
      // Add popup
      polyline.bindPopup(`
        <div class="route-popup">
          <h4>巡逻车 #${route.vehicle_id + 1}</h4>
          <p><strong>总距离:</strong> ${(route.total_distance / 1000).toFixed(2)} km</p>
          <p><strong>途经点:</strong> ${route.waypoints.length}</p>
          <p><strong>覆盖热点:</strong> ${route.covered_hotspots.length}</p>
        </div>
      `);
      
      patrolRoutesLayer.addLayer(polyline);
      
      // Add waypoint markers
      route.waypoints.forEach((wp, wpIndex) => {
        const isDepot = wpIndex === 0 || wpIndex === route.waypoints.length - 1;
        
        const marker = L.circleMarker(
          [wp.lat, wp.lon],
          {
            radius: isDepot ? 8 : 5,
            fillColor: isDepot ? '#2c3e50' : color,
            color: '#fff',
            weight: 2,
            opacity: 1,
            fillOpacity: 0.9
          }
        );
        
        if (isDepot && wpIndex === 0) {
          marker.bindTooltip('起点/终点', { permanent: false });
        }
        
        patrolRoutesLayer.addLayer(marker);
      });
      
      // Add direction arrows
      addDirectionArrows(coordinates, color);
    });
    
    console.log(`Rendered ${routes.length} patrol routes`);
  }
  
  /**
   * Add direction arrows to route
   * @param {Array} coordinates - Route coordinates
   * @param {string} color - Arrow color
   */
  function addDirectionArrows(coordinates, color) {
    for (let i = 0; i < coordinates.length - 1; i += 3) {
      const start = coordinates[i];
      const end = coordinates[Math.min(i + 1, coordinates.length - 1)];
      
      // Calculate midpoint
      const midLat = (start[0] + end[0]) / 2;
      const midLon = (start[1] + end[1]) / 2;
      
      // Calculate angle
      const angle = Math.atan2(end[0] - start[0], end[1] - start[1]) * 180 / Math.PI;
      
      // Create arrow marker
      const arrow = L.marker([midLat, midLon], {
        icon: L.divIcon({
          className: 'route-arrow',
          html: `<div style="transform: rotate(${90 - angle}deg); color: ${color}; font-size: 16px;">➤</div>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8]
        })
      });
      
      patrolRoutesLayer.addLayer(arrow);
    }
  }
  
  /**
   * Get hotspot color based on crime count
   * @param {number} count - Crime count
   * @returns {string} Color hex code
   */
  function getHotspotColor(count) {
    if (count >= 20) return '#c0392b';  // 深红
    if (count >= 10) return '#e74c3c';  // 红色
    if (count >= 5) return '#e67e22';   // 橙色
    return '#f39c12';                    // 黄色
  }
  
  /**
   * Get Chinese name for crime type
   * @param {string} type - Crime type
   * @returns {string} Chinese name
   */
  function getCrimeTypeName(type) {
    const names = {
      theft: '盗窃',
      robbery: '抢劫',
      fraud: '诈骗',
      assault: '袭击',
      vandalism: '破坏公物',
      burglary: '入室盗窃'
    };
    return names[type] || type;
  }
  
  /**
   * Format timestamp for display
   * @param {string} timestamp - ISO timestamp
   * @returns {string} Formatted date string
   */
  function formatTimestamp(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleString('zh-CN');
  }
  
  /**
   * Clear all crime-related layers
   */
  function clearAll() {
    if (crimeMarkersLayer) crimeMarkersLayer.clearLayers();
    if (hotspotsLayer) hotspotsLayer.clearLayers();
    if (patrolRoutesLayer) patrolRoutesLayer.clearLayers();
  }
  
  /**
   * Toggle layer visibility
   * @param {string} layerName - Layer name ('crimes', 'hotspots', 'routes')
   * @param {boolean} visible - Visibility state
   */
  function setLayerVisibility(layerName, visible) {
    let layer;
    switch (layerName) {
      case 'crimes':
        layer = crimeMarkersLayer;
        break;
      case 'hotspots':
        layer = hotspotsLayer;
        break;
      case 'routes':
        layer = patrolRoutesLayer;
        break;
    }
    
    if (layer && map) {
      if (visible) {
        map.addLayer(layer);
      } else {
        map.removeLayer(layer);
      }
    }
  }
  
  // Public API
  return {
    init,
    renderCrimeMarkers,
    renderHotspots,
    renderPatrolRoutes,
    clearAll,
    setLayerVisibility,
    CRIME_COLORS,
    VEHICLE_COLORS
  };
})();

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CrimeLayerRenderer;
}
