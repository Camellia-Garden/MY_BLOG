# 文章编辑与渲染升级交付说明

日期：2026-12-07。阶段：开发、验收、提交推送及正式部署完成。发布版本和线上核验结果见文末“发布记录”。

## 直接体验

本地综合文章：`http://127.0.0.1:4175/#post/content-showcase`。

对应编辑器：`http://127.0.0.1:4175/editor?panel=posts&slug=content-showcase`。

这些页面使用 `.content-lab/demo/blog-data.js`，与真实 `blog-data.js` 分离。综合 Markdown 同时保存为 `.content-lab/demo/综合测试文章.md`。本次已启动演示服务；进程结束后，在项目根目录执行：

```powershell
npm run demo:content
```

重复启动不会覆盖已经编辑的演示数据。不要将测试内容加入正式博客数据。原本的双击启动方式和默认 4173 端口继续可用；修改了服务代码后，应按原方式重新启动本地编辑器。

## 编辑教程

1. 在“研习录 / 世间谈”选择文章或新建文章。新文章默认“标准 Markdown”；旧文章默认“兼容原有换行”。切换旧文章格式前先预览，只有保存才修改格式设置。
2. 正文仍是 Markdown 源码。工具栏可插入标题、粗体、斜体、删除线、列表、任务、引用、表格、链接、图片、代码、公式和图形。Tab 在源码框中插入真实制表符。
3. 选择“源码”“预览”或“对照”。对照模式在窄屏上下排列。正文修改停止约 450 ms 后刷新预览，使用与阅读页同一渲染模块。
4. 普通代码使用“代码块”，在面板里选语言、粘贴代码。“HTML 源码”始终只展示；不会执行脚本。
5. 交互演示使用“交互 HTML”，粘贴完整、自包含的 HTML/CSS/JavaScript。面板实时预览，支持重新运行、停止、恢复打开时源码、固定/自动高度。点击“应用到正文”写回 Markdown，再点“保存文章”才落盘。
6. 修改已有块：将正文光标放进围栏，点“编辑当前块”；交互预览卡片也有“编辑源码”。删除按钮只在编辑已有块时出现。取消面板不会应用源码修改。
7. 若后台图片恰好插入正文导致块位置变化，面板会要求重新打开该块，避免覆盖图片或错位置替换。
8. 阅读时使用代码块右上角复制、行号按钮；超过 24 行提供展开/收起。交互卡片支持停止、运行/重置、查看源码。离开文章会卸载运行环境。

“恢复打开时源码”撤回本次块编辑；“运行 / 重置”重新创建组件，恢复它的初始交互状态。滑块、输入框等临时状态不写入文章，刷新后从源码初始值开始。

## 内容解析规则

采用 CommonMark 风格 Markdown 加表格、删除线、任务列表扩展。支持 H1–H6、嵌套列表、引用、图片、链接、行内代码、缩进代码和围栏代码。标准模式单个换行是软换行，空行分段，行尾两空格或反斜杠是硬换行；旧格式保留可见换行和段落间隔。HTML 原文显示为文本，不直接进入主 DOM。

| 输入 | 行为 |
| --- | --- |
| 普通围栏 `c`、`python`、`html` 等 | 高亮/复制源码，不执行 |
| 未知语言或无语言 | 纯文本代码，仍可复制、行号、折叠 |
| `mermaid` 围栏 | 严格安全模式绘图，净化后用 SVG 图片展示 |
| `svg` 围栏 | 净化静态 SVG，禁脚本、foreignObject、外链和动画标签 |
| `interactive` 围栏 | 双层 sandbox iframe 中运行自包含 HTML |
| `\(…\)`、`$…$` | 行内数学 |
| `\[…\]`、`$$…$$` | 独立公式块，开闭分隔符可在同一行或独占行 |

代码 token 先于数学解析；代码里的美元符号、反斜杠和 HTML 不会被当作公式或执行内容。公式错误只影响该公式；KaTeX 不支持全部 LaTeX 宏包。美元符号的金额启发式会排除 `$10 与 $20`，有歧义时使用 `\(…\)`。

普通围栏示例（最外层四个反引号用于说明）：

````markdown
```python nolines expanded
def square(x):
    return x * x
```
````

可选参数：`nolines` / `lines=false` 隐藏行号；`expanded` / `collapse=false` 初始展开。读者仍能切换。普通代码默认显示行号。

