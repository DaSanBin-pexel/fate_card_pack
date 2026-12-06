# 游戏素材放置目录（public/assets）

本目录用于存放后续正式美术素材（支持像素风或高清 2D 手绘风格）：
- `characters/`：5 个人生阶段角色立绘或精灵图（对应 `src/game/assets/manifest.ts` 中的 `char_child` ~ `char_elder`）
- `packs/`：基础卡包与 6 大主题卡包贴图
- `cards/`：卡牌插画与稀有度边框
- `rooms/`：V2 二级界面俯视角小房间底图

Demo 阶段未放入图片时，游戏会自动使用程序生成的轻量占位图形；放入素材后只需更新 `src/game/assets/manifest.ts` 中的 `url` 与 `renderStyle`（`'pixel'` 或 `'smooth'`）即可生效。
