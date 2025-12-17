# Design Document - Crime Data Simulation System

## Overview

本系统是一个基于Python Flask的犯罪信息模拟生成后端服务，与现有的巡逻车路线优化可视化前端（Leaflet + Three.js）集成。系统使用SQLite作为数据存储，提供RESTful API接口，支持模拟犯罪数据的生成、存储、查询、热点聚类分析和多智能体巡逻路线优化功能。

### 与现有项目集成

本后端服务将与现有的前端可视化系统配合使用：
- **现有前端**: Leaflet.js (2D地图) + Three.js (3D建筑) + OSM数据
- **新增后端**: Flask API + SQLite + 聚类分析 + 路线优化
- **数据范围**: 基于现有OSM地图边界（廊坊市区域，约 39.45°-39.55°N, 116.65°-116.80°E）

### 技术选型

- **后端框架**: Flask - 轻量级Python Web框架
- **数据库**: SQLite - 轻量级嵌入式关系型数据库
- **ORM**: 原生SQL + sqlite3模块
- **聚类算法**: scikit-learn DBSCAN（密度聚类，适合热点识别）
- **路线优化**: OR-Tools（Google开源VRP求解器）或遗传算法
- **可选强化学习**: stable-baselines3（用于动态路线调整）
- **数据验证**: 自定义验证器
- **测试框架**: pytest + hypothesis (属性测试)
- **跨域支持**: flask-cors（支持前端跨域请求）

## Architecture

```mermaid
graph TB
    subgraph Frontend[现有前端 - 扩展]
        MAP[Leaflet 2D地图]
        THREE[Three.js 3D视图]
        CRIME_LAYER[犯罪热点图层]
        ROUTE_LAYER[巡逻路线图层]
    end
    
    subgraph Backend[新增后端 - Flask]
        API[REST API Layer]
        SVC[Service Layer]
        GEN[Data Generator]
        CLU[Clustering Module]
        OPT[Route Optimizer]
    end
    
    subgraph Data[数据层]
        REPO[Repository]
        DB[(SQLite Database)]
    end
    
    MAP --> API
    THREE --> API
    CRIME_LAYER --> API
    ROUTE_LAYER --> API
    API --> SVC
    SVC --> GEN
    SVC --> CLU
    SVC --> OPT
    CLU --> OPT
    SVC --> REPO
    REPO --> DB
```

### 数据流

1. 前端通过REST API发送请求（跨域CORS支持）
2. API层验证请求参数
3. Service层协调业务逻辑
4. Generator生成模拟犯罪数据（基于地图边界）
5. Clustering执行DBSCAN聚类识别热点
6. Optimizer基于热点进行多智能体路线优化
7. Repository层处理数据库操作
8. 返回JSON格式响应，前端渲染图层

### 路线优化方案选择

#### 方案A：聚类 + 图优化（实现简单）
```
犯罪数据 → DBSCAN聚类 → 热点作为节点 → VRP求解（OR-Tools/遗传算法）
```
- 适合静态场景，计算效率高

#### 方案B：聚类 + 强化学习（动态适应）
```
犯罪数据 → DBSCAN聚类 → 热点作为状态 → PPO/DQN优化路线
```
- 适合动态场景，可实时调整

#### 方案C：混合方案（采用，最优但复杂）
```
犯罪数据 → 聚类热点 → 图优化初始解 → 强化学习微调
```
- 结合两者优势：图优化提供高质量初始解，强化学习实现动态适应

### 强化学习训练问题预防机制

#### 常见问题及解决方案

| 问题 | 描述 | 解决方案 |
|------|------|---------|
| **回头路问题** | 车辆反复在两点间来回移动 | ① 历史轨迹惩罚 ② 访问记忆机制 ③ 禁忌列表 |
| **死胡同打转** | 车辆进入死胡同后无法有效脱离 | ① **预处理删除死胡同** ② 死胡同检测+强制回退 |
| **局部最优陷阱** | 只在小区域巡逻，忽略远处热点 | ① 探索奖励 ② ε-贪心策略 ③ 全局覆盖奖励 |
| **车辆扎堆** | 多车辆聚集在同一区域 | ① 车辆间距惩罚 ② 区域分配约束 ③ 协作奖励 |
| **长时间不访问热点** | 某些热点长期被忽略 | ① 热点饥饿度机制 ② 时间衰减奖励 |
| **训练不收敛** | 奖励震荡，策略不稳定 | ① 奖励归一化 ② 课程学习 ③ 图优化预训练初始化 |
| **稀疏奖励** | 只有到达目标才有奖励，学习慢 | ① 密集奖励设计 ② 奖励塑形 |

