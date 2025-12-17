# Implementation Plan - Crime Data Simulation System

## 项目结构
```
backend/
├── app.py                 # Flask主应用
├── models.py              # 数据模型
├── generator.py           # 犯罪数据生成器
├── repository.py          # 数据库访问层
├── clustering.py          # 聚类分析服务
├── road_network.py        # 道路网络预处理
├── optimizer.py           # 路线优化器
├── routes.py              # API路由
├── requirements.txt       # Python依赖
├── crime_data.db          # SQLite数据库
└── tests/
    ├── test_generator.py
    ├── test_repository.py
    ├── test_clustering.py
    └── test_optimizer.py
```

---

- [x] 1. 项目初始化和基础设施


  - [x] 1.1 创建backend目录结构和requirements.txt


    - 创建backend/目录
    - 添加Flask, flask-cors, scikit-learn, networkx, numpy, hypothesis, pytest依赖
    - _Requirements: 2.1_
  - [x] 1.2 创建Flask应用入口和CORS配置


    - 创建app.py，配置Flask和CORS
    - 注册蓝图路由
    - _Requirements: 2.1_

- [x] 2. 数据模型层


  - [x] 2.1 实现数据模型类


    - 创建models.py
    - 实现CrimeRecord, BoundingBox, ClusterResult, PatrolRoute数据类
    - 实现to_dict()方法，坐标保留6位小数
    - _Requirements: 2.3, 2.5_
  - [ ]* 2.2 编写属性测试：数据模型序列化
    - **Property 5: Data Persistence Round-Trip**
    - **Validates: Requirements 2.3, 2.5**

- [x] 3. 数据库Repository层



  - [x] 3.1 实现CrimeRepository类

    - 创建repository.py
    - 实现init_db()创建表和索引
    - 实现insert_records()批量插入
    - 实现get_all()分页查询
    - _Requirements: 2.1, 2.2, 3.1_

  - [x] 3.2 实现查询过滤方法

    - 实现get_by_bounds()地理范围过滤
    - 实现get_by_type()类型过滤
    - 实现get_by_time_range()时间范围过滤
    - 实现get_statistics()统计聚合
    - _Requirements: 3.2, 3.3, 3.4, 3.5_
  - [x] 3.3 实现删除方法

    - 实现delete_all()删除所有记录
    - 实现delete_by_type()按类型删除
    - _Requirements: 5.1, 5.2, 5.3_
  - [ ]* 3.4 编写属性测试：查询过滤准确性
    - **Property 7: Geographic Filter Accuracy**
    - **Property 8: Type Filter Accuracy**
    - **Property 9: Time Range Filter Accuracy**
    - **Validates: Requirements 3.2, 3.3, 3.4**
  - [ ]* 3.5 编写属性测试：删除操作
    - **Property 12: Delete All Completeness**
    - **Property 13: Delete By Type Selectivity**
    - **Validates: Requirements 5.1, 5.2, 5.3**

- [x] 4. Checkpoint - 确保所有测试通过


  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. 犯罪数据生成器


  - [x] 5.1 实现CrimeDataGenerator类


    - 创建generator.py
    - 定义CRIME_TYPES犯罪类型和权重
    - 实现_generate_coordinates()在边界框内生成坐标
    - 实现_apply_offset()应用随机偏移
    - 实现_select_crime_type()按权重选择类型
    - _Requirements: 1.1, 1.3, 1.4, 1.5_

  - [x] 5.2 实现generate_records()主方法

    - 生成指定数量的犯罪记录
    - 生成时间戳在指定范围内
    - 生成严重程度1-5
    - _Requirements: 1.1, 1.2, 1.6_
  - [ ]* 5.3 编写属性测试：坐标边界约束
    - **Property 1: Generated Coordinates Within Bounds**
    - **Validates: Requirements 1.1, 1.3**
  - [ ]* 5.4 编写属性测试：偏移距离约束
    - **Property 2: Offset Distance Constraint**
    - **Validates: Requirements 1.4**
  - [ ]* 5.5 编写属性测试：犯罪类型有效性
    - **Property 3: Crime Type Validity**
    - **Validates: Requirements 1.5**
  - [ ]* 5.6 编写属性测试：时间戳范围
    - **Property 4: Timestamp Within Range**
    - **Validates: Requirements 1.6**



