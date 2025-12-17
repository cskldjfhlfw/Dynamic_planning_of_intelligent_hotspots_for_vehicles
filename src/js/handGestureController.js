/**
 * Hand Gesture Controller Module
 * 使用摄像头和MediaPipe Hands实现手势控制3D地图
 * 
 * 功能：
 * - 抓握拖拽：握拳移动控制地图平移
 * - 张开手掌：停止控制
 * - 双手缩放：两手距离控制缩放
 */

const HandGestureController = (function() {
  // 状态
  let isEnabled = false;
  let isInitialized = false;
  let videoElement = null;
  let canvasElement = null;
  let canvasCtx = null;
  let hands = null;
  let camera = null;
  let animationId = null;
  
  // 控制目标
  let targetControls = null;  // OrbitControls
  let targetCamera = null;    // THREE.Camera
  
  // 手势状态
  let lastHandPosition = null;
  let isGrabbing = false;
  let lastTwoHandsDistance = null;
  
  // 配置
  const config = {
    sensitivity: 2.0,        // 移动灵敏度
    zoomSensitivity: 1.5,    // 缩放灵敏度（增大）
    grabThreshold: 0.35,     // 握拳阈值（降低，更容易触发）
    smoothing: 0.5,          // 平滑系数
    showVideo: true,         // 是否显示视频预览
    showLandmarks: true,     // 是否显示手部关键点
    zoomBaseDistance: 0.3,   // 双手缩放基准距离
    continuousZoom: true     // 持续缩放模式
  };
  
  // UI元素
  let containerElement = null;
  let statusElement = null;
  let previewContainer = null;
  
  /**
   * 初始化手势控制器
   */
  async function init(orbitControls, threeCamera, container) {
    if (isInitialized) {
      console.log('手势控制器已初始化');
      return true;
    }
    
    targetControls = orbitControls;
    targetCamera = threeCamera;
    containerElement = container;
    
    try {
      // 创建视频和画布元素
      createVideoElements();
      
      // 加载MediaPipe Hands
      await loadMediaPipeHands();
      
      isInitialized = true;
      console.log('手势控制器初始化成功');
      return true;
    } catch (error) {
      console.error('手势控制器初始化失败:', error);
      return false;
    }
  }
  
  /**
   * 创建视频和画布元素
   */
  function createVideoElements() {
    // 创建预览容器
    previewContainer = document.createElement('div');
    previewContainer.id = 'gesture-preview-container';
    previewContainer.style.cssText = `
      position: absolute;
      bottom: 100px;
      right: 20px;
      width: 240px;
      height: 180px;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 0 30px rgba(0, 212, 255, 0.3);
      border: 2px solid rgba(0, 212, 255, 0.5);
      background: rgba(10, 22, 40, 0.9);
      z-index: 1002;
      display: none;
    `;

    // 创建视频元素
    videoElement = document.createElement('video');
    videoElement.id = 'gesture-video';
    videoElement.style.cssText = `
      width: 100%;
      height: 100%;
      object-fit: cover;
      transform: scaleX(-1);
    `;
    videoElement.autoplay = true;
    videoElement.playsInline = true;
    
    // 创建画布（用于绘制手部关键点）
    canvasElement = document.createElement('canvas');
    canvasElement.id = 'gesture-canvas';
    canvasElement.width = 240;
    canvasElement.height = 180;
    canvasElement.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      transform: scaleX(-1);
    `;
    canvasCtx = canvasElement.getContext('2d');
    
    // 创建状态指示器
    statusElement = document.createElement('div');
    statusElement.id = 'gesture-status';
    statusElement.style.cssText = `
      position: absolute;
      bottom: 8px;
      left: 8px;
      right: 8px;
      padding: 6px 10px;
      background: rgba(0, 0, 0, 0.7);
      border-radius: 6px;
      font-size: 11px;
      color: #00d4ff;
      text-align: center;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `;
    statusElement.textContent = '等待检测手势...';
    
    // 创建关闭按钮
    const closeBtn = document.createElement('button');
    closeBtn.innerHTML = '×';
    closeBtn.style.cssText = `
      position: absolute;
      top: 8px;
      right: 8px;
      width: 24px;
      height: 24px;
      border: 1px solid rgba(0, 212, 255, 0.5);
      background: rgba(0, 0, 0, 0.5);
      border-radius: 50%;
      color: #00d4ff;
      font-size: 16px;
      cursor: pointer;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: center;
    `;
    closeBtn.addEventListener('click', disable);
    
    // 创建标题
    const title = document.createElement('div');
    title.style.cssText = `
      position: absolute;
      top: 8px;
      left: 8px;
      padding: 4px 8px;
      background: rgba(0, 0, 0, 0.7);
      border-radius: 4px;
      font-size: 10px;
      color: #00d4ff;
      text-transform: uppercase;
      letter-spacing: 1px;
    `;
    title.textContent = '✋ 手势控制';
    
    previewContainer.appendChild(videoElement);
    previewContainer.appendChild(canvasElement);
    previewContainer.appendChild(statusElement);
    previewContainer.appendChild(closeBtn);
    previewContainer.appendChild(title);
    
    if (containerElement) {
      containerElement.appendChild(previewContainer);
    }
  }
  
  /**
   * 加载MediaPipe Hands
   * 使用 MediaPipe Hands 模型进行手部检测
   * 模型可检测21个手部关键点，支持最多2只手同时检测
   */
  async function loadMediaPipeHands() {
    // 如果已经有 hands 实例，先清理
    if (hands) {
      try {
        hands.close();
      } catch (e) {
        // 忽略关闭错误
      }
      hands = null;
    }
    
    // 使用稳定的旧版本，避免 WASM 兼容性问题
    const HANDS_VERSION = '0.4.1646424915';
    const CAMERA_VERSION = '0.3.1640029074';
    const DRAWING_VERSION = '0.3.1620248257';
    
    // 检查是否已加载MediaPipe
    if (typeof window.Hands === 'undefined') {
      // 动态加载MediaPipe脚本
      await loadScript(`https://cdn.jsdelivr.net/npm/@mediapipe/hands@${HANDS_VERSION}/hands.js`);
      await loadScript(`https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils@${CAMERA_VERSION}/camera_utils.js`);
      await loadScript(`https://cdn.jsdelivr.net/npm/@mediapipe/drawing_utils@${DRAWING_VERSION}/drawing_utils.js`);
      
      // 等待脚本完全加载
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    
    // 初始化Hands
    hands = new window.Hands({
      locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands@${HANDS_VERSION}/${file}`;
      }
    });
    
    hands.setOptions({
      maxNumHands: 2,
      modelComplexity: 1,           // 0=轻量, 1=完整
      minDetectionConfidence: 0.7,  // 检测置信度阈值
      minTrackingConfidence: 0.5    // 跟踪置信度阈值
    });
    
    hands.onResults(onHandsResults);
    
    console.log('MediaPipe Hands 模型加载完成');
  }
  
  /**
   * 动态加载脚本
   */
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.crossOrigin = 'anonymous';
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }
  
  /**
   * 启用手势控制
   */
  async function enable() {
    if (!isInitialized) {
      console.error('手势控制器未初始化');
      return false;
    }
    
    if (isEnabled) {
      console.log('手势控制已启用');
      return true;
    }
    
    try {
      // 请求摄像头权限
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: 640,
          height: 480,
          facingMode: 'user'
        }
      });
      
      videoElement.srcObject = stream;
      await videoElement.play();
      
      // 显示预览
      previewContainer.style.display = 'block';
      
      // 开始检测
      startDetection();
      
      isEnabled = true;
      updateStatus('手势控制已启用', '#4CAF50');
      console.log('手势控制已启用');
      return true;
    } catch (error) {
      console.error('启用手势控制失败:', error);
      updateStatus('摄像头访问失败', '#F44336');
      return false;
    }
  }
  
  /**
   * 禁用手势控制
   */
  function disable() {
    if (!isEnabled) return;
    
    // 停止检测
    stopDetection();
    
    // 停止摄像头
    if (videoElement && videoElement.srcObject) {
      videoElement.srcObject.getTracks().forEach(track => track.stop());
      videoElement.srcObject = null;
    }
    
    // 隐藏预览
    if (previewContainer) {
      previewContainer.style.display = 'none';
    }
    
    // 重置状态
    isEnabled = false;
    isGrabbing = false;
    lastHandPosition = null;
    lastTwoHandsDistance = null;
    
    console.log('手势控制已禁用');
  }

  /**
   * 开始手势检测
   */
  function startDetection() {
    if (camera) return;
    
    // 使用 requestAnimationFrame 替代 Camera 工具类，避免 WASM 冲突
    let isProcessing = false;
    
    const processFrame = async () => {
      if (!isEnabled) {
        animationId = null;
        return;
      }
      
      if (hands && !isProcessing && videoElement.readyState >= 2) {
        isProcessing = true;
        try {
          await hands.send({ image: videoElement });
        } catch (err) {
          // 如果是 WASM 模块错误，尝试重新初始化
          if (err.message && err.message.includes('Aborted')) {
            console.warn('MediaPipe WASM 错误，尝试重新初始化...');
            updateStatus('重新初始化中...', '#FF9800');
            // 不要在这里重新初始化，只是跳过这一帧
          }
        } finally {
          isProcessing = false;
        }
      }
      
      animationId = requestAnimationFrame(processFrame);
    };
    
    // 开始处理循环
    animationId = requestAnimationFrame(processFrame);
    
    // 创建一个假的 camera 对象用于 stop
    camera = {
      stop: () => {
        if (animationId) {
          cancelAnimationFrame(animationId);
          animationId = null;
        }
      }
    };
  }
  
  /**
   * 停止手势检测
   */
  function stopDetection() {
    if (camera) {
      camera.stop();
      camera = null;
    }
  }
  
  /**
   * 处理手势检测结果
   */
  function onHandsResults(results) {
    if (!canvasCtx || !isEnabled) return;
    
    // 清除画布
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
      // 绘制手部关键点
      if (config.showLandmarks) {
        drawHandLandmarks(results);
      }
      
      // 处理手势
      processGestures(results);
    } else {
      // 没有检测到手
      if (isGrabbing) {
        isGrabbing = false;
        updateStatus('松开 - 等待手势', '#00d4ff');
      }
      lastHandPosition = null;
      lastTwoHandsDistance = null;
    }
  }
  
  /**
   * 绘制手部关键点
   */
  function drawHandLandmarks(results) {
    for (const landmarks of results.multiHandLandmarks) {
      // 绘制连接线 - 使用 window 引用
      if (typeof window.drawConnectors === 'function' && typeof window.HAND_CONNECTIONS !== 'undefined') {
        window.drawConnectors(canvasCtx, landmarks, window.HAND_CONNECTIONS, {
          color: 'rgba(0, 212, 255, 0.6)',
          lineWidth: 2
        });
      }
      
      // 绘制关键点 - 使用 window 引用
      if (typeof window.drawLandmarks === 'function') {
        window.drawLandmarks(canvasCtx, landmarks, {
          color: '#00ff88',
          lineWidth: 1,
          radius: 3
        });
      } else {
        // 备用方案：手动绘制关键点
        canvasCtx.fillStyle = '#00ff88';
        for (const point of landmarks) {
          const x = point.x * canvasElement.width;
          const y = point.y * canvasElement.height;
          canvasCtx.beginPath();
          canvasCtx.arc(x, y, 3, 0, 2 * Math.PI);
          canvasCtx.fill();
        }
      }
    }
  }
  
  /**
   * 处理手势
   */
  function processGestures(results) {
    const hands = results.multiHandLandmarks;
    
    if (hands.length === 1) {
      // 单手控制 - 抓握拖拽
      processSingleHandGesture(hands[0]);
    } else if (hands.length === 2) {
      // 双手控制 - 缩放
      processTwoHandsGesture(hands[0], hands[1]);
    }
  }
  
  /**
   * 处理单手手势
   */
  function processSingleHandGesture(landmarks) {
    // 计算手掌中心位置
    const palmCenter = getPalmCenter(landmarks);
    
    // 检测是否握拳
    const grabStrength = calculateGrabStrength(landmarks);
    const isCurrentlyGrabbing = grabStrength > config.grabThreshold;
    
    if (isCurrentlyGrabbing) {
      if (!isGrabbing) {
        // 开始抓握
        isGrabbing = true;
        lastHandPosition = palmCenter;
        updateStatus('抓握中 - 移动手控制地图', '#4CAF50');
      } else if (lastHandPosition) {
        // 计算移动量
        const deltaX = (palmCenter.x - lastHandPosition.x) * config.sensitivity;
        const deltaY = (palmCenter.y - lastHandPosition.y) * config.sensitivity;
        
        // 应用平滑
        const smoothDeltaX = deltaX * config.smoothing;
        const smoothDeltaY = deltaY * config.smoothing;
        
        // 控制相机旋转
        if (targetControls && (Math.abs(smoothDeltaX) > 0.001 || Math.abs(smoothDeltaY) > 0.001)) {
          // 使用OrbitControls的内部方法或直接修改角度
          if (typeof targetControls.rotateLeft === 'function') {
            // 标准OrbitControls API
            targetControls.rotateLeft(smoothDeltaX * 2);
            targetControls.rotateUp(smoothDeltaY * 2);
          } else {
            // 备用方案：直接修改方位角和极角
            const spherical = new THREE.Spherical();
            spherical.setFromVector3(
              targetCamera.position.clone().sub(targetControls.target)
            );
            
            // 水平旋转（方位角）
            spherical.theta -= smoothDeltaX * 2;
            // 垂直旋转（极角）
            spherical.phi -= smoothDeltaY * 2;
            
            // 限制极角范围
            spherical.phi = Math.max(0.1, Math.min(Math.PI / 2.05, spherical.phi));
            
            // 应用新位置
            const newPos = new THREE.Vector3().setFromSpherical(spherical);
            targetCamera.position.copy(newPos.add(targetControls.target));
            targetCamera.lookAt(targetControls.target);
          }
          targetControls.update();
        }
        
        lastHandPosition = {
          x: lastHandPosition.x + (palmCenter.x - lastHandPosition.x) * config.smoothing,
          y: lastHandPosition.y + (palmCenter.y - lastHandPosition.y) * config.smoothing
        };
      }
    } else {
      if (isGrabbing) {
        isGrabbing = false;
        updateStatus('张开手掌 - 等待抓握', '#00d4ff');
      }
      lastHandPosition = palmCenter;
    }
    
    // 绘制抓握强度指示器
    drawGrabIndicator(grabStrength, isCurrentlyGrabbing);
    
    // 调试信息：显示当前抓握强度
    if (!isCurrentlyGrabbing && !isGrabbing) {
      updateStatus(`握拳控制地图 (${Math.round(grabStrength * 100)}%/${Math.round(config.grabThreshold * 100)}%)`, '#00d4ff');
    }
  }
  
  /**
   * 处理双手手势（缩放）
   * 双手张开（距离大）= 持续缩小
   * 双手合并（距离小）= 持续放大
   */
  function processTwoHandsGesture(hand1, hand2) {
    // 计算两手之间的距离
    const palm1 = getPalmCenter(hand1);
    const palm2 = getPalmCenter(hand2);
    
    const distance = Math.sqrt(
      Math.pow(palm1.x - palm2.x, 2) + 
      Math.pow(palm1.y - palm2.y, 2)
    );
    
    // 持续缩放模式：根据当前距离与基准距离的关系决定缩放方向
    if (targetCamera) {
      // 基准距离：双手自然放置时的距离（约0.3-0.4）
      const baseDistance = config.zoomBaseDistance;
      
      // 计算与基准距离的差值
      // 距离 > 基准 = 双手张开 = 缩小（相机远离）
      // 距离 < 基准 = 双手合并 = 放大（相机靠近）
      const distanceDiff = baseDistance - distance;
      
      // 只有当差值足够大时才触发缩放（避免抖动）
      if (Math.abs(distanceDiff) > 0.03) {
        // 缩放速度与距离差成正比
        const zoomSpeed = distanceDiff * config.zoomSensitivity * 2;
        
        // 获取相机朝向
        const direction = new THREE.Vector3();
        targetCamera.getWorldDirection(direction);
        
        // 移动相机
        targetCamera.position.addScaledVector(direction, zoomSpeed);
        
        // 限制相机高度
        if (targetCamera.position.y < 10) {
          targetCamera.position.y = 10;
        }
        if (targetCamera.position.y > 2000) {
          targetCamera.position.y = 2000;
        }
        
        if (targetControls) {
          targetControls.update();
        }
        
        // 更新状态显示
        const zoomAction = distanceDiff > 0 ? '放大 🔍+' : '缩小 🔍-';
        const distancePercent = Math.round(distance * 100);
        updateStatus(`双手: ${zoomAction} (距离: ${distancePercent}%)`, '#FF9800');
      } else {
        updateStatus(`双手: 保持 (距离: ${Math.round(distance * 100)}%)`, '#00d4ff');
      }
    }
    
    lastTwoHandsDistance = distance;
    isGrabbing = false;
    lastHandPosition = null;
  }
  
  /**
   * 获取手掌中心位置
   */
  function getPalmCenter(landmarks) {
    // 使用手腕和中指根部的中点作为手掌中心
    const wrist = landmarks[0];
    const middleBase = landmarks[9];
    
    return {
      x: (wrist.x + middleBase.x) / 2,
      y: (wrist.y + middleBase.y) / 2,
      z: (wrist.z + middleBase.z) / 2
    };
  }
  
  /**
   * 计算握拳强度 - 优化版
   * 使用多种方法综合判断手指弯曲程度
   */
  function calculateGrabStrength(landmarks) {
    // MediaPipe 手部关键点索引:
    // 0: 手腕, 1-4: 拇指, 5-8: 食指, 9-12: 中指, 13-16: 无名指, 17-20: 小指
    // 每个手指: MCP(掌指关节), PIP(近端指间关节), DIP(远端指间关节), TIP(指尖)
    
    const wrist = landmarks[0];
    const middleMCP = landmarks[9];  // 中指掌指关节作为手掌参考
    
    // 方法1: 检测指尖是否低于对应的PIP关节（弯曲时指尖会低于PIP）
    const fingerData = [
      { tip: 8, pip: 6, mcp: 5 },   // 食指
      { tip: 12, pip: 10, mcp: 9 }, // 中指
      { tip: 16, pip: 14, mcp: 13 },// 无名指
      { tip: 20, pip: 18, mcp: 17 } // 小指
    ];
    
    let bentFingers = 0;
    let totalCurl = 0;
    
    for (const finger of fingerData) {
      const tip = landmarks[finger.tip];
      const pip = landmarks[finger.pip];
      const mcp = landmarks[finger.mcp];
      
      // 计算指尖到手腕的距离
      const tipToWrist = Math.sqrt(
        Math.pow(tip.x - wrist.x, 2) + Math.pow(tip.y - wrist.y, 2)
      );
      
      // 计算MCP到手腕的距离
      const mcpToWrist = Math.sqrt(
        Math.pow(mcp.x - wrist.x, 2) + Math.pow(mcp.y - wrist.y, 2)
      );
      
      // 如果指尖比MCP更靠近手腕，说明手指弯曲了
      const curlRatio = tipToWrist / mcpToWrist;
      
      // 弯曲程度：比值越小说明越弯曲
      if (curlRatio < 1.3) {
        bentFingers++;
        totalCurl += (1.3 - curlRatio) / 1.3;
      }
      
      // 额外检查：指尖的y坐标是否大于PIP（在图像中y向下增大）
      // 当手指弯曲时，指尖会向手掌方向移动
      if (tip.y > pip.y - 0.02) {
        totalCurl += 0.15;
      }
    }
    
    // 检查拇指是否弯曲（拇指用x坐标判断）
    const thumbTip = landmarks[4];
    const thumbIP = landmarks[3];
    const thumbMCP = landmarks[2];
    
    // 拇指弯曲时，指尖会靠近手掌中心
    const thumbToMiddle = Math.sqrt(
      Math.pow(thumbTip.x - middleMCP.x, 2) + Math.pow(thumbTip.y - middleMCP.y, 2)
    );
    
    if (thumbToMiddle < 0.15) {
      totalCurl += 0.2;
    }
    
    // 综合评分
    const grabStrength = Math.min(1, (totalCurl / 4) + (bentFingers * 0.1));
    
    return grabStrength;
  }
  
  /**
   * 绘制抓握强度指示器
   */
  function drawGrabIndicator(strength, isGrabbing) {
    const x = 20;
    const y = 20;
    const width = 60;
    const height = 8;
    
    // 背景
    canvasCtx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    canvasCtx.fillRect(x, y, width, height);
    
    // 进度条
    const color = isGrabbing ? '#4CAF50' : '#00d4ff';
    canvasCtx.fillStyle = color;
    canvasCtx.fillRect(x, y, width * strength, height);
    
    // 边框
    canvasCtx.strokeStyle = color;
    canvasCtx.lineWidth = 1;
    canvasCtx.strokeRect(x, y, width, height);
  }
  
  /**
   * 更新状态显示
   */
  function updateStatus(text, color = '#00d4ff') {
    if (statusElement) {
      statusElement.textContent = text;
      statusElement.style.color = color;
    }
  }
  
  /**
   * 切换启用状态
   */
  async function toggle() {
    if (isEnabled) {
      disable();
      return false;
    } else {
      return await enable();
    }
  }
  
  /**
   * 获取当前状态
   */
  function getStatus() {
    return {
      isInitialized,
      isEnabled,
      isGrabbing
    };
  }
  
  /**
   * 更新配置
   */
  function setConfig(newConfig) {
    Object.assign(config, newConfig);
  }
  
  /**
   * 销毁控制器
   */
  function destroy() {
    disable();
    
    if (previewContainer && previewContainer.parentNode) {
      previewContainer.parentNode.removeChild(previewContainer);
    }
    
    hands = null;
    isInitialized = false;
  }
  
  // 公开API
  return {
    init,
    enable,
    disable,
    toggle,
    getStatus,
    setConfig,
    destroy
  };
})();

// 导出
if (typeof module !== 'undefined' && module.exports) {
  module.exports = HandGestureController;
}