交互块示例：

````markdown
```interactive height=280
<!doctype html>
<html lang="zh-CN">
<head>
  <style>button { padding: 12px; border-radius: 8px; }</style>
</head>
<body>
  <button id="add">计数：0</button>
  <script>
    let value = 0;
    document.getElementById('add').onclick = event => {
      event.target.textContent = '计数：' + ++value;
    };
  </script>
</body>
</html>
```
````

`height=120` 到 `height=1200` 是固定高度；`height=auto` 或 `autoheight` 自动测量并限制在 120–1200 px，超出的内容在组件内部滚动。使用更长反引号或 `~~~` 可以在块内放三反引号；工具面板会自动选择足够长的围栏。

普通代码保留源字符串、空格、Tab、尾随换行；复制按钮直接复制源字符串，永远不读取带行号的 UI 文本。顶层围栏还能保留读取到的 CRLF。浏览器 textarea 会把编辑内容的换行规范化为 LF，Windows 系统剪贴板通常再转为 CRLF；应用不删除空行、Tab 或空格，不承诺跨操作系统换行字节完全相同。嵌套代码按 Markdown 规则去掉列表/引用的结构缩进。

图片继续使用上传系统生成的本地、private 或 public 路径；也允许仓库内 PNG/JPEG/WebP/GIF 与显式 HTTPS 图片。Markdown 图片不是脚本环境。SVG 源码应放 `svg` 块；动画 SVG 应放 `interactive` 块。

## 实现原理和依赖

前台 `postPage()` 和编辑器预览共同调用 `BlogContent.render()`。Markdown-it 先生成 token，特殊块以程序生成的占位符表示，再逐块挂载代码、公式、图形或组件。全文 HTML 经过 DOMPurify；源码与运行 UI 分离。目录从解析得到的标题生成。

| 固定直接依赖 | 版本 | 选择理由与用途 |
| --- | --- | --- |
| markdown-it | 15.0.3 | 成熟的嵌套语法与插件接口，替换旧逐行正则 |
| highlight.js | 11.12.0 | 浏览器高亮，只注册需要的语言，未知语言不猜测 |
| katex | 0.19.1 | 本地数学排版，错误可局部回退 |
| mermaid | 12.4.1 | 流程、时序、状态、类图、思维导图等通用文本图形 |
| dompurify | 3.5.1 | 清理 Markdown、数学与 SVG 生成结果 |
| acorn | 8.19.0 | 解析脚本 AST，为常见循环/函数插入运行预算检查 |
| parse5 | 8.1.1 | 无 DOM、无网络地解析完整 HTML，保留 html/body 属性 |
| esbuild | 0.28.2 | 开发期打包、压缩和 Mermaid 分块 |
| playwright | 1.65.2 | 开发期浏览器自动验收 |

没有引入前端框架、AI API、运行时 Node 服务依赖或新数据库。Prism 同样可行；本次选择 Highlight.js 是为了有限语言注册和无需额外主题插件的浏览器高亮。Shiki 的初始化和语法/主题资源管理在该原生站点里增加负担，未采用。

构建文件位于 `assets/content/`；首次阅读文章加载 Markdown+DOMPurify 核心，其他按内容加载，Mermaid 再动态导入所需图形模块。所有库和字体由本站提供。核心原始约 134 KB / gzip 54 KB，高亮约 112 KB / gzip 38 KB，数学脚本约 268 KB / gzip 78 KB，交互解析约 297 KB / gzip 80 KB；Mermaid 入口约 30 KB，另有图形依赖分块。完整依赖静态资源约 7.56 MB（含全部图形分块、字体格式和许可证），并非每页都下载。

初次安装开发工具运行 `npm ci`；重建资源运行 `npm run build:content`。日常本地编辑直接 `node editor-server.cjs`，使用已生成的本地资源。`cloud` 的 stage 从固定清单复制资源并保留原有云端适配过程。

## 数据与兼容性

