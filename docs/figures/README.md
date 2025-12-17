# 论文图表目录 (Paper Figures)

本目录包含符合顶会论文标准的SVG矢量图表，采用简洁的黑白灰配色方案。

## 图表列表

| 图号 | 文件名 | 描述 |
|------|--------|------|
| Fig. 1 | `system-architecture.svg` | 系统架构图 - 三层架构设计 |
| Fig. 2 | `data-flow.svg` | 数据处理流水线与数据模型 |
| Fig. 3 | `algorithm-flowchart.svg` | 路线优化算法流程图 |
| Fig. 4 | `module-dependency.svg` | 模块依赖关系图 |
| Fig. 5 | `api-sequence.svg` | API交互时序图 |
| Fig. 6 | `dbscan-algorithm.svg` | DBSCAN聚类算法示意图 |
| Fig. 7 | `vrp-optimization.svg` | VRP优化过程图 |
| Fig. 8 | `road-snapping.svg` | 道路吸附过程图 |
| Fig. 9 | `3d-visualization.svg` | 3D数字孪生可视化架构 |

## 设计规范

- **配色方案**: 黑白灰为主，符合学术论文标准
  - 主色: #333333 (深灰)
  - 次色: #666666, #999999
  - 填充: #f0f0f0, #e8e8e8, #d0d0d0
  - 背景: #ffffff

- **字体**: Times New Roman (serif)
- **格式**: SVG矢量图，可无损缩放
- **尺寸**: 适合单栏/双栏论文排版

## 使用方式

### 在LaTeX中使用
```latex
\begin{figure}[htbp]
  \centering
  \includesvg[width=\columnwidth]{figures/system-architecture}
  \caption{System Architecture of Digital Twin-based Patrol Route Planning System}
  \label{fig:architecture}
\end{figure}
```

### 在HTML中使用
```html
<figure>
  <img src="figures/system-architecture.svg" alt="System Architecture">
  <figcaption>Fig. 1. System Architecture</figcaption>
</figure>
```

### 转换为PDF/PNG
```bash
# 使用Inkscape转换
inkscape system-architecture.svg --export-pdf=system-architecture.pdf
inkscape system-architecture.svg --export-png=system-architecture.png --export-dpi=300
```

## 图表说明

### Fig. 1 - 系统架构图
展示三层架构：前端可视化层、后端服务层、数据存储层，以及各层之间的通信方式。

### Fig. 2 - 数据流水线
展示从犯罪数据生成到车辆模拟的完整数据处理流程，包含四个核心数据模型的定义。

### Fig. 3 - 算法流程图
详细展示路线优化算法的执行流程，包括DBSCAN聚类、VRP初始化、2-opt改进和道路吸附。

### Fig. 4 - 模块依赖图
展示后端和前端模块之间的依赖关系，体现低耦合的模块化设计。

### Fig. 5 - API时序图
展示客户端与服务器之间的典型交互序列，包括REST API调用和WebSocket实时推送。

### Fig. 6 - DBSCAN算法
左侧展示空间聚类的可视化效果，右侧展示算法伪代码。

### Fig. 7 - VRP优化
展示从初始分配到最近邻启发式再到2-opt改进的完整优化过程。

### Fig. 8 - 道路吸附
对比直线路径和吸附到道路网络后的实际路径。

### Fig. 9 - 3D可视化
展示数字孪生3D场景的图层组成和渲染架构。
