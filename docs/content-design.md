# 文章内容系统设计 · 2026-12-07

初始开发阶段授权：在现有原生 HTML/CSS/JavaScript、Node 本地编辑器及 Cloudflare 适配器上增量开发和本地验收，不修改个人文章、图片、环境配置。2026-12-07 用户体验后明确追加授权提交、推送和正式部署；执行记录见 `CONTENT_GUIDE.md`，以下保留初始方案依据。

## 工程核对

- `app.js` 用 hash 路由，旧 `markdown()` 是逐行正则解析器。`postPage()` 读取 `body` 或 `posts/*.md`，同时创建桌面及手机目录。深色主题为 `body.night-mode`。
- `editor.js` 管理全部栏目；图片有后台上传、编辑位置跟踪和保存后补图。`editor.html` 的正文是 textarea，必须继续作为唯一保存来源。
- `editor-server.cjs` 监听 127.0.0.1:4173，白名单提供静态资源，JSON 写临时文件后 rename。写接口校验 Origin 与 X-Blog-Editor。现有正文 trim 会损失边缘空白，需取消。
- `cloud/generate-mutation.mjs` 从本地服务提取校验规则；`stage-assets.mjs` 白名单复制公共资源并适配编辑器版本号、二进制图片上传、前台登录和 giscus。不得破坏字符串锚点。
- Worker 校验 GitHub 签名会话、Origin、If-Match；D1 将同一 JSON 文档分块并原子更新 revision，R2 存图片/文件并保护私密引用。OAuth 使用 state、PKCE、短期流程 cookie；会话 HttpOnly、Secure、SameSite=Lax。评论使用隔离的 giscus。
- 定时发布、私密内容、相册、动态、项目及图片复制保护沿用原逻辑。旧状态文档早期的“无云部署”描述已不准确；本次不触达远端资源。

## 选择

选择共享渲染模块 + Markdown 源码编辑。继续扩充正则会使嵌套与安全处理脆弱；引入块编辑框架则扩大数据及界面迁移范围。Markdown-it 处理标准结构，Highlight.js 限定常用语言，KaTeX 负责公式，Mermaid 按需绘图，DOMPurify 限制进入主文档的标签。Acorn 用于给常见循环/函数增加运行预算检查，属于故障缓解而非恶意程序的 CPU 安全边界。

依赖固定版本、锁文件，构建为本站静态资源；日常运行仍只需 Node 内置服务。初次阅读文章加载 Markdown 核心，其余按内容动态加载。正文只存字符串；新增可选 `contentFormat: "markdown-v2"`，缺失保留旧逐行段落语义，新文章默认标准格式。不升级旧数据或 D1 表结构。

## 内容与界面

普通围栏永不执行。`mermaid` 为安全图形，`svg` 为静态净化矢量图，`interactive` 为自包含 HTML 文档。围栏可用更长反引号或波浪号，内容中允许出现三反引号。公式支持 `\(…\)`、`\[…\]`、`$…$`、`$$…$$`；代码 token 优先且不进入公式解析。

新 `content-renderer.js` 供文章与编辑器预览共同调用，统一代码复制、行号、折叠、错误提示、图形和组件生命周期。工具栏保留原标题和图片功能，添加常用语法、块源码面板和源码/预览/对照切换。源码面板支持语言、固定/自动高度、运行/停止/重置/删除；编辑必须写回 textarea 并触发 input，保持后台图片锚点正确。

## 隔离及性能

交互执行只发生在不含 allow-same-origin 的 sandbox iframe。验证嵌套 srcdoc + 外层 frame-src none 的导航约束，防止单层 iframe 自导航绕过资源 CSP。CSP 默认拒绝网络，仅允许内联脚本/样式及 data 图片字体；不授予弹窗、表单、下载、导航、存储等权限。消息仅允许高度、错误、心跳、主题，验证 source、opaque origin、随机通道及数值范围；绝不提供父 DOM/API 代理。

组件接近可见区域再创建，离开页面销毁，停止/重置可卸载 iframe；普通运行错误局部显示。设源码、图形文本、自动高度、同时运行数量上限。常见死循环做预算中止；原生重计算、内存耗尽、刻意规避不保证可靠终止，需诚实记录。

## 验证

合成综合文章和恶意输入全部在 `.content-lab/` 的独立数据中运行；不写真实 blog-data.js。浏览器验证保存重开、完整复制（含 Tab 和空白）、主题、移动端、各种图形和交互；检查 XSS、SVG、父页/存储/API 访问、消息伪造、导航、异常与停止。运行已有云端回归、构建 staging 和离线打包检查；不执行 deploy 或迁移命令。
