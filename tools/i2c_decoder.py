#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""I2C 抓包解码：解析 Saleae Logic 导出的 CSV，还原地址与读写时序。

用法:
    python i2c_decoder.py capture.csv
    python i2c_decoder.py capture.csv --filter 0x68
"""
import argparse
import csv
import sys

START = "START"
STOP = "STOP"
DATA = "Data"


def decode_row(row):
    """从 Saleae 导出行里抽出通道号与事件类型。"""
    # 常见列名: Name, Channel, Type, Time [s], Data
    values = list(row.values())
    name = values[0] if values else ""
    kind = values[2] if len(values) > 2 else ""
    time_s = values[3] if len(values) > 3 else ""
    data = values[4] if len(values) > 4 else ""
    return name, kind, time_s, data


def bytes_from(data_str):
    """'0x38 0x0A' -> [0x38, 0x0A]"""
    if not data_str:
        return []
    parts = [p.strip() for p in data_str.replace(",", " ").split() if p.strip()]
    out = []
    for p in parts:
        try:
            out.append(int(p, 16))
        except ValueError:
            pass
    return out


def decode(path, addr_filter=None):
    transactions = []
    current = None

    with open(path, newline="", encoding="utf-8-sig") as fh:
        reader = csv.DictReader(fh)
        if not reader.fieldnames:
            raise ValueError("CSV 没有表头")
        for row in reader:
            name, kind, time_s, data_str = decode_row(row)
            kind = (kind or "").strip().lower()

            if kind == "start":
                current = {"start": time_s, "bytes": [], "channel": name}
            elif kind == "stop":
                if current:
                    current["stop"] = time_s
                    transactions.append(current)
                    current = None
            elif kind == "data" and current is not None:
                current["bytes"].extend(bytes_from(data_str))

    parsed = []
    for t in transactions:
        data = t["bytes"]
        if not data:
            continue
        addr = data[0] >> 1
        is_write = (data[0] & 1) == 0
        payload = data[1:] if len(data) > 1 else []
        item = {
            "channel": t["channel"],
            "start": t["start"],
            "addr": addr,
            "rw": "W" if is_write else "R",
            "len": len(payload),
            "payload": payload,
        }
        if addr_filter is None or addr == addr_filter:
            parsed.append(item)
    return parsed


def main():
    ap = argparse.ArgumentParser(description="I2C 抓包解码")
    ap.add_argument("csv", help="Saleae Logic 导出的 CSV")
    ap.add_argument("--filter", type=lambda s: int(s, 0), help="只看某个设备地址")
    args = ap.parse_args()

    try:
        items = decode(args.csv, args.filter)
    except (OSError, ValueError) as exc:
        print(f"读取失败: {exc}", file=sys.stderr)
        return 2

    if not items:
        print("没有解析到 I2C 事务")
        return 0

    print("=" * 60)
    print(f"解析到 {len(items)} 条 I2C 事务")
    print("=" * 60)
    for it in items:
        payload = " ".join(f"{b:02X}" for b in it["payload"])
        print(f"[{it['start']:>12}] ch={it['channel'][:18]:<18} addr=0x{it['addr']:02X} "
              f"{it['rw']} len={it['len']:<3} {payload}")
    print("=" * 60)
    addrs = sorted({it["addr"] for it in items})
    print(f"出现过的设备地址: {', '.join('0x%02X' % a for a in addrs)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
