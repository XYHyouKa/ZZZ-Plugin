# 中文字体与模板验证

中文使用汉仪字库官方 **9.00.00** 文黑 55W / 65W / 75W / 85W，CSS 字重分别为 **500 / 600 / 700 / 800**。来源、版本及 SHA-256 记录在 [wenhei.json](../resources/common/fonts/wenhei.json)。字体文件不随 Git 分发；插件启动时从清单中的官方地址获取并校验，已有正确缓存时不联网。

缓存位于 `resources/common/fonts/HYWenHei-*W.ttf`。可以提前运行 `pnpm fonts`，也可以手动把与清单校验值一致的官方文件放入该目录。下载失败会保留已有文件，插件记录警告并继续使用后备字体；再次启动或运行 `pnpm fonts` 可重试。字体使用范围遵循权利方的许可。

`ZZZ-WenHei` 的 `unicode-range` 仅覆盖汉字、中文及全角标点，ASCII 数字、英文和符号继续沿用原字体。`zzz`（印品鸿蒙体）及 `tttgbnumber` 不替换、不重新下载。后备字体通过同级 `genshin` 插件的真实相对路径 `../../../../genshin/resources/font/` 加载。

| 字重 | 实际用途 |
| --- | --- |
| 55W / 500 | 属性标签、正文、表格内容、说明及提示；原 `no-zzz-font` 数字继续优先 `tttgbnumber` |
| 65W / 600 | 音擎名称、次级标题、表头、一般玩家昵称、帮助命令 |
| 75W / 700 | 驱动盘名称、属性小标题、列表角色名、完整角色名、正文强调、选中技能、战绩结果 |
| 85W / 800 | 角色主名称、技能名称、主要页面/区块标题、首领/排行榜名称；主标题额外轻描边，徽标位图不变 |

逐模板的 71 项选择器与目标字重见 [font-weights.json](../tests/fixtures/font-weights.json)。技能/影画的 `strong` 和 `b` 单独使用 75W，避免旧 `font-weight: normal` 覆盖强调效果。驱动盘新版卡片的名称、主属性标签、副属性标签字号分别为 18px、16px、15px，其余既有字号和原有数字字体文件保持不变。

## 混排对齐与标题加粗

中文与原数字字体直接混排时，旧字体较大的 ascent 仍参与行框计算，使文黑笔画在居中的行框里偏下。公共 `wenhei` mixin 现在使用原数字文件的度量别名：所有混排字体统一为 85% ascent、15% descent、0 line gap，对应文黑的排版度量；字形文件不修改。仅使用文黑语义样式的组件使用这些别名，其他原有装饰文字仍使用原字体。

默认行高统一为 `1.35`，接近原印品鸿蒙体的 `1.346em` 行高；属性细项的 `1.1` 和影画正文的 `1.5` 保留。公共斜纹标题改为文字与装饰居中，去掉原先对原字体的底部内边距补偿；帮助模块图标和标题也按中心对齐。没有逐模板添加上移像素。

角色主名称等采用真实 85W / 800，并通过公共 `display` mixin 增加 `0.012em` 的轻描边，增强接近原主字体的视觉分量。正文和数字专用字段不应用该描边，浏览器合成粗体保持关闭。

## 本地复验

```sh
pnpm install
pnpm fonts
pnpm build:css
pnpm exec playwright install chromium
pnpm test:fonts
```

Windows 可将 `FONT_BROWSER` 设为已有 Edge 的可执行文件路径，复用浏览器。验证通过 `art-template` 执行原 HTML 的继承、循环、条件和局部模板，使用合成账号/战斗数据及占位头像，不调用游戏账号接口。截图及浏览器实际字体记录写入被忽略的 `output/fonts/after/`。

PR CI 渲染 PR 基准、文黑初版 `0760c1d` 与当前提交的 15 个真实模板，通过 Chromium DevTools 检查 71 项计算字重、中文实际字体、混排度量、原数字字体和字体路径。同时检查 8 组笔画/图标中心偏差不超过 1.25 CSS px，并用真实浏览器截图确认标题比 75W 对照增加至少 12% 的可见笔画覆盖量。前后截图、`index.html`（PR 基线对比）、`review.html`（文黑初版对比）与 JSON 记录保存为 `font-template-comparison` artifact。该工作流只验证，不合并或发布运行分支。

归档后先运行 `node scripts/prepare-font-baseline.mjs <归档的 resources 目录>`。脚本按归档版本自己的 `wenhei.json` 准备字体，优先复用当前缓存中哈希一致的文件；版本或内容不一致时从归档清单的地址获取并校验。不会把当前字体版本直接覆盖到旧基线。

含官方字体清单的基线也必须没有字体 404，并按其自身 CSS 字重验证实际中文字体。没有清单的早期模板保留原样，允许记录当时已知的后备路径 404，供历史对照。`verification.json` 的 `fontResourceChecks` 区分严格检查与旧版对照。

驱动盘卡片的语义与布局验证见 [drive-cards.md](drive-cards.md)。
