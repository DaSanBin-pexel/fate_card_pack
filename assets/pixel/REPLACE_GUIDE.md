# 像素占位精灵图替换指南（`public/assets/pixel/`）

本目录中的 **卡包、卡牌框、免死护盾、6 面骰子** 均按 LimeZu 16×16 像素密度与同调色盘绘制为标准透明 PNG。
以后你绘制好正式像素图后，**只需按相同文件名与推荐尺寸直接覆盖即可，无需修改任何代码**！

## 1. 卡包精灵图（`packs/`，推荐尺寸：`32×40` PNG）
- `pack_birth.png`：0 岁初生命运包
- `pack_basic.png`：免费基础命运包
- 18 款主题付费包：`pack_{theme}_{tier}.png`
  - `theme`：`wealth`（财富）/ `encounter`（邂逅）/ `miracle`（奇迹）/ `gambler`（赌徒）/ `wellness`（养生）/ `growth`（成长）
  - `tier`：`rare`（稀有）/ `epic`（史诗）/ `legendary`（传奇）

## 2. 卡牌边框与道具（`cards/`）
- `card_back.png`（`48×64`）：卡牌背面
- `card_frame_N.png` / `card_frame_R.png` / `card_frame_SR.png` / `card_frame_SSR.png` / `card_frame_UR.png`（`48×64`）：五档稀有度正面卡框
- `card_frame_death.png`（`48×64`）：死亡卡专属卡框
- `item_shield.png`（`16×16`）：免死护身符道具图标

## 3. 6 面骰子精灵表（`dice/`，尺寸：`144×24`，横向 6 帧，每帧 `24×24` 对应 1~6 点）
- `dice_normal.png`：常规 6 面像素骰子
- `dice_lucky.png`：金色幸运骰子

## 4. 室内小房间底图（`rooms/`，16×16 像素瓦片比例）
- `room_home.png` / `room_condo.png` / `room_japanese.png` / `room_gym.png` / `room_cafe.png` / `room_museum.png` / `room_invest.png`
- `room_classroom.png` / `room_office.png` / `room_hospital.png` / `room_park.png`
