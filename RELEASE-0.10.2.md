# CozyCat Reading Core 0.10.2

- Share Markdown fence checks and front matter detection so the readers can distinguish inline code and horizontal rules from block delimiters.
- Reject non-integer highlight offsets. Register a new highlight layer only after its first range is accepted.
- No new runtime dependencies.

## 中文

- 统一代码围栏与文首属性的判断，区分行内代码、分隔线和真正的块边界。
- 跳过非整数高亮偏移，首次添加文本范围成功后才注册高亮层。
- 未新增运行时依赖。
