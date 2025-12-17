# Design Document: Road-Snapped Routing with Vehicle Simulation

## Overview

本设计文档描述了道路吸附路线生成和巡逻车实时模拟系统的技术架构。系统将强化学习生成的路径点映射到实际道路网络，生成沿道路行驶的完整路线，并提供实时车辆位置模拟和可视化功能。

### 核心目标

1. **道路吸附（Road Snapping）**: 将任意坐标点映射到最近的道路节点
2. **路径规划（Path Planning）**: 计算道路节点间的最短路径
3. **路线整合（Route Integration）**: 将多个路径段组合成完整的巡逻路线
4. **车辆模拟（Vehicle Simulation）**: 模拟车辆沿路线移动并实时广播位置
5. **实时通信（Real-time Communication）**: 前后端实时数据传输

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              Frontend Layer                              │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────────┐   │
│  │  SimulationPanel │  │  VehicleRenderer │  │  WebSocketClient     │   │
│  │  - Start/Stop    │  │  - 3D Vehicle    │  │  - Connect/Reconnect │   │
│  │  - Speed Control │  │  - Position      │  │  - Message Handler   │   │
│  └──────────────────┘  │  - Heading       │  └──────────────────────┘   │
│                        │  - Status Label  │                              │
│                        └──────────────────┘                              │
└─────────────────────────────────────────────────────────────────────────┘
                                    │ WebSocket / SSE
┌─────────────────────────────────────────────────────────────────────────┐
│                              Backend Layer                               │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────────┐   │
│  │  RoadSnapper     │  │  VehicleSimulator│  │  BroadcastService    │   │
│  │  - find_nearest  │  │  - interpolate   │  │  - WebSocket mgmt    │   │
│  │  - snap_route    │  │  - update_pos    │  │  - broadcast_update  │   │
│  └──────────────────┘  │  - calc_heading  │  └──────────────────────┘   │
│           │            └──────────────────┘            │                 │
│           ▼                     │                      │                 │
│  ┌──────────────────┐           │                      │                 │
│  │  SpatialIndex    │           │                      │                 │
│  │  - KD-Tree       │           ▼                      │                 │
│  │  - query_nearest │  ┌──────────────────┐            │                 │
│  └──────────────────┘  │  RouteOptimizer  │◄───────────┘                 │
│           │            │  (Enhanced)      │                              │
│           ▼            └──────────────────┘                              │
│  ┌──────────────────┐           │                                        │
│  │  RoadNetwork     │◄──────────┘                                        │
│  │  - shortest_path │                                                    │
│  │  - get_path_coords│                                                   │
│  └──────────────────┘                                                    │
└─────────────────────────────────────────────────────────────────────────┘
```

## Components and Interfaces

### 1. RoadSnapper (道路吸附服务)

负责将任意坐标点映射到道路网络节点。

```python
class RoadSnapper:
    """道路吸附服务 - 将坐标点映射到最近道路节点"""
    
    def __init__(self, road_network: RoadNetworkPreprocessor):
        """
        初始化道路吸附服务
        
        Args:
            road_network: 预处理后的道路网络
        """
        pass
    
    def build_spatial_index(self) -> None:
        """构建空间索引（KD-Tree）用于快速最近邻查询"""
        pass
    
    def find_nearest_node(
        self, 
        lat: float, 
        lon: float, 
        max_distance: float = 500.0
    ) -> Optional[Tuple[str, float]]:
        """
        查找最近的道路节点
        
        Args:
            lat: 纬度
            lon: 经度
            max_distance: 最大搜索距离（米）
            
        Returns:
            (node_id, distance) 或 None（如果超出最大距离）
        """
        pass
    
    def snap_waypoints(
        self, 
        waypoints: List[Tuple[float, float]]
    ) -> SnappedRoute:
        """
        将路径点序列吸附到道路网络
        
        Args:
            waypoints: [(lat, lon), ...] 路径点列表
            
        Returns:
            SnappedRoute 包含吸附后的完整路径
        """
        pass
    
    def get_road_path(
        self, 
        start_node: str, 
        end_node: str
    ) -> List[Tuple[float, float]]:
        """
        获取两个道路节点间的最短路径坐标序列
        
        Args:
            start_node: 起始节点ID
            end_node: 终止节点ID
            
        Returns:
            路径上所有节点的坐标列表
        """
        pass
