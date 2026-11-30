## 项目介绍与首屏文案

### 适用范围

写或改一个软件项目的介绍：官网首屏、文档首页、README 开头、仓库或包描述。目标是让第一次接触的人在十秒内判断：这是什么、给谁用、能做什么、是否值得继续读。完整功能清单、安装步骤和视觉设计不在本文；README 其余部分按 [README 编写指南](readme-guide.md)，页面结构按 `frontend-design`。

### 先分场景

| 场景 | 读者要回答的问题 | 写法 |
| --- | --- | --- |
| 官网首屏 | 这是什么、对我有什么用、为什么选它 | 一句主张 + 一句解释；一个主要行动；证据放在行动之后 |
| 文档首页 | 我能不能用、从哪里开始 | 一句范围和读者对象 + 按任务分组的入口；不重复官网卖点 |
| README 开头 | 是否适用、怎么开始 | 两到四句定位 + 快速开始或文档入口 |
| 仓库／包描述 | 它属于哪类软件 | 类别 + 对象 + 结果；一句话，不用口号 |

同一项目在不同场景可以换措辞，但“解决什么问题、是什么、给谁、能干什么”不能互相矛盾。官网可以更短、更有主张；文档和 README 要更具体、更可核对。

### 首屏信息顺序

默认按以下顺序，不要求每项独立成段：

- **问题**：读者现在怎么做、哪里卡住。例：“每接一个站点都要手工配规则，站点改版后还要重新排查。”问题要具体到读者认得出的工作场景，不写“效率低、成本高”这种空泛痛点。
- **类别**：用读者会搜索的词说清它是什么。例：“Postgres 开发平台”“工具型 CSS 框架”“商品采集工具”。不要用“解决方案”“平台”代替类别。
- **对象**：给谁用，替代什么工作方式。例：“给需要接入多个公开电商站点的采集运营”“给在浏览器里写样式的开发者”。
- **结果**：用动词写用户能完成什么。例：“把长任务拆成可重试的步骤”“不离开 HTML 就能写出现代页面”。
- **差异**：一到两个真正的不同点，以及它带来的结果。例：“开源、可自托管，所以数据留在自己的环境”。
- **状态与边界**：当前阶段、支持平台、是否开源、重要限制。早期项目尤其要写“现在能做什么、还不能做什么”。
- **下一步**：安装、快速开始或文档入口。

官网首屏可以把“结果”提到最前，用一句主张抓住人；README 和文档入口更适合先写“问题”，让读者确认“这说的是我的情况”。README 通常用两到四句完成“问题、类别、对象、结果、差异”，再用“快速开始”完成“下一步”；状态和限制放在紧邻的小节，不藏到文末。文档首页可以省略“问题和差异”，直接给任务入口。

### 读者背景与术语

- 先写清读者是谁、已经知道什么：行业角色、常用工具、每天要做的任务。不要用“所有人”代替读者。
- 同一篇介绍先服务一个主要读者；多个读者并存时，把次要读者放到后面的“适用对象”或文档入口，不在第一段同时讨好所有人。
- 把词分三类处理：

  | 类型 | 例子 | 处理 |
  | --- | --- | --- |
  | 读者熟悉的行业词 | 行业里通用的对象和动作，如订单、库存、SKU | 直接用，不解释 |
  | 产品内部词 | 内部阶段名、版本名、状态名 | 首次出现换成用户动作，或加一句解释 |
  | 实现细节词 | 框架、数据库、协议、部署形态 | 不影响采用就删，或后置到技术文档 |

- 不假设读者知道产品内部叫法，也不过度解释对方熟悉的行业词。
- 术语首次出现时，用一句人话说明它解决什么；不要用定义句堆叠。
- 检查：目标读者读第一段时不需要查词；如果需要，换词或补一句解释。

### 特色与亮点说到什么程度

- 先说“问题、是什么、给谁、结果”，再说特色。特色不能替代定位。
- 首屏最多一到两个差异点；README 可以用三到五条“核心特点”展开，但每条都要落到用户能观察到的结果。
- 用“因为 [机制]，你可以 [结果]”检查：只写模块名、技术栈或“支持 X”不算特色。
- 功能多时按用户场景分组，不按代码模块分组；完整功能矩阵留给产品页或参考文档。
- 没有证据的“强大、简单、高效、智能”不写；用支持范围、实测结果或明确限制代替。
- 不把路线图写成现有能力。早期项目写清当前阶段，比写得像成熟产品更可信。

### 表达风格

