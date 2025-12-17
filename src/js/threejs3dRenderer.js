/**
 * Three.js 3D Renderer Module
 * 使用Three.js实现真正的3D建模场景，支持交互
 */

const ThreeJS3DRenderer = (function() {
  let scene = null;
  let camera = null;
  let renderer = null;
  let controls = null;
  let container = null;
  let animationId = null;
  let raycaster = null;
  let mouse = null;
  
  // 数据
  let buildingMeshes = [];
  let roadMeshes = [];
  let poiMeshes = [];
  let areaMeshes = [];
  let railwayMeshes = [];
  let waterwayMeshes = [];
  
  // 犯罪数据图层
  let crimeMarkerMeshes = [];
  let hotspotMeshes = [];
  let patrolRouteMeshes = [];
  let crimeLayerVisible = true;
  let hotspotLayerVisible = true;
  let routeLayerVisible = true;
  
  // 巡逻车实体
  let vehicleEntities = new Map(); // vehicle_id -> THREE.Group
  
  // 车辆目标状态（用于平滑插值）
  let vehicleTargets = new Map(); // vehicle_id -> {position, rotation, lastUpdate}
  
  // 平滑移动参数
  const VEHICLE_LERP_FACTOR = 0.15; // 位置插值因子（0-1，越大越快）
  const VEHICLE_ROTATION_LERP = 0.12; // 旋转插值因子
  
  // GLB模型加载器和缓存
  let gltfLoader = null;
  let vehicleModelTemplate = null; // 缓存加载的车辆模型
  const VEHICLE_MODEL_PATH = 'src/models/patrol_car.glb';
  const VEHICLE_MODEL_SCALE = 3.0; // 模型缩放比例（从15.0缩小5倍到3.0）
  
  // 车辆状态颜色映射
  const VEHICLE_STATUS_COLORS = {
    'patrolling': 0x4CAF50,   // 绿色
    'at_waypoint': 0x2196F3,  // 蓝色
    'idle': 0x9E9E9E,         // 灰色
    'completed': 0xFF9800,    // 橙色
    'deviation': 0xF44336     // 红色
  };
  
  // 交互状态
  let hoveredObject = null;
  let selectedObject = null;
  let originalMaterials = new Map();
  
  // UI元素
  let infoPanel = null;
  let tooltip = null;
  
  // 地理坐标转换参数
  let centerLat = 0;
  let centerLon = 0;
  let boundsData = null;
  let groundWidth = 2000;
  let groundHeight = 2000;
  let groundMesh = null; // 保存地面引用以便微调
  
  // 底图偏移量（用于微调）- 默认值根据实际对齐情况设置
  let mapOffsetX = -5.2;
  let mapOffsetZ = 1.3;
  let MAP_OPACITY = 0.7;              // 底图透明度（默认70%）
  
  // 坐标转换参数
  const METERS_PER_DEG_LAT = 111000;
  const METERS_PER_DEG_LON = 86000;
  const SCENE_SCALE = 0.01;
  
  // 建筑和道路缩放参数（可调整）
  let BUILDING_HEIGHT_SCALE = 0.025;  // 建筑高度缩放（缩小一半）
  let BUILDING_FOOTPRINT_SCALE = 1.0; // 建筑底面缩放（缩小一半）
  let ROAD_WIDTH_SCALE = 0.15;        // 道路宽度缩放
  let POI_SCALE = 0.3;                // POI点缩放
  let AREA_OPACITY = 0.5;             // 区域透明度
  let WATERWAY_SCALE = 1.0;           // 水域缩放
  let RAILWAY_SCALE = 0.15;           // 铁路宽度缩放
  
  // 科技感粒子系统
  let particleSystem = null;
  let scanLineTime = 0;
  
  /**
   * 初始化3D渲染器
   */
  function init(containerId, bounds) {
    console.log('初始化Three.js 3D渲染器...');
    
    container = document.getElementById(containerId);
    if (!container) {
      throw new Error('容器不存在: ' + containerId);
    }
    
    container.innerHTML = '';
    
    // 底图的实际地理范围（从TIF元数据获取）
    const mapBounds = {
      minLon: 116.5814,
      maxLon: 116.8231,
      minLat: 39.4447,
      maxLat: 39.6015
    };
    
    if (bounds) {
      boundsData = bounds;
      
      // 使用底图的中心点作为场景中心
      centerLat = (mapBounds.minLat + mapBounds.maxLat) / 2;
      centerLon = (mapBounds.minLon + mapBounds.maxLon) / 2;
      
      // 计算地面尺寸（基于底图范围）
      const latRange = mapBounds.maxLat - mapBounds.minLat;
      const lonRange = mapBounds.maxLon - mapBounds.minLon;
      
      // 转换为场景单位
      groundHeight = latRange * METERS_PER_DEG_LAT * SCENE_SCALE;
      groundWidth = lonRange * METERS_PER_DEG_LON * SCENE_SCALE;
      
      console.log('底图边界:', mapBounds);
      console.log('OSM边界:', bounds);
      console.log('中心点:', centerLat, centerLon);
      console.log('地面尺寸:', groundWidth, 'x', groundHeight);
    }
    
    // 创建场景
    scene = new THREE.Scene();
    
    // 创建渐变天空背景
    createSkybox();
    
    // 创建相机
    const width = container.clientWidth;
    const height = container.clientHeight;
    camera = new THREE.PerspectiveCamera(60, width / height, 1, 10000);
    
    // 根据地面尺寸设置相机位置
    const cameraHeight = Math.max(groundWidth, groundHeight) * 0.8;
    const cameraDistance = Math.max(groundWidth, groundHeight) * 0.6;
    camera.position.set(0, cameraHeight, cameraDistance);
    camera.lookAt(0, 0, 0);
    
    // 创建渲染器
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    
    // 轨道控制器
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2.05; // 限制最大俯仰角，防止穿透地面
    controls.minPolarAngle = 0.1;            // 限制最小俯仰角
    controls.minDistance = 20;
    controls.maxDistance = Math.max(groundWidth, groundHeight) * 2;
    
    // 限制相机最低高度，防止穿透地面
    controls.addEventListener('change', () => {
      if (camera.position.y < 5) {
        camera.position.y = 5;
      }
    });
    
    // 射线检测器（用于鼠标交互）
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();
    
    // 添加光源和地面
    addLights();
    addGround();
    
    // 创建UI元素
    createInfoPanel();
    createTooltip();
    createToolbar();
    createStatsPanel();
    
    // 事件监听
    window.addEventListener('resize', onWindowResize);
    renderer.domElement.addEventListener('mousemove', onMouseMove);
    renderer.domElement.addEventListener('click', onClick);
    
    // 预加载车辆模型
    preloadVehicleModel().then(() => {
      console.log('车辆模型预加载完成');
    });
    
    // 开始动画
    animate();
    
    console.log('Three.js 3D渲染器初始化完成');
  }
  
  /**
   * 创建信息面板（科技风格）
   */
  function createInfoPanel() {
    infoPanel = document.createElement('div');
    infoPanel.id = 'info-panel-3d';
    infoPanel.style.cssText = `
      position: absolute;
      top: 80px;
      right: 20px;
      width: 300px;
      background: linear-gradient(135deg, rgba(10, 22, 40, 0.95) 0%, rgba(13, 33, 55, 0.95) 100%);
      border-radius: 8px;
      box-shadow: 0 0 30px rgba(0, 212, 255, 0.2), inset 0 0 30px rgba(0, 212, 255, 0.05);
      padding: 0;
      display: none;
      z-index: 1000;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      overflow: hidden;
      border: 1px solid rgba(0, 212, 255, 0.3);
      backdrop-filter: blur(10px);
    `;
    infoPanel.innerHTML = `
      <div style="background: linear-gradient(90deg, rgba(0, 212, 255, 0.25) 0%, rgba(0, 255, 136, 0.1) 100%); padding: 15px 18px; display:flex; justify-content:space-between; align-items:center; border-bottom: 1px solid rgba(0, 212, 255, 0.2);">
        <h3 style="margin:0; color:#00d4ff; font-size:14px; font-weight:500; text-transform: uppercase; letter-spacing: 1px;" id="info-title">详细信息</h3>
        <button id="close-info-btn" style="border:1px solid rgba(0, 212, 255, 0.3); background:rgba(0, 212, 255, 0.1); width:28px; height:28px; border-radius:4px; font-size:16px; cursor:pointer; color:#00d4ff; display:flex; align-items:center; justify-content:center; transition: all 0.2s;">&times;</button>
      </div>
      <div id="info-content" style="padding: 18px; color:rgba(255,255,255,0.8); font-size:13px; line-height:1.8;"></div>
    `;
    container.appendChild(infoPanel);
    
    const closeBtn = document.getElementById('close-info-btn');
    closeBtn.addEventListener('mouseenter', () => {
      closeBtn.style.background = 'rgba(0, 212, 255, 0.3)';
      closeBtn.style.boxShadow = '0 0 10px rgba(0, 212, 255, 0.5)';
    });
    closeBtn.addEventListener('mouseleave', () => {
      closeBtn.style.background = 'rgba(0, 212, 255, 0.1)';
      closeBtn.style.boxShadow = 'none';
    });
    closeBtn.addEventListener('click', () => {
      infoPanel.style.display = 'none';
      if (selectedObject) {
        unhighlightObject(selectedObject);
        selectedObject = null;
      }
    });
  }
  
  /**
   * 创建悬停提示（科技风格）
   */
  function createTooltip() {
    tooltip = document.createElement('div');
    tooltip.id = 'tooltip-3d';
    tooltip.style.cssText = `
      position: absolute;
      background: linear-gradient(135deg, rgba(10, 22, 40, 0.95) 0%, rgba(13, 33, 55, 0.95) 100%);
      color: #00d4ff;
      padding: 10px 14px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 500;
      pointer-events: none;
      display: none;
      z-index: 1001;
      max-width: 220px;
      box-shadow: 0 0 20px rgba(0, 212, 255, 0.3);
      border: 1px solid rgba(0, 212, 255, 0.4);
      backdrop-filter: blur(10px);
      text-shadow: 0 0 10px rgba(0, 212, 255, 0.5);
    `;
    container.appendChild(tooltip);
  }
  
  /**
   * 创建控制工具栏（科技风格）
   */
  function createToolbar() {
    const toolbar = document.createElement('div');
    toolbar.id = 'toolbar-3d';
    toolbar.style.cssText = `
      position: absolute;
      bottom: 30px;
      left: 50%;
      transform: translateX(-50%);
      background: linear-gradient(135deg, rgba(10, 22, 40, 0.92) 0%, rgba(13, 33, 55, 0.92) 100%);
      border-radius: 8px;
      box-shadow: 0 0 20px rgba(0, 212, 255, 0.2);
      padding: 10px 15px;
      display: flex;
      gap: 10px;
      z-index: 1000;
      border: 1px solid rgba(0, 212, 255, 0.3);
      backdrop-filter: blur(10px);
    `;
    
    const buttons = [
      { icon: '🏠', title: '重置视角', action: resetView },
      { icon: '⬆️', title: '俯视图', action: () => setViewAngle('top') },
      { icon: '🔄', title: '旋转视图', action: () => toggleAutoRotate() },
      { icon: '🚔', title: '巡逻模拟', action: () => toggleSimulationPanel() },
      { icon: '🗂️', title: '犯罪图层', action: () => toggleCrimeLayerPanel() },
      { icon: '✋', title: '手势控制', action: () => toggleGestureControl(), id: 'gesture-btn' },
      { icon: '🎨', title: '主题设置', action: () => toggleThemePanel() },
      { icon: '⚙️', title: '微调设置', action: () => toggleAdjustPanel() }
    ];
    
    buttons.forEach(btn => {
      const button = document.createElement('button');
      button.innerHTML = btn.icon;
      button.title = btn.title;
      button.style.cssText = `
        width: 42px;
        height: 42px;
        border: 1px solid rgba(0, 212, 255, 0.3);
        background: linear-gradient(135deg, rgba(0, 212, 255, 0.1) 0%, rgba(0, 255, 136, 0.05) 100%);
        border-radius: 6px;
        font-size: 18px;
        cursor: pointer;
        transition: all 0.3s;
        display: flex;
        align-items: center;
        justify-content: center;
      `;
      button.addEventListener('mouseenter', () => {
        button.style.background = 'linear-gradient(135deg, rgba(0, 212, 255, 0.3) 0%, rgba(0, 255, 136, 0.2) 100%)';
        button.style.transform = 'scale(1.1)';
        button.style.boxShadow = '0 0 15px rgba(0, 212, 255, 0.5)';
      });
      button.addEventListener('mouseleave', () => {
        button.style.background = 'linear-gradient(135deg, rgba(0, 212, 255, 0.1) 0%, rgba(0, 255, 136, 0.05) 100%)';
        button.style.transform = 'scale(1)';
        button.style.boxShadow = 'none';
      });
      button.addEventListener('click', btn.action);
      toolbar.appendChild(button);
    });
    
    container.appendChild(toolbar);
    
    // 创建微调面板
    createAdjustPanel();
    
    // 创建犯罪图层控制面板
    createCrimeLayerPanel();
    
    // 创建模拟控制面板
    createSimulationPanel();
  }
  
  let simulationPanel3D = null;
  
  /**
   * 创建3D模式下的模拟控制面板
   */
  function createSimulationPanel() {
    simulationPanel3D = document.createElement('div');
    simulationPanel3D.id = 'simulation-panel-3d';
    simulationPanel3D.style.cssText = `
      position: absolute;
      top: 80px;
      left: 20px;
      background: linear-gradient(135deg, rgba(10, 22, 40, 0.95) 0%, rgba(13, 33, 55, 0.95) 100%);
      border-radius: 8px;
      box-shadow: 0 0 30px rgba(0, 212, 255, 0.25);
      padding: 15px 20px;
      z-index: 1001;
      display: none;
      min-width: 280px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      border: 1px solid rgba(0, 212, 255, 0.3);
      backdrop-filter: blur(10px);
    `;
    
    const labelStyle = 'font-size: 12px; color: rgba(255,255,255,0.7); margin-bottom: 5px; display: block;';
    const inputStyle = 'width: 100%; padding: 8px; border: 1px solid rgba(0, 212, 255, 0.3); border-radius: 4px; background: rgba(0, 212, 255, 0.1); color: #00d4ff; font-size: 13px;';
    const btnStyle = 'flex: 1; padding: 10px; border-radius: 4px; cursor: pointer; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; transition: all 0.3s; display: flex; align-items: center; justify-content: center; gap: 5px;';
    
    simulationPanel3D.innerHTML = `
      <div style="font-size: 12px; font-weight: 500; color: #00d4ff; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: center; text-transform: uppercase; letter-spacing: 1px;">
        <span>🚔 巡逻模拟控制</span>
        <button id="close-sim-panel-btn" style="border: 1px solid rgba(0, 212, 255, 0.3); background: rgba(0, 212, 255, 0.1); width: 24px; height: 24px; border-radius: 4px; cursor: pointer; font-size: 14px; color: #00d4ff;">×</button>
      </div>
      
      <div style="margin-bottom: 15px;">
        <label style="${labelStyle}">模拟速度 (km/h)</label>
        <input type="range" id="sim3d-speed-slider" min="10" max="120" value="40" style="width: 100%; margin-bottom: 5px;">
        <input type="number" id="sim3d-speed" value="40" min="10" max="120" style="${inputStyle}">
      </div>
      
      <div style="margin-bottom: 15px;">
        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer; color: rgba(255,255,255,0.8); font-size: 13px;">
          <input type="checkbox" id="sim3d-loop" checked style="width: 18px; height: 18px;">
          循环巡逻
        </label>
      </div>
      
      <div style="display: flex; gap: 10px; margin-bottom: 15px;">
        <button id="sim3d-start-btn" style="${btnStyle} background: linear-gradient(135deg, rgba(76, 175, 80, 0.4) 0%, rgba(76, 175, 80, 0.2) 100%); border: 1px solid rgba(76, 175, 80, 0.5); color: #4CAF50;">
          <span>▶️</span><span>开始</span>
        </button>
        <button id="sim3d-stop-btn" style="${btnStyle} background: linear-gradient(135deg, rgba(244, 67, 54, 0.4) 0%, rgba(244, 67, 54, 0.2) 100%); border: 1px solid rgba(244, 67, 54, 0.5); color: #F44336;" disabled>
          <span>⏹️</span><span>停止</span>
        </button>
      </div>
      
      <div style="border-top: 1px solid rgba(0, 212, 255, 0.2); padding-top: 15px;">
        <div style="font-size: 11px; color: rgba(0, 212, 255, 0.7); margin-bottom: 10px; text-transform: uppercase;">车辆状态</div>
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 10px;">
          <span id="sim3d-status-dot" style="width: 10px; height: 10px; border-radius: 50%; background: #9E9E9E;"></span>
          <span id="sim3d-status-text" style="color: rgba(255,255,255,0.8); font-size: 13px;">未运行</span>
        </div>
        <div id="sim3d-vehicle-list" style="max-height: 150px; overflow-y: auto; font-size: 12px; color: rgba(255,255,255,0.7);">
          <p style="color: rgba(255,255,255,0.4); font-style: italic;">暂无车辆数据</p>
        </div>
      </div>
    `;
    
    container.appendChild(simulationPanel3D);
    
    // 绑定事件
    document.getElementById('close-sim-panel-btn').addEventListener('click', () => {
      simulationPanel3D.style.display = 'none';
    });
    
    // 速度滑块同步
    const speedSlider = document.getElementById('sim3d-speed-slider');
    const speedInput = document.getElementById('sim3d-speed');
    speedSlider.addEventListener('input', () => {
      speedInput.value = speedSlider.value;
    });
    speedInput.addEventListener('change', () => {
      speedSlider.value = speedInput.value;
    });
    
    // 开始/停止按钮事件 - 通过全局回调处理
    document.getElementById('sim3d-start-btn').addEventListener('click', () => {
      if (window.onSimulation3DStart) {
        const speed = parseInt(speedInput.value) || 40;
        const loop = document.getElementById('sim3d-loop').checked;
        window.onSimulation3DStart({ speed, loop });
      }
    });
    
    document.getElementById('sim3d-stop-btn').addEventListener('click', () => {
      if (window.onSimulation3DStop) {
        window.onSimulation3DStop();
      }
    });
  }
  
  /**
   * 切换模拟控制面板显示
   */
  function toggleSimulationPanel() {
    if (simulationPanel3D) {
      simulationPanel3D.style.display = simulationPanel3D.style.display === 'none' ? 'block' : 'none';
      // 隐藏其他面板
      if (adjustPanel && simulationPanel3D.style.display === 'block') {
        adjustPanel.style.display = 'none';
      }
      if (crimeLayerPanel && simulationPanel3D.style.display === 'block') {
        crimeLayerPanel.style.display = 'none';
      }
    }
  }
  
  /**
   * 更新3D模式下的模拟状态显示
   */
  function updateSimulationStatus3D(status) {
    const statusDot = document.getElementById('sim3d-status-dot');
    const statusText = document.getElementById('sim3d-status-text');
    const startBtn = document.getElementById('sim3d-start-btn');
    const stopBtn = document.getElementById('sim3d-stop-btn');
    
    if (!statusDot || !statusText) return;
    
    if (status.simulationStatus === 'running') {
      statusDot.style.background = '#4CAF50';
      statusText.textContent = '运行中';
      if (startBtn) startBtn.disabled = true;
      if (stopBtn) stopBtn.disabled = false;
    } else if (status.simulationStatus === 'stopped') {
      statusDot.style.background = '#9E9E9E';
      statusText.textContent = '已停止';
      if (startBtn) startBtn.disabled = false;
      if (stopBtn) stopBtn.disabled = true;
    }
    
    if (status.connected !== undefined) {
      statusDot.style.background = status.connected ? '#2196F3' : '#9E9E9E';
      if (!status.simulationStatus) {
        statusText.textContent = status.connected ? '已连接' : '未连接';
      }
    }
  }
  
  /**
   * 更新3D模式下的车辆列表显示
   */
  function updateVehicleList3D(vehicles) {
    const container = document.getElementById('sim3d-vehicle-list');
    if (!container) return;
    
    if (!vehicles || vehicles.length === 0) {
      container.innerHTML = '<p style="color: rgba(255,255,255,0.4); font-style: italic;">暂无车辆数据</p>';
      return;
    }
    
    const statusNames = {
      'patrolling': '巡逻中',
      'at_waypoint': '到达路径点',
      'idle': '待命',
      'completed': '已完成'
    };
    
    const statusColors = {
      'patrolling': '#4CAF50',
      'at_waypoint': '#2196F3',
      'idle': '#9E9E9E',
      'completed': '#FF9800'
    };
    
    container.innerHTML = vehicles.map(v => `
      <div style="display: flex; align-items: center; gap: 8px; padding: 6px 0; border-bottom: 1px solid rgba(0, 212, 255, 0.1);">
        <span style="width: 8px; height: 8px; border-radius: 50%; background: ${statusColors[v.status] || '#9E9E9E'};"></span>
        <span style="flex: 1;">车辆 #${v.vehicle_id}</span>
        <span style="color: ${statusColors[v.status] || '#9E9E9E'};">${statusNames[v.status] || v.status}</span>
        <span style="color: rgba(255,255,255,0.5);">${v.speed?.toFixed(0) || 0} km/h</span>
      </div>
    `).join('');
  }
  
  let crimeLayerPanel = null;
  
  /**
   * 创建犯罪图层控制面板
   */
  function createCrimeLayerPanel() {
    crimeLayerPanel = document.createElement('div');
    crimeLayerPanel.id = 'crime-layer-panel-3d';
    crimeLayerPanel.style.cssText = `
      position: absolute;
      bottom: 90px;
      left: 50%;
      transform: translateX(-50%);
      background: linear-gradient(135deg, rgba(10, 22, 40, 0.95) 0%, rgba(13, 33, 55, 0.95) 100%);
      border-radius: 8px;
      box-shadow: 0 0 30px rgba(0, 212, 255, 0.25);
      padding: 15px 20px;
      z-index: 1001;
      display: none;
      min-width: 280px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      border: 1px solid rgba(0, 212, 255, 0.3);
      backdrop-filter: blur(10px);
    `;
    
    const toggleStyle = `
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 0;
      border-bottom: 1px solid rgba(0, 212, 255, 0.15);
    `;
    
    const labelStyle = `
      font-size: 13px;
      color: rgba(255,255,255,0.85);
      display: flex;
      align-items: center;
      gap: 8px;
    `;
    
    const switchStyle = `
      position: relative;
      width: 44px;
      height: 24px;
      background: rgba(255,255,255,0.1);
      border-radius: 12px;
      cursor: pointer;
      transition: all 0.3s;
    `;
    
    crimeLayerPanel.innerHTML = `
      <div style="font-size: 12px; font-weight: 500; color: #00d4ff; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: center; text-transform: uppercase; letter-spacing: 1px;">
        <span>🗂️ 犯罪数据图层</span>
        <button id="close-crime-layer-btn" style="border: 1px solid rgba(0, 212, 255, 0.3); background: rgba(0, 212, 255, 0.1); width: 24px; height: 24px; border-radius: 4px; cursor: pointer; font-size: 14px; color: #00d4ff;">×</button>
      </div>
      
      <div style="${toggleStyle}">
        <span style="${labelStyle}">🔴 犯罪点</span>
        <label class="crime-toggle" style="${switchStyle}">
          <input type="checkbox" id="crime3d-toggle" checked style="display:none;">
          <span class="toggle-slider-3d"></span>
        </label>
      </div>
      
      <div style="${toggleStyle}">
        <span style="${labelStyle}">🎯 热点区域</span>
        <label class="crime-toggle" style="${switchStyle}">
          <input type="checkbox" id="hotspot3d-toggle" checked style="display:none;">
          <span class="toggle-slider-3d"></span>
        </label>
      </div>
      
      <div style="${toggleStyle}; border-bottom: none;">
        <span style="${labelStyle}">🚔 巡逻路线</span>
        <label class="crime-toggle" style="${switchStyle}">
          <input type="checkbox" id="route3d-toggle" checked style="display:none;">
          <span class="toggle-slider-3d"></span>
        </label>
      </div>
      
      <style>
        .toggle-slider-3d {
          position: absolute;
          top: 2px;
          left: 2px;
          width: 20px;
          height: 20px;
          background: rgba(255,255,255,0.5);
          border-radius: 50%;
          transition: all 0.3s;
        }
        .crime-toggle input:checked + .toggle-slider-3d {
          left: 22px;
          background: #00d4ff;
          box-shadow: 0 0 10px rgba(0, 212, 255, 0.5);
        }
        .crime-toggle input:checked ~ .crime-toggle {
          background: rgba(0, 212, 255, 0.3);
        }
      </style>
    `;
    
    container.appendChild(crimeLayerPanel);
    
    // 绑定事件
    document.getElementById('close-crime-layer-btn').addEventListener('click', () => {
      crimeLayerPanel.style.display = 'none';
    });
    
    // 图层切换事件
    document.getElementById('crime3d-toggle').addEventListener('change', (e) => {
      setCrimeLayerVisibility('crimes', e.target.checked);
    });
    
    document.getElementById('hotspot3d-toggle').addEventListener('change', (e) => {
      setCrimeLayerVisibility('hotspots', e.target.checked);
    });
    
    document.getElementById('route3d-toggle').addEventListener('change', (e) => {
      setCrimeLayerVisibility('routes', e.target.checked);
    });
  }
  
  /**
   * 切换犯罪图层面板显示
   */
  function toggleCrimeLayerPanel() {
    if (crimeLayerPanel) {
      crimeLayerPanel.style.display = crimeLayerPanel.style.display === 'none' ? 'block' : 'none';
      // 同时隐藏微调面板
      if (adjustPanel && crimeLayerPanel.style.display === 'block') {
        adjustPanel.style.display = 'none';
      }
    }
  }
  
  let adjustPanel = null;
  
  /**
   * 创建微调面板（科技风格）
   */
  function createAdjustPanel() {
    adjustPanel = document.createElement('div');
    adjustPanel.id = 'adjust-panel-3d';
    adjustPanel.style.cssText = `
      position: absolute;
      bottom: 90px;
      left: 50%;
      transform: translateX(-50%);
      background: linear-gradient(135deg, rgba(10, 22, 40, 0.95) 0%, rgba(13, 33, 55, 0.95) 100%);
      border-radius: 8px;
      box-shadow: 0 0 30px rgba(0, 212, 255, 0.25);
      padding: 15px 20px;
      z-index: 1001;
      display: none;
      min-width: 340px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      border: 1px solid rgba(0, 212, 255, 0.3);
      backdrop-filter: blur(10px);
    `;
    
    const inputStyle = 'width: 60px; padding: 5px 6px; border: 1px solid rgba(0, 212, 255, 0.3); border-radius: 4px; font-size: 12px; text-align: center; background: rgba(0, 212, 255, 0.1); color: #00d4ff; font-family: monospace;';
    const rowStyle = 'display: flex; align-items: center; gap: 8px; margin-bottom: 12px;';
    const labelStyle = 'font-size: 11px; color: rgba(255,255,255,0.6); min-width: 70px; text-transform: uppercase; letter-spacing: 0.5px;';
    
    adjustPanel.innerHTML = `
      <div style="font-size: 12px; font-weight: 500; color: #00d4ff; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: center; text-transform: uppercase; letter-spacing: 1px;">
        <span>⚙️ 微调设置</span>
        <button id="close-adjust-btn" style="border: 1px solid rgba(0, 212, 255, 0.3); background: rgba(0, 212, 255, 0.1); width: 24px; height: 24px; border-radius: 4px; cursor: pointer; font-size: 14px; color: #00d4ff;">×</button>
      </div>
      
      <div style="max-height: 350px; overflow-y: auto; padding-right: 5px;">
        <div style="font-size: 10px; color: rgba(0, 212, 255, 0.7); margin-bottom: 8px; text-transform: uppercase;">底图位置</div>
        
        <div style="${rowStyle}">
          <label style="${labelStyle}">X偏移:</label>
          <input type="number" id="offset-x-input" value="${mapOffsetX}" step="0.1" style="${inputStyle}">
          <input type="range" id="offset-x" min="-50" max="50" value="${mapOffsetX}" step="0.1" style="flex: 1;">
        </div>
        
        <div style="${rowStyle}">
          <label style="${labelStyle}">Z偏移:</label>
          <input type="number" id="offset-z-input" value="${mapOffsetZ}" step="0.1" style="${inputStyle}">
          <input type="range" id="offset-z" min="-50" max="50" value="${mapOffsetZ}" step="0.1" style="flex: 1;">
        </div>
        
        <div style="${rowStyle}">
          <label style="${labelStyle}">透明度:</label>
          <input type="number" id="map-opacity-input" value="${(MAP_OPACITY * 100).toFixed(0)}" step="5" style="${inputStyle}">
          <span style="font-size: 10px; color: rgba(255,255,255,0.4);">%</span>
          <input type="range" id="map-opacity" min="10" max="100" value="${MAP_OPACITY * 100}" step="5" style="flex: 1;">
        </div>
        
        <div style="border-top: 1px solid rgba(0, 212, 255, 0.2); padding-top: 10px; margin-top: 8px; margin-bottom: 8px;">
          <div style="font-size: 10px; color: rgba(0, 212, 255, 0.7); margin-bottom: 8px; text-transform: uppercase;">🏢 建筑</div>
        </div>
        
        <div style="${rowStyle}">
          <label style="${labelStyle}">高度:</label>
          <input type="number" id="height-scale-input" value="${(BUILDING_HEIGHT_SCALE * 100).toFixed(1)}" step="0.5" style="${inputStyle}">
          <span style="font-size: 10px; color: rgba(255,255,255,0.4);">%</span>
          <input type="range" id="height-scale" min="0.5" max="20" value="${BUILDING_HEIGHT_SCALE * 100}" step="0.5" style="flex: 1;">
        </div>
        
        <div style="${rowStyle}">
          <label style="${labelStyle}">大小:</label>
          <input type="number" id="footprint-scale-input" value="${(BUILDING_FOOTPRINT_SCALE * 100).toFixed(0)}" step="5" style="${inputStyle}">
          <span style="font-size: 10px; color: rgba(255,255,255,0.4);">%</span>
          <input type="range" id="footprint-scale" min="10" max="100" value="${BUILDING_FOOTPRINT_SCALE * 100}" step="5" style="flex: 1;">
        </div>
        
        <div style="border-top: 1px solid rgba(0, 212, 255, 0.2); padding-top: 10px; margin-top: 8px; margin-bottom: 8px;">
          <div style="font-size: 10px; color: rgba(0, 212, 255, 0.7); margin-bottom: 8px; text-transform: uppercase;">🛣️ 道路</div>
        </div>
        
        <div style="${rowStyle}">
          <label style="${labelStyle}">宽度:</label>
          <input type="number" id="road-scale-input" value="${(ROAD_WIDTH_SCALE * 100).toFixed(0)}" step="5" style="${inputStyle}">
          <span style="font-size: 10px; color: rgba(255,255,255,0.4);">%</span>
          <input type="range" id="road-scale" min="5" max="50" value="${ROAD_WIDTH_SCALE * 100}" step="5" style="flex: 1;">
        </div>
        
        <div style="border-top: 1px solid rgba(0, 212, 255, 0.2); padding-top: 10px; margin-top: 8px; margin-bottom: 8px;">
          <div style="font-size: 10px; color: rgba(0, 212, 255, 0.7); margin-bottom: 8px; text-transform: uppercase;">📍 POI点</div>
        </div>
        
        <div style="${rowStyle}">
          <label style="${labelStyle}">大小:</label>
          <input type="number" id="poi-scale-input" value="${(POI_SCALE * 100).toFixed(0)}" step="5" style="${inputStyle}">
          <span style="font-size: 10px; color: rgba(255,255,255,0.4);">%</span>
          <input type="range" id="poi-scale" min="10" max="100" value="${POI_SCALE * 100}" step="5" style="flex: 1;">
        </div>
        
        <div style="border-top: 1px solid rgba(0, 212, 255, 0.2); padding-top: 10px; margin-top: 8px; margin-bottom: 8px;">
          <div style="font-size: 10px; color: rgba(0, 212, 255, 0.7); margin-bottom: 8px; text-transform: uppercase;">🌳 区域</div>
        </div>
        
        <div style="${rowStyle}">
          <label style="${labelStyle}">透明度:</label>
          <input type="number" id="area-opacity-input" value="${(AREA_OPACITY * 100).toFixed(0)}" step="5" style="${inputStyle}">
          <span style="font-size: 10px; color: rgba(255,255,255,0.4);">%</span>
          <input type="range" id="area-opacity" min="10" max="100" value="${AREA_OPACITY * 100}" step="5" style="flex: 1;">
        </div>
        
        <div style="border-top: 1px solid rgba(0, 212, 255, 0.2); padding-top: 10px; margin-top: 8px; margin-bottom: 8px;">
          <div style="font-size: 10px; color: rgba(0, 212, 255, 0.7); margin-bottom: 8px; text-transform: uppercase;">💧 水域</div>
        </div>
        
        <div style="${rowStyle}">
          <label style="${labelStyle}">宽度:</label>
          <input type="number" id="waterway-scale-input" value="${(WATERWAY_SCALE * 100).toFixed(0)}" step="10" style="${inputStyle}">
          <span style="font-size: 10px; color: rgba(255,255,255,0.4);">%</span>
          <input type="range" id="waterway-scale" min="20" max="200" value="${WATERWAY_SCALE * 100}" step="10" style="flex: 1;">
        </div>
        
        <div style="border-top: 1px solid rgba(0, 212, 255, 0.2); padding-top: 10px; margin-top: 8px; margin-bottom: 8px;">
          <div style="font-size: 10px; color: rgba(0, 212, 255, 0.7); margin-bottom: 8px; text-transform: uppercase;">🚂 铁路</div>
        </div>
        
        <div style="${rowStyle}">
          <label style="${labelStyle}">宽度:</label>
          <input type="number" id="railway-scale-input" value="${(RAILWAY_SCALE * 100).toFixed(0)}" step="5" style="${inputStyle}">
          <span style="font-size: 10px; color: rgba(255,255,255,0.4);">%</span>
          <input type="range" id="railway-scale" min="5" max="50" value="${RAILWAY_SCALE * 100}" step="5" style="flex: 1;">
        </div>
      </div>
      
      <div style="margin-top: 15px; display: flex; gap: 10px; border-top: 1px solid rgba(0, 212, 255, 0.2); padding-top: 15px;">
        <button id="apply-adjust-btn" style="flex: 1; padding: 10px; background: linear-gradient(135deg, rgba(0, 212, 255, 0.3) 0%, rgba(0, 255, 136, 0.2) 100%); color: #00d4ff; border: 1px solid rgba(0, 212, 255, 0.4); border-radius: 4px; cursor: pointer; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; transition: all 0.3s;">应用更改</button>
        <button id="reset-adjust-btn" style="padding: 10px 15px; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2); border-radius: 4px; cursor: pointer; font-size: 12px; color: rgba(255,255,255,0.7); transition: all 0.3s;">重置</button>
      </div>
      
      <div style="margin-top: 10px; font-size: 9px; color: rgba(255,255,255,0.3); text-align: center;">
        修改后需刷新页面重新加载数据
      </div>
    `;
    
    container.appendChild(adjustPanel);
    
    // 绑定事件
    document.getElementById('close-adjust-btn').addEventListener('click', () => {
      adjustPanel.style.display = 'none';
    });
    
    // 同步输入框和滑块 - X偏移
    document.getElementById('offset-x').addEventListener('input', (e) => {
      document.getElementById('offset-x-input').value = parseFloat(e.target.value).toFixed(1);
    });
    document.getElementById('offset-x-input').addEventListener('input', (e) => {
      document.getElementById('offset-x').value = e.target.value;
    });
    
    // 同步输入框和滑块 - Z偏移
    document.getElementById('offset-z').addEventListener('input', (e) => {
      document.getElementById('offset-z-input').value = parseFloat(e.target.value).toFixed(1);
    });
    document.getElementById('offset-z-input').addEventListener('input', (e) => {
      document.getElementById('offset-z').value = e.target.value;
    });
    
    // 同步输入框和滑块 - 底图透明度
    document.getElementById('map-opacity').addEventListener('input', (e) => {
      document.getElementById('map-opacity-input').value = e.target.value;
      // 实时更新底图透明度
      updateMapOpacity(parseFloat(e.target.value) / 100);
    });
    document.getElementById('map-opacity-input').addEventListener('input', (e) => {
      document.getElementById('map-opacity').value = e.target.value;
      updateMapOpacity(parseFloat(e.target.value) / 100);
    });
    
    // 同步输入框和滑块 - 建筑高度
    document.getElementById('height-scale').addEventListener('input', (e) => {
      document.getElementById('height-scale-input').value = e.target.value;
    });
    document.getElementById('height-scale-input').addEventListener('input', (e) => {
      document.getElementById('height-scale').value = e.target.value;
    });
    
    // 同步输入框和滑块 - 建筑大小
    document.getElementById('footprint-scale').addEventListener('input', (e) => {
      document.getElementById('footprint-scale-input').value = e.target.value;
    });
    document.getElementById('footprint-scale-input').addEventListener('input', (e) => {
      document.getElementById('footprint-scale').value = e.target.value;
    });
    
    // 同步输入框和滑块 - 道路宽度
    document.getElementById('road-scale').addEventListener('input', (e) => {
      document.getElementById('road-scale-input').value = e.target.value;
    });
    document.getElementById('road-scale-input').addEventListener('input', (e) => {
      document.getElementById('road-scale').value = e.target.value;
    });
    
    // 同步输入框和滑块 - POI大小
    document.getElementById('poi-scale').addEventListener('input', (e) => {
      document.getElementById('poi-scale-input').value = e.target.value;
    });
    document.getElementById('poi-scale-input').addEventListener('input', (e) => {
      document.getElementById('poi-scale').value = e.target.value;
    });
    
    // 同步输入框和滑块 - 区域透明度
    document.getElementById('area-opacity').addEventListener('input', (e) => {
      document.getElementById('area-opacity-input').value = e.target.value;
    });
    document.getElementById('area-opacity-input').addEventListener('input', (e) => {
      document.getElementById('area-opacity').value = e.target.value;
    });
    
    // 同步输入框和滑块 - 水域宽度
    document.getElementById('waterway-scale').addEventListener('input', (e) => {
      document.getElementById('waterway-scale-input').value = e.target.value;
    });
    document.getElementById('waterway-scale-input').addEventListener('input', (e) => {
      document.getElementById('waterway-scale').value = e.target.value;
    });
    
    // 同步输入框和滑块 - 铁路宽度
    document.getElementById('railway-scale').addEventListener('input', (e) => {
      document.getElementById('railway-scale-input').value = e.target.value;
    });
    document.getElementById('railway-scale-input').addEventListener('input', (e) => {
      document.getElementById('railway-scale').value = e.target.value;
    });
    
    document.getElementById('apply-adjust-btn').addEventListener('click', applyAdjustments);
    document.getElementById('reset-adjust-btn').addEventListener('click', resetAdjustments);
  }
  
  /**
   * 切换微调面板显示
   */
  function toggleAdjustPanel() {
    if (adjustPanel) {
      adjustPanel.style.display = adjustPanel.style.display === 'none' ? 'block' : 'none';
    }
  }
  
  /**
   * 实时更新底图透明度
   */
  function updateMapOpacity(opacity) {
    MAP_OPACITY = opacity;
    if (groundMesh && groundMesh.material) {
      groundMesh.material.transparent = true;
      groundMesh.material.opacity = opacity;
      groundMesh.material.needsUpdate = true;
    }
  }
  
  /**
   * 应用微调设置
   */
  function applyAdjustments() {
    // 获取新的偏移值（优先从输入框获取）
    const newOffsetX = parseFloat(document.getElementById('offset-x-input').value) || 0;
    const newOffsetZ = parseFloat(document.getElementById('offset-z-input').value) || 0;
    const newHeightScale = (parseFloat(document.getElementById('height-scale-input').value) || 2.5) / 100;
    const newFootprintScale = (parseFloat(document.getElementById('footprint-scale-input').value) || 50) / 100;
    const newRoadScale = (parseFloat(document.getElementById('road-scale-input').value) || 15) / 100;
    const newPoiScale = (parseFloat(document.getElementById('poi-scale-input').value) || 30) / 100;
    const newAreaOpacity = (parseFloat(document.getElementById('area-opacity-input').value) || 50) / 100;
    const newWaterwayScale = (parseFloat(document.getElementById('waterway-scale-input').value) || 100) / 100;
    const newRailwayScale = (parseFloat(document.getElementById('railway-scale-input').value) || 15) / 100;
    
    // 更新底图位置
    if (groundMesh) {
      groundMesh.position.x = newOffsetX;
      groundMesh.position.z = newOffsetZ;
    }
    
    // 更新场景中的地面
    scene.traverse((obj) => {
      if (obj.userData && obj.userData.type === 'ground') {
        obj.position.x = newOffsetX;
        obj.position.z = newOffsetZ;
      }
    });
    
    mapOffsetX = newOffsetX;
    mapOffsetZ = newOffsetZ;
    
    // 检查是否需要重新渲染
    const scaleChanged = (
      newHeightScale !== BUILDING_HEIGHT_SCALE ||
      newFootprintScale !== BUILDING_FOOTPRINT_SCALE ||
      newRoadScale !== ROAD_WIDTH_SCALE ||
      newPoiScale !== POI_SCALE ||
      newAreaOpacity !== AREA_OPACITY ||
      newWaterwayScale !== WATERWAY_SCALE ||
      newRailwayScale !== RAILWAY_SCALE
    );
    
    if (scaleChanged) {
      BUILDING_HEIGHT_SCALE = newHeightScale;
      BUILDING_FOOTPRINT_SCALE = newFootprintScale;
      ROAD_WIDTH_SCALE = newRoadScale;
      POI_SCALE = newPoiScale;
      AREA_OPACITY = newAreaOpacity;
      WATERWAY_SCALE = newWaterwayScale;
      RAILWAY_SCALE = newRailwayScale;
      
      // 提示用户需要重新加载
      alert('缩放参数已更新！请刷新页面重新加载数据以应用新的缩放设置。');
    }
    
    console.log('微调设置已应用:', { 
      mapOffsetX, mapOffsetZ, 
      BUILDING_HEIGHT_SCALE, BUILDING_FOOTPRINT_SCALE, 
      ROAD_WIDTH_SCALE, POI_SCALE, AREA_OPACITY, 
      WATERWAY_SCALE, RAILWAY_SCALE 
    });
  }
  
  /**
   * 重置微调设置（恢复到默认值）
   */
  function resetAdjustments() {
    // 重置滑块
    document.getElementById('offset-x').value = -5.2;
    document.getElementById('offset-z').value = 1.3;
    document.getElementById('map-opacity').value = 30;
    document.getElementById('height-scale').value = 2.5;
    document.getElementById('footprint-scale').value = 50;
    document.getElementById('road-scale').value = 15;
    document.getElementById('poi-scale').value = 30;
    document.getElementById('area-opacity').value = 50;
    document.getElementById('waterway-scale').value = 100;
    document.getElementById('railway-scale').value = 15;
    
    // 重置输入框
    document.getElementById('offset-x-input').value = -5.2;
    document.getElementById('offset-z-input').value = 1.3;
    document.getElementById('map-opacity-input').value = 30;
    document.getElementById('height-scale-input').value = 2.5;
    document.getElementById('footprint-scale-input').value = 50;
    document.getElementById('road-scale-input').value = 15;
    document.getElementById('poi-scale-input').value = 30;
    document.getElementById('area-opacity-input').value = 50;
    document.getElementById('waterway-scale-input').value = 100;
    document.getElementById('railway-scale-input').value = 15;
    
    // 实时更新底图透明度
    updateMapOpacity(0.5);
  }
  
  let autoRotate = false;
  
  function setViewAngle(angle) {
    if (!camera || !controls) return;
    
    if (angle === 'top') {
      const topHeight = Math.max(groundWidth, groundHeight) * 1.2;
      camera.position.set(0, topHeight, 0.1);
      controls.target.set(0, 0, 0);
    }
    controls.update();
  }
  
  function toggleAutoRotate() {
    autoRotate = !autoRotate;
    if (controls) {
      controls.autoRotate = autoRotate;
      controls.autoRotateSpeed = 1.0;
    }
  }

  
  /**
   * 创建科技感天空（深色渐变 + 网格线 + 粒子效果 + 数据流）
   */
  function createSkybox() {
    const skyRadius = Math.max(groundWidth, groundHeight) * 4;
    const skyGeo = new THREE.SphereGeometry(skyRadius, 64, 64);
    
    // 科技感天空着色器 - 增强版
    const skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(0x050a15) },      // 天顶 - 更深的蓝黑
        horizonColor: { value: new THREE.Color(0x0d2137) },  // 地平线 - 深蓝
        glowColor: { value: new THREE.Color(0x00d4ff) },     // 科技蓝光
        glowColor2: { value: new THREE.Color(0x00ff88) },    // 科技绿光
        time: { value: 0 }
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 glowColor;
        uniform vec3 glowColor2;
        uniform float time;
        varying vec3 vWorldPosition;
        varying vec2 vUv;
        
        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }
        
        void main() {
          vec3 direction = normalize(vWorldPosition);
          float height = direction.y;
          
          // 基础渐变
          float t = clamp(height * 0.5 + 0.5, 0.0, 1.0);
          vec3 skyColor = mix(horizonColor, topColor, pow(t, 0.6));
          
          // 添加星星效果 - 更多更亮
          vec2 starUV = direction.xz / (abs(height) + 0.1) * 80.0;
          float star = hash(floor(starUV));
          if (star > 0.96 && height > 0.05) {
            float twinkle = sin(time * 3.0 + star * 100.0) * 0.5 + 0.5;
            float brightness = (star - 0.96) * 25.0;
            skyColor += vec3(0.8, 0.9, 1.0) * twinkle * brightness;
          }
          
          // 添加星云效果
          vec2 nebulaUV = direction.xz * 2.0;
          float nebula = noise(nebulaUV + time * 0.05) * noise(nebulaUV * 2.0 - time * 0.03);
          if (height > 0.2) {
            skyColor += glowColor * nebula * 0.15 * height;
            skyColor += glowColor2 * noise(nebulaUV * 3.0) * 0.08 * height;
          }
          
          // 地平线发光效果 - 双色渐变
          float horizonGlow = exp(-abs(height) * 6.0) * 0.4;
          float horizonGlow2 = exp(-abs(height) * 10.0) * 0.3;
          skyColor += glowColor * horizonGlow;
          skyColor += glowColor2 * horizonGlow2 * sin(time * 0.5 + direction.x * 5.0) * 0.5;
          
          // 添加数据流扫描线效果
          float scanLine = sin(vUv.y * 300.0 + time * 2.0) * 0.015;
          float scanLine2 = sin(vUv.y * 150.0 - time * 1.5) * 0.01;
          skyColor += vec3(0.0, scanLine + scanLine2, scanLine + scanLine2);
          
          // 添加脉冲光环
          float pulse = sin(time * 1.5) * 0.5 + 0.5;
          float ring = smoothstep(0.02, 0.0, abs(height - 0.1 - pulse * 0.05));
          skyColor += glowColor * ring * 0.3;
          
          gl_FragColor = vec4(skyColor, 1.0);
        }
      `,
      side: THREE.BackSide
    });
    
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.userData = { isSky: true, material: skyMat };
    scene.add(sky);
    
    // 添加科技感网格地面边界
    addTechGrid();
    
    // 添加粒子系统
    addParticleSystem();
    
    // 添加数据流光柱
    addDataBeams();
  }
  
  /**
   * 添加科技感网格边界
   */
  function addTechGrid() {
    const gridSize = Math.max(groundWidth, groundHeight) * 3;
    const divisions = 60;
    
    // 创建主网格线
    const gridHelper = new THREE.GridHelper(gridSize, divisions, 0x00d4ff, 0x0a3d62);
    gridHelper.position.y = -0.15;
    gridHelper.material.opacity = 0.25;
    gridHelper.material.transparent = true;
    scene.add(gridHelper);
    
    // 添加多层边界发光圈（半径扩大1.5倍，减少遮挡）
    const ringColors = [0x00d4ff, 0x00ff88, 0x00d4ff];
    const ringRadii = [0.78, 0.81, 0.84]; // 原来是0.52, 0.54, 0.56，扩大1.5倍
    
    ringRadii.forEach((r, i) => {
      const innerR = groundWidth * (r - 0.01);
      const outerR = groundWidth * r;
      const ringGeometry = new THREE.RingGeometry(innerR, outerR, 128);
      const ringMaterial = new THREE.MeshBasicMaterial({
        color: ringColors[i],
        transparent: true,
        opacity: 0.3 - i * 0.08,
        side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(ringGeometry, ringMaterial);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.01 + i * 0.01;
      ring.userData = { isRing: true, index: i };
      scene.add(ring);
    });
    
    // 添加角落标记
    addCornerMarkers();
    
    // 添加扫描线效果
    addScanPlane();
  }
  
  /**
   * 添加角落科技标记
   */
  function addCornerMarkers() {
    const size = groundWidth * 0.5;
    const corners = [
      { x: -size, z: -size },
      { x: size, z: -size },
      { x: -size, z: size },
      { x: size, z: size }
    ];
    
    corners.forEach((corner, i) => {
      // L形标记
      const markerGroup = new THREE.Group();
      
      const lineMat = new THREE.MeshBasicMaterial({
        color: 0x00d4ff,
        transparent: true,
        opacity: 0.6
      });
      
      // 水平线
      const hGeo = new THREE.BoxGeometry(groundWidth * 0.08, 0.1, 0.15);
      const hLine = new THREE.Mesh(hGeo, lineMat);
      hLine.position.x = corner.x > 0 ? -groundWidth * 0.04 : groundWidth * 0.04;
      
      // 垂直线
      const vGeo = new THREE.BoxGeometry(0.15, 0.1, groundWidth * 0.08);
      const vLine = new THREE.Mesh(vGeo, lineMat);
      vLine.position.z = corner.z > 0 ? -groundWidth * 0.04 : groundWidth * 0.04;
      
      markerGroup.add(hLine);
      markerGroup.add(vLine);
      markerGroup.position.set(corner.x, 0.1, corner.z);
      
      scene.add(markerGroup);
    });
  }
  
  /**
   * 添加扫描平面效果
   */
  function addScanPlane() {
    const scanGeo = new THREE.PlaneGeometry(groundWidth * 1.2, 0.5);
    const scanMat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        color: { value: new THREE.Color(0x00d4ff) }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float time;
        uniform vec3 color;
        varying vec2 vUv;
        void main() {
          float alpha = (1.0 - abs(vUv.y - 0.5) * 2.0) * 0.4;
          alpha *= sin(vUv.x * 50.0 + time * 5.0) * 0.3 + 0.7;
          gl_FragColor = vec4(color, alpha);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    
    const scanPlane = new THREE.Mesh(scanGeo, scanMat);
    scanPlane.rotation.x = -Math.PI / 2;
    scanPlane.position.y = 0.05;
    scanPlane.userData = { isScanPlane: true, material: scanMat };
    scene.add(scanPlane);
  }
  
  /**
   * 添加粒子系统
   */
  function addParticleSystem() {
    const particleCount = 500;
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);
    
    const color1 = new THREE.Color(0x00d4ff);
    const color2 = new THREE.Color(0x00ff88);
    
    const spread = Math.max(groundWidth, groundHeight) * 1.5;
    
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * spread;
      positions[i * 3 + 1] = Math.random() * spread * 0.5 + 5;
      positions[i * 3 + 2] = (Math.random() - 0.5) * spread;
      
      const mixRatio = Math.random();
      const color = color1.clone().lerp(color2, mixRatio);
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
      
      sizes[i] = Math.random() * 2 + 0.5;
    }
    
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
    
    const material = new THREE.PointsMaterial({
      size: 1,
      vertexColors: true,
      transparent: true,
      opacity: 0.6,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    
    particleSystem = new THREE.Points(geometry, material);
    particleSystem.userData = { isParticle: true };
    scene.add(particleSystem);
  }
  
  /**
   * 添加数据流光柱
   */
  function addDataBeams() {
    const beamCount = 8;
    const radius = groundWidth * 0.45;
    
    for (let i = 0; i < beamCount; i++) {
      const angle = (i / beamCount) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      
      // 光柱
      const beamGeo = new THREE.CylinderGeometry(0.1, 0.3, groundWidth * 0.3, 8);
      const beamMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x00d4ff : 0x00ff88,
        transparent: true,
        opacity: 0.15,
        blending: THREE.AdditiveBlending
      });
      
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(x, groundWidth * 0.15, z);
      beam.userData = { isBeam: true, index: i };
      scene.add(beam);
    }
  }
  
  /**
   * 添加光源
   */
  function addLights() {
    // 环境光 - 更亮
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);
    
    // 主方向光（太阳）
    const directionalLight = new THREE.DirectionalLight(0xffffff, 1.0);
    directionalLight.position.set(300, 500, 300);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 10;
    directionalLight.shadow.camera.far = 1500;
    directionalLight.shadow.camera.left = -500;
    directionalLight.shadow.camera.right = 500;
    directionalLight.shadow.camera.top = 500;
    directionalLight.shadow.camera.bottom = -500;
    scene.add(directionalLight);
    
    // 半球光（天空和地面的环境光）
    const hemisphereLight = new THREE.HemisphereLight(0x87ceeb, 0x444444, 0.5);
    scene.add(hemisphereLight);
  }
  
  /**
   * 添加地面（带底图纹理 + 边界外灰白色区域）
   */
  function addGround() {
    // 1. 首先添加一个大的灰白色背景地面（边界外区域）
    const bgSize = Math.max(groundWidth, groundHeight) * 4;
    const bgGeometry = new THREE.PlaneGeometry(bgSize, bgSize);
    const bgMaterial = new THREE.MeshLambertMaterial({ 
      color: 0x0a1628,  // 深蓝黑色（科技感）
      transparent: true,
      opacity: 0.3
    });
    const bgMesh = new THREE.Mesh(bgGeometry, bgMaterial);
    bgMesh.rotation.x = -Math.PI / 2;
    bgMesh.position.y = -0.2; // 略低于底图
    bgMesh.receiveShadow = true;
    bgMesh.userData = { type: 'background' };
    scene.add(bgMesh);
    
    // 2. 添加底图纹理地面
    const groundGeometry = new THREE.PlaneGeometry(groundWidth, groundHeight);
    const textureLoader = new THREE.TextureLoader();
    const mapImagePath = 'GISDATA/map/廊坊高德地图12112229.png';
    
    textureLoader.load(
      mapImagePath,
      function(texture) {
        console.log('底图纹理加载成功');
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        
        const groundMaterial = new THREE.MeshLambertMaterial({ 
          map: texture,
          transparent: true,
          opacity: MAP_OPACITY  // 使用默认透明度
        });
        
        groundMesh = new THREE.Mesh(groundGeometry, groundMaterial);
        groundMesh.rotation.x = -Math.PI / 2;
        groundMesh.position.y = -0.1;
        groundMesh.position.x = mapOffsetX;
        groundMesh.position.z = mapOffsetZ;
        groundMesh.receiveShadow = true;
        groundMesh.userData = { type: 'ground' };
        scene.add(groundMesh);
        
        console.log('地面已添加，尺寸:', groundWidth, 'x', groundHeight, '透明度:', MAP_OPACITY);
      },
      undefined,
      function(error) {
        console.warn('底图纹理加载失败，使用默认地面:', error);
        const groundMaterial = new THREE.MeshLambertMaterial({ 
          color: 0xe8e8e8,
          transparent: true,
          opacity: MAP_OPACITY
        });
        groundMesh = new THREE.Mesh(groundGeometry, groundMaterial);
        groundMesh.rotation.x = -Math.PI / 2;
        groundMesh.position.y = -0.1;
        groundMesh.position.x = mapOffsetX;
        groundMesh.position.z = mapOffsetZ;
        groundMesh.receiveShadow = true;
        groundMesh.userData = { type: 'ground' };
        scene.add(groundMesh);
      }
    );
  }
  
  /**
   * 经纬度转场景坐标
   * 将地理坐标转换为Three.js场景坐标
   */
  function geoToScene(lat, lon) {
    // 计算相对于中心点的偏移（米）
    const deltaLat = lat - centerLat;
    const deltaLon = lon - centerLon;
    
    // 转换为场景坐标
    // X轴 = 经度方向（东为正）
    // Z轴 = 纬度方向（北为负，因为Three.js的Z轴向屏幕外）
    const x = deltaLon * METERS_PER_DEG_LON * SCENE_SCALE;
    const z = -deltaLat * METERS_PER_DEG_LAT * SCENE_SCALE;
    
    return { x, z };
  }
  
  // 底图边界（用于过滤超出范围的数据）
  const mapBoundsGeo = {
    minLon: 116.5814,
    maxLon: 116.8231,
    minLat: 39.4447,
    maxLat: 39.6015
  };
  
  /**
   * 检查坐标是否在底图范围内
   */
  function isInMapBounds(lat, lon) {
    return lat >= mapBoundsGeo.minLat && lat <= mapBoundsGeo.maxLat &&
           lon >= mapBoundsGeo.minLon && lon <= mapBoundsGeo.maxLon;
  }
  
  /**
   * 检查坐标是否在扩展的底图范围内（允许10%的边界外溢）
   */
  function isInMapBoundsExtended(lat, lon) {
    const latRange = mapBoundsGeo.maxLat - mapBoundsGeo.minLat;
    const lonRange = mapBoundsGeo.maxLon - mapBoundsGeo.minLon;
    const margin = 0.1; // 10%边界扩展
    
    return lat >= (mapBoundsGeo.minLat - latRange * margin) && 
           lat <= (mapBoundsGeo.maxLat + latRange * margin) &&
           lon >= (mapBoundsGeo.minLon - lonRange * margin) && 
           lon <= (mapBoundsGeo.maxLon + lonRange * margin);
  }
  
  /**
   * 检查坐标数组是否有任何点在底图范围内
   */
  function hasPointsInBounds(coordinates) {
    return coordinates.some(c => isInMapBounds(c[0], c[1]));
  }
  
  /**
   * 获取建筑高度
   */
  function getBuildingHeight(building) {
    if (building.tags && building.tags.height) {
      const h = parseFloat(building.tags.height);
      if (!isNaN(h) && h > 0) return Math.min(h, 150);
    }
    if (building.tags && building.tags['building:levels']) {
      const levels = parseInt(building.tags['building:levels']);
      if (!isNaN(levels) && levels > 0) return Math.min(levels * 3.5, 150);
    }
    return 10 + Math.random() * 50;
  }
  
  /**
   * 获取建筑颜色（统一科技蓝风格）
   */
  function getBuildingColor(height, randomSeed) {
    // 统一使用深蓝色系，根据高度调整亮度
    // 低矮建筑深色，高层建筑稍亮
    if (height < 15) return 0x0a1525;      // 深蓝黑
    if (height < 25) return 0x0d1a30;      // 深蓝
    if (height < 40) return 0x102540;      // 中蓝
    if (height < 60) return 0x153050;      // 亮蓝
    return 0x1a3a60;                        // 高层亮蓝
  }
  
  /**
   * 创建建筑纹理（程序化生成窗户效果）
   */
  function createBuildingTexture(width, height, style) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    
    // 基础颜色
    const baseColors = [
      '#0a1929', '#0d1117', '#1a1a2e', '#16213e', '#0f0f23'
    ];
    ctx.fillStyle = baseColors[style % baseColors.length];
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // 窗户颜色 - 统一使用青蓝色系
    const windowColors = [
      ['#00d4ff', '#00a8cc'],  // 青色
      ['#00b8e6', '#0099cc'],  // 浅蓝
      ['#00c8ff', '#00a0d4'],  // 亮青
      ['#40e0ff', '#20c0e0'],  // 淡青
      ['#00d4ff', '#00b0d8']   // 标准青
    ];
    const windowScheme = windowColors[style % windowColors.length];
    
    // 绘制窗户网格
    const windowWidth = 8;
    const windowHeight = 12;
    const gapX = 4;
    const gapY = 6;
    const cols = Math.floor(canvas.width / (windowWidth + gapX));
    const rows = Math.floor(canvas.height / (windowHeight + gapY));
    
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = col * (windowWidth + gapX) + gapX / 2;
        const y = row * (windowHeight + gapY) + gapY / 2;
        
        // 随机决定窗户是否亮着
        const isLit = Math.random() > 0.4;
        
        if (isLit) {
          // 发光窗户
          const gradient = ctx.createLinearGradient(x, y, x, y + windowHeight);
          gradient.addColorStop(0, windowScheme[0]);
          gradient.addColorStop(1, windowScheme[1]);
          ctx.fillStyle = gradient;
          ctx.fillRect(x, y, windowWidth, windowHeight);
          
          // 窗户发光效果
          ctx.shadowColor = windowScheme[0];
          ctx.shadowBlur = 3;
          ctx.fillRect(x, y, windowWidth, windowHeight);
          ctx.shadowBlur = 0;
        } else {
          // 暗窗户
          ctx.fillStyle = 'rgba(30, 40, 60, 0.8)';
          ctx.fillRect(x, y, windowWidth, windowHeight);
        }
      }
    }
    
    // 添加水平装饰线
    ctx.strokeStyle = windowScheme[0];
    ctx.lineWidth = 1;
    ctx.globalAlpha = 0.3;
    for (let i = 1; i < 4; i++) {
      const y = (canvas.height / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(width / 10, height / 20);
    
    return texture;
  }
  
  /**
   * 添加建筑
   */
  function addBuildings(buildings) {
    console.log('Three.js: 添加', buildings.length, '个建筑');
    let addedCount = 0;
    
    buildings.forEach((building, index) => {
      if (!building.coordinates || building.coordinates.length < 3) return;
      
      // 过滤超出底图范围的建筑
      if (!hasPointsInBounds(building.coordinates)) return;
      
      const rawHeight = getBuildingHeight(building);
      const scaledHeight = rawHeight * BUILDING_HEIGHT_SCALE; // 应用高度缩放
      const randomSeed = (building.id ? parseInt(building.id) : index) % 100 / 100;
      const color = getBuildingColor(rawHeight, randomSeed);
      const style = Math.floor(randomSeed * 5);
      
      // 计算建筑中心点和尺寸
      const coords = building.coordinates.map(c => geoToScene(c[0], c[1]));
      let centerX = 0, centerZ = 0;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      coords.forEach(c => { 
        centerX += c.x; 
        centerZ += c.z;
        minX = Math.min(minX, c.x);
        maxX = Math.max(maxX, c.x);
        minZ = Math.min(minZ, c.z);
        maxZ = Math.max(maxZ, c.z);
      });
      centerX /= coords.length;
      centerZ /= coords.length;
      
      const buildingWidth = (maxX - minX) * BUILDING_FOOTPRINT_SCALE;
      const buildingDepth = (maxZ - minZ) * BUILDING_FOOTPRINT_SCALE;
      
      // 创建缩放后的形状
      const shape = new THREE.Shape();
      const scaledCoords = coords.map(c => ({
        x: centerX + (c.x - centerX) * BUILDING_FOOTPRINT_SCALE,
        z: centerZ + (c.z - centerZ) * BUILDING_FOOTPRINT_SCALE
      }));
      
      shape.moveTo(scaledCoords[0].x, -scaledCoords[0].z);
      for (let i = 1; i < scaledCoords.length; i++) {
        shape.lineTo(scaledCoords[i].x, -scaledCoords[i].z);
      }
      shape.closePath();
      
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: scaledHeight, bevelEnabled: false });
      geometry.rotateX(-Math.PI / 2);
      
      // 创建带纹理的材质
      const texture = createBuildingTexture(buildingWidth, scaledHeight, style);
      const material = new THREE.MeshLambertMaterial({
        map: texture,
        color: color,
        transparent: true,
        opacity: 0.92,
        emissive: color,
        emissiveIntensity: 0.1
      });
      
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData = { 
        type: 'building', 
        data: building, 
        height: rawHeight,
        scaledHeight: scaledHeight,
        originalColor: color,
        style: style
      };
      
      scene.add(mesh);
      buildingMeshes.push(mesh);
      
      // 添加建筑装饰效果
      addBuildingDecorations(mesh, scaledHeight, scaledCoords, style, centerX, centerZ);
      
      addedCount++;
    });
    
    console.log('Three.js: 建筑添加完成，显示', addedCount, '/', buildings.length);
    updateStatsPanel();
  }
  
  /**
   * 为建筑添加装饰效果（顶部灯光、边缘发光线等）
   */
  function addBuildingDecorations(buildingMesh, height, coords, style, centerX, centerZ) {
    // 计算建筑中心
    let cx = centerX, cz = centerZ;
    
    // 顶部发光点（随机）
    if (Math.random() > 0.6) {
      const lightColors = [0x00d4ff, 0x00ff88, 0xff6b6b, 0xffd700, 0xa855f7];
      const lightColor = lightColors[style % lightColors.length];
      
      const lightGeometry = new THREE.SphereGeometry(0.08, 8, 8);
      const lightMaterial = new THREE.MeshBasicMaterial({
        color: lightColor,
        transparent: true,
        opacity: 0.9
      });
      
      const light = new THREE.Mesh(lightGeometry, lightMaterial);
      light.position.set(cx, height + 0.15, -cz);
      scene.add(light);
      
      // 添加光晕
      const glowGeometry = new THREE.SphereGeometry(0.2, 8, 8);
      const glowMaterial = new THREE.MeshBasicMaterial({
        color: lightColor,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending
      });
      const glow = new THREE.Mesh(glowGeometry, glowMaterial);
      glow.position.set(cx, height + 0.15, -cz);
      scene.add(glow);
    }
    
    // 边缘发光线（较高建筑）
    if (height > 1.5 && Math.random() > 0.5) {
      const edgeColor = style % 2 === 0 ? 0x00d4ff : 0x00ff88;
      
      // 顶部边缘线
      const edgePoints = coords.map(c => new THREE.Vector3(c.x, height, c.z));
      edgePoints.push(edgePoints[0].clone()); // 闭合
      
      const edgeGeometry = new THREE.BufferGeometry().setFromPoints(edgePoints);
      const edgeMaterial = new THREE.LineBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: 0.6,
        linewidth: 2
      });
      
      const edgeLine = new THREE.Line(edgeGeometry, edgeMaterial);
      scene.add(edgeLine);
    }
    
    // 垂直发光线（高层建筑）
    if (height > 2 && Math.random() > 0.7) {
      const lineColor = style % 2 === 0 ? 0x00d4ff : 0x00ff88;
      const cornerIndex = Math.floor(Math.random() * coords.length);
      const corner = coords[cornerIndex];
      
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(corner.x, 0, corner.z),
        new THREE.Vector3(corner.x, height, corner.z)
      ]);
      const lineMat = new THREE.LineBasicMaterial({
        color: lineColor,
        transparent: true,
        opacity: 0.4
      });
      
      const vertLine = new THREE.Line(lineGeo, lineMat);
      scene.add(vertLine);
    }
  }
  
  /**
   * 道路样式（科技感配色）
   */
  const roadStyles = {
    motorway: { color: 0x00d4ff, width: 12, name: '高速公路' },  // 亮青色
    trunk: { color: 0x0ea5e9, width: 10, name: '国道' },         // 天蓝
    primary: { color: 0x06b6d4, width: 8, name: '省道' },        // 青色
    secondary: { color: 0x14b8a6, width: 6, name: '县道' },      // 蓝绿
    tertiary: { color: 0x22d3d1, width: 5, name: '乡道' },       // 浅青
    residential: { color: 0x64748b, width: 4, name: '居民区道路' }, // 灰蓝
    service: { color: 0x475569, width: 3, name: '服务道路' },    // 深灰蓝
    footway: { color: 0x8b5cf6, width: 2, name: '人行道' },      // 紫色
    cycleway: { color: 0x10b981, width: 2, name: '自行车道' },   // 绿色
    default: { color: 0x64748b, width: 4, name: '道路' }
  };
  
  /**
   * 添加道路
   */
  function addRoads(roads) {
    console.log('Three.js: 添加', roads.length, '条道路');
    let addedCount = 0;
    
    roads.forEach(road => {
      if (!road.coordinates || road.coordinates.length < 2) return;
      
      // 过滤超出底图范围的道路
      if (!hasPointsInBounds(road.coordinates)) return;
      
      const style = roadStyles[road.type] || roadStyles.default;
      const roadHeight = 0.1;
      const scaledWidth = style.width * ROAD_WIDTH_SCALE / 10;
      
      const points = road.coordinates.map(c => {
        const pos = geoToScene(c[0], c[1]);
        return new THREE.Vector3(pos.x, roadHeight, pos.z);
      });
      
      const curve = new THREE.CatmullRomCurve3(points, false);
      const tubeGeometry = new THREE.TubeGeometry(curve, Math.max(points.length * 2, 10), scaledWidth, 6, false);
      
      const material = new THREE.MeshLambertMaterial({
        color: style.color,
        transparent: true,
        opacity: 0.85
      });
      
      const mesh = new THREE.Mesh(tubeGeometry, material);
      mesh.receiveShadow = true;
      mesh.userData = { 
        type: 'road', 
        data: road,
        originalColor: style.color,
        typeName: style.name
      };
      
      scene.add(mesh);
      roadMeshes.push(mesh);
      addedCount++;
    });
    
    console.log('Three.js: 道路添加完成，显示', addedCount, '/', roads.length);
    updateStatsPanel();
  }

  
  // ============ 全新高亮系统 ============
  // 使用独立的高亮层，克隆对象方式，确保稳定显示
  let hoverClone = null;        // 悬停时的克隆高亮对象
  let selectClone = null;       // 选中时的克隆高亮对象
  let selectGlow = null;        // 选中时的发光外壳
  let selectParticles = null;   // 选中时的粒子系统
  let highlightTime = 0;        // 动画时间
  
  // 发光shader材质
  function createGlowMaterial(color, intensity) {
    return new THREE.ShaderMaterial({
      uniforms: {
        glowColor: { value: new THREE.Color(color) },
        intensity: { value: intensity },
        time: { value: 0 }
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vPosition;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vPosition = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 glowColor;
        uniform float intensity;
        uniform float time;
        varying vec3 vNormal;
        varying vec3 vPosition;
        void main() {
          float pulse = 0.5 + 0.5 * sin(time * 3.0);
          float glow = pow(0.8 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.0);
          gl_FragColor = vec4(glowColor, glow * intensity * (0.7 + 0.3 * pulse));
        }
      `,
      transparent: true,
      side: THREE.FrontSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
  }
  
  /**
   * 鼠标移动事件 - 简化版，使用克隆对象
   */
  function onMouseMove(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    
    // 包含车辆实体在检测范围内
    const vehicleMeshes = [];
    vehicleEntities.forEach(group => {
      group.children.forEach(child => vehicleMeshes.push(child));
    });
    
    const allMeshes = [...buildingMeshes, ...roadMeshes, ...poiMeshes, ...areaMeshes, ...railwayMeshes, ...waterwayMeshes, ...vehicleMeshes];
    const intersects = raycaster.intersectObjects(allMeshes, false);
    
    if (intersects.length > 0) {
      let obj = intersects[0].object;
      
      // 递归向上查找车辆父对象（GLB模型可能有多层嵌套）
      let isVehicle = false;
      let current = obj;
      while (current) {
        if (current.userData && current.userData.type === 'vehicle') {
          obj = current;
          isVehicle = true;
          break;
        }
        current = current.parent;
      }
      
      // 检查是否是新对象（使用userData.data.id或vehicleId比较）
      const newObjId = obj.userData?.data?.id || obj.userData?.vehicleId;
      const currentObjId = hoveredObject?.userData?.data?.id || hoveredObject?.userData?.vehicleId;
      
      if (newObjId !== currentObjId || obj !== hoveredObject) {
        // 清除旧的悬停效果（如果不是选中对象）
        if (hoveredObject && hoveredObject !== selectedObject) {
          clearHoverEffect();
        }
        
        // 创建新的悬停效果（如果不是选中对象且不是车辆）
        // 车辆已有自己的状态指示器，不需要额外的悬停效果
        if (obj !== selectedObject && !isVehicle) {
          createHoverEffect(obj);
        }
        
        hoveredObject = obj;
      }
      
      // 显示tooltip
      updateTooltip(obj, event, rect);
      renderer.domElement.style.cursor = 'pointer';
    } else {
      // 鼠标移出
      if (hoveredObject && hoveredObject !== selectedObject) {
        clearHoverEffect();
      }
      hoveredObject = null;
      tooltip.style.display = 'none';
      renderer.domElement.style.cursor = 'grab';
    }
  }
  
  /**
   * 更新tooltip显示
   */
  function updateTooltip(obj, event, rect) {
    // 递归向上查找车辆父对象（GLB模型可能有多层嵌套）
    let targetObj = obj;
    let current = obj;
    while (current) {
      if (current.userData && current.userData.type === 'vehicle') {
        targetObj = current;
        break;
      }
      current = current.parent;
    }
    
    const data = targetObj.userData.data;
    const type = targetObj.userData.type;
    let tooltipText = '';
    
    if (type === 'vehicle') {
      const statusNames = {
        'patrolling': '巡逻中',
        'at_waypoint': '到达路径点',
        'idle': '待命',
        'completed': '已完成'
      };
      tooltipText = `🚔 巡逻车 #${targetObj.userData.vehicleId}`;
      tooltipText += ` | ${statusNames[targetObj.userData.status] || targetObj.userData.status}`;
      tooltipText += ` | ${targetObj.userData.speed?.toFixed(0) || 0} km/h`;
    } else if (type === 'building') {
      tooltipText = '🏢 ' + (data.name || '建筑物');
      if (targetObj.userData.height) {
        tooltipText += ` (${targetObj.userData.height.toFixed(1)}m)`;
      }
    } else if (type === 'road') {
      tooltipText = '🛣️ ' + (data.name || targetObj.userData.typeName || '道路');
    } else if (type === 'poi') {
      tooltipText = '📍 ' + (data.name || targetObj.userData.typeName || 'POI');
    } else if (type === 'area') {
      tooltipText = '🌳 ' + (data.name || targetObj.userData.typeName || '区域');
    } else if (type === 'railway') {
      tooltipText = '🚂 ' + (data.name || '铁路');
    } else if (type === 'waterway') {
      tooltipText = '💧 ' + (data.name || targetObj.userData.typeName || '水域');
    }
    
    tooltip.textContent = tooltipText;
    tooltip.style.display = 'block';
    tooltip.style.left = (event.clientX - rect.left + 15) + 'px';
    tooltip.style.top = (event.clientY - rect.top + 15) + 'px';
  }
  
  /**
   * 创建悬停高亮效果 - 青色边框
   */
  function createHoverEffect(obj) {
    if (!obj || !obj.geometry) return;
    
    // 清除旧效果
    clearHoverEffect();
    
    // 创建边缘线高亮
    const edges = new THREE.EdgesGeometry(obj.geometry, 15);
    const lineMaterial = new THREE.LineBasicMaterial({
      color: 0x00d4ff,
      linewidth: 2,
      transparent: true,
      opacity: 0.9
    });
    
    hoverClone = new THREE.LineSegments(edges, lineMaterial);
    hoverClone.position.copy(obj.position);
    hoverClone.rotation.copy(obj.rotation);
    hoverClone.scale.copy(obj.scale).multiplyScalar(1.001);
    hoverClone.renderOrder = 999; // 确保在最上层渲染
    hoverClone.userData.isHoverEffect = true;
    
    scene.add(hoverClone);
    
    // 让原对象稍微发光
    if (obj.material && obj.material.emissive) {
      if (!originalMaterials.has(obj)) {
        originalMaterials.set(obj, {
          emissive: obj.material.emissive.clone(),
          emissiveIntensity: obj.material.emissiveIntensity || 0
        });
      }
      obj.material.emissive.setHex(0x00d4ff);
      obj.material.emissiveIntensity = 0.15;
    }
  }
  
  /**
   * 清除悬停效果
   */
  function clearHoverEffect() {
    if (hoverClone) {
      scene.remove(hoverClone);
      if (hoverClone.geometry) hoverClone.geometry.dispose();
      if (hoverClone.material) hoverClone.material.dispose();
      hoverClone = null;
    }
    
    // 恢复原对象材质
    if (hoveredObject && hoveredObject !== selectedObject) {
      const original = originalMaterials.get(hoveredObject);
      if (original && hoveredObject.material) {
        hoveredObject.material.emissive.copy(original.emissive);
        hoveredObject.material.emissiveIntensity = original.emissiveIntensity;
      }
    }
  }
  
  /**
   * 点击事件
   */
  function onClick(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    
    // 包含车辆实体在检测范围内
    const vehicleMeshes = [];
    vehicleEntities.forEach(group => {
      group.children.forEach(child => vehicleMeshes.push(child));
    });
    
    const allMeshes = [...buildingMeshes, ...roadMeshes, ...poiMeshes, ...areaMeshes, ...railwayMeshes, ...waterwayMeshes, ...vehicleMeshes];
    const intersects = raycaster.intersectObjects(allMeshes);
    
    // 取消之前的选中
    clearSelectEffect();
    hidePOIBoundary();
    
    if (intersects.length > 0) {
      let obj = intersects[0].object;
      
      // 递归向上查找车辆父对象（GLB模型可能有多层嵌套）
      let current = obj;
      while (current) {
        if (current.userData && current.userData.type === 'vehicle') {
          obj = current;
          break;
        }
        current = current.parent;
      }
      
      selectedObject = obj;
      
      // 车辆不需要选中效果，直接显示信息面板
      if (obj.userData && obj.userData.type !== 'vehicle') {
        createSelectEffect(obj);
      }
      
      showInfoPanel(obj);
      
      // 如果是POI且有边界数据，显示边界高亮
      if (obj.userData.type === 'poi' && obj.userData.hasBoundary && obj.userData.boundaryCoords) {
        showPOIBoundary(obj.userData.data, obj.userData.boundaryCoords);
      }
    } else {
      selectedObject = null;
      infoPanel.style.display = 'none';
    }
  }
  
  /**
   * 创建选中效果 - 淡金色光芒边框 + 粒子效果
   */
  function createSelectEffect(obj) {
    if (!obj || !obj.geometry) return;
    
    // 清除悬停效果
    clearHoverEffect();
    
    // 1. 创建金色边缘线
    const edges = new THREE.EdgesGeometry(obj.geometry, 15);
    const lineMaterial = new THREE.LineBasicMaterial({
      color: 0xffd700,
      linewidth: 3,
      transparent: true,
      opacity: 1
    });
    
    selectClone = new THREE.LineSegments(edges, lineMaterial);
    selectClone.position.copy(obj.position);
    selectClone.rotation.copy(obj.rotation);
    selectClone.scale.copy(obj.scale).multiplyScalar(1.002);
    selectClone.renderOrder = 1000;
    selectClone.userData.isSelectEffect = true;
    scene.add(selectClone);
    
    // 2. 创建发光外壳（淡金色光芒）
    const glowMaterial = new THREE.MeshBasicMaterial({
      color: 0xffd700,
      transparent: true,
      opacity: 0.2,
      side: THREE.BackSide,
      depthWrite: false
    });
    
    selectGlow = new THREE.Mesh(obj.geometry.clone(), glowMaterial);
    selectGlow.position.copy(obj.position);
    selectGlow.rotation.copy(obj.rotation);
    selectGlow.scale.copy(obj.scale).multiplyScalar(1.08);
    selectGlow.renderOrder = 998;
    selectGlow.userData.isSelectEffect = true;
    scene.add(selectGlow);
    
    // 3. 创建粒子效果
    const box = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3();
    box.getSize(size);
    const center = new THREE.Vector3();
    box.getCenter(center);
    
    const particleCount = 40; // 减少粒子数量
    const positions = new Float32Array(particleCount * 3);
    const velocities = [];
    
    for (let i = 0; i < particleCount; i++) {
      // 在对象边缘分布粒子
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.max(size.x, size.z) * 0.6;
      positions[i * 3] = center.x + Math.cos(angle) * radius;
      positions[i * 3 + 1] = center.y + Math.random() * size.y;
      positions[i * 3 + 2] = center.z + Math.sin(angle) * radius;
      
      // 减慢速度
      velocities.push({
        x: (Math.random() - 0.5) * 0.005,
        y: Math.random() * 0.008 + 0.003,
        z: (Math.random() - 0.5) * 0.005
      });
    }
    
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particleGeometry.userData = { velocities, center, size };
    
    const particleMaterial = new THREE.PointsMaterial({
      color: 0xffd700,
      size: 0.15, // 更小的粒子
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true
    });
    
    selectParticles = new THREE.Points(particleGeometry, particleMaterial);
    selectParticles.renderOrder = 1001;
    selectParticles.userData.isSelectEffect = true;
    scene.add(selectParticles);
    
    // 4. 让原对象发金色光
    if (obj.material && obj.material.emissive) {
      if (!originalMaterials.has(obj)) {
        originalMaterials.set(obj, {
          emissive: obj.material.emissive.clone(),
          emissiveIntensity: obj.material.emissiveIntensity || 0
        });
      }
      obj.material.emissive.setHex(0xffd700);
      obj.material.emissiveIntensity = 0.25;
    }
  }
  
  /**
   * 清除选中效果
   */
  function clearSelectEffect() {
    if (selectClone) {
      scene.remove(selectClone);
      if (selectClone.geometry) selectClone.geometry.dispose();
      if (selectClone.material) selectClone.material.dispose();
      selectClone = null;
    }
    
    if (selectGlow) {
      scene.remove(selectGlow);
      if (selectGlow.geometry) selectGlow.geometry.dispose();
      if (selectGlow.material) selectGlow.material.dispose();
      selectGlow = null;
    }
    
    if (selectParticles) {
      scene.remove(selectParticles);
      if (selectParticles.geometry) selectParticles.geometry.dispose();
      if (selectParticles.material) selectParticles.material.dispose();
      selectParticles = null;
    }
    
    // 恢复原对象材质
    if (selectedObject) {
      const original = originalMaterials.get(selectedObject);
      if (original && selectedObject.material) {
        selectedObject.material.emissive.copy(original.emissive);
        selectedObject.material.emissiveIntensity = original.emissiveIntensity;
      }
    }
  }
  
  /**
   * 更新高亮效果动画
   */
  function updateHighlightEffects() {
    highlightTime += 0.016;
    
    // 更新选中效果动画
    if (selectGlow && selectGlow.material) {
      // 发光脉动
      selectGlow.material.opacity = 0.15 + Math.sin(highlightTime * 2.5) * 0.08;
    }
    
    if (selectClone && selectClone.material) {
      // 边框脉动
      selectClone.material.opacity = 0.7 + Math.sin(highlightTime * 3) * 0.3;
    }
    
    // 更新粒子
    if (selectParticles && selectParticles.geometry) {
      const positions = selectParticles.geometry.attributes.position.array;
      const { velocities, center, size } = selectParticles.geometry.userData;
      
      for (let i = 0; i < velocities.length; i++) {
        positions[i * 3] += velocities[i].x;
        positions[i * 3 + 1] += velocities[i].y;
        positions[i * 3 + 2] += velocities[i].z;
        
        // 粒子超出范围后重置到底部
        if (positions[i * 3 + 1] > center.y + size.y * 1.2) {
          const angle = Math.random() * Math.PI * 2;
          const radius = Math.max(size.x, size.z) * 0.6;
          positions[i * 3] = center.x + Math.cos(angle) * radius;
          positions[i * 3 + 1] = center.y - size.y * 0.3;
          positions[i * 3 + 2] = center.z + Math.sin(angle) * radius;
        }
      }
      selectParticles.geometry.attributes.position.needsUpdate = true;
    }
  }
  
  /**
   * 创建统计面板（科技风格）- 放在左下角避免遮挡
   */
  function createStatsPanel() {
    const statsPanel = document.createElement('div');
    statsPanel.id = 'stats-panel-3d';
    statsPanel.style.cssText = `
      position: absolute;
      bottom: 90px;
      left: 20px;
      background: linear-gradient(135deg, rgba(10, 22, 40, 0.92) 0%, rgba(13, 33, 55, 0.92) 100%);
      border-radius: 8px;
      box-shadow: 0 0 20px rgba(0, 212, 255, 0.2), inset 0 0 30px rgba(0, 212, 255, 0.05);
      padding: 0;
      z-index: 1000;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      border: 1px solid rgba(0, 212, 255, 0.3);
      overflow: hidden;
      min-width: 140px;
    `;
    statsPanel.innerHTML = `
      <div style="background: linear-gradient(90deg, rgba(0, 212, 255, 0.2) 0%, transparent 100%); padding: 10px 12px; border-bottom: 1px solid rgba(0, 212, 255, 0.2);">
        <div style="font-size: 11px; font-weight: 500; color: #00d4ff; text-transform: uppercase; letter-spacing: 1px;">📊 3D统计</div>
      </div>
      <div id="stats-content" style="padding: 10px 12px; font-size: 12px; color: rgba(255,255,255,0.8); line-height: 1.8;"></div>
    `;
    container.appendChild(statsPanel);
  }
  
  /**
   * 更新统计面板
   */
  function updateStatsPanel() {
    const statsContent = document.getElementById('stats-content');
    if (statsContent) {
      const itemStyle = 'display: flex; justify-content: space-between; align-items: center; padding: 2px 0;';
      const labelStyle = 'color: rgba(255,255,255,0.6); font-size: 11px;';
      const valueStyle = 'color: #00d4ff; font-weight: 600; font-family: monospace; font-size: 12px;';
      const totalStyle = 'color: #00ff88; font-weight: 700; font-family: monospace; font-size: 13px;';
      
      const total = buildingMeshes.length + roadMeshes.length + poiMeshes.length + 
                    areaMeshes.length + railwayMeshes.length + waterwayMeshes.length;
      
      statsContent.innerHTML = `
        <div style="${itemStyle}"><span style="${labelStyle}">🏢 建筑</span><span style="${valueStyle}">${buildingMeshes.length}</span></div>
        <div style="${itemStyle}"><span style="${labelStyle}">🛣️ 道路</span><span style="${valueStyle}">${roadMeshes.length}</span></div>
        <div style="${itemStyle}"><span style="${labelStyle}">📍 POI</span><span style="${valueStyle}">${poiMeshes.length}</span></div>
        <div style="${itemStyle}"><span style="${labelStyle}">🌳 区域</span><span style="${valueStyle}">${areaMeshes.length}</span></div>
        <div style="${itemStyle}"><span style="${labelStyle}">🚂 铁路</span><span style="${valueStyle}">${railwayMeshes.length}</span></div>
        <div style="${itemStyle}"><span style="${labelStyle}">💧 水域</span><span style="${valueStyle}">${waterwayMeshes.length}</span></div>
        <div style="${itemStyle} border-top: 1px solid rgba(0, 212, 255, 0.2); margin-top: 6px; padding-top: 6px;"><span style="${labelStyle}">📊 总计</span><span style="${totalStyle}">${total}</span></div>
      `;
    }
  }
  
  /**
   * 显示信息面板
   */
  function showInfoPanel(obj) {
    const data = obj.userData.data;
    const type = obj.userData.type;
    
    let title = '';
    let content = '';
    
    const infoStyle = 'display:flex; justify-content:space-between; padding:10px 0; border-bottom:1px solid rgba(0, 212, 255, 0.15);';
    const labelStyle = 'color:rgba(255,255,255,0.5); font-size:12px; text-transform: uppercase; letter-spacing: 0.5px;';
    const valueStyle = 'color:#00d4ff; font-weight:500; font-family: monospace;';
    
    if (type === 'vehicle') {
      const statusNames = {
        'patrolling': '巡逻中',
        'at_waypoint': '到达路径点',
        'idle': '待命',
        'completed': '已完成',
        'deviation': '偏离路线'
      };
      const statusColors = {
        'patrolling': '#4CAF50',
        'at_waypoint': '#2196F3',
        'idle': '#9E9E9E',
        'completed': '#FF9800',
        'deviation': '#F44336'
      };
      const status = obj.userData.status;
      const statusColor = statusColors[status] || '#9E9E9E';
      
      title = `🚔 巡逻车 #${obj.userData.vehicleId}`;
      content = `
        <div style="${infoStyle}"><span style="${labelStyle}">状态</span><span style="color:${statusColor}; font-weight:600;">${statusNames[status] || status}</span></div>
        <div style="${infoStyle}"><span style="${labelStyle}">速度</span><span style="${valueStyle}">${obj.userData.speed?.toFixed(1) || 0} km/h</span></div>
        <div style="${infoStyle}"><span style="${labelStyle}">航向</span><span style="${valueStyle}">${obj.userData.heading?.toFixed(1) || 0}°</span></div>
        <div style="${infoStyle}"><span style="${labelStyle}">纬度</span><span style="${valueStyle}">${obj.userData.latitude?.toFixed(6) || '-'}</span></div>
        <div style="${infoStyle}"><span style="${labelStyle}">经度</span><span style="${valueStyle}">${obj.userData.longitude?.toFixed(6) || '-'}</span></div>
      `;
    } else if (type === 'building') {
      title = '🏢 ' + (data.name || '建筑物');
      content = `
        <div style="${infoStyle}"><span style="${labelStyle}">ID</span><span style="${valueStyle}">${data.id}</span></div>
        <div style="${infoStyle}"><span style="${labelStyle}">高度</span><span style="${valueStyle}">${obj.userData.height.toFixed(1)} 米</span></div>
      `;
      
      if (data.tags) {
        if (data.tags['building:levels']) {
          content += `<div style="${infoStyle}"><span style="${labelStyle}">层数</span><span style="${valueStyle}">${data.tags['building:levels']} 层</span></div>`;
        }
        if (data.tags.building && data.tags.building !== 'yes') {
          content += `<div style="${infoStyle}"><span style="${labelStyle}">类型</span><span style="${valueStyle}">${data.tags.building}</span></div>`;
        }
        if (data.tags['addr:street']) {
          content += `<div style="${infoStyle}"><span style="${labelStyle}">街道</span><span style="${valueStyle}">${data.tags['addr:street']}</span></div>`;
        }
      }
    } else if (type === 'road') {
      title = '🛣️ ' + (data.name || obj.userData.typeName || '道路');
      content = `
        <div style="${infoStyle}"><span style="${labelStyle}">ID</span><span style="${valueStyle}">${data.id}</span></div>
        <div style="${infoStyle}"><span style="${labelStyle}">类型</span><span style="${valueStyle}">${obj.userData.typeName}</span></div>
      `;
      
      if (data.tags) {
        if (data.tags.lanes) {
          content += `<div style="${infoStyle}"><span style="${labelStyle}">车道数</span><span style="${valueStyle}">${data.tags.lanes}</span></div>`;
        }
        if (data.tags.maxspeed) {
          content += `<div style="${infoStyle}"><span style="${labelStyle}">限速</span><span style="${valueStyle}">${data.tags.maxspeed}</span></div>`;
        }
        if (data.tags.surface) {
          content += `<div style="${infoStyle}"><span style="${labelStyle}">路面</span><span style="${valueStyle}">${data.tags.surface}</span></div>`;
        }
      }
    } else if (type === 'poi') {
      title = '📍 ' + (data.name || 'POI点');
      const hasBoundary = obj.userData.hasBoundary;
      content = `
        <div style="${infoStyle}"><span style="${labelStyle}">类型</span><span style="${valueStyle}">${obj.userData.typeName}</span></div>
        <div style="${infoStyle}"><span style="${labelStyle}">坐标</span><span style="${valueStyle}">${data.lat.toFixed(4)}, ${data.lon.toFixed(4)}</span></div>
        <div style="${infoStyle}"><span style="${labelStyle}">边界</span><span style="${valueStyle}">${hasBoundary ? '✓ 有边界数据' : '○ 点位置'}</span></div>
      `;
    } else if (type === 'area') {
      title = '🌳 ' + (data.name || '区域');
      content = `
        <div style="${infoStyle}"><span style="${labelStyle}">类型</span><span style="${valueStyle}">${obj.userData.typeName}</span></div>
        <div style="${infoStyle}"><span style="${labelStyle}">ID</span><span style="${valueStyle}">${data.id}</span></div>
      `;
    } else if (type === 'waterway') {
      title = '💧 ' + (data.name || '水域');
      content = `
        <div style="${infoStyle}"><span style="${labelStyle}">类型</span><span style="${valueStyle}">${obj.userData.typeName}</span></div>
        <div style="${infoStyle}"><span style="${labelStyle}">ID</span><span style="${valueStyle}">${data.id}</span></div>
      `;
    }
    
    // 移除最后一个border
    content = content.replace(/border-bottom:1px solid #eee;([^<]*<\/div>)$/, '$1');
    
    document.getElementById('info-title').textContent = title;
    document.getElementById('info-content').innerHTML = content;
    infoPanel.style.display = 'block';
  }
  
  /**
   * 窗口大小变化
   */
  function onWindowResize() {
    if (!container || !camera || !renderer) return;
    
    const width = container.clientWidth;
    const height = container.clientHeight;
    
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  }
  
  /**
   * 动画循环
   */
  function animate() {
    animationId = requestAnimationFrame(animate);
    
    scanLineTime += 0.016; // 约60fps
    
    // 更新天空着色器时间
    scene.traverse((obj) => {
      if (obj.userData) {
        // 天空动画
        if (obj.userData.isSky && obj.userData.material) {
          obj.userData.material.uniforms.time.value = scanLineTime;
        }
        // 扫描平面动画
        if (obj.userData.isScanPlane && obj.userData.material) {
          obj.userData.material.uniforms.time.value = scanLineTime;
          // 移动扫描平面
          obj.position.z = Math.sin(scanLineTime * 0.5) * groundWidth * 0.4;
        }
        // 边界环脉冲
        if (obj.userData.isRing) {
          const pulse = Math.sin(scanLineTime * 2 + obj.userData.index) * 0.1 + 0.9;
          obj.scale.set(pulse, pulse, 1);
        }
        // 光柱动画
        if (obj.userData.isBeam) {
          const pulse = Math.sin(scanLineTime * 1.5 + obj.userData.index * 0.5) * 0.3 + 0.7;
          obj.material.opacity = 0.15 * pulse;
          obj.scale.y = pulse;
        }
      }
    });
    
    // 粒子系统动画
    if (particleSystem) {
      const positions = particleSystem.geometry.attributes.position.array;
      for (let i = 0; i < positions.length; i += 3) {
        // 缓慢上升
        positions[i + 1] += 0.02;
        // 轻微水平漂移
        positions[i] += Math.sin(scanLineTime + i) * 0.005;
        positions[i + 2] += Math.cos(scanLineTime + i) * 0.005;
        
        // 重置超出范围的粒子
        const maxHeight = Math.max(groundWidth, groundHeight) * 0.8;
        if (positions[i + 1] > maxHeight) {
          positions[i + 1] = 5;
          positions[i] = (Math.random() - 0.5) * groundWidth * 1.5;
          positions[i + 2] = (Math.random() - 0.5) * groundHeight * 1.5;
        }
      }
      particleSystem.geometry.attributes.position.needsUpdate = true;
      
      // 粒子整体缓慢旋转
      particleSystem.rotation.y += 0.0005;
    }
    
    // 更新高亮效果动画
    updateHighlightEffects();
    
    // 平滑更新车辆位置
    updateVehiclePositions();
    
    if (controls) controls.update();
    if (renderer && scene && camera) {
      renderer.render(scene, camera);
    }
  }
  
  /**
   * 销毁渲染器
   */
  function destroy() {
    console.log('销毁Three.js渲染器...');
    
    if (animationId) {
      cancelAnimationFrame(animationId);
      animationId = null;
    }
    
    window.removeEventListener('resize', onWindowResize);
    
    if (renderer && renderer.domElement) {
      renderer.domElement.removeEventListener('mousemove', onMouseMove);
      renderer.domElement.removeEventListener('click', onClick);
    }
    
    if (scene) {
      while (scene.children.length > 0) {
        const obj = scene.children[0];
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach(m => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
        scene.remove(obj);
      }
    }
    
    if (renderer) {
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    }
    
    if (controls) controls.dispose();
    
    // 移除UI元素
    if (infoPanel && infoPanel.parentNode) {
      infoPanel.parentNode.removeChild(infoPanel);
    }
    if (tooltip && tooltip.parentNode) {
      tooltip.parentNode.removeChild(tooltip);
    }
    
    // 清理POI边界
    hidePOIBoundary();
    
    scene = null;
    camera = null;
    renderer = null;
    controls = null;
    container = null;
    buildingMeshes = [];
    roadMeshes = [];
    poiMeshes = [];
    areaMeshes = [];
    railwayMeshes = [];
    waterwayMeshes = [];
    originalMaterials.clear();
    clearHoverEffect();
    clearSelectEffect();
    hoveredObject = null;
    selectedObject = null;
    
    console.log('Three.js渲染器已销毁');
  }
  
  /**
   * 重置视角
   */
  function resetView() {
    if (camera && controls) {
      const cameraHeight = Math.max(groundWidth, groundHeight) * 0.8;
      const cameraDistance = Math.max(groundWidth, groundHeight) * 0.6;
      camera.position.set(0, cameraHeight, cameraDistance);
      camera.lookAt(0, 0, 0);
      controls.target.set(0, 0, 0);
      controls.update();
    }
  }
  
  // POI边界高亮mesh
  let poiBoundaryMesh = null;
  
  /**
   * 添加POI点（使用点标记而非圆柱体）
   */
  function addPOIs(pois) {
    console.log('Three.js: 添加', pois.length, '个POI点');
    let addedCount = 0;
    
    const poiColors = {
      city: 0xff0000,
      district: 0xff6600,
      restaurant: 0xffaa00,
      cafe: 0x8b4513,
      shop: 0x00ff00,
      hotel: 0x0066ff,
      hospital: 0xff0066,
      school: 0x9900ff,
      bank: 0x006600,
      default: 0x666666
    };
    
    pois.forEach(poi => {
      // 过滤超出底图范围的POI
      if (!isInMapBounds(poi.lat, poi.lon)) return;
      
      const pos = geoToScene(poi.lat, poi.lon);
      const color = poiColors[poi.type] || poiColors.default;
      
      // 检查POI是否有边界数据
      const hasBoundary = poi.boundary && poi.boundary.length >= 3;
      
      // 创建POI点标记（小球体而非圆柱体）
      const pointRadius = 0.3 * POI_SCALE;
      const geometry = new THREE.SphereGeometry(pointRadius, 12, 12);
      const material = new THREE.MeshLambertMaterial({ 
        color: color, 
        transparent: true, 
        opacity: 0.9,
        emissive: color,
        emissiveIntensity: 0.3
      });
      const mesh = new THREE.Mesh(geometry, material);
      
      mesh.position.set(pos.x, 0.5, pos.z);
      mesh.userData = { 
        type: 'poi', 
        data: poi, 
        typeName: poi.type, 
        originalColor: color,
        hasBoundary: hasBoundary
      };
      
      scene.add(mesh);
      poiMeshes.push(mesh);
      addedCount++;
      
      // 如果有边界数据，预先创建边界线（但不显示）
      if (hasBoundary) {
        const boundaryCoords = poi.boundary.map(c => geoToScene(c[0], c[1]));
        mesh.userData.boundaryCoords = boundaryCoords;
      }
    });
    
    console.log('Three.js: POI添加完成，显示', addedCount, '/', pois.length);
    updateStatsPanel();
  }
  
  /**
   * 显示POI边界高亮
   */
  function showPOIBoundary(poi, boundaryCoords) {
    // 移除之前的边界
    hidePOIBoundary();
    
    if (!boundaryCoords || boundaryCoords.length < 3) return;
    
    // 创建边界线
    const points = [];
    boundaryCoords.forEach(c => {
      points.push(new THREE.Vector3(c.x, 0.3, c.z));
    });
    // 闭合边界
    points.push(points[0].clone());
    
    const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);
    const lineMaterial = new THREE.LineBasicMaterial({ 
      color: 0x00ff00, 
      linewidth: 3,
      transparent: true,
      opacity: 0.9
    });
    
    poiBoundaryMesh = new THREE.Line(lineGeometry, lineMaterial);
    scene.add(poiBoundaryMesh);
    
    // 同时创建填充面
    // 注意：ShapeGeometry 在 XY 平面上创建，旋转后 Y 变成 -Z
    const shape = new THREE.Shape();
    shape.moveTo(boundaryCoords[0].x, -boundaryCoords[0].z);
    for (let i = 1; i < boundaryCoords.length; i++) {
      shape.lineTo(boundaryCoords[i].x, -boundaryCoords[i].z);
    }
    shape.closePath();
    
    const fillGeometry = new THREE.ShapeGeometry(shape);
    fillGeometry.rotateX(-Math.PI / 2);
    
    const fillMaterial = new THREE.MeshLambertMaterial({
      color: 0x00ff00,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide
    });
    
    const fillMesh = new THREE.Mesh(fillGeometry, fillMaterial);
    fillMesh.position.y = 0.1;
    fillMesh.userData = { isBoundaryFill: true };
    scene.add(fillMesh);
  }
  
  /**
   * 隐藏POI边界高亮
   */
  function hidePOIBoundary() {
    if (poiBoundaryMesh) {
      scene.remove(poiBoundaryMesh);
      if (poiBoundaryMesh.geometry) poiBoundaryMesh.geometry.dispose();
      if (poiBoundaryMesh.material) poiBoundaryMesh.material.dispose();
      poiBoundaryMesh = null;
    }
    
    // 移除填充面
    scene.traverse((obj) => {
      if (obj.userData && obj.userData.isBoundaryFill) {
        scene.remove(obj);
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      }
    });
  }
  
  /**
   * 添加区域（公园、绿地等）- 使用平面渲染
   */
  function addAreas(areas) {
    console.log('Three.js: 添加', areas.length, '个区域');
    let addedCount = 0;
    
    const areaColors = {
      park: 0x4ade80,
      grass: 0x86efac,
      forest: 0x22c55e,
      water: 0x60a5fa,
      residential: 0xfcd34d,
      commercial: 0xfb923c,
      industrial: 0x9ca3af,
      meadow: 0xa3e635,
      farmland: 0xfde047,
      default: 0xbbf7d0
    };
    
    areas.forEach(area => {
      if (!area.coordinates || area.coordinates.length < 3) return;
      
      // 过滤超出底图范围的区域
      if (!hasPointsInBounds(area.coordinates)) return;
      
      const color = areaColors[area.type] || areaColors.default;
      const coords = area.coordinates.map(c => geoToScene(c[0], c[1]));
      
      // 注意：ShapeGeometry 在 XY 平面上创建，旋转后 Y 变成 -Z
      // 所以我们用 (x, -z) 作为 Shape 的 (x, y)，这样旋转后就正确了
      const shape = new THREE.Shape();
      shape.moveTo(coords[0].x, -coords[0].z);
      for (let i = 1; i < coords.length; i++) {
        shape.lineTo(coords[i].x, -coords[i].z);
      }
      shape.closePath();
      
      const geometry = new THREE.ShapeGeometry(shape);
      geometry.rotateX(-Math.PI / 2);
      
      const material = new THREE.MeshLambertMaterial({
        color: color,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      });
      
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = 0.15; // 提高高度避免Z-fighting
      mesh.renderOrder = 1;
      mesh.receiveShadow = true;
      mesh.userData = { type: 'area', data: area, typeName: area.type, originalColor: color };
      
      scene.add(mesh);
      areaMeshes.push(mesh);
      addedCount++;
    });
    
    console.log('Three.js: 区域添加完成，显示', addedCount, '/', areas.length);
  }
  
  /**
   * 添加铁路 - 使用线条渲染
   */
  function addRailways(railways) {
    console.log('Three.js: 添加', railways.length, '条铁路');
    let addedCount = 0;
    
    const railwayColors = {
      rail: 0x4b5563,
      subway: 0x3b82f6,
      tram: 0x10b981,
      light_rail: 0x8b5cf6,
      default: 0x4b5563
    };
    
    railways.forEach(railway => {
      if (!railway.coordinates || railway.coordinates.length < 2) return;
      
      // 过滤超出底图范围的铁路
      if (!hasPointsInBounds(railway.coordinates)) return;
      
      const color = railwayColors[railway.type] || railwayColors.default;
      const coords = railway.coordinates.map(c => geoToScene(c[0], c[1]));
      
      const points = coords.map(c => new THREE.Vector3(c.x, 0.15, c.z));
      
      const curve = new THREE.CatmullRomCurve3(points, false);
      const railWidth = 0.15 * ROAD_WIDTH_SCALE;
      const tubeGeometry = new THREE.TubeGeometry(curve, Math.max(points.length * 2, 10), railWidth, 6, false);
      
      const material = new THREE.MeshLambertMaterial({
        color: color,
        transparent: true,
        opacity: 0.85
      });
      
      const mesh = new THREE.Mesh(tubeGeometry, material);
      mesh.receiveShadow = true;
      mesh.userData = { type: 'railway', data: railway, typeName: railway.type, originalColor: color };
      
      scene.add(mesh);
      railwayMeshes.push(mesh);
      addedCount++;
    });
    
    console.log('Three.js: 铁路添加完成，显示', addedCount, '/', railways.length);
  }
  
  /**
   * 添加水域和河流
   */
  function addWaterways(waterways) {
    console.log('Three.js: 添加', waterways.length, '个水域/河流');
    let addedCount = 0;
    
    const waterColors = {
      river: 0x4a90d9,
      stream: 0x6ba3e0,
      canal: 0x5c9bd1,
      lake: 0x3d7fc4,
      pond: 0x5a9fd4,
      reservoir: 0x3a7ab8,
      water: 0x4a90d9,
      default: 0x4a90d9
    };
    
    waterways.forEach(waterway => {
      if (!waterway.coordinates || waterway.coordinates.length < 2) return;
      
      // 过滤超出底图范围的水域
      if (!hasPointsInBounds(waterway.coordinates)) return;
      
      const color = waterColors[waterway.type] || waterColors.default;
      
      if (waterway.isPolygon && waterway.coordinates.length >= 3) {
        // 面状水域（湖泊、池塘等）
        const coords = waterway.coordinates.map(c => geoToScene(c[0], c[1]));
        
        // 注意：ShapeGeometry 在 XY 平面上创建，旋转后 Y 变成 -Z
        // 所以我们用 (x, -z) 作为 Shape 的 (x, y)
        const shape = new THREE.Shape();
        shape.moveTo(coords[0].x, -coords[0].z);
        for (let i = 1; i < coords.length; i++) {
          shape.lineTo(coords[i].x, -coords[i].z);
        }
        shape.closePath();
        
        const geometry = new THREE.ShapeGeometry(shape);
        geometry.rotateX(-Math.PI / 2);
        
        const material = new THREE.MeshLambertMaterial({
          color: color,
          transparent: true,
          opacity: 0.7,
          side: THREE.DoubleSide,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        });
        
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.y = 0.12; // 提高高度避免Z-fighting
        mesh.renderOrder = 2;
        mesh.receiveShadow = true;
        mesh.userData = { type: 'waterway', data: waterway, typeName: waterway.type, originalColor: color };
        
        scene.add(mesh);
        waterwayMeshes.push(mesh);
      } else {
        // 线性水域（河流、溪流等）
        const points = waterway.coordinates.map(c => {
          const pos = geoToScene(c[0], c[1]);
          return new THREE.Vector3(pos.x, 0.1, pos.z); // 提高高度
        });
        
        // 根据水域类型设置宽度（缩小）
        let width = 0.08;
        if (waterway.type === 'river') width = 0.15;
        else if (waterway.type === 'canal') width = 0.1;
        else if (waterway.type === 'stream') width = 0.05;
        
        const curve = new THREE.CatmullRomCurve3(points, false);
        const tubeGeometry = new THREE.TubeGeometry(curve, Math.max(points.length * 2, 10), width, 6, false);
        
        const material = new THREE.MeshLambertMaterial({
          color: color,
          transparent: true,
          opacity: 0.8
        });
        
        const mesh = new THREE.Mesh(tubeGeometry, material);
        mesh.receiveShadow = true;
        mesh.userData = { type: 'waterway', data: waterway, typeName: waterway.type, originalColor: color };
        
        scene.add(mesh);
        waterwayMeshes.push(mesh);
      }
      addedCount++;
    });
    
    console.log('Three.js: 水域添加完成，显示', addedCount, '/', waterways.length);
    updateStatsPanel();
  }
  
  /**
   * 添加犯罪点标记 - 3D红色发光球体
   */
  function addCrimeMarkers(records) {
    console.log('Three.js: 添加', records.length, '个犯罪点');
    
    // 清除旧的犯罪标记
    clearCrimeMarkers();
    
    let addedCount = 0;
    let skippedCount = 0;
    
    records.forEach(record => {
      const lat = record.offset_lat || record.lat;
      const lon = record.offset_lon || record.lon;
      
      // 调试：打印前几个点的坐标
      if (addedCount < 3) {
        console.log('犯罪点坐标:', lat, lon, '边界检查:', isInMapBounds(lat, lon));
      }
      
      // 放宽边界检查，允许稍微超出范围的点
      if (!isInMapBoundsExtended(lat, lon)) {
        skippedCount++;
        return;
      }
      
      const pos = geoToScene(lat, lon);
      
      // 根据严重程度设置大小和颜色
      const severity = record.severity || 3;
      const baseSize = 0.3 + severity * 0.1;
      
      // 创建发光球体
      const geometry = new THREE.SphereGeometry(baseSize, 16, 16);
      
      // 根据严重程度设置颜色（1-5级：绿->黄->橙->红->深红）
      const colors = [0x10b981, 0xf59e0b, 0xf97316, 0xef4444, 0xdc2626];
      const color = colors[Math.min(severity - 1, 4)];
      
      const material = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.85
      });
      
      const sphere = new THREE.Mesh(geometry, material);
      sphere.position.set(pos.x, baseSize + 0.5, pos.z);
      sphere.userData = { 
        type: 'crime', 
        data: record,
        originalColor: color
      };
      
      scene.add(sphere);
      crimeMarkerMeshes.push(sphere);
      
      // 添加发光光环效果
      const ringGeometry = new THREE.RingGeometry(baseSize * 1.2, baseSize * 1.5, 32);
      const ringMaterial = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.4,
        side: THREE.DoubleSide
      });
      const ring = new THREE.Mesh(ringGeometry, ringMaterial);
      ring.position.set(pos.x, 0.15, pos.z);
      ring.rotation.x = -Math.PI / 2;
      ring.userData = { type: 'crimeRing', parentId: record.id };
      
      scene.add(ring);
      crimeMarkerMeshes.push(ring);
      
      // 添加垂直光柱
      const beamGeometry = new THREE.CylinderGeometry(0.05, 0.05, baseSize + 0.5, 8);
      const beamMaterial = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.3
      });
      const beam = new THREE.Mesh(beamGeometry, beamMaterial);
      beam.position.set(pos.x, (baseSize + 0.5) / 2, pos.z);
      beam.userData = { type: 'crimeBeam', parentId: record.id };
      
      scene.add(beam);
      crimeMarkerMeshes.push(beam);
      
      addedCount++;
    });
    
    console.log('Three.js: 犯罪点添加完成，显示', addedCount, '/', records.length, '跳过:', skippedCount);
  }
  
  /**
   * 添加热点区域 - 3D半透明圆柱体
   */
  function addHotspots(hotspots) {
    console.log('Three.js: 添加', hotspots.length, '个热点区域');
    
    // 清除旧的热点
    clearHotspots();
    
    let addedCount = 0;
    
    hotspots.forEach((hotspot, index) => {
      const lat = hotspot.center_lat || hotspot.lat;
      const lon = hotspot.center_lon || hotspot.lon;
      const radius = hotspot.radius || 0.005;
      const count = hotspot.crime_count || hotspot.count || 1;
      
      // 调试：打印前几个热点的坐标
      if (addedCount < 3) {
        console.log('热点坐标:', lat, lon, '边界检查:', isInMapBoundsExtended(lat, lon));
      }
      
      if (!isInMapBoundsExtended(lat, lon)) return;
      
      const pos = geoToScene(lat, lon);
      
      // 将地理半径转换为场景单位（缩小一半）
      const sceneRadius = radius * METERS_PER_DEG_LAT * SCENE_SCALE * 0.4; // 从0.8缩小到0.4
      const height = Math.min(count * 0.15, 4); // 高度也缩小一半
      
      // 创建半透明圆柱体
      const geometry = new THREE.CylinderGeometry(sceneRadius, sceneRadius, height, 32);
      const material = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.35
      });
      
      const cylinder = new THREE.Mesh(geometry, material);
      cylinder.position.set(pos.x, height / 2, pos.z);
      cylinder.userData = { 
        type: 'hotspot', 
        data: hotspot,
        index: index
      };
      
      scene.add(cylinder);
      hotspotMeshes.push(cylinder);
      
      // 添加顶部发光圆环
      const topRingGeometry = new THREE.RingGeometry(sceneRadius * 0.8, sceneRadius, 32);
      const topRingMaterial = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide
      });
      const topRing = new THREE.Mesh(topRingGeometry, topRingMaterial);
      topRing.position.set(pos.x, height + 0.1, pos.z);
      topRing.rotation.x = -Math.PI / 2;
      
      scene.add(topRing);
      hotspotMeshes.push(topRing);
      
      // 添加底部脉冲圆环
      const pulseGeometry = new THREE.RingGeometry(sceneRadius, sceneRadius * 1.3, 32);
      const pulseMaterial = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide
      });
      const pulseRing = new THREE.Mesh(pulseGeometry, pulseMaterial);
      pulseRing.position.set(pos.x, 0.12, pos.z);
      pulseRing.rotation.x = -Math.PI / 2;
      pulseRing.userData = { type: 'hotspotPulse', baseScale: 1 };
      
      scene.add(pulseRing);
      hotspotMeshes.push(pulseRing);
      
      addedCount++;
    });
    
    console.log('Three.js: 热点区域添加完成，显示', addedCount, '/', hotspots.length);
  }
  
  /**
   * 添加巡逻路线 - 3D发光线条
   */
  function addPatrolRoutes(routes) {
    console.log('Three.js: 添加', routes.length, '条巡逻路线');
    
    // 清除旧的路线
    clearPatrolRoutes();
    
    // 路线颜色数组
    const routeColors = [
      0x3b82f6, // 蓝色
      0x10b981, // 绿色
      0x8b5cf6, // 紫色
      0xec4899, // 粉色
      0x06b6d4, // 青色
      0xf97316, // 橙色
      0x84cc16, // 黄绿色
      0x6366f1, // 靛蓝色
      0x14b8a6, // 蓝绿色
      0xf43f5e  // 玫红色
    ];
    
    let addedCount = 0;
    
    routes.forEach((route, routeIndex) => {
      const waypoints = route.waypoints || route.points || [];
      if (waypoints.length < 2) return;
      
      const color = routeColors[routeIndex % routeColors.length];
      
      // 创建路线点
      const points = [];
      waypoints.forEach((wp, wpIndex) => {
        const lat = wp.lat || wp[0];
        const lon = wp.lon || wp[1];
        
        // 调试：打印第一条路线的前几个点
        if (routeIndex === 0 && wpIndex < 3) {
          console.log('路线点坐标:', lat, lon, '边界检查:', isInMapBoundsExtended(lat, lon));
        }
        
        if (isInMapBoundsExtended(lat, lon)) {
          const pos = geoToScene(lat, lon);
          points.push(new THREE.Vector3(pos.x, 1.5, pos.z)); // 路线高度1.5
        }
      });
      
      if (points.length < 2) return;
      
      // 创建平滑曲线
      const curve = new THREE.CatmullRomCurve3(points, false);
      
      // 创建管道几何体（发光路线效果）- 缩小一半
      const tubeGeometry = new THREE.TubeGeometry(curve, points.length * 5, 0.25, 12, false); // 从0.5缩小到0.25
      const tubeMaterial = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.85
      });
      
      const tube = new THREE.Mesh(tubeGeometry, tubeMaterial);
      tube.userData = { 
        type: 'patrolRoute', 
        data: route,
        routeIndex: routeIndex,
        color: color
      };
      
      scene.add(tube);
      patrolRouteMeshes.push(tube);
      
      // 添加路线外发光效果 - 缩小一半
      const glowGeometry = new THREE.TubeGeometry(curve, points.length * 5, 0.4, 12, false); // 从0.8缩小到0.4
      const glowMaterial = new THREE.MeshBasicMaterial({
        color: color,
        transparent: true,
        opacity: 0.25
      });
      
      const glow = new THREE.Mesh(glowGeometry, glowMaterial);
      scene.add(glow);
      patrolRouteMeshes.push(glow);
      
      // 在路线起点添加车辆标记
      if (points.length > 0) {
        const startPos = points[0];
        
        // 创建巡逻车标记（简化的车辆形状）
        const carGroup = new THREE.Group();
        
        // 车身 - 放大版本
        const bodyGeometry = new THREE.BoxGeometry(1.5, 0.6, 0.9);
        const bodyMaterial = new THREE.MeshBasicMaterial({ color: color });
        const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
        body.position.y = 0.3;
        carGroup.add(body);
        
        // 车顶警灯 - 放大版本
        const lightGeometry = new THREE.BoxGeometry(0.5, 0.25, 0.7);
        const lightMaterial = new THREE.MeshBasicMaterial({ 
          color: 0xff0000,
          transparent: true,
          opacity: 0.9
        });
        const light = new THREE.Mesh(lightGeometry, lightMaterial);
        light.position.y = 0.75;
        carGroup.add(light);
        
        carGroup.position.set(startPos.x, 2.0, startPos.z);
        carGroup.userData = { 
          type: 'patrolVehicle', 
          routeIndex: routeIndex,
          vehicleId: route.vehicle_id || routeIndex + 1
        };
        
        scene.add(carGroup);
        patrolRouteMeshes.push(carGroup);
        
        // 添加路线编号标签
        addRouteLabel(startPos, routeIndex + 1, color);
      }
      
      addedCount++;
    });
    
    console.log('Three.js: 巡逻路线添加完成，显示', addedCount, '/', routes.length);
  }
  
  /**
   * 添加路线编号标签
   */
  function addRouteLabel(position, number, color) {
    // 创建圆形背景
    const circleGeometry = new THREE.CircleGeometry(0.5, 32);
    const circleMaterial = new THREE.MeshBasicMaterial({
      color: color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide
    });
    const circle = new THREE.Mesh(circleGeometry, circleMaterial);
    circle.position.set(position.x, 3, position.z);
    circle.rotation.x = -Math.PI / 4; // 倾斜以便从上方看到
    
    scene.add(circle);
    patrolRouteMeshes.push(circle);
  }
  
  /**
   * 清除犯罪点标记
   */
  function clearCrimeMarkers() {
    crimeMarkerMeshes.forEach(mesh => {
      scene.remove(mesh);
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) mesh.material.dispose();
    });
    crimeMarkerMeshes = [];
  }
  
  /**
   * 清除热点区域
   */
  function clearHotspots() {
    hotspotMeshes.forEach(mesh => {
      scene.remove(mesh);
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) mesh.material.dispose();
    });
    hotspotMeshes = [];
  }
  
  /**
   * 清除巡逻路线
   */
  function clearPatrolRoutes() {
    patrolRouteMeshes.forEach(mesh => {
      scene.remove(mesh);
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach(m => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    patrolRouteMeshes = [];
  }
  
  /**
   * 清除所有犯罪相关图层
   */
  function clearCrimeLayers() {
    clearCrimeMarkers();
    clearHotspots();
    clearPatrolRoutes();
  }
  
  /**
   * 设置犯罪图层可见性
   */
  function setCrimeLayerVisibility(layerType, visible) {
    let meshes = [];
    switch(layerType) {
      case 'crimes':
        meshes = crimeMarkerMeshes;
        crimeLayerVisible = visible;
        break;
      case 'hotspots':
        meshes = hotspotMeshes;
        hotspotLayerVisible = visible;
        break;
      case 'routes':
        meshes = patrolRouteMeshes;
        routeLayerVisible = visible;
        break;
    }
    
    meshes.forEach(mesh => {
      mesh.visible = visible;
    });
  }
  
  // ========== 巡逻车实体管理 ==========
  
  /**
   * 初始化GLTF加载器
   */
  function initGLTFLoader() {
    if (!gltfLoader && typeof THREE.GLTFLoader !== 'undefined') {
      gltfLoader = new THREE.GLTFLoader();
      console.log('GLTFLoader 已初始化');
    }
  }
  
  /**
   * 预加载车辆模型
   */
  function preloadVehicleModel() {
    return new Promise((resolve, reject) => {
      if (vehicleModelTemplate) {
        resolve(vehicleModelTemplate);
        return;
      }
      
      initGLTFLoader();
      
      if (!gltfLoader) {
        console.warn('GLTFLoader 不可用，将使用程序化模型');
        resolve(null);
        return;
      }
      
      console.log('正在加载车辆模型:', VEHICLE_MODEL_PATH);
      
      gltfLoader.load(
        VEHICLE_MODEL_PATH,
        (gltf) => {
          vehicleModelTemplate = gltf.scene;
          // 设置模型属性
          let meshCount = 0;
          vehicleModelTemplate.traverse((child) => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
              child.visible = true;
              // 确保材质正确显示
              if (child.material) {
                // 如果材质是数组
                if (Array.isArray(child.material)) {
                  child.material.forEach(mat => {
                    mat.side = THREE.DoubleSide;
                    mat.needsUpdate = true;
                  });
                } else {
                  child.material.side = THREE.DoubleSide;
                  child.material.needsUpdate = true;
                }
              }
              meshCount++;
            }
          });
          console.log('✅ 车辆模型加载成功! 包含', meshCount, '个网格');
          
          // 计算模型边界框以了解大小
          const box = new THREE.Box3().setFromObject(vehicleModelTemplate);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          console.log('📐 模型原始尺寸:', size.x.toFixed(2), 'x', size.y.toFixed(2), 'x', size.z.toFixed(2));
          console.log('📐 模型中心点:', center.x.toFixed(2), center.y.toFixed(2), center.z.toFixed(2));
          console.log('📐 缩放后尺寸:', (size.x * VEHICLE_MODEL_SCALE).toFixed(2), 'x', (size.y * VEHICLE_MODEL_SCALE).toFixed(2), 'x', (size.z * VEHICLE_MODEL_SCALE).toFixed(2));
          
          resolve(vehicleModelTemplate);
        },
        (progress) => {
          if (progress.total > 0) {
            console.log('模型加载进度:', Math.round(progress.loaded / progress.total * 100) + '%');
          }
        },
        (error) => {
          console.error('❌ 车辆模型加载失败:', error);
          console.warn('将使用程序化模型作为备用');
          resolve(null);
        }
      );
    });
  }
  
  /**
   * 创建程序化车辆模型（备用方案）
   */
  function createProceduralVehicle(color) {
    const carGroup = new THREE.Group();
    const scale = 3.0;
    
    // 车身底盘
    const chassisGeometry = new THREE.BoxGeometry(4.5 * scale, 0.4 * scale, 2.0 * scale);
    const chassisMaterial = new THREE.MeshPhongMaterial({ color: 0x1a1a2e, shininess: 80 });
    const chassis = new THREE.Mesh(chassisGeometry, chassisMaterial);
    chassis.position.y = 0.3 * scale;
    chassis.castShadow = true;
    carGroup.add(chassis);
    
    // 车身主体
    const bodyGeometry = new THREE.BoxGeometry(4.0 * scale, 1.0 * scale, 1.8 * scale);
    const bodyMaterial = new THREE.MeshPhongMaterial({ color: 0xffffff, shininess: 100 });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 1.0 * scale;
    body.castShadow = true;
    carGroup.add(body);
    
    // 蓝色装饰条
    const stripeGeometry = new THREE.BoxGeometry(4.1 * scale, 0.3 * scale, 1.85 * scale);
    const stripeMaterial = new THREE.MeshPhongMaterial({ color: 0x1e90ff, shininess: 80 });
    const stripe = new THREE.Mesh(stripeGeometry, stripeMaterial);
    stripe.position.y = 0.7 * scale;
    carGroup.add(stripe);
    
    // 驾驶舱
    const cabinGeometry = new THREE.BoxGeometry(2.5 * scale, 0.8 * scale, 1.6 * scale);
    const cabinMaterial = new THREE.MeshPhongMaterial({ color: 0x222222, transparent: true, opacity: 0.7 });
    const cabin = new THREE.Mesh(cabinGeometry, cabinMaterial);
    cabin.position.set(-0.3 * scale, 1.9 * scale, 0);
    carGroup.add(cabin);
    
    // 警灯
    const redLightGeometry = new THREE.CylinderGeometry(0.2 * scale, 0.2 * scale, 0.3 * scale, 16);
    const redLight = new THREE.Mesh(redLightGeometry, new THREE.MeshBasicMaterial({ color: 0xff0000 }));
    redLight.position.set(-0.5 * scale, 2.7 * scale, 0);
    carGroup.add(redLight);
    
    const blueLight = new THREE.Mesh(redLightGeometry.clone(), new THREE.MeshBasicMaterial({ color: 0x0066ff }));
    blueLight.position.set(0.5 * scale, 2.7 * scale, 0);
    carGroup.add(blueLight);
    
    // 车轮
    const wheelGeometry = new THREE.CylinderGeometry(0.4 * scale, 0.4 * scale, 0.3 * scale, 24);
    const wheelMaterial = new THREE.MeshPhongMaterial({ color: 0x1a1a1a });
    [{ x: 1.5, z: 0.9 }, { x: 1.5, z: -0.9 }, { x: -1.5, z: 0.9 }, { x: -1.5, z: -0.9 }].forEach(pos => {
      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(pos.x * scale, 0.4 * scale, pos.z * scale);
      carGroup.add(wheel);
    });
    
    return carGroup;
  }
  
  /**
   * 添加巡逻车实体 - 使用GLB模型或程序化模型
   * @param {object} vehicle - 车辆数据 {vehicle_id, latitude, longitude, heading, status, speed}
   */
  function addVehicle(vehicle) {
    if (!scene) return;
    
    const vehicleId = vehicle.vehicle_id;
    
    // 如果已存在则先移除
    if (vehicleEntities.has(vehicleId)) {
      removeVehicle(vehicleId);
    }
    
    // 获取状态颜色
    const color = VEHICLE_STATUS_COLORS[vehicle.status] || VEHICLE_STATUS_COLORS['idle'];
    
    // 创建车辆容器组
    const vehicleGroup = new THREE.Group();
    
    // 尝试使用GLB模型
    if (vehicleModelTemplate) {
      // 深度克隆模型（使用SkeletonUtils如果可用，否则使用普通clone）
      let modelClone;
      if (typeof THREE.SkeletonUtils !== 'undefined') {
        modelClone = THREE.SkeletonUtils.clone(vehicleModelTemplate);
      } else {
        modelClone = vehicleModelTemplate.clone(true);
        // 手动克隆材质以避免共享材质问题
        modelClone.traverse((child) => {
          if (child.isMesh && child.material) {
            if (Array.isArray(child.material)) {
              child.material = child.material.map(m => m.clone());
            } else {
              child.material = child.material.clone();
            }
          }
        });
      }
      
      modelClone.scale.set(VEHICLE_MODEL_SCALE, VEHICLE_MODEL_SCALE, VEHICLE_MODEL_SCALE);
      // 调整模型位置（根据模型原点位置可能需要调整）
      modelClone.position.y = 0;
      // 确保所有子网格可见并设置正确的渲染属性
      modelClone.traverse((child) => {
        if (child.isMesh) {
          child.visible = true;
          child.castShadow = true;
          child.receiveShadow = true;
          child.frustumCulled = false; // 禁用视锥剔除，确保始终渲染
          if (child.material) {
            if (Array.isArray(child.material)) {
              child.material.forEach(mat => {
                mat.side = THREE.DoubleSide;
                mat.needsUpdate = true;
              });
            } else {
              child.material.side = THREE.DoubleSide;
              child.material.needsUpdate = true;
            }
          }
        }
      });
      vehicleGroup.add(modelClone);
      console.log('✅ 使用GLB模型创建车辆:', vehicleId, '缩放:', VEHICLE_MODEL_SCALE);
    } else {
      // 使用程序化模型作为备用
      const proceduralCar = createProceduralVehicle(color);
      vehicleGroup.add(proceduralCar);
      console.log('⚠️ 使用程序化模型创建车辆:', vehicleId, '(GLB模型未加载)');
    }
    
    // === 状态指示光环 ===
    const scale = vehicleModelTemplate ? VEHICLE_MODEL_SCALE * 3 : 3.0;
    // 把圆环变细：从0.15减小到0.03
    const ringGeometry = new THREE.TorusGeometry(2.5 * scale, 0.03 * scale, 8, 32);
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: color,
      transparent: true,
      opacity: 0.6
    });
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.1;
    ring.userData.isStatusRing = true;
    vehicleGroup.add(ring);
    
    // === 顶部状态光柱 ===
    const beamGeometry = new THREE.CylinderGeometry(0.1 * scale, 0.5 * scale, 4 * scale, 16);
    const beamMaterial = new THREE.MeshBasicMaterial({
      color: color,
      transparent: true,
      opacity: 0.3
    });
    const beam = new THREE.Mesh(beamGeometry, beamMaterial);
    beam.position.y = vehicleModelTemplate ? 3 * VEHICLE_MODEL_SCALE : 5 * 3.0;
    beam.userData.isStatusBeam = true;
    vehicleGroup.add(beam);
    
    // 转换坐标并定位
    const pos = geoToScene(vehicle.latitude, vehicle.longitude);
    // 设置Y位置，确保车辆在地面上方（GLB模型需要更高的位置）
    const yPosition = vehicleModelTemplate ? 5.0 : 0.5;
    vehicleGroup.position.set(pos.x, yPosition, pos.z);
    
    console.log('🚗 车辆位置:', pos.x.toFixed(2), yPosition, pos.z.toFixed(2), '| 坐标:', vehicle.latitude.toFixed(5), vehicle.longitude.toFixed(5));
    
    // 设置朝向（加180度修正，因为模型默认朝向与行驶方向相反）
    const rotation = vehicle.heading !== undefined ? (-vehicle.heading + 180) * Math.PI / 180 : 0;
    vehicleGroup.rotation.y = rotation;
    
    // 初始化目标位置（用于平滑插值）
    vehicleTargets.set(vehicleId, {
      position: new THREE.Vector3(pos.x, yPosition, pos.z),
      rotation: rotation,
      lastUpdate: Date.now()
    });
    
    // 存储用户数据用于交互
    vehicleGroup.userData = {
      type: 'vehicle',
      vehicleId: vehicleId,
      status: vehicle.status,
      speed: vehicle.speed,
      heading: vehicle.heading,
      latitude: vehicle.latitude,
      longitude: vehicle.longitude
    };
    
    scene.add(vehicleGroup);
    vehicleEntities.set(vehicleId, vehicleGroup);
    
    console.log('3D巡逻车已添加:', vehicleId, '位置:', pos);
  }
  
  /**
   * 更新巡逻车实体 - 使用平滑插值
   * @param {object} vehicle - 车辆数据
   */
  function updateVehicle(vehicle) {
    if (!scene) return;
    
    const vehicleId = vehicle.vehicle_id;
    const carGroup = vehicleEntities.get(vehicleId);
    
    if (!carGroup) {
      // 如果不存在则创建
      addVehicle(vehicle);
      return;
    }
    
    // 计算目标位置
    const targetPos = geoToScene(vehicle.latitude, vehicle.longitude);
    // 加180度修正，与addVehicle保持一致
    const targetRotation = vehicle.heading !== undefined ? (-vehicle.heading + 180) * Math.PI / 180 : carGroup.rotation.y;
    
    // 获取当前Y位置（与addVehicle保持一致）
    const yPosition = vehicleModelTemplate ? 5.0 : 0.5;
    
    // 存储目标状态用于平滑插值
    vehicleTargets.set(vehicleId, {
      position: new THREE.Vector3(targetPos.x, yPosition, targetPos.z),
      rotation: targetRotation,
      lastUpdate: Date.now()
    });
    
    // 更新颜色（如果状态改变）- 只更新状态指示元素（光环和光柱）
    if (carGroup.userData.status !== vehicle.status) {
      const newColor = VEHICLE_STATUS_COLORS[vehicle.status] || VEHICLE_STATUS_COLORS['idle'];
      // 遍历子元素查找状态指示器
      carGroup.traverse((child) => {
        if (child.userData.isStatusRing || child.userData.isStatusBeam) {
          if (child.material) {
            child.material.color.setHex(newColor);
          }
        }
      });
    }
    
    // 更新用户数据
    carGroup.userData = {
      type: 'vehicle',
      vehicleId: vehicleId,
      status: vehicle.status,
      speed: vehicle.speed,
      heading: vehicle.heading,
      latitude: vehicle.latitude,
      longitude: vehicle.longitude
    };
  }
  
  /**
   * 平滑更新所有车辆位置（在动画循环中调用）
   */
  function updateVehiclePositions() {
    vehicleEntities.forEach((carGroup, vehicleId) => {
      const target = vehicleTargets.get(vehicleId);
      if (!target) return;
      
      // 平滑插值位置
      carGroup.position.lerp(target.position, VEHICLE_LERP_FACTOR);
      
      // 平滑插值旋转（处理角度环绕）
      let currentRotation = carGroup.rotation.y;
      let targetRotation = target.rotation;
      
      // 处理角度环绕（确保走最短路径）
      let diff = targetRotation - currentRotation;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      
      carGroup.rotation.y = currentRotation + diff * VEHICLE_ROTATION_LERP;
    });
  }
  
  /**
   * 移除巡逻车实体
   * @param {number} vehicleId - 车辆ID
   */
  function removeVehicle(vehicleId) {
    if (!scene) return;
    
    const carGroup = vehicleEntities.get(vehicleId);
    if (carGroup) {
      scene.remove(carGroup);
      
      // 清理资源
      carGroup.children.forEach(child => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) child.material.dispose();
      });
      
      vehicleEntities.delete(vehicleId);
      vehicleTargets.delete(vehicleId); // 清理目标位置数据
      console.log('3D车辆已移除:', vehicleId);
    }
  }
  
  /**
   * 清除所有巡逻车实体
   */
  function clearVehicles() {
    if (!scene) return;
    
    vehicleEntities.forEach((carGroup, vehicleId) => {
      scene.remove(carGroup);
      carGroup.children.forEach(child => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) child.material.dispose();
      });
    });
    
    vehicleEntities.clear();
    vehicleTargets.clear(); // 清理所有目标位置数据
    console.log('所有3D车辆已清除');
  }
  
  /**
   * 获取车辆实体
   * @param {number} vehicleId - 车辆ID
   * @returns {THREE.Group|undefined}
   */
  function getVehicleEntity(vehicleId) {
    return vehicleEntities.get(vehicleId);
  }
  
  // ==================== 手势控制功能 ====================
  
  let gestureControlEnabled = false;
  let gestureBtn = null;
  
  /**
   * 切换手势控制
   */
  async function toggleGestureControl() {
    if (typeof HandGestureController === 'undefined') {
      alert('手势控制模块未加载，请确保已引入 handGestureController.js');
      return;
    }
    
    // 初始化手势控制器（如果尚未初始化）
    if (!HandGestureController.getStatus().isInitialized) {
      const success = await HandGestureController.init(controls, camera, container);
      if (!success) {
        alert('手势控制器初始化失败，请检查摄像头权限');
        return;
      }
    }
    
    // 切换启用状态
    const enabled = await HandGestureController.toggle();
    gestureControlEnabled = enabled;
    
    // 更新按钮状态
    updateGestureButtonState(enabled);
  }
  
  /**
   * 更新手势控制按钮状态
   */
  function updateGestureButtonState(enabled) {
    const btn = document.querySelector('#toolbar-3d button[title="手势控制"]');
    if (btn) {
      if (enabled) {
        btn.style.background = 'linear-gradient(135deg, rgba(76, 175, 80, 0.4) 0%, rgba(76, 175, 80, 0.2) 100%)';
        btn.style.borderColor = 'rgba(76, 175, 80, 0.5)';
        btn.style.boxShadow = '0 0 15px rgba(76, 175, 80, 0.5)';
      } else {
        btn.style.background = 'linear-gradient(135deg, rgba(0, 212, 255, 0.1) 0%, rgba(0, 255, 136, 0.05) 100%)';
        btn.style.borderColor = 'rgba(0, 212, 255, 0.3)';
        btn.style.boxShadow = 'none';
      }
    }
  }
  
  // ==================== 主题设置功能 ====================
  
  let themePanel = null;
  let currentTheme = 'cyber';  // 默认科技风主题
  
  const themes = {
    cyber: {
      name: '科技蓝',
      primary: '#00d4ff',
      secondary: '#00ff88',
      background: 'rgba(10, 22, 40, 0.95)',
      accent: '#0a1628',
      text: '#ffffff'
    },
    sunset: {
      name: '暖阳橙',
      primary: '#ff6b35',
      secondary: '#f7c59f',
      background: 'rgba(45, 25, 20, 0.95)',
      accent: '#2d1914',
      text: '#ffffff'
    },
    forest: {
      name: '森林绿',
      primary: '#2ecc71',
      secondary: '#27ae60',
      background: 'rgba(20, 40, 25, 0.95)',
      accent: '#142819',
      text: '#ffffff'
    },
    purple: {
      name: '梦幻紫',
      primary: '#9b59b6',
      secondary: '#8e44ad',
      background: 'rgba(35, 20, 45, 0.95)',
      accent: '#23142d',
      text: '#ffffff'
    },
    light: {
      name: '简约白',
      primary: '#3498db',
      secondary: '#2980b9',
      background: 'rgba(245, 245, 245, 0.95)',
      accent: '#ffffff',
      text: '#333333'
    }
  };
  
  /**
   * 创建主题设置面板
   */
  function createThemePanel() {
    themePanel = document.createElement('div');
    themePanel.id = 'theme-panel-3d';
    themePanel.style.cssText = `
      position: absolute;
      top: 80px;
      right: 20px;
      background: linear-gradient(135deg, rgba(10, 22, 40, 0.95) 0%, rgba(13, 33, 55, 0.95) 100%);
      border-radius: 12px;
      box-shadow: 0 0 30px rgba(0, 212, 255, 0.25);
      padding: 20px;
      z-index: 1001;
      display: none;
      min-width: 260px;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      border: 1px solid rgba(0, 212, 255, 0.3);
      backdrop-filter: blur(10px);
    `;
    
    let themesHtml = '';
    Object.entries(themes).forEach(([key, theme]) => {
      const isActive = key === currentTheme;
      themesHtml += `
        <div class="theme-option" data-theme="${key}" style="
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 12px;
          margin-bottom: 8px;
          border-radius: 8px;
          cursor: pointer;
          border: 2px solid ${isActive ? theme.primary : 'transparent'};
          background: ${isActive ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.03)'};
          transition: all 0.3s;
        ">
          <div style="
            width: 40px;
            height: 40px;
            border-radius: 8px;
            background: linear-gradient(135deg, ${theme.primary} 0%, ${theme.secondary} 100%);
            box-shadow: 0 2px 8px ${theme.primary}40;
          "></div>
          <div>
            <div style="font-size: 14px; font-weight: 500; color: ${theme.primary};">${theme.name}</div>
            <div style="font-size: 11px; color: rgba(255,255,255,0.5);">点击应用主题</div>
          </div>
          ${isActive ? '<span style="margin-left: auto; color: #4CAF50;">✓</span>' : ''}
        </div>
      `;
    });
    
    themePanel.innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
        <span style="font-size: 14px; font-weight: 500; color: #00d4ff; text-transform: uppercase; letter-spacing: 1px;">
          🎨 主题设置
        </span>
        <button id="close-theme-panel" style="
          border: 1px solid rgba(0, 212, 255, 0.3);
          background: rgba(0, 212, 255, 0.1);
          width: 28px;
          height: 28px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 16px;
          color: #00d4ff;
        ">×</button>
      </div>
      <div id="theme-options">
        ${themesHtml}
      </div>
    `;
    
    container.appendChild(themePanel);
    
    // 绑定事件
    document.getElementById('close-theme-panel').addEventListener('click', () => {
      themePanel.style.display = 'none';
    });
    
    // 主题选择事件
    themePanel.querySelectorAll('.theme-option').forEach(option => {
      option.addEventListener('click', () => {
        const themeName = option.dataset.theme;
        applyTheme(themeName);
      });
      
      option.addEventListener('mouseenter', () => {
        if (option.dataset.theme !== currentTheme) {
          option.style.background = 'rgba(255,255,255,0.08)';
        }
      });
      
      option.addEventListener('mouseleave', () => {
        if (option.dataset.theme !== currentTheme) {
          option.style.background = 'rgba(255,255,255,0.03)';
        }
      });
    });
  }
  
  /**
   * 切换主题面板显示
   */
  function toggleThemePanel() {
    if (!themePanel) {
      createThemePanel();
    }
    
    const isVisible = themePanel.style.display !== 'none';
    themePanel.style.display = isVisible ? 'none' : 'block';
    
    // 隐藏其他面板
    if (!isVisible) {
      if (adjustPanel) adjustPanel.style.display = 'none';
      if (crimeLayerPanel) crimeLayerPanel.style.display = 'none';
      if (simulationPanel3D) simulationPanel3D.style.display = 'none';
    }
  }
  
  /**
   * 应用主题
   */
  function applyTheme(themeName) {
    if (!themes[themeName]) return;
    
    const theme = themes[themeName];
    currentTheme = themeName;
    
    // 更新CSS变量
    document.documentElement.style.setProperty('--theme-primary', theme.primary);
    document.documentElement.style.setProperty('--theme-secondary', theme.secondary);
    document.documentElement.style.setProperty('--theme-background', theme.background);
    document.documentElement.style.setProperty('--theme-accent', theme.accent);
    document.documentElement.style.setProperty('--theme-text', theme.text);
    
    // 更新3D场景中的UI元素
    updateUITheme(theme);
    
    // 更新主题面板选中状态
    if (themePanel) {
      themePanel.querySelectorAll('.theme-option').forEach(option => {
        const isActive = option.dataset.theme === themeName;
        option.style.border = `2px solid ${isActive ? theme.primary : 'transparent'}`;
        option.style.background = isActive ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.03)';
        
        // 更新勾选标记
        const checkMark = option.querySelector('span[style*="margin-left: auto"]');
        if (checkMark) checkMark.remove();
        if (isActive) {
          option.innerHTML += '<span style="margin-left: auto; color: #4CAF50;">✓</span>';
        }
      });
    }
    
    console.log('主题已切换为:', theme.name);
  }
  
  /**
   * 更新UI主题
   */
  function updateUITheme(theme) {
    // 更新工具栏
    const toolbar = document.getElementById('toolbar-3d');
    if (toolbar) {
      toolbar.style.background = `linear-gradient(135deg, ${theme.background} 0%, ${theme.accent} 100%)`;
      toolbar.style.borderColor = `${theme.primary}50`;
      toolbar.style.boxShadow = `0 0 20px ${theme.primary}30`;
      
      // 更新按钮
      toolbar.querySelectorAll('button').forEach(btn => {
        btn.style.borderColor = `${theme.primary}50`;
        btn.style.background = `linear-gradient(135deg, ${theme.primary}20 0%, ${theme.secondary}10 100%)`;
      });
    }
    
    // 更新信息面板
    const infoPanel = document.getElementById('info-panel-3d');
    if (infoPanel) {
      infoPanel.style.background = `linear-gradient(135deg, ${theme.background} 0%, ${theme.accent} 100%)`;
      infoPanel.style.borderColor = `${theme.primary}50`;
    }
    
    // 更新统计面板
    const statsPanel = document.getElementById('stats-panel-3d');
    if (statsPanel) {
      statsPanel.style.background = `linear-gradient(135deg, ${theme.background} 0%, ${theme.accent} 100%)`;
      statsPanel.style.borderColor = `${theme.primary}50`;
    }
    
    // 更新模拟面板
    if (simulationPanel3D) {
      simulationPanel3D.style.background = `linear-gradient(135deg, ${theme.background} 0%, ${theme.accent} 100%)`;
      simulationPanel3D.style.borderColor = `${theme.primary}50`;
    }
    
    // 更新主题面板自身
    if (themePanel) {
      themePanel.style.background = `linear-gradient(135deg, ${theme.background} 0%, ${theme.accent} 100%)`;
      themePanel.style.borderColor = `${theme.primary}50`;
    }
  }
  
  return {
    init,
    addBuildings,
    addRoads,
    addPOIs,
    addAreas,
    addRailways,
    addWaterways,
    addCrimeMarkers,
    addHotspots,
    addPatrolRoutes,
    clearCrimeMarkers,
    clearHotspots,
    clearPatrolRoutes,
    clearCrimeLayers,
    setCrimeLayerVisibility,
    // 车辆管理方法
    addVehicle,
    updateVehicle,
    removeVehicle,
    clearVehicles,
    getVehicleEntity,
    // 3D模拟控制面板方法
    updateSimulationStatus3D,
    updateVehicleList3D,
    destroy,
    resetView
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ThreeJS3DRenderer;
}
