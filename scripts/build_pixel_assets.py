#!/usr/bin/env python3
"""
《命运卡包》Phase 6 像素素材精简提取 + 16x16 占位精灵图生成脚本
- 绝不修改原 /assets 源素材目录
- 按需提取并规范化对齐角色/头像分层组件、UI 图集、字体、光标、室内场景与动态家具至 public/assets/pixel/
- 按 LimeZu 调色盘与 16x16 像素密度绘制卡包、卡牌框、免死护盾、6面骰子占位 PNG，方便作者后续直接覆盖替换
"""

import os
import shutil
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets"
OUT = ROOT / "public" / "assets" / "pixel"

# ---------------------------------------------------------------------------
# 1. 调色盘（取自 assets/moderninteriors-win/Palettes/palette_interiors.png）
# ---------------------------------------------------------------------------
PAL = {
    "outline": (42, 42, 58, 255),        # LimeZu 标志性深蓝紫描边（不死黑）
    "dark": (65, 68, 92, 255),
    "slate": (106, 114, 145, 255),
    "silver": (182, 190, 212, 255),
    "white": (244, 246, 252, 255),
    "cream": (252, 241, 214, 255),
    # 蓝（稀有 / 成长）
    "blue_dark": (46, 86, 168, 255),
    "blue": (68, 136, 224, 255),
    "blue_light": (146, 212, 250, 255),
    # 绿（免费 / 养生）
    "green_dark": (46, 118, 78, 255),
    "green": (82, 178, 94, 255),
    "green_light": (166, 232, 146, 255),
    # 紫（史诗 / 奇迹）
    "purple_dark": (84, 56, 138, 255),
    "purple": (134, 92, 206, 255),
    "purple_light": (204, 174, 248, 255),
    # 金（传奇 / 财富 / 初生）
    "gold_dark": (164, 98, 34, 255),
    "gold": (236, 172, 48, 255),
    "gold_light": (254, 234, 132, 255),
    # 红粉（邂逅 / 赌徒 / UR / 死亡）
    "red_dark": (136, 36, 52, 255),
    "red": (218, 66, 78, 255),
    "red_light": (252, 152, 162, 255),
    "pink_dark": (168, 68, 114, 255),
    "pink": (236, 118, 166, 255),
    "pink_light": (254, 196, 218, 255),
    # 暖棕
    "brown_dark": (104, 68, 52, 255),
    "brown": (168, 116, 78, 255),
    "trans": (0, 0, 0, 0),
}


def ensure_dir(p: Path) -> Path:
    p.mkdir(parents=True, exist_ok=True)
    return p


def copy_fonts_and_ui():
    # 1. Fusion 12px 简中字体
    font_src = (
        SRC
        / "fusion-pixel-font-12px-proportional-ttf.woff2-v2026.11.10"
        / "fusion-pixel-12px-proportional-zh_hans.ttf.woff2"
    )
    font_out = ensure_dir(OUT / "fonts")
    shutil.copy2(font_src, font_out / "fusion-pixel-12px-zh_hans.woff2")

    # 2. Modern UI Style 2 & 气泡精灵图
    ui_out = ensure_dir(OUT / "ui")
    shutil.copy2(
        SRC / "modernuserinterface-win" / "16x16" / "Modern_UI_Style_2.png",
        ui_out / "Modern_UI_Style_2.png",
    )
    shutil.copy2(
        SRC / "moderninteriors-win" / "4_User_Interface_Elements" / "UI_16x16.png",
        ui_out / "UI_16x16.png",
    )

    # 3. 裁切像素光标（16x16 -> 2x 放大 32x32，浏览器 CSS cursor 最锐利）
    cur_src = Image.open(SRC / "Controllers and Keyboard" / "cursors.png").convert("RGBA")
    # cursors.png 是 96x432，6列×27行，每格 16x16
    # row 0 col 0: 经典左上箭头; row 1 col 2: 像素白手套手指; row 0 col 4: 带红叉禁用箭头
    cursors_map = {
        "cursor_default.png": (0, 0),
        "cursor_pointer.png": (2, 1),
        "cursor_denied.png": (4, 0),
    }
    for name, (col, row) in cursors_map.items():
        tile = cur_src.crop((col * 16, row * 16, (col + 1) * 16, (row + 1) * 16))
        tile.resize((32, 32), Image.NEAREST).save(ui_out / name)


