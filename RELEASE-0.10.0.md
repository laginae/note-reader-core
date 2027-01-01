# CozyCat Reading Core 0.10.0

- Validate timing metadata and map it back to the supplied text. Missing or inconsistent data does not generate estimated word times.
- Add optional `/word-sync`, `/speech-timing`, `/word-paint` and `/pdf-words` modules for experimental word highlighting, including Chinese word grouping and text-layer ranges.
- Keep the existing entry point and runtime dependencies unchanged. The host owns playback, permissions and any network calls.

## 中文

- 校验语音时间信息并映射回原文。时间缺失或不一致时，不按字数估算。
- 新增实验性逐词高亮所需的可选模块，支持中文词组、Markdown 原文位置和 PDF 文字层范围。
- 主入口和运行时依赖不变。播放、授权和网络请求仍由宿主负责。
