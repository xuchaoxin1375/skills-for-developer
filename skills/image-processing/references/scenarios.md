# 三类场景配方

所有命令都以仓库内 `scripts/imgtool.py` 为主入口；先把 `<...>` 换成实际路径。Windows 下同样使用
正斜杠与引号，PowerShell 可直接执行。

## 一、个人图库/照片归档

目标通常是“原图别丢、派生物省空间、分享前不带 GPS”。不要用一次批量覆盖把原图换掉。

### 推荐流程

```bash
# 1. 盘点：格式、尺寸、帧数、EXIF/GPS、扩展名一致性
python -X utf8 scripts/imgtool.py inspect <photos> --recurse

# 2. 先生成一份高质量派生物到独立目录（不覆盖原图）
python -X utf8 scripts/imgtool.py compress <photos> \
  -o <photos-web> \
  --format webp \
  --quality-rule "0,200,88;200,1000,82;1000,100000,76" \
  --max-size 2560x2560 \
  --recurse \
  --report <photos-web-report.csv>
```

要点：

- 保留原始文件（JPEG/HEIC/PNG 等）作为母版；`<photos-web>` 只放发布/浏览用的派生物。
- 默认会清 EXIF/GPS。若归档依赖拍摄日期，选一种可恢复的做法：
  - 目录或文件名保留日期；
  - 用 `--keep-exif` 保留元数据，但分享前另用支持选择性删除的工具去掉 GPS；
  - 在外部清单/数据库记录日期，不依赖图片内元数据。
- HEIC 输入先安装 `pillow-heif`；产出 WebP/JPEG 供跨设备查看，原 HEIC 保留。
- 大体量照片先按年份/相册分批跑，`--workers 4` 起步；机械硬盘或网络盘不要开高并发。
- 先抽 10–20 张不同内容（人像、夜景、文字、纯色）试压，确认 q82–88 下没有明显涂抹，再全量。

### 验收

```bash
# 产物数量、格式、尺寸、EXIF/GPS 状态
python -X utf8 scripts/imgtool.py inspect <photos-web> --recurse

# 对比原图与派生物的总体积（按平台选择）
# PowerShell: (Get-ChildItem <photos> -Recurse -File | Measure-Object Length -Sum).Sum
# Linux/Git Bash: du -sb <photos>；macOS: du -sk <photos>（单位 KB）
```

- 数量：派生物数量 + 跳过原因应与原图清单对得上；动图、损坏图、扩展名不一致项单独处理。
- 画质：人像看皮肤/发丝，风景看天空渐变与树叶，文字图看边缘；不要只看缩略图。
- 回退：确认派生物可打开后再考虑删除原图；删除前保留清单或校验和。

## 二、Web 静态资源

目标通常是“页面加载快、清晰度够、服务器按正确 MIME 返回”。原图留在源码/素材库，部署目录只放派生物。

### 目录与尺寸策略

```text
assets/images/            # 原图/设计稿，不直接部署
dist/images/              # 构建产物：按用途分目录
  hero/
  products/
  thumbs/
```

- 首屏/Banner：按设计稿最大显示宽度生成，常见 1920–2560；`--quality 82` 左右，先保分辨率。
- 商品/内容图：最长边 1200–1600；`--quality auto` 或 q75–80。
- 缩略图：按列表实际显示宽度生成 300–600；不要拿首屏大图缩到列表里再靠浏览器缩放。
- 透明 UI/图标：WebP 无损或 PNG；不要转 JPEG。

### 命令

```bash
# 首屏图：保分辨率，控制质量
python -X utf8 scripts/imgtool.py compress <assets>/hero \
  -o <dist>/images/hero \
  --format webp --quality 82 --max-size 2560x2560 --recurse --report <report-hero.csv>

# 商品/内容图：按体积分档 + 限制最长边
python -X utf8 scripts/imgtool.py compress <assets>/products \
  -o <dist>/images/products \
  --format webp --quality auto --max-size 1600x1600 --recurse --report <report-products.csv>

# 缩略图：从原图重新生成，避免从已压缩图二次压缩
python -X utf8 scripts/imgtool.py compress <assets>/products \
  -o <dist>/images/thumbs \
  --format webp --quality 75 --max-size 480x480 --recurse --report <report-thumbs.csv>
```

需要 AVIF 时，把 `--format avif` 单独跑一条，保留 WebP/JPEG 回退。AVIF 编码明显更慢，
先对首屏和重点图启用，不要一上来全站替换。

### 命名、后缀与服务器

- 默认保持文件名不变，只换扩展名；如果站点/数据库/模板已经引用旧路径，改名或换后缀会造成 404。
  先导出旧→新路径映射，或只做“同后缀重压”。
- 不要用假后缀（`.jpg` 里放 WebP）来省事。服务器常按扩展名发 `Content-Type`，加上
  `X-Content-Type-Options: nosniff` 或 CDN 校验时会直接坏掉；本地看图器、图片搜索、上传接口也可能拒绝。
