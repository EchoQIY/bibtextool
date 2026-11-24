# 本目录存放 DBLP 本地数据文件

## 1. 数据源文件（需自行下载）

请用真实浏览器下载 DBLP 完整 XML dump，放到本目录：

```
主站：https://dblp.org/xml/dblp.xml.gz
镜像（通常免 Anubis，更稳）：https://dblp.uni-trier.de/xml/dblp.xml.gz
```

支持的文件名（后端按顺序查找）：

- `dblp.xml`
- `dblp.xml.gz`
- `dblp-2025-01-01.xml`
- `dblp-2025-01-01.xml.gz`

> `dblp.xml.gz` 压缩后约 1.1 GB。

## 2. 索引库（自动生成）

后端首次启动会流式解析上面的 XML 文件，生成 SQLite 索引库 **`dblp_index.db`**：

- 包含 1314 万+ 条记录，含 FTS5 全文索引，约 **10 GB**
- 首次建库约需 **7 分钟**，之后每次启动**秒级复用**
- 更换/更新 XML 文件后，删除旧的 `dblp_index.db` 并重启后端即可重建

> 索引库是派生文件，可随时删除重建（数据源始终是上面的 XML 文件）。

## 3. 数据更新（保持最新）

- 数据版本取自 XML 根元素 `mdate`（缺失时回退为文件修改时间）
- 前端顶部横幅显示数据快照日期，超过 7 天会提醒更新
- 更新方式：重新下载 `dblp.xml.gz` 覆盖本目录同名文件，删除 `dblp_index.db`，重启后端

> DBLP 的 `dblp.xml.gz` 是整包覆盖式更新（无增量），约 1.1 GB/次。
> 数据遵循 DBLP 开放数据许可（CC0 1.0）。
