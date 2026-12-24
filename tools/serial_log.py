#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""串口日志采集：循环读取并按时间戳落盘。

用法:
    python serial_log.py --port COM3 --baud 115200 --out run.log
    python serial_log.py --list
"""
import argparse
import datetime
import sys
import time

try:
    import serial
except ImportError:
    print("缺少 pyserial，请先执行: pip install pyserial", file=sys.stderr)
    raise SystemExit(1)


def list_ports():
    try:
        from serial.tools import list_ports
    except ImportError:
        print("缺少 pyserial", file=sys.stderr)
        raise SystemExit(1)
    ports = list(list_ports.comports())
    if not ports:
        print("没有发现串口设备")
        return
    print(f"{'端口':<12}{'描述':<40}{'硬件 ID'}")
    for p in ports:
        print(f"{p.device:<12}{(p.description or '')[:38]:<40}{(p.hwid or '')[:60]}")


def stamp():
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:-3]


def main():
    ap = argparse.ArgumentParser(description="串口日志采集")
    ap.add_argument("--port", help="串口，如 COM3 或 /dev/ttyUSB0")
    ap.add_argument("--baud", type=int, default=115200)
    ap.add_argument("--out", help="日志输出文件，缺省只打印到屏幕")
    ap.add_argument("--duration", type=float, default=0, help="采集时长（秒），0 表示一直采集")
    ap.add_argument("--list", action="store_true", help="列出可用串口后退出")
    args = ap.parse_args()

    if args.list:
        list_ports()
        return

    if not args.port:
        ap.error("需要 --port 参数，或用 --list 查看可用串口")

    try:
        ser = serial.Serial(args.port, args.baud, timeout=0.2)
    except serial.SerialException as exc:
        print(f"打不开串口 {args.port}: {exc}", file=sys.stderr)
        raise SystemExit(1)

    print(f"开始采集 {args.port} @ {args.baud}，Ctrl+C 结束")
    out = open(args.out, "w", encoding="utf-8", errors="replace") if args.out else None
    start = time.time()
    try:
        while True:
            waiting = ser.read(ser.in_waiting or 1)
            if waiting:
                text = waiting.decode("utf-8", errors="replace").rstrip("\r\n")
                for line in text.split("\n"):
                    line = line.rstrip("\r")
                    if not line:
                        continue
                    record = f"[{stamp()}] {line}"
                    print(record)
                    if out:
                        out.write(record + "\n")
                        out.flush()
            if args.duration and (time.time() - start) >= args.duration:
                break
    except KeyboardInterrupt:
        print("\n采集结束")
    finally:
        ser.close()
        if out:
            out.close()
            print(f"日志已保存到 {args.out}")


if __name__ == "__main__":
    main()
