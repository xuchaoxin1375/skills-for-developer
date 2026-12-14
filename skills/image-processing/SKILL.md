---
name: image-processing
description: >
  图片格式转换与压缩：批量转 WebP/AVIF/JPEG/PNG、等比缩放、清除 EXIF/GPS、体积守卫与验收，
  覆盖图库归档、Web 静态资源、文档/截图整理；含 Pillow CLI、ffmpeg 备用路径与质量分档，
  以及透明/动图/CMYK/后缀与 MIME 陷阱。用于图片太大、压到多少、批量转 webp/avif、
  照片归档省空间、截图优化、EXIF 去除、压缩后画质验收等请求。图片生成、UI 截图验收、
  响应式 srcset 与页面图片加载归邻近 skill；音频/视频转码不适用。
---

# 图片处理与压缩

## 适用范围

处理本地图片文件：格式转换、批量压缩、等比缩小、元数据清理与结果验收。入口是
[scripts/imgtool.py](scripts/imgtool.py)（Python + Pillow）；ffmpeg、ImageMagick、cwebp 等
只在格式兼容、CMYK 或逐格式调参时作备用，不作为第二套并行流程。

不处理以下相邻问题：

- 图片生成、素材风格与视觉方向：`distinctive-design-director` / `frontend-design`。
- UI 截图验收、页面视觉缺陷：`frontend-qa`。
- 页面 `srcset`/`sizes`、LCP/CLS 与响应式图片加载：`adaptive-responsive-guide`。
- 商品图下载、采集与站点批量处理：`product-crawl-workflow` / `resilient-browser-fetch`。
- 音频/视频转码与分离：`audio-stem-separation`。

“图片处理”不等于“页面图片优化”：本 skill 负责把文件压小、转对格式、清掉不该带的元数据；
浏览器最终如何选图和加载由前端规则决定。

## 先决策：格式与策略

不要默认“全部转 WebP”。先按用途定目标，再选质量与尺寸。

| 场景 | 主输出 | 质量与尺寸 | 关键点 |
| --- | --- | --- | --- |
| Web 商品图、内容配图 | WebP；更小可选 AVIF | q70–82，最长边约 1200–1600 | 保留 JPEG 回退；不要压掉广告图/首屏图分辨率 |
| Web 透明 UI、图标、Logo | WebP 无损或 PNG | 无损，按显示尺寸 | 转 JPEG 会把透明区拍成背景色 |
| 首屏大图、Banner | WebP/AVIF + JPEG 回退 | q75–85，1920–2560 或按设计稿 | 先确认设计分辨率，不盲目缩到 1600 |
| 个人图库、照片归档 | 保留原图 + WebP/AVIF 派生物 | q80–88 | 不反复有损重压；需要日期/GPS 时显式保留 |
| 截图、文档、图表 | PNG 或 WebP 无损 | 按实际显示宽度，不放大 | 有损 JPEG 会把文字边缘压糊 |
| 聊天/兼容交付 | JPEG 或 WebP | q80–85，最长边 2048 左右 | JPEG 兼容性最好；透明图先拍平 |
| 长期归档 | 原图或高质量 JPEG；JXL 可选 | 近无损 | JXL 仍有浏览器/搜索缺口，不作为唯一副本 |

质量数字是起点，不是验收标准：同一 q 值在不同内容（人脸、渐变、文字、纹理）上观感差异很大。
先压 2–3 张代表图，按“体积目标 + 目视 + 必要时 SSIM/PSNR”定档，再跑全量。

## 工作流程

1. **盘点**：先跑 `inspect`，确认格式、尺寸、帧数、EXIF/GPS/ICC，以及“扩展名与实际格式是否一致”。
   分组统计能避免把截图、透明图、动图混进同一条有损压缩命令。
2. **定目标**：按上表选主格式、质量区间、最长边和体积预算；明确哪些文件不能缩放（广告图、
   首屏图、需要印刷/放大的原图）。个人图库默认只生成派生物，不覆盖原图。
3. **试压**：挑 2–3 张代表图单独处理，检查产物尺寸、体积、透明/方向/文字清晰度；记录命令与参数。
4. **批量**：输出到独立目录，开 `--report` 留逐项结果；先用小批量或 `--dry-run` 核对路径映射，
   再扩大到全量。并发按磁盘与 CPU 情况设，不盲目拉满。