#### 道路网络预处理流程
```
OSM道路数据 → 构建NetworkX图 → 删除死胡同(degree=1) → 删除孤立子图 → 简化图 → 输出清洁路网
```

#### 奖励函数设计
```python
reward = (
    + 10.0 * visited_new_hotspot      # 访问新热点
    + 1.0 * covered_new_road          # 覆盖新道路
    + 0.5 * (1 / distance_to_nearest) # 接近未访问热点
    - 5.0 * is_backtracking           # 回头路惩罚（最近3步内）
    - 2.0 * is_stationary             # 停留惩罚
    - 3.0 * too_close_to_others       # 车辆扎堆惩罚
    - 0.1 * hotspot_hunger_time       # 热点饥饿惩罚
)
```

#### 状态空间设计
```python
state = {
    "current_position": (lat, lon),           # 当前位置
    "recent_history": [(lat, lon), ...],      # 最近N步轨迹（防回头路）
    "hotspot_visit_times": {id: timestamp},   # 热点访问时间戳
    "other_vehicles": [(lat, lon), ...],      # 其他车辆位置
    "action_mask": [True, False, ...],        # 可行动作掩码
}
```

## Components and Interfaces

### 1. Flask Application (`app.py`)

主应用入口，配置Flask和注册路由。

```python
class FlaskApp:
    def __init__(self, db_path: str = "crime_data.db"):
        """初始化Flask应用和数据库连接"""
        pass
    
    def run(self, host: str = "0.0.0.0", port: int = 5000):
        """启动Flask服务"""
        pass
```

### 2. Data Models (`models.py`)

定义犯罪记录的数据结构。

```python
from dataclasses import dataclass
from datetime import datetime
from typing import Optional

@dataclass
class CrimeRecord:
    id: Optional[int]
    original_lat: float
    original_lon: float
    offset_lat: float
    offset_lon: float
    crime_type: str
    timestamp: datetime
    severity: int  # 1-5 scale
    
    def to_dict(self) -> dict:
        """转换为字典格式，坐标保留6位小数"""
        pass

@dataclass
class BoundingBox:
    min_lat: float
    max_lat: float
    min_lon: float
    max_lon: float
    
    def contains(self, lat: float, lon: float) -> bool:
        """检查坐标是否在边界框内"""
        pass

@dataclass
class ClusterResult:
    center_lat: float
    center_lon: float
    crime_count: int
    radius: float
    density: float
```

### 3. Crime Data Generator (`generator.py`)

负责生成模拟犯罪数据。

```python
class CrimeDataGenerator:
    CRIME_TYPES = [
        ("theft", 0.35),        # 盗窃
        ("robbery", 0.15),      # 抢劫
        ("fraud", 0.20),        # 诈骗
        ("assault", 0.10),      # 袭击
        ("vandalism", 0.12),    # 破坏公物
        ("burglary", 0.08)      # 入室盗窃
    ]
    
    def __init__(self, seed: Optional[int] = None):
        """初始化生成器，可设置随机种子"""
        pass
    
    def generate_records(
        self,
        count: int,
        bounds: BoundingBox,
        time_start: datetime,
        time_end: datetime,
        max_offset_meters: float = 100.0
    ) -> list[CrimeRecord]:
        """生成指定数量的犯罪记录"""
        pass
    
    def _generate_coordinates(self, bounds: BoundingBox) -> tuple[float, float]:
        """在边界框内生成随机坐标"""
        pass
    
    def _apply_offset(
        self, 
        lat: float, 
        lon: float, 
        max_meters: float
    ) -> tuple[float, float]:
        """对坐标应用随机偏移"""
        pass
    
    def _select_crime_type(self) -> str:
        """根据权重随机选择犯罪类型"""
        pass
```

### 4. Repository (`repository.py`)

数据库访问层。