def normalize_adult_sheet(src_path: Path, dst_path: Path):
    """
    将 896x656 (或 Body 的 927x656) 成人角色表统一裁成轻量 384x192 (24列×6行, 每帧 16x32)：
    Row 0: 静态4方向 (col 0..3: 右/上/左/下)
    Row 1: 待机 4方向×6帧 (col 0..23; 朝下=18..23)
    Row 2: 行走 4方向×6帧 (col 0..23; 朝下=18..23)
    Row 3: 坐姿 (取原 Row 4 col 0..11)
    Row 4: 看手机 (col 0..11 取原 Row 6) + 看书 (col 12..23 取原 Row 7 col 0..11)
    Row 5: 受伤/发抖 (取原 Row 19 col 0..11)
    """
    im = Image.open(src_path).convert("RGBA")
    out = Image.new("RGBA", (384, 192), (0, 0, 0, 0))
    # Row 0, 1, 2 直接取前 384px 宽
    out.paste(im.crop((0, 0, 384, 96)), (0, 0))
    # Row 3: source row 4 (y=128..160), cols 0..11 (192px)
    if im.height >= 160:
        out.paste(im.crop((0, 128, 192, 160)), (0, 96))
    # Row 4 left: source row 6 phone (y=192..224), cols 0..11
    if im.height >= 224:
        out.paste(im.crop((0, 192, 192, 224)), (0, 128))
    # Row 4 right: source row 7 read book (y=224..256), cols 0..11
    if im.height >= 256:
        out.paste(im.crop((0, 224, 192, 256)), (192, 128))
    # Row 5: source row 19 hurt (y=608..640), cols 0..11
    if im.height >= 640:
        out.paste(im.crop((0, 608, 192, 640)), (0, 160))
    out.save(dst_path, optimize=True)


def normalize_kid_sheet(src_path: Path, dst_path: Path):
    """将儿童角色层统一裁成 384x96（Row 0 静态 + Row 1 待机 + Row 2 行走）"""
    im = Image.open(src_path).convert("RGBA")
    out = Image.new("RGBA", (384, 96), (0, 0, 0, 0))
    h = min(im.height, 96)
    w = min(im.width, 384)
    out.paste(im.crop((0, 0, w, h)), (0, 0))
    out.save(dst_path, optimize=True)


def normalize_portrait_sheet(src_path: Path, dst_path: Path):
    """取 Portrait_Generator 第 0 行 (320x32，含 10 帧 32x32 眨眼/说话动画)"""
    im = Image.open(src_path).convert("RGBA")
    out = im.crop((0, 0, 320, 32))
    out.save(dst_path, optimize=True)


def curate_character_parts():
    cg = SRC / "moderninteriors-win" / "2_Characters" / "Character_Generator"
    pg = SRC / "modernuserinterface-win" / "16x16" / "Portrait_Generator"

    # 1. 成人图层
    a_out = ensure_dir(OUT / "char_parts" / "adult")
    for sub in ("bodies", "eyes", "hairs", "outfits", "accessories"):
        ensure_dir(a_out / sub)

    for i in ("01", "02", "03", "04"):
        normalize_adult_sheet(cg / "Bodies" / "16x16" / f"Body_{i}.png", a_out / "bodies" / f"body_{i}.png")
        normalize_adult_sheet(cg / "Eyes" / "16x16" / f"Eyes_{i}.png", a_out / "eyes" / f"eyes_{i}.png")

    # 12 款高辨识度发型（6 偏男短发 + 6 偏女长发/丸子/波波头）× 5 常用发色（含 05 老年银发）
    hair_styles = ["01", "02", "06", "08", "12", "24", "04", "07", "10", "11", "15", "22"]
    hair_colors = ["01", "03", "04", "05", "07"]  # 栗棕、深棕、乌黑、银白(老年)、深蓝黑
    for st in hair_styles:
        for col in hair_colors:
            p = cg / "Hairstyles" / "16x16" / f"Hairstyle_{st}_{col}.png"
            if p.exists():
                normalize_adult_sheet(p, a_out / "hairs" / f"hair_{st}_{col}.png")

    # 精选 15 套服装覆盖人生各阶段 + 婚礼 + 医生
    outfits_pick = {
        "youth_school_m": "Outfit_27_01.png",
        "youth_school_f": "Outfit_28_01.png",
        "youth_casual_1": "Outfit_01_01.png",
        "youth_casual_2": "Outfit_02_01.png",
        "youth_casual_3": "Outfit_04_01.png",
        "adult_suit_navy": "Outfit_05_01.png",
        "adult_suit_tie": "Outfit_06_01.png",
        "adult_jacket": "Outfit_07_01.png",
        "adult_smart": "Outfit_10_01.png",
        "adult_blazer": "Outfit_22_01.png",
        "middle_coat": "Outfit_18_01.png",
        "elder_warm": "Outfit_23_01.png",
        "elder_lounge": "Outfit_25_01.png",
        "doctor_coat": "Outfit_12_01.png",
        "wedding_dress": "Outfit_33_01.png",
    }
    for alias, fname in outfits_pick.items():
        p = cg / "Outfits" / "16x16" / fname
        if p.exists():
            normalize_adult_sheet(p, a_out / "outfits" / f"{alias}.png")
        else:
            # 兜底匹配该编号第一个文件
            prefix = "_".join(fname.split("_")[:2]) + "_"
            matches = sorted((cg / "Outfits" / "16x16").glob(f"{prefix}*.png"))
            if matches:
                normalize_adult_sheet(matches[0], a_out / "outfits" / f"{alias}.png")

    acc_pick = {
        "glasses": "Accessory_15_Glasses_01.png",
        "mask": "Accessory_17_Medical_Mask_01.png",
        "beanie": "Accessory_11_Beanie_01.png",
        "cap": "Accessory_04_Snapback_01.png",
        "mustache": "Accessory_12_Mustache_01.png",
    }
    for alias, fname in acc_pick.items():
        p = cg / "Accessories" / "16x16" / fname
        if p.exists():
            normalize_adult_sheet(p, a_out / "accessories" / f"{alias}.png")

    # 2. 儿童图层
    k_out = ensure_dir(OUT / "char_parts" / "kid")
    for sub in ("bodies", "eyes", "hairs", "outfits"):
        ensure_dir(k_out / sub)

    for i in ("1", "2", "3", "4"):
        normalize_kid_sheet(cg / "Bodies_kids" / "16x16" / f"Body_{i}_kid.png", k_out / "bodies" / f"body_0{i}.png")
        normalize_kid_sheet(cg / "Eyes_kids" / "16x16" / f"Eyes_kids_{i}.png", k_out / "eyes" / f"eyes_0{i}.png")

    for i in range(1, 6):
        normalize_kid_sheet(cg / "Outfits_kids" / "16x16" / f"Outfit_kid_{i}.png", k_out / "outfits" / f"kid_outfit_{i}.png")

    for st in range(1, 7):
        for col in range(1, 6):
            p = cg / "Hairstyles_kids" / "16x16" / f"Hairstyle_kid_{st}_{col}.png"
            if p.exists():
                normalize_kid_sheet(p, k_out / "hairs" / f"kid_hair_{st}_{col}.png")

    # 3. 像素大头贴图层（Portrait_Generator）
    p_out = ensure_dir(OUT / "char_parts" / "portrait")
    for sub in ("skins", "eyes", "hairs", "accessories"):
        ensure_dir(p_out / sub)

    for i in ("1", "2", "3", "4"):
        normalize_portrait_sheet(pg / "Skins" / f"PG_Skin_{i}.png", p_out / "skins" / f"skin_0{i}.png")
        normalize_portrait_sheet(pg / "Eyes" / f"PG_Eyes_0{i}.png", p_out / "eyes" / f"eyes_0{i}.png")

    # PG_Hairstyle_{st}_{c}.png (注意 c 是 1..7 单位数字)
    for st in hair_styles:
        for col in hair_colors:
            c_int = str(int(col))
            p = pg / "Hairstyles" / f"PG_Hairstyle_{st}_{c_int}.png"
            if p.exists():
                normalize_portrait_sheet(p, p_out / "hairs" / f"hair_{st}_{col}.png")

    pg_acc_pick = {
        "glasses": "PG_Accessory_15_Glasses_1.png",
        "mask": "PG_Accessory_17_Medical_Mask_1.png",
        "beanie": "PG_Accessory_11_Beanie_1.png",
        "cap": "PG_Accessory_04_Snapback_1.png",
        "mustache": "PG_Accessory_12_Mustache_1.png",
    }
    for alias, fname in pg_acc_pick.items():
        p = pg / "Accessories" / fname
        if p.exists():
            normalize_portrait_sheet(p, p_out / "accessories" / f"{alias}.png")


