#!/usr/bin/env python3
# -*- coding: utf-8 -*-

import os
import glob
from pathlib import Path

try:
    import cairosvg
except ImportError:
    print("cairosvg 未安装")
    exit(1)

def convert_renamed_svg_for_paper():
    """转换重命名后的SVG文件为学术论文格式"""
    
    # 设置路径
    figures_dir = r"d:\desk\巡逻车3.0 多智能体动态规划数字孪生\docs\figures"
    output_dir = r"D:\desk\信息检索OBE"
    
    # 创建输出目录（如果不存在）
    os.makedirs(output_dir, exist_ok=True)
    
    # 查找所有SVG文件
    svg_files = glob.glob(os.path.join(figures_dir, "*.svg"))
    
    if not svg_files:
        print(f"在 {figures_dir} 目录中没有找到SVG文件")
        return
    
    print("=" * 60)
    print("重命名后的SVG文件学术论文格式转换器")
    print("=" * 60)
    
    print(f"找到 {len(svg_files)} 个SVG文件:")
    for svg_file in svg_files:
        print(f"  - {os.path.basename(svg_file)}")
    
    print(f"\n转换设置:")
    print(f"  - 分辨率: 1600x1200 (高分辨率)")
    print(f"  - DPI: 300 (打印质量)")
    print(f"  - 背景: 白色")
    print(f"  - 输出目录: {output_dir}")
    
    print("\n开始转换...")
    
    success_count = 0
    failed_count = 0
    
    # 转换每个SVG文件
    for svg_file in svg_files:
        try:
            # 获取SVG文件名（不包含扩展名）
            svg_name = Path(svg_file).stem
            
            # 生成PNG输出路径
            png_output_path = os.path.join(output_dir, f"{svg_name}.png")
            
            # 转换为PNG，添加白色背景和高分辨率
            cairosvg.svg2png(
                url=svg_file,
                write_to=png_output_path,
                output_width=1600,
                output_height=1200,
                background_color="white",
                dpi=300  # 300 DPI for print quality
            )
            
            print(f"✓ 转换成功: {os.path.basename(svg_file)} -> {os.path.basename(png_output_path)}")
            success_count += 1
            
        except Exception as e:
            print(f"✗ 转换失败: {svg_file} - 错误: {str(e)}")
            failed_count += 1
    
    print(f"\n转换完成!")
    print(f"成功: {success_count} 个文件")
    print(f"失败: {failed_count} 个文件")
    print(f"\n学术论文格式的PNG文件已保存到: {output_dir}")

if __name__ == "__main__":
    convert_renamed_svg_for_paper()