- 文章继续保存在 `body` 字符串中；只增加可选 `contentFormat`，取值 `markdown-v2` 或 `legacy`。没有该字段的旧文按兼容模式显示，打开或浏览不会升级数据。
- 本地保存取消正文 trim；其余标题、摘要等字段继续原校验。未改动旧文章再次保存不会因新增格式字段产生变化。
- `file: posts/*.md` 的旧内容继续读取。原有文章标识、分类、标签、封面、私密和定时发布不改变。
- D1 继续以 JSON 分块加 revision 存储；无 SQL 迁移，不需要修改 R2 或 OAuth 配置。既有冲突检测、私密过滤和资源复制保护仍有效。
- 后台图片上传仍可先保存、完成后自动补存；预览更新会收到图片插入事件，工具栏修改会发出 input 以维护上传位置。
- 新代码回滚后，新 `interactive`/`mermaid` 围栏将由旧代码解析器作为代码展示，不会自动在旧主页面执行。回滚旧编辑器后再编辑新内容可能丢失格式字段，因此应在保存前备份。
- 本次未写真实 `blog-data.js`，未改动个人图片；发布不执行 D1 迁移、内容导入或 R2 对象写入。真实本地数据的 SHA-256 前后保持一致，校验值仅保留在本地状态记录。

## 安全机制

普通 Markdown 原始 HTML 关闭，普通代码经文本或净化的高亮 span 展示。KaTeX `trust:false`，限制宏展开与尺寸。Mermaid `securityLevel:strict`、禁内嵌配置，限制文本和边数，生成结果再次净化为图片；从不调用 Mermaid 的交互绑定函数。静态 SVG 采用净化加图片上下文双重限制。

交互源码由 parse5 和 inert template 解析，绝不在主文档执行；只有显式 `interactive` 代码块创建执行环境。使用两层 iframe，均只有 `sandbox="allow-scripts"`，没有 `allow-same-origin`。外层为固定可信中转，内层为作者代码；外层 `frame-src 'none'` 额外约束内层自导航。实测内层 `srcdoc` 可用，向外部及本站 `/api/data` 的跳转没有请求通过。

CSP 默认 `default-src 'none'`；仅允许内联脚本、内联样式、data 图片/字体。connect、frame、worker、object、media、base、form-action 均拒绝。没有弹窗、下载、顶层导航、表单提交、剪贴板、摄像头等授权；不提供父页 DOM、API、图片或凭据代理。`eval` / `new Function` 受 CSP 限制。完整 HTML 的普通内联脚本及不依赖外部 import 的内联 module 可运行；外部脚本、CSS CDN、网络字体或 fetch 不允许。

消息协议仅接受 ready、heartbeat、height、error 和下行 theme；校验 iframe Window 来源、opaque origin、随机通道、消息类型、数值范围和文本长度。高度消息节流。不处理组件要求的保存、导航、网络、登录等命令。主题通过 `html[data-theme]`、`color-scheme` 与 `blog-theme` 事件同步；作者自定义的硬编码颜色需要自行适配。

循环和函数 AST 注入检查可中止常见 `while(true)`、`for(;;)`、递归及过量计算；每次同步执行预算约 160 ms / 400,000 次检查。抛错、未处理 Promise 错误局部显示并卸载；心跳超时可恢复。组件接近视区时启动，离开文章或关闭预览时销毁。每个渲染区域同时最多运行 8 个，更多内容保留源码并可手动运行。

## 已知限制

1. iframe 不是独立 CPU/内存进程保证。恶意动态生成脚本、原生函数中的极重计算、内存耗尽或故意规避检查仍可能卡住标签页；父页心跳在同线程卡死时也不能及时执行。此功能适合管理员审阅过的自包含演示，不是对外开放的任意不可信程序托管服务。
2. 单个组件 100,000 字符，全文沿用 200,000 字符上限；单图 20,000 字符、Mermaid 最多 300 条边。自动高度限制为 120–1200 px；作者使用 `100vh` 等布局可能需要手动高度。
3. 运行时新增脚本不一定经过预算插桩；但仍受 iframe、CSP 和 Origin 权限约束。不支持外部依赖加载、服务器请求、持久化交互状态和组件相互调用。
4. 当前实测为 Windows Edge Chromium 与 390 px 窄屏/触屏 PointerEvent 模拟。未使用真实手机、Safari 或 Firefox 验收。发布后只读检查了正式公开数据和现有文章；未使用管理员身份完成 GitHub OAuth、D1/R2 写入或 giscus 发言，本地回归覆盖其接口和权限规则。
5. 全文预览刷新会重建交互组件，编辑时的临时状态会重置。静态 SVG 为图片，不允许按钮事件；需要操作时改用交互块。
6. 2026-12-07 发布前将 `cloud` Wrangler 从 4.157.0 更新至固定版本 4.171.0，解决旧 `ws` 依赖的 `GHSA-37g9-w4hg-h9qr` 审计项。根目录与 cloud 开发依赖分别经 npm 官方审计，均为 0 已知漏洞；部署工具不进入文章浏览器 bundle。
7. npm 默认镜像不提供审计接口，已用单次命令指定官方 registry 完成审计；未修改 npm 全局配置、代理或 `.env`。