- 部署后直接看响应头与浏览器渲染：

```bash
curl -I https://<site>/<path>/<image>.webp
```

- 需要 `srcset`/`sizes`/`<picture>` 的多尺寸交付，按 `adaptive-responsive-guide` 的响应式图片规则做；
  本 skill 只负责生成合格的单个文件。
- 用 OSS/CDN 的图片处理参数（缩放、转码、质量）能覆盖的，优先在边缘处理，避免为每个尺寸预生成一整套；
  参数与回退同样按 `adaptive-responsive-guide` 的国内 OSS 说明核对。

### 验收

- `--report` 中失败/跳过为 0 或有明确原因；总量下降但重点图没有过度缩小。
- 浏览器打开真实页面：首屏、列表、详情各看一张；确认没有模糊、拉伸、透明变黑、方向错误。
- `curl -I` 确认 `Content-Type` 与扩展名一致；CDN 缓存刷新后再看。
- 如果站点已有图片库/数据库引用，先抽查旧路径仍可访问，再切换模板。

## 三、文档、截图与素材整理

目标是“文字清楚、体积合理、尺寸不虚高”。截图和图表默认走无损，不要用 JPEG。

### 截图

```bash
# 先裁剪到实际内容，再按显示宽度缩小；PNG 只做无损优化
python -X utf8 scripts/imgtool.py compress <screenshots> \
  -o <screenshots-out> \
  --format png \
  --max-size 1600x1600 \
  --recurse \
  --report <report-screenshots.csv>

# 需要更小且能接受无损 WebP 时
python -X utf8 scripts/imgtool.py compress <screenshots> \
  -o <screenshots-webp> \
  --format webp --lossless \
  --max-size 1600x1600 --recurse
```

- 截图先裁掉无关边栏/空白，再缩放；裁剪的收益通常大于调 quality。
- 深色模式截图与浅色模式分开验收，避免压缩后暗部细节糊成一片。
- 需要放大的局部（报错文字、表格数字）单独裁切，不要靠整图放大。
- 文档里的图片加 `width/height` 或 `aspect-ratio`，避免加载抖动；这属于文档/前端实现，不在压缩脚本内。

### 图表、图标、Logo

- 能提供 SVG 的图标/Logo 优先 SVG；需要位图时用 PNG/WebP 无损。
- 图表导出优先原始分辨率 PNG；不要先转 JPEG 再放回文档。
- 透明背景的 Logo 不要转 JPEG；需要 JPEG 时明确背景色（`--flatten-color`）。

### 验收

- 在 100% 缩放下看文字边缘、细线、表格框；有模糊就回到 PNG/WebP 无损。
- 对比处理前后体积；如果无损优化没有变小，保留原文件即可，不必强求。
- 文档发布后打开实际页面/PDF，确认图片没有被拉伸、裁切或模糊。

## 备用工具配方

Pillow 打不开、CMYK 偏色、或需要逐格式极限压缩时，才切到以下工具。先拿一张样本试跑并验收。

### ffmpeg（通用输入、快速批处理）

```bash
ffmpeg -i <input> \
  -vf "scale='min(1600,iw)':'min(1600,ih)':force_original_aspect_ratio=decrease" \
  -c:v libwebp -quality 80 -compression_level 6 -preset picture \
  -map_metadata -1 -loop 0 <output.webp>
```

- `force_original_aspect_ratio=decrease` 只缩不放；`scale` 表达式里的 `min` 保证不放大。
- `-quality` 是 libwebp 选项；`-compression_level` 0–6；`-preset` 可选 `picture/photo/drawing/icon/text`。
- `-map_metadata -1` 清元数据；要保留就删掉并确认方向/ICC。
- 输入 GIF 时默认只取首帧；保留动画要另走 `-loop 0` 与帧处理，先确认帧数与时长。
- HEIC/AVIF 能否读取决于 ffmpeg 构建；先用样本试跑，不要假设。

### ImageMagick（CMYK、复杂格式）

```bash
magick <input> -auto-orient -resize '1600x1600>' -strip -quality 82 <output.webp>
```

- `-auto-orient` 应用 EXIF 方向；`-strip` 会连 ICC 一起删。需要色彩保真时显式保留/转换 profile。
- CMYK 图不要用 Pillow 硬转；ImageMagick 带源/目标 ICC 的流程更可靠。
- 批量循环仍建议包一层脚本，保留失败项与报告。

### cwebp（WebP 逐格式精调）

```bash
cwebp -q 80 -m 6 -preset photo -metadata none <input> -o <output.webp>
```

- `-metadata none` 清元数据；`-metadata all` 保留。
- 透明图确认 alpha 未被拍平；文字图改用无损（`-lossless`）再比较。