5. **验收**：对比处理前后总量、成功率与跳过原因；抽查产物可打开、方向正确、透明仍在、
   元数据符合预期；Web 资源再看浏览器实际渲染与响应头 MIME。确认后再考虑删除原图。

## CLI 入口

脚本带 PEP 723 元数据，有 uv 时可直接运行并自动准备 Pillow：

```bash
uv run scripts/imgtool.py inspect <images> --recurse
uv run scripts/imgtool.py compress <images> -o <out-dir> --format webp --quality auto --max-size 1600x1600 --recurse
```

没有 uv 时用项目 venv 或已隔离的解释器，再安装依赖（Linux 系统 Python 可能受 PEP 668 保护，
不要用 `--break-system-packages` 绕过）：

```bash
python -m pip install "Pillow>=11.3"
python -X utf8 scripts/imgtool.py inspect <images> --recurse
python -X utf8 scripts/imgtool.py compress <images> -o <out-dir> --format webp --quality auto --max-size 1600x1600 --recurse --report <report.csv>
```

常见用法：

```bash
# 只盘点，不改文件
python -X utf8 scripts/imgtool.py inspect <images> --recurse

# 批量转 WebP，限制最长边，写 CSV 报告
python -X utf8 scripts/imgtool.py compress <images> -o <out-dir> --format webp --quality auto --max-size 1600x1600 --recurse --report <report.csv>

# 截图/界面图：PNG + 只优化压缩，不做有损
python -X utf8 scripts/imgtool.py compress <screenshots> -o <out-dir> --format png --recurse

# 沿用源格式重压（JPEG 仍是 JPEG，PNG 仍是 PNG）
python -X utf8 scripts/imgtool.py compress <images> -o <out-dir> --format keep --quality auto --recurse

# 明确允许替换源文件；格式变化时会删除原文件
python -X utf8 scripts/imgtool.py compress <images> --in-place --format keep --quality auto
```

参数以 `--help` 为准。最常用的只有几组：

| 参数 | 作用 |
| --- | --- |
| `--format webp/avif/jpeg/png/keep` | 目标格式；`keep` 沿用源格式 |
| `--quality 1-100` / `--quality auto` | 固定质量或按体积分档 |
| `--quality-rule` | 自定义分档，如 `0,200,88;200,1000,82;1000,100000,76` |
| `--max-size WxH` | 等比缩小到不超过该尺寸，不放大 |
| `-o/--output-dir` | 输出目录；目录输入默认同级 `<name>-compressed`，单文件默认 `<stem>.<目标后缀>`（与源同名时加 `-compressed`） |
| `--in-place` | 允许替换源文件；与 `-o` 互斥 |
| `--report` | 逐项 CSV，含状态、前后体积、尺寸与备注 |
| `--min-kb` / `--skip-format` | 跳过小文件或指定源格式 |
| `--max-pixels` | 覆盖 Pillow 像素保护上限，0 关闭（仅可信文件） |
| `--lossless` | WebP/PNG 无损；JPEG/AVIF 不适用 |
| `--fake-extension` | 受限选项：WebP 内容沿用源后缀，默认关闭 |
| `--first-frame` | 多帧图只处理首帧；默认跳过动图 |

## 默认策略

- **安全输出**：默认写到独立目录或独立文件名，不覆盖源文件；`--in-place` 必须显式给出。
- **体积守卫**：只有产物确实更小才落盘；没有变小就跳过并保留原文件。需要强制保留时加 `--allow-bigger`。
- **元数据**：默认清除 EXIF/GPS，保留 ICC 色彩配置；EXIF 方向会先应用到像素，避免“转完图躺倒”。
  需要拍摄参数或日期时加 `--keep-exif`；对外分享的图默认不要带 GPS。
- **透明**：WebP/PNG/AVIF 保留 alpha；转 JPEG 时按 `--flatten-color` 拍平，默认白色。
- **动图**：默认跳过，避免把 GIF/动态 WebP 静默压成首帧；确实只要静态图时用 `--first-frame`。
  要保留动画，用 ffmpeg 或 `img2webp`/`gif2webp` 专门处理，并单独验收帧数与时长。