## 验证结果

| 验证 | 结果 |
| --- | --- |
| `npm run test:content` | 9/9，通过 Markdown、公式隔离、原始复制、任务结构、旧文、精确保存和预算插桩 |
| `npm test --prefix cloud` | 49/49，包括原 48 项及新增富文章 D1 往返/私密/冲突/opaque Origin 测试 |
| `npm run test:browser` | 11/11，含桌面/移动、编辑保存重开、复制、图形、交互与专项安全 |
| `npm run stage --prefix cloud` | 通过，公共静态资源适配完成 |
| `wrangler deploy --dry-run --outdir .dry-run`（cloud 内） | Wrangler 4.171.0 通过；白名单核对为 253 个文件（CLI 枚举计数 259，包含目录）；正式发布结果另见文末 |
| 根目录、cloud 内分别执行 `npm audit --registry=https://registry.npmjs.org --json` | 均为 0 已知漏洞 |
| 5 篇实际本地旧文章 | 只读解析成功；没有改写，哈希一致 |
| 正式站发布后只读核验 | 187 个资源哈希匹配，9 篇公开文章正常；编辑器及管理数据接口游客请求均为 401 |
| 正式资源浏览器核验 | 高亮、公式、Mermaid、隔离按钮、深色同步及 390 px 布局通过，无主页面脚本错误 |
| 截图人工检查 | 编辑工具栏、源码/对照、组件面板、桌面代码、公式、图形、手机深色均查看 |

浏览器合成用例包括 C/C++/Python/JS/TS/HTML/CSS/JSON/YAML/Bash/PowerShell/SQL/Markdown/Assembly/Verilog、未知语言、75 行长代码、Tab/空格/CRLF、积分/极限/矩阵/方程组、五类 Mermaid、SVG、正弦、PWM、拖拽三角形、逻辑门、动画与多组件同时运行。安全测试包括普通 HTML 注入、恶意链接/SVG、Cookie/LocalStorage/父/顶层 DOM、fetch/图片网络、弹窗、表单、顶层/自身/父框架导航、伪造消息、抛错与无限循环。

测试目录 `.content-lab/browser-*/results.json` 保存逐项结果及截图。控制台的“组件运行预算已用尽”和“isolated”来自故意的异常测试，预期局部卸载；没有未解释的主页面脚本异常。测试主动拦截原站 Google Fonts 请求，使断网字体不影响内容功能。

## 文件清单

| 文件 | 改动 |
| --- | --- |
| `app.js` | 移除旧正则解析器，调用共享渲染器，路由切换销毁组件 |
| `index.html` | 加载共享内容脚本与样式 |
| `editor.html`、`editor.js`、`editor.css` | 格式选择、加载事件、精确保存快照、预览与块面板样式 |
| `editor-server.cjs` | 正文不 trim、可选格式校验、内容资源白名单、字体 MIME、独立测试数据/端口 |
| `emoji.js` | 数学/图形/组件区域排除 emoji 替换 |
| `content-parser.js` | 新共享 Markdown、数学、特殊围栏 token 解析 |
| `content-renderer.js` | 新代码/公式/图形/交互挂载、资源加载、复制和生命周期 |
| `content-sandbox.js` | 新双层隔离、CSP、完整 HTML 解析、脚本预算和消息协议 |
| `content-editor.js` | 新工具栏、预览模式、块编辑/重置/删除/高度与主题同步 |
| `content.css` | 新浅深色阅读、代码/表格/数学/组件样式 |
| `content/vendor-*.mjs`（5 个） | 依赖打包入口，有限语言注册 |
| `scripts/build-content.mjs` | 静态依赖构建、分块、字体、许可证、SHA-256 清单 |
| `assets/content/` | 构建资源、字体、许可证与 manifest；不含个人数据 |
| `scripts/content-demo.mjs` | 综合文章独立服务，首次创建测试数据，重复启动不覆盖 |
| `tests/fixtures.mjs`、`tests/content-parser.test.mjs`、`tests/content-sandbox.test.mjs`、`tests/content-browser.mjs` | 新合成样例、单元和浏览器验收 |
| `cloud/stage-assets.mjs` | 发布壳复制新资源，保持原云适配锚点 |
| `cloud/content-rendering.test.mjs` | 新 Worker/D1 完整富文章与权限测试 |
| `cloud/post-image-background.test.mjs` | 补齐预览事件替身、保存正文不 trim 的实际规则 |
| `package.json`、`package-lock.json`、`.gitignore` | 固定开发依赖；忽略安装目录和独立验收数据 |
| `.gitattributes` | 构建资源按字节保存，避免 Windows 换行转换破坏哈希；保留 Markdown 测试必需的行尾空格 |
| `cloud/package.json`、`cloud/package-lock.json` | Wrangler 固定至 4.171.0，修复部署工具依赖漏洞 |
| `cloud/README.md` | 区分现有站点更新与首次数据迁移，补充本次发布命令 |
| `README.md`、`CHANGELOG.md` | 使用入口、更新与发布说明，随仓库同步 |
| `BLOG_STATUS.md`（仅本地） | 完整交接、个人数据哈希与执行结果，不随仓库上传 |
| `docs/content-design.md`、`docs/CONTENT_GUIDE.md` | 设计依据与本交付教程 |

