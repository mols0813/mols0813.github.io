#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""串口调试助手：多串口收发 + HEX + 定时发送 + 日志落盘。

用法:
    python serial_debugger.py --port COM3 --baud 115200
    python serial_debugger.py --list
依赖: pip install pyserial
"""
import argparse
import datetime
import queue
import sys
import threading
import tkinter as tk
from tkinter import ttk, filedialog, messagebox

try:
    import serial
    import serial.tools.list_ports
except ImportError:
    print("缺少 pyserial，请先执行: pip install pyserial", file=sys.stderr)
    raise SystemExit(1)


class SerialWorker(threading.Thread):
    """后台读线程，持续把收到的数据塞进队列。"""

    def __init__(self, port, baud):
        super().__init__(daemon=True)
        self.ser = serial.Serial(port, baud, timeout=0.2)
        self.q = queue.Queue()
        self.stop_flag = False

    def run(self):
        while not self.stop_flag:
            try:
                waiting = self.ser.in_waiting
                data = self.ser.read(waiting or 1)
                if data:
                    self.q.put(data)
            except (serial.SerialException, OSError):
                break

    def close(self):
        self.stop_flag = True
        try:
            self.ser.close()
        except Exception:
            pass


class App:
    def __init__(self, root, port, baud):
        self.root = root
        self.root.title("串口调试助手")
        self.root.geometry("900x620")
        self.worker = None
        self.log_lines = []
        self.auto_send = False
        self.auto_interval = 1000
        self.hex_mode = False

        self._build(port, baud)
        self.root.after(80, self._pump)

    def _build(self, port, baud):
        top = ttk.Frame(self.root, padding=6)
        top.pack(fill="x")

        ttk.Label(top, text="端口").pack(side="left")
        self.port_box = ttk.Combobox(top, width=14)
        self.port_box.pack(side="left", padx=4)
        self.port_box["values"] = [p.device for p in serial.tools.list_ports.comports()]
        self.port_box.set(port or (self.port_box["values"][0] if self.port_box["values"] else "COM3"))

        ttk.Label(top, text="波特率").pack(side="left", padx=(12, 0))
        self.baud_box = ttk.Combobox(top, width=10, values=["9600", "115200", "230400", "460800", "921600"])
        self.baud_box.pack(side="left", padx=4)
        self.baud_box.set(str(baud))

        ttk.Button(top, text="打开", command=self.open_port).pack(side="left", padx=4)
        ttk.Button(top, text="关闭", command=self.close_port).pack(side="left")
        self.hex_check = ttk.Checkbutton(top, text="HEX 收发", command=self.toggle_hex)
        self.hex_check.pack(side="left", padx=12)

        mid = ttk.Frame(self.root, padding=6)
        mid.pack(fill="both", expand=True)
        self.text = tk.Text(mid, wrap="none", font=("Consolas", 10))
        sy = ttk.Scrollbar(mid, orient="vertical", command=self.text.yview)
        self.text.configure(yscrollcommand=sy.set)
        self.text.pack(side="left", fill="both", expand=True)
        sy.pack(side="right", fill="y")

        bottom = ttk.Frame(self.root, padding=6)
        bottom.pack(fill="x")
        self.send_box = ttk.Entry(bottom)
        self.send_box.pack(side="left", fill="x", expand=True)
        ttk.Button(bottom, text="发送", command=self.send).pack(side="left", padx=4)
        ttk.Button(bottom, text="清空", command=self.clear).pack(side="left")
        ttk.Button(bottom, text="保存日志", command=self.save_log).pack(side="left", padx=4)

        auto = ttk.Frame(self.root, padding=6)
        auto.pack(fill="x")
        self.auto_var = tk.BooleanVar(value=False)
        ttk.Checkbutton(auto, text="定时发送", variable=self.auto_var,
                        command=self.toggle_auto).pack(side="left")
        ttk.Label(auto, text="间隔(ms)").pack(side="left", padx=(12, 0))
        self.auto_ms = ttk.Entry(auto, width=8)
        self.auto_ms.insert(0, "1000")
        self.auto_ms.pack(side="left", padx=4)
        ttk.Button(auto, text="保存日志为…", command=self.save_log).pack(side="right")

        self.status = ttk.Label(self.root, text="未连接", padding=4)
        self.status.pack(fill="x")

    def toggle_hex(self):
        self.hex_mode = self.hex_check.instate()[0]

    def toggle_auto(self):
        self.auto_send = self.auto_var.get()
        if self.auto_send:
            try:
                self.auto_interval = max(50, int(self.auto_ms.get()))
            except ValueError:
                self.auto_interval = 1000
            self._schedule_auto()

    def _schedule_auto(self):
        if self.auto_send and self.worker:
            self.send()
            self.root.after(self.auto_interval, self._schedule_auto)

    def open_port(self):
        if self.worker:
            messagebox.showinfo("提示", "串口已打开")
            return
        try:
            self.worker = SerialWorker(self.port_box.get(), int(self.baud_box.get()))
            self.worker.start()
            self.status.config(text=f"已连接 {self.port_box.get()} @ {self.baud_box.get()}")
        except Exception as exc:
            messagebox.showerror("打开失败", str(exc))

    def close_port(self):
        if self.worker:
            self.worker.close()
            self.worker = None
            self.status.config(text="未连接")

    def _pump(self):
        if self.worker:
            while True:
                try:
                    data = self.worker.q.get_nowait()
                except queue.Empty:
                    break
                text = data.decode("utf-8", errors="replace")
                self._append(text)
        self.root.after(80, self._pump)

    def _append(self, text):
        stamp = datetime.datetime.now().strftime("%H:%M:%S.%f")[:-3]
        for line in text.splitlines():
            record = f"[{stamp}] {line}"
            self.log_lines.append(record)
            self.text.insert("end", record + "\n")
        self.text.see("end")

    def send(self):
        if not self.worker:
            messagebox.showinfo("提示", "请先打开串口")
            return
        payload = self.send_box.get()
        if not payload:
            return
        try:
            if self.hex_mode:
                clean = payload.replace(" ", "").replace("0x", "")
                data = bytes.fromhex(clean)
            else:
                data = payload.encode("utf-8")
            self.worker.ser.write(data)
        except Exception as exc:
            messagebox.showerror("发送失败", str(exc))

    def clear(self):
        self.text.delete("1.0", "end")
        self.log_lines.clear()

    def save_log(self):
        path = filedialog.asksaveasfilename(defaultextension=".log", filetypes=[("日志", "*.log")])
        if not path:
            return
        with open(path, "w", encoding="utf-8") as fh:
            fh.write("\n".join(self.log_lines))
        messagebox.showinfo("已保存", path)


def main():
    ap = argparse.ArgumentParser(description="串口调试助手")
    ap.add_argument("--port")
    ap.add_argument("--baud", type=int, default=115200)
    ap.add_argument("--list", action="store_true")
    args = ap.parse_args()

    if args.list:
        for p in serial.tools.list_ports.comports():
            print(f"{p.device:<12}{p.description}")
        return

    root = tk.Tk()
    try:
        ttk.Style(root).theme_use("vista")
    except Exception:
        pass
    App(root, args.port, args.baud)
    root.mainloop()


if __name__ == "__main__":
    main()
