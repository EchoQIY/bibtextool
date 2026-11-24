# DBLP 文献管理 & BibTeX 生成工具

利用 DBLP 检索文献，批量加入列表，一键导出标准 BibTeX 文件。提供 Web 版与 Windows 桌面版两种使用方式。

## 使用教程

### 环境要求

- Node.js 18+
- 浏览器（用于下载 DBLP 数据文件）

### 快速开始

```bash
# 1. 安装前端依赖
npm install

# 2. 安装后端依赖
cd server && npm install && cd ..

# 3. 添加数据库（见下方「如何添加数据库」）

# 4. 启动（后端 :8787 + 前端 :5173）
npm run dev
```

启动后浏览器打开前端页面，输入关键词即可检索文献：

- 支持 `title:` / `author:` / `year:` 前缀检索
- 结果多选「加入列表」，自动去重
- 点击「生成 BibTeX」预览并下载 `.bib` 文件
- 设置里可配置引用键规则和导出字段

### Windows 桌面版

```bash
# 本地开发预览（Electron 加载本地后端 + 前端）
npm run electron:dev

# 打包 Windows 安装包（NSIS，输出到 release-build/）
npm run dist
```

桌面版安装后即可使用，无需手动启动前后端。

## 如何添加数据库

工具基于 DBLP 的本地 XML 数据文件工作，需要先准备数据源。

### 1. 下载 DBLP 数据文件

用**真实浏览器**下载 DBLP 完整 XML dump（约 1.1 GB，需真实浏览器以通过 DBLP 的反爬验证）：

- 主站：https://dblp.org/xml/dblp.xml.gz
- 镜像（通常更稳）：https://dblp.uni-trier.de/xml/dblp.xml.gz

### 2. 放置数据文件

将下载的 `dblp.xml.gz` 放入 `server/data/` 目录：

```
server/data/dblp.xml.gz
```

### 3. 首次建库

启动后端后，工具会自动流式解析 `dblp.xml.gz`，生成 SQLite 索引库 `dblp_index.db`（约 10 GB，首次建库约需几分钟），之后每次启动秒级复用。

### 更新数据

重新下载最新 `dblp.xml.gz` 覆盖原文件，删除旧的 `dblp_index.db`，重启后端即可重建。

## 开源协议

本项目代码采用 [MIT License](LICENSE) 开源。

数据来自 [DBLP](https://dblp.org)，遵循其开放数据许可（[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)）。
