# Design Document: Patrol Vehicle 3D Visualization

## Overview

本设计文档描述了巡逻车模拟控制界面优化和3D可视化功能的实现方案。主要包括：
1. 将模拟控制面板整合到左侧工具栏
2. 移除重复的优化路线按钮
3. 在2D模式下隐藏巡逻车标记
4. 在3D模式下创建动态巡逻车实体

## Architecture

```mermaid
graph TB
    subgraph UI Layer
        ST[Sidebar Toolbar] --> SP[Sidebar Panel]
        SP --> SimPanel[Simulation Panel Content]
        SP --> AnalysisPanel[Analysis Panel]
        SP --> LayersPanel[Layers Panel]
    end
    
    subgraph Simulation Layer
        VSM[VehicleSimulationManager] --> WS[WebSocket Connection]
        VSM --> VehicleState[Vehicle State Map]
    end
    
    subgraph Rendering Layer
        VSM -->|2D Mode| NoRender[No Visual Render]
        VSM -->|3D Mode| ThreeJS[ThreeJS3DRenderer]
        ThreeJS --> VehicleEntities[3D Vehicle Entities]
    end
    
    WS -->|Position Updates| VehicleState
    VehicleState -->|3D Mode| VehicleEntities
```

## Components and Interfaces

### 1. SimulationPanelContent (New Component)

将现有的 `SimulationPanel` 改造为可嵌入侧边栏的内容组件。

```javascript
// 新增：侧边栏模拟控制内容
class SimulationPanelContent {
    constructor(options) {
        this.containerId = options.containerId;
        this.simulationManager = options.simulationManager;
        this.speed = 40;
        this.isRunning = false;
    }
    
    // 渲染到指定容器
    render(container) { }
    
    // 绑定事件
    bindEvents() { }
    
    // 更新车辆列表
    updateVehicleList(vehicles) { }
    
    // 更新状态
    updateStatus(status) { }
}
```

### 2. VehicleSimulationManager (Modified)

修改现有的车辆模拟管理器，添加3D渲染支持。

```javascript
class VehicleSimulationManager {
    // 新增属性
    is3DMode: boolean;
    threeJSRenderer: ThreeJS3DRenderer;
    
    // 修改：不再在2D模式下渲染标记
    _updateVehicleMarker(vehicle) {
        // 仅在3D模式下更新
        if (this.is3DMode) {
            this._update3DVehicle(vehicle);
        }
        // 2D模式下不渲染，但仍追踪数据
    }
    
    // 新增：设置渲染模式
    setRenderMode(is3D, renderer) { }
    
    // 新增：更新3D车辆
    _update3DVehicle(vehicle) { }
}
```

### 3. ThreeJS3DRenderer (Extended)

扩展现有的3D渲染器，添加动态车辆实体管理。

```javascript
// 新增到 ThreeJS3DRenderer
{
    // 新增属性
    vehicleEntities: Map<number, THREE.Group>;
    
    // 新增方法
    addVehicle(vehicle): void;
    updateVehicle(vehicle): void;
    removeVehicle(vehicleId): void;
    clearVehicles(): void;
    getVehicleEntity(vehicleId): THREE.Group;
}
```

## Data Models

### Vehicle State

```typescript
interface VehicleState {
    vehicle_id: number;
    latitude: number;
    longitude: number;
    heading: number;
    speed: number;
    status: 'patrolling' | 'at_waypoint' | 'idle' | 'completed';
    route_progress: number;
    is_deviation: boolean;
}
```

### 3D Vehicle Entity

```typescript
interface Vehicle3DEntity {
    group: THREE.Group;      // 车辆3D组
    body: THREE.Mesh;        // 车身
    light: THREE.Mesh;       // 警灯
    vehicleId: number;
    status: string;
    lastUpdate: number;
}
```

### Status Color Mapping

```javascript
const STATUS_COLORS = {
    'patrolling': 0x4CAF50,   // 绿色
    'at_waypoint': 0x2196F3,  // 蓝色
    'idle': 0x9E9E9E,         // 灰色
    'completed': 0xFF9800,    // 橙色
    'deviation': 0xF44336     // 红色
};
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: 2D Mode Simple Marker Rendering

*For any* simulation state with N vehicles running in 2D mode, the VehicleSimulationManager SHALL render exactly N simple tracking markers (dots) on the Leaflet map, and each marker position SHALL match the corresponding vehicle's coordinates.

**Validates: Requirements 3.1, 3.2, 3.4**

### Property 2: 3D Vehicle Entity Count Consistency

*For any* set of active vehicles with count N, the ThreeJS3DRenderer SHALL maintain exactly N vehicle entities in the scene when in 3D mode.

**Validates: Requirements 3.3, 4.1, 4.3, 4.4**

### Property 3: Position Update Synchronization

*For any* vehicle position update received via WebSocket with coordinates (lat, lon), the corresponding 3D vehicle entity position SHALL be updated to the scene coordinates equivalent of (lat, lon) within the same animation frame.

**Validates: Requirements 4.2**

### Property 4: Status-Color Mapping Consistency

*For any* vehicle with status S, the corresponding 3D vehicle entity color SHALL match the predefined color mapping for status S.

**Validates: Requirements 5.3**

### Property 5: Panel Exclusivity

*For any* sidebar panel state, exactly one panel content SHALL be visible at a time.

**Validates: Requirements 1.3**

## Error Handling

### WebSocket Connection Errors
- 当WebSocket连接失败时，系统应回退到轮询模式
- 3D车辆实体应保持最后已知位置
- 状态指示器应显示断开状态

### 3D Rendering Errors
- 如果Three.js初始化失败，应显示错误消息并保持2D模式
- 车辆实体创建失败时应记录错误但不影响其他车辆

### Mode Switching Errors
- 切换模式时如果发生错误，应恢复到之前的模式
- 清理未完成的资源以防止内存泄漏

## Testing Strategy

### Unit Testing

使用 Jest 进行单元测试：

1. **SimulationPanelContent Tests**
   - 测试渲染输出包含所有必需元素
   - 测试事件绑定正确触发回调
   - 测试状态更新正确反映在UI中

2. **VehicleSimulationManager Tests**
   - 测试2D模式下不创建Leaflet标记
   - 测试3D模式切换正确初始化渲染器
   - 测试车辆状态正确追踪

3. **ThreeJS3DRenderer Vehicle Methods Tests**
   - 测试addVehicle创建正确的3D对象
   - 测试updateVehicle更新位置和颜色
   - 测试removeVehicle正确清理资源

### Property-Based Testing

使用 **fast-check** 库进行属性测试：

1. **Property 1 Test**: 生成随机数量的车辆，验证2D模式下标记数为0但状态追踪数正确
2. **Property 2 Test**: 生成随机车辆添加/删除序列，验证实体数始终等于活跃车辆数
3. **Property 3 Test**: 生成随机位置更新，验证3D实体位置与输入坐标一致
4. **Property 4 Test**: 生成随机状态值，验证颜色映射正确
5. **Property 5 Test**: 生成随机面板切换序列，验证始终只有一个面板可见

每个属性测试应运行至少100次迭代。

测试文件命名格式：`*.property.test.js`

测试注释格式：
```javascript
// **Feature: patrol-vehicle-3d-visualization, Property 1: 2D Mode Vehicle Tracking Without Rendering**
```
