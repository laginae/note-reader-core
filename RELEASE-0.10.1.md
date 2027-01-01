# CozyCat Reading Core 0.10.1

- Reconcile Chinese word boundaries across engines and handle missing or oversized native word lengths. Keep real timestamps when a character has zero duration inside a valid word or a separator line is silent.
- Share Markdown visibility boundaries and map repeated text back to verified source positions without marking hidden comments.
- Repair collapsed highlight ranges and clear stale ones after text nodes move or windows change. Changing highlight detail does not change the audio cache key.

The main entry point and runtime dependencies are unchanged.

## 中文

- 兼容不同引擎的中文分词差异和异常词长。单词内个别字符没有时长或分隔行静音时，保留可验证的时间标记。
- 朗读和高亮共用 Markdown 可见范围，按原文位置区分重复内容，不标记隐藏注释。
- 修复重绘后失效的高亮范围，跨窗口或节点移位时清除旧标记。切换高亮模式不会改变音频缓存键。

主入口与运行时依赖保持不变。
