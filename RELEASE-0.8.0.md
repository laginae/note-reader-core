# CozyCat Reading Core 0.8.0

- Use the same source offsets for Markdown selections, hidden comments and chapter boundaries. Treat extracted PDF, HTML and OCR text as visible text, not as Markdown.
- Improve mixed-language math, fraction order, PDF drawing and table detection, and transcript checks for numbers.
- Share sleep timers, gain estimation, media controls and speech request helpers across readers. The host remains responsible for consent, devices, network access and storage.

## 中文

- Markdown 选区、注释过滤和章节定位共用原文位置。PDF、HTML 和 OCR 提取的可见文字不再按 Markdown 注释处理。
- 改进中英混排公式、分数读法、PDF 图形与表格识别，以及数字转写核对。
- 统一睡眠定时、音量估算、媒体控制和语音请求辅助逻辑。授权、设备、网络和存储仍由使用核心库的应用管理。
