# 格式选择与质量参数

## 格式总表

| 格式 | 适合 | 透明/动画 | 浏览器兼容 | 体积与质量 | 主要限制 |
| --- | --- | --- | --- | --- | --- |
| JPEG | 照片、复杂色彩、兼容交付 | 无透明；无动画 | 全平台 | q75–85 通常够用；90+ 明显变大 | 有损；文字/线条易糊；反复重压会累积损失 |
| PNG | 截图、图表、图标、需要无损的图 | 支持 alpha；支持 APNG（少用） | 全平台 | 无损；`optimize` + `compress_level=9` 可再小一些 | 照片体积大；不适合当相册主格式 |
| WebP | Web 照片、商品图、透明 UI | 支持 alpha；支持动画 | Chrome 32+、Edge 18+、Firefox 65+、Safari 14+ | 有损 q70–82；无损适合图标/截图 | 极老客户端可能不支持；有损仍有代际损失 |
| AVIF | 追求更小体积的 Web 图、HDR/广色域素材 | 支持 alpha；支持动画 | Chrome 85+、Edge 121+、Firefox 93+、Safari 16.4+ | 同观感下常比 WebP 更小；编码慢 | 编码/解码成本高；老客户端与部分 CMS/CDN 不支持 |
| JPEG XL | 高质量归档、无损转码、渐进加载 | 支持 alpha；支持动画 | Chrome 155+、Firefox 158+、Safari 17+（静态，部分能力）；Edge 不支持 | 高保真压缩强，JPEG 可无损转码 | 覆盖仍不完整；Google 图片搜索不索引；不作为唯一副本 |
| HEIC/HEIF | iPhone 拍摄、Apple 生态内查看 | 支持 alpha/多图 | 不宜直接用于 Web | 高效，但兼容性差 | 需要 `pillow-heif` 或系统工具；先转 JPEG/WebP 再发布 |
| GIF | 简单动图、老系统兼容 | 支持动画；仅 256 色 | 全平台 | 体积效率低 | 不适合照片；转 WebP/AVIF 动画通常更小 |
| TIFF/BMP | 中间处理、印刷/扫描、无损交换 | TIFF 可多页/透明 | 不宜直接用于 Web | 常很大；TIFF 可用 deflate 压缩 | 浏览器支持差；发布前转 WebP/JPEG/PNG |