```python
class CrimeRepository:
    def __init__(self, db_path: str):
        """初始化数据库连接"""
        pass
    
    def init_db(self):
        """创建数据库表"""
        pass
    
    def insert_records(self, records: list[CrimeRecord]) -> int:
        """批量插入记录，返回插入数量"""
        pass
    
    def get_all(self, page: int = 1, page_size: int = 100) -> list[CrimeRecord]:
        """分页获取所有记录"""
        pass
    
    def get_by_bounds(self, bounds: BoundingBox) -> list[CrimeRecord]:
        """获取指定地理范围内的记录"""
        pass
    
    def get_by_type(self, crime_type: str) -> list[CrimeRecord]:
        """按犯罪类型获取记录"""
        pass
    
    def get_by_time_range(
        self, 
        start: datetime, 
        end: datetime
    ) -> list[CrimeRecord]:
        """按时间范围获取记录"""
        pass
    
    def get_statistics(self) -> dict:
        """获取数据库统计信息"""
        pass
    
    def delete_all(self) -> int:
        """删除所有记录，返回删除数量"""
        pass
    
    def delete_by_type(self, crime_type: str) -> int:
        """按类型删除记录"""
        pass
```

### 5. Clustering Service (`clustering.py`)

犯罪热点聚类分析。

```python
from sklearn.cluster import DBSCAN
import numpy as np

class ClusteringService:
    def __init__(self, eps: float = 0.01, min_samples: int = 5):
        """初始化聚类参数
        eps: 邻域半径（经纬度单位，约1km）
        min_samples: 最小样本数
        """
        pass
    
    def analyze_hotspots(
        self, 
        records: list[CrimeRecord]
    ) -> list[ClusterResult]:
        """执行热点聚类分析"""
        pass
    
    def _calculate_cluster_stats(
        self, 
        points: np.ndarray, 
        labels: np.ndarray
    ) -> list[ClusterResult]:
        """计算每个聚类的统计信息"""
        pass

### 6. Road Network Preprocessor (`road_network.py`)

道路网络预处理，解决死胡同等问题。

```python
import networkx as nx
from typing import Set, Tuple

class RoadNetworkPreprocessor:
    def __init__(self, osm_roads: list):
        """从OSM道路数据构建图"""
        self.graph = nx.Graph()
        self._build_graph(osm_roads)
    
    def _build_graph(self, roads: list):
        """构建道路网络图"""
        pass
    
    def remove_dead_ends(self) -> Set[str]:
        """删除所有死胡同道路（degree=1的节点）"""
        removed = set()
        changed = True
        while changed:
            changed = False
            dead_ends = [n for n in self.graph.nodes() 
                        if self.graph.degree(n) == 1]
            for node in dead_ends:
                self.graph.remove_node(node)
                removed.add(node)
                changed = True
        return removed
    
    def remove_isolated_components(self) -> int:
        """删除孤立子图，只保留最大连通分量"""
        components = list(nx.connected_components(self.graph))
        if len(components) > 1:
            largest = max(components, key=len)
            nodes_to_remove = set()
            for comp in components:
                if comp != largest:
                    nodes_to_remove.update(comp)
            self.graph.remove_nodes_from(nodes_to_remove)
            return len(nodes_to_remove)
        return 0
    
    def simplify_graph(self) -> int:
        """简化图：合并连续度为2的节点"""
        pass
    
    def get_clean_network(self) -> nx.Graph:
        """获取清洁后的道路网络"""
        return self.graph
    
    def get_adjacency_list(self) -> dict:
        """获取邻接表，用于路线规划"""
        pass
```

### 7. Route Optimizer (`optimizer.py`)

多智能体巡逻路线优化（图优化 + 强化学习混合）。

```python
from dataclasses import dataclass
from typing import List, Optional
import numpy as np

@dataclass
class PatrolRoute:
    vehicle_id: int
    waypoints: List[tuple[float, float]]  # [(lat, lon), ...]
    total_distance: float
    covered_hotspots: List[int]  # hotspot IDs
    priority_score: float

class RouteOptimizer:
    def __init__(self, num_vehicles: int = 3):
        """初始化优化器"""
        self.num_vehicles = num_vehicles
        self.road_network = None
        self.rl_agent = None
    
    def set_road_network(self, network: 'nx.Graph'):
        """设置预处理后的道路网络"""
        self.road_network = network
    
    def optimize_routes_vrp(
        self,
        hotspots: list[ClusterResult],
        depot: tuple[float, float]
    ) -> list[PatrolRoute]:
        """阶段1：图优化生成初始路线（VRP求解）"""
        pass
    
    def optimize_routes_rl(
        self,
        initial_routes: list[PatrolRoute],
        hotspots: list[ClusterResult]
    ) -> list[PatrolRoute]:
        """阶段2：强化学习微调路线"""
        pass
    
    def _build_distance_matrix(
        self,
        hotspots: list[ClusterResult]
    ) -> np.ndarray:
        """构建热点间距离矩阵（基于道路网络最短路径）"""
        pass
    
    def _solve_vrp(
        self,
        distance_matrix: np.ndarray,
        demands: list[int]
    ) -> list[list[int]]:
        """求解VRP问题"""
        pass

