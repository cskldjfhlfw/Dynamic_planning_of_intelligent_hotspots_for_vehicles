/**
 * OSM Parser Module
 * Parses OpenStreetMap XML data and extracts nodes, ways, buildings, and roads
 */

const OSMParser = (function() {
  
  /**
   * Parse OSM XML string and extract geographic data
   * @param {string} xmlString - OSM XML content
   * @returns {OSMData} Parsed OSM data object
   */
  function parse(xmlString) {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlString, 'text/xml');
    
    // Check for parsing errors
    const parseError = xmlDoc.querySelector('parsererror');
    if (parseError) {
      throw new Error('OSM文件格式无效: XML解析失败');
    }
    
    const osmData = {
      bounds: null,
      nodes: new Map(),
      ways: [],
      buildings: [],
      roads: [],
      pois: [],      // POI兴趣点
      areas: [],     // 区域（公园、水域等）
      railways: [],  // 铁路
      waterways: []  // 水域和河流
    };
    
    // Parse bounds
    const boundsEl = xmlDoc.querySelector('bounds');
    if (boundsEl) {
      osmData.bounds = {
        minLat: parseFloat(boundsEl.getAttribute('minlat')),
        maxLat: parseFloat(boundsEl.getAttribute('maxlat')),
        minLon: parseFloat(boundsEl.getAttribute('minlon')),
        maxLon: parseFloat(boundsEl.getAttribute('maxlon'))
      };
    }
    
    // Parse all nodes
    const nodeElements = xmlDoc.querySelectorAll('node');
    nodeElements.forEach(nodeEl => {
      const node = parseNode(nodeEl);
      osmData.nodes.set(node.id, node);
    });
    
    // Parse all ways
    const wayElements = xmlDoc.querySelectorAll('way');
    wayElements.forEach(wayEl => {
      const way = parseWay(wayEl);
      osmData.ways.push(way);
    });
    
    // Extract buildings, roads, areas from ways
    osmData.ways.forEach(way => {
      if (way.tags.building) {
        const building = wayToBuilding(way, osmData.nodes);
        if (building) {
          osmData.buildings.push(building);
        }
      }
      if (way.tags.highway) {
        const road = wayToRoad(way, osmData.nodes);
        if (road) {
          osmData.roads.push(road);
        }
      }
      if (way.tags.railway) {
        const railway = wayToRailway(way, osmData.nodes);
        if (railway) {
          osmData.railways.push(railway);
        }
      }
      // 提取水域和河流
      if (way.tags.waterway || way.tags.natural === 'water' || way.tags.water) {
        const waterway = wayToWaterway(way, osmData.nodes);
        if (waterway) {
          osmData.waterways.push(waterway);
        }
      }
      // 提取区域（公园、水域、绿地等）
      if (way.tags.landuse || way.tags.leisure || way.tags.natural || way.tags.amenity) {
        const area = wayToArea(way, osmData.nodes);
        if (area) {
          osmData.areas.push(area);
        }
      }
    });
    
    // Extract POIs from nodes with tags (点状POI)
    osmData.nodes.forEach(node => {
      if (Object.keys(node.tags).length > 0) {
        // 有标签的节点可能是POI
        if (node.tags.amenity || node.tags.shop || node.tags.tourism || 
            node.tags.place || node.tags.name) {
          osmData.pois.push({
            id: node.id,
            lat: node.lat,
            lon: node.lon,
            tags: node.tags,
            name: node.tags.name || node.tags['name:zh'] || null,
            type: node.tags.amenity || node.tags.shop || node.tags.tourism || node.tags.place || 'poi',
            boundary: null // 点状POI没有边界
          });
        }
      }
    });
    
    // Extract POIs from ways with tags (面状POI，有边界)
    osmData.ways.forEach(way => {
      // 检查是否是POI类型的way（不是建筑、道路等）
      if ((way.tags.amenity || way.tags.shop || way.tags.tourism || way.tags.leisure) && 
          !way.tags.building && !way.tags.highway && !way.tags.railway) {
        const coordinates = [];
        let centerLat = 0, centerLon = 0;
        
        for (const nodeRef of way.nodeRefs) {
          const node = osmData.nodes.get(nodeRef);
          if (node) {
            coordinates.push([node.lat, node.lon]);
            centerLat += node.lat;
            centerLon += node.lon;
          }
        }
        
        if (coordinates.length >= 3) {
          centerLat /= coordinates.length;
          centerLon /= coordinates.length;
          
          osmData.pois.push({
            id: way.id,
            lat: centerLat,
            lon: centerLon,
            tags: way.tags,
            name: way.tags.name || way.tags['name:zh'] || null,
            type: way.tags.amenity || way.tags.shop || way.tags.tourism || way.tags.leisure || 'poi',
            boundary: coordinates // 面状POI有边界
          });
        }
      }
    });
    
    return osmData;
  }
  
  /**
   * Parse a single node element
   * @param {Element} nodeEl - XML node element
   * @returns {Node} Parsed node object
   */
  function parseNode(nodeEl) {
    const node = {
      id: nodeEl.getAttribute('id'),
      lat: parseFloat(nodeEl.getAttribute('lat')),
      lon: parseFloat(nodeEl.getAttribute('lon')),
      tags: {}
    };
    
    // Parse tags
    const tagElements = nodeEl.querySelectorAll('tag');
    tagElements.forEach(tagEl => {
      const k = tagEl.getAttribute('k');
      const v = tagEl.getAttribute('v');
      node.tags[k] = v;
    });
    
    return node;
  }
  
  /**
   * Parse a single way element
   * @param {Element} wayEl - XML way element
   * @returns {Way} Parsed way object
   */
  function parseWay(wayEl) {
    const way = {
      id: wayEl.getAttribute('id'),
      nodeRefs: [],
      tags: {}
    };
    
    // Parse node references
    const ndElements = wayEl.querySelectorAll('nd');
    ndElements.forEach(ndEl => {
      way.nodeRefs.push(ndEl.getAttribute('ref'));
    });
    
    // Parse tags
    const tagElements = wayEl.querySelectorAll('tag');
    tagElements.forEach(tagEl => {
      const k = tagEl.getAttribute('k');
      const v = tagEl.getAttribute('v');
      way.tags[k] = v;
    });
    
    return way;
  }
  
  /**
   * Convert a way to a building object
   * @param {Way} way - Way object with building tag
   * @param {Map} nodes - Map of all nodes
   * @returns {Building|null} Building object or null if invalid
   */
  function wayToBuilding(way, nodes) {
    const coordinates = [];
    
    for (const nodeRef of way.nodeRefs) {
      const node = nodes.get(nodeRef);
      if (node) {
        coordinates.push([node.lat, node.lon]);
      }
    }
    
    // Need at least 3 points for a polygon
    if (coordinates.length < 3) {
      return null;
    }
    
    return {
      id: way.id,
      coordinates: coordinates,
      tags: way.tags,
      name: way.tags.name || way.tags['name:zh'] || null
    };
  }
  
  /**
   * Convert a way to a road object
   */
  function wayToRoad(way, nodes) {
    const coordinates = [];
    
    for (const nodeRef of way.nodeRefs) {
      const node = nodes.get(nodeRef);
      if (node) {
        coordinates.push([node.lat, node.lon]);
      }
    }
    
    if (coordinates.length < 2) return null;
    
    return {
      id: way.id,
      coordinates: coordinates,
      tags: way.tags,
      name: way.tags.name || way.tags['name:zh'] || null,
      type: way.tags.highway
    };
  }
  
  /**
   * Convert a way to a railway object
   */
  function wayToRailway(way, nodes) {
    const coordinates = [];
    
    for (const nodeRef of way.nodeRefs) {
      const node = nodes.get(nodeRef);
      if (node) {
        coordinates.push([node.lat, node.lon]);
      }
    }
    
    if (coordinates.length < 2) return null;
    
    return {
      id: way.id,
      coordinates: coordinates,
      tags: way.tags,
      name: way.tags.name || way.tags['name:zh'] || null,
      type: way.tags.railway
    };
  }
  
  /**
   * Convert a way to a waterway object (rivers, streams, lakes, etc.)
   */
  function wayToWaterway(way, nodes) {
    const coordinates = [];
    
    for (const nodeRef of way.nodeRefs) {
      const node = nodes.get(nodeRef);
      if (node) {
        coordinates.push([node.lat, node.lon]);
      }
    }
    
    if (coordinates.length < 2) return null;
    
    // 确定水域类型
    let waterType = 'water';
    if (way.tags.waterway) waterType = way.tags.waterway;
    else if (way.tags.water) waterType = way.tags.water;
    else if (way.tags.natural === 'water') waterType = 'lake';
    
    // 判断是线性水域（河流）还是面状水域（湖泊）
    const isPolygon = coordinates.length >= 3 && 
      (way.tags.natural === 'water' || way.tags.water || 
       coordinates[0][0] === coordinates[coordinates.length-1][0] && 
       coordinates[0][1] === coordinates[coordinates.length-1][1]);
    
    return {
      id: way.id,
      coordinates: coordinates,
      tags: way.tags,
      name: way.tags.name || way.tags['name:zh'] || null,
      type: waterType,
      isPolygon: isPolygon
    };
  }
  
  /**
   * Convert a way to an area object (parks, water, etc.)
   */
  function wayToArea(way, nodes) {
    const coordinates = [];
    
    for (const nodeRef of way.nodeRefs) {
      const node = nodes.get(nodeRef);
      if (node) {
        coordinates.push([node.lat, node.lon]);
      }
    }
    
    if (coordinates.length < 3) return null;
    
    // 确定区域类型
    let areaType = 'unknown';
    if (way.tags.landuse) areaType = way.tags.landuse;
    else if (way.tags.leisure) areaType = way.tags.leisure;
    else if (way.tags.natural) areaType = way.tags.natural;
    else if (way.tags.amenity) areaType = way.tags.amenity;
    
    return {
      id: way.id,
      coordinates: coordinates,
      tags: way.tags,
      name: way.tags.name || way.tags['name:zh'] || null,
      type: areaType
    };
  }

  
  /**
   * Pretty print OSM data for debugging
   * @param {OSMData} data - Parsed OSM data
   * @returns {string} JSON string representation
   */
  function prettyPrint(data) {
    const output = {
      bounds: data.bounds,
      nodeCount: data.nodes.size,
      wayCount: data.ways.length,
      buildingCount: data.buildings.length,
      roadCount: data.roads.length,
      nodes: Array.from(data.nodes.entries()).map(([id, node]) => ({
        id: node.id,
        lat: node.lat,
        lon: node.lon,
        tags: node.tags
      })),
      ways: data.ways.map(way => ({
        id: way.id,
        nodeRefs: way.nodeRefs,
        tags: way.tags
      })),
      buildings: data.buildings.map(b => ({
        id: b.id,
        name: b.name,
        coordinateCount: b.coordinates.length,
        tags: b.tags
      })),
      roads: data.roads.map(r => ({
        id: r.id,
        name: r.name,
        type: r.type,
        coordinateCount: r.coordinates.length
      }))
    };
    
    return JSON.stringify(output, null, 2);
  }
  
  /**
   * Calculate center point from bounds
   * @param {Bounds} bounds - Bounds object
   * @returns {[number, number]} Center point [lat, lon]
   */
  function calculateCenter(bounds) {
    if (!bounds) return [39.5, 116.7]; // Default center (Langfang area)
    
    const centerLat = (bounds.minLat + bounds.maxLat) / 2;
    const centerLon = (bounds.minLon + bounds.maxLon) / 2;
    
    return [centerLat, centerLon];
  }
  
  // Public API
  return {
    parse,
    prettyPrint,
    calculateCenter,
    // Expose internal functions for testing
    _parseNode: parseNode,
    _parseWay: parseWay,
    _wayToBuilding: wayToBuilding,
    _wayToRoad: wayToRoad
  };
})();

// Export for module systems if available
if (typeof module !== 'undefined' && module.exports) {
  module.exports = OSMParser;
}
