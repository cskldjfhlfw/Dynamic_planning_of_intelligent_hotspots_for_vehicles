/**
 * API Service Module
 * Handles communication with the backend Flask API
 */

const ApiService = (function() {
  // Configuration
  const config = {
    baseUrl: 'http://localhost:5000/api',
    timeout: 30000
  };
  
  /**
   * Make HTTP request to API
   * @param {string} endpoint - API endpoint
   * @param {Object} options - Fetch options
   * @returns {Promise<Object>} Response data
   */
  async function request(endpoint, options = {}) {
    const url = `${config.baseUrl}${endpoint}`;
    
    const defaultOptions = {
      headers: {
        'Content-Type': 'application/json'
      }
    };
    
    const fetchOptions = { ...defaultOptions, ...options };
    
    try {
      const response = await fetch(url, fetchOptions);
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || `HTTP ${response.status}`);
      }
      
      return data;
    } catch (error) {
      console.error(`API Error [${endpoint}]:`, error);
      throw error;
    }
  }
  
  // ========== Crime Data API ==========
  
  /**
   * Generate simulated crime data
   * @param {Object} params - Generation parameters
   * @param {number} params.count - Number of records to generate
   * @param {Object} params.bounds - Geographic bounds {min_lat, max_lat, min_lon, max_lon}
   * @param {Object} params.time_range - Time range {start, end}
   * @param {number} params.max_offset - Maximum offset in meters
   * @returns {Promise<Object>} Generation result
   */
  async function generateCrimeData(params) {
    return request('/crime/generate', {
      method: 'POST',
      body: JSON.stringify(params)
    });
  }
  
  /**
   * Get crime records with optional filtering
   * @param {Object} params - Query parameters
   * @returns {Promise<Object>} Crime records
   */
  async function getCrimeRecords(params = {}) {
    const queryString = new URLSearchParams(params).toString();
    const endpoint = queryString ? `/crime/records?${queryString}` : '/crime/records';
    return request(endpoint);
  }
  
  /**
   * Get crime statistics
   * @returns {Promise<Object>} Statistics data
   */
  async function getCrimeStatistics() {
    return request('/crime/statistics');
  }
  
  /**
   * Delete crime records
   * @param {string} type - Optional crime type to delete
   * @returns {Promise<Object>} Deletion result
   */
  async function deleteCrimeRecords(type = null) {
    const endpoint = type ? `/crime/records?type=${type}` : '/crime/records';
    return request(endpoint, { method: 'DELETE' });
  }
  
  // ========== Hotspot Analysis API ==========
  
  /**
   * Analyze crime hotspots
   * @param {Object} params - Analysis parameters
   * @param {number} params.eps - DBSCAN epsilon
   * @param {number} params.min_samples - Minimum samples per cluster
   * @returns {Promise<Object>} Hotspot analysis results
   */
  async function analyzeHotspots(params = {}) {
    return request('/hotspots/analyze', {
      method: 'POST',
      body: JSON.stringify(params)
    });
  }
  
  /**
   * Get cached hotspot results
   * @returns {Promise<Object>} Hotspot data
   */
  async function getHotspots() {
    return request('/hotspots');
  }
  
  // ========== Route Optimization API ==========
  
  /**
   * Optimize patrol routes
   * @param {Object} params - Optimization parameters
   * @param {number} params.num_vehicles - Number of patrol vehicles
   * @param {number} params.depot_lat - Depot latitude
   * @param {number} params.depot_lon - Depot longitude
   * @param {string} params.algorithm - Algorithm to use ('vrp' or 'rl')
   * @returns {Promise<Object>} Optimized routes
   */
  async function optimizeRoutes(params = {}) {
    return request('/routes/optimize', {
      method: 'POST',
      body: JSON.stringify(params)
    });
  }
  
  /**
   * Get cached route results
   * @returns {Promise<Object>} Route data
   */
  async function getRoutes() {
    return request('/routes');
  }
  
  // ========== Health Check ==========
  
  /**
   * Check API health status
   * @returns {Promise<Object>} Health status
   */
  async function healthCheck() {
    return request('/health');
  }
  
  // Public API
  return {
    config,
    // Crime Data
    generateCrimeData,
    getCrimeRecords,
    getCrimeStatistics,
    deleteCrimeRecords,
    // Hotspots
    analyzeHotspots,
    getHotspots,
    // Routes
    optimizeRoutes,
    getRoutes,
    // Health
    healthCheck
  };
})();

// Export for module systems
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ApiService;
}