```

### 2. VehicleSimulator (车辆模拟器)

负责模拟车辆沿路线移动。

```python
class VehicleSimulator:
    """车辆模拟器 - 模拟巡逻车沿路线移动"""
    
    def __init__(self, routes: List[PatrolRoute]):
        """
        初始化车辆模拟器
        
        Args:
            routes: 巡逻路线列表（每辆车一条）
        """
        pass
    
    def start(self, speed_kmh: float = 40.0) -> None:
        """启动模拟"""
        pass
    
    def stop(self) -> None:
        """停止模拟"""
        pass
    
    def get_vehicle_states(self) -> List[VehicleState]:
        """获取所有车辆当前状态"""
        pass
    
    def update(self, delta_time: float) -> List[VehicleState]:
        """
        更新所有车辆位置
        
        Args:
            delta_time: 时间增量（秒）
            
        Returns:
            更新后的车辆状态列表
        """
        pass
    
    def interpolate_position(
        self, 
        path: List[Tuple[float, float]], 
        progress: float
    ) -> Tuple[float, float, float]:
        """
        沿路径插值计算位置和航向
        
        Args:
            path: 路径坐标列表
            progress: 进度 [0, 1]
            
        Returns:
            (lat, lon, heading_degrees)
        """
        pass
```

### 3. BroadcastService (广播服务)

负责实时向前端推送车辆状态更新。

```python
class BroadcastService:
    """广播服务 - 管理WebSocket连接和消息广播"""
    
    def __init__(self):
        """初始化广播服务"""
        pass
    
    def register_client(self, client_id: str, websocket) -> None:
        """注册新的WebSocket客户端"""
        pass
    
    def unregister_client(self, client_id: str) -> None:
        """注销WebSocket客户端"""
        pass
    
    def broadcast_vehicle_update(self, states: List[VehicleState]) -> None:
        """向所有客户端广播车辆状态更新"""
        pass
    
    def broadcast_simulation_status(self, status: str) -> None:
        """广播模拟状态变化（started/stopped/paused）"""
        pass
```

### 4. SpatialIndex (空间索引)

使用KD-Tree实现高效的最近邻查询。

```python
class SpatialIndex:
    """空间索引 - 使用KD-Tree实现O(log n)最近邻查询"""
    
    def __init__(self):
        """初始化空间索引"""
        pass
    
    def build(self, nodes: Dict[str, Tuple[float, float]]) -> None:
        """
        构建KD-Tree索引
        
        Args:
            nodes: {node_id: (lat, lon)} 节点字典
        """
        pass
    
    def query_nearest(
        self, 
        lat: float, 
        lon: float, 
        k: int = 1
    ) -> List[Tuple[str, float]]:
        """
        查询最近的k个节点
        
        Args:
            lat: 查询点纬度
            lon: 查询点经度
            k: 返回的最近邻数量
            
        Returns:
            [(node_id, distance), ...] 按距离排序
        """
        pass
```

## Data Models

### SnappedRoute (吸附后的路线)

```python
@dataclass
class SnappedRoute:
    """吸附到道路网络的完整路线"""
    vehicle_id: int                           # 车辆ID
    original_waypoints: List[Tuple[float, float]]  # 原始路径点
    snapped_nodes: List[str]                  # 吸附后的道路节点ID
    road_path: List[Tuple[float, float]]      # 完整道路路径坐标
    road_segments: List[RoadSegment]          # 路段详情
    straight_line_distance: float             # 直线总距离（米）
    road_distance: float                      # 道路总距离（米）
    snapping_errors: List[SnappingError]      # 吸附失败的点
```

### RoadSegment (路段)

```python
@dataclass
class RoadSegment:
    """路线中的一个路段"""
    start_node: str                           # 起始节点ID
    end_node: str                             # 终止节点ID
    path_coords: List[Tuple[float, float]]    # 路段坐标序列
    distance: float                           # 路段距离（米）
    road_type: str                            # 道路类型
