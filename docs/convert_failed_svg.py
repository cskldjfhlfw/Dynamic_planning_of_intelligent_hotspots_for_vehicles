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

def convert_single_svg():
    """转换修复后的algorithm-flowchart.svg文件"""
    
    # 设置路径
    svg_file_path = r"D:\desk\巡逻车3.0 多智能体动态规划数字孪生\docs\figures\algorithm-flowchart.svg"
    output_dir = r"D:\desk\信息检索OBE"
    
    try:
        # 生成PNG输出路径
        svg_name = Path(svg_file_path).stem
        png_output_path = os.path.join(output_dir, f"{svg_name}.png")
        
        # 转换为PNG
        cairosvg.svg2png(
            url=svg_file_path,
            write_to=png_output_path,
            output_width=800,
            output_height=600
        )
        
        print(f"✓ 转换成功: algorithm-flowchart.svg -> {png_output_path}")
        return True
        
    except Exception as e:
        print(f"✗ 转换失败: {svg_file_path} - 错误: {str(e)}")
        return False

if __name__ == "__main__":
    print("转换修复后的SVG文件...")
    success = convert_single_svg()
    if success:
        print("算法流程图转换完成！")
    else:
        print("转换失败，请检查错误信息。")