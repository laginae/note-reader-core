# Note Reader Core 0.4.3

- Concise math distinguishes numeric choices from intervals, and parenthesized superscript labels from ordinary powers.
- Both readers now use the same rules for grouping numbered equations and keeping equation references in prose.
- New PDF helpers separate side-by-side keywords and abstracts, match vector labels to drawing operations, and reconstruct table rows from cell boundaries when the evidence is clear.
- This is a library update for developers. It does not open files, call speech services or change saved preferences. The Obsidian plugins bundle the library.

## 中文

- 简洁模式区分数字取值列表与连续区间，带括号的单值上标不再一律读成次方。
- 两端共用编号公式归组和正文式号引用规则。
- 新增 PDF 版面工具：分开并排的关键词与摘要，依据绘图记录识别图内标签，在单元格边界明确时还原表格行列。
- 核心库不打开文件、不调用语音接口、不修改用户设置。Obsidian 插件已内置核心库，无需单独安装。