```

### VehicleState (车辆状态)

```python
@dataclass
class VehicleState:
    """车辆实时状态"""
    vehicle_id: int                           # 车辆ID
    latitude: float                           # 当前纬度
    longitude: float                          # 当前经度
    heading: float                            # 航向角（度，北为0，顺时针）
    speed: float                              # 当前速度（km/h）
    status: str                               # 状态: patrolling/at_waypoint/idle/completed
    current_waypoint_index: int               # 当前目标路径点索引
    route_progress: float                     # 路线完成进度 [0, 1]
    timestamp: float                          # 时间戳
```

### SnappingError (吸附错误)

```python
@dataclass
class SnappingError:
    """路径点吸附失败信息"""
    waypoint_index: int                       # 失败的路径点索引
    original_coord: Tuple[float, float]       # 原始坐标
    reason: str                               # 失败原因
    nearest_distance: Optional[float]         # 最近节点距离（如果有）
```



## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Based on the acceptance criteria analysis, the following correctness properties must be verified through property-based testing:

### Property 1: Nearest Node Correctness

*For any* coordinate point (lat, lon) within the road network coverage area, the node returned by `find_nearest_node` shall have a distance less than or equal to the distance from (lat, lon) to any other node in the network.

**Validates: Requirements 1.1, 7.1**

### Property 2: Shortest Path Optimality

*For any* two connected nodes A and B in the road network, the path returned by `get_road_path(A, B)` shall have a total distance less than or equal to any other valid path between A and B.

**Validates: Requirements 1.3, 7.2**

### Property 3: Path Connectivity

*For any* path returned by `get_road_path`, each consecutive pair of coordinates (path[i], path[i+1]) shall correspond to an edge in the road network graph.

**Validates: Requirements 1.4**

### Property 4: Haversine Distance Symmetry

*For any* two coordinate points A and B, `haversine_distance(A, B)` shall equal `haversine_distance(B, A)`.

**Validates: Requirements 1.5**

### Property 5: Triangle Inequality

*For any* three coordinate points A, B, and C, `haversine_distance(A, C)` shall be less than or equal to `haversine_distance(A, B) + haversine_distance(B, C)`.

**Validates: Requirements 7.4**

### Property 6: Road Distance Lower Bound

*For any* snapped route, the `road_distance` shall be greater than or equal to the `straight_line_distance`.

**Validates: Requirements 2.3**

### Property 7: Route Segment Continuity

*For any* snapped route with multiple segments, the last coordinate of segment[i] shall equal the first coordinate of segment[i+1], and there shall be no duplicate consecutive coordinates in the combined path.

**Validates: Requirements 2.4, 7.3**

### Property 8: Serialization Round-Trip

*For any* valid SnappedRoute object, serializing to JSON and deserializing back shall produce an object with equivalent values for all fields.

**Validates: Requirements 3.4, 7.5**

### Property 9: Road Distance Additivity

*For any* snapped route, the `road_distance` shall equal the sum of all `segment.distance` values in `road_segments`.

**Validates: Requirements 5.2**

### Property 10: Segment Road Type Completeness

*For any* RoadSegment in a snapped route, the `road_type` field shall be a non-empty string from the set of valid road types.

**Validates: Requirements 4.2**

### Property 11: Vehicle Position On Path

*For any* vehicle state during simulation, the (latitude, longitude) shall lie on the road path within a tolerance of 1 meter.

**Validates: Requirements 8.1, 10.1, 11.1**

### Property 12: Heading Direction Correctness

*For any* vehicle state where the vehicle is moving (speed > 0), the heading shall point toward the next position on the path within a tolerance of 5 degrees.

**Validates: Requirements 11.2**

### Property 13: Heading Continuity

*For any* two consecutive vehicle states, the heading change shall not exceed 45 degrees per second (smooth transitions).

**Validates: Requirements 11.3**

### Property 14: Waypoint Status Update

*For any* vehicle that reaches within 10 meters of a waypoint, the status shall transition to "at_waypoint" within the next update cycle.

**Validates: Requirements 8.3**

### Property 15: Data Format Consistency

*For any* vehicle state, whether from simulation or real data input, the JSON structure shall contain identical field names and types.

**Validates: Requirements 10.4**

### Property 16: Route Deviation Detection

*For any* real vehicle position that is more than 50 meters from the nearest point on the planned route, the system shall set a deviation flag.

**Validates: Requirements 10.5**

### Property 17: Efficiency Ratio Flagging

*For any* snapped route where `road_distance / straight_line_distance > 2.0`, the route shall be flagged for optimization review.

**Validates: Requirements 5.3**

## Error Handling

### Road Snapping Errors

| Error Type | Condition | Handling |
|------------|-----------|----------|
| `WaypointUnreachable` | No road node within max_distance | Return SnappingError, continue with next waypoint |
| `PathNotFound` | No path exists between two nodes | Return SnappingError, skip segment |
| `EmptyWaypoints` | Empty waypoint list provided | Return empty SnappedRoute |
| `InvalidCoordinates` | Coordinates outside valid range | Raise ValueError |

### Simulation Errors

| Error Type | Condition | Handling |
|------------|-----------|----------|
| `NoRouteAssigned` | Vehicle has no route | Set status to "idle" |
| `InvalidSpeed` | Speed outside 10-120 km/h range | Clamp to valid range |
| `WebSocketDisconnect` | Client disconnects | Remove from broadcast list |
| `SimulationAlreadyRunning` | Start called when running | Return current status |

### API Errors

| HTTP Status | Condition | Response |
|-------------|-----------|----------|
| 400 | Invalid request parameters | `{"error": "description"}` |
| 404 | Route or vehicle not found | `{"error": "not found"}` |
| 500 | Internal processing error | `{"error": "internal error"}` |

## Testing Strategy

### Dual Testing Approach

This implementation uses both unit tests and property-based tests:

1. **Unit Tests**: Verify specific examples, edge cases, and integration points
2. **Property-Based Tests**: Verify universal properties using the `hypothesis` library

### Property-Based Testing Framework

- **Library**: `hypothesis` (Python)
- **Minimum Iterations**: 100 per property
- **Test Annotation Format**: `**Feature: road-snapped-routing, Property {number}: {property_text}**`

### Test Categories

#### 1. Spatial Index Tests
- Unit: Build index with known nodes, query specific points
- Property: Nearest node correctness (Property 1)

#### 2. Shortest Path Tests
- Unit: Known graph with calculated shortest path
- Property: Path optimality (Property 2), Path connectivity (Property 3)

#### 3. Distance Calculation Tests
- Unit: Known coordinate pairs with reference distances
- Property: Symmetry (Property 4), Triangle inequality (Property 5)

#### 4. Route Snapping Tests
- Unit: Simple route with known road network
- Property: Road distance bound (Property 6), Segment continuity (Property 7), Distance additivity (Property 9)

#### 5. Serialization Tests
- Unit: Serialize/deserialize specific route
- Property: Round-trip equivalence (Property 8)

#### 6. Vehicle Simulation Tests
- Unit: Vehicle at specific positions on route
- Property: Position on path (Property 11), Heading correctness (Property 12), Heading continuity (Property 13)

#### 7. Status and Flag Tests
- Unit: Vehicle at waypoint, deviation scenarios
- Property: Waypoint status (Property 14), Deviation detection (Property 16), Efficiency flagging (Property 17)

### Test File Structure

```
backend/tests/
├── test_road_snapper.py          # Properties 1-5, 8
├── test_snapped_route.py         # Properties 6, 7, 9, 10, 17
├── test_vehicle_simulator.py     # Properties 11-14
├── test_broadcast_service.py     # Property 15
├── test_integration.py           # Integration tests
```

### Generator Strategies

For property-based tests, the following generators will be used:

```python
# Coordinate generator within road network bounds
@st.composite
def coordinates(draw):
    lat = draw(st.floats(min_value=39.45, max_value=39.55))
    lon = draw(st.floats(min_value=116.65, max_value=116.80))
    return (lat, lon)

# Road network generator
@st.composite
def road_network(draw):
    num_nodes = draw(st.integers(min_value=10, max_value=100))
    # Generate connected graph with geographic coordinates
    ...

# Waypoint list generator
@st.composite
def waypoint_list(draw):
    num_waypoints = draw(st.integers(min_value=2, max_value=10))
    return [draw(coordinates()) for _ in range(num_waypoints)]

# Vehicle state generator
@st.composite
def vehicle_state(draw, route):
    progress = draw(st.floats(min_value=0.0, max_value=1.0))
    speed = draw(st.floats(min_value=10.0, max_value=120.0))
    ...
```

