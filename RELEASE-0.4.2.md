# Note Reader Core 0.4.2

- Share conservative PDF display-block grouping: a side number between two aligned formula rows no longer breaks the block. Unrelated columns and nearby prose are not absorbed.
- Validate optional cached-audio identifiers, digests, part indices and bounded time values; legacy reading positions retain their existing shape.
- Match resume anchors only when unique. Actual digest generation, audio reuse, authorization, scrolling and seeking remain the host's responsibility.
- Zero runtime dependencies, network requests, filesystem access or platform-specific APIs.

## 中文

- 共享 PDF 独立公式归组规则，适用于两行公式之间夹着右侧编号的版式；保留跨栏、间距和正文保护。
- 新增有界音频续听元数据校验与唯一锚点匹配，不改变旧续读记录。
- 缓存音频、生成摘要、授权和跳转均由宿主负责；核心库不保存或发送正文、密钥或音频。