`cloud/public/`、`cloud/mutate-blog.mjs`、`cloud/.dry-run/` 为原流程生成且被忽略的产物。提交范围仅包含本次功能源码、构建资源、合成测试与公开说明；原有未跟踪协作文档、台词资料、个人文章和图片保留本地。

## 后续建议

优先在真实手机和 Safari/Firefox 上复核触控与双层 iframe 行为，并由管理员实际登录验收私密内容和评论。若未来需要多人提交不可信代码，应将运行区迁到独立站点并增加专用资源隔离，而不是给当前 iframe 放开同源或网络权限。长文性能可继续按可见区域延迟渲染 Mermaid，并在保留源码格式的前提下增加草稿恢复。

## 发布记录

2026-12-07，用户体验后明确授权正式部署、提交和推送，并要求同步本地及仓库改动报告。目标为现有 `Camellia-Garden/MY_BLOG` 的 `main` 分支、Cloudflare Worker `camellia-blog` 和 `https://camelliagarden.top`。

发布准备已完成：远端基线与本地一致；Wrangler 已升级并通过审计及 dry-run；内容单元 9/9、云端回归 49/49、浏览器复验 11/11。178 项依赖资源的 SHA-256 全部匹配清单，发布目录的 253 个文件与允许清单完全一致。暂存内容经路径、常见密钥模式和生成资源哈希检查；未包含个人资料、文章或环境配置。

| 发布项 | 实际结果 |
| --- | --- |
| 功能源码提交 | `326f3d4749366a54104ee659b8a0cac543705950`，已推送 `origin/main` 并通过远端引用核实 |
| 正式生效时间 | 2026-12-07 14:01:07（北京时间） |
| Worker 版本 | `98e14394-b4bc-4acd-852c-3f3a7683a06a`，流量 100% |
| 部署记录 ID | `2ee18518-d73e-4821-8100-206ea2944cb8` |
| 版本标签 | `content-326f3d4` |
| 上传结果 | 189 个新增/变化资源，64 个资源复用；Worker 47.92 KiB / gzip 12.21 KiB |
| 部署参数 | `wrangler deploy --keep-vars --tag content-326f3d4 --message "Rich article rendering and editor upgrade; source 326f3d4"` |

线上逐项校验 178 个依赖资源及 9 个应用脚本/样式，全部 187 个 SHA-256 与本地发布包一致。前台首页和 9 篇现有公开文章完成只读浏览；公开 `blog-data.js` 响应的发布前后摘要一致。`/api/data`、`/editor`、`/editor.html` 在未登录时均返回 401，`/api/session` 返回未认证。

另在浏览器当前页面的临时内存区域渲染合成内容，直接使用正式站资源，验证高亮代码、KaTeX、Mermaid、交互按钮、主题同步与 390 px 布局；没有调用写接口或保存测试文章。主页面脚本异常为 0。此轮浏览器核验拦截第三方请求，因此不代表 giscus 或 Google Fonts 的线上验收。

