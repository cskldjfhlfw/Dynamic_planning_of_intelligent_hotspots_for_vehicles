/**
 * 3D Building Renderer Module
 * Renders buildings as 3D models in Cesium
 */

const Building3DRenderer = (function() {
  
  // 每层楼的默认高度（米）
  const HEIGHT_PER_LEVEL = 3.5;
  
  // 最小和最大高度
  const MIN_HEIGHT = 5;
  const MAX_HEIGHT = 100;
  
  /**
   * 获取建筑高度（米）
   * @param {Building} building - 建筑对象
   * @returns {number} 高度（米）
   */
  function getHeight(building) {
    // 优先使用 height 标签
    if (building.tags.height) {
      const height = parseFloat(building.tags.height);
      if (!isNaN(height) && height > 0) {
        return Math.min(height, MAX_HEIGHT);
      }
    }
    
    // 其次使用 building:levels 标签
    if (building.tags['building:levels']) {
      const levels = parseInt(building.tags['building:levels']);
      if (!isNaN(levels) && levels > 0) {
        return Math.min(levels * HEIGHT_PER_LEVEL, MAX_HEIGHT);
      }
    }
    
    // 如果都没有，随机生成高度
    return getRandomHeight();
  }
  
  /**
   * 生成随机高度
   * @returns {number} 随机高度（米）
   */
  function getRandomHeight() {
    // 生成 5-50 米的随机高度
    return MIN_HEIGHT + Math.random() * (50 - MIN_HEIGHT);
  }
  
  /**
   * 获取建筑颜色
   * @param {Building} building - 建筑对象
   * @returns {Cesium.Color} Cesium颜色对象
   */
  function getColor(building) {
    const height = getHeight(building);
    
    // 根据高度设置颜色梯度
    if (height < 15) {
      // 低层建筑 - 浅黄色
      return Cesium.Color.fromCssColorString('#d4a373');
    } else if (height < 30) {
      // 中层建筑 - 橙色
      return Cesium.Color.fromCssColorString('#e8a76a');
    } else if (height < 50) {
      // 高层建筑 - 深橙色
      return Cesium.Color.fromCssColorString('#d97706');
    } else {
      // 超高层建筑 - 红色
      return Cesium.Color.fromCssColorString('#dc2626');
    }
  }
  
  /**
   * 将建筑多边形坐标转换为Cesium格式
   * @param {Array} coordinates - [lat, lon] 坐标数组
   * @returns {Array} Cesium Cartesian3 坐标数组
   */
  function coordinatesToCartesian3(coordinates) {
    return coordinates.map(coord => {
      return Cesium.Cartesian3.fromDegrees(coord[1], coord[0]);
    });
  }
  
  /**
   * 创建建筑的3D模型（多边形柱体）
   * @param {Building} building - 建筑对象
   * @param {Cesium.Viewer} viewer - Cesium查看器
   * @returns {Cesium.Entity} Cesium实体
   */
  function render(building, viewer) {
    const height = getHeight(building);
    const color = getColor(building);
    
    // 转换坐标
    const positions = coordinatesToCartesian3(building.coordinates);
    
    // 创建多边形柱体
    const entity = viewer.entities.add({
      name: building.name || '未命名建筑',
      polygon: {
        hierarchy: new Cesium.PolygonHierarchy(positions),
        material: color.withAlpha(0.8),
        outline: true,
        outlineColor: Cesium.Color.fromCssColorString('#8b6914'),
        outlineWidth: 2
      },
      properties: {
        height: height,
        buildingId: building.id,
        buildingName: building.name,
        buildingTags: building.tags
      }
    });
    
    // 添加高度信息
    entity.polygon.extrudedHeight = height;
    
    // 添加点击事件处理
    entity.description = createPopupContent(building, height);
    
    return entity;
  }
  
  /**
   * 创建弹窗内容
   * @param {Building} building - 建筑对象
   * @param {number} height - 高度
   * @returns {string} HTML内容
   */
  function createPopupContent(building, height) {
    let content = '<div class="building-3d-popup">';
    content += `<h4>${building.name || '未命名建筑'}</h4>`;
    content += `<p><strong>高度:</strong> ${height.toFixed(1)} 米</p>`;
    
    if (building.tags['building:levels']) {
      content += `<p><strong>层数:</strong> ${building.tags['building:levels']}</p>`;
    }
    
    if (building.tags.building && building.tags.building !== 'yes') {
      content += `<p><strong>类型:</strong> ${building.tags.building}</p>`;
    }
    
    content += `<p><strong>ID:</strong> ${building.id}</p>`;
    content += '</div>';
    
    return content;
  }
  
  /**
   * 批量渲染建筑
   * @param {Building[]} buildings - 建筑数组
   * @param {Cesium.Viewer} viewer - Cesium查看器
   * @returns {Array} 实体数组
   */
  function renderAll(buildings, viewer) {
    return buildings.map(building => render(building, viewer));
  }
  
  /**
   * 设置建筑高亮
   * @param {Cesium.Entity} entity - 实体
   */
  function highlight(entity) {
    if (entity && entity.polygon) {
      entity.polygon.material = entity.polygon.material.color.withAlpha(1.0);
      entity.polygon.outlineWidth = 3;
    }
  }
  
  /**
   * 取消建筑高亮
   * @param {Cesium.Entity} entity - 实体
   */
  function unhighlight(entity) {
    if (entity && entity.polygon) {
      entity.polygon.material = entity.polygon.material.color.withAlpha(0.8);
      entity.polygon.outlineWidth = 2;
    }
  }
  
  // Public API
  return {
    render,
    renderAll,
    getHeight,
    getColor,
    getRandomHeight,
    highlight,
    unhighlight,
    createPopupContent,
    HEIGHT_PER_LEVEL,
    MIN_HEIGHT,
    MAX_HEIGHT
  };
})();

// Export for module systems if available
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Building3DRenderer;
}
