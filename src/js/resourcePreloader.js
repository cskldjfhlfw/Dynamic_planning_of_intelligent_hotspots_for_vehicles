/**
 * Resource Preloader Module
 * 在应用启动时预加载图片、3D模型等资源，提升页面切换性能
 */

const ResourcePreloader = (function() {
  // 预加载状态
  let isPreloaded = false;
  let preloadProgress = 0;
  let totalResources = 0;
  let loadedResources = 0;
  
  // 缓存的资源
  const imageCache = new Map();
  const modelCache = new Map();
  
  // 需要预加载的图片资源
  const imagesToPreload = [
    'GISDATA/map/廊坊高德地图12112229.tif'
  ];
  
  // 需要预加载的3D模型资源
  const modelsToPreload = [
    'src/models/patrol_car.glb'
  ];
  
  // 需要预加载的外部脚本（CDN资源）
  const scriptsToPreload = [
    'https://unpkg.com/three@0.128.0/build/three.min.js',
    'https://unpkg.com/three@0.128.0/examples/js/controls/OrbitControls.js',
    'https://unpkg.com/three@0.128.0/examples/js/loaders/GLTFLoader.js'
  ];
  
  /**
   * 预加载单个图片
   */
  function preloadImage(url) {
    return new Promise((resolve, reject) => {
      if (imageCache.has(url)) {
        resolve(imageCache.get(url));
        return;
      }
      
      const img = new Image();
      img.onload = () => {
        imageCache.set(url, img);
        loadedResources++;
        updateProgress();
        console.log(`✅ 图片预加载完成: ${url}`);
        resolve(img);
      };
      img.onerror = () => {
        console.warn(`⚠️ 图片预加载失败: ${url}`);
        loadedResources++;
        updateProgress();
        resolve(null); // 不阻塞其他资源加载
      };
      img.src = url;
    });
  }
  
  /**
   * 预加载GLB模型（使用fetch预取）
   */
  function preloadModel(url) {
    return new Promise((resolve, reject) => {
      if (modelCache.has(url)) {
        resolve(modelCache.get(url));
        return;
      }
      
      fetch(url)
        .then(response => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.arrayBuffer();
        })
        .then(buffer => {
          modelCache.set(url, buffer);
          loadedResources++;
          updateProgress();
          console.log(`✅ 模型预加载完成: ${url} (${(buffer.byteLength / 1024 / 1024).toFixed(2)} MB)`);
          resolve(buffer);
        })
        .catch(err => {
          console.warn(`⚠️ 模型预加载失败: ${url}`, err.message);
          loadedResources++;
          updateProgress();
          resolve(null);
        });
    });
  }
  
  /**
   * 预加载外部脚本（利用浏览器缓存）
   */
  function preloadScript(url) {
    return new Promise((resolve) => {
      // 使用link preload提示浏览器预取
      const link = document.createElement('link');
      link.rel = 'preload';
      link.as = 'script';
      link.href = url;
      link.onload = () => {
        loadedResources++;
        updateProgress();
        resolve();
      };
      link.onerror = () => {
        loadedResources++;
        updateProgress();
        resolve();
      };
      document.head.appendChild(link);
      
      // 设置超时，防止阻塞
      setTimeout(resolve, 3000);
    });
  }
  
  /**
   * 更新预加载进度
   */
  function updateProgress() {
    preloadProgress = totalResources > 0 ? (loadedResources / totalResources) * 100 : 100;
    
    // 触发进度更新事件
    window.dispatchEvent(new CustomEvent('preloadProgress', {
      detail: {
        progress: preloadProgress,
        loaded: loadedResources,
        total: totalResources
      }
    }));
  }
  
  /**
   * 预加载OSM数据文件
   */
  function preloadOSMData() {
    return new Promise((resolve) => {
      const osmPath = 'GISDATA/OSM/langfang_osm.xml';
      
      fetch(osmPath)
        .then(response => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.text();
        })
        .then(text => {
          // 存储到全局缓存
          window._preloadedOSMData = text;
          loadedResources++;
          updateProgress();
          console.log(`✅ OSM数据预加载完成: ${(text.length / 1024 / 1024).toFixed(2)} MB`);
          resolve(text);
        })
        .catch(err => {
          console.warn(`⚠️ OSM数据预加载失败:`, err.message);
          loadedResources++;
          updateProgress();
          resolve(null);
        });
    });
  }
  
  /**
   * 预加载地图瓦片纹理
   */
  function preloadMapTexture() {
    return new Promise((resolve) => {
      const texturePath = 'GISDATA/map/廊坊高德地图12112229.tif';
      
      // TIF文件较大，使用fetch预取到浏览器缓存
      fetch(texturePath)
        .then(response => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.blob();
        })
        .then(blob => {
          // 创建Object URL供后续使用
          const objectUrl = URL.createObjectURL(blob);
          window._preloadedMapTexture = objectUrl;
          loadedResources++;
          updateProgress();
          console.log(`✅ 地图纹理预加载完成: ${(blob.size / 1024 / 1024).toFixed(2)} MB`);
          resolve(objectUrl);
        })
        .catch(err => {
          console.warn(`⚠️ 地图纹理预加载失败:`, err.message);
          loadedResources++;
          updateProgress();
          resolve(null);
        });
    });
  }
  
  /**
   * 开始预加载所有资源
   */
  async function preloadAll() {
    if (isPreloaded) {
      console.log('资源已预加载，跳过');
      return;
    }
    
    console.log('🚀 开始预加载资源...');
    const startTime = performance.now();
    
    // 计算总资源数
    totalResources = modelsToPreload.length + 2; // 模型 + OSM数据 + 地图纹理
    loadedResources = 0;
    
    // 并行预加载所有资源
    const promises = [
      // 预加载3D模型
      ...modelsToPreload.map(url => preloadModel(url)),
      // 预加载OSM数据
      preloadOSMData(),
      // 预加载地图纹理
      preloadMapTexture()
    ];
    
    await Promise.all(promises);
    
    isPreloaded = true;
    const duration = ((performance.now() - startTime) / 1000).toFixed(2);
    console.log(`✅ 资源预加载完成，耗时 ${duration} 秒`);
    
    // 触发预加载完成事件
    window.dispatchEvent(new CustomEvent('preloadComplete', {
      detail: { duration }
    }));
  }
  
  /**
   * 获取预加载的模型数据
   */
  function getPreloadedModel(url) {
    return modelCache.get(url);
  }
  
  /**
   * 获取预加载状态
   */
  function getStatus() {
    return {
      isPreloaded,
      progress: preloadProgress,
      loaded: loadedResources,
      total: totalResources
    };
  }
  
  // 公开API
  return {
    preloadAll,
    getPreloadedModel,
    getStatus,
    imageCache,
    modelCache
  };
})();

// 页面加载后立即开始预加载
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    // 延迟100ms开始预加载，让关键资源先加载
    setTimeout(() => ResourcePreloader.preloadAll(), 100);
  });
} else {
  setTimeout(() => ResourcePreloader.preloadAll(), 100);
}