发布验证过程中两个资源一度出现网络连接错误（重试时捕获 `ECONNRESET`），针对失败请求重试后哈希通过；Git 推送后的首次远端核对也遇到一次 TLS 握手失败，随后读取远端引用成功。未修改代理、环境配置或博客代码处理这些网络波动。

本报告的部署结果在后续文档提交中同步至同一 `main` 分支；文档提交不改变上述已部署源码版本。详细执行报告保存在本地 `.content-lab/release-smoke.json`，完整工作状态在本地 `BLOG_STATUS.md`。发布未执行数据库迁移、内容导入、R2 写入或权限配置变更；本地个人数据校验也保持一致。

## 2026-12-07 追加：文章标题定位

在既有目录基础上增加类似 PDF 书签的分层标题导航，不增加依赖，不修改文章正文或存储结构。

### 使用方式

- 正文使用 Markdown 标题：`# 大标题`、`## 小标题`、`### 更小标题`，最多六级。编辑器“标题”工具也可插入标题语法。单纯加粗或增大文字不算标题。
- 桌面端右侧“文章目录”置于侧栏顶部并固定随阅读显示。点击标题立即跳到对应位置，点击标题旁的小箭头展开或收起子标题。
- 手机或窄屏（850 px 及以下）使用右下角“文章目录”入口，阅读中途也能打开；选择标题后自动收起。点击外部或按 Escape 也能关闭。
- 当前阅读章节会高亮；同名标题分别定位，跳级标题归入最近的上级。长目录在面板内部滚动；代码块和交互组件内部的标题不计入目录。
- 支持键盘 Tab、Enter/Space 操作，定位后焦点移到正文标题。没有标题的文章不显示目录。旧文章沿用相同规则，无需重新保存。

### 原理与变更文件

复用 Markdown 解析器返回的 `headings` 与 `section-N` 标识，用栈按标题级别生成树，使用原生嵌套列表和按钮。目录文字通过 `textContent` 写入。点击时滚动到标题并保留 24 px 顶部间距，文章 `#post/slug` 路由不变；不会为章节定位重新渲染文章或重启其中的交互组件。滚动使用 passive 监听和 requestAnimationFrame 合并更新，正文尺寸变化由 ResizeObserver 触发重算；切换页面时清理监听和观察器。

| 文件 | 追加改动 |
| --- | --- |
| `app.js` | 标题树、折叠、点击/键盘定位、当前章节同步、手机入口和路由清理 |
| `content.css` | 层级与当前状态、侧栏固定、手机面板、浅深色及长目录滚动 |
| `tests/article-navigation-browser.mjs` | 独立合成文章与标题定位专项浏览器验收 |
| `package.json` | 增加 `npm run test:navigation` 命令 |
| `README.md`、`CHANGELOG.md`、本文 | 使用说明、变更与发布结果 |
| `BLOG_STATUS.md`（仅本地） | 工作记录、测试目录和部署状态 |

专项浏览器测试 7/7；原内容测试 9/9、云端回归 49/49、内容浏览器回归 11/11 通过。专项覆盖 H1–H6、跳级/重名标题、排除代码、展开/折叠、键盘焦点、定位与路由、滚动高亮、侧栏固定、手机触控/横屏/深色、70 个长标题、旧文和无标题文章、路由销毁及真实数据哈希。桌面和手机深色截图已人工查看。Cloudflare staging 与 Wrangler dry-run 通过。

目录折叠状态只在当前页面内有效，刷新或重新进入文章恢复展开；暂不提供可分享的章节 URL 或独立的章节浏览历史。真实手机与非 Chromium 浏览器仍待实际体验。

**发布状态：** 已于 2026-12-07 正式部署并提交推送。功能源码提交为 `5d33ffcc84db4b55ca597f5d7a3097be9c748597`，已核实 `origin/main`；Worker 版本为 `e92330bf-957a-4c42-bd1b-da600e2a5423`，版本标签 `navigation-5d33ffc`。使用 `wrangler deploy --keep-vars` 发布，仅上传变化的 `app.js`、`content.css`，其余 251 个资源复用。

Cloudflare 部署列表确认北京时间 2026-12-07 14:20:59 生效，新版本流量 100%，部署记录 ID 为 `21e7d5b4-e231-4667-8eda-6d45b13572a2`。