def build_rooms():
    rooms_out = ensure_dir(OUT / "rooms")
    anim_out = ensure_dir(rooms_out / "anim")
    hd = SRC / "moderninteriors-win" / "6_Home_Designs"

    # 1. 复制现成的精品分层房间预览图
    premade_rooms = {
        "room_home.png": hd / "Generic_Home_Designs" / "16x16" / "Generic_Home_1_preview_16x16.png",
        "room_condo.png": hd / "Condominium_Designs" / "16x16" / "Condominium_Design_2_preview.png",
        "room_japanese.png": hd / "Japanese_Interiors_Home_Designs" / "16x16" / "Japanese_Home_1_preview_16x16.png",
        "room_gym.png": hd / "Gym_Designs" / "16x16" / "Gym_2_preview.png",
        "room_cafe.png": hd / "Ice-Cream_Shop_Designs" / "16x16" / "Ice_Cream_Shop_Design_preview.png",
        "room_museum.png": hd / "Museum_Designs" / "16x16" / "Museum_entrance_preview.png",
        "room_invest.png": hd / "TV_Studio_Designs" / "16x16" / "Tv_Studio_Design_preview.png",
    }
    for name, src_p in premade_rooms.items():
        shutil.copy2(src_p, rooms_out / name)

    # 2. 用 LimeZu 真实 16x16 图块拼装 4 间专属房间（教室图书馆、现代办公室、现代医院、阳光公园庭院）
    # 所有拼装房间统一 224x160（14×10 格 16x16）
    rb_floors = Image.open(SRC / "moderninteriors-win" / "1_Interiors" / "16x16" / "Room_Builder_subfiles" / "Room_Builder_Floors_16x16.png").convert("RGBA")
    rb_walls = Image.open(SRC / "moderninteriors-win" / "1_Interiors" / "16x16" / "Room_Builder_subfiles" / "Room_Builder_Walls_16x16.png").convert("RGBA")
    ts_class = Image.open(SRC / "moderninteriors-win" / "1_Interiors" / "16x16" / "Theme_Sorter" / "5_Classroom_and_library_16x16.png").convert("RGBA")
    ts_hosp = Image.open(SRC / "moderninteriors-win" / "1_Interiors" / "16x16" / "Theme_Sorter" / "19_Hospital_16x16.png").convert("RGBA")
    ts_conf = Image.open(SRC / "moderninteriors-win" / "1_Interiors" / "16x16" / "Theme_Sorter" / "13_Conference_Hall_16x16.png").convert("RGBA")

    def make_room_shell(w_tiles: int, h_tiles: int, floor_color, floor_alt, wall_top, wall_face, trim_color):
        """生成干净的 LimeZu 透视感室内墙体与地板壳（每格 16x16，带顶墙+墙面+踢脚线+地板格纹）"""
        W, H = w_tiles * 16, h_tiles * 16
        img = Image.new("RGBA", (W, H), PAL["outline"])
        d = ImageDraw.Draw(img)
        # 外框白墙顶（仿 6_Home_Designs 风格）
        d.rectangle([0, 0, W - 1, H - 1], fill=PAL["outline"])
        d.rectangle([2, 2, W - 3, H - 3], fill=wall_top)
        # 内室区域：x=8..W-9, y=8..H-9
        # 后墙面 y=8..44
        d.rectangle([8, 8, W - 9, 44], fill=wall_face)
        # 踢脚线 y=44..48
        d.rectangle([8, 44, W - 9, 47], fill=trim_color)
        d.line([(8, 47), (W - 9, 47)], fill=PAL["outline"])
        # 侧墙阴影
        d.rectangle([8, 8, 12, H - 9], fill=trim_color)
        d.rectangle([W - 13, 8, W - 9, H - 9], fill=trim_color)
        # 地板格纹 y=48..H-9
        for ty in range(3, h_tiles):
            for tx in range(0, w_tiles):
                x0 = max(13, tx * 16)
                y0 = max(48, ty * 16)
                x1 = min(W - 14, (tx + 1) * 16 - 1)
                y1 = min(H - 9, (ty + 1) * 16 - 1)
                if x0 <= x1 and y0 <= y1:
                    c = floor_color if (tx + ty) % 2 == 0 else floor_alt
                    d.rectangle([x0, y0, x1, y1], fill=c)
        # 底部入口门槛留白
        door_x = (W // 2) - 16
        d.rectangle([door_x, H - 8, door_x + 31, H - 1], fill=floor_color)
        d.line([(door_x, H - 8), (door_x, H - 1)], fill=PAL["outline"])
        d.line([(door_x + 31, H - 8), (door_x + 31, H - 1)], fill=PAL["outline"])
        # 墙面顶部描边
        d.line([(8, 8), (W - 9, 8)], fill=PAL["outline"])
        return img

    def paste_crop(dst: Image.Image, src: Image.Image, box, pos):
        piece = src.crop(box)
        dst.alpha_composite(piece, pos)

    # A) 教室与图书馆 room_classroom.png (224x160)
    cls = make_room_shell(
        14, 10,
        floor_color=(214, 184, 146, 255),
        floor_alt=(204, 174, 136, 255),
        wall_top=(238, 240, 246, 255),
        wall_face=(224, 232, 242, 255),
        trim_color=(172, 180, 198, 255),
    )
    # 书架 (ts_class: 宽度48, 高度48 @ x=0..48, y=208..256 -> 验证尺寸 ts_class 为 256x544)
    # 先用安全坐标裁切 ts_class 里的书架、黑板、地球仪、课桌
    # ts_class 宽 256 (16 cols)
    # 黑板在 row 4..5, col 10..12 (x=160..208, y=64..96) 或 x=208..240, y=80..112
    paste_crop(cls, ts_class, (0, 208, 48, 256), (16, 12))     # 左侧大书架
    paste_crop(cls, ts_class, (0, 208, 48, 256), (160, 12))    # 右侧大书架
    paste_crop(cls, ts_class, (208, 80, 240, 112), (96, 14))   # 中央黑板
    paste_crop(cls, ts_class, (208, 16, 240, 48), (68, 16))    # 地球仪架
    # 课桌椅两排
    paste_crop(cls, ts_class, (112, 48, 160, 80), (36, 72))    # 书桌
    paste_crop(cls, ts_class, (112, 48, 160, 80), (140, 72))   # 书桌
    paste_crop(cls, ts_class, (16, 16, 80, 48), (80, 108))     # 课桌排
    cls.save(rooms_out / "room_classroom.png", optimize=True)

    # B) 现代办公室 room_office.png (224x160)
    off = make_room_shell(
        14, 10,
        floor_color=(196, 204, 218, 255),
        floor_alt=(188, 196, 212, 255),
        wall_top=(236, 240, 248, 255),
        wall_face=(204, 214, 228, 255),
        trim_color=(148, 158, 178, 255),
    )
    # 墙面白板 + 投影幕布
    paste_crop(off, ts_hosp, (0, 0, 32, 32), (20, 10))         # 白板
    paste_crop(off, ts_hosp, (32, 0, 64, 32), (56, 10))        # 公告板
    paste_crop(off, ts_conf, (160, 16, 192, 56), (170, 8))     # 投影幕布
    # 3联电脑工位 + 独立电脑桌
    paste_crop(off, ts_class, (48, 160, 144, 208), (18, 46))   # 3联电脑工位
    paste_crop(off, ts_conf, (128, 64, 208, 96), (124, 96))    # 高管红木办公桌
    # 绿植盆栽 (干净裁切)
    paste_crop(off, ts_hosp, (48, 176, 80, 224), (16, 100))    # 茂盛大绿植
    paste_crop(off, ts_hosp, (16, 176, 32, 224), (184, 52))    # 窗边绿植
    off.save(rooms_out / "room_office.png", optimize=True)

    # C) 现代像素医院诊室 room_hospital.png (224x160)
    hosp = make_room_shell(
        14, 10,
        floor_color=(226, 238, 242, 255),
        floor_alt=(216, 230, 236, 255),
        wall_top=(240, 246, 250, 255),
        wall_face=(214, 232, 238, 255),
        trim_color=(142, 176, 188, 255),
    )
    # 药品货架 & 挂号导诊台 & 医疗病床 & 候诊椅 & 盆栽
    paste_crop(hosp, ts_hosp, (80, 96, 144, 128), (16, 14))    # 两组药品架
    paste_crop(hosp, ts_hosp, (64, 144, 160, 186), (18, 44))   # 白色电脑导诊台
    paste_crop(hosp, ts_hosp, (80, 384, 112, 432), (166, 52))  # 医疗病床
    paste_crop(hosp, ts_hosp, (128, 432, 160, 480), (166, 102)) # 体检诊疗椅
    paste_crop(hosp, ts_hosp, (112, 304, 128, 324), (34, 112)) # 候诊椅1
    paste_crop(hosp, ts_hosp, (112, 304, 128, 324), (54, 112)) # 候诊椅2
    paste_crop(hosp, ts_hosp, (16, 176, 32, 224), (14, 102))   # 绿植
    # 墙面红十字像素标牌
    hd_draw = ImageDraw.Draw(hosp)
    hd_draw.rectangle([104, 12, 124, 28], fill=PAL["white"], outline=PAL["outline"])
    hd_draw.rectangle([112, 15, 116, 25], fill=PAL["red"])
    hd_draw.rectangle([109, 18, 119, 22], fill=PAL["red"])
    hosp.save(rooms_out / "room_hospital.png", optimize=True)

    # D) 阳光公园小庭院 room_park.png (224x160)
    park = Image.new("RGBA", (224, 160), PAL["green"])
    pd = ImageDraw.Draw(park)
    # 棋盘感柔和草坪纹理
    for ty in range(10):
        for tx in range(14):
            c = (130, 194, 108, 255) if (tx + ty) % 2 == 0 else (122, 186, 100, 255)
            pd.rectangle([tx * 16, ty * 16, tx * 16 + 15, ty * 16 + 15], fill=c)
    # 十字石板小径
    pd.rectangle([88, 16, 135, 159], fill=(214, 212, 200, 255))
    pd.rectangle([16, 68, 207, 108], fill=(214, 212, 200, 255))
    for py in range(16, 160, 16):
        pd.rectangle([90, py + 2, 110, py + 13], fill=(228, 226, 216, 255), outline=(176, 174, 164, 255))
        pd.rectangle([114, py + 2, 133, py + 13], fill=(228, 226, 216, 255), outline=(176, 174, 164, 255))
    for px in range(20, 204, 24):
        if 84 <= px <= 136:
            continue
        pd.rectangle([px, 74, px + 18, 102], fill=(228, 226, 216, 255), outline=(176, 174, 164, 255))
    # 木栅栏围边
    pd.rectangle([0, 0, 223, 14], fill=(168, 122, 82, 255), outline=PAL["outline"])
    for fx in range(8, 224, 16):
        pd.rectangle([fx, 2, fx + 4, 13], fill=(208, 162, 114, 255), outline=PAL["outline"])
    # 公园长椅（左上、右上）
    for bx in (26, 154):
        pd.rectangle([bx, 42, bx + 44, 54], fill=(176, 116, 72, 255), outline=PAL["outline"])
        pd.rectangle([bx + 2, 44, bx + 42, 48], fill=(212, 152, 98, 255))
        pd.rectangle([bx + 4, 54, bx + 8, 58], fill=PAL["dark"])
        pd.rectangle([bx + 36, 54, bx + 40, 58], fill=PAL["dark"])
    # 四角干净放置 LimeZu 真实绿植树 & 花盆
    paste_crop(park, ts_hosp, (48, 176, 80, 224), (8, 14))
    paste_crop(park, ts_hosp, (48, 176, 80, 224), (186, 14))
    paste_crop(park, ts_hosp, (32, 176, 48, 224), (14, 108))
    paste_crop(park, ts_hosp, (32, 176, 48, 224), (192, 108))
    paste_crop(park, ts_hosp, (0, 304, 32, 320), (42, 124))    # 花盆装饰
    paste_crop(park, ts_hosp, (48, 304, 80, 320), (154, 124))  # 花盆装饰
    park.save(rooms_out / "room_park.png", optimize=True)

    # 3. 精选动态家具精灵表
    anim_src = SRC / "moderninteriors-win" / "3_Animated_objects" / "16x16" / "spritesheets"
    anim_files = [
        "animated_treadmill.png",
        "animated_TV_reportage.png",
        "animated_coffee.png",
        "animated_butterfly_1_idle.png",
        "animated_candle.png",
        "animated_hospital_screen_color.png",
    ]
    for fn in anim_files:
        p = anim_src / fn
        if p.exists():
            shutil.copy2(p, anim_out / fn)


# ---------------------------------------------------------------------------
# 2. 自绘 16x16 像素风格占位精灵图（卡包、卡牌框、免死盾、6面骰子）
# ---------------------------------------------------------------------------
def draw_pixel_icon_16(img: Image.Image, ox: int, oy: int, icon_type: str, fg, hi):
    """在指定偏移处绘制 12x12 ~ 14x14 的精致 16x16 像素密度徽章"""
    d = ImageDraw.Draw(img)
    ol = PAL["outline"]

    if icon_type == "star":  # 初生 / 奇迹
        pts = [
            "......oo......",
            ".....oHfo.....",
            ".....oHfo.....",
            ".ooooHHffoooo.",
            "oHHHffffffHHHo",
            ".ooHffffffHoo.",
            "..oHffffffHo..",
            "..oHffooHfHo..",
            ".oHffo..offHo.",
            ".oHoo....ooHo.",
            ".oo........oo.",
        ]
    elif icon_type == "coin":  # 财富
        pts = [
            "...oooooo...",
            "..oHHHHffo..",
            ".oHHffHfffo.",
            "oHHfoHHofffo",
            "oHfofHHfofoo",
            "oHfofHHfofoo",
            "oHfofHHfofoo",
            "oHffoHHofffo",
            ".oHfffffffo.",
            "..offffffo..",
            "...oooooo...",
        ]
    elif icon_type == "heart":  # 邂逅
        pts = [
            "..ooo..ooo..",
            ".oHHfooHHfo.",
            "oHHHffHHfffo",
            "oHHffffffffo",
            "oHfffffffffo",
            ".oHfffffffo.",
            "..oHfffffo..",
            "...oHfffo...",
            "....oHfo....",
            ".....oo.....",
        ]
    elif icon_type == "skull":  # 赌徒 / 死亡
        pts = [
            "...oooooo...",
            "..oHHHHffo..",
            ".oHHffffffo.",
            ".oHooHHoofo.",
            ".oHooHHoofo.",
            ".oHHfoofffo.",
            "..oHfffffo..",
            "..oHofofo...",
            "...oooooo...",
        ]
    elif icon_type == "cross":  # 养生
        pts = [
            "....oooo....",
            "....oHHo....",
            "....oHfo....",
            ".ooooHfoooo.",
            "oHHHHffHHHfo",
            "oHfffffffffo",
            ".ooooHfoooo.",
            "....oHfo....",
            "....oHfo....",
            "....oooo....",
        ]
    elif icon_type == "bolt":  # 成长
        pts = [
            ".....ooooo..",
            "....oHHffo..",
            "...oHHffo...",
            "..oHHffoooo.",
            ".oHHHfffffo.",
            ".oooooHffo..",
            ".....oHfo...",
            "....oHfo....",
            "...oHfo.....",
            "...ooo......",
        ]
    else:  # 基础命运菱形
        pts = [
            ".....oo.....",
            "....oHHo....",
            "...oHHffo...",
            "..oHHffffo..",
            ".oHHffHHffo.",
            "..oHfffffo..",
            "...oHfffo...",
            "....oHfo....",
            ".....oo.....",
        ]

    h = len(pts)
    w = len(pts[0])
    sx = ox - w // 2
    sy = oy - h // 2
    for ry, row in enumerate(pts):
        for rx, ch in enumerate(row):
            if ch == "o":
                d.point((sx + rx, sy + ry), fill=ol)
            elif ch == "f":
                d.point((sx + rx, sy + ry), fill=fg)
            elif ch == "H":
                d.point((sx + rx, sy + ry), fill=hi)


def draw_pack_sprite(path: Path, body, dark, trim, hi, icon_type: str, tier_dots: int):
    """绘制 32x40 纯像素锯齿命运卡包"""
    img = Image.new("RGBA", (32, 40), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    ol = PAL["outline"]

    # 顶部和底部锯齿封口
    for x in range(4, 28, 4):
        d.rectangle([x, 1, x + 2, 3], fill=ol)
        d.point((x + 1, 2), fill=hi)
        d.rectangle([x, 36, x + 2, 38], fill=ol)
        d.point((x + 1, 37), fill=dark)

    # 主外框
    d.rectangle([3, 3, 28, 36], fill=ol)
    # 封条顶底
    d.rectangle([4, 4, 27, 7], fill=trim)
    d.line([(4, 4), (27, 4)], fill=hi)
    d.line([(4, 7), (27, 7)], fill=ol)
    d.rectangle([4, 33, 27, 35], fill=dark)
    d.line([(4, 33), (27, 33)], fill=ol)

    # 袋身主色 + 左侧高光 + 右侧暗部立体感
    d.rectangle([4, 8, 27, 32], fill=body)
    d.rectangle([5, 9, 7, 31], fill=hi)
    d.rectangle([25, 9, 27, 31], fill=dark)
    # 内边框装饰线
    d.rectangle([6, 10, 25, 30], outline=trim)
    # 中央深色底徽章区
    d.rectangle([8, 12, 23, 27], fill=PAL["outline"])
    d.rectangle([9, 13, 22, 26], fill=dark)

    # 主题像素图标
    draw_pixel_icon_16(img, 16, 20, icon_type, trim, hi)

    # 顶部档位星星点（稀有1点/史诗2点/传奇3点）
    if tier_dots > 0:
        start_x = 16 - (tier_dots * 4 - 2) // 2
        for i in range(tier_dots):
            px = start_x + i * 4
            d.rectangle([px, 5, px + 1, 6], fill=PAL["white"])

    img.save(path, optimize=True)


def draw_card_frame(path: Path, border, dark, hi, inner_bg, is_back=False, is_death=False):
    """绘制 48x64 纯像素卡牌边框（或卡背）"""
    img = Image.new("RGBA", (48, 64), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    ol = PAL["outline"]

    # 切角像素卡片外廓
    d.rectangle([2, 1, 45, 62], fill=ol)
    d.rectangle([1, 2, 46, 61], fill=ol)
    # 边框主体
    d.rectangle([2, 2, 45, 61], fill=border)
    # 左上高光 + 右下暗边
    d.line([(3, 2), (44, 2)], fill=hi)
    d.line([(2, 3), (2, 60)], fill=hi)
    d.line([(3, 61), (44, 61)], fill=dark)
    d.line([(45, 3), (45, 60)], fill=dark)

    # 四角像素铆钉
    for cx, cy in [(4, 4), (42, 4), (4, 58), (42, 58)]:
        d.rectangle([cx, cy, cx + 1, cy + 1], fill=hi)

    if is_back:
        d.rectangle([5, 5, 42, 58], fill=ol)
        d.rectangle([6, 6, 41, 57], fill=inner_bg)
        # 菱形格纹
        for y in range(8, 56, 4):
            for x in range(8, 40, 4):
                if (x + y) % 8 == 0:
                    d.point((x, y), fill=dark)
        d.rectangle([12, 18, 35, 45], fill=ol)
        d.rectangle([13, 19, 34, 44], fill=dark)
        draw_pixel_icon_16(img, 24, 32, "star", PAL["gold"], PAL["gold_light"])
    else:
        # 透明内容窗（方便前端/Phaser 叠加图标与文字）
        d.rectangle([5, 5, 42, 58], fill=ol)
        d.rectangle([6, 6, 41, 57], fill=inner_bg)
        # 顶部稀有度饰条
        d.rectangle([8, 8, 39, 11], fill=dark)
        d.line([(8, 8), (39, 8)], fill=hi)
        if is_death:
            draw_pixel_icon_16(img, 24, 32, "skull", PAL["red_light"], PAL["white"])

    img.save(path, optimize=True)


def draw_shield_icon(path: Path):
    """绘制 16x16 免死护身符像素盾"""
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    grid = [
        "....oooooooo....",
        "..ooHHHHHHHHoo..",
        ".oHHggggggggHHo.",
        ".oHggGGGGGGggHo.",
        ".oHgGggHHggGgHo.",
        ".oHgGgHHHHgGgHo.",
        ".oHgGgHHHHgGgHo.",
        ".oHgGggHHggGgHo.",
        ".oHggGGGGGGggHo.",
        "..oHggggggggHo..",
        "..oHggddddggHo..",
        "...oHggddggHo...",
        "....oHggggHo....",
        ".....oHggHo.....",
        "......oHHo......",
        ".......oo.......",
    ]
    cmap = {
        "o": PAL["outline"],
        "H": PAL["gold_light"],
        "g": PAL["green"],
        "G": PAL["green_light"],
        "d": PAL["green_dark"],
    }
    for y, row in enumerate(grid):
        for x, ch in enumerate(row):
            if ch in cmap:
                d.point((x, y), fill=cmap[ch])
    img.save(path, optimize=True)


def draw_dice_sheet(path: Path, body, shade, hi, pip_main, pip_one):
    """绘制 144x24 (6帧×24x24) 像素 6 面骰子精灵表"""
    img = Image.new("RGBA", (144, 24), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    ol = PAL["outline"]

    pips_pos = {
        1: [(12, 12)],
        2: [(7, 7), (17, 17)],
        3: [(7, 7), (12, 12), (17, 17)],
        4: [(7, 7), (17, 7), (7, 17), (17, 17)],
        5: [(7, 7), (17, 7), (12, 12), (7, 17), (17, 17)],
        6: [(7, 6), (17, 6), (7, 12), (17, 12), (7, 18), (17, 18)],
    }

    for face in range(1, 7):
        ox = (face - 1) * 24
        # 切角方块
        d.rectangle([ox + 2, 1, ox + 21, 22], fill=ol)
        d.rectangle([ox + 1, 2, ox + 22, 21], fill=ol)
        d.rectangle([ox + 2, 2, ox + 21, 21], fill=body)
        # 像素高光与底阴影
        d.line([(ox + 3, 2), (ox + 20, 2)], fill=hi)
        d.line([(ox + 2, 3), (ox + 2, 20)], fill=hi)
        d.rectangle([ox + 3, 19, ox + 21, 21], fill=shade)
        d.rectangle([ox + 20, 3, ox + 21, 20], fill=shade)

        for px, py in pips_pos[face]:
            c = pip_one if face in (1, 4) else pip_main
            if face == 1:
                d.rectangle([ox + px - 2, py - 2, ox + px + 2, py + 2], fill=c)
                d.point((ox + px - 1, py - 1), fill=hi)
            else:
                d.rectangle([ox + px - 1, py - 1, ox + px + 1, py + 1], fill=c)

    img.save(path, optimize=True)


def generate_placeholder_sprites():
    packs_out = ensure_dir(OUT / "packs")
    cards_out = ensure_dir(OUT / "cards")
    dice_out = ensure_dir(OUT / "dice")

    # 1. 基础包与初生包
    draw_pack_sprite(packs_out / "pack_birth.png", PAL["gold"], PAL["gold_dark"], PAL["gold_light"], PAL["white"], "star", 3)
    draw_pack_sprite(packs_out / "pack_basic.png", PAL["green"], PAL["green_dark"], PAL["green_light"], PAL["white"], "diamond", 0)

    # 2. 6 主题 × 3 档位付费包（18 款）
    themes = {
        "wealth": ("coin", PAL["gold"], PAL["gold_dark"]),
        "encounter": ("heart", PAL["pink"], PAL["pink_dark"]),
        "miracle": ("star", PAL["purple"], PAL["purple_dark"]),
        "gambler": ("skull", PAL["red"], PAL["red_dark"]),
        "wellness": ("cross", PAL["green"], PAL["green_dark"]),
        "growth": ("bolt", PAL["blue"], PAL["blue_dark"]),
    }
    tiers = {
        "rare": (PAL["blue_light"], PAL["white"], 1),
        "epic": (PAL["purple_light"], PAL["white"], 2),
        "legendary": (PAL["gold_light"], PAL["white"], 3),
    }
    for t_key, (icon, body, dark) in themes.items():
        for tier_key, (trim, hi, dots) in tiers.items():
            draw_pack_sprite(
                packs_out / f"pack_{t_key}_{tier_key}.png",
                body=body,
                dark=dark,
                trim=trim,
                hi=hi,
                icon_type=icon,
                tier_dots=dots,
            )

    # 3. 卡牌边框与卡背、免死盾
    draw_card_frame(cards_out / "card_back.png", PAL["blue"], PAL["blue_dark"], PAL["blue_light"], PAL["dark"], is_back=True)
    draw_card_frame(cards_out / "card_frame_N.png", PAL["silver"], PAL["slate"], PAL["white"], (236, 240, 248, 255))
    draw_card_frame(cards_out / "card_frame_R.png", PAL["blue"], PAL["blue_dark"], PAL["blue_light"], (232, 244, 254, 255))
    draw_card_frame(cards_out / "card_frame_SR.png", PAL["purple"], PAL["purple_dark"], PAL["purple_light"], (242, 236, 254, 255))
    draw_card_frame(cards_out / "card_frame_SSR.png", PAL["gold"], PAL["gold_dark"], PAL["gold_light"], (254, 248, 224, 255))
    draw_card_frame(cards_out / "card_frame_UR.png", PAL["pink"], PAL["red_dark"], PAL["gold_light"], (254, 236, 244, 255))
    draw_card_frame(cards_out / "card_frame_death.png", PAL["red"], PAL["red_dark"], PAL["red_light"], (64, 24, 34, 255), is_death=True)
    draw_shield_icon(cards_out / "item_shield.png")

    # 4. 6 面像素骰子（普通 + 金色幸运）
    draw_dice_sheet(dice_out / "dice_normal.png", PAL["white"], PAL["silver"], (255, 255, 255, 255), PAL["outline"], PAL["red"])
    draw_dice_sheet(dice_out / "dice_lucky.png", PAL["gold_light"], PAL["gold"], (255, 255, 230, 255), PAL["brown_dark"], PAL["red"])


def write_replace_guide():
    guide = """# 像素占位精灵图替换指南（`public/assets/pixel/`）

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
"""
    (OUT / "REPLACE_GUIDE.md").write_text(guide, encoding="utf-8")


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    ensure_dir(OUT)

    print("1/5 复制 Fusion 12px 字体、Modern UI Style 2 与像素光标...")
    copy_fonts_and_ui()
    print("2/5 精选并规范化对齐角色与大头贴分层组件...")
    curate_character_parts()
    print("3/5 整理与拼装 11 间俯视角像素小房间与动态家具...")
    build_rooms()
    print("4/5 绘制 16x16 风格占位卡包、卡牌框、免死盾、6 面骰子...")
    generate_placeholder_sprites()
    print("5/5 生成替换指南 REPLACE_GUIDE.md...")
    write_replace_guide()

    total_files = 0
    total_bytes = 0
    for p in OUT.rglob("*"):
        if p.is_file():
            total_files += 1
            total_bytes += p.stat().st_size
    print(f"完成！共输出 {total_files} 个精简像素文件，总计 {total_bytes / 1024 / 1024:.2f} MB。")


if __name__ == "__main__":
    main()
