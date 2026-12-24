#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""固件包校验：检查 RK3588 升级包的基本完整性。

用法:
    python verify_image.py firmware/update.img
    python verify_image.py --dir firmware
"""
import argparse
import binascii
import os
import struct
import sys

RK_MAGIC = 0x2DFE2D2D  # Rockchip resource image magic


def check_update_img(path):
    """检查 update.img（容器格式）与其中首个 loader 镜像。"""
    problems = []
    size = os.path.getsize(path)
    print(f"文件: {path}")
    print(f"大小: {size:,} 字节")

    with open(path, "rb") as fh:
        header = fh.read(4)
        if len(header) < 4:
            return ["文件太短，不是有效的升级包"]
        # Rockchip 升级容器：首 4 字节可能是 0x2DFE2D2D 或直接是 RK 头
        if header == struct.pack("<I", RK_MAGIC):
            print("识别为 Rockchip resource 镜像")
        else:
            print(f"首 4 字节: {binascii.hexlify(header).decode()}（未识别为标准 resource 头）")
            problems.append("文件头不是已知的 Rockchip 格式，请确认是否为正确导出包")

    if size < 1024:
        problems.append("文件过小，很可能不完整")
    return problems


def check_rockchip_img(path):
    """检查单个 RKIMG（.img）镜像的 CRC 记录。"""
    problems = []
    size = os.path.getsize(path)
    print(f"文件: {path}")
    print(f"大小: {size:,} 字节")

    with open(path, "rb") as fh:
        head = fh.read(4)
        if head != b"RKIMG":
            problems.append("不是 RKIMG 格式（缺少 RKIMG 魔数），可能是 raw 镜像或已损坏")
            return problems
        fh.seek(0)
        data = fh.read()
        # RKIMG：magic(4) + size(4) + version(4) + merge(4) + time(4) + ...
        crc_pos = 4 + 4 + 4 + 4 + 4 + 20  # 头部到第一个条目前的固定长度
        if crc_pos + 4 > len(data):
            problems.append("头部长度不足，文件可能被截断")
            return problems
        stored_crc = struct.unpack("<I", data[crc_pos:crc_pos + 4])[0]
        actual_crc = binascii.crc32(data[:crc_pos]) & 0xFFFFFFFF
        if stored_crc == actual_crc:
            print(f"头 CRC 校验通过: 0x{actual_crc:08X}")
        else:
            problems.append(f"头 CRC 不匹配：记录 0x{stored_crc:08X}，实际 0x{actual_crc:08X}")
    return problems


def main():
    ap = argparse.ArgumentParser(description="固件包校验")
    ap.add_argument("path", help="升级包文件或目录")
    ap.add_argument("--dir", action="store_true", help="path 是目录，逐个检查")
    args = ap.parse_args()

    targets = []
    if args.dir or os.path.isdir(args.path):
        for name in sorted(os.listdir(args.path)):
            if name.lower().endswith((".img", ".bin")):
                targets.append(os.path.join(args.path, name))
        if not targets:
            print("目录里没有 .img / .bin 文件")
            return 0
    else:
        targets = [args.path]

    failed = 0
    for t in targets:
        print("=" * 60)
        problems = []
        try:
            if os.path.basename(t).lower() == "update.img":
                problems = check_update_img(t)
            else:
                problems = check_rockchip_img(t)
        except OSError as exc:
            problems = [f"读取失败: {exc}"]
        if problems:
            failed += 1
            for p in problems:
                print(f"  [问题] {p}")
        else:
            print("  检查通过")

    print("=" * 60)
    print(f"共 {len(targets)} 个文件，{failed} 个有问题")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
