# Requirements Document

## Introduction

本功能旨在优化巡逻车模拟控制的用户界面布局，并实现3D场景中巡逻车实体的实时可视化。主要改进包括：将模拟控制面板整合到左侧工具栏、移除重复的优化路线功能、在2D地图中隐藏巡逻车标记、以及在3D场景中创建动态巡逻车实体。

## Glossary

- **Simulation_Panel**: 巡逻模拟控制面板，用于控制巡逻车模拟的启动、停止和参数设置
- **Sidebar_Toolbar**: 左侧工具栏，包含图层控制、犯罪分析、统计信息等功能按钮
- **Vehicle_Entity**: 3D场景中的巡逻车实体，使用Three.js创建的3D模型
- **WebSocket_Update**: 通过WebSocket实时推送的车辆位置更新数据
- **Route_Optimization**: 路线优化功能，用于生成巡逻路线
- **ThreeJS_3D_Renderer**: Three.js 3D渲染器模块，负责3D场景的渲染

## Requirements

### Requirement 1

**User Story:** As a user, I want the simulation control panel to be integrated into the left sidebar toolbar, so that I can access all controls from a consistent location.

#### Acceptance Criteria

1. WHEN the user clicks the simulation toolbar button THEN THE Sidebar_Panel SHALL display the simulation control panel content
2. WHEN the simulation panel is displayed in the sidebar THEN THE Simulation_Panel SHALL maintain all existing functionality (speed control, loop toggle, start/stop buttons)
3. WHEN the user switches between sidebar panels THEN THE Sidebar_Panel SHALL correctly show/hide the simulation panel content
4. THE Sidebar_Toolbar SHALL include a new toolbar button with patrol car icon for simulation control

### Requirement 2

**User Story:** As a user, I want to avoid confusion from duplicate route optimization buttons, so that I have a clear and simple interface.

#### Acceptance Criteria

1. WHEN the simulation panel is displayed THEN THE Simulation_Panel SHALL NOT include a separate "优化路线" (optimize route) button
2. THE Route_Optimization functionality SHALL only be accessible through the existing "优化路线" button in the analysis panel
3. WHEN the user wants to optimize routes THEN THE user SHALL use the analysis panel's optimize button before starting simulation

### Requirement 3

**User Story:** As a user, I want to see patrol vehicle positions in both 2D and 3D modes, so that I can track patrol progress in any view.

#### Acceptance Criteria

1. WHILE in 2D map mode THEN THE VehicleSimulationManager SHALL render simple tracking markers (dots) on the Leaflet map
2. WHEN vehicle position updates are received in 2D mode THEN THE tracking marker position SHALL update in real-time
3. WHEN switching from 2D to 3D mode THEN THE ThreeJS_3D_Renderer SHALL create vehicle entities for all active vehicles
4. THE 2D tracking marker SHALL be a simple colored dot without complex vehicle icon

### Requirement 4

**User Story:** As a user, I want to see patrol vehicles as 3D entities in the 3D view, so that I can visualize the patrol simulation in an immersive environment.

#### Acceptance Criteria

1. WHEN entering 3D mode with active simulation THEN THE ThreeJS_3D_Renderer SHALL create 3D vehicle entities for each patrol vehicle
2. WHEN vehicle position updates are received via WebSocket THEN THE Vehicle_Entity position SHALL update in real-time
3. WHEN a new vehicle is added to the simulation THEN THE ThreeJS_3D_Renderer SHALL dynamically create a new Vehicle_Entity
4. WHEN a vehicle is removed from the simulation THEN THE ThreeJS_3D_Renderer SHALL remove the corresponding Vehicle_Entity
5. THE Vehicle_Entity SHALL display with a recognizable patrol car appearance (color-coded by status)

### Requirement 5

**User Story:** As a user, I want vehicle status information to be visible in 3D mode, so that I can monitor patrol progress.

#### Acceptance Criteria

1. WHEN hovering over a Vehicle_Entity in 3D mode THEN THE system SHALL display a tooltip with vehicle information (ID, status, speed)
2. WHEN clicking on a Vehicle_Entity THEN THE system SHALL display detailed vehicle information in the info panel
3. THE Vehicle_Entity color SHALL reflect the current vehicle status (patrolling=green, at_waypoint=blue, idle=gray, completed=orange)
