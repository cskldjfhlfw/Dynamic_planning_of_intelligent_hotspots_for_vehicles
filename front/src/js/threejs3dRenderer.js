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
  let MAP_OPACITY = 0.5;              // 底图透明度（默认50%）
  
  // 坐标转换参数
  const METERS_PER_DEG_LAT = 111000;
  const METERS_PER_DEG_LON = 86000;
  const SCENE_SCALE = 0.01;
  
  // 建筑和道路缩放参数（可调整）
  let BUILDING_HEIGHT_SCALE = 0.025;  // 建筑高度缩放（进一步降低）
  let BUILDING_FOOTPRINT_SCALE = 0.5; // 建筑底面缩放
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
    document.getElementById('map-opacity').value = 50;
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
    document.getElementById('map-opacity-input').value = 50;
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
    
    // 添加多层边界发光圈
    const ringColors = [0x00d4ff, 0x00ff88, 0x00d4ff];
    const ringRadii = [0.52, 0.54, 0.56];
    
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
      transparent: false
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
    const mapImagePath = '../GISDATA/map/廊坊高德地图12112229.png';
    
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
   * 获取建筑颜色（科技感配色 - 多样化）
   */
  function getBuildingColor(height, randomSeed) {
    // 科技感配色方案
    const colorSchemes = [
      // 蓝色系
      [0x0a1929, 0x0d47a1, 0x1565c0, 0x1976d2],
      // 青色系
      [0x0a2929, 0x006064, 0x00838f, 0x0097a7],
      // 紫色系
      [0x1a0a29, 0x4a148c, 0x6a1b9a, 0x7b1fa2],
      // 深灰蓝系
      [0x0d1117, 0x161b22, 0x21262d, 0x30363d]
    ];
    
    const schemeIndex = Math.floor(randomSeed * colorSchemes.length);
    const scheme = colorSchemes[schemeIndex];
    
    if (height < 15) return scheme[0];
    if (height < 30) return scheme[1];
    if (height < 50) return scheme[2];
    return scheme[3];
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
    
    // 窗户颜色
    const windowColors = [
      ['#00d4ff', '#00a8cc'],  // 青色
      ['#00ff88', '#00cc6a'],  // 绿色
      ['#ffd700', '#ffaa00'],  // 金色
      ['#ff6b6b', '#ee5a5a'],  // 红色
      ['#a855f7', '#9333ea']   // 紫色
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

  
  /**
   * 鼠标移动事件
   */
  function onMouseMove(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    const allMeshes = [...buildingMeshes, ...roadMeshes, ...poiMeshes, ...areaMeshes, ...railwayMeshes, ...waterwayMeshes];
    const intersects = raycaster.intersectObjects(allMeshes);
    
    // 取消之前的悬停高亮
    if (hoveredObject && hoveredObject !== selectedObject) {
      unhighlightObject(hoveredObject);
    }
    
    if (intersects.length > 0) {
      const obj = intersects[0].object;
      
      if (obj !== hoveredObject && obj !== selectedObject) {
        highlightObject(obj, false);
      }
      hoveredObject = obj;
      
      // 显示tooltip
      const data = obj.userData.data;
      const type = obj.userData.type;
      let tooltipText = '';
      
      if (type === 'building') {
        tooltipText = '🏢 ' + (data.name || '建筑物');
        if (obj.userData.height) {
          tooltipText += ` (${obj.userData.height.toFixed(1)}m)`;
        }
      } else if (type === 'road') {
        tooltipText = '🛣️ ' + (data.name || obj.userData.typeName || '道路');
      } else if (type === 'poi') {
        tooltipText = '📍 ' + (data.name || obj.userData.typeName || 'POI');
      } else if (type === 'area') {
        tooltipText = '🌳 ' + (data.name || obj.userData.typeName || '区域');
      } else if (type === 'railway') {
        tooltipText = '🚂 ' + (data.name || '铁路');
      } else if (type === 'waterway') {
        tooltipText = '💧 ' + (data.name || obj.userData.typeName || '水域');
      }
      
      tooltip.textContent = tooltipText;
      tooltip.style.display = 'block';
      tooltip.style.left = (event.clientX - rect.left + 15) + 'px';
      tooltip.style.top = (event.clientY - rect.top + 15) + 'px';
      
      renderer.domElement.style.cursor = 'pointer';
    } else {
      hoveredObject = null;
      tooltip.style.display = 'none';
      renderer.domElement.style.cursor = 'grab';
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
    const allMeshes = [...buildingMeshes, ...roadMeshes, ...poiMeshes, ...areaMeshes, ...railwayMeshes, ...waterwayMeshes];
    const intersects = raycaster.intersectObjects(allMeshes);
    
    // 取消之前的选中和POI边界
    if (selectedObject) {
      unhighlightObject(selectedObject);
    }
    hidePOIBoundary();
    
    if (intersects.length > 0) {
      const obj = intersects[0].object;
      selectedObject = obj;
      highlightObject(obj, true);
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
   * 高亮对象
   */
  function highlightObject(obj, isSelected) {
    if (!obj || !obj.material) return;
    
    // 保存原始材质
    if (!originalMaterials.has(obj)) {
      originalMaterials.set(obj, obj.material.clone());
    }
    
    if (isSelected) {
      obj.material.color.setHex(0x00ff00); // 选中 - 绿色
      obj.material.opacity = 1;
    } else {
      obj.material.color.setHex(0x00aaff); // 悬停 - 蓝色
      obj.material.opacity = 1;
    }
  }
  
  /**
   * 取消高亮
   */
  function unhighlightObject(obj) {
    if (!obj || !obj.material) return;
    
    const original = originalMaterials.get(obj);
    if (original) {
      obj.material.color.copy(original.color);
      obj.material.opacity = original.opacity;
    } else if (obj.userData.originalColor) {
      obj.material.color.setHex(obj.userData.originalColor);
      obj.material.opacity = 0.9;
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
    
    if (type === 'building') {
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
  
  // POI点数据
  let poiMeshes = [];
  let areaMeshes = [];
  let railwayMeshes = [];
  let waterwayMeshes = [];
  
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
        side: THREE.DoubleSide
      });
      
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = 0.03;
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
          side: THREE.DoubleSide
        });
        
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.y = 0.02;
        mesh.receiveShadow = true;
        mesh.userData = { type: 'waterway', data: waterway, typeName: waterway.type, originalColor: color };
        
        scene.add(mesh);
        waterwayMeshes.push(mesh);
      } else {
        // 线性水域（河流、溪流等）
        const points = waterway.coordinates.map(c => {
          const pos = geoToScene(c[0], c[1]);
          return new THREE.Vector3(pos.x, 0.02, pos.z);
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
  
  return {
    init,
    addBuildings,
    addRoads,
    addPOIs,
    addAreas,
    addRailways,
    addWaterways,
    destroy,
    resetView
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ThreeJS3DRenderer;
}
