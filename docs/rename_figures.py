#!/usr/bin/env python3
# -*- coding: utf-8 -*-

import os
import shutil

def rename_svg_files():
    """根据图片内容重命名SVG文件为中文名称"""
    
    # 设置目录
    figures_dir = r"d:\desk\巡逻车3.0 多智能体动态规划数字孪生\docs\figures"
    
    # 定义重命名映射 (原文件名 -> 新中文文件名)
    rename_mapping = {
        "system-architecture.svg": "01-系统架构图.svg",
        "data-flow.svg": "02-数据处理流水线.svg", 
        "algorithm-flowchart.svg": "03-路线优化算法流程图.svg",
        "module-dependency.svg": "04-模块依赖关系图.svg",
        "api-sequence.svg": "05-API交互时序图.svg",
        "dbscan-algorithm.svg": "06-DBSCAN聚类算法示意图.svg",
        "vrp-optimization.svg": "07-车辆路径问题优化过程.svg",
        "road-snapping.svg": "08-道路网络匹配过程.svg",
        "3d-visualization.svg": "09-3D数字孪生可视化架构.svg"
    }
    
    print("=" * 60)
    print("SVG文件重命名工具")
    print("=" * 60)
    
    os.chdir(figures_dir)
    
    renamed_count = 0
    not_found_count = 0
    
    for old_name, new_name in rename_mapping.items():
        old_path = os.path.join(figures_dir, old_name)
        new_path = os.path.join(figures_dir, new_name)
        
        if os.path.exists(old_path):
            try:
                os.rename(old_path, new_path)
                print(f"✓ 重命名成功: {old_name} -> {new_name}")
                renamed_count += 1
            except Exception as e:
                print(f"✗ 重命名失败: {old_name} -> {new_name} - 错误: {str(e)}")
        else:
            print(f"✗ 文件不存在: {old_name}")
            not_found_count += 1
    
    print(f"\n重命名完成!")
    print(f"成功重命名: {renamed_count} 个文件")
    print(f"文件不存在: {not_found_count} 个文件")
    
    # 显示重命名后的文件列表
    print(f"\n重命名后的文件列表:")
    svg_files = [f for f in os.listdir(figures_dir) if f.endswith('.svg')]
    svg_files.sort()
    
    for i, filename in enumerate(svg_files, 1):
        print(f"  {i:2d}. {filename}")

if __name__ == "__main__":
    rename_svg_files()