- [x] 6. Checkpoint - 确保所有测试通过
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. 聚类分析服务



  - [x] 7.1 实现ClusteringService类


    - 创建clustering.py
    - 使用scikit-learn DBSCAN
    - 实现analyze_hotspots()执行聚类
    - 计算聚类中心、半径、密度
    - _Requirements: 4.1, 4.2, 4.3_
  - [ ]* 7.2 编写属性测试：聚类使用偏移坐标
    - **Property 11: Clustering Uses Offset Coordinates**
    - **Validates: Requirements 4.1**

- [x] 8. 道路网络预处理


  - [x] 8.1 实现RoadNetworkPreprocessor类


    - 创建road_network.py
    - 使用NetworkX构建图
    - 实现remove_dead_ends()删除死胡同
    - 实现remove_isolated_components()删除孤立子图
    - 实现simplify_graph()简化图
    - _Requirements: 设计文档-道路网络预处理_
  - [ ]* 8.2 编写单元测试：道路网络预处理
    - 测试死胡同删除
    - 测试孤立子图删除
    - 测试图简化

- [x] 9. 路线优化器（图优化阶段）


  - [x] 9.1 实现RouteOptimizer VRP求解


    - 创建optimizer.py
    - 实现_build_distance_matrix()构建距离矩阵
    - 实现_solve_vrp()求解VRP问题
    - 实现optimize_routes_vrp()生成初始路线
    - _Requirements: 4.1, 4.2_
  - [ ]* 9.2 编写单元测试：VRP求解
    - 测试距离矩阵构建
    - 测试路线生成

- [x] 10. 路线优化器（强化学习阶段）

  - [x] 10.1 实现PatrolRLAgent类

    - 实现状态空间编码
    - 实现动作选择（带掩码）
    - 实现奖励函数（含所有惩罚项）
    - _Requirements: 设计文档-强化学习预防机制_
  - [x] 10.2 实现optimize_routes_rl()方法

    - 基于VRP初始解进行微调
    - 实现回头路检测和惩罚
    - 实现车辆扎堆检测和惩罚
    - 实现热点饥饿度计算
    - _Requirements: 设计文档-奖励函数设计_
  - [x]* 10.3 编写单元测试：强化学习组件

    - 测试奖励函数计算
    - 测试动作掩码

- [x] 11. Checkpoint - 确保所有测试通过
  - Ensure all tests pass, ask the user if questions arise.

- [x] 12. REST API路由



  - [x] 12.1 实现犯罪数据API


    - 创建routes.py
    - POST /api/crime/generate - 生成数据
    - GET /api/crime/records - 查询数据
    - GET /api/crime/statistics - 统计信息
    - DELETE /api/crime/records - 删除数据
    - _Requirements: 1.1, 3.1, 3.5, 5.1_
  - [x] 12.2 实现热点分析API

    - POST /api/hotspots/analyze - 执行聚类
    - GET /api/hotspots - 获取热点
    - _Requirements: 4.1, 4.2, 4.3_

  - [x] 12.3 实现路线优化API


    - POST /api/routes/optimize - 优化路线
    - GET /api/routes - 获取路线
    - _Requirements: 设计文档-路线优化接口_
  - [ ]* 12.4 编写API集成测试
    - 测试所有API端点
    - 测试错误处理

- [ ] 13. 统计聚合属性测试
  - [ ]* 13.1 编写属性测试：统计一致性
    - **Property 10: Statistics Aggregation Consistency**
    - **Validates: Requirements 3.5, 5.4**


  - [ ]* 13.2 编写属性测试：分页一致性
    - **Property 6: Pagination Consistency**
    - **Validates: Requirements 3.1**

- [x] 14. Final Checkpoint - 确保所有测试通过
  - Ensure all tests pass, ask the user if questions arise.
