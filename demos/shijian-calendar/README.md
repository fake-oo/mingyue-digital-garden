# 时笺 · 桌面日历

一个无需安装依赖的本地桌面日历。双击 `start-calendar.cmd` 会以独立窗口打开，并自动停靠在主屏右上角。

## 功能

- 月视图切换、回到今天
- 点选任意日期填写内容，输入后自动保存
- 日历格内显示内容摘要
- 本月记录与今日概览
- 导出、导入 JSON 备份
- 数据仅保存在当前浏览器的本地存储中

## 使用

1. 双击 `start-calendar.cmd`。
2. 拖动窗口边缘即可调整大小。
3. 点选一个日期，输入安排、灵感或备忘。
4. 切换月份或关闭窗口后，内容仍会保留。

默认窗口尺寸为 `520×800`。也可以直接运行 `launch-top-right.ps1` 并传入自定义尺寸，例如：

```powershell
powershell.exe -ExecutionPolicy Bypass -File .\launch-top-right.ps1 -Width 680 -Height 860
```

如果系统没有 Edge 或 Chrome，脚本会改用默认浏览器打开。