- **质量分档**：`auto` 采用“小图高质量、大图低质量”的体积分档（0–50KB q75、50–100KB q60、
  100–200KB q45、200KB+ q30，缩放后再补 5）。这套规则来自商品图批量压缩实践，适合先缩放再转 WebP
  的场景；人像、风光、文字图直接用 q30 往往过糊，改用 `--quality 80–88` 或更保守的 `--quality-rule`。
- **不反复有损压缩**：JPEG→JPEG、WebP→WebP 每次都会再损失一代；能从原图重出就从原图重出，
  不要在多条流水线里来回转。
- **原图是回退**：批量覆盖或删除原图前先确认派生物可用；图库归档至少保留一份原始文件。

## 常见坑

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 转完方向躺倒/镜像 | 只读写了像素，没处理 EXIF Orientation | CLI 默认先 `exif_transpose`；自写脚本也要先应用方向再清元数据 |
| 透明区变黑/变白块 | JPEG 不支持 alpha，直接 `convert("RGB")` | 先按背景色拍平；需要透明就输出 PNG/WebP |
| 颜色明显偏 | CMYK 图只做模式转换，没做 ICC 色彩管理 | 保留原图或用 ImageMagick/专业工具带源/目标 profile 转换；不要用 Pillow 硬转 |
| 浏览器能看，本地看图/服务器报错 | `.jpg` 里实际是 WebP（假后缀） | 默认不要伪装后缀；必须用时确认服务器 MIME 与校验链路，且保留可回退副本 |
| 动图变静态 | GIF/动态 WebP 只保存了首帧 | 默认跳过；保留动画用 ffmpeg/gif2webp，并验收帧数、循环与时长 |
| 文件明明存在却处理失败 | 图片被看图软件/编辑器占用（Windows 常见） | 关闭占用程序后重跑；工具用临时文件 + 原子替换避免半成品 |
| 产物更大 | 原图已高度优化，或 WebP 对这张图不划算 | 体积守卫会跳过；不要为“格式正确”强行增大体积 |
| 压缩后文字发糊 | 截图/图表用了有损 JPEG 或过低 q | 截图走 PNG/WebP 无损；文字图不要用 q30 档 |
| 批量处理到一半中断 | 输出目录混入输入、重复目标或磁盘满 | 先 `--dry-run` 看路径映射；输出与输入分开；保留报告定位失败项 |

更多机制、格式参数和边界见 [格式与质量](references/formats-and-quality.md) 与
[常见坑与验证](references/pitfalls.md)。

## 自检

- [ ] 目标格式与用途匹配：照片不用 PNG 存、截图不用 JPEG 有损、透明图没转 JPEG？
- [ ] 尺寸只缩不放，广告图/首屏图没有误缩？
- [ ] 质量档经过代表图目视确认，不是只看体积？
- [ ] 默认安全输出；覆盖/删除原图有明确授权和回退？
- [ ] EXIF 方向已应用；GPS/EXIF 的保留或清除符合用途？
- [ ] 透明、动图、CMYK、扩展名与实际格式不一致的输入已单独处理？
- [ ] 报告中的失败与跳过项有原因，失败没有当成成功？

## 验证协议

1. 处理前 `inspect` 记录基线：数量、格式分布、尺寸、动图、EXIF/GPS、扩展名不一致项。
2. 小样本试压后重新 `inspect` 产物：格式、尺寸、帧数、alpha、方向、EXIF 是否符合预期。
3. 目视抽查代表图；Web 图片在真实浏览器打开，确认渲染与响应头 MIME，而不只看本地文件。
4. 核对批次汇总与 `--report` CSV：成功、跳过、失败数量，前后总体积，失败原因可重跑。
5. 图库/批量覆盖场景先校验产物可打开、数量与抽样一致，再决定是否删除原图；删除前保留清单或校验和。

## 参考

- [格式选择与质量参数](references/formats-and-quality.md)：JPEG/PNG/WebP/AVIF/HEIC/JXL/GIF 的取舍、质量区间、
  兼容性与体积目标。
- [三类场景配方](references/scenarios.md)：图库归档、Web 静态资源、截图/文档的具体命令与目录策略。
- [常见坑与验证](references/pitfalls.md)：EXIF、ICC/CMYK、透明、动图、假后缀、MIME、Windows 占用、
  破图与验收方法。
