# Note Reader Core 0.4.4

This patch builds on [0.4.3](https://github.com/laginae/note-reader-core/releases/tag/0.4.3). A repeated value in a long numeric table no longer prevents the reader from skipping that table. If an identical line appears outside the table, or if matching lines require different readings, the reader keeps the original text. Partial ranges still cannot expand into a whole table.

## 中文

本版补充了 0.4.3 的表格识别规则。长数字表内部出现相同数值时，仍可按设置跳过整张表。若表外有同名文字，或相同的行需要不同读法，则保留原文。只选中部分内容不会扩展成整张表。
