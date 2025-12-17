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

def convert_svg_to_png(svg_file_path, output_dir, output_size=(1200, 900)):
    """
    将SVG文件转换为适合论文的PNG文件（带白色背景）
    
    Args:
        svg_file_path: SVG文件路径
        output_dir: 输出目录
        output_size: 输出图片尺寸 (width, height)
    """
    try:
        # 获取SVG文件名（不包含扩展名）
        svg_name = Path(svg_file_path).stem
        
        # 生成PNG输出路径
        png_output_path = os.path.join(output_dir, f"{svg_name}.png")
        
        # 转换为PNG，添加白色背景
        cairosvg.svg2png(
            url=svg_file_path,
            write_to=png_output_path,
            output_width=output_size[0],
            output_height=output_size[1],
            background_color="white"
        )
        
        print(f"✓ 转换成功: {svg_file_path} -> {png_output_path}")
        return True
        
    except Exception as e:
        print(f"✗ 转换失败: {svg_file_path} - 错误: {str(e)}")
        return False

def main():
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
    
    print("\n开始转换...")
    
    success_count = 0
    failed_count = 0
    
    # 转换每个SVG文件
    for svg_file in svg_files:
        if convert_svg_to_png(svg_file, output_dir):
            success_count += 1
        else:
            failed_count += 1
    
    print(f"\n转换完成!")
    print(f"成功: {success_count} 个文件")
    print(f"失败: {failed_count} 个文件")
    print(f"PNG文件已保存到: {output_dir}")

if __name__ == "__main__":
    main()