class PatrolRLAgent:
    """强化学习巡逻智能体"""
    
    def __init__(self, state_dim: int, action_dim: int):
        """初始化PPO智能体"""
        pass
    
    def select_action(self, state: dict, action_mask: list) -> int:
        """选择动作（带动作掩码，排除无效动作）"""
        pass
    
    def update(self, trajectories: list):
        """更新策略"""
        pass
    
    def compute_reward(
        self,
        state: dict,
        action: int,
        next_state: dict,
        other_agents: list
    ) -> float:
        """计算奖励（包含所有惩罚项）"""
        reward = 0.0
        # 访问新热点奖励
        reward += 10.0 if self._visited_new_hotspot(state, next_state) else 0
        # 回头路惩罚
        reward -= 5.0 if self._is_backtracking(state, next_state) else 0
        # 车辆扎堆惩罚
        reward -= 3.0 if self._too_close_to_others(next_state, other_agents) else 0
        # 热点饥饿惩罚
        reward -= 0.1 * self._get_max_hunger_time(next_state)
        return reward
```

### 8. API Routes (`routes.py`)

REST API端点定义。

```python
# ========== 犯罪数据接口 ==========

# POST /api/crime/generate
# 生成模拟犯罪数据
# Request: { count, bounds, time_range, max_offset }
# Response: { success, count, message }

# GET /api/crime/records
# 获取犯罪记录（支持分页和过滤）
# Query: page, page_size, type, min_lat, max_lat, min_lon, max_lon, start_time, end_time
# Response: { records, total, page, page_size }

# GET /api/crime/statistics
# 获取统计信息
# Response: { total, date_range, type_distribution }

# DELETE /api/crime/records
# 删除记录
# Query: type (可选)
# Response: { deleted_count }

# ========== 热点分析接口 ==========

# POST /api/hotspots/analyze
# 执行热点聚类分析
# Request: { eps, min_samples }
# Response: { hotspots: [{center_lat, center_lon, crime_count, radius, density}], count }

# GET /api/hotspots
# 获取已分析的热点
# Response: { hotspots, count }

# ========== 路线优化接口 ==========

# POST /api/routes/optimize
# 优化巡逻路线
# Request: { num_vehicles, depot_lat, depot_lon, algorithm: "vrp"|"genetic"|"rl" }
# Response: { routes: [{vehicle_id, waypoints, total_distance, covered_hotspots}] }

# GET /api/routes
# 获取当前优化路线
# Response: { routes, generated_at }
```

## Data Models

### 数据库Schema

```sql
CREATE TABLE IF NOT EXISTS crime_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    original_lat REAL NOT NULL,
    original_lon REAL NOT NULL,
    offset_lat REAL NOT NULL,
    offset_lon REAL NOT NULL,
    crime_type TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    severity INTEGER NOT NULL CHECK(severity >= 1 AND severity <= 5),
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_crime_type ON crime_records(crime_type);
CREATE INDEX IF NOT EXISTS idx_timestamp ON crime_records(timestamp);
CREATE INDEX IF NOT EXISTS idx_offset_coords ON crime_records(offset_lat, offset_lon);
```

### 数据结构关系

```
CrimeRecord
├── id: int (自增主键)
├── original_lat: float (原始纬度)
├── original_lon: float (原始经度)
├── offset_lat: float (偏移纬度)
├── offset_lon: float (偏移经度)
├── crime_type: str (犯罪类型)
├── timestamp: datetime (发生时间)
├── severity: int (严重程度 1-5)
└── created_at: datetime (记录创建时间)

BoundingBox
├── min_lat: float
├── max_lat: float
├── min_lon: float
└── max_lon: float