兼容性数字是 2026-12 的桌面端起点，移动端与旧系统会更保守；上线前按目标用户复核
[caniuse](https://caniuse.com/) 与项目分析数据。JPEG XL 的浏览器支持在 2026 年 10 月刚发生变化，
版本推进快，不能把“最新 Chrome 支持”当成“所有用户都能看”。

实践上，PNG 截图/图形转 WebP 往往收益最大；已经是 WebP/AVIF 的图再压一次通常收益有限，
先 `inspect` 看体积与内容再决定，不要为了“统一格式”把所有图再走一遍有损编码。

## 质量参数怎么用

q 值不是跨格式可比的：AVIF q60 的观感可能接近 WebP q75，JPEG q85 与 WebP q85 也不是一回事。
先定格式，再按该格式的代表图试压。

| 工具/格式 | 常用参数 | 说明 |
| --- | --- | --- |
| Pillow WebP 有损 | `quality=70..82`、`method=6` | `method` 越高越慢、通常越小；`lossless=True` 时质量参数基本失效 |
| Pillow WebP 无损 | `lossless=True` | 适合 UI、图标、文字截图；照片通常比有损大很多 |
| Pillow JPEG | `quality=75..85`、`optimize=True`、`progressive=True` | 渐进式 JPEG 让加载更平滑；`optimize` 多花一点 CPU |
| Pillow PNG | `optimize=True`、`compress_level=9` | 只影响压缩，不改像素；调色板/低色数图更小 |
| Pillow AVIF | `quality=50..70`、`speed=4..8` | `speed` 越低越慢、通常质量/体积更好；Pillow 只写 8-bit AVIF |
| ffmpeg libwebp | `-quality 70..85`、`-compression_level 6`、`-preset picture/photo` | `-quality` 是 libwebp 选项；`-preset` 按内容选 |
| ImageMagick | `-quality 75..85`、`-strip` | `-strip` 会连 ICC 一起删；需要色彩保真时显式保留/转换 profile |
| cwebp | `-q 70..85`、`-m 6`、`-preset photo` | 逐格式精调时用；批量仍建议统一入口 |

## 按体积分档的 auto 规则

`imgtool.py` 的 `--quality auto` 采用以下规则（单位 KB，按缩放后的估算体积）：

| 估算体积 | quality | 缩放后补正 |
| --- | --- | --- |
| 0–50 | 75 | +5 |
| 50–100 | 60 | +5 |
| 100–200 | 45 | +5 |
| 200+ | 30 | +5 |

这套规则来自“商品图先缩到约 1000×800 再转 WebP”的批量实践，目标是控制页面体积，不是保住原图细节。
它不适合直接套在人像、风光、文字密集图或需要保留细节的母版上。

按用途选择：

```bash
# Web 商品图/内容图：沿用激进分档，但先限制尺寸
--quality auto --max-size 1600x1600

# 照片/人像/细节图：更保守的固定质量
--quality 82

# 个人图库：按体积温和分档
--quality-rule "0,200,88;200,1000,82;1000,100000,76"

# 截图/文字：无损，不参与 quality 分档
--format webp --lossless
```

## 尺寸与体积预算

- **只缩不放**：按显示宽度 × DPR 估目标尺寸；桌面内容图常见 1200–1600，首屏图 1920–2560，
  缩略图 300–600。超过设计需要的分辨率只是浪费带宽。
- **先缩放再编码**：先 resize 再压，比压完再缩更省体积、画质更好。
- **不要对所有图套同一最长边**：广告图、Logo、二维码、需要放大的商品细节图不能按普通配图缩。
- **体积预算按图片角色定**，不要用一个“全站 100KB”拍死。粗略起点（仅作试压起点）：

| 角色 | 常见显示宽 | 体积起点 | 备注 |
| --- | --- | --- | --- |
| 缩略图/列表图 | 200–400 | 15–50KB | WebP q70–78 |
| 商品/内容图 | 800–1200 | 50–200KB | WebP q72–82；AVIF 可更小 |
| 首屏/Banner | 1600–2560 | 150–400KB | 先保分辨率，再调质量；按设计稿确认 |
| 截图/图表 | 实际宽度 | 100–500KB | PNG/WebP 无损；文字优先 |
| 头像/图标 | 64–256 | 5–30KB | 透明用 WebP/PNG；图标可 SVG 则不位图 |

这些数字会随内容复杂度大幅波动；以代表图实测为准，不把表格当硬门槛。

## 元数据、方向与颜色

- **EXIF Orientation**：手机照片常带方向标记。处理顺序必须是“读像素 → 应用方向 → 缩放/编码 → 按需清元数据”。
  只删 EXIF 不应用方向，图会在浏览器/看图器里躺倒或镜像。
- **GPS 与隐私**：对外发布、聊天发送、上传第三方前默认清除 GPS；需要保留拍摄地点时单独决策。
- **日期与相机参数**：清 EXIF 会丢拍摄时间。图库归档如依赖日期，保留 EXIF 或用文件时间/目录/数据库另存。
- **ICC**：广色域照片带 ICC 时，默认保留；清掉 ICC 可能让颜色在支持色彩管理的浏览器里变淡/偏色。
  需要“绝对干净”的 Web 图时，先转 sRGB 再清 ICC，而不是直接删。
- **CMYK**：Pillow 的 CMYK→RGB 只是模式转换，不是色彩管理，印刷图可能明显偏色。
  用 ImageMagick 等带 profile 的工具转换，或保留原图交给专业流程。
- **16-bit/高动态范围**：转 8-bit JPEG/WebP/AVIF 会丢精度；需要保留就用 PNG/TIFF/原格式，
  并把“发布用派生物”和“归档母版”分开。

## 动画与多帧

- GIF、动态 WebP、APNG、多页 TIFF 都可能是多帧。默认批量压缩只处理静态图，避免静默丢帧。
- 只要首帧时显式 `--first-frame`，并在验收中确认这是业务想要的结果。
- 保留动画：用 ffmpeg（`-loop 0` 只影响循环语义，不等于保留所有帧）或 `gif2webp`/`img2webp`；
  转完检查帧数、每帧时长、循环次数和总体积。
- 视频转 GIF/WebP 不属于本 skill 的主路径；需要时按 `web-animation-guide` 的动效预算处理。

## 工具与格式支持核对

- Pillow 11.3+ 的官方 wheel 内置 AVIF 读写（Windows ARM64 与 iOS 例外）；更早版本需要
  `pillow-avif-plugin`。HEIC 输入需要 `pillow-heif`，安装后 `register_heif_opener()`。
- 编码能力用特性检查确认，而不是只看“能 import”：

```bash
python -X utf8 -c "from PIL import features; print({k: features.check(k) for k in ('jpg','webp','avif','zlib')})"
```

- ffmpeg 是否支持 HEIC/AVIF 取决于构建时的 libheif/libaom/libdav1d；先用一张样本试跑，
  不要假设“装了 ffmpeg 就什么都能读”。
- 需要逐格式极限压缩时再用 cwebp/avifenc/oxipng；批量主路径仍走统一 CLI，避免每个格式一套参数。

## 官方参考

- Pillow 图像格式与保存参数：<https://pillow.readthedocs.io/en/stable/handbook/image-file-formats.html>
- Pillow AVIF 支持说明（11.3.0 起 wheel 内置）：<https://pillow.readthedocs.io/en/stable/releasenotes/11.3.0.html>
- MDN 图片格式指南：<https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Formats/Image_types>
- Can I use：<https://caniuse.com/>
