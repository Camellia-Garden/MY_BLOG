# 网站现有字体的本地副本

保留原网站使用的 DM Sans 与 Playfair Display 字体，将拉丁字形资源放到本站，使用 `font-display: swap`，避免 Google Fonts 的外部 CSS 请求阻塞页面。中文仍沿用现有系统字体回退。

- `dm-sans-latin-v17.woff2`：原页面实际请求的 [Google Fonts v17 文件](https://fonts.gstatic.com/s/dmsans/v17/rP2Yp2ywxg089UriI5-g4vlH9VoD8Cmcqbu0-K4.woff2)。
- `playfair-display-latin-italic-v40.woff2`：原页面实际请求的 [Google Fonts v40 文件](https://fonts.gstatic.com/s/playfairdisplay/v40/nuFRD-vYSZviVYUb_rj3ij__anPXDTnCjmHKM4nYO7KN_pqTXtHA-Q.woff2)。
- 文件未经修改；两套字体均附带 SIL Open Font License 1.1，见本目录 `OFL-DM-Sans.txt`、`OFL-Playfair-Display.txt`。
- 许可来源：[DM Sans](https://github.com/google/fonts/blob/main/ofl/dmsans/OFL.txt)、[Playfair Display](https://github.com/google/fonts/blob/main/ofl/playfairdisplay/OFL.txt)。

更新字体时使用新的版本文件名，并同步 CSS 和许可，避免覆盖已有长期缓存资源。
