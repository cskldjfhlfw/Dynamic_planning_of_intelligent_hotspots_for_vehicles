# Design Document - Patrol Route Visualization System

## Overview

本系统是一个基于Web的地理信息可视化平台，用于展示OSM格式的建筑和道路数据。系统采用前端单页应用架构，使用Leaflet作为地图渲染引擎，通过解析OSM XML数据在交互式地图上展示建筑物和道路网络。

### 技术选型

- **前端框架**: 原生JavaScript + HTML5
- **地图库**: Leaflet.js - 轻量级开源地图库
- **OSM解析**: 自定义XML解析器
- **样式**: CSS3
- **构建**: 无需构建工具，直接运行

## Architecture

```mermaid
graph TB
    subgraph Frontend
        UI[UI Layer]
        MC[Map Controller]
        LC[Layer Controller]
    end
    
    subgraph Data Layer
        OP[OSM Parser]
        DM[Data Models]
        DS[Data Store]
    end
    
    subgraph Rendering
        MR[Map Renderer]
        BR[Building Renderer]
        RR[Road Renderer]
    end
    
    OSM[OSM File] --> OP
    OP --> DM
    DM --> DS
    DS --> MC
    MC --> MR
    MC --> BR
    MC --> RR
    UI --> LC
    LC --> BR
    LC --> RR
```

### 数据流

1. 系统加载OSM文件
2. OSM Parser解析XML，提取节点和路径数据
3. 数据模型转换为内部格式存储
4. Map Controller协调渲染
5. Building/Road Renderer在地图上绑定图层
6. Layer Controller管理图层可见性

## Components and Interfaces

### 1. OSM Parser (`osmParser.js`)

负责解析OSM XML文件，提取地理要素。

```typescript
interface OSMParser {
  parse(xmlString: string): OSMData;
  prettyPrint(data: OSMData): string;
}

interface OSMData {
  bounds: Bounds;
  nodes: Map<string, Node>;
  ways: Way[];
  buildings: Building[];
  roads: Road[];
}

interface Node {
  id: string;
  lat: number;
  lon: number;
  tags: Record<string, string>;
}

interface Way {
  id: string;
  nodeRefs: string[];
  tags: Record<string, string>;
}
```

### 2. Data Models (`models.js`)

定义建筑和道路的数据结构。

```typescript
interface Building {
  id: string;
  coordinates: [number, number][];  // [lat, lon] pairs
  tags: Record<string, string>;
  name?: string;
}

interface Road {
  id: string;
  coordinates: [number, number][];
  tags: Record<string, string>;
  name?: string;
  type: string;  // highway tag value
}

interface Bounds {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}
```

### 3. Map Controller (`mapController.js`)

管理地图实例和视图状态。

```typescript
interface MapController {
  init(containerId: string): void;
  setView(center: [number, number], zoom: number): void;
  fitBounds(bounds: Bounds): void;
  getCenter(): [number, number];
  getZoom(): number;
}
```

### 4. Layer Controller (`layerController.js`)

管理图层的创建和可见性。

```typescript
interface LayerController {
  addBuildingLayer(buildings: Building[]): void;
  addRoadLayer(roads: Road[]): void;
  toggleLayer(layerName: string): void;
  isLayerVisible(layerName: string): boolean;
}
```

### 5. Renderers

#### Building Renderer
```typescript
interface BuildingRenderer {
  render(building: Building): L.Polygon;
  getStyle(building: Building): PolygonStyle;
  getHighlightStyle(): PolygonStyle;
}
```

#### Road Renderer
```typescript
interface RoadRenderer {
  render(road: Road): L.Polyline;
  getStyle(road: Road): PolylineStyle;
  getHighlightStyle(): PolylineStyle;
}
```

## Data Models

### OSM数据结构

```
OSMData
├── bounds: Bounds
│   ├── minLat: number
│   ├── maxLat: number
│   ├── minLon: number
│   └── maxLon: number
├── nodes: Map<id, Node>
│   └── Node
│       ├── id: string
│       ├── lat: number
│       ├── lon: number
│       └── tags: Record<string, string>
├── ways: Way[]
│   └── Way
│       ├── id: string
│       ├── nodeRefs: string[]
│       └── tags: Record<string, string>
├── buildings: Building[]
│   └── Building
│       ├── id: string
│       ├── coordinates: [lat, lon][]
│       ├── tags: Record<string, string>
│       └── name?: string
└── roads: Road[]
    └── Road
        ├── id: string
        ├── coordinates: [lat, lon][]
        ├── tags: Record<string, string>
        ├── name?: string
        └── type: string
```

