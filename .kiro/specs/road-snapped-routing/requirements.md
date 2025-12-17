# Requirements Document

## Introduction

本功能旨在优化巡逻路线生成算法，使生成的路线能够沿着实际道路网络行驶，而非简单地在热点之间直线连接。当前系统使用VRP和强化学习生成的路线仅包含热点坐标序列，未考虑实际道路可达性。新算法将在强化学习所得的节点附近找到最近的可互相连通的道路节点，并使用最短路径算法生成沿道路行驶的完整路线。

## Glossary

- **Road Network（道路网络）**: 由OSM数据构建的图结构，节点为道路交叉点，边为道路段
- **Waypoint（路径点）**: 巡逻路线中的目标点，通常为热点中心或仓库位置
- **Road Node（道路节点）**: 道路网络图中的节点，具有地理坐标
- **Snapping（吸附）**: 将任意坐标点映射到最近道路节点的过程
- **Path Segment（路径段）**: 两个相邻路径点之间沿道路行驶的完整路径
- **Haversine Distance（Haversine距离）**: 基于球面几何计算两个地理坐标间距离的公式
- **Shortest Path（最短路径）**: 道路网络中两节点间权重（距离）最小的路径

## Requirements

### Requirement 1

**User Story:** As a patrol route planner, I want the generated routes to follow actual roads, so that patrol vehicles can navigate realistically without crossing buildings or terrain.

#### Acceptance Criteria

1. WHEN a waypoint coordinate is provided THEN the Road Snapping Service SHALL find the nearest road node within a configurable maximum distance threshold
2. WHEN no road node exists within the maximum distance threshold THEN the Road Snapping Service SHALL return an error indicating the waypoint is unreachable
3. WHEN two consecutive waypoints are snapped to road nodes THEN the Road Snapping Service SHALL compute the shortest path between them using the road network
4. WHEN the shortest path is computed THEN the Road Snapping Service SHALL return the complete sequence of road node coordinates forming the path
5. WHEN snapping a waypoint THEN the Road Snapping Service SHALL use Haversine distance for accurate geographic distance calculation

### Requirement 2

**User Story:** As a system integrator, I want the road-snapped routing to integrate seamlessly with existing VRP and RL optimization, so that the overall route quality is maintained while ensuring road connectivity.

#### Acceptance Criteria

1. WHEN VRP optimization produces a route THEN the Route Optimizer SHALL apply road snapping to convert waypoints to road-following paths
2. WHEN RL optimization refines a route THEN the Route Optimizer SHALL ensure all refined waypoints are snapped to the road network
3. WHEN a complete patrol route is generated THEN the Route Optimizer SHALL calculate the actual road distance instead of straight-line distance
4. WHEN multiple path segments are combined THEN the Route Optimizer SHALL ensure continuity at segment boundaries without duplicate nodes

### Requirement 3

**User Story:** As a developer, I want the road snapping algorithm to be efficient and testable, so that it can handle real-time route updates without performance degradation.

#### Acceptance Criteria

1. WHEN finding the nearest road node THEN the Road Snapping Service SHALL use spatial indexing for O(log n) lookup performance
2. WHEN computing shortest paths THEN the Road Snapping Service SHALL use Dijkstra's algorithm with the preprocessed road network
3. WHEN the road network is preprocessed THEN the Road Snapping Service SHALL build a spatial index of all road nodes
4. WHEN serializing a snapped route THEN the Road Snapping Service SHALL produce a JSON structure containing both original waypoints and road-following coordinates

### Requirement 4

**User Story:** As a frontend developer, I want the API to return road-snapped routes with detailed path information, so that I can render realistic patrol paths on the map.

#### Acceptance Criteria

1. WHEN the route optimization API is called THEN the API SHALL return routes with both waypoint coordinates and detailed road path coordinates
2. WHEN returning road path coordinates THEN the API SHALL include the road type for each segment to enable differentiated rendering
3. WHEN a route cannot be fully snapped to roads THEN the API SHALL return partial results with clear indication of which segments failed

### Requirement 5

**User Story:** As a route analyst, I want to compare straight-line distances with actual road distances, so that I can evaluate route efficiency and coverage.

#### Acceptance Criteria

1. WHEN a patrol route is generated THEN the Route Optimizer SHALL calculate and return both straight-line total distance and road-following total distance
2. WHEN calculating road distance THEN the Route Optimizer SHALL sum the weights of all edges in the path segments
3. WHEN the road distance significantly exceeds straight-line distance THEN the Route Optimizer SHALL flag the route for potential optimization review

### Requirement 6

**User Story:** As a technical reviewer, I want comprehensive algorithm documentation with mathematical foundations, so that I can verify the correctness and understand the theoretical basis of the implementation.

#### Acceptance Criteria

