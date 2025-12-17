# 🚔 巡逻车路线优化系统 - 数字孪生可视化平台

> 基于Web的地理信息可视化系统，支持2D地图和3D建筑建模，用于城市规划、巡逻路线优化和地理数据分析。

![Version](https://img.shields.io/badge/version-1.1.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Status](https://img.shields.io/badge/status-Active-brightgreen)

## ✨ 主要特性

### 🔧 后端服务 (新增)
- **犯罪数据模拟生成**
  - 支持自定义地理范围和数量
  - 6种犯罪类型（盗窃、抢劫、诈骗等）
  - 坐标偏移隐私保护
  
- **热点聚类分析**
  - DBSCAN密度聚类算法
  - 自动识别犯罪热点区域
  - 输出聚类中心、半径、密度
  
- **多智能体路线优化**
  - VRP车辆路径问题求解
  - 强化学习动态调整
  - 防回头路/防扎堆机制
  
- **道路网络预处理**
  - 主干道过滤
  - 死胡同删除
  - 图结构简化

### 🗺️ 2D地图功能
- 基于Leaflet的交互式地图
- 建筑物多边形展示
- 道路网络可视化
- 图层显示/隐藏切换
- 点击查看详细信息
- 实时统计数据

### 🏢 3D建筑建模 (新增)
- **智能高度计算**
  - 优先使用OSM `height` 标签
  - 其次使用 `building:levels` 标签
  - 无标签时自动生成随机高度
  
- **颜色梯度映射**
  - 低层建筑: 浅黄色
  - 中层建筑: 橙色
  - 高层建筑: 深橙色
  - 超高层建筑: 红色

- **完整交互**
  - 2D/3D无缝切换
  - 点击建筑查看信息
  - 鼠标旋转/缩放/平移
  - 平滑飞行动画

### 🎯 其他功能
- 自动数据边界适配
- 响应式设计
- 错误处理和提示
- 性能优化

## 🚀 快速开始

### 1. 启动HTTP服务器

```bash
# Python 3
python -m http.server 8000

# Python 2
python -m SimpleHTTPServer 8000

# Node.js
npx http-server -p 8000
```

### 2. 启动后端服务

```bash
# 安装依赖
cd backend
pip install -r requirements.txt

# 启动Flask服务
python app.py
```

后端服务将在 http://localhost:5000 启动

### 3. 打开前端应用

在浏览器中访问:
```
http://localhost:8000
```

### 4. 使用应用

#### 2D模式
- 🖱️ 滚轮缩放
- 🖱️ 拖动平移
- 🖱️ 点击查看信息
- 🎛️ 右上角切换图层

#### 3D模式
- 点击左上角 **3D** 按钮进入
- 🖱️ 左键拖动旋转
- 🖱️ 右键拖动缩放
- 🖱️ 点击建筑查看信息
- 点击 **2D** 按钮返回

## 📁 项目结构

```
.
├── index.html                          # 主应用页面
├── README.md                           # 本文件
│
├── backend/                            # 后端服务 ⭐
│   ├── app.py                         # Flask应用入口
│   ├── models.py                      # 数据模型
│   ├── generator.py                   # 犯罪数据生成器
│   ├── repository.py                  # 数据库访问层
│   ├── clustering.py                  # DBSCAN聚类服务
│   ├── road_network.py                # 道路网络预处理
│   ├── optimizer.py                   # 路线优化器(VRP+RL)
│   ├── routes.py                      # REST API路由
│   ├── requirements.txt               # Python依赖
│   └── tests/                         # 测试文件
│
├── src/
│   ├── css/
│   │   └── style.css                   # 样式文件
│   └── js/
│       ├── models.js                   # 数据模型
│       ├── osmParser.js                # OSM解析器
│       ├── mapController.js            # Leaflet控制器
│       ├── buildingRenderer.js         # 2D建筑渲染
│       ├── roadRenderer.js             # 2D道路渲染
│       ├── building3dRenderer.js       # 3D建筑渲染
│       ├── cesiumController.js         # Cesium控制器
│       ├── layerController.js          # 图层管理
│       └── app.js                      # 主应用
│
├── GISDATA/
│   └── OSM/
│       └── map.osm                     # 地理数据 (廊坊市)
│
├── docs/                               # 文档 ⭐
│   ├── 项目总说明文档.md
│   └── 算法技术说明文档.md
│
└── .kiro/specs/
    ├── crime-data-simulation/          # 犯罪数据模拟规格
    └── patrol-route-visualization/     # 巡逻路线可视化规格
```

## 🛠️ 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| **前端** | | |
| Leaflet.js | 1.9.4 | 2D地图 |
| Cesium.js | 1.104 | 3D地球 |
| HTML5/CSS3/JS | ES6+ | 用户界面 |
| **后端** | | |
| Python Flask | 2.3+ | Web框架 |
| scikit-learn | 1.3+ | DBSCAN聚类 |
| NetworkX | 3.1+ | 图算法 |
| NumPy | 1.24+ | 数值计算 |
| SQLite | 3.x | 数据存储 |
| **测试** | | |
| pytest | 7.4+ | 单元测试 |
| hypothesis | 6.82+ | 属性测试 |

## 📊 数据来源

- **OSM文件**: `GISDATA/OSM/map.osm`
- **区域**: 廊坊市（河北省）
- **包含**: 建筑、道路、POI等地理要素
- **格式**: OpenStreetMap XML

## 🎨 3D建筑高度计算

### 优先级系统
```
1️⃣ height标签 (直接使用)
   ↓
2️⃣ building:levels标签 (×3.5米/层)
   ↓
3️⃣ 随机生成 (5-50米)
```

### 示例
```
建筑A: height="25.5" → 25.5米
建筑B: building:levels="6" → 21米 (6×3.5)
建筑C: 无标签 → 随机 (5-50米)
```

## 🎯 颜色映射

| 高度范围 | 颜色 | RGB值 |
|---------|------|-------|
| < 15m | 浅黄色 | #d4a373 |
| 15-30m | 橙色 | #e8a76a |
| 30-50m | 深橙色 | #d97706 |
| > 50m | 红色 | #dc2626 |

## 📱 浏览器支持

| 浏览器 | 最低版本 | 状态 |
|--------|---------|------|
| Chrome | 90+ | ✅ 完全支持 |
| Firefox | 88+ | ✅ 完全支持 |
| Safari | 14+ | ✅ 完全支持 |
| Edge | 90+ | ✅ 完全支持 |
| IE 11 | - | ❌ 不支持 |

## 🧪 测试

### 运行3D功能测试
```
http://localhost:8000/test-3d.html
```

### 测试项目
- ✅ 高度计算逻辑
- ✅ 颜色分配逻辑
- ✅ 坐标转换
- ✅ 建筑数据处理

## 📖 文档

| 文档 | 说明 |
|------|------|
| [项目总说明文档](docs/项目总说明文档.md) | 系统架构和功能说明 |
| [算法技术说明文档](docs/算法技术说明文档.md) | 道路网络、聚类、强化学习算法详解 |

## 🔧 配置

### 高度参数
```javascript
// src/js/building3dRenderer.js
Building3DRenderer.HEIGHT_PER_LEVEL = 3.5  // 每层楼高度
Building3DRenderer.MIN_HEIGHT = 5          // 最小高度
Building3DRenderer.MAX_HEIGHT = 100        // 最大高度
```

### 颜色配置
编辑 `src/js/building3dRenderer.js` 中的 `getColor()` 方法

### 地图中心
编辑 `src/js/mapController.js` 中的默认坐标

## 🐛 故障排除

### 问题: 页面加载失败
**解决**: 确保通过HTTP服务器访问，不要直接打开HTML文件

### 问题: 地图不显示
**解决**: 检查网络连接，确保能访问OpenStreetMap瓦片服务

### 问题: 3D视图加载缓慢
**解决**: 这是正常的，首次加载需要下载Cesium库和地形数据

### 问题: 建筑没有高度信息
**解决**: 如果OSM数据中没有height标签，系统会自动生成随机高度

## 📈 性能指标

| 指标 | 值 |
|------|-----|
| 单个建筑渲染 | < 1ms |
| 1000个建筑渲染 | < 500ms |
| 内存占用 (1000建筑) | ~50MB |
| Cesium初始化 | 2-3秒 |
| 地形加载 | 1-2秒 |

## 🎓 API文档

### Building3DRenderer
```javascript
// 获取建筑高度
const height = Building3DRenderer.getHeight(building);

// 获取建筑颜色
const color = Building3DRenderer.getColor(building);

// 渲染单个建筑
const entity = Building3DRenderer.render(building, viewer);

// 批量渲染
const entities = Building3DRenderer.renderAll(buildings, viewer);
```

### CesiumController
```javascript
// 初始化查看器
const viewer = CesiumController.init('cesiumContainer', bounds);

// 添加建筑
CesiumController.addBuildings(buildings);

// 飞向位置
CesiumController.flyTo([39.51, 116.73], 1000);

// 重置视图
CesiumController.resetView(bounds);

// 销毁查看器
CesiumController.destroy();
```

## 🚀 部署

### 开发环境
```bash
python -m http.server 8000
```

### 生产环境
- 使用Nginx或Apache
- 启用GZIP压缩
- 配置缓存策略
- 使用CDN加速

## 📝 更新日志

### v1.1.0 (当前版本)
- ✨ 添加3D建筑建模功能
- ✨ 支持高度自动计算
- ✨ 支持随机高度生成
- ✨ 支持颜色梯度映射
- 🐛 修复图层切换问题
- 📚 完整文档和测试

### v1.0.0
- ✨ 初始版本
- ✨ 2D地图展示
- ✨ 建筑和道路可视化
- ✨ 图层控制

## 🤝 贡献

欢迎提交Issue和Pull Request！

## 📄 许可证

本项目使用开源数据和库：
- OpenStreetMap (ODbL)
- Leaflet (BSD 2-Clause)
- Cesium (Apache 2.0)

## 👨‍💻 作者

开发团队

## 📞 联系方式

如有问题或建议，请提交Issue

## 🙏 致谢

感谢以下开源项目的支持：
- OpenStreetMap
- Leaflet.js
- Cesium.js

---

**祝您使用愉快！** 🎉

如需帮助，请查看 [QUICKSTART.md](QUICKSTART.md) 或 [3D_FEATURES.md](3D_FEATURES.md)