线上检查：两个更新资源的 SHA-256 与发布包一致；现有 9 篇公开文章均正常，其中 1 篇含标准 Markdown 标题且目录数量与正文标题数量相符，其他 8 篇不显示空目录。已在实际有标题文章上验证桌面点击/展开/折叠、定位后焦点、路由不变、手机触控/收起/深色/退出清理，主页面脚本错误为 0。公开数据的发布前后摘要相同，未登录 `/api/data` 和 `/editor` 均为 401。

未编辑正式文章、上传图片或保存测试内容；线上验证只读并屏蔽第三方请求。浏览器验证不包含真实手机与真实管理员登录。原文若只使用加粗文字作为小标题，不会被自动改写或强行加入目录，需作者自行按 Markdown 标题格式编辑。

本地最终专项报告在 `.content-lab/navigation-1796624376175/results.json`；线上报告在 `.content-lab/navigation-production.json`。发布前获取公开数据和发布后查询部署列表曾遇到网络连接重置，未更改网络配置；部署命令成功且站点实际内容已核实。发布结果通过后续文档提交同步仓库，不改变上述功能源码版本。

## 2026-12-07 追加：封面上传状态修复

封面已经上传并显示预览时，原生文件选择框仍提示“未选择文件”。原因是后台上传取得 File 后主动清空 input，以允许再次选择同一文件；该文件框不能代表文章已经保存或正在上传的封面。

此次保留后台上传流程，将入口显示为“选择图片”，并根据当前封面和有效上传任务单独显示“尚未设置封面”“正在上传封面”“已设置封面”或失败提示。重新打开旧文章也会正确显示。替换失败时保留当前封面，重试、放弃、取消选择及移除均同步状态；预览图上的移除按钮复用原有移除封面的处理，避免移除后正在上传的图片再次出现。文件名仅作为文本显示，长名称自动换行，支持键盘、触屏和深浅色样式。

修改文件：`editor.html`（选择入口和可访问状态）、`editor.js`（状态同步与移除处理）、`editor.css`（样式）、`tests/cover-upload-browser.mjs`（专项验收）、`cloud/post-image-background.test.mjs`（测试状态节点）、`package.json`（`test:cover-upload` 命令）、`CHANGELOG.md` 与本文。本地执行记录继续写入 `BLOG_STATUS.md`，不提交个人数据和演示文章。没有新增依赖、修改数据结构或迁移内容。

验收：封面专项 8/8，云端回归 49/49，内容测试 9/9，内容浏览器回归 11/11，Cloudflare stage 和 Wrangler dry-run 成功；253 个发布文件与白名单一致，178 项依赖资源哈希正确。专项使用隔离数据，覆盖保存重开、文章切换、重复选同一文件、取消、失败重试/放弃、先保存后补存、两处移除入口、390px 触控与深色、长文件名和脚本文本。用户已确认本地预览并明确授权提交、推送和正式部署。

发布状态：已于北京时间 2026-12-07 15:06:23 正式发布。源码提交 `3b19edbad7dc66d63e80944257734b1d6225feaf` 已推送到 `main`；Worker 版本 `4b2ed6e6-892f-4e96-851d-caa0b4e84d30`，标签 `cover-3b19edb`，部署记录 `3448bda9-2eb3-4dbb-b539-ddd6615bb70c`，流量 100%。使用 `wrangler deploy --keep-vars` 上传 `editor.html`、`editor.css`、`editor.js` 三个更新资源，其余 250 个资源复用。

线上验证：公开的 `editor.js`、`editor.css` 与发布包 SHA-256 完全一致；首页浏览器渲染通过且无主页面脚本异常；未登录访问 `/api/data`、`/editor`、`/editor.html` 均保持 401，会话接口仍报告未登录；公开数据发布前后摘要一致，本地个人数据哈希也未变。编辑器 HTML 保持鉴权保护，自动化不绕过登录，也未向正式站保存测试文章或上传测试图片；真实管理员的上传交互仍由用户实际登录后体验。

发布时资产上传出现自动重试，随后三项全部成功。首次首页检查等待 `networkidle` 超时，改为等待 DOM 和博客内容实际就绪后通过，没有修改站点代码或网络配置。完整记录保留于本地 `.content-lab/cover-release.json`（包含首次检查记录）与 `.content-lab/cover-deployments.json`。发布报告通过后续文档提交同步仓库，文档提交不改变上述部署源码。