ClusterResult
├── center_lat: float (聚类中心纬度)
├── center_lon: float (聚类中心经度)
├── crime_count: int (聚类内犯罪数量)
├── radius: float (聚类半径)
└── density: float (犯罪密度)
```

### 犯罪类型配置

| Crime Type | Chinese Name | Default Weight | Severity Range |
|------------|--------------|----------------|----------------|
| theft | 盗窃 | 0.35 | 1-3 |
| robbery | 抢劫 | 0.15 | 3-5 |
| fraud | 诈骗 | 0.20 | 2-4 |
| assault | 袭击 | 0.10 | 3-5 |
| vandalism | 破坏公物 | 0.12 | 1-2 |
| burglary | 入室盗窃 | 0.08 | 2-4 |



## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Generated Coordinates Within Bounds
*For any* valid bounding box and generation count, all generated crime records should have original coordinates (original_lat, original_lon) that fall within the specified bounding box boundaries.
**Validates: Requirements 1.1, 1.3**

### Property 2: Offset Distance Constraint
*For any* generated crime record, the distance between the original coordinates and offset coordinates should be less than or equal to the configured maximum offset distance.
**Validates: Requirements 1.4**

### Property 3: Crime Type Validity
*For any* generated crime record, the crime_type field should be one of the predefined crime categories in the system configuration.
**Validates: Requirements 1.5**

### Property 4: Timestamp Within Range
*For any* generated crime record with a specified time range, the timestamp should fall within the start and end time boundaries (inclusive).
**Validates: Requirements 1.6**

### Property 5: Data Persistence Round-Trip
*For any* crime record inserted into the database, retrieving that record should return an equivalent object with all fields preserved (original coordinates, offset coordinates, crime type, timestamp, severity) and coordinates formatted to 6 decimal places.
**Validates: Requirements 2.3, 2.5**

### Property 6: Pagination Consistency
*For any* paginated query with page number P and page size S, the returned records should be at most S records, and sequential pages should not contain duplicate records.
**Validates: Requirements 3.1**

### Property 7: Geographic Filter Accuracy
*For any* geographic bounds query, all returned crime records should have offset coordinates that fall within the specified bounding box.
**Validates: Requirements 3.2**

### Property 8: Type Filter Accuracy
*For any* crime type filter query, all returned crime records should have a crime_type field matching the requested type exactly.
**Validates: Requirements 3.3**

### Property 9: Time Range Filter Accuracy
*For any* time range query with start and end times, all returned crime records should have timestamps within the specified range (inclusive).
**Validates: Requirements 3.4**

### Property 10: Statistics Aggregation Consistency
*For any* database state, the sum of crime counts in the type distribution should equal the total record count reported in statistics.
**Validates: Requirements 3.5, 5.4**

### Property 11: Clustering Uses Offset Coordinates
*For any* hotspot analysis result, the cluster centers should be computed from offset coordinates (not original coordinates) of the crime records.
**Validates: Requirements 4.1**

### Property 12: Delete All Completeness
*For any* delete all operation, the database should contain zero crime records after the operation, and the returned deleted count should equal the previous total record count.
**Validates: Requirements 5.1, 5.3**

### Property 13: Delete By Type Selectivity
*For any* delete by type operation, only records matching the specified crime type should be removed, and records of other types should remain unchanged.
**Validates: Requirements 5.2**

## Error Handling

### 请求验证错误
- 无效的边界框（min > max）：返回400错误，提示"Invalid bounding box: min values must be less than max values"
- 无效的数量参数（<= 0）：返回400错误，提示"Count must be a positive integer"
- 无效的时间范围：返回400错误，提示"Invalid time range: start must be before end"
- 无效的犯罪类型：返回400错误，提示"Unknown crime type: {type}"

### 数据库错误
- 连接失败：返回500错误，记录日志，提示"Database connection failed"
- 事务失败：自动回滚，返回500错误，提示"Database operation failed"
- 查询超时：返回504错误，提示"Query timeout"

### 聚类分析错误
- 数据不足：返回200，空结果列表，message: "Insufficient data for clustering"
- 参数无效：返回400错误，提示参数要求

## Testing Strategy

### 单元测试

使用pytest作为测试框架，覆盖以下模块：

1. **Generator测试**
   - 坐标生成在边界内
   - 偏移距离计算正确
   - 犯罪类型选择有效

2. **Repository测试**
   - CRUD操作正确性
   - 事务回滚行为
   - 查询过滤准确性

3. **Clustering测试**
   - 聚类结果正确性
   - 边界情况处理

### 属性测试

使用hypothesis库进行属性测试，验证系统的正确性属性：

1. **生成器属性测试**
   - 生成随机边界框和数量
   - 验证坐标边界约束
   - 验证偏移距离约束

2. **数据持久化属性测试**
   - 生成随机犯罪记录
   - 验证round-trip一致性

3. **查询过滤属性测试**
   - 生成随机过滤条件
   - 验证过滤结果准确性

4. **统计聚合属性测试**
   - 验证统计数据一致性

### 测试配置

- 属性测试最小运行100次迭代
- 每个属性测试需标注对应的正确性属性编号
- 格式：`**Feature: crime-data-simulation, Property {number}: {property_text}**`
- 使用pytest-flask进行API集成测试