### 道路类型样式映射

| Highway Type | Color | Width | Description |
|-------------|-------|-------|-------------|
| motorway | #e892a2 | 5 | 高速公路 |
| trunk | #f9b29c | 4 | 国道 |
| primary | #fcd6a4 | 4 | 省道 |
| secondary | #f7fabf | 3 | 县道 |
| tertiary | #ffffff | 3 | 乡道 |
| residential | #ffffff | 2 | 居民区道路 |
| service | #ffffff | 1 | 服务道路 |
| default | #cccccc | 2 | 其他道路 |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: OSM Parse Round-Trip Consistency
*For any* valid OSM data object, serializing it to pretty-print format and then parsing it back should produce an equivalent data structure with the same nodes, ways, buildings, and roads.
**Validates: Requirements 1.6**

### Property 2: Node Extraction Completeness
*For any* valid OSM XML string containing node elements, parsing the XML should extract all nodes with their correct id, latitude, and longitude values preserved.
**Validates: Requirements 1.2**

### Property 3: Building Extraction by Tag
*For any* valid OSM XML string, the extracted buildings list should contain exactly those ways that have a "building" tag, and no ways without a "building" tag.
**Validates: Requirements 1.3**

### Property 4: Road Extraction by Tag
*For any* valid OSM XML string, the extracted roads list should contain exactly those ways that have a "highway" tag, and no ways without a "highway" tag.
**Validates: Requirements 1.4**

### Property 5: Building Coordinate Integrity
*For any* building data, the rendered polygon coordinates should exactly match the input building's coordinate array in the same order.
**Validates: Requirements 2.1, 2.2**

### Property 6: Road Coordinate Integrity
*For any* road data, the rendered polyline coordinates should exactly match the input road's coordinate array in the same order.
**Validates: Requirements 3.1, 3.2**

### Property 7: Road Style Differentiation
*For any* two roads with different highway tag values, the style configuration returned by the renderer should differ in at least one visual property (color or width).
**Validates: Requirements 3.3**

### Property 8: Map Center Calculation
*For any* valid bounds object, the calculated map center should be the geometric center point: ((minLat + maxLat) / 2, (minLon + maxLon) / 2).
**Validates: Requirements 4.1**

### Property 9: Layer Toggle State Invariant
*For any* layer toggle operation, the map view position (center) and zoom level should remain unchanged before and after the toggle.
**Validates: Requirements 5.4**

## Error Handling

### 文件加载错误
- 文件不存在：显示"无法找到OSM文件"错误提示
- 文件格式错误：显示"OSM文件格式无效"错误提示
- 网络错误：显示"网络连接失败"错误提示

### 数据解析错误
- XML解析失败：记录错误日志，显示友好提示
- 缺少必要节点：跳过无效way，继续处理其他数据
- 坐标无效：过滤无效坐标点

### 渲染错误
- 空数据：显示空地图，提示"暂无数据"
- 图层创建失败：记录错误，尝试重新创建

## Testing Strategy

### 单元测试

使用Jest作为测试框架，覆盖以下模块：

1. **OSM Parser测试**
   - 解析有效XML
   - 处理空文件
   - 处理格式错误

2. **Data Model测试**
   - 建筑数据转换
   - 道路数据转换
   - 边界计算

3. **Renderer测试**
   - 样式生成
   - 坐标转换

### 属性测试

使用fast-check库进行属性测试，验证系统的正确性属性：

1. **解析器属性测试**
   - 生成随机有效OSM数据
   - 验证round-trip一致性
   - 验证节点提取完整性

2. **过滤器属性测试**
   - 生成带有各种标签的ways
   - 验证建筑/道路过滤正确性

3. **渲染器属性测试**
   - 生成随机坐标数据
   - 验证坐标完整性
   - 验证样式差异性

### 测试配置

- 属性测试最小运行100次迭代
- 每个属性测试需标注对应的正确性属性编号
- 格式：`**Feature: patrol-route-visualization, Property {number}: {property_text}**`
