# -*- coding: utf-8 -*-
"""生成 Ro 音乐新图标：紫渐变圆角底 + 黑胶唱片 + 音符。
高分辨率绘制后缩放，保证各尺寸抗锯齿。"""
from PIL import Image, ImageDraw, ImageFilter
import math, os

S = 2048  # 超采样分辨率
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'web')


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def make_base():
    """对角紫渐变背景（无圆角，圆角交给 maskable 系统处理；any 用途也好看）。"""
    img = Image.new('RGB', (S, S))
    px = img.load()
    c0 = (91, 91, 214)    # 品牌紫 #5b5bd6
    c1 = (124, 108, 240)  # #7c6cf0
    c2 = (58, 168, 216)   # 青 #3aa8d8
    for y in range(S):
        for x in range(S):
            # 沿左上->右下的对角渐变，中段过渡到青
            t = (x + y) / (2 * S)
            if t < 0.5:
                col = lerp(c0, c1, t / 0.5)
            else:
                col = lerp(c1, c2, (t - 0.5) / 0.5)
            px[x, y] = col
    return img


def draw_icon():
    img = make_base().convert('RGBA')
    d = ImageDraw.Draw(img, 'RGBA')
    cx = cy = S // 2

    # ---- 黑胶唱片主体 ----
    R = int(S * 0.315)          # 唱片外半径
    disc = (int(S * 0.05), int(S * 0.05), int(S * 2), int(S * 2))
    # 唱片盘：深紫近黑，带一点透明让底渐变透出
    d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=(26, 22, 58, 235))
    # 唱片高光边（左上亮）
    d.arc([cx - R, cy - R, cx + R, cy + R], start=200, end=300,
          fill=(255, 255, 255, 55), width=int(S * 0.012))

    # 唱片纹路：同心细环
    for frac, alpha in [(0.88, 30), (0.80, 26), (0.72, 22), (0.64, 18)]:
        r = int(R * frac)
        d.ellipse([cx - r, cy - r, cx + r, cy + r],
                  outline=(255, 255, 255, alpha), width=max(2, int(S * 0.004)))

    # ---- 中心标签 ----
    lr = int(R * 0.42)
    # 标签渐变：紫->青（用叠加半透明近似）
    label = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ld = ImageDraw.Draw(label, 'RGBA')
    for yy in range(cy - lr, cy + lr):
        for xx in range(cx - lr, cx + lr):
            if (xx - cx) ** 2 + (yy - cy) ** 2 <= lr ** 2:
                t = ((xx - cx) + (yy - cy) + 2 * lr) / (4 * lr)
                col = lerp((123, 92, 240), (58, 176, 216), t)
                ld.point((xx, yy), fill=(col[0], col[1], col[2], 255))
    img = Image.alpha_composite(img, label)
    d = ImageDraw.Draw(img, 'RGBA')
    # 标签边缘细线
    d.ellipse([cx - lr, cy - lr, cx + lr, cy + lr],
              outline=(255, 255, 255, 90), width=max(2, int(S * 0.005)))
    # ---- 白色音符（画在标签正中，收敛尺寸更精致）----
    nz = int(S * 0.078)  # 符头半径
    hx, hy = cx - int(nz * 0.35), cy + int(nz * 0.6)  # 符头中心（略偏左）
    # 符头（椭圆）
    d.ellipse([hx - nz, hy - int(nz * 0.70), hx + nz, hy + int(nz * 0.70)],
              fill=(255, 255, 255, 255))
    # 符干
    sw = int(nz * 0.30)
    sx = hx + nz - sw
    top = hy - int(nz * 2.7)
    d.rectangle([sx, top, sx + sw, hy + int(nz * 0.3)], fill=(255, 255, 255, 255))
    # 符尾旗帜（柔和弧形状）
    flag = [(sx + sw, top),
            (sx + sw + int(nz * 1.35), top + int(nz * 0.30)),
            (sx + sw + int(nz * 1.15), top + int(nz * 1.05)),
            (sx + sw + int(nz * 0.80), top + int(nz * 0.55)),
            (sx + sw, top + int(nz * 0.70))]
    d.polygon(flag, fill=(255, 255, 255, 255))

    return img.convert('RGB')


def main():
    icon = draw_icon()
    # 预览大图
    icon.save(os.path.join(OUT, '_icon_preview.png'))
    for size in (192, 512, 256, 64):
        name = {192: 'icon-192.png', 512: 'icon-512.png',
                256: 'icon_256.png', 64: 'icon_64.png'}[size]
        icon.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name))
        print('生成', name, size)
    print('预览:', os.path.join(OUT, '_icon_preview.png'))


if __name__ == '__main__':
    main()
