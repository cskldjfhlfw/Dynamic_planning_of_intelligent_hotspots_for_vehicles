/**
 * Simple 3D Renderer Module (Fallback)
 * 使用Canvas 3D作为Cesium的备用方案
 */

const Simple3DRenderer = (function() {
  let canvas = null;
  let ctx = null;
  let buildings = [];
  let roads = [];
  let camera = {
    x: 0,
    y: 0,
    z: 50,
    rotX: 0.5,
    rotY: 0.5
  };
  
  /**
   * 初始化3D渲染器
   * @param {string} containerId - 容器ID
   * @param {Bounds} bounds - 地理边界
   */
  function init(containerId, bounds) {
    console.log('初始化Simple3D渲染器...');
    
    const container = document.getElementById(containerId);
    if (!container) {
      throw new Error('容器不存在: ' + containerId);
    }
    
    // 创建canvas
    canvas = document.createElement('canvas');
    canvas.width = container.clientWidth;
    canvas.height = container.clientHeight;
    canvas.style.display = 'block';
    canvas.style.background = '#87ceeb';
    
    container.innerHTML = '';
    container.appendChild(canvas);
    
    ctx = canvas.getContext('2d');
    
    // 设置初始相机位置
    if (bounds) {
      const centerLat = (bounds.minLat + bounds.maxLat) / 2;
      const centerLon = (bounds.minLon + bounds.maxLon) / 2;
      camera.x = centerLon;
      camera.y = centerLat;
    }
    
    // 添加事件监听
    setupEventListeners();
    
    // 开始渲染循环
    animate();
    
    console.log('Simple3D渲染器初始化完成');
  }
  
  /**
   * 获取建筑高度
   * @param {Building} building - 建筑对象
   * @returns {number} 高度（米）
   */
  function getBuildingHeight(building) {
    // 优先使用 height 标签
    if (building.tags && building.tags.height) {
      const height = parseFloat(building.tags.height);
      if (!isNaN(height) && height > 0) {
        return Math.min(height, 100);
      }
    }
    
    // 其次使用 building:levels 标签
    if (building.tags && building.tags['building:levels']) {
      const levels = parseInt(building.tags['building:levels']);
      if (!isNaN(levels) && levels > 0) {
        return Math.min(levels * 3.5, 100);
      }
    }
    
    // 随机高度 5-50米
    return 5 + Math.random() * 45;
  }
  
  /**
   * 获取建筑颜色
   * @param {Building} building - 建筑对象
   * @returns {string} CSS颜色字符串
   */
  function getBuildingColor(building) {
    const height = getBuildingHeight(building);
    
    if (height < 15) {
      return '#d4a373'; // 低层 - 浅黄色
    } else if (height < 30) {
      return '#e8a76a'; // 中层 - 橙色
    } else if (height < 50) {
      return '#d97706'; // 高层 - 深橙色
    } else {
      return '#dc2626'; // 超高层 - 红色
    }
  }
  
  /**
   * 添加建筑
   * @param {Building[]} buildingList - 建筑列表
   */
  function addBuildings(buildingList) {
    console.log('Simple3D: 添加', buildingList.length, '个建筑到3D视图');
    buildings = buildingList.map(b => ({
      ...b,
      height: getBuildingHeight(b),
      color: getBuildingColor(b)
    }));
    console.log('Simple3D: 建筑数据已准备');
  }
  
  /**
   * 道路样式配置（内置，避免依赖外部模块）
   */
  const roadStyles = {
    motorway: { color: '#d32f2f', weight: 6 },
    motorway_link: { color: '#d32f2f', weight: 5 },
    trunk: { color: '#f57c00', weight: 5 },
    trunk_link: { color: '#f57c00', weight: 4 },
    primary: { color: '#fbc02d', weight: 5 },
    primary_link: { color: '#fbc02d', weight: 4 },
    secondary: { color: '#fdd835', weight: 4 },
    secondary_link: { color: '#fdd835', weight: 3 },
    tertiary: { color: '#ffeb3b', weight: 4 },
    tertiary_link: { color: '#ffeb3b', weight: 3 },
    residential: { color: '#9e9e9e', weight: 3 },
    living_street: { color: '#bdbdbd', weight: 3 },
    service: { color: '#9e9e9e', weight: 2 },
    unclassified: { color: '#9e9e9e', weight: 3 },
    footway: { color: '#e91e63', weight: 2 },
    cycleway: { color: '#2196f3', weight: 2 },
    path: { color: '#795548', weight: 2 },
    default: { color: '#757575', weight: 3 }
  };
  
  /**
   * 获取道路样式
   * @param {Road} road - 道路对象
   * @returns {Object} 样式对象
   */
  function getRoadStyle(road) {
    return roadStyles[road.type] || roadStyles.default;
  }
  
  /**
   * 添加道路
   * @param {Road[]} roadList - 道路列表
   */
  function addRoads(roadList) {
    console.log('Simple3D: 添加', roadList.length, '条道路到3D视图');
    roads = roadList.map(r => ({
      ...r,
      height: 5, // 道路高度固定为5米
      style: getRoadStyle(r)
    }));
    console.log('Simple3D: 道路数据已准备，样式示例:', roads.length > 0 ? roads[0].style : 'N/A');
  }
  
  /**
   * 设置事件监听
   */
  function setupEventListeners() {
    if (!canvas) return;
    
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;
    
    // 左键拖动：旋转视图
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) { // 左键
        isDragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.style.cursor = 'grabbing';
      }
    });
    
    canvas.addEventListener('mousemove', (e) => {
      if (isDragging) {
        const deltaX = e.clientX - lastX;
        const deltaY = e.clientY - lastY;
        
        camera.rotY += deltaX * 0.01;
        camera.rotX += deltaY * 0.01;
        
        // 限制旋转角度
        camera.rotX = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, camera.rotX));
        
        lastX = e.clientX;
        lastY = e.clientY;
      }
    });
    
    canvas.addEventListener('mouseup', () => {
      isDragging = false;
      canvas.style.cursor = 'grab';
    });
    
    canvas.addEventListener('mouseleave', () => {
      isDragging = false;
      canvas.style.cursor = 'grab';
    });
    
    // 滚轮：缩放
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      camera.z += e.deltaY * 0.1;
      camera.z = Math.max(10, Math.min(200, camera.z));
    });
    
    // 右键拖动：平移
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });
    
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 2) { // 右键
        isDragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.style.cursor = 'move';
      }
    });
    
    canvas.addEventListener('mousemove', (e) => {
      if (isDragging && e.buttons === 2) { // 右键按住
        const deltaX = e.clientX - lastX;
        const deltaY = e.clientY - lastY;
        
        camera.x -= deltaX * 0.0001;
        camera.y -= deltaY * 0.0001;
        
        lastX = e.clientX;
        lastY = e.clientY;
      }
    });
    
    // 初始光标样式
    canvas.style.cursor = 'grab';
  }
  
  /**
   * 动画循环
   */
  function animate() {
    if (!canvas || !ctx) return;
    
    // 清空画布 - 灰白色背景
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // 绘制道路（先绘制，在下层）
    drawRoads();
    
    // 绘制建筑
    drawBuildings();
    
    // 绘制信息
    drawInfo();
    
    requestAnimationFrame(animate);
  }
  
  /**
   * 绘制道路
   */
  function drawRoads() {
    if (!ctx) return;
    
    roads.forEach(road => {
      drawRoad(road);
    });
  }
  
  /**
   * 绘制单条道路
   * @param {Object} road - 道路对象
   */
  function drawRoad(road) {
    if (!ctx || !road.coordinates || road.coordinates.length < 2) return;
    
    const scale = 5000;
    
    // 转换坐标 - 注意Y轴需要反转（屏幕坐标系Y向下，地理坐标系纬度向上）
    const screenCoords = road.coordinates.map(coord => {
      const x = (coord[1] - camera.x) * scale;
      const y = -(coord[0] - camera.y) * scale; // Y轴反转
      
      const screenX = canvas.width / 2 + x * Math.cos(camera.rotY);
      const screenY = canvas.height / 2 + y * Math.cos(camera.rotX);
      
      return { x: screenX, y: screenY };
    });
    
    // 检查是否在可视范围内
    const inView = screenCoords.some(c => 
      c.x >= -100 && c.x <= canvas.width + 100 && 
      c.y >= -100 && c.y <= canvas.height + 100
    );
    if (!inView) return;
    
    // 绘制道路
    ctx.strokeStyle = road.style.color;
    ctx.lineWidth = road.style.weight * (100 / camera.z); // 根据缩放调整线宽
    ctx.globalAlpha = 0.9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    
    ctx.beginPath();
    ctx.moveTo(screenCoords[0].x, screenCoords[0].y);
    for (let i = 1; i < screenCoords.length; i++) {
      ctx.lineTo(screenCoords[i].x, screenCoords[i].y);
    }
    ctx.stroke();
    
    ctx.globalAlpha = 1;
  }
  
  /**
   * 绘制建筑
   */
  function drawBuildings() {
    if (!ctx) return;
    
    // 按距离排序（远的先绘制）
    const sortedBuildings = buildings.slice().sort((a, b) => {
      const distA = Math.hypot(a.coordinates[0][0] - camera.y, a.coordinates[0][1] - camera.x);
      const distB = Math.hypot(b.coordinates[0][0] - camera.y, b.coordinates[0][1] - camera.x);
      return distB - distA;
    });
    
    sortedBuildings.forEach(building => {
      drawBuilding(building);
    });
  }
  
  /**
   * 绘制单个建筑
   * @param {Object} building - 建筑对象
   */
  function drawBuilding(building) {
    if (!ctx || !building.coordinates || building.coordinates.length < 3) return;
    
    const height = building.height || 20;
    const scale = 5000; // 缩放因子
    
    // 转换坐标 - Y轴反转
    const screenCoords = building.coordinates.map(coord => {
      const x = (coord[1] - camera.x) * scale;
      const y = -(coord[0] - camera.y) * scale; // Y轴反转
      
      // 简单的3D投影 - 高度产生偏移效果
      const z = height / 50;
      const screenX = canvas.width / 2 + x * Math.cos(camera.rotY) - z;
      const screenY = canvas.height / 2 + y * Math.cos(camera.rotX) - z;
      
      return { x: screenX, y: screenY };
    });
    
    // 检查是否在可视范围内
    const inView = screenCoords.some(c => 
      c.x >= -50 && c.x <= canvas.width + 50 && 
      c.y >= -50 && c.y <= canvas.height + 50
    );
    if (!inView) return;
    
    // 获取建筑颜色
    let fillColor = '#d4a373';
    if (building.color) {
      if (typeof building.color === 'string') {
        fillColor = building.color;
      } else if (building.color.toCssColorString) {
        fillColor = building.color.toCssColorString();
      }
    }
    
    // 绘制建筑底面
    ctx.fillStyle = fillColor;
    ctx.globalAlpha = 0.7;
    
    ctx.beginPath();
    ctx.moveTo(screenCoords[0].x, screenCoords[0].y);
    for (let i = 1; i < screenCoords.length; i++) {
      ctx.lineTo(screenCoords[i].x, screenCoords[i].y);
    }
    ctx.closePath();
    ctx.fill();
    
    // 绘制边框
    ctx.strokeStyle = '#8b6914';
    ctx.lineWidth = 1;
    ctx.stroke();
    
    ctx.globalAlpha = 1;
  }
  
  /**
   * 绘制信息
   */
  function drawInfo() {
    if (!ctx) return;
    
    // 绘制半透明背景
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(10, 10, 280, 100);
    
    // 绘制文字
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px Arial';
    ctx.fillText('3D地图信息', 20, 30);
    
    ctx.font = '12px Arial';
    ctx.fillText('建筑数: ' + buildings.length, 20, 50);
    ctx.fillText('道路数: ' + roads.length, 20, 65);
    
    ctx.font = '11px Arial';
    ctx.fillStyle = '#ffeb3b';
    ctx.fillText('左键拖动: 旋转视图', 20, 85);
    ctx.fillText('右键拖动: 平移视图', 20, 100);
    ctx.fillText('滚轮: 缩放', 20, 115);
  }
  
  /**
   * 销毁渲染器
   */
  function destroy() {
    if (canvas && canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
    canvas = null;
    ctx = null;
    buildings = [];
    roads = [];
  }
  
  // Public API
  return {
    init,
    addBuildings,
    addRoads,
    destroy
  };
})();

// Export for module systems if available
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Simple3DRenderer;
}
