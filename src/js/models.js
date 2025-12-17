/**
 * Data Models Module
 * Defines data structures for buildings, roads, and bounds
 */

/**
 * @typedef {Object} Node
 * @property {string} id - Unique node identifier
 * @property {number} lat - Latitude coordinate
 * @property {number} lon - Longitude coordinate
 * @property {Object.<string, string>} tags - Key-value tags
 */

/**
 * @typedef {Object} Way
 * @property {string} id - Unique way identifier
 * @property {string[]} nodeRefs - Array of node IDs
 * @property {Object.<string, string>} tags - Key-value tags
 */

/**
 * @typedef {Object} Building
 * @property {string} id - Unique building identifier
 * @property {Array.<[number, number]>} coordinates - Array of [lat, lon] pairs
 * @property {Object.<string, string>} tags - Key-value tags
 * @property {string|null} name - Building name if available
 */

/**
 * @typedef {Object} Road
 * @property {string} id - Unique road identifier
 * @property {Array.<[number, number]>} coordinates - Array of [lat, lon] pairs
 * @property {Object.<string, string>} tags - Key-value tags
 * @property {string|null} name - Road name if available
 * @property {string} type - Highway type (e.g., 'primary', 'residential')
 */

/**
 * @typedef {Object} Bounds
 * @property {number} minLat - Minimum latitude
 * @property {number} maxLat - Maximum latitude
 * @property {number} minLon - Minimum longitude
 * @property {number} maxLon - Maximum longitude
 */

/**
 * @typedef {Object} OSMData
 * @property {Bounds|null} bounds - Geographic bounds
 * @property {Map.<string, Node>} nodes - Map of nodes by ID
 * @property {Way[]} ways - Array of all ways
 * @property {Building[]} buildings - Array of buildings
 * @property {Road[]} roads - Array of roads
 */

/**
 * Road type style configuration
 * Maps highway tag values to visual styles
 */
const RoadStyles = {
  motorway: { color: '#e892a2', weight: 5, name: '高速公路' },
  motorway_link: { color: '#e892a2', weight: 4, name: '高速匝道' },
  trunk: { color: '#f9b29c', weight: 4, name: '国道' },
  trunk_link: { color: '#f9b29c', weight: 3, name: '国道匝道' },
  primary: { color: '#fcd6a4', weight: 4, name: '省道' },
  primary_link: { color: '#fcd6a4', weight: 3, name: '省道匝道' },
  secondary: { color: '#f7fabf', weight: 3, name: '县道' },
  secondary_link: { color: '#f7fabf', weight: 2, name: '县道匝道' },
  tertiary: { color: '#ffffff', weight: 3, name: '乡道' },
  tertiary_link: { color: '#ffffff', weight: 2, name: '乡道匝道' },
  residential: { color: '#ffffff', weight: 2, name: '居民区道路' },
  living_street: { color: '#ededed', weight: 2, name: '生活街道' },
  service: { color: '#ffffff', weight: 1, name: '服务道路' },
  unclassified: { color: '#ffffff', weight: 2, name: '未分类道路' },
  footway: { color: '#fa8072', weight: 1, name: '人行道' },
  cycleway: { color: '#0000ff', weight: 1, name: '自行车道' },
  path: { color: '#996633', weight: 1, name: '小路' },
  default: { color: '#cccccc', weight: 2, name: '其他道路' }
};

/**
 * Building style configuration
 */
const BuildingStyles = {
  default: {
    fillColor: '#d4a373',
    fillOpacity: 0.6,
    color: '#8b6914',
    weight: 1
  },
  highlight: {
    fillColor: '#ff6b6b',
    fillOpacity: 0.8,
    color: '#c92a2a',
    weight: 2
  }
};

/**
 * Get road style by highway type
 * @param {string} highwayType - Highway tag value
 * @returns {Object} Style configuration
 */
function getRoadStyle(highwayType) {
  return RoadStyles[highwayType] || RoadStyles.default;
}

/**
 * Get road type display name
 * @param {string} highwayType - Highway tag value
 * @returns {string} Display name in Chinese
 */
function getRoadTypeName(highwayType) {
  const style = RoadStyles[highwayType] || RoadStyles.default;
  return style.name;
}

// Export for module systems if available
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { RoadStyles, BuildingStyles, getRoadStyle, getRoadTypeName };
}
