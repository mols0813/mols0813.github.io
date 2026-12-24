#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""编码器信号质量分析：从采集的 A/B 波形算正交度、周期抖动、丢数率。

输入 CSV 需含列: time(s), a, b  —— a/b 为 0/1 电平。
用法:
    python encoder_analyzer.py capture.csv
    python encoder_analyzer.py capture.csv --plot
"""
import argparse
import csv
import math
import sys


def load_rows(path):
    rows = []
    with open(path, newline="", encoding="utf-8-sig") as fh:
        reader = csv.DictReader(fh)
        if not reader.fieldnames:
            raise ValueError("CSV 没有表头")
        names = {n.strip().lower(): n for n in reader.fieldnames}
        tcol = next((names[k] for k in ("time", "time_s", "t") if k in names), None)
        acol = next((names[k] for k in ("a", "ch_a", "a_ch") if k in names), None)
        bcol = next((names[k] for k in ("b", "ch_b", "b_ch") if k in names), None)
        if not (tcol and acol and bcol):
            raise ValueError(f"需要 time/a/b 三列，实际表头: {reader.fieldnames}")
        for r in reader:
            try:
                rows.append((float(r[tcol]), int(float(r[acol])), int(float(r[bcol]))))
            except (TypeError, ValueError):
                continue
    return rows


def edges(rows):
    """返回 (A 上升沿列表, B 上升沿列表)，值为时间戳。"""
    a_edges, b_edges = [], []
    for i in range(1, len(rows)):
        t, a, b = rows[i]
        pa, pb = rows[i - 1][1], rows[i - 1][2]
        if pa == 0 and a == 1:
            a_edges.append(t)
        if pb == 0 and b == 1:
            b_edges.append(t)
    return a_edges, b_edges


def phase_error(ta, tb, period):
    """B 滞后 A 的相位（度），理想为 90°。"""
    if period <= 0:
        return None
    lag = (tb - ta) % period
    return math.degrees(lag)


def analyze(rows):
    a_edges, b_edges = edges(rows)
    if len(a_edges) < 2:
        raise ValueError("A 相上升沿太少，采样长度或阈值可能不对")

    periods = [a_edges[i + 1] - a_edges[i] for i in range(len(a_edges) - 1)]
    avg_period = sum(periods) / len(periods)
    jitter = [abs(p - avg_period) for p in periods]
    max_jitter = max(jitter)
    rms_jitter = math.sqrt(sum(j * j for j in jitter) / len(jitter))

    # 丢数：周期明显超过平均值（2 倍以上）且不是倍频边界
    dropped = sum(1 for p in periods if p > avg_period * 1.6)

    # 相位误差
    errs = []
    for i in range(min(len(a_edges), len(b_edges)) - 1):
        e = phase_error(a_edges[i], b_edges[i], avg_period)
        if e is not None:
            errs.append(e)
    avg_err = sum(errs) / len(errs) if errs else None
    orthogonality = abs(90 - avg_err) if avg_err is not None else None

    # 频率与分辨率
    freq = 1.0 / avg_period if avg_period > 0 else 0.0

    return {
        "samples": len(rows),
        "a_edges": len(a_edges),
        "b_edges": len(b_edges),
        "avg_period": avg_period,
        "freq": freq,
        "max_jitter": max_jitter,
        "rms_jitter": rms_jitter,
        "jitter_pct": (rms_jitter / avg_period * 100) if avg_period else 0,
        "dropped": dropped,
        "drop_rate": dropped / len(periods) * 100 if periods else 0,
        "avg_phase_err": avg_err,
        "orthogonality": orthogonality,
    }


def main():
    ap = argparse.ArgumentParser(description="编码器信号质量分析")
    ap.add_argument("csv", help="采集的 CSV（time,a,b）")
    ap.add_argument("--plot", action="store_true", help="画出波形与误差分布")
    args = ap.parse_args()

    try:
        rows = load_rows(args.csv)
    except (OSError, ValueError) as exc:
        print(f"读取失败: {exc}", file=sys.stderr)
        return 2
    if len(rows) < 4:
        print("数据太少，无法分析", file=sys.stderr)
        return 2

    r = analyze(rows)
    print("=" * 52)
    print("编码器信号质量分析")
    print("=" * 52)
    print(f"采样点数      : {r['samples']}")
    print(f"A/B 上升沿    : {r['a_edges']} / {r['b_edges']}")
    print(f"平均周期      : {r['avg_period'] * 1e6:.3f} us")
    print(f"估算频率      : {r['freq']:.1f} Hz")
    print(f"周期抖动(RMS) : {r['rms_jitter'] * 1e6:.3f} us ({r['jitter_pct']:.3f}%)")
    print(f"最大抖动      : {r['max_jitter'] * 1e6:.3f} us")
    print(f"疑似丢数      : {r['dropped']} 次 ({r['drop_rate']:.2f}%)")
    if r['avg_phase_err'] is not None:
        print(f"平均相位误差  : {r['avg_phase_err']:.2f}°")
        print(f"正交度偏差    : {r['orthogonality']:.2f}° (理想 0°)")
        if r['orthogonality'] > 10:
            print("  → 正交度偏差偏大，检查 A/B 相位与探头延时")
    else:
        print("相位误差      : 无法计算（A/B 边沿数不足）")
    print("=" * 52)

    if args.plot:
        try:
            import matplotlib.pyplot as plt
        except ImportError:
            print("未安装 matplotlib，跳过绘图（pip install matplotlib）")
            return 0
        t = [row[0] for row in rows]
        a = [row[1] for row in rows]
        b = [row[2] for row in rows]
        fig, axes = plt.subplots(2, 1, figsize=(11, 6))
        axes[0].plot(t, a, label="A", linewidth=0.8)
        axes[0].plot(t, b, label="B", linewidth=0.8)
        axes[0].set_ylabel("level")
        axes[0].legend(loc="upper right")
        axes[0].grid(alpha=.3)
        axes[0].set_title(f"Encoder waveform, avg period {r['avg_period'] * 1e6:.2f} us")
        if r["avg_phase_err"] is not None:
            axes[1].hist([phase_error(a_edges, b_edges, r["avg_period"])
                           for a_edges, b_edges in zip([x for x in a_edges], [x for x in b_edges])][:1000],
                          bins=30)
            axes[1].set_title(f"Phase error distribution (avg {r['avg_phase_err']:.2f}°)")
            axes[1].set_xlabel("deg")
            axes[1].grid(alpha=.3)
        fig.tight_layout()
        out = "encoder_analysis.png"
        fig.savefig(out, dpi=130)
        print(f"图表已保存: {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
