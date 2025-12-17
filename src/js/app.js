/**
 * Main Application Entry Point
 * Initializes the patrol route visualization system
 */

const App = (function() {
  // Configuration
  const config = {
    osmFilePath: 'GISDATA/OSM/map.osm',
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
  let backendAvailable = false;
  let vehicleSimManager = null;
  let simulationPanel = null;
  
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
    
    // Crime layer controls
    const crimeLayerCheckbox = document.getElementById('crimeLayer');
    const hotspotLayerCheckbox = document.getElementById('hotspotLayer');
    const routeLayerCheckbox = document.getElementById('routeLayer');
    
    if (crimeLayerCheckbox) {
      crimeLayerCheckbox.addEventListener('change', function() {
        CrimeLayerRenderer.setLayerVisibility('crimes', this.checked);
      });
    }
    
    if (hotspotLayerCheckbox) {
      hotspotLayerCheckbox.addEventListener('change', function() {
        CrimeLayerRenderer.setLayerVisibility('hotspots', this.checked);
      });
    }
    
    if (routeLayerCheckbox) {
      routeLayerCheckbox.addEventListener('change', function() {
        CrimeLayerRenderer.setLayerVisibility('routes', this.checked);
      });
    }
  }
  
  /**
   * Set up crime analysis controls
   */
  function setupCrimeControls() {
    const generateBtn = document.getElementById('generateBtn');
    const analyzeBtn = document.getElementById('analyzeBtn');
    const optimizeBtn = document.getElementById('optimizeBtn');
    const clearBtn = document.getElementById('clearBtn');
    const algorithmSelect = document.getElementById('algorithmSelect');
    const algorithmHint = document.getElementById('algorithmHint');
    
    if (generateBtn) {
      generateBtn.addEventListener('click', handleGenerateCrime);
    }
    
    if (analyzeBtn) {
      analyzeBtn.addEventListener('click', handleAnalyzeHotspots);
    }
    
    if (optimizeBtn) {
      optimizeBtn.addEventListener('click', handleOptimizeRoutes);
    }
    
    if (clearBtn) {
      clearBtn.addEventListener('click', handleClearData);
    }
    
    // 算法选择提示更新
    if (algorithmSelect && algorithmHint) {
      algorithmSelect.addEventListener('change', function() {
        const hints = {
          'vrp': '最近邻启发式 + 2-opt局部搜索优化',
          'vrp_greedy': '纯贪心算法，速度最快'
        };
        algorithmHint.textContent = hints[this.value] || '';
      });
    }
  }
  
  /**
   * Handle generate crime data button click
   */
  async function handleGenerateCrime() {
    if (!backendAvailable) {
      alert('后端服务未连接，请先启动Flask服务');
      return;
    }
    
    const btn = document.getElementById('generateBtn');
    const countInput = document.getElementById('crimeCount');
    const count = parseInt(countInput.value) || 200;
    
    btn.classList.add('loading');
    btn.textContent = '生成中';
    
    try {
      // Use map bounds if available
      let bounds = {
        min_lat: 39.45,
        max_lat: 39.55,
        min_lon: 116.65,
        max_lon: 116.80
      };
      
      if (appOsmData && appOsmData.bounds) {
        bounds = {
          min_lat: appOsmData.bounds.minLat,
          max_lat: appOsmData.bounds.maxLat,
          min_lon: appOsmData.bounds.minLon,
          max_lon: appOsmData.bounds.maxLon
        };
      }
      
      const result = await ApiService.generateCrimeData({
        count: count,
        bounds: bounds
      });
      
      console.log('Generated crime data:', result);
      
      // Fetch and display records
      const records = await ApiService.getCrimeRecords({ page_size: 1000 });
      CrimeLayerRenderer.renderCrimeMarkers(records.records);
      
      // Update stats
      document.getElementById('crimeTotal').textContent = records.total;
      
      // Enable crime layer checkbox
      const crimeLayerCheckbox = document.getElementById('crimeLayer');
      if (crimeLayerCheckbox) crimeLayerCheckbox.checked = true;
      
      // 刷新数据管理页面
      if (dataManager) {
        dataManager.refreshData();
      }
      
      alert(`成功生成 ${result.count} 条犯罪记录`);
      
    } catch (error) {
      console.error('Generate crime error:', error);
      alert('生成犯罪数据失败: ' + error.message);
    } finally {
      btn.classList.remove('loading');
      btn.textContent = '生成数据';
    }
  }
  
  /**
   * Handle analyze hotspots button click
   */
  async function handleAnalyzeHotspots() {
    if (!backendAvailable) {
      alert('后端服务未连接，请先启动Flask服务');
      return;
    }
    
    const btn = document.getElementById('analyzeBtn');
    btn.classList.add('loading');
    btn.textContent = '分析中';
    
    try {
      const result = await ApiService.analyzeHotspots({
        eps: 0.008,
        min_samples: 3
      });
      
      console.log('Hotspot analysis:', result);
      
      if (result.hotspots && result.hotspots.length > 0) {
        CrimeLayerRenderer.renderHotspots(result.hotspots);
        document.getElementById('hotspotTotal').textContent = result.count;
        
        // Enable hotspot layer checkbox
        const hotspotLayerCheckbox = document.getElementById('hotspotLayer');
        if (hotspotLayerCheckbox) hotspotLayerCheckbox.checked = true;
        
        // 更新数据管理页面的热点数量
        if (dataManager) {
          dataManager.updateHotspotCount(result.count);
        }
        
        alert(`识别出 ${result.count} 个犯罪热点区域`);
      } else {
        alert('未发现明显的犯罪热点，请先生成更多数据');
      }
      
    } catch (error) {
      console.error('Analyze hotspots error:', error);
      alert('热点分析失败: ' + error.message);
    } finally {
      btn.classList.remove('loading');
      btn.textContent = '分析热点';
    }
  }
  
  /**
   * Handle optimize routes button click
   */
  async function handleOptimizeRoutes() {
    if (!backendAvailable) {
      alert('后端服务未连接，请先启动Flask服务');
      return;
    }
    
    const btn = document.getElementById('optimizeBtn');
    const vehicleInput = document.getElementById('vehicleCount');
    const algorithmSelect = document.getElementById('algorithmSelect');
    const numVehicles = parseInt(vehicleInput.value) || 3;
    const algorithm = algorithmSelect?.value || 'vrp';
    
    btn.classList.add('loading');
    btn.querySelector('span:last-child').textContent = algorithm === 'rl' ? '强化学习优化中...' : '优化中...';
    
    try {
      // 重置车辆模拟状态（清除旧的车辆标记和数据）
      if (vehicleSimManager) {
        vehicleSimManager.resetSimulation();
      }
      
      // 清除3D模式下的车辆（如果在3D模式）
      if (is3dMode && typeof ThreeJS3DRenderer !== 'undefined' && ThreeJS3DRenderer.clearVehicles) {
        ThreeJS3DRenderer.clearVehicles();
      }
      
      // 使用吸附到道路的路线优化API（支持车辆模拟）
      const response = await fetch('http://localhost:5000/api/routes/optimize-snapped', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          num_vehicles: numVehicles,
          algorithm: algorithm
        })
      });
      
      const result = await response.json();
      console.log('Route optimization (snapped):', result);
      
      if (result.routes && result.routes.length > 0) {
        CrimeLayerRenderer.renderPatrolRoutes(result.routes);
        
        // 缓存路线数据供3D模式使用
        window.cachedPatrolRoutes = result.routes;
        
        // 更新3D模式下的路线显示
        if (is3dMode && typeof ThreeJS3DRenderer !== 'undefined' && ThreeJS3DRenderer.addPatrolRoutes) {
          // 先清除旧路线
          if (ThreeJS3DRenderer.clearPatrolRoutes) {
            ThreeJS3DRenderer.clearPatrolRoutes();
          }
          ThreeJS3DRenderer.addPatrolRoutes(result.routes);
        }
        
        // Enable route layer checkbox
        const routeLayerCheckbox = document.getElementById('routeLayer');
        if (routeLayerCheckbox) routeLayerCheckbox.checked = true;
        
        // Calculate total distance
        const totalDist = result.routes.reduce((sum, r) => sum + r.total_distance, 0);
        const algorithmName = algorithm === 'rl' ? '强化学习' : 'VRP';
        alert(`已生成 ${result.routes.length} 条巡逻路线\n算法: ${algorithmName}\n总距离: ${(totalDist/1000).toFixed(2)} km\n现在可以启动巡逻模拟了！`);
      } else {
        alert('无法生成路线，请先进行热点分析');
      }
      
    } catch (error) {
      console.error('Optimize routes error:', error);
      alert('路线优化失败: ' + error.message);
    } finally {
      btn.classList.remove('loading');
      btn.querySelector('span:last-child').textContent = '优化路线';
    }
  }
  
  /**
   * Handle clear data button click
   */
  async function handleClearData() {
    if (!backendAvailable) {
      CrimeLayerRenderer.clearAll();
      return;
    }
    
    if (!confirm('确定要清除所有犯罪数据吗？')) {
      return;
    }
    
    const btn = document.getElementById('clearBtn');
    btn.classList.add('loading');
    
    try {
      await ApiService.deleteCrimeRecords();
      CrimeLayerRenderer.clearAll();
      
      document.getElementById('crimeTotal').textContent = '0';
      document.getElementById('hotspotTotal').textContent = '0';
      
      // Uncheck layer checkboxes
      ['crimeLayer', 'hotspotLayer', 'routeLayer'].forEach(id => {
        const checkbox = document.getElementById(id);
        if (checkbox) checkbox.checked = false;
      });
      
      // 刷新数据管理页面
      if (dataManager) {
        dataManager.refreshData();
      }
      
      alert('数据已清除');
      
    } catch (error) {
      console.error('Clear data error:', error);
      alert('清除数据失败: ' + error.message);
    } finally {
      btn.classList.remove('loading');
    }
  }
  
  /**
   * Initialize vehicle simulation system
   */
  function initVehicleSimulation(map) {
    console.log('=== initVehicleSimulation called ===');
    console.log('VehicleSimulationManager available:', typeof VehicleSimulationManager !== 'undefined');
    
    if (typeof VehicleSimulationManager === 'undefined') {
      console.error('VehicleSimulationManager not loaded!');
      return;
    }
    
    try {
      // Create simulation manager
      vehicleSimManager = new VehicleSimulationManager({
        apiBase: 'http://localhost:5000/api',
        wsUrl: 'http://localhost:5000',
        onStatusChange: (status) => {
          console.log('Simulation status changed:', status);
          updateSimulationStatus(status);
          // 同时更新3D模式下的状态显示
          if (is3dMode && typeof ThreeJS3DRenderer !== 'undefined' && ThreeJS3DRenderer.updateSimulationStatus3D) {
            ThreeJS3DRenderer.updateSimulationStatus3D(status);
          }
        },
        onVehicleUpdate: (vehicles) => {
          console.log('Vehicle update:', vehicles.length, 'vehicles');
          updateVehicleStatusList(vehicles);
          // 同时更新3D模式下的车辆列表
          if (is3dMode && typeof ThreeJS3DRenderer !== 'undefined' && ThreeJS3DRenderer.updateVehicleList3D) {
            ThreeJS3DRenderer.updateVehicleList3D(vehicles);
          }
        }
      });
      
      // Initialize with map
      vehicleSimManager.init(map);
      console.log('VehicleSimulationManager initialized');
      
      // Setup sidebar simulation panel controls
      setupSidebarSimulationControls();
      
      // Setup 3D mode simulation callbacks
      setup3DSimulationCallbacks();
      
      console.log('=== Vehicle simulation setup complete ===');
    } catch (error) {
      console.error('Error initializing vehicle simulation:', error);
    }
  }
  
  /**
   * Setup sidebar simulation panel controls
   */
  function setupSidebarSimulationControls() {
    // Speed slider sync
    const speedSlider = document.getElementById('simSpeedSlider');
    const speedInput = document.getElementById('simSpeed');
    if (speedSlider && speedInput) {
      speedSlider.addEventListener('input', () => {
        speedInput.value = speedSlider.value;
      });
      speedInput.addEventListener('change', () => {
        speedSlider.value = speedInput.value;
      });
    }
    
    // Start button
    const startBtn = document.getElementById('startSimBtn');
    if (startBtn) {
      startBtn.addEventListener('click', handleStartSimulation);
    }
    
    // Stop button
    const stopBtn = document.getElementById('stopSimBtn');
    if (stopBtn) {
      stopBtn.addEventListener('click', handleStopSimulation);
    }
  }
  
  /**
   * Setup 3D mode simulation callbacks
   */
  function setup3DSimulationCallbacks() {
    // 3D模式下开始模拟的回调
    window.onSimulation3DStart = async (options) => {
      if (!vehicleSimManager) {
        alert('模拟管理器未初始化');
        return;
      }
      
      const startBtn = document.getElementById('sim3d-start-btn');
      const stopBtn = document.getElementById('sim3d-stop-btn');
      
      if (startBtn) {
        startBtn.disabled = true;
        startBtn.innerHTML = '<span>⏳</span><span>启动中...</span>';
      }
      
      try {
        await vehicleSimManager.startSimulation({
          speed: options.speed || 40,
          loop: options.loop !== false
        });
        if (stopBtn) stopBtn.disabled = false;
      } catch (error) {
        alert('启动模拟失败: ' + error.message);
        if (startBtn) startBtn.disabled = false;
      } finally {
        if (startBtn) startBtn.innerHTML = '<span>▶️</span><span>开始</span>';
      }
    };
    
    // 3D模式下停止模拟的回调
    window.onSimulation3DStop = async () => {
      if (!vehicleSimManager) return;
      
      const startBtn = document.getElementById('sim3d-start-btn');
      const stopBtn = document.getElementById('sim3d-stop-btn');
      
      if (stopBtn) {
        stopBtn.disabled = true;
        stopBtn.innerHTML = '<span>⏳</span><span>停止中...</span>';
      }
      
      try {
        await vehicleSimManager.stopSimulation();
        if (startBtn) startBtn.disabled = false;
      } catch (error) {
        alert('停止模拟失败: ' + error.message);
        if (stopBtn) stopBtn.disabled = false;
      } finally {
        if (stopBtn) stopBtn.innerHTML = '<span>⏹️</span><span>停止</span>';
      }
    };
  }
  
  /**
   * Handle start simulation button click
   */
  async function handleStartSimulation() {
    if (!vehicleSimManager) {
      alert('模拟管理器未初始化');
      return;
    }
    
    const startBtn = document.getElementById('startSimBtn');
    const stopBtn = document.getElementById('stopSimBtn');
    const speedInput = document.getElementById('simSpeed');
    const loopCheckbox = document.getElementById('loopCheckbox');
    
    const speed = parseInt(speedInput?.value) || 40;
    const loop = loopCheckbox?.checked !== false;
    
    startBtn.disabled = true;
    startBtn.querySelector('span:last-child').textContent = '启动中...';
    
    try {
      await vehicleSimManager.startSimulation({
        speed: speed,
        loop: loop
      });
      stopBtn.disabled = false;
    } catch (error) {
      alert('启动模拟失败: ' + error.message);
      startBtn.disabled = false;
    } finally {
      startBtn.querySelector('span:last-child').textContent = '开始模拟';
    }
  }
  
  /**
   * Handle stop simulation button click
   */
  async function handleStopSimulation() {
    if (!vehicleSimManager) return;
    
    const startBtn = document.getElementById('startSimBtn');
    const stopBtn = document.getElementById('stopSimBtn');
    
    stopBtn.disabled = true;
    stopBtn.querySelector('span:last-child').textContent = '停止中...';
    
    try {
      await vehicleSimManager.stopSimulation();
      startBtn.disabled = false;
    } catch (error) {
      alert('停止模拟失败: ' + error.message);
      stopBtn.disabled = false;
    } finally {
      stopBtn.querySelector('span:last-child').textContent = '停止模拟';
    }
  }
  
  /**
   * Update simulation status display
   */
  function updateSimulationStatus(status) {
    const statusDot = document.getElementById('simStatusDot');
    const statusText = document.getElementById('simStatusText');
    const startBtn = document.getElementById('startSimBtn');
    const stopBtn = document.getElementById('stopSimBtn');
    
    if (status.simulationStatus === 'running') {
      if (statusDot) statusDot.className = 'status-dot running';
      if (statusText) statusText.textContent = '运行中';
      if (startBtn) startBtn.disabled = true;
      if (stopBtn) stopBtn.disabled = false;
    } else if (status.simulationStatus === 'stopped') {
      if (statusDot) statusDot.className = 'status-dot stopped';
      if (statusText) statusText.textContent = '已停止';
      if (startBtn) startBtn.disabled = false;
      if (stopBtn) stopBtn.disabled = true;
    }
    
    if (status.connected !== undefined) {
      if (statusDot) statusDot.className = status.connected ? 'status-dot connected' : 'status-dot stopped';
      if (statusText && !status.simulationStatus) {
        statusText.textContent = status.connected ? '已连接' : '未连接';
      }
    }
  }
  
  /**
   * Update vehicle status list in sidebar
   */
  function updateVehicleStatusList(vehicles) {
    const container = document.getElementById('vehicleStatusList');
    if (!container) return;
    
    if (!vehicles || vehicles.length === 0) {
      container.innerHTML = '<p class="empty-hint">暂无车辆数据</p>';
      return;
    }
    
    const statusNames = {
      'patrolling': '巡逻中',
      'at_waypoint': '到达路径点',
      'idle': '待命',
      'completed': '已完成'
    };
    
    container.innerHTML = vehicles.map(v => `
      <div class="vehicle-status-item">
        <span class="vehicle-dot ${v.status}"></span>
        <span class="vehicle-info">车辆 #${v.vehicle_id} - ${statusNames[v.status] || v.status}</span>
        <span class="vehicle-speed">${v.speed.toFixed(0)} km/h</span>
      </div>
    `).join('');
  }
  
  /**
   * Check backend availability
   */
  async function checkBackend() {
    try {
      await ApiService.healthCheck();
      backendAvailable = true;
      console.log('Backend service connected');
      
      // Load existing data
      const stats = await ApiService.getCrimeStatistics();
      if (stats.total > 0) {
        document.getElementById('crimeTotal').textContent = stats.total;
        
        // Load and display existing records
        const records = await ApiService.getCrimeRecords({ page_size: 1000 });
        CrimeLayerRenderer.renderCrimeMarkers(records.records);
        
        const crimeLayerCheckbox = document.getElementById('crimeLayer');
        if (crimeLayerCheckbox) crimeLayerCheckbox.checked = true;
      }
      
      // Load existing hotspots
      const hotspots = await ApiService.getHotspots();
      if (hotspots.hotspots && hotspots.hotspots.length > 0) {
        CrimeLayerRenderer.renderHotspots(hotspots.hotspots);
        document.getElementById('hotspotTotal').textContent = hotspots.count;
        
        const hotspotLayerCheckbox = document.getElementById('hotspotLayer');
        if (hotspotLayerCheckbox) hotspotLayerCheckbox.checked = true;
      }
      
    } catch (error) {
      console.warn('Backend not available:', error.message);
      backendAvailable = false;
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
      // Switch to 3D mode
      enter3dMode();
    } else {
      // Switch back to 2D mode
      exit3dMode();
    }
  }
  
  /**
   * Load crime data into 3D scene
   */
  async function load3DCrimeData() {
    if (!backendAvailable) {
      console.log('后端不可用，跳过3D犯罪数据加载');
      return;
    }
    
    console.log('开始加载3D犯罪数据...');
    
    try {
      // 总是尝试加载犯罪点（不管checkbox状态）
      const records = await ApiService.getCrimeRecords({ page_size: 1000 });
      console.log('获取到犯罪记录:', records);
      if (records.records && records.records.length > 0) {
        console.log('第一条记录:', records.records[0]);
        ThreeJS3DRenderer.addCrimeMarkers(records.records);
        console.log('3D犯罪点已加载:', records.records.length);
      } else {
        console.log('没有犯罪记录数据');
      }
      
      // 总是尝试加载热点区域
      const hotspots = await ApiService.getHotspots();
      console.log('获取到热点数据:', hotspots);
      if (hotspots.hotspots && hotspots.hotspots.length > 0) {
        console.log('第一个热点:', hotspots.hotspots[0]);
        ThreeJS3DRenderer.addHotspots(hotspots.hotspots);
        console.log('3D热点区域已加载:', hotspots.hotspots.length);
      } else {
        console.log('没有热点数据');
      }
      
      // 加载巡逻路线（如果有缓存的路线数据）
      if (window.cachedPatrolRoutes && window.cachedPatrolRoutes.length > 0) {
        console.log('缓存的路线数据:', window.cachedPatrolRoutes);
        console.log('第一条路线:', window.cachedPatrolRoutes[0]);
        ThreeJS3DRenderer.addPatrolRoutes(window.cachedPatrolRoutes);
        console.log('3D巡逻路线已加载:', window.cachedPatrolRoutes.length);
      } else {
        console.log('没有缓存的巡逻路线数据');
      }
      
    } catch (error) {
      console.error('加载3D犯罪数据失败:', error);
    }
  }
  
  /**
   * Enter 3D mode
   */
  async function enter3dMode() {
    console.log('Entering 3D mode...');
    console.log('OSM Data:', appOsmData);
    
    try {
      // Hide 2D map
      const mapEl = document.getElementById('map');
      if (mapEl) mapEl.style.display = 'none';
      
      // Show 3D container
      if (cesiumContainer) {
        cesiumContainer.classList.remove('hidden');
      }
      
      // 使用Three.js渲染器实现真正的3D建模
      console.log('使用Three.js 3D渲染器...');
      ThreeJS3DRenderer.init('cesiumContainer', appOsmData.bounds);
      
      // 添加所有OSM矢量数据
      // 1. 先添加区域（最底层）
      if (appOsmData.areas && appOsmData.areas.length > 0) {
        ThreeJS3DRenderer.addAreas(appOsmData.areas);
      }
      
      // 2. 添加水域和河流
      if (appOsmData.waterways && appOsmData.waterways.length > 0) {
        ThreeJS3DRenderer.addWaterways(appOsmData.waterways);
      }
      
      // 3. 添加铁路
      if (appOsmData.railways && appOsmData.railways.length > 0) {
        ThreeJS3DRenderer.addRailways(appOsmData.railways);
      }
      
      // 4. 添加道路
      ThreeJS3DRenderer.addRoads(appOsmData.roads);
      
      // 5. 添加建筑
      ThreeJS3DRenderer.addBuildings(appOsmData.buildings);
      
      // 6. 添加POI点（最顶层）
      if (appOsmData.pois && appOsmData.pois.length > 0) {
        ThreeJS3DRenderer.addPOIs(appOsmData.pois);
      }
      
      console.log('所有OSM数据已加载到3D场景');
      
      // 7. 加载犯罪数据到3D场景
      await load3DCrimeData();
      
      // 8. 设置车辆模拟为3D模式
      if (vehicleSimManager) {
        vehicleSimManager.setRenderMode(true, ThreeJS3DRenderer);
        console.log('车辆模拟已切换到3D模式');
      }
      
      // Update button state
      if (toggle3dBtn) {
        toggle3dBtn.classList.add('active');
        toggle3dBtn.innerHTML = '<span class="btn-icon">🗺️</span><span class="btn-text">2D</span>';
      }
      
      // Hide sidebar in 3D mode
      const sidebarToolbar = document.querySelector('.sidebar-toolbar');
      const sidebarPanel = document.querySelector('.sidebar-panel');
      if (sidebarToolbar) sidebarToolbar.style.display = 'none';
      if (sidebarPanel) sidebarPanel.style.display = 'none';
      
      console.log('3D mode entered successfully!');
    } catch (error) {
      console.error('Error entering 3D mode:', error);
      is3dMode = false;
      
      // 显示2D地图
      const mapEl = document.getElementById('map');
      if (mapEl) mapEl.style.display = 'block';
      
      // 隐藏3D容器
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
    
    // 设置车辆模拟为2D模式
    if (vehicleSimManager) {
      vehicleSimManager.setRenderMode(false, null);
      console.log('车辆模拟已切换到2D模式');
    }
    
    // 销毁Three.js渲染器
    try {
      if (typeof ThreeJS3DRenderer !== 'undefined' && ThreeJS3DRenderer.destroy) {
        ThreeJS3DRenderer.destroy();
      }
    } catch (e) {
      console.warn('销毁Three.js渲染器失败:', e);
    }
    
    // Hide 3D container
    if (cesiumContainer) {
      cesiumContainer.classList.add('hidden');
    }
    
    // Show 2D map
    const mapEl = document.getElementById('map');
    if (mapEl) mapEl.style.display = 'block';
    
    // Update button state
    if (toggle3dBtn) {
      toggle3dBtn.classList.remove('active');
      toggle3dBtn.innerHTML = '<span class="btn-icon">🌐</span><span class="btn-text">3D</span>';
    }
    
    // Show sidebar
    const sidebarToolbar = document.querySelector('.sidebar-toolbar');
    const sidebarPanel = document.querySelector('.sidebar-panel');
    if (sidebarToolbar) sidebarToolbar.style.display = 'flex';
    if (sidebarPanel) sidebarPanel.style.display = 'flex';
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
    
    // Initialize DOM references
    initDOMElements();
    showLoading();
    
    try {
      // Initialize map
      const map = MapController.init(config.mapContainerId);
      LayerController.init(map);
      
      // Load and parse OSM data
      console.log('Loading OSM file...');
      const osmXml = await loadOSMFile();
      
      console.log('Parsing OSM data...');
      const osmData = OSMParser.parse(osmXml);
      
      console.log(`Parsed: ${osmData.nodes.size} nodes, ${osmData.ways.length} ways`);
      console.log(`Found: ${osmData.buildings.length} buildings, ${osmData.roads.length} roads`);
      console.log(`Found: ${osmData.pois.length} POIs, ${osmData.areas.length} areas, ${osmData.railways.length} railways, ${osmData.waterways.length} waterways`);
      
      // Store OSM data for 3D mode
      appOsmData = osmData;
      window.osmData = osmData;
      
      // Fit map to data bounds
      if (osmData.bounds) {
        MapController.fitBounds(osmData.bounds);
      }
      
      // Add layers (roads first, then buildings on top)
      console.log('Rendering roads...');
      LayerController.addRoadLayer(osmData.roads);
      
      console.log('Rendering buildings...');
      LayerController.addBuildingLayer(osmData.buildings);
      
      // Update statistics
      updateStats(osmData.buildings.length, osmData.roads.length);
      
      // Set up layer controls
      setupLayerControls();
      
      // Set up 3D toggle AFTER osmData is stored
      console.log('Setting up 3D toggle...');
      setup3dToggle();
      console.log('3D toggle setup complete');
      
      // Initialize crime layer renderer
      CrimeLayerRenderer.init(map);
      
      // Set up crime analysis controls
      setupCrimeControls();
      
      // Check backend availability and load existing data
      await checkBackend();
      
      // Initialize data manager
      if (typeof DataManager !== 'undefined') {
        dataManager = new DataManager(ApiService);
        console.log('DataManager initialized');
      }
      
      // Initialize vehicle simulation
      initVehicleSimulation(map);
      
      // Hide loading overlay
      hideLoading();
      
      console.log('Application initialized successfully!');
      
      // Debug: log pretty print
      // console.log(OSMParser.prettyPrint(osmData));
      
    } catch (error) {
      showError(error.message || '加载数据时发生未知错误');
    }
  }
  
  // Public API
  return {
    init,
    config
  };
})();

// Initialize application when DOM is ready
document.addEventListener('DOMContentLoaded', function() {
  App.init();
});
