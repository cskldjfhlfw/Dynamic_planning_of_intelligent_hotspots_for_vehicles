/**
 * Cesium Controller Module
 * Manages Cesium 3D viewer instance
 */

const CesiumController = (function() {
  let viewer = null;
  let buildings3d = [];
  let roads3d = [];
  
  /**
   * 初始化Cesium查看器
   * @param {string} containerId - 容器ID
   * @param {Bounds} bounds - 地理边界
   * @returns {Cesium.Viewer} Cesium查看器实例
   */
  function init(containerId, bounds) {
    // 检查Cesium是否已加载
    if (typeof Cesium === 'undefined') {
      console.error('Cesium库未加载');
      throw new Error('Cesium库未加载。请检查网络连接或稍后重试。');
    }
    
    console.log('Cesium version:', Cesium.VERSION);
    console.log('Creating Cesium viewer in container:', containerId);
    
    // 设置Cesium Ion token（使用默认token）
    try {
      Cesium.Ion.defaultAccessToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiI5ZjM2ZjBkYi1lZjk5LTQzMjItODI5Ni1lZjI5YTI5YzA5YjAiLCJpZCI6MTU5NzcsImlhdCI6MTYzMDcwMzI0MH0.hWH4mHJlnHKwXYKKKKKKKKKKKKKKKKKKKKKKKKKKKKK';
    } catch (e) {
      console.warn('设置Cesium token失败:', e);
    }
    
    // 创建查看器
    try {
      viewer = new Cesium.Viewer(containerId, {
        terrainProvider: Cesium.createWorldTerrain(),
        animation: false,
        timeline: false,
        baseLayerPicker: false,
        fullscreenButton: true,
        vrButton: false,
        geocoder: false,
        homeButton: true,
        infoBox: true,
        sceneModePicker: false,
        selectionIndicator: true,
        navigationHelpButton: false,
        navigationInstructionsInitiallyVisible: false
      });
      
      console.log('Cesium viewer created successfully');
    } catch (error) {
      console.error('创建Cesium查看器失败:', error);
      throw new Error('无法创建3D查看器: ' + error.message);
    }
    
    // 设置初始视图
    if (bounds) {
      const center = [
        (bounds.minLat + bounds.maxLat) / 2,
        (bounds.minLon + bounds.maxLon) / 2
      ];
      
      // 计算视图范围
      const latDiff = bounds.maxLat - bounds.minLat;
      const lonDiff = bounds.maxLon - bounds.minLon;
      
      viewer.camera.flyTo({
        destination: Cesium.Cartesian3.fromDegrees(
          center[1],
          center[0],
          Math.max(latDiff, lonDiff) * 8000
        ),
        duration: 2
      });
    }
    
    // 启用深度测试
    viewer.scene.globe.depthTestAgainstTerrain = true;
    
    // 设置背景颜色
    viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#87ceeb');
    
    return viewer;
  }
  
  /**
   * 获取查看器实例
   * @returns {Cesium.Viewer} Cesium查看器
   */
  function getViewer() {
    return viewer;
  }
  
  /**
   * 添加建筑3D模型
   * @param {Building[]} buildings - 建筑数组
   */
  function addBuildings(buildings) {
    if (!viewer) return;
    
    buildings3d = Building3DRenderer.renderAll(buildings, viewer);
    
    // 添加点击事件
    setupClickHandler();
  }
  
  /**
   * 设置点击事件处理
   */
  function setupClickHandler() {
    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    
    handler.setInputAction(function onLeftClick(movement) {
      const pickedObject = viewer.scene.pick(movement.position);
      
      if (Cesium.defined(pickedObject) && pickedObject.id) {
        const entity = pickedObject.id;
        
        // 高亮建筑
        Building3DRenderer.highlight(entity);
        
        // 显示信息框
        if (entity.description) {
          viewer.selectedEntity = entity;
        }
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
    
    handler.setInputAction(function onLeftUp(movement) {
      const pickedObject = viewer.scene.pick(movement.position);
      
      if (!Cesium.defined(pickedObject) || !pickedObject.id) {
        // 取消高亮所有建筑
        buildings3d.forEach(entity => {
          Building3DRenderer.unhighlight(entity);
        });
        viewer.selectedEntity = undefined;
      }
    }, Cesium.ScreenSpaceEventType.LEFT_UP);
  }
  
  /**
   * 添加道路3D模型
   * @param {Road[]} roads - 道路数组
   */
  function addRoads(roads) {
    if (!viewer) return;
    
    console.log('CesiumController: 添加', roads.length, '条道路');
    
    // 道路样式配置
    const roadStyles = {
      motorway: { color: '#d32f2f', width: 8 },
      motorway_link: { color: '#d32f2f', width: 6 },
      trunk: { color: '#f57c00', width: 7 },
      trunk_link: { color: '#f57c00', width: 5 },
      primary: { color: '#fbc02d', width: 6 },
      primary_link: { color: '#fbc02d', width: 5 },
      secondary: { color: '#fdd835', width: 5 },
      secondary_link: { color: '#fdd835', width: 4 },
      tertiary: { color: '#ffeb3b', width: 5 },
      tertiary_link: { color: '#ffeb3b', width: 4 },
      residential: { color: '#9e9e9e', width: 4 },
      living_street: { color: '#bdbdbd', width: 4 },
      service: { color: '#9e9e9e', width: 3 },
      unclassified: { color: '#9e9e9e', width: 4 },
      footway: { color: '#e91e63', width: 2 },
      cycleway: { color: '#2196f3', width: 2 },
      path: { color: '#795548', width: 2 },
      default: { color: '#757575', width: 4 }
    };
    
    roads.forEach(road => {
      if (!road.coordinates || road.coordinates.length < 2) return;
      
      const style = roadStyles[road.type] || roadStyles.default;
      
      // 将坐标转换为Cesium格式 [lon, lat, height, lon, lat, height, ...]
      const positions = [];
      road.coordinates.forEach(coord => {
        positions.push(coord[1]); // lon
        positions.push(coord[0]); // lat
        positions.push(5); // 道路高度5米，确保在地面上方
      });
      
      try {
        const entity = viewer.entities.add({
          name: road.name || '道路',
          polyline: {
            positions: Cesium.Cartesian3.fromDegreesArrayHeights(positions),
            width: style.width,
            material: Cesium.Color.fromCssColorString(style.color),
            clampToGround: false // 不贴地，使用固定高度
          },
          description: createRoadDescription(road)
        });
        
        roads3d.push(entity);
      } catch (e) {
        console.warn('添加道路失败:', road.id, e);
      }
    });
    
    console.log('CesiumController: 成功添加', roads3d.length, '条道路');
  }
  
  /**
   * 创建道路描述HTML
   * @param {Road} road - 道路对象
   * @returns {string} HTML描述
   */
  function createRoadDescription(road) {
    const typeNames = {
      motorway: '高速公路', trunk: '国道', primary: '省道',
      secondary: '县道', tertiary: '乡道', residential: '居民区道路',
      living_street: '生活街道', service: '服务道路',
      unclassified: '未分类道路', footway: '人行道',
      cycleway: '自行车道', path: '小路'
    };
    
    let html = '<table class="cesium-infoBox-defaultTable">';
    html += `<tr><th>名称</th><td>${road.name || '未命名道路'}</td></tr>`;
    html += `<tr><th>类型</th><td>${typeNames[road.type] || road.type}</td></tr>`;
    html += `<tr><th>ID</th><td>${road.id}</td></tr>`;
    
    if (road.tags.lanes) {
      html += `<tr><th>车道数</th><td>${road.tags.lanes}</td></tr>`;
    }
    if (road.tags.maxspeed) {
      html += `<tr><th>限速</th><td>${road.tags.maxspeed}</td></tr>`;
    }
    
    html += '</table>';
    return html;
  }
  
  /**
   * 清除所有建筑
   */
  function clearBuildings() {
    if (!viewer) return;
    
    buildings3d.forEach(entity => {
      viewer.entities.remove(entity);
    });
    buildings3d = [];
  }
  
  /**
   * 清除所有道路
   */
  function clearRoads() {
    if (!viewer) return;
    
    roads3d.forEach(entity => {
      viewer.entities.remove(entity);
    });
    roads3d = [];
  }
  
  /**
   * 飞向指定位置
   * @param {[number, number]} center - [lat, lon]
   * @param {number} height - 高度（米）
   */
  function flyTo(center, height = 1000) {
    if (!viewer) return;
    
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(center[1], center[0], height),
      duration: 1.5
    });
  }
  
  /**
   * 重置视图
   * @param {Bounds} bounds - 地理边界
   */
  function resetView(bounds) {
    if (!viewer || !bounds) return;
    
    const center = [
      (bounds.minLat + bounds.maxLat) / 2,
      (bounds.minLon + bounds.maxLon) / 2
    ];
    
    const latDiff = bounds.maxLat - bounds.minLat;
    const lonDiff = bounds.maxLon - bounds.minLon;
    
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        center[1],
        center[0],
        Math.max(latDiff, lonDiff) * 8000
      ),
      duration: 1.5
    });
  }
  
  /**
   * 销毁查看器
   */
  function destroy() {
    if (viewer) {
      viewer.destroy();
      viewer = null;
      buildings3d = [];
    }
  }
  
  // Public API
  return {
    init,
    getViewer,
    addBuildings,
    addRoads,
    clearBuildings,
    clearRoads,
    flyTo,
    resetView,
    destroy
  };
})();

// Export for module systems if available
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CesiumController;
}