- 先读者后系统：从“你接入一个站点时……”开始，不从“本系统采用……”开始。
- 先写问题，再写产品；从读者现在的工作方式过渡到新做法，避免第一句就抛定义或结论。
- 一句一个意思。中文单句尽量不超过三十字，超过四十字拆开；避免一逗到底。
- 少用长定语和名词堆叠；把“基于……的……的……”拆成动词句。
- 多动词、具体名词，少形容词和程度副词。
- 用主动语态，主语明确；能写“你”就写“你”，产品作主语时用短句。
- 句间按读者的任务顺序衔接，例如“接入时 → 日常 → 改版时”；不要从产品定义突然跳到架构或功能清单。
- 第一段不要用“XX：”冒号式定义加一串名词；先给一个完整短句，再展开。
- 术语首次出现时解释；内部阶段名换成用户动作，例如把“构建期／运行期”写成“接入新站点时／日常采集时”。
- 不写“赋能、闭环、抓手、底座、全链路”等空词，除非读者领域里有确定含义。
- 读完第一段，读者应能用自己的话复述“它解决什么问题、是什么、给谁、能干什么”。

### 例子与句式

以下句子来自公开 README 或官网，只取结构，不照抄措辞。优先用前两种；后几种依赖读者背景或证据。

- **`X 是 [类别]，用于 [任务]。`**
  - Kubernetes：“Kubernetes, also known as K8s, is an open source system for managing containerized applications across multiple hosts.”
  - Tailwind CSS README：“A utility-first CSS framework for rapidly building custom user interfaces.”
  - 适合：类别清楚、读者知道自己的任务。最稳，优先用。
- **`X 是 [类别]，它 [动词短语]。`**
  - Django：“Django is a high-level Python web framework that encourages rapid development and clean, pragmatic design.”
  - Vite：“Vite ... is a build tool that aims to provide a faster and leaner development experience for modern web projects.”
  - 适合：定义里还要带一个差异；动词短语要具体，不要只写“赋能”。
- **`[结果]。[类别/解释]。`**
  - Supabase：“Build in a weekend. Scale to millions.” + “Supabase is the Postgres development platform...”
  - pnpm：“Save time. Save disk space. Supercharge your monorepos.” + “Get lightning-fast installation speeds and a smarter, safer way to manage dependencies.”
  - 适合：官网首屏；先给结果，再用一句解释。README 后面要尽快补“给谁”。
- **`[产品] [动词] [对象] [范围]。`**
  - Homebrew：“Homebrew installs the command-line tools and applications you need across macOS, Linux and WSL.”
  - 适合：动作具体、对象明确；不要把动作写成空泛的“赋能”。
- **`[形容词]，[形容词] [类别]：` + 证据**
  - pnpm README：“Fast, disk space efficient package manager:” + “Up to 2x faster than the alternatives.”
  - 适合：类别和评价标准已被读者熟知，且下面马上给证据；没有证据时不要用。
- **类比：`X 是 [已知产品] 的 [替代/同类]。`**
  - Supabase README：“Supabase is the Postgres development platform. We're building the features of Firebase using enterprise-grade open source tools.”
  - 适合：读者熟悉参照物；不熟时改成类别 + 一句解释，否则会制造新的认知负担。

官网首屏常用“一句主张 + 一句解释”：

- **Stripe**：“Financial infrastructure for global growth.” + “Accept payments across borders, offer financial services, and build innovative revenue models—all on one platform powered by AI.” 先给类别和结果，再用具体动作说明范围。
- **Linear**：“The product development system for teams and agents” + “Purpose-built for planning and building products. Designed for the AI era.” 类别和对象在前，差异在后。

文档首页不重复卖点，而是把读者送到任务：

- **Stripe 文档**：“Explore our guides and examples to integrate Stripe.” 下面直接列“Accept payments online”“Collect payments with invoices”等任务入口。
- **Supabase 文档**：“Learn how to get up and running with Supabase through tutorials, APIs and platform resources.” 下面用“What do you want to do?”按目标分组。

正反例：

> 反例：基于事件驱动架构与多租户隔离的分布式任务编排解决方案，支持全链路可观测与弹性扩缩容。
>
> 正例：长任务跑到一半失败，往往只能从头再来。这个工具把任务拆成可重试的步骤；失败时从断点继续，每一步的输入、输出和耗时都能查。

反例先讲实现和形容词，读者不知道它解决什么问题；正例先写读者认得出的问题，再写产品动作和可核对的结果。

### 自检

- [ ] 第一段能否用一句话回答“它解决什么问题、是什么、给谁、能干什么”？
- [ ] 问题是否具体到读者认得出的场景，而不是“效率低、成本高”？
- [ ] 目标读者是否需要查词？行业词是否直接使用，产品内部词是否解释或换成动作？
- [ ] 句子之间是否按读者任务顺序衔接，没有从问题突然跳到架构？
- [ ] 是否先出现内部架构或技术栈，而不是用户动作？
- [ ] 首屏是否超过两个亮点？每个亮点是否落到结果？
- [ ] 是否出现无法证明的形容词或口号？
- [ ] 文档首页是否给了任务入口，而不是重复官网？
- [ ] 中文是否有长定语、名词堆叠或一逗到底？朗读是否顺？
- [ ] 状态、限制和下一步是否在读者需要的位置？