1. WHEN the algorithm documentation is created THEN the Documentation SHALL include detailed mathematical formulas for all core algorithms (spatial indexing, shortest path, distance calculation)
2. WHEN describing the road snapping algorithm THEN the Documentation SHALL include the mathematical definition of nearest neighbor search in geographic coordinate space
3. WHEN describing the shortest path algorithm THEN the Documentation SHALL include Dijkstra's algorithm pseudocode with complexity analysis
4. WHEN describing distance calculations THEN the Documentation SHALL include the complete Haversine formula derivation and its application
5. WHEN the implementation is complete THEN the Documentation SHALL be updated in docs/算法技术说明文档.md with the new road snapping algorithm section

### Requirement 7

**User Story:** As a quality assurance engineer, I want the algorithm correctness to be verified through property-based testing, so that I can ensure the implementation matches the mathematical specification.

#### Acceptance Criteria

1. WHEN testing the nearest node finder THEN the Test Suite SHALL verify that the returned node is indeed the closest among all nodes in the network
2. WHEN testing the shortest path algorithm THEN the Test Suite SHALL verify that no shorter path exists between the same endpoints
3. WHEN testing the road snapping process THEN the Test Suite SHALL verify that snapped routes maintain connectivity (each segment's end equals next segment's start)
4. WHEN testing distance calculations THEN the Test Suite SHALL verify Haversine distance satisfies triangle inequality
5. WHEN testing round-trip serialization THEN the Test Suite SHALL verify that serializing and deserializing a snapped route produces an equivalent result



### Requirement 8

**User Story:** As a patrol supervisor, I want to see real-time positions of patrol vehicles on the 3D map, so that I can monitor patrol progress and vehicle status.

#### Acceptance Criteria

1. WHEN the simulation is started THEN the Backend SHALL continuously calculate and broadcast vehicle positions along the patrol route
2. WHEN a vehicle position is updated THEN the Backend SHALL include vehicle_id, latitude, longitude, heading, speed, and status in the update message
3. WHEN a vehicle reaches a waypoint THEN the Backend SHALL update the vehicle status to indicate waypoint arrival
4. WHEN the simulation is running THEN the Backend SHALL update vehicle positions at a configurable interval (default 1 second)
5. WHEN a vehicle completes its route THEN the Backend SHALL either loop the route or stop based on configuration

### Requirement 9

**User Story:** As a frontend developer, I want an API to receive real-time patrol vehicle updates, so that I can render vehicle positions and status on the 3D map.

#### Acceptance Criteria

1. WHEN the frontend connects to the vehicle update endpoint THEN the API SHALL establish a WebSocket or Server-Sent Events connection for real-time updates
2. WHEN a vehicle update is received THEN the Frontend SHALL render the vehicle at the new position with appropriate 3D model orientation
3. WHEN vehicle status changes THEN the Frontend SHALL update the vehicle's visual indicator (color, icon, or label)
4. WHEN the user clicks the simulation start button THEN the Frontend SHALL send a request to start the backend simulation service
5. WHEN the user clicks the simulation stop button THEN the Frontend SHALL send a request to stop the simulation and clear vehicle positions

### Requirement 10

**User Story:** As a system integrator, I want the vehicle simulation to support both simulated and real vehicle data, so that the system can transition from testing to production seamlessly.

#### Acceptance Criteria

1. WHEN the simulation mode is enabled THEN the Backend SHALL generate vehicle positions by interpolating along the patrol route at configured speed
2. WHEN real vehicle data mode is enabled THEN the Backend SHALL accept vehicle position updates from an external data source via REST API
3. WHEN receiving real vehicle data THEN the Backend SHALL validate the data format and broadcast to connected frontends
4. WHEN switching between simulation and real data modes THEN the Backend SHALL maintain the same data format for frontend compatibility
5. WHEN a real vehicle deviates from the planned route THEN the Backend SHALL flag the deviation and continue tracking the actual position

### Requirement 11

**User Story:** As a patrol vehicle operator, I want the simulation to realistically model vehicle movement along roads, so that the visualization accurately represents patrol operations.

#### Acceptance Criteria

1. WHEN simulating vehicle movement THEN the Simulation Service SHALL move vehicles along the road-snapped path coordinates, not straight lines between waypoints
2. WHEN calculating vehicle heading THEN the Simulation Service SHALL compute the bearing from current position to next position on the path
3. WHEN a vehicle is at a road intersection THEN the Simulation Service SHALL smoothly transition the heading to the next road segment direction
4. WHEN configuring simulation speed THEN the Simulation Service SHALL support speeds from 10 km/h to 120 km/h with realistic acceleration and deceleration
5. WHEN the vehicle approaches a waypoint THEN the Simulation Service SHALL optionally pause for a configurable dwell time to simulate patrol activities
