# 中文字体与模板验证

中文使用汉仪字库官方 **9.00.00** 文黑 55W / 65W / 75W / 85W，CSS 字重分别为 **500 / 600 / 700 / 800**。来源、版本及 SHA-256 记录在 [wenhei.json](../resources/common/fonts/wenhei.json)。字体文件不随 Git 分发；插件启动时从清单中的官方地址获取并校验，已有正确缓存时不联网。

缓存位于 `resources/common/fonts/HYWenHei-*W.ttf`。可以提前运行 `pnpm fonts`，也可以手动把与清单校验值一致的官方文件放入该目录。下载失败会保留已有文件，插件记录警告并继续使用后备字体；再次启动或运行 `pnpm fonts` 可重试。字体使用范围遵循权利方的许可。

`ZZZ-WenHei` 的 `unicode-range` 仅覆盖汉字、中文及全角标点，ASCII 数字、英文和符号继续沿用原字体。`zzz`（印品鸿蒙体）及 `tttgbnumber` 不替换、不重新下载。后备字体通过同级 `genshin` 插件的真实相对路径 `../../../../genshin/resources/font/` 加载。

| 字重 | 实际用途 |
| --- | --- |
| 55W / 500 | 属性标签、正文、表格内容、说明及提示；原 `no-zzz-font` 数字继续优先 `tttgbnumber` |
| 65W / 600 | 音擎/驱动盘名称、小列表名称、属性小标题、表头、一般玩家昵称、帮助命令 |
| 75W / 700 | 角色名、页面区块标题、技能名称、正文强调、选中技能、战绩结果、排行榜名称 |
| 85W / 800 | 帮助/版本主标题、迷宫诡域主标题与赛季大数值/排名徽标中的中文；徽标位图不变 |

逐模板的 69 项选择器与目标字重见 [font-weights.json](../tests/fixtures/font-weights.json)。技能/影画的 `strong` 和 `b` 单独使用 75W，避免旧 `font-weight: normal` 覆盖强调效果。字号、布局和原有数字字体来源保持不变。

## 本地复验

```sh
pnpm install
pnpm fonts
pnpm build:css
pnpm exec playwright install chromium
pnpm test:fonts
```

Windows 可将 `FONT_BROWSER` 设为已有 Edge 的可执行文件路径，复用浏览器。验证通过 `art-template` 执行原 HTML 的继承、循环、条件和局部模板，使用合成账号/战斗数据及占位头像，不调用游戏账号接口。截图及浏览器实际字体记录写入被忽略的 `output/fonts/after/`。

PR CI 同时渲染基准提交与修改后的 15 个真实模板，并通过 Chromium DevTools 检查 69 项计算字重及中文实际字体、原数字字体和字体路径。前后截图与 JSON 记录保存为 `font-template-comparison` artifact。该工作流只验证，不合并或发布运行分支。
