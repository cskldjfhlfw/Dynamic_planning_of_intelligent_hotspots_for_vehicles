# Requirements Document

## Introduction

本系统是一个犯罪信息模拟生成后端服务，基于Python Flask框架和SQLite数据库构建。系统将生成模拟犯罪数据，包含原始经纬度坐标和偏移后的经纬度坐标（用于隐私保护或数据脱敏），以及犯罪类型等字段。这些数据将用于后续的犯罪热点聚类分析，并为多智能体动态规划算法中的巡逻车路线优化提供数据支撑。

## Glossary

- **Crime Record**: 犯罪记录，包含犯罪事件的时间、地点、类型等信息
- **Original Coordinates**: 原始经纬度坐标，表示犯罪事件的真实发生位置
- **Offset Coordinates**: 偏移后经纬度坐标，对原始坐标进行随机偏移处理后的坐标，用于数据脱敏
- **Crime Type**: 犯罪类型，如盗窃、抢劫、诈骗等分类
- **Hotspot**: 犯罪热点，通过聚类算法识别的高犯罪率区域
- **Coordinate Offset**: 坐标偏移量，用于生成偏移坐标的随机位移值
- **Bounding Box**: 边界框，定义数据生成的地理范围
- **Crime Data Service**: 本系统的后端服务模块
- **SQLite Database**: 轻量级关系型数据库，用于存储犯罪记录

## Requirements

### Requirement 1

**User Story:** As a system administrator, I want to configure and generate simulated crime data, so that I can create realistic test datasets for patrol route optimization.

#### Acceptance Criteria

1. WHEN the Crime Data Service receives a generation request with count and bounding box parameters THEN the Crime Data Service SHALL generate the specified number of crime records within the geographic bounds
2. WHEN generating crime records THEN the Crime Data Service SHALL assign each record a unique identifier
3. WHEN generating original coordinates THEN the Crime Data Service SHALL ensure all coordinates fall within the specified bounding box
4. WHEN generating offset coordinates THEN the Crime Data Service SHALL apply a random offset within a configurable maximum distance from the original coordinates
5. WHEN generating crime types THEN the Crime Data Service SHALL randomly select from a predefined list of crime categories with configurable probability weights
6. WHEN generating timestamps THEN the Crime Data Service SHALL create realistic datetime values within a specified time range
7. IF the generation request contains invalid parameters THEN the Crime Data Service SHALL return an error response with descriptive message

### Requirement 2

**User Story:** As a system administrator, I want to store crime data in a SQLite database, so that I can persist and query the data efficiently.

#### Acceptance Criteria

1. WHEN the Crime Data Service initializes THEN the Crime Data Service SHALL create the SQLite database and required tables if they do not exist
2. WHEN crime records are generated THEN the Crime Data Service SHALL persist all records to the database in a single transaction
3. WHEN storing a crime record THEN the Crime Data Service SHALL store original latitude, original longitude, offset latitude, offset longitude, crime type, timestamp, and severity level
4. WHEN a database operation fails THEN the Crime Data Service SHALL rollback the transaction and return an error response
5. WHEN serializing crime records to JSON THEN the Crime Data Service SHALL format coordinates with 6 decimal places precision

### Requirement 3

**User Story:** As a data analyst, I want to query crime data through REST API endpoints, so that I can retrieve data for analysis and visualization.

#### Acceptance Criteria

1. WHEN a client requests all crime records THEN the Crime Data Service SHALL return a paginated list of records in JSON format
2. WHEN a client requests crime records within a geographic area THEN the Crime Data Service SHALL return only records whose offset coordinates fall within the specified bounds
3. WHEN a client requests crime records by type THEN the Crime Data Service SHALL return only records matching the specified crime type
4. WHEN a client requests crime records within a time range THEN the Crime Data Service SHALL return only records with timestamps within the specified range
5. WHEN a client requests crime statistics THEN the Crime Data Service SHALL return aggregated counts grouped by crime type

### Requirement 4

**User Story:** As a patrol route optimizer, I want to retrieve crime hotspot data, so that I can use it for multi-agent path planning algorithms.

#### Acceptance Criteria

1. WHEN a client requests hotspot analysis THEN the Crime Data Service SHALL perform spatial clustering on the offset coordinates
2. WHEN clustering is performed THEN the Crime Data Service SHALL return cluster centers with their associated crime counts
3. WHEN returning hotspot data THEN the Crime Data Service SHALL include the cluster radius and density information
4. WHEN no sufficient data exists for clustering THEN the Crime Data Service SHALL return an empty result with appropriate status message

### Requirement 5

**User Story:** As a system administrator, I want to manage crime data through API endpoints, so that I can maintain the database.

#### Acceptance Criteria

1. WHEN a client sends a delete request for all records THEN the Crime Data Service SHALL remove all crime records from the database
2. WHEN a client sends a delete request for records by type THEN the Crime Data Service SHALL remove only records matching the specified crime type
3. WHEN a delete operation completes THEN the Crime Data Service SHALL return the count of deleted records
4. WHEN a client requests database statistics THEN the Crime Data Service SHALL return total record count, date range, and type distribution
