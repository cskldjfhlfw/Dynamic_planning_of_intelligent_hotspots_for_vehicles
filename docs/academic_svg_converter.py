#!/usr/bin/env python3
# -*- coding: utf-8 -*-

import os
import glob
from pathlib import Path

try:
    import cairosvg
except ImportError:
    print("正在安装 cairosvg...")
    os.system("pip install cairosvg")
    import cairosvg

def convert_svg_for_paper(svg_file_path, output_dir, output_size=(1600, 1200)):
    """
    将SVG文件转换为适合学术论文的PNG文件
    - 高分辨率 (1600x1200)
    - 白色背景
    - 适合插入论文
    """
    try:
        # 获取SVG文件名（不包含扩展名）
        svg_name = Path(svg_file_path).stem
        
        # 生成PNG输出路径
        png_output_path = os.path.join(output_dir, f"{svg_name}_academic.png")
        
        # 转换为PNG，添加白色背景和高分辨率
        cairosvg.svg2png(
            url=svg_file_path,
            write_to=png_output_path,
            output_width=output_size[0],
            output_height=output_size[1],
            background_color="white",
            dpi=300  # 300 DPI for print quality
        )
        
        print(f"✓ 转换成功: {os.path.basename(svg_file_path)} -> {os.path.basename(png_output_path)}")
        return True
        
    except Exception as e:
        print(f"✗ 转换失败: {svg_file_path} - 错误: {str(e)}")
        return False

def main():
    print("=" * 60)
    print("学术论文专用SVG转PNG转换器")
    print("=" * 60)
    
    # 设置路径
    current_dir = os.path.dirname(os.path.abspath(__file__))
    svg_source_dir = os.path.join(current_dir, "figures")
    output_dir = r"D:\desk\信息检索OBE"
    
    # 创建输出目录（如果不存在）
    os.makedirs(output_dir, exist_ok=True)
    
    # 查找所有SVG文件
    svg_files = glob.glob(os.path.join(svg_source_dir, "*.svg"))
    
    if not svg_files:
        print(f"在 {svg_source_dir} 目录中没有找到SVG文件")
        return
    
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
        if convert_svg_for_paper(svg_file, output_dir):
            success_count += 1
        else:
            failed_count += 1
    
    print(f"\n转换完成!")
    print(f"成功: {success_count} 个文件")
    print(f"失败: {failed_count} 个文件")
    print(f"\n学术论文格式的PNG文件已保存到: {output_dir}")
    print("文件名格式: [原文件名]_academic.png")

if __name__ == "__main__":
    main()