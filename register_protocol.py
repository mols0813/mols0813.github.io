"""注册自定义协议 jadepage://edit，让网页可以一键唤起本地内容管理服务。

用法: python register_protocol.py          注册（需要管理员权限）
      python register_protocol.py --remove  注销
"""
import os
import sys
import winreg

PROTO = "jadepage"
KEY = r"Software\Classes\%s" % PROTO
CMD = r"Software\Classes\%s\shell\open\command" % PROTO


def launcher_path():
    """返回启动器的绝对路径（bat）。"""
    here = os.path.dirname(os.path.abspath(__file__))
    return os.path.join(here, "启动编辑台.bat")


def register():
    bat = launcher_path()
    if not os.path.exists(bat):
        print("找不到启动器: %s" % bat)
        return 1
    # 协议处理程序：cmd /c ""启动编辑台.bat" "%1""
    command = 'cmd /c ""%s" "%%1""' % bat
    try:
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, KEY) as k:
            winreg.SetValueEx(k, None, 0, winreg.REG_SZ, "URL:Jade Page Protocol")
            winreg.SetValueEx(k, "URL Protocol", 0, winreg.REG_SZ, "")
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, CMD) as k:
            winreg.SetValueEx(k, None, 0, winreg.REG_SZ, command)
    except OSError as e:
        print("注册失败: %s" % e)
        return 1
    print("已注册协议 %s://edit" % PROTO)
    print("现在在任意网页点击 <a href=\"%s://edit\"> 即可唤起本地内容管理。" % PROTO)
    return 0


def remove():
    for path in (CMD, KEY):
        try:
            winreg.DeleteKey(winreg.HKEY_CURRENT_USER, path)
        except OSError:
            pass
    print("已注销协议 %s://edit" % PROTO)
    return 0


if __name__ == "__main__":
    if "--remove" in sys.argv:
        sys.exit(remove())
    sys.exit(register())
