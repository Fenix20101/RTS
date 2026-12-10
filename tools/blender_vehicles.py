# Модели техники в метрах по реальным размерам. Выполняется внутри blender_units.py (exec),
# поэтому Builder, mat_paint, mat_flat и др. уже определены.
# Оси: x — вперёд от центра корпуса, y — вправо, z — вверх от земли. 1 м = K игровых единиц.
# Фотографии для сверки внешних деталей:
# Pz.IV Ausf.H — https://www.deutsches-wehrkundearchiv.de/app/download/5805034140/A0010.pdf#page=6
# Luchs — https://tankmuseum.org/tank-nuts/tank-collection/panzer-ii-ausf-l/
# Tiger I (силуэт и поверхности) — https://tankmuseum.org/tank-nuts/tank-collection/tiger-i/
# M5A1 — https://commons.wikimedia.org/wiki/File:Stuart_m5a1_cfb_borden_1.JPG
# Ранний M4A3 — https://usautoindustryworldwartwo.com/Ford/fordm4a3shermantanks.htm
# M26 (1945) — https://www.ww2online.org/image/american-m-26-pershing-tank-germany-1945
# M26, ракурсы сверху и с кормы — https://afvdatabase.com/usa/pics/m26pershing/m26pershing.html
# Т-34-85 — https://tankmuseum.org/tank-nuts/tank-collection/t-34-85
# ИС-2 (1945) — https://archive74.ru/sites/default/files/sites/default/files/ПУТЬ%20К%20ПОБЕДЕ.%20СПб.%2C%202020.pdf#page=8

K = 4.42


def paint(fac):
    if fac == 'ger':   # тёмно-жёлтый с оливковыми и красно-коричневыми пятнами (1943–45)
        return mat_paint('ger_camo', '#8d8156', 0.66, 0.5, 0, 0.3, camo=[('#4a5530', 0.22, 0.52), ('#5f3f2b', 0.2, 0.58)], armor=True)
    if fac == 'usa':   # Olive Drab
        return mat_paint('usa_od', '#575638', 0.62, 0.55, armor=True)
    return mat_paint('ussr_4bo', '#4b5833', 0.62, 0.55, armor=True)   # 4БО


def mats():
    return {
        'dark': mat_flat('dark', (0.02, 0.02, 0.018, 1), 0.8),
        'steel': mat_flat('steel', (0.05, 0.05, 0.045, 1), 0.45, 0.8),
        'rubber': mat_flat('rubber', (0.022, 0.022, 0.02, 1), 0.9),
        'link': mat_flat('link', (0.045, 0.038, 0.032, 1), 0.65, 0.55),
        'white': mat_flat('white', (0.72, 0.72, 0.68, 1), 0.6),
        'black': mat_flat('black', (0.01, 0.01, 0.01, 1), 0.6),
        'red': mat_flat('red', (0.55, 0.04, 0.03, 1), 0.6),
        'glass': mat_flat('glass', (0.02, 0.03, 0.035, 1), 0.08),
        'wood': mat_paint('wood', '#6b5238', 0.8, 0.2, 0, 0.4),
        'canvas_ger': mat_paint('canvas_ger', '#8a7d58', 0.95, 0.35, 0, 0.2),
        'canvas_usa': mat_paint('canvas_usa', '#5d5c3e', 0.95, 0.35, 0, 0.2),
        'canvas_ussr': mat_paint('canvas_ussr', '#6a6448', 0.95, 0.35, 0, 0.25),
        'strap': mat_flat('strap', (0.045, 0.03, 0.018, 1), 0.8),
        'can_ger': mat_paint('can_ger', '#4d4f3a', 0.6, 0.4, 0, 0.3),
        'can_usa': mat_paint('can_usa', '#4f4e33', 0.6, 0.4, 0, 0.3),
        'can_ussr': mat_paint('can_ussr', '#46502f', 0.6, 0.4, 0, 0.3),
        'lamp': mat_flat('lamp', (0.5, 0.5, 0.45, 1), 0.15, 0.6),
    }


def usa_tank_mats():
    M = mats()
    # Одинаковая краска на прокате и литье, но разный рельеф под ней.
    M['paint'] = mat_paint('usa_tank_rolled', '#51533a', 0.69, 0.40, grime=0.20,
                           armor=True, surface=(5.2, 0.14, 0.025))
    M['cast'] = mat_paint('usa_tank_cast', '#51533a', 0.65, 0.40, grime=0.20,
                          armor=True, surface=(2.7, 0.31, 0.065))
    M['rubber'] = mat_paint('usa_tank_rubber', '#2c2d29', 0.91, 0.23, grime=0.17)
    M['link'] = mat_paint('usa_tank_track', '#514a40', 0.58, 0.24, metal=0.48, grime=0.23,
                          armor=True, surface=(4.5, 0.23, 0.038))
    M['white'] = mat_paint('usa_tank_stencil', '#d2cec0', 0.82, 0.12, grime=0.24)
    return M


def running_gear(B, P, M, y_out, tw, wheels, spr, idl, rollers, ww=None, thk=0.07, pitch=0.16, disc=None):
    """wheels: [(x, r, dy)] dy — смещение внутрь (шахматные катки); spr/idl: (x, z, r); rollers: [(x, z, r)]"""
    disc = disc or P
    ww = ww or tw * 0.8
    for side in (-1, 1):
        y_in = y_out - tw
        circ = []
        for i, (x, r, dy) in enumerate(wheels):
            wy = side * (y_out - tw / 2 - dy)
            B.roadwheel('rw%d_%d' % (side, i), x, wy, r + thk, r, ww, M['rubber'], disc, side)
            face = wy + side * (ww / 2 + 0.012)
            for j in range(6):
                a = j * math.tau / 6
                bx, bz = x + math.cos(a) * r * 0.48, r + thk + math.sin(a) * r * 0.48
                B.tube('hub_bolt', (bx, face, bz), (bx, face + side * 0.027, bz), 0.025, 0.022, M['steel'], 6)
            circ.append((x, r + thk, r))
        for nm, c in (('spr', spr), ('idl', idl)):
            x, z, r = c
            B.tube('%s%d' % (nm, side), (x, side * (y_out - tw * 0.85), z), (x, side * (y_out - tw * 0.15), z), r, r, M['dark'], 20)
            B.tube('%sd%d' % (nm, side), (x, side * (y_out - tw * 0.12), z), (x, side * (y_out - tw * 0.05), z), r * 0.7, r * 0.7, P, 16)
            circ.append(c)
        for j, (x, z, r) in enumerate(rollers):
            B.tube('rr%d_%d' % (side, j), (x, side * (y_out - tw * 0.8), z), (x, side * (y_out - tw * 0.2), z), r, r, M['rubber'], 14)
            circ.append((x, z, r))
        B.track_loop('trk%d' % side, circ, side * y_in, side * y_out, thk, pitch, M['link'])


def headlight(B, M, x, y, z, r=0.09):
    B.tube('hl%d' % int(y * 100), (x - 0.12, y, z), (x + 0.05, y, z), r, r * 1.1, M['dark'], 14)
    B.tube('hlg%d' % int(y * 100), (x + 0.05, y, z), (x + 0.06, y, z), r * 0.95, r * 0.95, M['lamp'], 14)


def turret_seat(T, P, M, deck, top, radius):
    T.tube('turret_seam', (0, 0, deck - 0.022), (0, 0, deck + 0.035), radius, radius, M['steel'], 40)
    T.tube('turret_seat', (0, 0, deck + 0.01), (0, 0, top), radius * 0.98, radius * 0.94, P, 40)


def mg_ball(B, P, M, x, y, z, ang=0.0):
    B.tube('mgb', (x - 0.08, y, z), (x + 0.08, y, z), 0.13, 0.12, P, 14)
    B.tube('mgbar', (x, y, z), (x + 0.45, y, z + 0.45 * math.sin(ang)), 0.02, 0.018, M['steel'], 8)


def hatch(B, P, x, y, z, r=0.3, h=0.06, name='hatch'):
    B.tube(name, (x, y, z - 0.02), (x, y, z + h), r, r * 0.95, P, 20)


def cupola(T, P, M, x, y, z, r=0.33, h=0.25, n=6):
    T.tube('cup', (x, y, z - 0.03), (x, y, z + h), r, r * 0.92, P, 24)
    T.tube('cupl', (x, y, z + h), (x, y, z + h + 0.05), r * 0.9, r * 0.85, P, 24)
    for i in range(n):
        a = i / n * math.pi * 2
        T.box('cupv%d' % i, x + math.cos(a) * r * 0.98 - 0.04, x + math.cos(a) * r * 0.98 + 0.04,
              y + math.sin(a) * r * 0.98 - 0.04, y + math.sin(a) * r * 0.98 + 0.04, z + h * 0.45, z + h * 0.75, M['glass'], 0)


def barrel(T, P, M, x0, length, z, r0, r1, brake=None, mat=None):
    mat = mat or P
    T.tube('barrel', (x0, 0, z), (x0 + length, 0, z), r0, r1, mat, 18)
    end = x0 + length
    if brake == 'double':      # двухкамерный дульный тормоз
        T.tube('mb1', (end - 0.05, 0, z), (end + 0.42, 0, z), r1 * 1.75, r1 * 1.75, mat, 16)
        T.tube('mb2', (end + 0.13, 0, z), (end + 0.2, 0, z), r1 * 1.8, r1 * 1.8, M['dark'], 16)
        end += 0.42
    elif brake == 'd25':
        T.tube('mb1', (end - 0.05, 0, z), (end + 0.5, 0, z), r1 * 1.9, r1 * 1.9, mat, 20)
        T.tube('mbf', (end + 0.46, 0, z), (end + 0.5, 0, z), r1 * 2.0, r1 * 2.0, mat, 20)
        for i, (a, b) in enumerate(((0.07, 0.19), (0.27, 0.4))):
            T.box('mbw%d' % i, end + a, end + b, -r1 * 1.95, r1 * 1.95, z - r1 * 1.0, z + r1 * 1.0, M['dark'], 0)
        end += 0.5
    elif brake == 'single':
        T.tube('mb1', (end - 0.05, 0, z), (end + 0.3, 0, z), r1 * 1.6, r1 * 1.6, mat, 16)
        T.box('mbs', end + 0.08, end + 0.18, -r1 * 1.65, r1 * 1.65, z - r1 * 0.7, z + r1 * 0.7, M['dark'], 0)
        end += 0.3
    elif brake == 'T':         # Т-образный тормоз Д-25Т
        T.tube('mb1', (end - 0.05, 0, z), (end + 0.55, 0, z), r1 * 1.6, r1 * 1.6, mat, 16)
        T.box('mbw', end + 0.05, end + 0.5, -r1 * 2.6, r1 * 2.6, z - r1 * 1.1, z + r1 * 1.1, mat, 0.01)
        T.box('mbg', end + 0.2, end + 0.32, -r1 * 2.7, r1 * 2.7, z - r1 * 0.8, z + r1 * 0.8, M['dark'], 0)
        end += 0.55
    elif brake == 'slotted':   # ЗиС-3
        T.box('mb1', end - 0.05, end + 0.32, -r1 * 1.7, r1 * 1.7, z - r1 * 1.4, z + r1 * 1.4, mat, 0.01)
        for i in range(4):
            T.box('mbs%d' % i, end + 0.02 + i * 0.07, end + 0.05 + i * 0.07, -r1 * 1.75, r1 * 1.75, z - r1 * 1.0, z + r1 * 1.0, M['dark'], 0)
        end += 0.32
    elif brake == 'flash':     # пламегаситель автоматической пушки
        T.tube('fh', (end - 0.02, 0, z), (end + 0.16, 0, z), r1 * 1.5, r1 * 1.7, M['steel'], 12)
        end += 0.16
    T.tube('bore', (end - 0.01, 0, z), (end + 0.004, 0, z), r1 * 0.75, r1 * 0.75, M['black'], 12)
    return end


def side_rails(B, M, x0, x1, y, z):
    B.tube('rail%d' % int(y * 10), (x0, y, z), (x1, y, z), 0.02, 0.02, M['steel'], 8)
    for i in range(4):
        x = x0 + (x1 - x0) * (i + 0.5) / 4
        B.tube('railp%d_%d' % (int(y * 10), i), (x, y * 0.97, z - 0.08), (x, y, z), 0.015, 0.015, M['steel'], 6)


# ===================================================================== ГЕРМАНИЯ
def german_tank_materials(name, base, camo):
    armor = mat_paint(name + '_rolled_armor', base, rough=0.64, dust=0.29, grime=0.19,
                      camo=camo, armor=True, surface=(5.4, 0.13, 0.021), camo_feather=0.045)
    gear = mats()
    gear['rubber'] = mat_paint('ger_tank_rubber', '#35332e', rough=0.92, dust=0.17, grime=0.17)
    gear['link'] = mat_paint('ger_tank_tracks', '#57534b', rough=0.56, dust=0.19, metal=0.52,
                             grime=0.24, armor=True, surface=(3.9, 0.17, 0.038))
    gear['exhaust'] = mat_paint('ger_tank_exhaust', '#604735', rough=0.81, dust=0.10, metal=0.26,
                                grime=0.48, armor=True, surface=(4.8, 0.21, 0.037))
    return armor, gear


def tiger(hr, tr, fac):
    base = '#99845d'
    camo = [('#5b6043', 0.14, 0.52), ('#6e4b38', 0.13, 0.56)]
    P, M = german_tank_materials('tiger', base, camo)
    cast = mat_paint('tiger_cast_armor', base, rough=0.68, dust=0.29, grime=0.21,
                     camo=camo, armor=True, surface=(3.8, 0.29, 0.057), camo_feather=0.045)
    B, T = Builder(hr, K), Builder(tr, K)
    yo, tw = 1.78, 0.725
    wheels = []
    for i in range(8):
        wheels.append((-2.33 + i * 0.665, 0.4, 0.0 if i % 2 == 0 else 0.3))
    running_gear(B, P, M, yo, tw, wheels, (2.78, 0.78, 0.36), (-2.95, 0.62, 0.3), [], ww=0.3, thk=0.08, pitch=0.17)
    # корпус: днище между гусеницами, нос, надгусеничная коробка
    B.hull('low', [(x, y, z) for x in (-2.95, 2.55) for y in (-1.02, 1.02) for z in (0.47, 1.18)], P, 0.02)
    B.hull('nose', [(x, y, z) for y in (-1.02, 1.02) for (x, z) in ((2.55, 0.47), (3.06, 0.98), (3.0, 1.1), (2.5, 1.18), (2.5, 0.47))], P, 0.02)
    B.hull('glacis', [(x, y, z) for y in (-1.58, 1.58) for (x, z) in ((3.0, 1.1), (2.45, 1.18), (2.45, 1.12), (3.06, 1.02))], P, 0.02)
    B.hull('super', [(x, y, z) for x in (-3.1, 2.45) for y in (-1.6, 1.6) for z in (1.16, 1.86)], P, 0.03)
    for s in (-1, 1):   # крылья над гусеницами
        B.box('fender%d' % s, -3.05, 3.1, s * 1.6, s * 1.79, 1.12, 1.16, P, 0.005)
        B.hull('mudg%d' % s, [(x, y, z) for y in (s * 1.08, s * 1.79) for (x, z) in ((2.95, 1.16), (3.25, 1.06), (3.22, 1.0), (2.95, 1.12))], P, 0.005)
    # лоб: смотровой прибор водителя, курсовой пулемёт, фара
    B.box('visor', 2.45, 2.56, -0.95, -0.45, 1.42, 1.62, P, 0.02)
    B.box('visors', 2.555, 2.565, -0.85, -0.55, 1.5, 1.53, M['black'], 0)
    mg_ball(B, P, M, 2.5, 0.65, 1.52)
    headlight(B, M, 2.48, -1.25, 1.95, 0.1)
    # крыша: люки, вентиляторы и решётки МТО
    hatch(B, P, 1.8, -0.75, 1.86, 0.28, name='h1'); hatch(B, P, 1.8, 0.75, 1.86, 0.28, name='h2')
    for s in (-1, 1):
        B.tube('fan%d' % s, (-2.45, s * 0.85, 1.85), (-2.45, s * 0.85, 1.93), 0.3, 0.3, M['dark'], 20)
        B.box('grl%d' % s, -1.95, -1.2, s * 0.2, s * 0.8, 1.86, 1.9, M['dark'], 0.01)
        B.tube('exh%d' % s, (-3.15, s * 0.55, 1.2), (-3.15, s * 0.55, 2.05), 0.075, 0.075, M['exhaust'], 16)
        B.box('exhg%d' % s, -3.24, -3.18, s * 0.42, s * 0.68, 1.3, 1.95, P, 0.01)
        # трос и шанцевый инструмент на бортах
        B.tube('cable%d' % s, (-2.6, s * 1.62, 1.7), (2.2, s * 1.62, 1.7), 0.025, 0.025, M['steel'], 6)
    _ger_cross(B, M, -0.75, 1.6, 1.5, 0.27)
    # ----- башня (подковообразная, вертикальные борта)
    zb, zt = 1.86, 2.68
    turret_seat(T, P, M, zb, zb + 0.063, 0.92)
    out = [(0.95, -1.0), (0.95, 1.0)]
    for i in range(25):
        a = math.pi / 2 + i / 24 * math.pi
        out.append((-0.15 + math.cos(a) * 1.12, math.sin(a) * 1.08))
    T.hull('tur', [(x, y, zb + 0.055) for x, y in out] + [(x * 0.99, y * 0.99, zt) for x, y in out], P, 0.03, smooth_angle=28)
    T.hull('mant', [(x, y, z) for y in (-0.82, 0.82) for (x, z) in ((0.95, 1.95), (1.22, 2.02), (1.3, 2.3), (1.22, 2.58), (0.95, 2.64))], cast, 0.03)
    for s in (-1, 1):
        for j in range(3):
            T.tube('smk%d%d' % (s, j), (0.75 - j * 0.12, s * 1.0, 2.35), (0.85 - j * 0.12, s * 1.14, 2.48), 0.045, 0.045, P, 10)
        for j in range(4):
            T.box('spare%d%d' % (s, j), -0.45 + j * 0.22, -0.27 + j * 0.22, s * 1.1, s * 1.14, 2.0, 2.55, M['link'], 0.005)
    cupola(T, P, M, -0.6, -0.55, zt, 0.33, 0.26, 7)
    hatch(T, P, -0.35, 0.55, zt, 0.25, name='lh')
    T.box('bin', -1.62, -1.12, -0.62, 0.62, 2.0, 2.55, P, 0.03)
    T.tube('coax', (1.2, 0.35, 2.3), (1.35, 0.35, 2.3), 0.03, 0.03, M['steel'], 8)
    T.box('sight', 1.22, 1.3, -0.33, -0.25, 2.35, 2.42, M['dark'], 0)
    end = barrel(T, P, M, 1.3, 4.93, 2.3, 0.12, 0.088, 'double')
    det_tiger(B, T, P, M, fac)
    return {'to': [0.2, 0], 'mr': end, 'mz': 2.3}


def _ger_cross(B, M, x, y, z, r):
    """Балкенкройц: белая окантовка и чёрный крест, на обоих бортах (y — модуль)."""
    for s in (-1, 1):
        yy = s * (y + 0.004)
        t = 0.012 * s
        B.box('cw1%d' % s, x - r, x + r, yy, yy + t, z - r * 0.36, z + r * 0.36, M['white'], 0)
        B.box('cw2%d' % s, x - r * 0.36, x + r * 0.36, yy, yy + t, z - r, z + r, M['white'], 0)
        B.box('cb1%d' % s, x - r * 0.82, x + r * 0.82, yy + t, yy + 2 * t, z - r * 0.18, z + r * 0.18, M['black'], 0)
        B.box('cb2%d' % s, x - r * 0.18, x + r * 0.18, yy + t, yy + 2 * t, z - r * 0.82, z + r * 0.82, M['black'], 0)


def pz4_f1_hull(B, P, M):
    # Отдельные листы образуют характерную ступень между носом и рубкой.
    deck = 1.59
    lower = [(-2.87, 0.96), (-2.60, 0.36), (2.54, 0.36),
             (2.93, 0.82), (2.91, 1.04), (-2.82, 1.04)]
    B.hull('lower_hull', [(x, y, z) for y in (-1.02, 1.02) for x, z in lower], P, 0.022)
    B.hull('forward_deck', [(x, y, z) for y in (-1.05, 1.05)
                           for x, z in ((1.38, 1.03), (2.91, 1.03), (2.91, 1.105), (1.38, 1.22))], P, 0.013)
    hull_edges = [(-2.67, 1.24, 1.08), (1.57, 1.24, 1.10), (1.65, 1.22, 1.20),
                  (-2.49, 1.17, deck), (1.63, 1.17, deck)]
    B.hull('fighting_compartment', [(x, s * y, z) for s in (-1, 1) for x, y, z in hull_edges], P, 0.017)
    B.box('driver_visor', 1.62, 1.73, -0.83, -0.42, 1.40, 1.53, P, 0.018)
    B.box('visor_slot', 1.725, 1.741, -0.78, -0.48, 1.455, 1.485, M['dark'], 0.004)
    mg_ball(B, P, M, 1.66, 0.58, 1.39)
    for s in (-1, 1):
        B.box('fender', -2.72, 2.67, s * 1.0, s * 1.48, 1.075, 1.114, P, 0.007)
        B.hull('lowered_front_fender', [(x, s * y, z) for y in (1.04, 1.48) for x, z in
                                       ((2.65, 1.075), (2.65, 1.114),
                                        (2.94, 0.92), (2.94, 0.885))], P, 0.007)
        headlight(B, M, 2.40, s * 1.29, 1.22, 0.071)
        B.hull('flush_nose_hatch', [(x, s * y, z) for y in (0.25, 0.85)
                                   for x, z in ((1.96, 1.167), (2.52, 1.125),
                                                (2.52, 1.153), (1.96, 1.195))], P, 0.009)
        y0, y1 = sorted((s * 0.39, s * 0.94))
        B.box('engine_intake', -2.44, -1.60, y0, y1, deck - 0.01, deck + 0.035, M['dark'], 0.011)
        deck_louvres(B, P, -2.42, -1.62, y0 + 0.018, y1 - 0.018, deck + 0.033, 8)
    B.tube('muffler', (-2.91, -0.79, 0.84), (-2.91, 0.49, 0.84),
           0.14, 0.14, M['exhaust'], 20, bevel=0.01)
    kit_tools(B, M, -1.56, -1.34, 1.117, -1)
    kit_box(B, P, M, -2.53, -1.95, 1.19, 1.43, 1.12, 1.33)
    _ger_cross(B, M, -0.62, 1.213, 1.35, 0.166)
    return deck


def pz4(hr, tr, fac, early=False):
    if early:
        # Ausf. F1, архивное фото Bundesarchiv Bild 146-1979Anh.-001-10.
        P, M = german_tank_materials('pz4_f1', '#666761', None)
    else:
        P, M = german_tank_materials('pz4', '#a28b62',
                                    [('#606344', 0.21, 0.52), ('#76523b', 0.20, 0.57)])
    B, T = Builder(hr, K), Builder(tr, K)
    yo, tw = 1.44, 0.4
    wheels = []
    for c in (-1.83, -0.68, 0.47, 1.62):
        wheels += [(c - 0.28, 0.235, 0), (c + 0.28, 0.235, 0)]
    rollers = [(x, 0.98, 0.11) for x in (-1.75, -0.55, 0.65, 1.85)]
    running_gear(B, P, M, yo, tw, wheels, (2.62, 0.66, 0.33), (-2.72, 0.58, 0.3), rollers, ww=0.3)
    for s in (-1, 1):   # тележки с рессорами
        for c in (-1.83, -0.68, 0.47, 1.62):
            B.box('bog%d%d' % (s, int(c * 10)), c - 0.35, c + 0.35, s * (yo - tw - 0.02), s * (yo - tw - 0.12), 0.25, 0.55, P, 0.02)
            B.box('spr%d%d' % (s, int(c * 10)), c - 0.3, c + 0.3, s * (yo - tw - 0.13), s * (yo - tw - 0.2), 0.55, 0.62, M['steel'], 0.01)
    deck = pz4_f1_hull(B, P, M) if early else 1.72
    if not early:
        pz4_late_hull(B, P, M)
    zb, zt = deck, deck + 0.68
    lift = deck - 1.72
    turret_seat(T, P, M, zb, zb + 0.071, 0.83)
    base = [(0.85, -0.62), (0.85, 0.62), (0.25, 0.95), (-0.95, 0.85), (-0.95, -0.85), (0.25, -0.95)]
    T.hull('tur', [(x, y, zb + 0.065) for x, y in base] + [(x * 0.93 - 0.02, y * 0.86, zt) for x, y in base], P, 0.02)
    T.hull('mant', [(x, y, z + lift) for x in (0.83, 1.02) for y in (-0.42, 0.42) for z in (1.85, 2.28)], P, 0.04)
    cupola(T, P, M, -0.62, 0, zt, 0.34, 0.26, 6)
    T.tube('coax', (1.02, 0.25, 2.12 + lift), (1.12, 0.25, 2.12 + lift), 0.03, 0.03, M['steel'], 8)
    if early:
        for s in (-1, 1):
            for x0, x1 in ((-0.60, -0.28), (-0.252, 0.08)):
                T.hull('turret_hatch_leaf', [(x, s * y, z + lift) for x in (x0, x1)
                                            for y, z in ((0.89, 1.89), (0.916, 1.89),
                                                         (0.814, 2.32), (0.838, 2.32))], P, 0.013)
        T.box('turret_stowage', -1.40, -0.88, -0.62, 0.62, 1.94 + lift, 2.34 + lift, P, 0.035)
        kit_hooks(T, M, [(0.42, -0.6), (0.42, 0.6)], zt)
        height = 2.05 + lift
        end = barrel(T, P, M, 1.02, 0.93, height, 0.116, 0.091)
        return {'to': [0.1, 0], 'mr': end, 'mz': height}
    for s in (-1, 1):   # экраны башни
        T.box('tsch%d' % s, -0.55, 0.65, s * 1.2, s * 1.22, 1.82, 2.48, P, 0.005)
        T.hull('tschr%d' % s, [(x, y, z) for (x, y) in ((-0.55, s * 1.21), (-1.25, s * 0.85), (-1.25, s * 0.83), (-0.55, s * 1.19)) for z in (1.82, 2.48)], P, 0.005)
        T.box('tschb%d' % s, -0.2, 0.2, s * 0.95, s * 1.2, 2.2, 2.24, P, 0.005)
        for j in range(3):
            T.tube('smk%d%d' % (s, j), (0.55, s * (0.8 + j * 0.08), 2.3), (0.66, s * (0.86 + j * 0.08), 2.4), 0.04, 0.04, P, 8)
    end = barrel(T, P, M, 1.02, 3.6, 2.05, 0.08, 0.062, 'double')
    det_pz4(B, T, P, M, fac)
    return {'to': [0.1, 0], 'mr': end, 'mz': 2.05}


def pz4_late_hull(B, P, M):
    B.hull('low', [(x, y, z) for x in (-2.9, 2.4) for y in (-1.02, 1.02) for z in (0.4, 1.05)], P, 0.02)
    B.hull('nose', [(x, y, z) for y in (-1.02, 1.02) for (x, z) in ((2.4, 0.4), (2.88, 0.88), (2.82, 1.0), (2.4, 1.05))], P, 0.02)
    B.hull('glacis', [(x, y, z) for y in (-1.0, 1.0) for (x, z) in ((2.82, 1.0), (2.36, 1.14), (2.36, 1.05))], P, 0.02)
    B.hull('super', [(x, y, z) for x in (-2.95, 2.36) for y in (-1.42, 1.42) for z in (1.05, 1.72)], P, 0.03)
    for s in (-1, 1):
        B.box('fender%d' % s, -2.95, 2.95, s * 1.0, s * 1.46, 1.03, 1.07, P, 0.005)
    B.box('visor', 2.36, 2.44, -0.75, -0.4, 1.4, 1.55, P, 0.02)
    mg_ball(B, P, M, 2.38, 0.55, 1.45)
    headlight(B, M, 2.6, -0.85, 1.14, 0.08)
    for i in range(5):   # запасные траки на носу
        B.box('splk%d' % i, 2.62 + i * 0.0, 2.7, -0.95 + i * 0.32, -0.67 + i * 0.32, 0.72, 0.86, M['link'], 0.005)
    hatch(B, P, 1.85, -0.6, 1.72, 0.22, name='h1'); hatch(B, P, 1.85, 0.6, 1.72, 0.22, name='h2')
    B.box('grl', -2.6, -1.4, -0.8, 0.8, 1.72, 1.75, M['dark'], 0.01)
    B.tube('muff', (-3.05, -0.9, 0.9), (-3.05, 0.4, 0.9), 0.15, 0.15, M['exhaust'], 20, bevel=0.011)
    B.beam('jack', (-1.2, 1.2, 1.07), (0.2, 1.2, 1.07), 0.18, 0.12, M['steel'], 0.01)
    for s in (-1, 1):
        for i in range(5):
            x0 = -2.5 + i * 0.95
            B.box('sch%d%d' % (s, i), x0, x0 + 0.92, s * 1.62, s * 1.645, 0.66, 1.62, P, 0.005)
        B.box('schr%d' % s, -2.55, 2.25, s * 1.46, s * 1.64, 1.6, 1.64, P, 0.005)
    _ger_cross(B, M, -0.3, 1.645, 1.15, 0.24)


def pz4_f1(hr, tr, fac):
    return pz4(hr, tr, fac, early=True)


def pz3_l(hr, tr, fac):
    # Ausf. L по фотографиям машины из The Tank Museum, Бовингтон.
    P, M = german_tank_materials('pz3_l', '#9d8a64',
                                [('#756849', 0.19, 0.59)])
    B, T = Builder(hr, K), Builder(tr, K)
    wheels = [(x, 0.265, 0) for x in (-1.68, -1.02, -0.36, 0.30, 0.96, 1.62)]
    rollers = [(x, 0.91, 0.11) for x in (-1.37, 0.0, 1.30)]
    running_gear(B, P, M, 1.43, 0.40, wheels, (2.31, 0.68, 0.32),
                 (-2.32, 0.57, 0.29), rollers, ww=0.28, thk=0.064, pitch=0.15)
    lower = [(-2.67, 0.96), (-2.43, 0.38), (2.22, 0.38), (2.68, 0.82), (2.61, 1.11), (-2.54, 1.12)]
    B.hull('lower_hull', [(x, y, z) for y in (-1.06, 1.06) for x, z in lower], P, 0.022)
    B.hull('short_glacis', [(x, y, z) for y in (-1.07, 1.07) for x, z in
                           ((2.65, 1.03), (2.59, 1.14), (1.80, 1.25), (1.76, 1.12))], P, 0.014)
    deck = 1.63
    hull_outline = [(-2.62, 1.13), (1.87, 1.13), (1.76, deck), (-2.34, deck)]
    B.hull('superstructure', [(x, y, z) for y in (-1.18, 1.18) for x, z in hull_outline], P, 0.022)
    B.hull('front_overlay', [(x, y, z) for y in (-1.02, 1.02) for x, z in
                             ((1.85, 1.20), (1.94, 1.20), (1.84, 1.59), (1.76, 1.59))], P, 0.016)
    B.box('visor', 1.80, 1.92, -0.81, -0.39, 1.40, 1.54, P, 0.019)
    B.box('visor_slot', 1.917, 1.931, -0.74, -0.45, 1.465, 1.494, M['dark'], 0.003)
    mg_ball(B, P, M, 1.89, 0.56, 1.43)
    for s in (-1, 1):
        B.box('fender', -2.63, 2.43, s * 1.035, s * 1.45, 1.06, 1.105, P, 0.007)
        B.hull('fender_flap', [(x, s * y, z) for y in (1.04, 1.45) for x, z in
                               ((2.41, 1.105), (2.41, 1.065), (2.66, 0.91), (2.66, 0.952))],
               P, 0.007)
        headlight(B, M, 2.28, s * 1.29, 1.21, 0.065)
        y0, y1 = sorted((s * 0.26, s * 0.88))
        B.box('engine_grille_frame', -2.30, -1.44, y0, y1, deck - 0.02, deck + 0.033, M['dark'], 0.01)
        deck_louvres(B, P, -2.28, -1.45, y0 + 0.015, y1 - 0.015, deck + 0.031, 8)
        B.tube('exhaust_end', (-2.62, s * 0.64, 0.88), (-2.77, s * 0.64, 0.88),
               0.069, 0.055, M['exhaust'], 14)
    kit_tools(B, M, -1.41, -1.3, 1.11, -1)
    kit_box(B, P, M, -2.41, -1.42, 1.19, 1.43, 1.105, 1.38)
    _ger_cross(B, M, -0.52, 1.18, 1.37, 0.18)
    roof = 2.27
    turret_seat(T, P, M, deck, deck + 0.065, 0.79)
    outline = [(0.84, -0.65), (0.84, 0.65), (0.31, 0.88), (-0.65, 0.78),
               (-0.98, 0.46), (-0.98, -0.46), (-0.65, -0.78), (0.31, -0.88)]
    T.hull('angled_turret', [(x, y, deck + 0.055) for x, y in outline] +
           [(x * 0.93, y * 0.87, roof) for x, y in outline], P, 0.022)
    T.hull('mantlet_face', [(x, y, z) for y in (-0.68, 0.68) for x, z in
                           ((0.80, 1.78), (0.99, 1.83), (1.06, 1.94), (1.04, 2.12),
                            (0.91, 2.19), (0.78, 2.21))], P, 0.025)
    for s in (-1, 1):
        T.hull('turret_access_door', [(x, s * y, z) for x in (-0.51, 0.07) for y, z in
                                      ((0.814, 1.84), (0.84, 1.84), (0.762, 2.16), (0.785, 2.16))],
               P, 0.013)
    T.box('rear_stowage', -1.46, -0.89, -0.58, 0.58, 1.84, 2.18, P, 0.035)
    cupola(T, P, M, -0.57, 0, roof, 0.32, 0.23, 6)
    kit_hooks(T, M, [(0.32, -0.56), (0.32, 0.56)], roof)
    T.tube('coax', (1.02, 0.27, 1.98), (1.17, 0.27, 1.98), 0.023, 0.022, M['steel'], 10)
    end = barrel(T, P, M, 1.05, 2.08, 2.0, 0.073, 0.045)
    return {'to': [0.12, 0], 'mr': end, 'mz': 2.0}


def pz2_f(hr, tr, fac):
    # Ausf. F, экспонат The Tank Museum в Бовингтоне.
    P, M = german_tank_materials('pz2_f', '#747369',
                                [('#605745', 0.17, 0.56), ('#515650', 0.23, 0.61)])
    B, T = Builder(hr, K), Builder(tr, K)
    wheels = [(x, 0.274, 0) for x in (-1.25, -0.64, -0.03, 0.58, 1.19)]
    rollers = [(x, 0.79, 0.115) for x in (-1.32, -0.58, 0.24, 1.02)]
    running_gear(B, P, M, 1.085, 0.31, wheels, (1.86, 0.55, 0.27),
                 (-1.90, 0.50, 0.25), rollers, ww=0.20, thk=0.051, pitch=0.135)
    profile = [(-2.20, 0.85), (-1.96, 0.35), (1.71, 0.35), (2.24, 0.84),
               (2.02, 1.05), (-1.86, 1.05)]
    B.hull('lower_hull', [(x, y, z) for y in (-0.84, 0.84) for x, z in profile], P, 0.018)
    deck = 1.47
    profile = [(-2.24, 0.96), (1.82, 0.96), (1.42, deck), (-1.44, deck), (-2.03, 1.23)]
    B.hull('upper_hull', [(x, y, z) for y in (-0.86, 0.86) for x, z in profile], P, 0.02)
    for s in (-1, 1):
        B.box('fender', -2.18, 2.14, s * 0.86, s * 1.11, 0.96, 0.996, P, 0.006)
        B.hull('fender_tip', [(x, s * y, z) for y in (0.86, 1.10) for x, z in
                              ((2.08, 0.963), (2.08, 0.995), (2.24, 0.84), (2.24, 0.81))], P, 0.006)
        headlight(B, M, 1.91, s * 0.91, 1.055, 0.057)
        kit_hooks(B, M, [(-0.88, s * 0.68), (1.20, s * 0.65)], deck)
    for y, width in ((-0.36, 0.19), (0.39, 0.14)):
        B.hull('angled_visor', [(x + dx, y + dy, z) for dx in (0, 0.053) for dy in (-width, width)
                                for x, z in ((1.51, 1.37), (1.62, 1.23))], P, 0.014)
    B.box('visor_slot', 1.594, 1.608, -0.49, -0.24, 1.285, 1.313, M['dark'], 0.005)
    B.box('engine_grille', -1.42, -0.74, -0.66, 0.55, 1.432, 1.482, M['dark'], 0.008)
    deck_louvres(B, P, -1.40, -0.76, -0.63, 0.50, 1.482, 7)
    B.tube('muffler', (-2.25, -0.61, 0.87), (-2.25, 0.54, 0.87),
           0.095, 0.095, M['exhaust'], 20, bevel=0.01)
    kit_box(B, P, M, -1.88, -1.07, 0.84, 1.09, 1.0, 1.22)
    kit_tools(B, M, -1.25, -0.99, 1.01, -1)
    _ger_cross(B, M, -0.71, 0.86, 1.25, 0.153)
    turret_seat(T, P, M, deck, deck + 0.06, 0.58)
    turret_outline = [(0.62, -0.45), (0.62, 0.45), (0.32, 0.67), (-0.43, 0.67),
                      (-0.76, 0.36), (-0.76, -0.36), (-0.43, -0.67), (0.32, -0.67)]
    roof = 1.94
    T.hull('turret', [(x, y, deck + 0.05) for x, y in turret_outline] +
           [(x * 0.9, y * 0.84, roof) for x, y in turret_outline], P, 0.018)
    T.box('rounded_mantlet', 0.56, 0.74, -0.40, 0.39, 1.58, 1.87, P, 0.049)
    cupola(T, P, M, -0.29, -0.095, roof, 0.252, 0.19, 7)
    T.tube('coax', (0.71, 0.19, 1.73), (0.97, 0.19, 1.73), 0.018, 0.017, M['steel'], 12)
    end = barrel(T, P, M, 0.74, 0.98, 1.72, 0.031, 0.025, 'flash', M['steel'])
    return {'to': [0.22, -0.11], 'mr': end, 'mz': 1.72}


def luchs(hr, tr, fac):
    P, M = german_tank_materials('luchs', '#a3916c',
                                [('#666b4e', 0.26, 0.55), ('#7b5942', 0.22, 0.62)])
    B, T = Builder(hr, K), Builder(tr, K)
    yo, tw = 1.24, 0.36
    wheels = [(-1.55 + i * 0.73, 0.37, 0.0 if i % 2 == 0 else 0.16) for i in range(5)]
    running_gear(B, P, M, yo, tw, wheels, (2.0, 0.58, 0.27), (-2.08, 0.55, 0.26), [], ww=0.17)
    B.hull('low', [(x, y, z) for x in (-2.2, 1.9) for y in (-0.86, 0.86) for z in (0.4, 0.95)], P, 0.02)
    B.hull('nose', [(x, y, z) for y in (-0.86, 0.86) for (x, z) in ((1.9, 0.4), (2.3, 0.82), (2.25, 0.95), (1.85, 0.97))], P, 0.02)
    B.hull('super', [(x, y, z) for y in (-1.22, 1.22) for (x, z) in ((-2.3, 0.95), (-2.3, 1.52), (1.72, 1.55), (1.85, 0.95))], P, 0.02)
    for s in (-1, 1):
        B.box('fender%d' % s, -2.3, 2.3, s * 0.86, s * 1.26, 0.93, 0.96, P, 0.005)
    B.box('visor', 1.74, 1.82, -0.7, -0.35, 1.25, 1.4, P, 0.02)
    headlight(B, M, 2.15, -0.75, 1.05, 0.07)
    B.box('grl', -2.1, -1.2, -0.7, 0.7, 1.52, 1.55, M['dark'], 0.01)
    _ger_cross(B, M, -0.9, 1.22, 1.22, 0.2)
    zb, zt = 1.53, 2.12
    turret_seat(T, P, M, zb, zb + 0.072, 0.69)
    base = [(0.75, -0.62), (0.75, 0.62), (0.45, 0.82), (-0.95, 0.82), (-0.95, -0.82), (0.45, -0.82)]
    T.hull('tur', [(x, y, zb + 0.065) for x, y in base] + [(x * 0.95, y * 0.9, zt) for x, y in base], P, 0.02)
    T.box('mant', 0.72, 0.88, -0.25, 0.25, 1.68, 1.98, P, 0.03)
    hatch(T, P, -0.4, -0.35, zt, 0.22, name='h1'); hatch(T, P, -0.4, 0.35, zt, 0.22, name='h2')
    T.tube('coax', (0.88, 0.14, 1.83), (1.25, 0.14, 1.83), 0.018, 0.018, M['steel'], 8)
    for s in (-1, 1):
        for j in range(3):
            T.tube('smk%d%d' % (s, j), (0.5, s * (0.72 + j * 0.06), 1.95), (0.58, s * (0.76 + j * 0.06), 2.04), 0.035, 0.035, P, 8)
    end = barrel(T, P, M, 0.88, 1.12, 1.83, 0.032, 0.026, 'flash', M['steel'])
    det_luchs(B, T, P, M, fac)
    return {'to': [0.0, 0], 'mr': end, 'mz': 1.83}


# ===================================================================== США
def _star(B, M, x, y, z, r, side, circle=True, open_ring=False):
    if open_ring:
        B.side_ring('star_ring', x, y + side * 0.016, z, r * 1.02, r * 1.18, M['white'], side)
        B.star('star', x, y + side * 0.016, z, r * 0.92, M['white'], side=side)
        return
    if circle:
        B.tube('sc%d' % int(x * 100), (x, y, z), (x, y + side * 0.006, z), r * 1.12, r * 1.12, M['white'], 32)
        B.tube('scc%d' % int(x * 100), (x, y + side * 0.003, z), (x, y + side * 0.009, z), r * 1.02, r * 1.02, M['paint'], 32)
    B.star('st%d' % int(x * 100), x, y + side * 0.01, z, r, M['white'])


def sherman(hr, tr, fac):
    M = usa_tank_mats()
    P, cast = M['paint'], M['cast']
    B, T = Builder(hr, K), Builder(tr, K)
    yo, tw = 1.31, 0.42
    bogies = (-1.55, -0.08, 1.38)
    wheels = []
    for c in bogies: wheels += [(c - 0.27, 0.255, 0), (c + 0.27, 0.255, 0)]
    rollers = [(c - 0.12, 0.9, 0.11) for c in bogies]
    running_gear(B, P, M, yo, tw, wheels, (2.48, 0.74, 0.33), (-2.62, 0.45, 0.29), rollers, ww=0.24)
    for s in (-1, 1):
        for c in bogies:   # корпус тележки VVSS и пружины
            B.hull('bog%d%d' % (s, int(c * 10)), [(x, y, z) for y in (s * (yo - 0.08), s * (yo - 0.34)) for (x, z) in ((c - 0.2, 0.35), (c + 0.2, 0.35), (c + 0.1, 0.78), (c - 0.1, 0.78))], P, 0.02)
            B.box('bogs%d%d' % (s, int(c * 10)), c - 0.22, c - 0.02, s * (yo - 0.12), s * (yo - 0.3), 0.78, 0.84, M['steel'], 0.01)
            for dx in (-0.27, 0.27):
                B.beam('bogie_arm', (c, s * 1.24, 0.49), (c + dx, s * 1.25, 0.325), 0.10, 0.09, P, 0.014)
            B.tube('bogie_pivot', (c, s * 1.22, 0.48), (c, s * 1.29, 0.48), 0.08, 0.07, P, 14)
    B.hull('low', [(x, y, z) for x in (-2.75, 2.2) for y in (-0.88, 0.88) for z in (0.45, 0.95)], P, 0.02)
    # литой картер трансмиссии (круглый нос)
    prof = [(2.15, 0.42), (2.48, 0.43), (2.68, 0.49), (2.81, 0.61), (2.88, 0.77),
            (2.89, 0.98), (2.84, 1.12), (2.80, 1.16), (2.60, 1.18)]
    B.hull('diff', [(x, y, z) for y in (-1.02, 1.02) for (x, z) in prof] + [(x - 0.1, y * 1.12, z) for y in (-1.0, 1.0) for (x, z) in prof[2:6]], cast, 0.03, smooth_angle=35)
    B.hull('upper', [(x, y, z) for y in (-1.31, 1.31) for x, z in
                     ((2.80, 1.16), (1.88, 2.0), (-0.75, 2.0), (-2.70, 1.69),
                      (-2.85, 1.20), (-2.85, 0.95), (2.75, 0.95))], P, 0.03)
    # люки водителей с «капюшонами» и перископами
    for s in (-1, 1):
        B.hull('hood%d' % s, [(x, s * y, z) for x, y, z in
               ((2.18, 0.23, 1.70), (2.18, 0.80, 1.70), (2.08, 0.25, 1.91), (2.08, 0.77, 1.91),
                (1.87, 0.28, 2.07), (1.87, 0.74, 2.07), (1.42, 0.28, 2.07), (1.42, 0.74, 2.07))],
               P, 0.034)
        B.box('peri%d' % s, 1.55, 1.68, s * 0.45, s * 0.6, 2.06, 2.13, M['dark'], 0.01)
        headlight(B, M, 2.7, s * 0.95, 1.28, 0.08)
        guard = [(2.77, s * y, z) for y, z in ((0.81, 1.17), (0.81, 1.36), (0.89, 1.43),
                                                (1.01, 1.43), (1.09, 1.36), (1.09, 1.17))]
        for start, finish in zip(guard, guard[1:]):
            B.tube('light_guard', start, finish, 0.019, 0.019, P, 8)
        B.box('sand%d' % s, -2.8, 2.6, s * 1.31, s * 1.36, 0.85, 0.98, P, 0.005)
        B.hull('front_fender', [(x, s * y, z + dz) for y in (0.91, 1.34) for x, z in
               ((2.34, 1.14), (2.57, 1.11), (2.78, 1.045), (2.98, 1.02))
               for dz in (-0.025, 0)], P, 0.009)
        B.tube('tow_lug', (2.78, s * 0.53, 0.68), (2.94, s * 0.53, 0.70), 0.061, 0.050, P, 14)
    mg_ball(B, P, M, 2.35, 0.48, 1.55, -0.3)
    B.hull('grl', [(x, y, z + dz) for y in (-0.95, 0.95) for x, z in
                   ((-2.60, 1.707), (-1.30, 1.914)) for dz in (-0.014, 0.024)], M['dark'], 0.01)
    B.box('tbox', -2.80, -2.45, -1.0, 1.0, 1.57, 1.76, P, 0.02)
    B.beam('axe', (0.4, -1.2, 2.0), (1.3, -1.2, 2.0), 0.1, 0.05, M['wood'], 0.01)
    for s in (-1, 1):
        _star(B, M, -0.6, s * 1.31, 1.48, 0.33, s, open_ring=True)
    _star_top(B, M, 2.35, -0.45, 1.6)
    # ----- литая башня с нишей
    zb = 2.0
    turret_seat(T, P, M, zb, zb + 0.08, 0.84)
    roof = zb + 0.86
    rings = [(zb + 0.075, 0.89), (zb + 0.18, 1.0), (zb + 0.48, 0.99),
             (zb + 0.67, 0.93), (zb + 0.79, 0.81), (roof, 0.61)]
    pts = []
    for z, k in rings:
        for i in range(24):
            a = i / 24 * math.pi * 2
            c, s = math.cos(a), math.sin(a)
            rx = 0.87 if c > 0 else 1.27
            ry = 0.88 if c > -0.38 else 0.81
            pts.append((math.copysign(abs(c) ** 0.78, c) * rx * k,
                        math.copysign(abs(s) ** 0.83, s) * ry * k, z))
    T.hull('tur', pts, cast, 0.02, smooth_angle=35)
    T.hull('mant', [(x - inset, y, z) for y, inset in
                    ((-0.58, 0.12), (-0.49, 0.024), (-0.38, 0), (0.38, 0), (0.49, 0.024), (0.58, 0.12))
                    for x, z in ((0.70, 2.09), (0.92, 2.12), (1.025, 2.22),
                                 (1.025, 2.36), (0.94, 2.49), (0.70, 2.52))], cast, 0.025, smooth_angle=40)
    T.tube('mantlet_collar', (0.97, 0, 2.29), (1.09, 0, 2.29), 0.155, 0.115, P, 24)
    hatch(T, P, -0.35, 0.35, roof - 0.02, 0.3, name='ch')
    T.box('lh', -0.5, -0.1, -0.54, -0.20, roof - 0.08, roof + 0.01, P, 0.03)
    T.tube('vent', (-0.9, 0, zb + 0.58), (-0.9, 0, zb + 0.66), 0.12, 0.1, P, 14)
    # .50 на кормовой турели
    T.tube('m2p', (-0.75, 0.35, roof - 0.11), (-0.75, 0.35, zb + 1.05), 0.025, 0.025, M['steel'], 8)
    T.box('m2r', -0.95, -0.6, 0.31, 0.39, zb + 1.02, zb + 1.12, M['steel'], 0.01)
    T.tube('m2b', (-0.6, 0.35, zb + 1.08), (0.55, 0.35, zb + 1.08), 0.025, 0.02, M['steel'], 8)
    T.box('sight', 0.8, 0.95, -0.42, -0.32, 2.48, 2.56, M['dark'], 0)
    end = barrel(T, P, M, 1.0, 3.0, 2.29, 0.075, 0.062, None)
    return {'to': [0.15, 0], 'mr': end, 'mz': 2.29}


def _star_top(B, M, x, y, z):
    B.star('stt', x, y, z + 0.4, 0.0001, M['white'], 'top') if False else None


def stuart(hr, tr, fac):
    M = usa_tank_mats()
    P, cast = M['paint'], M['cast']
    B, T = Builder(hr, K), Builder(tr, K)
    yo, tw = 1.12, 0.295
    bogies = (-0.55, 0.85)
    wheels = []
    for c in bogies: wheels += [(c - 0.26, 0.255, 0), (c + 0.26, 0.255, 0)]
    rollers = [(x, 0.85, 0.09) for x in (-1.2, 0.15, 1.45)]
    running_gear(B, P, M, yo, tw, wheels, (1.98, 0.6, 0.29), (-1.9, 0.37, 0.3), rollers, ww=0.2)
    for s in (-1, 1):
        B.tube('idler_rim', (-1.9, s * 1.10, 0.37), (-1.9, s * 1.13, 0.37), 0.25, 0.24, P, 20)
        for c in bogies:
            B.hull('bog%d%d' % (s, int(c * 10)), [(x, y, z) for y in (s * (yo - 0.05), s * (yo - 0.25)) for (x, z) in ((c - 0.2, 0.33), (c + 0.2, 0.33), (c + 0.1, 0.72), (c - 0.1, 0.72))], P, 0.02)
            for dx in (-0.26, 0.26):
                B.beam('bogie_arm', (c, s * 1.086, 0.51), (c + dx, s * 1.105, 0.325), 0.09, 0.08, P, 0.01)
    B.hull('low', [(x, y, z) for x in (-2.25, 1.7) for y in (-0.82, 0.82) for z in (0.4, 0.92)], P, 0.02)
    B.hull('nose', [(x, y, z) for y in (-0.85, 0.85) for (x, z) in
                    ((1.70, 0.40), (2.02, 0.43), (2.23, 0.53), (2.35, 0.71),
                     (2.35, 0.90), (1.70, 0.92))], cast, 0.025, smooth_angle=36)
    B.hull('upper', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                     ((2.34, 0.88, 0.89), (2.29, 0.91, 1.02), (1.15, 0.98, 1.60),
                      (-2.19, 1.00, 1.60), (-2.35, 1.03, 0.97))], P, 0.018)
    for s in (-1, 1):
        B.box('driver_hatch', 0.62, 1.14, s * 0.23, s * 0.75, 1.585, 1.645, P, 0.045)
        headlight(B, M, 2.2, s * 0.75, 1.06, 0.07)
        B.box('fender', -2.30, 1.80, s * 0.88, s * 1.16, 0.91, 0.96, P, 0.007)
        B.hull('front_fender', [(x, s * y, z + dz) for y in (0.87, 1.17) for x, z in
               ((1.75, 0.96), (2.00, 0.96), (2.22, 0.91), (2.37, 0.82)) for dz in (-0.028, 0)], P, 0.01)
        _star(B, M, -0.7, s * 1.00, 1.2, 0.26, s, open_ring=True)
    mg_ball(B, P, M, 1.73, 0.45, 1.29, -0.2)
    B.box('grl', -2.1, -1.1, -0.7, 0.7, 1.6, 1.63, M['dark'], 0.01)
    zb = 1.6
    turret_seat(T, P, M, zb, zb + 0.072, 0.64)
    out = [(0.62, -0.55), (0.62, 0.55), (0.3, 0.72), (-0.55, 0.72), (-1.12, 0.6), (-1.12, -0.6), (-0.55, -0.72), (0.3, -0.72)]
    T.hull('tur', [(x * 0.9, y * 0.9, zb + 0.062) for x, y in out] + [(x, y, zb + 0.15) for x, y in out] +
           [(x * 0.95, y * 0.88, zb + 0.58) for x, y in out], P, 0.03)
    T.tube('mantlet_base', (0.51, 0, 1.88), (0.69, 0, 1.88), 0.31, 0.30, cast, 28)
    T.tube('mantlet_face', (0.67, 0, 1.88), (0.80, 0, 1.88), 0.29, 0.19, cast, 28)
    for s in (-1, 1):
        T.box('side_port', -0.38, -0.06, s * 0.674, s * 0.725, 1.83, 2.03, P, 0.018)
    hatch(T, P, -0.3, -0.3, zb + 0.58, 0.24, name='h1'); hatch(T, P, -0.3, 0.3, zb + 0.58, 0.24, name='h2')
    T.tube('aap', (-0.3, 0.75, 1.75), (-0.3, 0.75, 2.35), 0.02, 0.02, M['steel'], 8)
    T.tube('aab', (-0.6, 0.75, 2.35), (0.4, 0.75, 2.38), 0.022, 0.018, M['steel'], 8)
    T.tube('coax', (0.78, 0.18, 1.86), (0.95, 0.18, 1.86), 0.02, 0.02, M['steel'], 8)
    end = barrel(T, P, M, 0.78, 1.98, 1.88, 0.05, 0.04, None)
    T.tube('recsl', (0.78, 0, 1.88), (1.15, 0, 1.88), 0.07, 0.07, P, 12)
    return {'to': [0.1, 0], 'mr': end, 'mz': 1.88}


def pershing(hr, tr, fac):
    M = usa_tank_mats()
    P, cast = M['paint'], M['cast']
    B, T = Builder(hr, K), Builder(tr, K)
    yo, tw = 1.755, 0.61
    wheels = [(-2.18 + i * 0.875, 0.35, 0) for i in range(6)]
    rollers = [(-1.76 + i * 0.875, 0.88, 0.15) for i in range(5)]
    sprocket = (-2.90, 0.61, 0.32)
    idler = (2.86, 0.69, 0.35)
    running_gear(B, P, M, yo, tw, wheels, sprocket, idler, rollers, ww=0.47)
    B.hull('lower_hull', [(x, y, z) for y in (-1.12, 1.12) for x, z in
                         ((-2.95, 0.40), (2.60, 0.40), (2.96, 0.62),
                          (2.72, 1.15), (-3.08, 1.15))], P, 0.035)
    B.hull('hull_deck', [(x, y, z) for y in (-1.43, 1.43) for x, z in
                       ((-3.12, 1.11), (-3.22, 1.56), (-2.82, 1.78),
                        (2.05, 1.83), (2.36, 1.29), (2.40, 1.11))], P, 0.04)
    bow = ((1.38, 1.40, 1.83), (1.36, 2.02, 1.83), (1.35, 2.36, 1.63),
           (1.30, 2.89, 1.23), (1.18, 3.14, 0.94), (1.03, 3.10, 0.71),
           (0.94, 2.78, 0.48), (1.10, 1.48, 0.70))
    B.hull('cast_bow', [(x, s * width, z) for s in (-1, 1) for width, x, z in bow],
           cast, 0.055, smooth_angle=45)

    fender_profile = ((-3.42, 0.91), (-3.29, 1.10), (-2.95, 1.22),
                      (2.47, 1.22), (2.86, 1.17), (3.16, 1.03), (3.34, 0.85))
    for s in (-1, 1):
        # Отдельные изогнутые сегменты крыльев и низкие крышки ящиков на полках.
        for start, finish in zip(fender_profile, fender_profile[1:]):
            B.hull('fender', [(x, s * y, z + dz) for x, z in (start, finish)
                             for y in (1.37, 1.82) for dz in (-0.035, 0)],
                   P, 0.013, smooth_angle=35)
        for left, right in ((-2.85, -1.50), (-1.43, 0.30), (0.37, 1.55)):
            B.box('fender_box', left, right, s * 1.43, s * 1.75, 1.21, 1.44, P, 0.026)
            B.box('fender_lid', left, right, s * 1.43, s * 1.76, 1.43, 1.49, P, 0.016)
            B.box('lid_latch', right - 0.15, right - 0.08, s * 1.75, s * 1.78,
                  1.37, 1.47, M['steel'], 0.007)
        headlight(B, M, 2.67, s * 1.21, 1.43, 0.085)
        guard = [(2.68, s * (1.21 + y), z) for y, z in
                 ((-0.14, 1.37), (-0.14, 1.56), (-0.08, 1.63), (0.08, 1.63), (0.14, 1.55), (0.14, 1.33))]
        for start, finish in zip(guard, guard[1:]):
            B.tube('light_guard', start, finish, 0.018, 0.018, P, 8)
        hatch(B, P, 1.76, s * 0.68, 1.83, 0.29, name='driver_hatch')
        _star(B, M, 0.04, s * 1.43, 1.64, 0.13, s, open_ring=True)
        # Наружный зубчатый венец заметен на тёмном фоне гусеницы.
        x, z, radius = sprocket
        B.tube('sprocket_face', (x, s * 1.67, z), (x, s * 1.70, z), radius * 0.84, radius * 0.84, P, 24)
        for i in range(12):
            angle = i * math.tau / 12
            start = (x + 0.23 * math.cos(angle), s * 1.68, z + 0.23 * math.sin(angle))
            finish = (x + 0.34 * math.cos(angle), s * 1.68, z + 0.34 * math.sin(angle))
            B.beam('sprocket_tooth', start, finish, 0.066, 0.052, M['link'], 0.009)
        for x, z, radius in rollers:
            B.tube('return_roller_hub', (x, s * 1.62, z), (x, s * 1.65, z),
                   radius * 0.68, radius * 0.62, P, 16)
        x, z, radius = idler
        B.tube('idler_hub', (x, s * 1.73, z), (x, s * 1.75, z), radius * 0.42, radius * 0.39, P, 18)
    mg_ball(B, P, M, 2.75, 0.55, 1.3, -0.3)
    B.tube('bow_vent', (1.70, 0, 1.80), (1.70, 0, 1.95), 0.19, 0.13, cast, 24)
    # Широкая лицевая часть, суженная кормовая ниша и округлые скулы литья.
    zb = 1.83
    turret_seat(T, P, M, zb, zb + 0.09, 0.9)
    outline = ((1.06, 0.60), (0.91, 0.91), (0.61, 1.13), (0.18, 1.21),
               (-0.28, 1.15), (-0.91, 0.98), (-1.47, 0.79), (-1.66, 0.57), (-1.72, 0.29))
    roof = zb + 0.80
    rings = ((zb + 0.07, 0.76), (zb + 0.20, 0.92), (zb + 0.43, 1.0),
             (zb + 0.64, 0.98), (zb + 0.75, 0.90), (roof, 0.76))
    T.hull('cast_turret', [(x * k, s * y * k, z) for z, k in rings
                          for s in (-1, 1) for x, y in outline], cast, 0.033, smooth_angle=45)
    shield = ((0.75, 1.95), (1.02, 1.96), (1.23, 2.06), (1.33, 2.22),
              (1.24, 2.41), (1.03, 2.51), (0.76, 2.54))
    T.hull('rounded_shield', [(x - inset, s * y, 2.22 + (z - 2.22) * height)
                             for s in (-1, 1) for y, inset, height in
                             ((0.16, 0.0, 0.95), (0.47, 0.025, 1.0), (0.70, 0.12, 0.89),
                              (0.82, 0.25, 0.65)) for x, z in shield],
           cast, 0.035, smooth_angle=45)
    cupola(T, cast, M, 0.0, 0.54, roof - 0.02, 0.34, 0.17, 6)
    hatch(T, P, -0.38, -0.51, roof - 0.01, 0.26, name='loader_hatch')
    T.tube('m2b', (-0.90, 0.08, roof + 0.28), (0.19, 0.08, roof + 0.28), 0.025, 0.02, M['steel'], 8)
    T.tube('m2p', (-0.70, 0.08, roof - 0.01), (-0.70, 0.08, roof + 0.27), 0.028, 0.026, M['steel'], 8)
    end = barrel(T, P, M, 1.28, 4.38, 2.22, 0.1, 0.075, 'double')
    return {'to': [0.4, 0], 'mr': end, 'mz': 2.22}


# ===================================================================== СССР
def _fuel_tank(B, P, x, y, z, length=0.85, r=0.19):
    B.tube('ft%d%d' % (int(x * 10), int(y * 10)), (x, y, z), (x + length, y, z), r, r, P, 16)
    for e in (x + 0.12, x + length - 0.12):
        B.tube('ftb%d%d%d' % (int(x * 10), int(y * 10), int(e * 10)), (e, y, z), (e + 0.04, y, z), r * 1.04, r * 1.04, P, 16)


def soviet_armor_materials():
    rolled = mat_paint('soviet_rolled_4bo', '#505c3b', 0.66, 0.44, grime=0.20,
                       armor=True, surface=(5.4, 0.13, 0.021))
    cast = mat_paint('soviet_cast_4bo', '#505b3c', 0.61, 0.26, grime=0.19,
                     armor=True, surface=(3.8, 0.34, 0.065))
    return rolled, cast


def soviet_track_steel():
    return mat_paint('soviet_track_steel', '#474139', 0.56, 0.20, metal=0.62, grime=0.28,
                     armor=True, surface=(4.0, 0.19, 0.04))


def soviet_wheel_rubber():
    return mat_paint('soviet_wheel_rubber', '#272927', 0.90, 0.20, grime=0.16,
                     armor=True, surface=(8.0, 0.13, 0.026))


def t34(hr, tr, fac):
    P, cast = soviet_armor_materials()
    M = mats()
    M['rubber'] = soviet_wheel_rubber()
    M['link'] = soviet_track_steel()
    B, T = Builder(hr, K), Builder(tr, K)
    yo, tw = 1.5, 0.5
    wheels = [(-1.99 + i * 1.02, 0.44, 0) for i in range(5)]
    running_gear(B, P, M, yo, tw, wheels, (-2.78, 0.58, 0.32), (2.76, 0.56, 0.31), [], ww=0.42, pitch=0.172, thk=0.075)
    for s in (-1, 1):   # спицы-диски катков Кристи
        for i in range(5):
            x, radius, _ = wheels[i]
            axle_z = radius + 0.075
            B.tube('rim%d%d' % (s, i), (x, s * yo, axle_z), (x, s * (yo + 0.03), axle_z), 0.12, 0.1, P, 12)
    B.hull('low', [(x, y, z) for x in (-2.85, 2.75) for y in (-1.0, 1.0) for z in (0.4, 0.92)], P, 0.02)
    B.hull('nose', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                    ((2.73, 1.0, 0.39), (3.08, 1.08, 0.88), (3.08, 1.08, 0.95),
                     (2.68, 1.0, 0.95))], P, 0.025)
    B.hull('upper', [(x, y, z) for (x, y, z) in
                     [(3.08, s * 1.08, 0.95) for s in (-1, 1)] + [(2.50, s * 1.5, 1.02) for s in (-1, 1)] +
                     [(1.88, s * 1.0, 1.62) for s in (-1, 1)] +
                     [(-2.37, s * 1.0, 1.62) for s in (-1, 1)] + [(-2.72, s * 1.5, 1.04) for s in (-1, 1)] +
                     [(-3.13, s * 1.10, 0.94) for s in (-1, 1)]], P, 0.025)
    B.hull('rear', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                    ((-2.82, 1.0, 0.39), (-3.13, 1.10, 0.94), (-2.75, 1.0, 0.98))], P, 0.025)
    def glacis(x, y, lift=0):
        return (x, y, 0.95 + (3.08 - x) * (0.67 / 1.20) + lift)

    driver = [(2.06, -0.79), (2.06, -0.23), (2.52, -0.23),
              (2.62, -0.33), (2.62, -0.69), (2.52, -0.79)]
    B.hull('dhatch', [glacis(x, y, lift) for x, y in driver for lift in (-0.02, 0.058)], P, 0.025)
    for i, y in enumerate((-0.65, -0.38)):
        B.hull('dperi%d' % i, [glacis(x, yy, lift) for yy in (y - 0.09, y + 0.09)
                               for x, lift in ((2.12, 0.045), (2.15, 0.13), (2.29, 0.075), (2.29, 0.05))], P, 0.012)
    B.tube('mg_collar', glacis(2.40, 0.57, -0.025), glacis(2.46, 0.57, 0.13), 0.205, 0.165, P, 20)
    mg_ball(B, P, M, 2.52, 0.57, 1.35, -0.28)
    B.box('headlight_mount', 2.17, 2.34, -1.32, -1.18, 1.20, 1.42, P, 0.012)
    headlight(B, M, 2.31, -1.25, 1.49, 0.10)
    for i in range(4):   # два ряда запасных траков под люком
        y = (i - 1.5) * 0.30
        for j, x in enumerate((2.72, 2.90)):
            B.hull('splk%d%d' % (i, j), [glacis(xx, yy, lift)
                   for xx in (x - 0.081, x + 0.081) for yy in (y - 0.143, y + 0.143)
                   for lift in (0.015, 0.065)], M['link'], 0.009)
        B.hull('splk_tooth%d' % i, [glacis(x, yy, lift) for yy in (y - 0.047, y + 0.047)
                   for x, lift in ((2.71, 0.05), (2.76, 0.15), (2.82, 0.05))], M['link'], 0.008)
    hatch(B, P, -1.25, 0, 1.62, 0.0001, name='none') if False else None
    B.box('louv', -2.3, -1.2, -0.75, 0.75, 1.62, 1.65, M['dark'], 0.01)
    B.box('eng', -1.15, -0.55, -0.5, 0.5, 1.62, 1.66, P, 0.02)
    def rear_plate(x, y, lift=0):
        return (x - 0.67 * lift, y, 0.94 + (x + 3.13) * (0.68 / 0.76) + 0.74 * lift)

    B.tube('rear_hatch_seam', rear_plate(-2.74, 0, -0.025), rear_plate(-2.74, 0, 0.018),
           0.29, 0.29, M['steel'], 28)
    B.tube('rear_hatch', rear_plate(-2.74, 0, -0.012), rear_plate(-2.74, 0, 0.040), 0.273, 0.273, P, 28)
    B.tube('rear_hinge', rear_plate(-2.94, -0.17, 0.056), rear_plate(-2.94, 0.17, 0.056), 0.042, 0.042, P, 12)
    for i, (x, y) in enumerate(
            [(-3.04, y) for y in (-0.90, -0.67, -0.44, -0.22, 0.22, 0.44, 0.67, 0.90)] +
            [(-2.48, y) for y in (-0.84, -0.62, 0.62, 0.84)]):
        B.tube('rear_bolt%d' % i, rear_plate(x, y), rear_plate(x, y, 0.036), 0.023, 0.023, P, 6)
    for s in (-1, 1):
        B.box('track_shelf%d' % s, -2.63, 2.43, s * 1.05, s * 1.52, 1.035, 1.08, P, 0.009)
        y = s * 0.56
        B.hull('exhaust_guard%d' % s, [rear_plate(x, y + dy, lift) for x, spread in
               ((-2.96, 0.15), (-2.57, 0.13)) for dy, lift in
               ((-spread, -0.018), (-spread, 0.04), (-0.077, 0.105), (0, 0.146),
                (0.077, 0.105), (spread, 0.04), (spread, -0.018))], P, 0.022)
        B.tube('exhaust%d' % s, rear_plate(-2.90, y, 0.074), rear_plate(-3.05, y, 0.082),
               0.076, 0.070, M['steel'], 16)
        B.tube('exhaust_end%d' % s, rear_plate(-3.05, y, 0.082), rear_plate(-3.061, y, 0.082),
               0.056, 0.056, M['dark'], 16)
        B.hull('rear_fender%d' % s, [(x, s * yy, z + dz) for x, yy, z in
               ((-2.63, 1.07, 1.08), (-2.63, 1.52, 1.08), (-3.25, 1.06, 0.89), (-3.25, 1.55, 0.89))
               for dz in (-0.035, 0)], P, 0.010)
        _fuel_tank(B, P, -1.91, s * 1.28, 1.35, 1.62, 0.22)
        for x in (-2.62, -1.4):
            B.box('fuel_bracket', x - 0.055, x + 0.055, s * 1.15, s * 1.42, 1.03, 1.22, P, 0.014)
        side_rails(B, M, -1.0, 1.0, s * 1.22, 1.45)
    for s in (-1, 1):
        B.hull('front_fender%d' % s, [(x, s * y, z + dz) for x, y, z in
               ((2.43, 1.04, 1.08), (2.43, 1.52, 1.08), (3.21, 1.02, 0.86), (3.21, 1.55, 0.86))
               for dz in (-0.034, 0)], P, 0.009)
        B.tube('hook%d' % s, glacis(2.91, s * 0.82, 0.015), glacis(2.91, s * 0.82, 0.12), 0.068, 0.051, P, 12)
    # ----- литая башня Т-34-85: почти отвесные борта, широкие скулы, нависающая корма
    P = cast
    zb = 1.62
    front = [(1.13, 0), (1.13, 0.46), (1.10, 0.61), (1.02, 0.76),
             (0.88, 0.9), (0.67, 1.01), (0.25, 1.08)]
    # Эллиптическая дуга кормы плавно выходит из боковых стенок литой башни.
    rear = [(-0.49 - 1.16 * math.sin(i * math.pi / 24), 1.04 * math.cos(i * math.pi / 24))
            for i in range(12)]
    rear_tip = (-1.65, 0)
    rim = front + rear
    profile = rim + [rear_tip] + [(x, -y) for x, y in reversed(rim[1:])]

    def outline(k, ky, dz):
        # У крыши скулы уходят назад, образуя наклон к маске.
        setback = 0.28 * max(0, (dz - 0.49) / 0.31)
        return [(x * k - setback * max(0, x) / 1.13, y * ky, zb + dz) for x, y in profile]
    # Под широким литьём башни виден узкий пояс над крышей корпуса.
    turret_seat(T, P, M, zb, zb + 0.22, 0.87)
    T.hull('tur', outline(0.78, 0.76, 0.19) + outline(0.93, 0.92, 0.25) +
           outline(1.0, 1.0, 0.37) + outline(1.01, 0.99, 0.49) +
           outline(0.98, 0.96, 0.65) + outline(0.92, 0.9, 0.8), P, 0.035, smooth_angle=40)
    # Литая маска между скулами. Поверхность выгнута вокруг оси ствола.
    arc = [(0.92, 1.82), (1.13, 1.85), (1.27, 1.94), (1.32, 2.04),
           (1.29, 2.15), (1.20, 2.25), (1.06, 2.33), (0.88, 2.36)]
    T.hull('mant', [(x - inset, y, z) for y, inset in
                    ((-0.58, 0.16), (-0.48, 0.045), (-0.32, 0), (0.32, 0), (0.48, 0.045), (0.58, 0.16))
                    for x, z in arc], P, 0.025, smooth_angle=42)
    T.tube('sleeve', (1.26, 0, 2.02), (1.53, 0, 2.02), 0.185, 0.132, P, 18)
    cupola(T, P, M, -0.62, -0.45, zb + 0.8, 0.36, 0.13, 5)
    hatch(T, P, -0.55, 0.45, zb + 0.8, 0.27, name='lh')
    for s in (-1, 1):
        T.tube('vent%d' % s, (-1.05, s * 0.24, zb + 0.74), (-1.05, s * 0.24, zb + 0.9), 0.14, 0.12, P, 14)
        T.tube('grab%d' % s, (-1.0, s * 1.06, zb + 0.66), (0.4, s * 1.06, zb + 0.66), 0.018, 0.018, M['steel'], 6)
    T.tube('sight', (1.25, -0.38, 2.11), (1.31, -0.38, 2.11), 0.037, 0.033, M['dark'], 12)
    T.tube('coax', (1.25, 0.26, 1.98), (1.31, 0.26, 1.98), 0.025, 0.025, M['steel'], 8)
    # ЗиС-С-53: за нос корпуса выступает около 2 м (длина с пушкой 8,15 м)
    end = barrel(T, P, M, 1.50, 3.08, 2.02, 0.085, 0.068, None)
    T.tube('muz', (end - 0.12, 0, 2.02), (end, 0, 2.02), 0.078, 0.078, P, 16)
    return {'to': [0.76, 0], 'mr': end, 'mz': 2.02}


def t34_1941(hr, tr, fac):
    # Завод № 183, весна 1941. РГАЭ, ф. 8752, оп. 4, д. 767, л. 1–4, 9 об. и 10.
    P, cast = soviet_armor_materials()
    M = mats()
    M['rubber'] = soviet_wheel_rubber()
    M['link'] = soviet_track_steel()
    weld = mat_paint('t34_1941_weld', '#565b42', 0.72, 0.31, grime=0.25,
                     armor=True, surface=(7.1, 0.33, 0.042))
    B, T = Builder(hr, K), Builder(tr, K)
    yo, tw = 1.50, 0.55
    wheels = [(-2.01 + i * 1.02, 0.413, 0) for i in range(5)]
    running_gear(B, P, M, yo, tw, wheels, (-2.78, 0.56, 0.32), (2.76, 0.55, 0.30),
                 [], ww=0.45, pitch=0.17, thk=0.067)
    for s in (-1, 1):
        face = s * 1.46
        for x, r, _ in wheels:
            B.side_ring('pressed_wheel_rim', x, face, r + 0.067, 0.306, 0.332, P, s)
            B.tube('pressed_hub', (x, face, r + 0.067), (x, face + s * 0.035, r + 0.067),
                   0.126, 0.115, P, 20)
    B.hull('lower_hull', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                         ((-2.78, 0.96, 0.40), (2.71, 0.96, 0.40), (3.04, 1.28, 0.99),
                          (-3.05, 1.22, 1.04))], P, 0.023)
    B.hull('upper_hull', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                         ((3.04, 1.28, 0.99), (1.90, 1.02, 1.64), (-2.41, 1.02, 1.64),
                          (-3.05, 1.22, 1.04), (2.69, 1.47, 1.01), (-2.80, 1.47, 1.04))], P, 0.026)

    def glacis(x, y, lift=0):
        return (x + 0.49 * lift, y, 0.99 + (3.04 - x) * (0.65 / 1.14) + 0.87 * lift)

    driver = [(1.98, -0.91), (1.98, -0.17), (2.38, -0.18), (2.69, -0.31),
              (2.69, -0.77), (2.38, -0.90)]
    B.hull('driver_hatch_seam', [glacis(x, y, h) for x, y in driver for h in (0.019, 0.048)],
           M['dark'], 0.013)
    B.hull('driver_hatch', [glacis(x, (y + 0.54) * 0.92 - 0.54, h)
                           for x, y in driver for h in (0.038, 0.082)], cast, 0.018)
    for y, w in ((-0.77, 0.052), (-0.54, 0.105), (-0.31, 0.052)):
        shape = ((2.09, 0.079), (2.12, 0.118), (2.24, 0.128), (2.27, 0.08))
        B.hull('armored_visor', [glacis(x, yy, z) for x, z in shape for yy in (y - w, y + w)], cast, 0.008)
        B.tube('visor_glass', glacis(2.237, y - w * 0.61, 0.119),
               glacis(2.237, y + w * 0.61, 0.119), 0.014, 0.014, M['glass'], 8)
    mg_ball(B, cast, M, 2.45, 0.56, 1.37, -0.15)
    kit_weld(B, weld, glacis(3.045, -1.26), glacis(3.045, 1.26))

    def rear(y, z, lift=0):
        return (-3.05 + (z - 1.04) * (0.64 / 0.60) - lift * 0.68, y, z + lift * 0.72)

    B.hull('rear_access_plate', [rear(y, z, h) for y in (-0.39, 0.39)
                               for z in (1.105, 1.422) for h in (0.004, 0.055)], P, 0.021)
    B.box('deck_screen', -2.37, -1.66, -0.67, 0.67, 1.64, 1.664, M['dark'], 0.009)
    deck_louvres(B, P, -2.34, -1.66, -0.64, 0.64, 1.666, 10)
    B.box('engine_cover', -1.50, -0.58, -0.37, 0.37, 1.64, 1.682, P, 0.018)
    for s in (-1, 1):
        B.hull('fender', [(x, s * y, z + dz) for y in (1.06, 1.53) for x, z in
                          ((-3.10, 0.89), (-2.72, 1.083), (2.49, 1.055), (3.11, 0.99))
                          for dz in (-0.034, 0)], P, 0.01)
        B.tube('exhaust_shroud', rear(s * 0.60, 1.48), rear(s * 0.60, 1.18, 0.07), 0.12, 0.105, P, 18)
        B.tube('exhaust_tip', rear(s * 0.60, 1.18, 0.075), rear(s * 0.60, 1.10, 0.10),
               0.071, 0.071, M['steel'], 18)
        for y in (0.31, 0.71, 1.02):
            B.tube('rear_fastener', rear(s * y, 1.08), rear(s * y, 1.08, 0.037), 0.023, 0.021, P, 8)
        kit_weld(B, weld, (1.88, s * 1.01, 1.642), (-2.39, s * 1.01, 1.642))
    headlight(B, M, 2.32, -1.23, 1.30, 0.093)
    kit_box(B, P, M, -1.54, -0.82, 1.13, 1.46, 1.07, 1.30)

    # Низкая сварная башня. Грани проката читаются рядом с округлой литой маской.
    zb, roof = 1.64, 2.35
    foot = [(0.92, 0.46), (0.59, 0.83), (-0.48, 0.83), (-1.01, 0.63)]
    top = [(0.76, 0.43), (0.49, 0.66), (-0.57, 0.66), (-0.91, 0.49)]
    turret_seat(T, P, M, zb, zb + 0.13, 0.716)
    T.hull('welded_turret', [(x, s * y, z) for s in (-1, 1)
                            for outline, z in ((foot, zb + 0.088), (top, roof))
                            for x, y in outline], P, 0.021)
    for s in (-1, 1):
        for (x0, y0), (x1, y1) in zip(top, top[1:]):
            kit_weld(T, weld, (x0, s * y0, roof), (x1, s * y1, roof))
        T.hull('side_vision_housing', [(x, s * y, z) for x, z in
                                     ((-0.42, 2.04), (0.06, 2.04), (0.11, 2.15), (-0.42, 2.17))
                                     for y in (0.694, 0.770)], cast, 0.011)
    T.hull('single_turret_hatch', [(x, s * y, z) for s in (-1, 1) for z in (roof + 0.006, roof + 0.062)
                                 for x, y in ((-0.82, 0.37), (-0.58, 0.55), (0.28, 0.55), (0.35, 0.43))],
           P, 0.017)
    for s in (-1, 1):
        T.tube('hatch_hinge', (0.35, s * 0.27, roof + 0.043), (0.35, s * 0.48, roof + 0.043),
               0.039, 0.039, cast, 10)
    kit_periscope(T, P, M, 0.42, -0.37, roof)
    T.tube('fan_cover', (0.43, 0.36, roof - 0.012), (0.43, 0.36, roof + 0.105),
           0.133, 0.119, cast, 22)
    T.hull('cast_mantlet', [(x - inset, y, z) for y, inset in
                          ((-0.45, 0.11), (-0.28, 0), (0.28, 0), (0.45, 0.11))
                          for x, z in ((0.75, 1.84), (1.07, 1.86), (1.22, 1.97),
                                       (1.22, 2.14), (1.08, 2.27), (0.75, 2.29))],
           cast, 0.026, smooth_angle=42)
    end = barrel(T, P, M, 1.17, 2.34, 2.05, 0.090, 0.065)
    return {'to': [0.83, 0], 'mr': end, 'mz': 2.05}


def kv_hull(B, P, M, weld):
    yo, tw = 1.65, 0.70
    wheels = [(-2.44 + i * 0.96, 0.30, 0) for i in range(6)]
    running_gear(B, P, M, yo, tw, wheels, (-3.00, 0.57, 0.35), (3.02, 0.60, 0.29),
                 [(x, 0.98, 0.147) for x in (-1.88, 0.0, 1.89)], ww=0.53, thk=0.077, pitch=0.162)
    B.hull('hull', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                   ((2.18, 1.15, 0.88), (2.18, 0.99, 0.41), (-2.89, 0.99, 0.38),
                    (-3.30, 1.19, 0.92), (-3.30, 1.24, 1.17), (-3.18, 1.24, 1.37),
                    (-2.95, 1.24, 1.52), (-2.72, 1.24, 1.64), (1.93, 1.24, 1.64),
                    (2.10, 1.24, 1.36))], P, 0.023)
    B.hull('lower_bow', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                        ((2.06, 0.99, 0.41), (2.70, 0.99, 0.41), (3.14, 0.99, 0.99),
                         (2.67, 1.24, 1.22), (2.10, 1.24, 1.36), (2.06, 1.24, 0.89))], P, 0.018)
    B.hull('driver_plate', [(x, y, z) for y in (-1.24, 1.24) for x, z in
                           ((1.85, 1.34), (2.10, 1.36), (1.93, 1.66), (1.85, 1.66))], P, 0.015)
    B.hull('driver_visor', [(x, y, z) for y in (-0.22, 0.22) for x, z in
                           ((2.043, 1.48), (2.113, 1.48), (2.054, 1.595), (1.991, 1.595))],
           P, 0.013)
    B.box('vision_slit', 2.062, 2.079, -0.15, 0.15, 1.552, 1.576, M['dark'], 0.003)
    mg_ball(B, P, M, 2.095, 0.58, 1.48)
    headlight(B, M, 2.06, -0.76, 1.55, 0.088)
    B.box('motor_cover', -2.13, -0.76, -0.46, 0.46, 1.639, 1.69, P, 0.025)
    B.box('rear_screen', -2.68, -2.21, -0.70, 0.70, 1.641, 1.67, M['dark'], 0.017)
    deck_louvres(B, P, -2.67, -2.22, -0.68, 0.68, 1.666, 8)
    kit_weld(B, weld, (2.103, -1.20, 1.361), (2.103, 1.20, 1.361))
    for s in (-1, 1):
        B.box('fender_shelf', -2.78, 2.50, s * 1.08, s * 1.65, 1.219, 1.252, P, 0.009)
        B.hull('front_fender', [(x, s * y, z + dz) for y in (1.06, 1.65)
                               for x, z in ((2.48, 1.252), (2.84, 1.22), (3.18, 0.975))
                               for dz in (-0.032, 0)], P, 0.009)
        B.hull('rear_fender', [(x, s * y, z + dz) for y in (1.06, 1.65)
                              for x, z in ((-2.75, 1.252), (-3.10, 1.15), (-3.36, 0.975))
                              for dz in (-0.032, 0)], P, 0.009)
        for x in (-2.32, -0.62, 1.28):
            B.hull('fender_bracket', [(xx, s * y, z) for xx in (x - 0.016, x + 0.016)
                                      for y, z in ((1.241, 1.248), (1.241, 1.43), (1.58, 1.248))],
                   P, 0.004)
        B.box('intake_shadow', -2.09, -0.84, s * 0.62, s * 1.03, 1.64, 1.66, M['dark'], 0.012)
        y0, y1 = sorted((s * 0.63, s * 1.02))
        deck_louvres(B, P, -2.07, -0.85, y0, y1, 1.663, 12)
        B.tube('exhaust_shroud', (-2.72, s * 0.84, 1.598), (-3.16, s * 0.84, 1.42),
               0.099, 0.086, P, 18)
        B.tube('exhaust_tip', (-3.14, s * 0.84, 1.42), (-3.23, s * 0.84, 1.37),
               0.068, 0.068, M['steel'], 16)
        B.tube('tow_eye', (2.97, s * 0.79, 1.052), (3.07, s * 0.79, 1.101),
               0.080, 0.063, P, 12)
        kit_weld(B, weld, (-2.67, s * 1.229, 1.642), (1.85, s * 1.229, 1.642))
    kit_box(B, P, M, -1.82, -0.88, 1.27, 1.58, 1.25, 1.50)
    kit_box(B, P, M, -1.55, -0.65, -1.58, -1.27, 1.25, 1.50)


def kv_chassis(hr):
    P, cast = soviet_armor_materials()
    M = mats()
    M['link'], M['rubber'] = soviet_track_steel(), soviet_wheel_rubber()
    weld = mat_paint('kv_weld', '#50563e', 0.73, 0.32, grime=0.24,
                     armor=True, surface=(6.3, 0.29, 0.041))
    kv_hull(Builder(hr, K), P, M, weld)
    return P, cast, M, weld


def kv_hatch(T, P, M, x, y, z, radius):
    T.tube('hatch_shadow', (x, y, z - 0.006), (x, y, z + 0.015),
           radius + 0.023, radius + 0.023, M['dark'], 32)
    T.tube('hatch_cover', (x, y, z + 0.011), (x, y, z + 0.057),
           radius, radius - 0.027, P, 32, bevel=0.009)
    T.tube('hatch_hinge', (x + radius * 0.84, y - 0.13, z + 0.035),
           (x + radius * 0.84, y + 0.13, z + 0.035), 0.046, 0.046, P, 12)
    grip = [(x - radius * 0.59, y + dy, z + dz)
            for dy, dz in ((-0.09, 0.044), (-0.083, 0.096), (0.083, 0.096), (0.09, 0.044))]
    for a, b in zip(grip, grip[1:]):
        T.tube('hatch_grip', a, b, 0.013, 0.013, M['steel'], 8)


def kv1(hr, tr, fac):
    # КВ-1 с гранёной сварной башней, музей «Прорыв блокады Ленинграда».
    P, cast, M, weld = kv_chassis(hr)
    T = Builder(tr, K)
    zb, roof = 1.64, 2.47
    foot = [(1.07, 0.45), (0.77, 0.93), (-0.62, 0.95), (-1.22, 0.73)]
    top = [(0.96, 0.40), (0.60, 0.78), (-0.67, 0.80), (-1.11, 0.64)]
    turret_seat(T, P, M, zb, zb + 0.135, 0.82)
    T.hull('welded_turret', [(x, s * y, z) for s in (-1, 1) for outline, z in
                            ((foot, zb + 0.088), (top, roof - 0.018)) for x, y in outline], P, 0.016)
    T.hull('separate_roof_plate', [(x, s * y, z) for s in (-1, 1)
                                   for z in (roof - 0.029, roof)
                                   for x, y in top], P, 0.008)
    for s in (-1, 1):
        for a, b in zip(top, top[1:]):
            kit_weld(T, weld, (a[0], s * a[1], roof - 0.021), (b[0], s * b[1], roof - 0.021))
        T.hull('side_visor', [(x, s * y, z) for x, z in
                             ((-0.33, 2.18), (0.19, 2.18), (0.12, 2.28), (-0.29, 2.295))
                             for y in (0.818, 0.897)], cast, 0.012)
        T.box('visor_reveal', -0.22, 0.035, s * 0.895, s * 0.910, 2.202, 2.227, M['dark'], 0.004)
        for x in (-0.277, 0.101):
            T.tube('visor_fastener', (x, s * 0.891, 2.226), (x, s * 0.912, 2.226),
                   0.023, 0.019, P, 8)
        for z in (1.91, 2.055, 2.2, 2.345):
            x = -1.22 + (z - 1.73) * 0.15
            T.tube('bustle_fastener', (x, s * 0.58, z), (x - 0.035, s * 0.58, z),
                   0.035, 0.031, P, 8)
    T.hull('rounded_mantlet', [(x - d, y, z) for y, d in
                              ((-0.57, 0.14), (-0.43, 0.028), (0.41, 0.028), (0.56, 0.14))
                              for x, z in ((0.95, 1.92), (1.17, 1.94), (1.29, 2.08),
                                           (1.27, 2.26), (1.13, 2.38), (0.97, 2.39))],
           cast, 0.028, smooth_angle=43)
    kv_hatch(T, P, M, -0.48, 0.06, roof, 0.33)
    T.tube('vent_mount', (0.47, 0.34, roof), (0.47, 0.34, roof + 0.037), 0.176, 0.176, P, 24)
    T.tube('vent_dome', (0.47, 0.34, roof + 0.033), (0.47, 0.34, roof + 0.104),
           0.156, 0.121, cast, 24, bevel=0.011)
    kit_periscope(T, P, M, 0.42, -0.47, roof)
    for s in (-1, 1):
        T.hull('roof_visor_hood', [(x, s * (0.68 + y), roof + z)
                                  for x in (-0.59, -0.39)
                                  for y, z in ((-0.07, 0.0), (0.056, 0.0), (0.037, 0.078))],
               P, 0.012)
    T.box('rear_roof_visor', -1.02, -0.86, -0.026, 0.154, roof, roof + 0.09, P, 0.013)
    T.box('rear_roof_visor_glass', -1.028, -1.016, 0.005, 0.126, roof + 0.024, roof + 0.064, M['glass'], 0.002)
    T.tube('rear_port', (-1.15, -0.33, 2.13), (-1.255, -0.33, 2.13), 0.103, 0.087, cast, 18)
    end = barrel(T, P, M, 1.24, 2.19, 2.13, 0.089, 0.063)
    return {'to': [0.48, 0], 'mr': end, 'mz': 2.13}


def kv2(hr, tr, fac):
    # Серийный КВ-2 с большой пониженной башней, экспонат ЦМВС.
    P, cast, M, weld = kv_chassis(hr)
    T = Builder(tr, K)
    zb, shoulder, roof = 1.64, 3.025, 3.18
    foot = [(1.13, 0.69), (0.91, 1.10), (-1.28, 1.10), (-1.40, 0.94)]
    top = [(0.96, 0.63), (0.79, 1.045), (-1.25, 1.051), (-1.37, 0.92)]
    turret_seat(T, P, M, zb, zb + 0.14, 0.89)
    T.hull('tall_welded_turret', [(x, s * y, z) for s in (-1, 1)
                                 for outline, z in ((foot, zb + 0.105), (foot, shoulder), (top, roof - 0.024))
                                 for x, y in outline], P, 0.019)
    T.hull('separate_roof_plate', [(x, s * y, z) for s in (-1, 1)
                                   for z in (roof - 0.034, roof)
                                   for x, y in top], P, 0.010)
    for s in (-1, 1):
        for a, b in zip(top, top[1:]):
            kit_weld(T, weld, (a[0], s * a[1], roof - 0.027), (b[0], s * b[1], roof - 0.027))
        kit_weld(T, weld, (0.914, s * 1.099, 1.77), (0.914, s * 1.099, 3.015))
        kit_weld(T, weld, (-1.278, s * 1.097, 1.78), (-1.278, s * 1.097, 2.93))
        T.tube('side_port_rim', (-0.17, s * 1.092, 2.48), (-0.17, s * 1.122, 2.48),
               0.114, 0.11, P, 20)
        T.tube('side_port_plug', (-0.17, s * 1.119, 2.48), (-0.17, s * 1.154, 2.48),
               0.084, 0.076, cast, 18)
        T.hull('side_visor_brow', [(x, s * y, z) for x in (-0.31, -0.03)
                                  for y, z in ((1.096, 2.655), (1.174, 2.655),
                                               (1.156, 2.702), (1.096, 2.727))],
               P, 0.009)
        T.box('side_visor_shadow', -0.27, -0.07, s * 1.118, s * 1.150, 2.642, 2.665, M['dark'], 0.004)
    door = [(-0.56, 1.94), (0.51, 1.94), (0.56, 2.00), (0.56, 2.81),
            (-0.56, 2.81)]
    T.hull('rear_door_frame', [(x, y * 1.07, z + (z - 2.38) * 0.06)
                              for x in (-1.433, -1.391) for y, z in door], M['dark'], 0.012)
    T.hull('rear_door', [(x, y, z) for x in (-1.460, -1.416) for y, z in door], P, 0.012)
    for z in (2.08, 2.64):
        T.box('rear_hinge_foot', -1.47, -1.41, 0.47, 0.675, z - 0.057, z + 0.057, P, 0.015)
        T.tube('rear_door_hinge', (-1.489, 0.572, z - 0.086), (-1.489, 0.572, z + 0.086),
               0.042, 0.042, cast, 12, bevel=0.006)
    grip = [(-1.455, -0.410, 2.47), (-1.505, -0.389, 2.47),
            (-1.505, -0.188, 2.47), (-1.455, -0.167, 2.47)]
    for a, b in zip(grip, grip[1:]):
        T.tube('rear_door_handle', a, b, 0.019, 0.019, M['steel'], 8)
    T.tube('rear_cover', (-1.452, 0.05, 2.46), (-1.48, 0.05, 2.46), 0.102, 0.085, cast, 18)
    kv_hatch(T, P, M, -0.67, 0.39, roof, 0.31)
    T.tube('vent_mount', (-0.75, -0.37, roof), (-0.75, -0.37, roof + 0.031),
           0.165, 0.165, P, 24)
    T.tube('roof_vent', (-0.75, -0.37, roof + 0.027), (-0.75, -0.37, roof + 0.093),
           0.147, 0.119, cast, 22, bevel=0.010)
    kit_periscope(T, P, M, 0.40, -0.43, roof)
    T.hull('broad_mantlet', [(x - d, y, z) for y, d in
                            ((-0.71, 0.13), (-0.55, 0), (0.55, 0), (0.71, 0.13))
                            for x, z in ((1.10, 2.08), (1.27, 2.10), (1.44, 2.26),
                                         (1.44, 2.60), (1.28, 2.79), (1.10, 2.83))],
           cast, 0.027, smooth_angle=42)
    end = barrel(T, P, M, 1.40, 1.72, 2.45, 0.134, 0.116)
    return {'to': [0.48, 0], 'mr': end, 'mz': 2.45}


def is2(hr, tr, fac):
    P, cast = soviet_armor_materials()
    M = mats()
    M['link'] = soviet_track_steel()
    M['rubber'] = mat_paint('is2_wheel_steel', '#444541', 0.55, 0.18, metal=0.55, grime=0.23,
                            armor=True, surface=(7.0, 0.12, 0.025))
    B, T = Builder(hr, K), Builder(tr, K)
    yo, tw = 1.535, 0.65
    wheels = [(-2.5 + i * 0.99, 0.275, 0) for i in range(6)]
    rollers = [(x, 0.89, 0.145) for x in (-1.85, 0.0, 1.85)]
    running_gear(B, P, M, yo, tw, wheels, (-3.08, 0.55, 0.36), (3.1, 0.55, 0.29), rollers, ww=0.5, thk=0.08)
    # нижний корпус между гусеницами, прямой лобовой лист (обр. 1944)
    B.hull('low', [(x, y, z) for x in (-3.2, 3.0) for y in (-0.88, 0.88) for z in (0.42, 1.0)], P, 0.02)
    B.hull('nose', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                    ((3.06, 0.91, 0.42), (3.43, 1.17, 0.99), (3.43, 1.17, 1.04),
                     (2.92, 0.88, 1.04))], P, 0.018)
    # верхний корпус: борта почти отвесные, над гусеницами полки
    B.hull('upper', [(x, y, z) for (x, y, z) in
                     [(3.43, s * 1.17, 1.04) for s in (-1, 1)] + [(3.03, s * 1.24, 1.24) for s in (-1, 1)] +
                     [(2.27, s * 0.95, 1.62) for s in (-1, 1)] +
                     [(-2.70, s * 1.12, 1.62) for s in (-1, 1)] + [(-3.38, s * 1.25, 0.99) for s in (-1, 1)] +
                     [(1.5, s * 1.3, 1.0) for s in (-1, 1)]], P, 0.025)
    B.hull('rear_lower', [(x, s * width, z) for s in (-1, 1) for x, width, z in
                         ((-2.95, 0.91, 0.35), (-3.38, 1.24, 0.99), (-3.1, 1.02, 1.0))], P, 0.026)

    def rear_face(y, z, offset=0):
        x = -3.38 + (z - 0.99) * (0.68 / 0.63)
        return (x - 0.68 * offset, y, z + 0.73 * offset)

    def glacis(x, y, lift=0):
        return (x, y, 1.04 + (3.43 - x) * 0.5 + lift)

    def lower_plate(y, z, offset=0):
        return (3.06 + (z - 0.42) * (0.37 / 0.57) + offset, y, z)

    for s in (-1, 1):
        B.box('fend%d' % s, -2.94, 3.15, s * 1.24, s * 1.64, 0.98, 1.03, P, 0.005)
        B.hull('rear_fender%d' % s, [(x, s * y, z + dz) for x, y, z in
               ((-2.92, 1.12, 1.18), (-2.92, 1.64, 1.18), (-3.50, 1.10, 0.92), (-3.50, 1.67, 0.92))
               for dz in (-0.035, 0)], P, 0.012)
        # передние грязевые щитки под углом
        B.hull('mud%d' % s, [(x, s * y, z + dz) for y in (1.13, 1.66)
               for x, z in ((3.02, 1.075), (3.25, 1.065), (3.43, 1.015), (3.58, 0.91))
               for dz in (-0.035, 0)], P, 0.012)
        B.box('sbox%d' % s, 1.70, 2.42, s * 1.32, s * 1.57, 1.03, 1.22, P, 0.02)
        B.hull('front_tow%d' % s, [lower_plate(s * y, z, d)
               for y in (0.65, 0.80) for z, d in ((0.53, 0), (0.57, 0.12), (0.82, 0.085), (0.84, 0))],
               P, 0.021)
        # два длинных топливных бака в линию на кормовых полках
        _fuel_tank(B, P, -3.1, s * 1.46, 1.24, 1.0, 0.2)
        _fuel_tank(B, P, -2.05, s * 1.46, 1.24, 1.0, 0.2)
        side_rails(B, M, -1.0, 1.3, s * 1.17, 1.5)
        y = s * 0.37
        B.tube('rear_cover_seam%d' % s, rear_face(y, 1.23, -0.025), rear_face(y, 1.23, 0.019),
               0.265, 0.265, M['steel'], 24)
        B.tube('rear_cover%d' % s, rear_face(y, 1.23), rear_face(y, 1.23, 0.038),
               0.247, 0.247, P, 24)
        B.tube('rear_hinge%d' % s, rear_face(y - 0.13, 1.08, 0.052), rear_face(y + 0.13, 1.08, 0.052),
               0.042, 0.042, P, 12)
        B.tube('rear_hook%d' % s, (-3.15, s * 0.68, 0.72), (-3.31, s * 0.68, 0.70), 0.085, 0.068, P, 12)
        B.tube('cab%d' % s, (-0.9, s * 1.45, 1.08), (1.6, s * 1.45, 1.08), 0.035, 0.035, M['steel'], 8)
    for i, (y, z) in enumerate([(y, 1.54) for y in (-0.98, -0.73, -0.48, -0.24, 0, 0.24, 0.48, 0.73, 0.98)] +
                               [(y, 1.07) for y in (-0.94, -0.73, 0, 0.73, 0.94)]):
        B.tube('rear_bolt%d' % i, rear_face(y, z, -0.008), rear_face(y, z, 0.031), 0.025, 0.025, P, 8)
    cable = [rear_face(y, z, 0.065) for y, z in
             ((-0.64, 1.58), (-0.92, 1.55), (-1.02, 1.46), (-1.03, 1.28), (-0.96, 1.13), (-0.76, 1.02),
              (-0.43, 0.99), (0, 0.99), (0.43, 0.99), (0.76, 1.02), (0.96, 1.13), (1.03, 1.28),
              (1.02, 1.46), (0.92, 1.55), (0.64, 1.58))]
    for i, (start, end) in enumerate(zip(cable, cable[1:])):
        B.tube('rear_cable%d' % i, start, end, 0.021, 0.021, M['steel'], 8)
    B.hull('visor_base', [glacis(x, y, lift) for x, y in
                         ((2.43, -0.25), (2.43, 0.25), (2.87, 0.22), (2.91, 0.13),
                          (2.91, -0.13), (2.87, -0.22)) for lift in (-0.012, 0.042)], P, 0.02)
    B.hull('dvisor', [glacis(x, y, lift) for y in (-0.22, 0.22) for x, lift in
                     ((2.44, 0.026), (2.49, 0.136), (2.76, 0.123), (2.79, 0.069))], P, 0.022)
    B.hull('dslit', [glacis(x, y, lift) for x in (2.762, 2.79) for y in (-0.16, 0.16)
                   for lift in (0.047, 0.078)], M['dark'], 0.006)
    B.box('headlight_mount', 2.68, 2.82, -0.81, -0.69, 1.30, 1.55, P, 0.01)
    headlight(B, M, 2.79, -0.75, 1.59, 0.105)
    for i, y in enumerate((-0.41, -0.14, 0.14, 0.41)):
        for j, z in enumerate((0.59, 0.75, 0.91)):
            B.hull('front_spare%d%d' % (i, j), [lower_plate(yy, zz, d)
                   for yy in (y - 0.126, y + 0.126) for zz in (z - 0.071, z + 0.071)
                   for d in (0.012, 0.066)], M['link'], 0.009)
    B.box('louv', -2.6, -1.35, -0.85, 0.85, 1.62, 1.65, M['dark'], 0.01)
    B.box('eng', -1.3, -0.75, -0.6, 0.6, 1.62, 1.67, P, 0.02)
    # ----- литая башня: плавный подъём к корме и округлый низ
    zb = 1.62
    def outline(k, ky, dz, dx=0.0):
        pts = []
        # Шесть читаемых граней в плане с плавными переходами между ними.
        for x, y in ((1.25, 0), (1.24, 0.53), (1.17, 0.72), (1.01, 0.86),
                     (0.48, 1.19), (0.25, 1.25), (-0.94, 1.23),
                     (-1.19, 1.19), (-1.78, 0.89), (-1.91, 0.72), (-1.94, 0)):
            z = zb + dz - 0.13 * max(0, x) / 1.22 * (dz / 0.86)
            pts.append((x * k + dx, y * ky, z))
            if y:
                pts.append((x * k + dx, -y * ky, z))
        return pts
    turret_seat(T, P, M, zb, zb + 0.11, 0.99)
    T.hull('tur', outline(0.84, 0.82, 0.10) + outline(0.97, 0.96, 0.19) +
           outline(1.0, 1.0, 0.31) + outline(0.98, 0.96, 0.53) +
           outline(0.86, 0.84, 0.83, -0.07), cast, 0.035, smooth_angle=42)
    # Выпуклая маска Д-25Т и короткая коническая манжета.
    arc = [(0.95, 1.81), (1.28, 1.84), (1.48, 1.95), (1.55, 2.11),
           (1.55, 2.24), (1.49, 2.35), (1.39, 2.43), (1.12, 2.44), (0.93, 2.40)]
    T.hull('mant', [(x - inset, y, z) for y, inset in
                    ((-0.66, 0.18), (-0.55, 0.04), (-0.42, 0), (0.42, 0), (0.55, 0.04), (0.66, 0.18))
                    for x, z in arc], cast, 0.03, smooth_angle=42)
    T.hull('mantlet_brow', [(x, y, z) for y in (-0.48, 0.48) for x, z in
                           ((1.02, 2.38), (1.11, 2.47), (1.42, 2.46), (1.44, 2.42))],
           cast, 0.018)
    T.tube('sleeve_ring', (1.51, 0, 2.18), (1.62, 0, 2.18), 0.22, 0.20, P, 24)
    T.tube('sleeve', (1.59, 0, 2.18), (1.93, 0, 2.18), 0.173, 0.125, P, 18)
    T.tube('mantlet_sight', (1.50, -0.43, 2.26), (1.553, -0.43, 2.26), 0.042, 0.037, M['dark'], 12)
    cupola(T, cast, M, -0.94, -0.47, zb + 0.82, 0.43, 0.17, 6)
    hatch(T, P, -0.57, 0.48, zb + 0.81, 0.31, 0.028, name='lh')
    T.tube('roof_vent', (0.21, 0.37, 2.40), (0.21, 0.37, 2.52), 0.19, 0.13, P, 24)
    T.tube('rear_ball_ring', (-1.73, -0.43, 2.04), (-1.94, -0.43, 2.02), 0.245, 0.205, P, 24)
    T.tube('rear_ball', (-1.92, -0.43, 2.02), (-2.04, -0.43, 2.02), 0.16, 0.091, M['steel'], 24)
    T.tube('rmgb', (-2.03, -0.43, 2.02), (-2.15, -0.43, 2.02), 0.025, 0.022, M['steel'], 10)
    for s in (-1, 1):
        T.tube('side_grab%d' % s, (-1.30, s * 1.11, 2.22), (-0.55, s * 1.23, 2.24), 0.024, 0.024, P, 8)
        T.tube('rear_grab%d' % s, (-1.79, s * 0.28, 2.32), (-1.70, s * 0.71, 2.30), 0.023, 0.023, P, 8)
        T.tube('lower_grab%d' % s, (-1.93, s * 0.15, 1.88), (-1.82, s * 0.57, 1.88), 0.022, 0.022, P, 8)
    # Д-25Т: за нос корпуса выступает около 3 м (длина с пушкой 9,83 м)
    end = barrel(T, P, M, 1.90, 3.84, 2.18, 0.115, 0.095, 'd25')
    det_is2(B, T, P, cast, M, fac)
    return {'to': [1.12, 0], 'mr': end, 'mz': 2.18}


def t70(hr, tr, fac):
    P, cast = soviet_armor_materials()
    M = mats()
    M['rubber'] = soviet_wheel_rubber()
    M['link'] = soviet_track_steel()
    B, T = Builder(hr, K), Builder(tr, K)
    yo, tw = 1.16, 0.26
    wheels = [(-1.55 + i * 0.74, 0.275, 0) for i in range(5)]
    rollers = [(x, 0.8, 0.1) for x in (-1.15, 0.0, 1.1)]
    running_gear(B, P, M, yo, tw, wheels, (1.88, 0.58, 0.27), (-1.98, 0.47, 0.26), rollers, ww=0.22)
    B.hull('low', [(x, y, z) for x in (-2.1, 1.75) for y in (-0.88, 0.88) for z in (0.32, 0.82)], P, 0.02)
    B.hull('upper', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                     ((1.91, 0.89, 0.42), (2.20, 0.96, 0.83), (1.06, 0.79, 1.32),
                      (-1.79, 0.79, 1.32), (-2.19, 0.96, 1.04), (-2.20, 0.96, 0.85),
                      (0.97, 0.96, 0.86))], P, 0.018)
    def glacis(x, y, lift=0):
        return (x, y, 0.83 + (2.20 - x) * (0.49 / 1.14) + lift)

    for s in (-1, 1):
        B.box('fend%d' % s, -1.96, 1.75, s * 0.88, s * 1.22, 0.885, 0.92, P, 0.007)
        for end in (-1, 1):
            B.hull('mud%d%d' % (s, end), [(end * x, s * y, z + dz)
                   for x, z in ((1.72, 0.92), (1.96, 0.89), (2.14, 0.83), (2.27, 0.73))
                   for y in (0.90, 1.22) for dz in (-0.026, 0)], P, 0.009)
    B.hull('driver_hatch', [glacis(x, y, dz) for x, y in
                           ((1.20, -0.69), (1.20, -0.14), (1.61, -0.14),
                            (1.70, -0.23), (1.70, -0.60), (1.61, -0.69))
                           for dz in (-0.02, 0.045)], P, 0.02)
    B.hull('driver_visor', [glacis(x, y, dz) for x, dz in
                           ((1.29, 0.035), (1.28, 0.095), (1.48, 0.073), (1.50, 0.035))
                           for y in (-0.55, -0.30)], P, 0.013)
    B.hull('driver_slit', [glacis(x, y, dz) for x in (1.47, 1.51) for y in (-0.53, -0.32)
                          for dz in (0.042, 0.063)], M['dark'], 0.005)
    B.box('lamp_mount', 1.22, 1.35, -0.84, -0.73, 1.14, 1.34, P, 0.01)
    headlight(B, M, 1.31, -0.78, 1.37, 0.078)
    B.box('louv', -1.9, -1.0, -0.6, 0.6, 1.3, 1.33, M['dark'], 0.01)
    for s in (-1, 1):
        B.tube('exh%d' % s, (-2.15, s * 0.5, 0.95), (-2.3, s * 0.5, 0.95), 0.05, 0.05, M['dark'], 10)
    # башня смещена влево; ось вращения — её центр (передаётся в игру как смещение)
    zb = 1.32
    turret_seat(T, P, M, zb, zb + 0.055, 0.50)
    base = [(0.60, -0.35), (0.60, 0.35), (0.22, 0.64),
            (-0.62, 0.59), (-0.86, 0.32), (-0.86, -0.32), (-0.62, -0.59), (0.22, -0.64)]
    T.hull('tur', [(x, y, zb + 0.045) for x, y in base] +
           [(x * 0.80 - 0.045, y * 0.71, zb + 0.55) for x, y in base], P, 0.014)
    arc = [(0.47, 1.38), (0.65, 1.40), (0.76, 1.50), (0.79, 1.64),
           (0.75, 1.76), (0.65, 1.84), (0.46, 1.87)]
    T.hull('mant', [(x - inset, y, z) for y, inset in
                    ((-0.42, 0.08), (-0.32, 0), (0.32, 0), (0.42, 0.08))
                    for x, z in arc], cast, 0.024, smooth_angle=38)
    hatch(T, P, -0.22, 0, zb + 0.55, 0.29, 0.038, name='h')
    T.box('peri', 0.05, 0.18, -0.26, -0.12, zb + 0.55, zb + 0.64, P, 0.012)
    end = barrel(T, P, M, 0.76, 2.06, 1.6, 0.05, 0.04, None)
    det_t70(B, T, P, M, fac)
    return {'to': [0.37, -0.32], 'mr': end, 'mz': 1.6}


# ===================================================================== ГРУЗОВИКИ
def _cargo(B, M, x0, x1, half_w, z_floor, side_h, wood):
    B.box('floor', x0, x1, -half_w, half_w, z_floor - 0.08, z_floor, wood, 0.01)
    for s in (-1, 1):
        for j in range(3):
            zz = z_floor + j * side_h / 3
            B.box('sb%d%d' % (s, j), x0, x1, s * half_w, s * (half_w - 0.04), zz + 0.01, zz + side_h / 3 - 0.01, wood, 0.005)
    for j in range(3):
        zz = z_floor + j * side_h / 3
        B.box('tb%d' % j, x0, x0 + 0.04, -half_w, half_w, zz + 0.01, zz + side_h / 3 - 0.01, wood, 0.005)
        B.box('fb%d' % j, x1 - 0.04, x1, -half_w, half_w, zz + 0.01, zz + side_h / 3 - 0.01, wood, 0.005)


def _tarp(B, x0, x1, half_w, z0, z1, mat, round_top=0.35):
    prof = []
    for i in range(9):
        a = math.pi * i / 8
        prof.append((math.cos(a) * half_w, z1 - round_top + math.sin(a) * round_top if abs(math.cos(a)) < 0.999 else z1 - round_top))
    pts = [(x, y, z) for x in (x0, x1) for (y, z) in prof] + [(x, y, z0) for x in (x0, x1) for y in (-half_w, half_w)]
    B.hull('tarp', pts, mat, 0.03, smooth_angle=30)
    for i in range(1, 4):   # дуги тента
        x = x0 + (x1 - x0) * i / 4
        B.hull('bow%d' % i, [(xx, y * 1.01, z + 0.005) for xx in (x - 0.03, x + 0.03) for (y, z) in prof], mat, 0.005)


def _wheel_pair(B, M, x, y_c, r, w, P, dual=False):
    for s in (-1, 1):
        if dual:
            for k, dy in enumerate((-w * 0.52, w * 0.52)):
                B.roadwheel('tw%d%d%d' % (int(x * 10), s, k), x, s * (y_c + dy), r, r, w, M['rubber'], P, s, 0.3)
        else:
            B.roadwheel('tw%d%d' % (int(x * 10), s), x, s * y_c, r, r, w, M['rubber'], P, s, 0.3)
    B.tube('axle%d' % int(x * 10), (x, -y_c, r), (x, y_c, r), 0.06, 0.06, M['dark'], 10)


def ba20_fender(B, P, side, outline):
    """Штампованное крыло с выпуклой полкой и загнутым наружным краем."""
    bm = bmesh.new()
    sections = []
    for x, z, outer in outline:
        section = []
        for y, dz in ((0.52, -0.035), (0.65, 0.007), (outer - 0.070, 0.004),
                      (outer - 0.021, -0.018), (outer, -0.050),
                      (outer - 0.011, -0.064), (0.52, -0.050)):
            section.append(bm.verts.new(B.G(x, side * y, z + dz)))
        sections.append(section)
    for start, end in zip(sections, sections[1:]):
        for j in range(len(start)):
            k = (j + 1) % len(start)
            bm.faces.new((start[j], start[k], end[k], end[j]))
    bm.faces.new(sections[0])
    bm.faces.new(sections[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    B._obj('pressed_fender', bm, P, smooth_angle=43)


def ba20(hr, tr, fac):
    # Один из первых серийных БА-20, снимки испытаний НИБТ, лето 1936 (АСКМ).
    P = mat_paint('ba20_4bo', '#505a40', 0.63, 0.34, grime=0.24,
                  armor=True, surface=(6.3, 0.16, 0.024))
    rubber = mat_paint('ba20_tire', '#2a2a27', 0.89, 0.29, grime=0.25,
                       armor=True, surface=(8.4, 0.17, 0.021))
    hardware = mat_paint('ba20_fittings', '#42493b', 0.67, 0.25, metal=0.16, grime=0.20,
                         armor=True, surface=(5.4, 0.19, 0.024))
    M = mats()
    M['rubber'] = rubber
    B, T = Builder(hr, K), Builder(tr, K)
    front_fender = [(2.075, 0.488, 0.772), (2.010, 0.586, 0.870), (1.903, 0.716, 0.937),
                    (1.796, 0.796, 0.962), (1.657, 0.863, 0.966), (1.515, 0.885, 0.965),
                    (1.365, 0.873, 0.960), (1.195, 0.826, 0.952), (1.035, 0.742, 0.945),
                    (0.868, 0.651, 0.937), (0.688, 0.566, 0.924), (0.496, 0.495, 0.911),
                    (0.281, 0.459, 0.902), (0.16, 0.449, 0.897)]
    rear_fender = [(-0.74, 0.451, 0.895), (-0.84, 0.53, 0.914), (-0.935, 0.657, 0.935),
                   (-1.037, 0.760, 0.949), (-1.173, 0.843, 0.957), (-1.329, 0.868, 0.959),
                   (-1.474, 0.855, 0.955), (-1.610, 0.798, 0.950), (-1.735, 0.714, 0.936),
                   (-1.858, 0.622, 0.918), (-2.001, 0.542, 0.893), (-2.123, 0.532, 0.858)]
    for s in (-1, 1):
        ba20_fender(B, P, s, front_fender)
        ba20_fender(B, P, s, rear_fender)
    for x in (-1.33, 1.46):
        _wheel_pair(B, M, x, 0.755, 0.382, 0.173, P)
        for s in (-1, 1):
            B.side_ring('rim_lip', x, s * 0.848, 0.382, 0.202, 0.231, hardware, s)
            B.tube('hub_cap', (x, s * 0.841, 0.382), (x, s * 0.882, 0.382),
                   0.094, 0.082, P, 20, bevel=0.005)
            for i in range(5):
                angle = math.tau * i / 5
                bx, bz = x + 0.142 * math.cos(angle), 0.382 + 0.142 * math.sin(angle)
                B.tube('hub_nut', (bx, s * 0.840, bz), (bx, s * 0.866, bz), 0.021, 0.019, M['steel'], 6)
            for i in range(26):
                angle = math.tau * i / 26
                B.hull('tread', [(x + r * math.cos(a), s * y, 0.382 + r * math.sin(a))
                                 for y, skew in ((0.700, -0.024), (0.810, 0.024))
                                 for a in (angle + skew - 0.038, angle + skew + 0.038)
                                 for r in (0.374, 0.387)], rubber, 0.002)

    B.box('chassis', -1.95, 1.91, -0.45, 0.45, 0.34, 0.53, M['dark'], 0.024)
    B.hull('armored_cabin', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                            ((0.51, 0.69, 0.49), (-1.61, 0.69, 0.49), (-1.94, 0.80, 0.72),
                             (-1.86, 0.80, 0.94), (0.58, 0.80, 0.94), (0.59, 0.72, 1.24),
                             (0.32, 0.622, 1.59), (-1.34, 0.622, 1.59))], P, 0.013)
    B.hull('hood_side_panels', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                               ((0.57, 0.66, 0.53), (0.57, 0.59, 1.22), (1.77, 0.42, 0.54),
                                (1.74, 0.33, 1.17), (1.89, 0.26, 0.53), (1.85, 0.25, 1.162))],
           P, 0.013)
    B.hull('hood_top', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                       ((0.57, 0.57, 1.218), (0.57, 0, 1.242), (1.76, 0.325, 1.163),
                        (1.87, 0, 1.168), (1.75, 0.318, 1.142), (0.57, 0.57, 1.204))], P, 0.009)

    def radiator_face(y, z, offset=0):
        return (1.954 - abs(y) * 0.39 - (z - 0.57) * 0.105 + offset, y, z)

    for s in (-1, 1):
        shutter = ((0.014, 0.626), (0.282, 0.685), (0.284, 1.092), (0.014, 1.131))
        B.hull('radiator_door_seam', [radiator_face(s * y, z, h) for y, z in shutter
                                     for h in (0, 0.017)], M['dark'], 0.004)
        B.hull('radiator_door', [radiator_face(s * y, z, h)
                                 for y, z in ((0.027, 0.634), (0.270, 0.690), (0.272, 1.084), (0.027, 1.122))
                                 for h in (0.016, 0.037)], P, 0.007)
        for z in (0.755, 1.012):
            B.tube('radiator_door_hinge', radiator_face(s * 0.243, z - 0.024, 0.038),
                   radiator_face(s * 0.243, z + 0.024, 0.038), 0.012, 0.012, hardware, 9)
    bumper = [(1.98, -0.84), (2.012, -0.54), (2.050, -0.24), (2.10, 0),
              (2.050, 0.24), (2.012, 0.54), (1.98, 0.84)]
    for (x0, y0), (x1, y1) in zip(bumper, bumper[1:]):
        B.tube('curved_bumper', (x0, y0, 0.468), (x1, y1, 0.468), 0.040, 0.040, hardware, 14)

    def cabin_front(y, z, offset=0):
        return (0.59 - (z - 1.24) * (0.27 / 0.35) + offset, y, z)

    def cabin_side(s, x, z, offset=0):
        return (x, s * (0.80 - max(0, z - 0.94) * (0.178 / 0.65) + offset), z)

    for s in (-1, 1):
        B.tube('lamp_stalk', (1.63, s * 0.605, 0.826), (1.63, s * 0.605, 0.946), 0.026, 0.023, hardware, 10)
        headlight(B, M, 1.67, s * 0.605, 1.010, 0.098)
        B.box('running_board', -0.78, 0.29, s * 0.65, s * 0.898, 0.403, 0.447, hardware, 0.011)
        B.box('running_board_edge', -0.80, 0.31, s * 0.875, s * 0.905, 0.407, 0.449, P, 0.006)
        door = [(0.52, 0.97), (0.53, 1.26), (0.317, 1.551), (-0.67, 1.551), (-0.71, 0.972)]
        B.hull('door_reveal', [cabin_side(s, x, z, h) for x, z in door for h in (0.003, 0.010)], M['dark'], 0.004)
        B.hull('side_door', [cabin_side(s, x * 0.979, 1.24 + (z - 1.24) * 0.974, h)
                            for x, z in door for h in (0.009, 0.027)], P, 0.005)
        for x, z in ((0.424, 1.104), (0.393, 1.346)):
            B.tube('external_hinge', cabin_side(s, x, z - 0.025, 0.036),
                   cabin_side(s, x, z + 0.029, 0.036), 0.021, 0.021, hardware, 12)
        B.tube('door_handle', cabin_side(s, -0.18, 1.307, 0.050),
               cabin_side(s, -0.18, 1.248, 0.050), 0.014, 0.014, M['steel'], 8)
        B.tube('door_vision_slit', cabin_side(s, 0.14, 1.386, 0.035),
               cabin_side(s, 0.319, 1.386, 0.035), 0.012, 0.012, M['dark'], 8)
        B.hull('front_visor', [cabin_front(s * y, z, h) for y in (0.037, 0.517)
                              for z in (1.288, 1.565) for h in (0.004, 0.025)], P, 0.006)
        B.tube('front_vision_slit', cabin_front(s * 0.166, 1.401, 0.027),
               cabin_front(s * 0.401, 1.401, 0.027), 0.012, 0.012, M['dark'], 8)
        for x in (0.82, 1.36):
            y = s * (0.56 - (x - 0.68) * 0.236)
            B.tube('bonnet_latch', (x, y, 1.084), (x, y, 1.152), 0.012, 0.013, hardware, 8)

    B.tube('spare_tire', (-1.819, 0, 1.051), (-1.965, 0, 1.121), 0.357, 0.357, rubber, 36, bevel=0.024)
    B.tube('spare_wheel_center', (-1.956, 0, 1.116), (-1.983, 0, 1.129), 0.236, 0.215, P, 32, bevel=0.012)
    B.tube('spare_hub', (-1.981, 0, 1.128), (-2.012, 0, 1.143), 0.104, 0.088, hardware, 18)
    B.box('tail_lamp_housing', -2.046, -2.006, -0.671, -0.557, 0.804, 0.897, hardware, 0.010)
    B.box('tail_lamp', -2.058, -2.042, -0.651, -0.577, 0.828, 0.873, M['red'], 0.006)

    turret_seat(T, P, M, 1.59, 1.64, 0.427)
    T.hull('cylindrical_turret', [p for z, a, b in ((1.616, 0.468, 0.450), (1.925, 0.446, 0.444),
                                                   (1.975, 0.431, 0.438)) for p in T.ring(0, a, b, z, 40)],
           P, 0.008, smooth_angle=43)
    T.hull('flat_turret_face', [(x, y, z) for x, y, z in
                               ((0.350, -0.274, 1.632), (0.350, 0.274, 1.632),
                                (0.390, -0.249, 1.964), (0.390, 0.249, 1.964),
                                (0.438, -0.244, 1.633), (0.438, 0.244, 1.633),
                                (0.449, -0.234, 1.962), (0.449, 0.234, 1.962))],
           P, 0.008)
    T.tube('turret_hatch_rim', (-0.060, 0, 1.969), (-0.060, 0, 1.989), 0.253, 0.253, M['dark'], 32)
    T.hull('domed_hatch', [p for z, r in ((1.981, 0.243), (2.025, 0.233), (2.073, 0.191), (2.113, 0.121), (2.128, 0.036))
                          for p in T.ring(-0.060, r, r, z, 32)], P, 0.009, smooth_angle=48)
    T.tube('turret_hatch_hinge', (-0.289, -0.092, 1.985), (-0.289, 0.092, 1.985),
           0.024, 0.024, hardware, 10)
    for s in (-1, 1):
        T.box('turret_side_visor', -0.136, 0.071, s * 0.441, s * 0.465, 1.823, 1.865, hardware, 0.007)
        T.box('turret_side_slit', -0.098, 0.035, s * 0.460, s * 0.471, 1.835, 1.852, M['dark'], 0.002)
    T.tube('turret_front_casting', (0.386, 0, 1.805), (0.459, 0, 1.805),
           0.104, 0.078, hardware, 22)
    end = barrel(T, hardware, M, 0.448, 0.42, 1.805, 0.028, 0.021)
    return {'to': [-0.60, 0], 'mr': end, 'mz': 1.805}


def blitz_canvas(B, x0, x1, material):
    """Тент с плавным провисанием полотна между дугами."""
    profile = [(-1.095, 1.49), (-1.12, 1.91), (-1.10, 2.26), (-1.03, 2.43),
               (-0.84, 2.56), (-0.53, 2.65), (0.0, 2.68), (0.53, 2.65),
               (0.84, 2.56), (1.03, 2.43), (1.10, 2.26), (1.12, 1.91), (1.095, 1.49)]
    bm = bmesh.new()
    sections = []
    for i in range(25):
        t = i / 24
        x = x0 + (x1 - x0) * t
        sag = 0.062 * math.sin(t * math.pi * 4) ** 2
        sections.append([bm.verts.new(B.G(x, y * (1 - 0.55 * sag), z - sag * (z - 1.49) / 1.19))
                         for y, z in profile])
    for first, second in zip(sections, sections[1:]):
        for i in range(len(profile)):
            j = (i + 1) % len(profile)
            bm.faces.new((first[i], first[j], second[j], second[i]))
    bm.faces.new(sections[0][::-1])
    bm.faces.new(sections[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    B._obj('folded_canvas', bm, material, smooth_angle=29)


def halftrack_cab_detail(B, paint_inside, seat, M):
    B.box('dashboard', 0.58, 0.73, -0.66, 0.66, 1.31, 1.51, paint_inside, 0.016)
    B.box('instrument_cluster', 0.553, 0.583, -0.58, -0.16, 1.36, 1.49, M['dark'], 0.009)
    for y, radius in ((-0.48, 0.044), (-0.36, 0.033), (-0.26, 0.032)):
        B.tube('gauge_bezel', (0.532, y, 1.425), (0.561, y, 1.425),
               radius, radius, M['steel'], 12)
        B.tube('gauge_face', (0.526, y, 1.425), (0.533, y, 1.425),
               radius * 0.79, radius * 0.79, M['dark'], 12)
    center = Vector((0.39, -0.39, 1.52))
    B.tube('steering_column', (0.66, -0.39, 1.32), center, 0.027, 0.024, M['steel'], 10)
    incline = Vector((0.57, 0, 0.82))
    across = Vector((0, 1, 0))
    rim = [center + 0.197 * (math.cos(a) * across + math.sin(a) * incline)
           for a in (i * math.tau / 18 for i in range(18))]
    for first, last in zip(rim, rim[1:] + rim[:1]):
        B.tube('steering_rim', first, last, 0.021, 0.021, M['dark'], 8)
    for i in (0, 6, 12):
        B.tube('steering_spoke', center, rim[i], 0.017, 0.014, M['steel'], 8)
    for s in (-1, 1):
        B.box('crew_seat_frame', 0.14, 0.47, s * 0.24, s * 0.55, 0.86, 1.055, paint_inside, 0.015)
        B.box('crew_seat', 0.105, 0.49, s * 0.21, s * 0.58, 1.045, 1.13, seat, 0.032)
        B.hull('crew_seat_back', [(x + thickness, s * y, z) for y in (0.205, 0.585)
                                  for x, z in ((0.115, 1.10), (0.04, 1.51))
                                  for thickness in (-0.042, 0.028)], seat, 0.025)


def halftrack_251(root, late):
    # Ausf. C: экспонат NMHC. Ausf. D: машина 1943 года из Museu do Caramulo.
    if late:
        P, M = german_tank_materials('halftrack_d', '#a28c62',
                                    [('#645e42', 0.21, 0.54), ('#785641', 0.19, 0.58)])
        rear = (-3.10, -2.99, -2.72)
    else:
        P, M = german_tank_materials('halftrack_c', '#60635e', None)
        rear = (-2.77, -2.99, -2.76)
    B = Builder(root, K)
    tail_low, tail_middle, tail_top = rear
    paint_inside = mat_paint('halftrack_interior_d' if late else 'halftrack_interior_c',
                             '#777567' if late else '#545b55', rough=0.76, dust=0.20, grime=0.26)
    seat = mat_paint('halftrack_seat', '#585144', rough=0.9, dust=0.25, grime=0.28)
    floor = mat_paint('halftrack_footwell', '#4b4c42', rough=0.85, dust=0.32, grime=0.29)
    _wheel_pair(B, M, 1.94, 0.89, 0.475, 0.225, P)
    wheels = [(-2.31 + i * 0.47, 0.305, 0.025 if i % 2 == 0 else 0.15) for i in range(6)]
    running_gear(B, P, M, 1.105, 0.28, wheels, (0.50, 0.62, 0.32),
                 (-2.66, 0.53, 0.25), [], ww=0.125, thk=0.055, pitch=0.113)
    for s in (-1, 1):
        shelf = [(-2.69, 0.92), (0.58, 0.98), (0.88, 1.08)]
        B.hull('track_guard', [(x, s * y, z + dz) for y in (0.81, 1.12)
                               for x, z in shelf for dz in (0.0, 0.032)], P, 0.006)
        for i in range(12):
            a = math.radians(22 + i * 136 / 12)
            b = a + math.radians(136 / 12)
            B.hull('front_fender', [(1.94 + 0.65 * math.cos(angle), s * y,
                                    0.48 + 0.60 * math.sin(angle) + dz)
                                    for angle in (a, b) for y in (0.61, 1.125)
                                    for dz in (-0.033, 0.0)], P, 0.006)
        headlight(B, M, 2.14, s * 0.92, 1.19, 0.078)
        B.box('lamp_foot', 2.085, 2.19, s * 0.87, s * 0.97, 1.027, 1.16, P, 0.008)
        B.tube('lamp_rim', (2.182, s * 0.92, 1.19), (2.187, s * 0.92, 1.19),
               0.09, 0.086, P, 20, bevel=0.004)
        B.side_ring('front_wheel_trim', 1.94, s * 1.013, 0.475, 0.282, 0.324, M['steel'], s)
        for i in range(8):
            angle = i * math.tau / 8
            x, z = 1.94 + 0.196 * math.cos(angle), 0.475 + 0.196 * math.sin(angle)
            B.tube('front_wheel_nut', (x, s * 1.016, z), (x, s * 1.033, z),
                   0.024, 0.022, P, 6)
    B.hull('underbody', [(x, y, z) for y in (-0.75, 0.75)
                         for x, z in ((tail_low, 0.69), (-2.69, 0.43), (2.08, 0.43),
                                      (2.42, 0.81), (0.41, 0.84), (tail_low, 0.84))], P, 0.019)
    B.box('troop_floor', tail_low + 0.02, 0.94, -0.82, 0.82, 0.78, 0.86, floor, 0.009)
    for i in range(8):
        x = -2.58 + i * 0.337
        B.box('floor_grip_strip', x, x + 0.033, -0.39, 0.39, 0.854, 0.874, paint_inside, 0.004)
    halftrack_cab_detail(B, paint_inside, seat, M)
    for s in (-1, 1):
        lower = [(tail_low, 0.72, 0.79), (0.71, 0.73, 0.82), (0.77, 1.04, 1.21),
                 (tail_middle, 1.04, 1.20)]
        upper = [(tail_middle, 1.04, 1.20), (0.77, 1.04, 1.21),
                 (0.89, 0.73, 1.88), (tail_top, 0.73, 1.87)]
        for name, outline in (('lower_side', lower), ('open_upper_side', upper)):
            B.hull(name, [(x, s * (y - inset), z) for x, y, z in outline for inset in (0, 0.038)],
                   P, 0.009)
        B.tube('side_rim', (tail_top, s * 0.727, 1.87), (0.92, s * 0.727, 1.88),
               0.018, 0.018, P, 9)
        B.box('bench_seat', -2.53, -0.10, s * 0.46, s * 0.78, 1.08, 1.17, seat, 0.025)
        B.box('bench_back', -2.53, -0.12, s * 0.74, s * 0.80, 1.18, 1.42, seat, 0.022)
        for x in (-2.05, -1.50, -0.95, -0.40):
            B.box('bench_seam', x, x + 0.018, s * 0.485, s * 0.76, 1.164, 1.174, floor, 0.003)
        B.hull('side_visor_cover', [(x, s * (y + lip), z) for x in (0.46, 0.76)
                                     for y, z in ((0.855, 1.625), (0.801, 1.74))
                                     for lip in (0.010, 0.043)], P, 0.010)
        B.tube('side_visor_shadow', (0.496, s * 0.886, 1.635), (0.731, s * 0.886, 1.635),
               0.015, 0.015, M['dark'], 9)
        for x in (-2.31, -1.38, -0.40):
            B.box('bench_foot', x - 0.045, x + 0.045, s * 0.52, s * 0.70, 0.85, 1.1, paint_inside, 0.009)
        if late:
            B.box('side_stowage', -2.65, 0.23, s * 0.92, s * 1.10, 0.98, 1.19, P, 0.015)
            for x in (-2.02, -1.36, -0.70, -0.06):
                B.box('stowage_latch', x - 0.035, x + 0.035, s * 1.099, s * 1.119, 1.104, 1.16, M['steel'], 0.005)
            B.tube('stowage_lid_edge', (-2.57, s * 1.103, 1.173), (0.18, s * 1.103, 1.173),
                   0.012, 0.012, M['dark'], 8)
        else:
            for x in (-1.68, -1.05):
                y0, y1 = sorted((s * 0.85, s * 1.11))
                kit_box(B, P, M, x - 0.28, x + 0.27, y0, y1, 0.995, 1.26)
            B.hull('bonnet_air_cowl', [(x, s * y, z) for x, y, z in
                                      ((0.95, 0.66, 1.16), (1.73, 0.56, 1.16), (1.74, 0.65, 1.34),
                                       (1.04, 0.79, 1.35), (1.01, 0.66, 1.52), (1.61, 0.54, 1.43))],
                   P, 0.017)
    nose = [(0.92, 0.69, 1.76), (0.90, 0.84, 0.87), (2.78, 0.47, 0.93),
            (2.68, 0.48, 1.17), (2.37, 0.50, 1.35), (1.25, 0.58, 1.58)]
    B.hull('armoured_bonnet', [(x, s * y, z) for s in (-1, 1) for x, y, z in nose], P, 0.017)
    for s in (-1, 1):
        B.hull('bonnet_service_cover', [(x, s * y, z + lip) for lip in (0, 0.022)
                                        for x, y, z in ((1.38, 0.019, 1.59), (1.38, 0.425, 1.59),
                                                         (2.18, 0.365, 1.422), (2.18, 0.019, 1.422))],
               P, 0.008)
        for x, z in ((1.53, 1.583), (1.97, 1.49)):
            B.tube('bonnet_hinge', (x - 0.062, s * 0.052, z), (x + 0.062, s * 0.052, z - 0.027),
                   0.018, 0.017, P, 10)
        B.beam('front_bumper_bracket', (2.39, s * 0.46, 0.66), (2.75, s * 0.52, 0.75),
               0.092, 0.075, P, 0.009)
    B.box('front_tow_crossmember', 2.71, 2.78, -0.62, 0.62, 0.746, 0.815, P, 0.013)
    B.hull('front_cab_plate', [(x, y, z) for y in (-0.715, 0.715)
                               for x, z in ((0.59, 1.48), (1.02, 1.48), (0.84, 1.91), (0.61, 1.91))],
           P, 0.012)
    for y in (-0.37, 0.37):
        B.hull('visor_cover', [(x + dx, y + dy, z) for x, z in ((0.94, 1.66), (0.87, 1.814))
                               for dx in (0.032, 0.063) for dy in (-0.22, 0.22)], P, 0.011)
        B.tube('visor_shadow', (0.978, y - 0.145, 1.686), (0.978, y + 0.145, 1.686),
               0.016, 0.016, M['dark'], 8)
    door_middle = tail_middle
    if late:
        door_middle = tail_low + (tail_top - tail_low) * (1.20 - 0.84) / (1.87 - 0.84)
    aft = [(tail_low, 0.61, 0.84), (door_middle, 0.95, 1.20), (tail_top, 0.72, 1.87)]
    door_panels = (aft,) if late else (aft[:2], aft[1:])
    for s in (-1, 1):
        for outline in door_panels:
            B.hull('rear_door', [(x + skin, s * y, z) for x, half, z in outline
                                  for skin in (-0.016, 0.017) for y in (0.015, half)], P, 0.006)
        for z, y in ((1.28, 0.815), (1.66, 0.70)):
            x = door_middle + (tail_top - door_middle) * (z - 1.20) / 0.67
            B.box('rear_hinge_leaf', x - 0.040, x + 0.015, s * (y - 0.045), s * (y + 0.052), z - 0.041, z + 0.036,
                  P, 0.011)
            B.tube('door_hinge', (x - 0.041, s * y, z - 0.065),
                   (x - 0.011, s * y, z + 0.065), 0.022, 0.022, M['steel'], 10)
        grip_x = door_middle + (tail_top - door_middle) * 0.38 - 0.053
        B.tube('rear_door_grip', (grip_x, s * 0.145, 1.445), (grip_x, s * 0.31, 1.445),
               0.024, 0.024, M['steel'], 10)
        B.box('tail_light', tail_middle - 0.041, tail_middle - 0.01,
              s * 0.77, s * 0.85, 1.13, 1.19, M['red'], 0.009)
    kit_tools(B, M, -0.61, -1.025, 1.24, -1)
    kit_antenna(B, M, 0.22, 0.70, 1.89, 1.12)


def halftrack_251_c(root, fac):
    halftrack_251(root, late=False)


def halftrack_251_d(root, fac):
    halftrack_251(root, late=True)


def opel_blitz(root, fac):
    # Opel Blitz 3,6-36 S с цельнометаллической кабиной и тентованной платформой.
    P = mat_paint('blitz_cab', '#686b63', rough=0.56, dust=0.24, grime=0.18,
                  armor=True, surface=(6.1, 0.10, 0.014))
    canvas = mat_paint('blitz_canvas', '#867963', rough=0.93, dust=0.18, grime=0.22)
    boards = mat_paint('blitz_boards', '#605e51', rough=0.79, dust=0.22, grime=0.27)
    glass = mat_flat('blitz_glass', (0.029, 0.041, 0.053, 1), rough=0.25, metal=0.18)
    rubber = mat_paint('blitz_rubber', '#33332e', rough=0.91, dust=0.24, grime=0.18)
    M = mats()
    M['rubber'] = rubber
    B = Builder(root, K)
    r = 0.47
    _wheel_pair(B, M, 1.95, 0.83, r, 0.2, P)
    _wheel_pair(B, M, -1.65, 0.75, r, 0.2, P, dual=True)
    B.box('frame', -2.95, 2.7, -0.45, 0.45, 0.62, 0.82, M['dark'], 0.01)
    # Скруглённый капот, сужающийся к отдельной рамке радиатора.
    B.hull('bonnet', [(x, s * y * width, z + lift)
                     for x, width, lift in ((1.63, 1.0, 0.05), (2.4, 0.84, 0.025), (2.80, 0.72, 0))
                     for s in (-1, 1) for y, z in ((0.51, 0.87), (0.50, 1.44), (0.38, 1.57), (0.16, 1.62))],
           P, 0.028, smooth_angle=30)
    radiator = [(-0.31, 0.88), (0.31, 0.88), (0.36, 1.47), (0.28, 1.58),
                (-0.28, 1.58), (-0.36, 1.47)]
    B.hull('radiator_shell', [(x, y, z) for x in (2.77, 2.89) for y, z in radiator], P, 0.027)
    B.hull('radiator_mesh', [(x, y * 0.89, 1.22 + 0.90 * (z - 1.22))
                             for x in (2.879, 2.90) for y, z in radiator], M['dark'], 0.008)
    for i in range(-5, 6):
        y = 0.049 * i
        B.box('radiator_slats', 2.90, 2.913, y - 0.011, y + 0.011, 0.93, 1.50, P, 0.002)
    B.box('radiator_badge', 2.898, 2.919, -0.095, 0.095, 1.509, 1.541, M['steel'], 0.004)
    B.box('front_bumper', 2.87, 2.97, -0.91, 0.91, 0.62, 0.72, P, 0.019)
    B.box('rear_bumper', -3.10, -2.99, -0.89, 0.89, 0.71, 0.81, P, 0.016)
    # Две половины лобового стекла и отдельные боковые окна.
    B.hull('cab', [(x, s * y, z) for s in (-1, 1) for x, y, z in
                   ((0.52, 0.93, 0.90), (1.62, 0.90, 0.90), (1.67, 0.90, 1.66),
                    (1.48, 0.82, 2.20), (1.29, 0.75, 2.32), (0.63, 0.76, 2.35),
                    (0.48, 0.83, 2.18))], P, 0.067, smooth_angle=32)
    for side in (-1, 1):
        B.hull('windscreen', [(x + skin, side * y, z)
                            for skin in (0, 0.016) for x, y, z in
                            ((1.664, 0.043, 1.73), (1.664, 0.79, 1.73),
                             (1.528, 0.72, 2.13), (1.528, 0.043, 2.13))], glass, 0.007)
        B.hull('side_window', [(x, side * (y + skin), z)
                              for skin in (0, 0.018) for x, y, z in
                              ((0.65, 0.913, 1.66), (1.49, 0.928, 1.66),
                               (1.34, 0.869, 2.11), (0.66, 0.868, 2.13))], glass, 0.008)
        B.box('door_step', 0.52, 1.43, side * 0.86, side * 1.08, 0.68, 0.735, M['dark'], 0.013)
        B.box('door_handle', 0.74, 0.88, side * 0.922, side * 0.953, 1.52, 1.556, M['steel'], 0.006)
        B.tube('mirror_arm', (1.45, side * 0.88, 1.78), (1.43, side * 1.13, 1.97),
               0.017, 0.015, P, 10)
        B.tube('mirror', (1.427, side * 1.13, 1.97), (1.405, side * 1.13, 1.97),
               0.069, 0.069, M['steel'], 18)
        # Крыло проходит дугой над шиной. Боковой край опущен к колесу.
        bm = bmesh.new()
        sections = []
        for i in range(15):
            a = math.radians(18 + i * 144 / 14)
            x, z = 1.95 + 0.73 * math.cos(a), 0.48 + 0.62 * math.sin(a)
            sections.append([bm.verts.new(B.G(x, side * y, z - drop))
                             for y, drop in ((0.51, 0.05), (0.72, 0), (0.93, 0.013), (1.055, 0.075))])
        for first, second in zip(sections, sections[1:]):
            for i in range(3):
                bm.faces.new((first[i], first[i + 1], second[i + 1], second[i]))
        fender = B._obj('swept_fender', bm, P, smooth_angle=42)
        shell = fender.modifiers.new('steel_thickness', 'SOLIDIFY')
        shell.thickness = 0.035 * K
        shell.offset = 0.0
        headlight(B, M, 2.53, side * 0.69, 1.18, 0.115)
        for i in range(5):
            x = 1.83 + i * 0.094
            y = 0.51 - (x - 1.63) * 0.105
            B.box('bonnet_louvre', x, x + 0.039, side * (y - 0.016), side * (y + 0.006),
                  1.18, 1.38, M['dark'], 0.005)
        B.box('rear_mud_flap', -2.21, -2.16, side * 0.58, side * 1.04, 0.29, 0.79, rubber, 0.005)
        B.box('rear_lamp', -3.11, -3.04, side * 0.76, side * 0.87, 0.82, 0.9, M['red'], 0.012)
    _cargo(B, M, -3.0, 0.42, 1.12, 1.099, 0.43, boards)
    blitz_canvas(B, -2.98, 0.40, canvas)
    for side in (-1, 1):
        for x in (-2.80, -2.29, -1.78, -1.26, -0.75, -0.24, 0.23):
            B.box('bed_stake', x - 0.041, x + 0.041, side * 1.118, side * 1.152, 1.08, 1.53, P, 0.006)
            B.tube('canvas_tie', (x - 0.072, side * 1.125, 1.535), (x, side * 1.158, 1.41),
                   0.017, 0.016, M['strap'], 8)
    B.box('rear_flap_edge', -3.008, -2.98, -0.88, 0.88, 1.51, 1.59, canvas, 0.011)
    for y in (-0.89, 0.89):
        B.tube('rear_flap_seam', (-2.987, y, 1.55), (-2.987, y, 2.43),
               0.022, 0.022, canvas, 8)


def m3a1_track(B, paint, tread, side):
    profile = ((-2.67, 1.02), (-2.43, 1.13), (-0.62, 1.13), (-0.41, 1.08),
               (-0.25, 0.94), (-0.20, 0.75), (-0.26, 0.60), (-0.59, 0.20),
               (-0.77, 0.084), (-0.96, 0.055), (-2.14, 0.055), (-2.33, 0.11),
               (-2.48, 0.25), (-2.76, 0.67), (-2.79, 0.86))
    inner, outer = 0.78, 1.09
    bm = bmesh.new()
    sections = []
    for i, (x, z) in enumerate(profile):
        tangent = (Vector(profile[(i + 1) % len(profile)]) - Vector(profile[i - 1])).normalized()
        nx, nz = tangent.y, -tangent.x
        sections.append([bm.verts.new(B.G(x + nx * inset, side * y, z + nz * inset))
                         for y, inset in ((inner, 0), (outer, 0), (outer, 0.064), (inner, 0.064))])
    for start, end in zip(sections, sections[1:] + sections[:1]):
        for j in range(4):
            k = (j + 1) % 4
            bm.faces.new((start[j], start[k], end[k], end[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    B._obj('continuous_rubber_track', bm, tread, 0.012, 36)
    for start, end in zip(profile, profile[1:] + profile[:1]):
        span = Vector(end) - Vector(start)
        count = max(1, round(span.length / 0.20))
        normal = span.normalized()
        for i in range(count):
            x, z = Vector(start) + span * ((i + 0.5) / count) - Vector((normal.y, -normal.x)) * 0.012
            B.beam('rubber_tread', (x - 0.029, side * (inner + 0.025), z - 0.011),
                   (x + 0.029, side * (outer - 0.023), z - 0.011),
                   0.043, 0.025, tread, 0.007)
    for x, z, radius in ((-2.43, 0.77, 0.34), (-0.58, 0.77, 0.34),
                         (-2.09, 0.30, 0.22), (-1.71, 0.28, 0.21),
                         (-1.34, 0.28, 0.21), (-0.96, 0.30, 0.22)):
        B.tube('track_wheel', (x, side * 0.79, z), (x, side * 1.041, z),
               radius, radius, tread, 24)
        B.tube('recessed_hub', (x, side * 1.041, z), (x, side * 1.059, z),
               radius * 0.76, radius * 0.68, paint, 24, bevel=0.01)
        B.tube('hub_cap', (x, side * 1.059, z), (x, side * 1.091, z),
               radius * 0.28, radius * 0.23, paint, 16)
    B.hull('bogie_carrier', [(x, side * y, z) for x, z in
                            ((-2.10, 0.28), (-1.57, 0.58), (-0.92, 0.28), (-1.38, 0.68), (-1.71, 0.68))
                            for y in (1.01, 1.069)], paint, 0.028)


def m3a1_halftrack(root, fac):
    # M3A1 позднего 1943 года, TM 9-2800 и архивные ракурсы TM 9-710.
    # https://commons.wikimedia.org/wiki/File:M3A1_Halftrack.jpg
    M = usa_tank_mats()
    P = mat_paint('m3a1_olive_drab', '#53563d', 0.68, 0.29, grime=0.20,
                  armor=True, surface=(5.4, 0.12, 0.024))
    rubber = mat_paint('m3a1_rubber', '#332f27', 0.91, 0.24, grime=0.22)
    seat = mat_paint('m3a1_seat_canvas', '#736c50', 0.91, 0.15, grime=0.20)
    glass = mat_flat('m3a1_glass', lin('#364045'), 0.24, 0.14)
    B = Builder(root, K)
    _wheel_pair(B, M, 1.96, 0.82, 0.46, 0.23, P)
    B.box('chassis', -2.94, 2.96, -0.58, 0.58, 0.62, 0.92, M['dark'], 0.025)
    B.box('troop_floor', -2.91, 0.82, -0.96, 0.96, 1.07, 1.18, P, 0.018)
    B.hull('tapered_bonnet', [(x, s * w, z) for s in (-1, 1) for x, w, z in
                             ((1.03, 0.66, 1.52), (2.43, 0.49, 1.43), (2.56, 0.45, 1.39),
                              (2.74, 0.43, 0.93), (1.03, 0.65, 0.89))], P, 0.026)
    B.hull('radiator_back', [(x, y, z) for y in (-0.44, 0.44) for x, z in
                             ((2.56, 1.40), (2.61, 1.40), (2.77, 0.90), (2.72, 0.90))],
           M['dark'], 0.012)
    for z in (0.97, 1.08, 1.19, 1.30, 1.40):
        x = 2.77 - (z - 0.90) * 0.30
        B.hull('radiator_louvre', [(x + dx, y, z + dz) for y in (-0.45, 0.45)
                                  for dx, dz in ((0, 0.026), (0.05, 0.014), (0.05, -0.023), (0, -0.009))],
               P, 0.007)
    B.box('bonnet_hinge', 1.08, 2.45, -0.024, 0.024, 1.451, 1.478, P, 0.008)
    B.box('front_bumper', 2.96, 3.13, -1.02, 1.02, 0.65, 0.81, P, 0.018)
    B.tube('winch', (2.85, -0.32, 0.82), (2.85, 0.32, 0.82), 0.12, 0.12, M['steel'], 20)
    B.box('dashboard', 0.89, 1.11, -0.72, 0.72, 1.32, 1.62, P, 0.021)
    B.box('windscreen_header', 0.85, 0.93, -0.84, 0.84, 1.94, 2.01, P, 0.010)
    for y in (-0.81, 0, 0.81):
        B.tube('windscreen_post', (1.08, y, 1.55), (0.90, y, 1.97), 0.027, 0.027, P, 8)
    fender = ((1.11, 0.74, 1.04), (1.40, 0.99, 1.07), (1.64, 1.15, 1.10),
              (1.99, 1.18, 1.11), (2.23, 1.14, 1.08), (2.54, 1.00, 1.01), (2.72, 0.86, 0.90))
    for side in (-1, 1):
        m3a1_track(B, P, rubber, side)
        ba20_fender(B, P, side, fender)
        headlight(B, M, 2.48, side * 0.69, 1.24, 0.105)
        B.tube('light_guard', (2.56, side * 0.57, 1.06), (2.56, side * 0.57, 1.38), 0.019, 0.019, P, 8)
        B.tube('light_guard_top', (2.56, side * 0.57, 1.38), (2.56, side * 0.81, 1.37), 0.019, 0.019, P, 8)
        for i in range(24):
            a = i * math.tau / 24
            x, z = 1.96 + 0.46 * math.cos(a), 0.46 * (1 + math.sin(a))
            B.beam('front_tire_tread', (x - 0.020, side * 0.72, z - 0.012),
                   (x + 0.020, side * 0.92, z - 0.012), 0.054, 0.042, rubber, 0.007)
        for i in range(6):
            a = i * math.tau / 6
            x, z = 1.96 + 0.15 * math.cos(a), 0.46 + 0.15 * math.sin(a)
            B.tube('front_wheel_lug', (x, side * 0.947, z), (x, side * 0.972, z),
                   0.026, 0.021, M['steel'], 6)
        B.hull('glass_pane', [(x + dx, side * y, z) for y in (0.042, 0.77) for x, z in
                              ((1.071, 1.58), (0.907, 1.94)) for dx in (0, 0.009)], glass, 0.003)
        B.hull('armored_cab_door', [(x, side * y, z) for y in (0.80, 0.847) for x, z in
                                   ((0.29, 0.95), (0.96, 0.95), (1.10, 1.55), (0.33, 1.55))],
               P, 0.019)
        B.box('step', 0.25, 1.21, side * 0.74, side * 1.07, 0.74, 0.80, P, 0.017)
        B.beam('cab_grab', (0.42, side * 0.868, 1.49), (0.63, side * 0.879, 1.50),
               0.023, 0.030, M['steel'], 0.006)
        B.box('troop_side_plate', -2.95, 0.29, side * 0.91, side * 0.975, 1.12, 1.95, P, 0.017)
        B.box('lower_side_shelf', -2.89, 0.15, side * 0.95, side * 1.10, 1.13, 1.22, P, 0.013)
        B.tube('side_rail', (-2.77, side * 1.025, 1.30), (-1.88, side * 1.025, 1.30), 0.028, 0.028, P, 10)
        B.tube('side_rail', (-0.44, side * 1.025, 1.30), (-0.02, side * 1.025, 1.30), 0.028, 0.028, P, 10)
        for i in range(5):
            x = -2.61 + i * 0.49
            B.box('bench_cushion', x - 0.216, x + 0.216, side * 0.46, side * 0.89, 1.38, 1.49, seat, 0.036)
            B.box('bench_back', x - 0.218, x + 0.218, side * 0.825, side * 0.90, 1.49, 1.79, seat, 0.028)
            B.tube('side_fastener', (x, side * 0.976, 1.82), (x, side * 0.993, 1.82),
                   0.033, 0.025, P, 8)
        _star(B, M, -1.18, side * 0.975, 1.52, 0.25, side, open_ring=True)
        B.box('rear_plate', -2.99, -2.91, side * 0.37, side * 0.974, 1.11, 1.95, P, 0.016)
        B.box('mudflap', -2.97, -2.91, side * 0.68, side * 1.08, 0.31, 0.70, rubber, 0.012)
        B.box('rear_light', -3.015, -2.979, side * 0.72, side * 0.88, 1.19, 1.26,
              M['red'] if side < 0 else M['dark'], 0.013)
    B.box('rear_door', -3.010, -2.949, -0.35, 0.36, 1.12, 1.93, P, 0.017)
    for z in (1.23, 1.56, 1.81):
        B.tube('door_hinge', (-3.027, 0.35, z), (-3.027, 0.35, z + 0.095), 0.034, 0.034, P, 10)
    B.beam('door_handle', (-3.045, -0.22, 1.59), (-3.045, -0.09, 1.63),
           0.026, 0.031, M['steel'], 0.006)
    B.box('rear_step', -3.12, -2.81, -0.39, 0.39, 0.83, 0.89, P, 0.018)
    B.box('cab_seat', 0.30, 0.79, -0.73, 0.73, 1.19, 1.37, seat, 0.04)
    B.box('cab_backrest', 0.30, 0.44, -0.74, 0.74, 1.34, 1.63, seat, 0.035)
    B.box('stowed_pack', -2.58, -2.21, -0.36, 0.18, 1.16, 1.38, M['canvas_usa'], 0.047)
    steering = [(0.75 + 0.088 * math.sin(i * math.tau / 18), -0.43 + 0.18 * math.cos(i * math.tau / 18),
                 1.64 + 0.14 * math.sin(i * math.tau / 18)) for i in range(18)]
    for start, end in zip(steering, steering[1:] + steering[:1]):
        B.tube('steering_rim', start, end, 0.018, 0.018, M['dark'], 8)
    B.tube('steering_column', (0.75, -0.43, 1.64), (1.01, -0.43, 1.44), 0.027, 0.029, M['steel'], 10)
    for i in (0, 6, 12):
        B.tube('steering_spoke', (0.75, -0.43, 1.64), steering[i], 0.017, 0.013, M['dark'], 8)
    for y in (-0.29, -0.15, 0.15, 0.29):
        B.box('floor_rib', -2.86, 0.30, y - 0.020, y + 0.020, 1.176, 1.198, P, 0.006)
    # Кольцевая установка с открытым центром и смещением вправо.
    ring_x, ring_y = 0.51, 0.42
    for i in range(24):
        a, b = i * math.tau / 24, (i + 1) * math.tau / 24
        ends = [(ring_x + 0.53 * math.cos(angle), ring_y + 0.53 * math.sin(angle)) for angle in (a, b)]
        B.tube('ring_lip', (*ends[0], 2.34), (*ends[1], 2.34), 0.048, 0.048, P, 8)
    shield = bmesh.new()
    panels = [[shield.verts.new(B.G(ring_x + r * math.cos(a), ring_y + r * math.sin(a), z))
               for r, z in ((0.53, 2.10), (0.55, 2.10), (0.55, 2.34), (0.53, 2.34))]
              for a in (i * math.tau / 36 for i in range(-6, 16))]
    for left, right in zip(panels, panels[1:]):
        for j in range(4):
            k = (j + 1) % 4
            shield.faces.new((left[j], left[k], right[k], right[j]))
    shield.faces.new(panels[0])
    shield.faces.new(panels[-1])
    bmesh.ops.recalc_face_normals(shield, faces=shield.faces[:])
    B._obj('curved_ring_shield', shield, P, 0.005, 43)
    for x, y in ((0.88, 0.77), (0.89, 0.12), (0.04, 0.79)):
        B.tube('ring_post', (x, y, 1.89), (x, y, 2.26), 0.036, 0.036, P, 10)


def gmc_cargo_canvas(B, M, canvas):
    # Между поперечными дугами полотно немного провисает.
    arch = [(1.09 * math.cos(angle), 2.37 + 0.41 * math.sin(angle))
            for angle in (math.pi * i / 12 for i in range(13))]
    profile = [(1.11, 1.52), (1.11, 1.87), (1.10, 2.13), *arch,
               (-1.10, 2.13), (-1.11, 1.87), (-1.11, 1.52)]
    bm = bmesh.new()
    rows = []
    for i in range(33):
        x = -3.37 + 4.12 * i / 32
        sag = 0.045 * math.sin(math.pi * i / 8) ** 2
        rows.append([bm.verts.new(B.G(x, y * (1 - sag * 0.48),
                                      z - sag * (z - 1.51) + 0.014 * math.sin(i * 0.63 + j * 0.84)))
                     for j, (y, z) in enumerate(profile)])
    for rear, front in zip(rows, rows[1:]):
        for j in range(len(profile) - 1):
            bm.faces.new((rear[j], front[j], front[j + 1], rear[j + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    cover = B._obj('cargo_canvas', bm, canvas, smooth_angle=48)
    cover.modifiers.new('hem_thickness', 'SOLIDIFY').thickness = B.k * 0.009
    front_profile = [(0.75, y, z) for y, z in profile]
    B.hull('front_curtain', front_profile + [(0.71, y, z) for _, y, z in front_profile],
           canvas, 0.014, smooth_angle=45)
    for x in (-3.35, -2.34, -1.31, -0.28, 0.73):
        for side in (-1, 1):
            B.beam('canvas_tie', (x, side * 1.126, 1.49),
                   (x + 0.075, side * 1.13, 1.34), 0.021, 0.022, M['strap'], 0.003)
    B.tube('rolled_rear_curtain', (-3.42, -0.72, 2.68), (-3.42, 0.72, 2.68),
           0.069, 0.067, canvas, 16)


def gmc(root, fac):
    # Поздний длиннобазный CCKW-353. Фото 1944 года: https://commons.wikimedia.org/wiki/File:CCKW-353_Cargo_lf.jpg
    M = mats()
    P = mat_paint('gmc_body', '#53543c', 0.67, 0.31, grime=0.19,
                  armor=True, surface=(5.4, 0.12, 0.020))
    canvas = mat_paint('gmc_canvas', '#686347', 0.91, 0.18, grime=0.16,
                       armor=True, surface=(7.1, 0.18, 0.018))
    bed = mat_paint('gmc_bed', '#55503a', 0.79, 0.25, grime=0.18)
    glass = mat_flat('gmc_windscreen', lin('#354045'), 0.23, 0.18)
    B = Builder(root, K)
    r = 0.47
    for axle, center, width, dual in ((2.34, 0.83, 0.21, False),
                                      (-0.95, 0.74, 0.18, True),
                                      (-2.05, 0.74, 0.18, True)):
        _wheel_pair(B, M, axle, center, r, width, P, dual)
        outside = center + width * (1.02 if dual else 0.50)
        for side in (-1, 1):
            B.tube('wheel_hub', (axle, side * outside, r), (axle, side * (outside + 0.073), r),
                   0.15, 0.12, P, 20, bevel=0.012)
            for i in range(18):
                angle = i * math.tau / 18
                x, z = axle + r * math.cos(angle), r * (1 + math.sin(angle))
                B.beam('outer_tread', (x - 0.019, side * (outside - width * 0.86), z - 0.019),
                       (x + 0.019, side * (outside - 0.014), z - 0.019),
                       0.056, 0.045, M['rubber'], 0.009)
    for side in (-1, 1):
        B.box('frame_rail', -3.43, 3.35, side * 0.32, side * 0.45, 0.61, 0.82, P, 0.021)

    hood = ((1.86, 0.47, 1.62), (2.22, 0.46, 1.61), (2.91, 0.42, 1.52), (3.03, 0.37, 1.47))
    B.hull('crowned_hood', [(x, s * w * inset, z - drop) for x, w, z in hood for s in (-1, 1)
                           for inset, drop in ((1, 0.10), (0.82, 0.03), (0.45, 0), (1, 0.58))],
           P, 0.032, smooth_angle=45)
    B.box('radiator', 3.02, 3.09, -0.41, 0.41, 0.83, 1.47, M['dark'], 0.041)
    for i in range(11):
        y = -0.38 + i * 0.076
        B.tube('grille_bar', (3.11, y, 0.84), (3.11, y, 1.43), 0.015, 0.015, P, 8)
    for z in (0.89, 1.18, 1.42):
        B.tube('grille_crossbar', (3.12, -0.42, z), (3.12, 0.42, z), 0.022, 0.022, P, 10)
    B.box('front_bumper', 3.32, 3.48, -1.04, 1.04, 0.64, 0.82, P, 0.024)
    B.tube('winch_drum', (3.27, -0.29, 0.82), (3.27, 0.29, 0.82), 0.105, 0.105, M['steel'], 18)

    fender = ((1.57, 0.80), (1.78, 1.02), (2.08, 1.12), (2.42, 1.13),
              (2.72, 1.07), (2.97, 0.93), (3.12, 0.80))
    B.box('cab_floor', 0.76, 1.95, -0.83, 0.83, 0.94, 1.12, P, 0.046)
    B.box('cowl', 1.66, 1.97, -0.79, 0.79, 1.02, 1.60, P, 0.062)
    B.box('cab_back', 0.77, 0.88, -0.80, 0.80, 1.06, 1.81, P, 0.045)
    B.box('seat_cushion', 0.96, 1.42, -0.72, 0.72, 1.18, 1.31, M['strap'], 0.045)
    B.box('seat_back', 0.83, 1.02, -0.72, 0.72, 1.23, 1.65, M['strap'], 0.048)
    for side in (-1, 1):
        for start, finish in zip(fender, fender[1:]):
            B.hull('arched_fender', [(x, side * y, z + dz - offset) for x, z in (start, finish)
                                    for y, offset in ((0.45, 0), (0.98, 0), (1.08, 0.045))
                                    for dz in (-0.042, 0)], P, 0.013, smooth_angle=40)
        headlight(B, M, 2.9, side * 0.66, 1.16, 0.10)
        B.hull('headlight_guard', [(x, side * y, z) for x, z in ((3.00, 1.02), (3.02, 1.30),
                                                               (3.046, 1.30), (3.026, 1.02))
                                  for y in (0.78, 0.815)], P, 0.008)
        for i in range(9):
            x = 2.04 + i * 0.075
            y = side * (0.477 - (x - 1.9) * 0.053)
            B.beam('hood_louvre', (x, y, 1.20), (x + 0.024, y, 1.42),
                   0.017, 0.024, M['dark'], 0.005)
        for section in (((0.78, 1.66), (0.93, 1.51), (1.08, 1.36), (1.13, 1.07), (0.78, 1.07)),
                        ((1.08, 1.36), (1.30, 1.30), (1.50, 1.39), (1.69, 1.55),
                         (1.76, 1.08), (1.13, 1.07))):
            B.hull('cab_side', [(x, side * y, z) for x, z in section for y in (0.80, 0.85)],
                   P, 0.018)
        B.box('running_board', 0.79, 1.70, side * 0.76, side * 1.10, 0.72, 0.78, P, 0.022)
        B.tube('rear_cab_bow', (0.83, side * 0.79, 1.65), (0.83, side * 0.79, 2.23),
               0.025, 0.025, P, 10)
        B.tube('mirror_arm', (1.81, side * 0.77, 1.54), (1.79, side * 1.02, 1.86),
               0.017, 0.017, P, 8)
        B.tube('mirror', (1.79, side * 1.02, 1.86), (1.765, side * 1.02, 1.86),
               0.062, 0.062, M['steel'], 14)
        _star(B, M, 1.29, side * 0.85, 1.17, 0.10, side, open_ring=True)
        B.hull('windshield_pane', [(x, side * y, z) for x, z in
                                  ((1.85, 1.64), (1.77, 2.17), (1.79, 2.17), (1.87, 1.64))
                                  for y in (0.027, 0.73)], glass, 0.006)
        B.tube('windshield_post', (1.87, side * 0.75, 1.61), (1.79, side * 0.75, 2.21),
               0.025, 0.025, P, 10)
    B.tube('windshield_divider', (1.87, 0, 1.61), (1.79, 0, 2.21), 0.032, 0.032, P, 10)
    B.tube('windshield_sill', (1.87, -0.75, 1.62), (1.87, 0.75, 1.62), 0.035, 0.035, P, 10)
    B.tube('windscreen_header', (1.79, -0.77, 2.20), (1.79, 0.77, 2.20), 0.031, 0.031, P, 10)
    B.hull('soft_cab_roof', [(x, side * y, z + dz) for side in (-1, 1) for x in (0.78, 1.83)
                            for y, z in ((0, 2.29), (0.57, 2.27), (0.82, 2.21))
                            for dz in (0, -0.027)], canvas, 0.016, smooth_angle=35)

    _cargo(B, M, -3.4, 0.70, 1.12, 1.13, 0.44, bed)
    for side in (-1, 1):
        B.box('bed_side_rail', -3.39, 0.73, side * 1.06, side * 1.15, 1.10, 1.17, P, 0.018)
        for x in (-3.36, -2.35, -1.32, -0.28, 0.70):
            B.box('stake_socket', x - 0.055, x + 0.055, side * 1.08, side * 1.16, 1.13, 1.52, P, 0.010)
        B.box('rear_bumperette', -3.50, -3.35, side * 0.57, side * 1.07, 0.62, 0.80, P, 0.027)
        B.box('rear_lamp', -3.49, -3.44, side * 0.84, side * 0.95, 0.85, 0.91, M['red'], 0.015)
    B.tube('underbed_spare', (-0.16, -0.35, 0.87), (-0.16, -0.35, 1.06), r, r, M['rubber'], 28)
    B.tube('fuel_tank', (-0.65, 0.73, 0.82), (0.63, 0.73, 0.82), 0.235, 0.235, P, 20, bevel=0.021)
    B.box('cargo_crate', -2.51, -1.84, -0.74, -0.14, 1.14, 1.57, M['wood'], 0.018)
    gmc_cargo_canvas(B, M, canvas)


def zis5(root, fac):
    # ЗиС-5В, ранняя военная комплектация по экспонату в Падиково.
    P, _ = soviet_armor_materials()
    M = mats()
    M['rubber'] = soviet_wheel_rubber()
    wood = mat_paint('zis_painted_boards', '#50563c', 0.84, 0.35, grime=0.25)
    roof = mat_paint('zis_roof_cover', '#393b31', 0.78, 0.23, grime=0.22)
    glass = mat_flat('zis_window', (0.057, 0.072, 0.075, 1), 0.19)
    B = Builder(root, K)
    r = 0.43
    _wheel_pair(B, M, 1.95, 0.78, r, 0.18, P)
    _wheel_pair(B, M, -1.86, 0.72, r, 0.18, P, dual=True)
    B.hull('hood', [(x, s * y, z) for s in (-1, 1) for x, y, z in
                    ((1.70, 0.50, 0.82), (1.70, 0.49, 1.44), (1.70, 0.40, 1.54),
                     (2.85, 0.39, 0.82), (2.85, 0.38, 1.42), (2.85, 0.31, 1.49))], P, 0.022)
    B.box('radiator_shell', 2.83, 2.94, -0.395, 0.395, 0.79, 1.49, P, 0.045)
    B.box('radiator_core', 2.925, 2.951, -0.341, 0.341, 0.85, 1.414, M['dark'], 0.020)
    for i in range(13):
        y = (i - 6) * 0.050
        B.box('radiator_rib', 2.95, 2.957, y - 0.008, y + 0.008, 0.87, 1.39, M['steel'], 0.002)
    B.box('radiator_badge', 2.941, 2.962, -0.078, 0.078, 1.427, 1.473, M['steel'], 0.004)

    B.box('cab', 0.65, 1.72, -0.88, 0.88, 0.88, 2.10, wood, 0.035)
    B.hull('cab_roof', [(x, y, z) for x in (0.61, 1.76) for y, z in
                        ((-0.912, 2.08), (-0.80, 2.18), (-0.50, 2.215),
                         (0.50, 2.215), (0.80, 2.18), (0.912, 2.08))], roof, 0.035, smooth_angle=35)
    B.box('windscreen_frame', 1.704, 1.752, -0.792, 0.792, 1.57, 2.067, P, 0.018)
    B.box('windscreen', 1.747, 1.758, -0.748, 0.748, 1.616, 2.025, glass, 0.015)
    B.box('rear_window_frame', 0.618, 0.661, -0.40, 0.40, 1.71, 2.006, wood, 0.017)
    B.box('rear_window', 0.605, 0.63, -0.354, 0.354, 1.745, 1.968, glass, 0.014)

    for s in (-1, 1):
        B.box('chassis_rail', -2.95, 2.84, s * 0.31, s * 0.42, 0.59, 0.76, M['dark'], 0.012)
        B.hull('front_fender', [(x, s * y, z + dz) for y in (0.46, 1.08) for x, z in
                               ((1.39, 0.76), (1.64, 1.02), (2.49, 1.02), (2.85, 0.77))
                               for dz in (-0.037, 0)], P, 0.007)
        B.box('wood_step', 0.62, 1.42, s * 0.75, s * 1.08, 0.707, 0.759, wood, 0.009)
        B.box('door_reveal', 0.78, 1.56, s * 0.874, s * 0.905, 0.929, 2.044, M['dark'], 0.015)
        B.box('door_top', 0.80, 1.54, s * 0.892, s * 0.917, 1.54, 2.022, wood, 0.017)
        B.box('door_window', 0.849, 1.481, s * 0.911, s * 0.923, 1.606, 1.976, glass, 0.013)
        for i in range(7):
            x = 0.805 + i * 0.105
            B.box('door_board', x, x + 0.10, s * 0.892, s * 0.918, 0.95, 1.547, wood, 0.004)
        B.tube('door_handle', (0.898, s * 0.928, 1.494), (1.027, s * 0.928, 1.494), 0.014, 0.012, M['steel'], 8)
        for i in range(5):
            x = 1.91 + i * 0.087
            y = s * (0.485 - (x - 1.70) * 0.096)
            B.box('hood_louvre', x, x + 0.023, y - 0.012, y + 0.007, 1.12, 1.395, M['dark'], 0.005)
        for x in (-2.90, -1.88, -0.83, 0.40):
            B.box('cargo_stake', x - 0.048, x + 0.048, s * 1.084, s * 1.142, 0.99, 1.595, wood, 0.007)
        B.box('rear_mudflap', -2.53, -2.48, s * 0.56, s * 1.035, 0.38, 1.04, M['rubber'], 0.009)
    headlight(B, M, 2.69, -0.65, 1.13, 0.103)
    _cargo(B, M, -3.04, 0.55, 1.11, 1.05, 0.55, wood)
    for y in (-0.74, 0.74):
        B.box('tailgate_strap', -3.065, -3.028, y - 0.036, y + 0.036, 1.035, 1.59, P, 0.005)
    for i, (x, y) in enumerate(((-2.5, -0.5), (-2.5, 0.2), (-1.9, -0.3), (-1.3, 0.4))):
        B.box('crate%d' % i, x, x + 0.5, y, y + 0.55, 1.05, 1.32, M['wood'], 0.01)


# ===================================================================== ОРУДИЯ
def _gun_wheels(B, M, P, y, r, w, spokes=False):
    for s in (-1, 1):
        B.roadwheel('gw%d' % s, 0, s * y, r, r, w, M['rubber'], P, s, 0.18 if not spokes else 0.12)
        if spokes:
            for i in range(8):
                a = i / 8 * math.pi
                B.box('sp%d%d' % (s, i), -0.02, 0.02, s * (y + w / 2), s * (y + w / 2 + 0.01), r - r * 0.85, r + r * 0.85, P, 0) if False else None
    B.tube('axle', (0, -y, r), (0, y, r), 0.05, 0.05, M['dark'], 10)


def _trails(B, M, P, axle_z, end_x, spread, w=0.13, h=0.16):
    for s in (-1, 1):
        B.beam('tr%d' % s, (-0.15, s * 0.18, axle_z - 0.12), (end_x, s * spread, 0.05), w, h, P, 0.01)
        B.box('spade%d' % s, end_x - 0.06, end_x + 0.06, s * spread - 0.22, s * spread + 0.22, 0.0, 0.3, P, 0.01)
        B.tube('hdl%d' % s, (end_x + 0.4, s * spread * 0.95, 0.24), (end_x + 0.4, s * (spread * 0.95 + 0.25), 0.3), 0.02, 0.02, M['steel'], 6)


def _pitched(B, P, x0, x1, z0, pitch, r0, r1, mat, name='barrel', segs=18):
    c, s = math.cos(pitch), math.sin(pitch)
    B.tube(name, (x0 * c, 0, z0 + x0 * s), (x1 * c, 0, z0 + x1 * s), r0, r1, mat, segs)
    return (x1 * c, z0 + x1 * s)


def artillery_shield_panel(B, name, x, outline, paint, rake=0.0):
    B.hull(name, [(x + skin - rake * z, y, z)
                  for skin in (-0.009, 0.009) for y, z in outline], paint, 0.003)


def pak40(root, fac):
    # Внешний вид: фото экспоната в Вене и описание Australian War Memorial C239057.
    P = mat_paint('pak40_field_grey', '#686a5e', rough=0.66, dust=0.30, grime=0.20,
                  armor=True, surface=(5.4, 0.13, 0.021))
    M = mats()
    rubber = mat_paint('pak40_solid_tire', '#30302c', rough=0.89, dust=0.23, grime=0.19)
    B = Builder(root, K)
    B.tube('axle', (0, -0.92, 0.38), (0, 0.92, 0.38), 0.062, 0.062, M['dark'], 16)
    B.hull('carriage', [(x, y, z) for y in (-0.24, 0.24)
                       for x, z in ((-0.44, 0.33), (0.26, 0.36), (0.12, 0.63), (-0.27, 0.63))],
           P, 0.025)
    for side in (-1, 1):
        B.roadwheel('pak_wheel', 0, side * 0.92, 0.38, 0.38, 0.19, rubber, P, side)
        B.side_ring('pressed_rim', 0, side * 1.034, 0.38, 0.26, 0.31, M['steel'], side)
        for i in range(6):
            a = i * math.tau / 6
            x, z = 0.17 * math.cos(a), 0.38 + 0.17 * math.sin(a)
            B.tube('hub_bolt', (x, side * 1.026, z), (x, side * 1.046, z), 0.022, 0.018, P, 6)
        B.tube('rounded_trail', (-0.12, side * 0.18, 0.34), (-2.96, side * 0.85, 0.13),
               0.11, 0.079, P, 16, bevel=0.009)
        B.hull('trail_foot', [(x, side * 0.85 + y, z) for y in (-0.18, 0.18)
                             for x, z in ((-3.1, 0.02), (-3.04, 0.23), (-2.86, 0.12), (-2.86, 0.02))],
               P, 0.012)
    B.box('cradle', -0.7, 0.75, -0.13, 0.13, 0.6, 0.78, P, 0.02)
    B.tube('recup', (-0.6, 0, 0.62), (1.0, 0, 0.62), 0.085, 0.085, P, 14)
    B.box('breech', -0.85, -0.45, -0.16, 0.16, 0.66, 0.92, P, 0.02)
    end = barrel(B, P, M, -0.45, 3.45, 0.8, 0.075, 0.055, 'double')
    # Разнесённые листы, уступы у ствола и нижний откидной фартук.
    for side in (-1, 1):
        outline = [(side * y, z) for y, z in
                   ((0.15, 0.43), (1.04, 0.43), (1.04, 0.98), (0.69, 1.17), (0.15, 1.17))]
        for x in (0.26, 0.35):
            artillery_shield_panel(B, 'spaced_shield', x, outline, P, rake=0.24)
        for y, z in ((0.34, 1.07), (0.76, 1.01), (0.92, 0.52)):
            x = 0.36 - 0.24 * z
            B.tube('shield_rivet', (x, side * y, z), (x + 0.028, side * y, z), 0.027, 0.023, P, 8)
    artillery_shield_panel(B, 'lower_apron', 0.37,
                           [(-0.68, 0.15), (0.68, 0.15), (0.75, 0.405), (-0.75, 0.405)], P, rake=0.24)
    artillery_shield_panel(B, 'shield_bridge', 0.35,
                           [(-0.17, 0.43), (0.17, 0.43), (0.17, 0.65), (-0.17, 0.65)], P, rake=0.24)
    B.box('sight', -0.1, 0.1, -0.3, -0.22, 0.95, 1.05, M['dark'], 0)
    B.tube('hw', (-0.3, -0.3, 0.75), (-0.3, -0.36, 0.75), 0.11, 0.11, M['steel'], 12)
    return {'mr': end, 'mz': 0.8}


def usa_artillery_wheels(B, M, P, y, radius, width):
    _gun_wheels(B, M, P, y, radius, width)
    for side in (-1, 1):
        face = y + width / 2
        B.tube('pressed_rim', (0, side * (face - 0.008), radius), (0, side * (face + 0.014), radius),
               radius * 0.73, radius * 0.69, P, 32)
        B.tube('wheel_hub', (0, side * face, radius), (0, side * (face + 0.069), radius),
               radius * 0.27, radius * 0.21, M['cast'], 20, bevel=0.009)
        for i in range(6):
            angle = i * math.tau / 6
            x = radius * 0.35 * math.cos(angle)
            z = radius * (1 + 0.35 * math.sin(angle))
            B.tube('wheel_lug', (x, side * face, z), (x, side * (face + 0.036), z),
                   0.027, 0.023, M['steel'], 6)
        for i in range(24):
            angle = i * math.tau / 24
            x, z = radius * math.cos(angle), radius * (1 + math.sin(angle))
            B.beam('tire_tread', (x - 0.014, side * (y - width * 0.42), z),
                   (x + 0.014, side * (y + width * 0.42), z),
                   0.044, 0.043, M['rubber'], 0.009)


def usa_artillery_trails(B, P, end, spread, width, height):
    for side in (-1, 1):
        stations = ((-0.18, 0.24, height), (-0.72, 0.37, height - 0.015),
                    (end + 0.62, spread - 0.16, height * 0.47), (end, spread, 0.16))
        for start, finish in zip(stations, stations[1:]):
            B.beam('trail', (start[0], side * start[1], start[2]),
                   (finish[0], side * finish[1], finish[2]), width, 0.17, P, 0.018)
        B.hull('trail_foot', [(x, side * spread + y, z) for y in (-width, width) for x, z in
                              ((end - 0.16, 0.02), (end + 0.23, 0.02),
                               (end + 0.10, 0.22), (end - 0.09, 0.23))], P, 0.013)
        B.tube('trail_grip', (end + 0.04, side * spread, 0.22),
               (end + 0.32, side * (spread - 0.07), 0.27), 0.023, 0.023, P, 10)


def m1_57(root, fac):
    # Щит и колёса по фото музейного M1: https://www.toadmanstankpictures.com/57.htm
    M = usa_tank_mats()
    P = M['paint']
    B = Builder(root, K)
    usa_artillery_wheels(B, M, P, 0.82, 0.38, 0.20)
    usa_artillery_trails(B, P, -2.7, 0.75, 0.14, 0.34)
    B.box('cradle', -0.66, 0.80, -0.13, 0.13, 0.61, 0.78, M['cast'], 0.030)
    B.box('rear_housing', -0.77, -0.42, -0.15, 0.15, 0.69, 0.93, M['cast'], 0.026)
    end = barrel(B, P, M, -0.4, 2.82, 0.82, 0.06, 0.042, None)
    # Небольшие секции образуют вырез у ствола и волнистую верхнюю кромку.
    shield_panels = (
        ((0.16, 0.44), (0.52, 0.44), (0.52, 1.19), (0.39, 1.20), (0.25, 1.26), (0.16, 1.25)),
        ((0.52, 0.44), (0.72, 0.48), (0.72, 1.27), (0.60, 1.27), (0.52, 1.19)),
        ((0.72, 0.57), (0.85, 0.65), (0.98, 0.65), (0.98, 1.20), (0.86, 1.23), (0.72, 1.27)),
    )
    for side in (-1, 1):
        for panel in shield_panels:
            B.hull('shield_panel', [(0.36 - 0.16 * (z - 0.70) - max(0, y - 0.72) * 0.59 + dx,
                                     side * y, z)
                                    for y, z in panel for dx in (0, 0.025)], P, 0.006)
        B.beam('shield_stay', (-0.35, side * 0.32, 0.51), (0.25, side * 0.54, 1.08),
               0.042, 0.045, P, 0.007)
        for y, z in ((0.35, 1.12), (0.50, 0.95), (0.61, 0.72), (0.74, 0.97)):
            x = 0.38 - 0.16 * (z - 0.70) - max(0, y - 0.72) * 0.59
            B.tube('shield_rivet', (x, side * y, z), (x + 0.025, side * y, z),
                   0.020, 0.017, P, 8)
    B.box('shield_bridge', 0.27, 0.30, -0.17, 0.17, 1.01, 1.24, P, 0.006)
    B.hull('lower_apron', [(x, y, z) for y in (-0.59, 0.59) for x, z in
                          ((0.38, 0.46), (0.47, 0.16), (0.50, 0.16), (0.41, 0.46))], P, 0.007)
    return {'mr': end, 'mz': 0.82}


def soviet_gun_materials():
    shield, cast = soviet_armor_materials()
    carriage = mat_paint('soviet_gun_carriage', '#464e36', 0.68, 0.33, grime=0.25,
                          armor=True, surface=(4.8, 0.16, 0.028))
    M = mats()
    M['rubber'] = soviet_wheel_rubber()
    return carriage, shield, cast, M


def zis3(root, fac):
    P, shield, cast, M = soviet_gun_materials()
    B = Builder(root, K)
    _gun_wheels(B, M, P, 0.72, 0.42, 0.17)
    for s in (-1, 1):   # трубчатые станины
        B.tube('tr%d' % s, (-0.2, s * 0.15, 0.32), (-3.0, s * 0.78, 0.08), 0.07, 0.06, P, 12)
        B.hull('spade%d' % s, [(x, s * 0.78 + y, z) for y in (-0.20, 0.20)
               for x, z in ((-3.18, 0.03), (-2.96, 0.03), (-2.84, 0.21), (-3.10, 0.19))],
               P, 0.012)
        B.tube('trail_grip%d' % s, (-2.97, s * 0.78, 0.15), (-2.97, s * 0.78, 0.30), 0.025, 0.025, P, 10)
        B.tube('trail_grip_top%d' % s, (-2.97, s * 0.78, 0.30), (-2.79, s * 0.78, 0.30), 0.025, 0.025, P, 10)
        face = s * (0.72 + 0.093)
        B.tube('hub_cap%d' % s, (0, face, 0.42), (0, face + s * 0.035, 0.42), 0.088, 0.082, cast, 16)
    B.box('cradle', -0.65, 0.7, -0.12, 0.12, 0.66, 0.84, P, 0.02)
    B.box('breech', -0.85, -0.45, -0.15, 0.15, 0.72, 0.98, P, 0.02)
    end = barrel(B, P, M, -0.45, 3.0, 0.88, 0.07, 0.055, 'slotted')
    for s in (-1, 1):
        B.hull('shield%d' % s, [(0.48 - 0.23 * (z - 0.52) + dx, s * y, z)
               for y, z in ((0.14, 0.53), (0.67, 0.53), (0.81, 0.66),
                            (0.81, 1.20), (0.70, 1.31), (0.35, 1.40), (0.14, 1.40))
               for dx in (0, 0.031)], shield, 0.006)
        B.beam('shield_brace%d' % s, (-0.38, s * 0.29, 0.49), (0.29, s * 0.62, 1.16),
               0.053, 0.055, P, 0.008)
    B.hull('apron', [(x, y, z) for y in (-0.62, 0.62) for (x, z) in
                    ((0.49, 0.49), (0.52, 0.24), (0.55, 0.24), (0.52, 0.49))], shield, 0.006)
    return {'mr': end, 'mz': 0.88}


def lefh18(root, fac):
    # Спицованные колёса и профиль щита по экспонату Музея Войска Польского.
    P = mat_paint('lefh18_camo', '#978765', rough=0.65, dust=0.28, grime=0.20,
                  camo=[('#596048', 0.23, 0.54), ('#75523f', 0.20, 0.58)],
                  armor=True, surface=(5.4, 0.13, 0.021), camo_feather=0.035)
    M = mats()
    hoop = mat_paint('lefh18_wheel_hoop', '#494840', rough=0.69, dust=0.26, metal=0.36, grime=0.22)
    B = Builder(root, K)
    axle_z = 0.65
    B.tube('axle', (0, -0.94, axle_z), (0, 0.94, axle_z), 0.078, 0.078, M['dark'], 16)
    B.hull('carriage', [(x, y, z) for y in (-0.27, 0.27)
                       for x, z in ((-0.55, 0.55), (0.29, 0.57), (0.19, 1.01), (-0.35, 0.99))],
           P, 0.037)
    for side in (-1, 1):
        y = side * 0.92
        # Обод с открытыми просветами, которые остаются видны в игровом ракурсе.
        for name, inner, outer, half_width, material in (
            ('wheel_tire', 0.615, 0.65, 0.079, hoop),
            ('wheel_rim', 0.523, 0.625, 0.064, P),
        ):
            band = B.side_ring(name, 0, y + side * half_width, axle_z, inner, outer, material, side)
            solid = band.modifiers.new('rim_width', 'SOLIDIFY')
            solid.thickness = 2 * half_width * K
        for i in range(10):
            a = (i + 0.5) * math.tau / 10
            points = [(r * math.cos(a + delta), y + dy, axle_z + r * math.sin(a + delta))
                      for r, width in ((0.14, 0.28), (0.55, 0.054))
                      for delta in (-width, width) for dy in (-0.045, 0.045)]
            B.hull('wheel_spoke', points, P, 0.006)
        B.tube('wheel_hub', (0, y - side * 0.09, axle_z), (0, y + side * 0.11, axle_z),
               0.19, 0.155, P, 24, bevel=0.01)
        B.tube('hub_cap', (0, y + side * 0.10, axle_z), (0, y + side * 0.15, axle_z),
               0.09, 0.074, hoop, 16, bevel=0.007)
    _trails(B, M, P, 0.65, -3.65, 0.95, 0.18, 0.22)
    pitch = math.radians(8)
    z0 = 1.2
    B.box('cradle', -0.6, 0.8, -0.16, 0.16, 0.95, 1.12, P, 0.02)
    _pitched(B, P, -0.75, -0.35, z0, pitch, 0.2, 0.2, P, 'breech', 12)
    _pitched(B, P, -0.4, 1.4, z0 + 0.25, pitch, 0.08, 0.08, P, 'recup', 12)
    ex, ez = _pitched(B, P, -0.35, 2.6, z0, pitch, 0.1, 0.085, P)
    for side in (-1, 1):
        outline = [(side * y, z) for y, z in
                   ((0.17, 0.76), (0.85, 0.76), (0.97, 0.88), (0.97, 1.47),
                    (0.74, 1.66), (0.36, 1.84), (0.17, 1.84))]
        artillery_shield_panel(B, 'shield_wing', 0.52, outline, P, rake=0.08)
        for z in (0.92, 1.5):
            x = 0.52 - 0.08 * z
            B.tube('shield_hinge', (x, side * 0.65, z), (x, side * 0.65, z + 0.082),
                   0.043, 0.043, P, 12)
        for y, z in ((0.38, 1.68), (0.78, 1.43), (0.78, 0.9)):
            x = 0.53 - 0.08 * z
            B.tube('shield_rivet', (x, side * y, z), (x + 0.026, side * y, z), 0.025, 0.02, P, 8)
    artillery_shield_panel(B, 'shield_bridge', 0.52,
                           [(-0.19, 0.76), (0.19, 0.76), (0.19, 1.07), (-0.19, 1.07)], P, rake=0.08)
    return {'mr': ex, 'mz': ez}


def m2a1(root, fac):
    # Внешний вид M2A1 на лафете с раздельными панелями щита:
    # https://447bg.org/artillery/m2-105mm/
    M = usa_tank_mats()
    P = M['paint']
    B = Builder(root, K)
    usa_artillery_wheels(B, M, P, 0.95, 0.45, 0.24)
    usa_artillery_trails(B, P, -3.5, 1.0, 0.23, 0.45)
    pitch = math.radians(8)
    z0 = 1.1
    B.hull('carriage_casting', [(x, y, z) for y in (-0.26, 0.26) for x, z in
                              ((-0.64, 0.40), (0.50, 0.44), (0.52, 0.85),
                               (0.18, 0.94), (-0.43, 0.87))], M['cast'], 0.041)
    B.box('cradle', -0.58, 0.78, -0.18, 0.18, 0.83, 1.03, P, 0.028)
    _pitched(B, P, -0.8, -0.4, z0, pitch, 0.19, 0.17, M['cast'], 'rear_housing', 16)
    _pitched(B, P, -0.36, 1.14, z0 + 0.23, pitch, 0.102, 0.086, P, 'upper_contour', 18)
    ex, ez = _pitched(B, P, -0.4, 1.95, z0, pitch, 0.09, 0.08, P)
    for side in (-1, 1):
        B.hull('side_shield', [(0.23 - 0.05 * (z - 0.5) + dx, side * y, z)
                              for y, z in ((0.43, 0.48), (0.78, 0.48), (0.92, 0.71),
                                           (0.92, 1.31), (0.40, 1.31), (0.40, 0.84))
                              for dx in (0, 0.032)], P, 0.007)
        B.hull('folded_top_shield', [(x + dx, side * y, z) for x, y, z in
                                    ((0.20, 0.40, 1.30), (0.20, 0.92, 1.30),
                                     (0.04, 0.87, 1.53), (0.04, 0.41, 1.53))
                                    for dx in (0, 0.032)], P, 0.008)
        B.hull('inner_shield', [(0.45 + dx, side * y, z) for y, z in
                                ((0.17, 0.58), (0.33, 0.60), (0.37, 1.28), (0.22, 1.31))
                                for dx in (0, 0.028)], P, 0.007)
        B.hull('lower_shield', [(x + dx, side * y, z) for x, y, z in
                                ((0.30, 0.09, 0.48), (0.31, 0.74, 0.48),
                                 (0.46, 0.72, 0.17), (0.46, 0.09, 0.17))
                                for dx in (0, 0.026)], P, 0.007)
        B.beam('shield_stay', (-0.47, side * 0.28, 0.51), (0.20, side * 0.76, 1.25),
               0.059, 0.049, P, 0.011)
        for y in (0.47, 0.78):
            B.tube('shield_hinge', (0.22, side * (y - 0.043), 1.31),
                   (0.22, side * (y + 0.043), 1.31), 0.026, 0.026, M['cast'], 12)
    return {'mr': ex, 'mz': ez}


def m30(root, fac):
    P, shield, cast, M = soviet_gun_materials()
    B = Builder(root, K)
    _gun_wheels(B, M, P, 0.91, 0.56, 0.22)
    for s in (-1, 1):
        B.tube('pressed_disc', (0, s * 1.01, 0.56), (0, s * 1.029, 0.56), 0.377, 0.352, P, 32)
        B.tube('hub_cap', (0, s * 1.027, 0.56), (0, s * 1.085, 0.56), 0.111, 0.083, cast, 20)
        for i in range(12):
            a = math.tau * i / 12
            x, z = 0.26 * math.cos(a), 0.56 + 0.26 * math.sin(a)
            B.tube('disc_bolt', (x, s * 1.027, z), (x, s * 1.049, z), 0.021, 0.017, P, 6)
        B.beam('trail', (-0.14, s * 0.20, 0.43), (-3.35, s * 1.13, 0.13),
               0.22, 0.26, P, 0.012)
        B.hull('trail_foot', [(x, s * 1.13 + y, z) for y in (-0.19, 0.19) for x, z in
                             ((-3.54, 0.025), (-3.30, 0.025), (-3.17, 0.22), (-3.43, 0.23))],
               P, 0.012)
        B.tube('trail_handle', (-3.32, s * 1.13, 0.19), (-3.15, s * 1.13, 0.40), 0.024, 0.024, P, 12)
    pitch = math.radians(10)
    z0 = 1.2
    _pitched(B, P, -0.9, 1.3, z0 - 0.26, pitch, 0.14, 0.14, P, 'cradle', 14)
    _pitched(B, P, -0.8, -0.35, z0, pitch, 0.2, 0.2, P, 'breech', 12)
    ex, ez = _pitched(B, P, -0.35, 2.45, z0, pitch, 0.105, 0.09, P)
    for s in (-1, 1):
        # Верхний щит откинут назад, нижние секции закрывают центр лафета.
        B.hull('shield_wing', [(0.48 - (z - 0.73) * 0.63 + dx, s * y, z)
               for y, z in ((0.23, 0.72), (0.61, 0.72), (0.86, 0.96), (1.01, 1.54),
                            (0.95, 1.68), (0.79, 1.76), (0.27, 1.77))
               for dx in (0, 0.030)], shield, 0.009)
        B.hull('shield_apron', [(x, s * y, z) for y in (0.23, 0.59) for x, z in
                               ((0.45, 0.80), (0.55, 0.42), (0.58, 0.42), (0.48, 0.80))], shield, 0.007)
        B.tube('shield_rib', (0.29, s * 0.56, 1.04), (-0.14, s * 0.56, 1.73), 0.029, 0.022, P, 8)
    return {'mr': ex, 'mz': ez}


# ===================================================================== НАВЕСНОЕ И МЕЛКИЕ ДЕТАЛИ
# Всё, что делает машину «настоящей», а не игрушечной: брезент, ящики, канистры, шанцевый
# инструмент, запасные траки, болты, перископы, рымы, антенны. Координаты — в метрах.

def kit_bolts(B, mat, x0, x1, y, z, n, side, r=0.028):
    """Ряд болтов на вертикальном листе (выступают наружу по y)."""
    for i in range(n):
        x = x0 + (x1 - x0) * i / max(1, n - 1)
        B.tube('blt', (x, y, z), (x, y + side * 0.03, z), r, r * 0.8, mat, 6)


def kit_bolts_top(B, mat, pts, z, r=0.028):
    for (x, y) in pts:
        B.tube('bltt', (x, y, z), (x, y, z + 0.03), r, r * 0.8, mat, 6)


def kit_bolt_frame(B, mat, x0, x1, y0, y1, z, step=0.22):
    """Болты по периметру съёмного листа на крыше."""
    pts = []
    nx, ny = max(2, int((x1 - x0) / step) + 1), max(2, int((y1 - y0) / step) + 1)
    for i in range(nx):
        x = x0 + (x1 - x0) * i / (nx - 1); pts += [(x, y0), (x, y1)]
    for j in range(1, ny - 1):
        y = y0 + (y1 - y0) * j / (ny - 1); pts += [(x0, y), (x1, y)]
    kit_bolts_top(B, mat, pts, z, 0.024)


def kit_links_side(B, M, x0, y, z0, n, side, h=0.42, pitch=0.2):
    """Запасные траки, повешенные вертикально на борт."""
    for i in range(n):
        x = x0 + i * pitch
        B.box('lk', x, x + pitch * 0.86, y, y + side * 0.045, z0, z0 + h, M['link'], 0.004)
        B.box('lkg', x + pitch * 0.3, x + pitch * 0.56, y + side * 0.04, y + side * 0.09, z0 + h * 0.35, z0 + h * 0.65, M['link'], 0.004)


def kit_links_flat(B, M, x0, y0, y1, z, n, pitch=0.2):
    """Траки, уложенные плашмя (на крыле, на корме)."""
    for i in range(n):
        x = x0 + i * pitch
        B.box('lkf', x, x + pitch * 0.86, y0, y1, z, z + 0.045, M['link'], 0.004)
        B.box('lkfg', x + pitch * 0.3, x + pitch * 0.56, (y0 + y1) / 2 - 0.04, (y0 + y1) / 2 + 0.04, z + 0.04, z + 0.1, M['link'], 0.004)


def kit_tarp(B, M, cv, x, y0, y1, z, r=0.15):
    """Скатанный брезент поперёк корпуса с ремнями."""
    B.tube('tarp', (x, y0, z + r), (x, y1, z + r), r, r * 0.95, cv, 14)
    for t in (0.22, 0.78):
        y = y0 + (y1 - y0) * t
        B.tube('tstr', (x, y - 0.025, z + r), (x, y + 0.025, z + r), r * 1.06, r * 1.06, M['strap'], 14)


def kit_tarp_x(B, M, cv, x0, x1, y, z, r=0.13):
    """Скатанный брезент вдоль борта."""
    B.tube('tarpx', (x0, y, z + r), (x1, y, z + r), r, r * 0.95, cv, 14)
    for t in (0.2, 0.8):
        x = x0 + (x1 - x0) * t
        B.tube('tstrx', (x - 0.025, y, z + r), (x + 0.025, y, z + r), r * 1.06, r * 1.06, M['strap'], 14)


def kit_jerrycan(B, mat, M, x, y, z, along_x=True):
    w, d, h = (0.35, 0.165, 0.47) if along_x else (0.165, 0.35, 0.47)
    B.box('jc', x - w / 2, x + w / 2, y - d / 2, y + d / 2, z, z + h, mat, 0.02)
    B.box('jch', x - 0.04, x + 0.04, y - 0.05, y + 0.05, z + h, z + h + 0.05, M['steel'], 0.004)


def kit_box(B, P, M, x0, x1, y0, y1, z0, z1):
    """Ящик ЗИП с крышкой и замками."""
    B.box('zip', x0, x1, y0, y1, z0, z1, P, 0.015)
    B.box('zipl', x0 - 0.01, x1 + 0.01, y0 - 0.01, y1 + 0.01, z1 - 0.05, z1 - 0.035, M['dark'], 0)
    yc = y0 if abs(y0) > abs(y1) else y1
    for t in (0.25, 0.75):
        x = x0 + (x1 - x0) * t
        B.box('zipk', x - 0.03, x + 0.03, yc - 0.015, yc + 0.015, z1 - 0.12, z1 - 0.05, M['steel'], 0)


def kit_tools(B, M, x0, y, z, side=1):
    """Шанцевый инструмент плашмя: лопата, лом, топор, кувалда."""
    W, S = M['wood'], M['steel']
    dy = side * 0.09
    B.beam('shv', (x0, y, z), (x0 + 0.85, y, z), 0.045, 0.04, W, 0.005)
    B.box('shvb', x0 + 0.85, x0 + 1.12, y - 0.1, y + 0.1, z, z + 0.025, S, 0.005)
    B.tube('crow', (x0 - 0.1, y + dy, z + 0.025), (x0 + 1.15, y + dy, z + 0.025), 0.022, 0.022, S, 6)
    B.beam('axe', (x0 + 0.1, y + 2 * dy, z), (x0 + 0.75, y + 2 * dy, z), 0.045, 0.04, W, 0.005)
    B.box('axeh', x0 + 0.66, x0 + 0.78, y + 2 * dy - 0.03, y + 2 * dy + 0.1 * side, z, z + 0.04, S, 0.004)
    for x in (x0 + 0.15, x0 + 0.95):   # скобы крепления
        B.box('clip', x - 0.02, x + 0.02, y - 0.06, y + 2.3 * dy, z + 0.04, z + 0.06, S, 0)


def kit_periscope(B, P, M, x, y, z, a=0.0):
    B.box('per', x - 0.07, x + 0.07, y - 0.09, y + 0.09, z, z + 0.1, P, 0.01)
    B.box('perg', x + 0.06, x + 0.075, y - 0.07, y + 0.07, z + 0.03, z + 0.08, M['glass'], 0)


def kit_hooks(B, M, pts, z):
    """Рымы (подъёмные проушины) на башне/корпусе."""
    for (x, y) in pts:
        B.tube('hk', (x - 0.06, y, z + 0.06), (x + 0.06, y, z + 0.06), 0.045, 0.045, M['steel'], 8)
        B.box('hkb', x - 0.05, x + 0.05, y - 0.02, y + 0.02, z, z + 0.05, M['steel'], 0)


def kit_antenna(B, M, x, y, z, h=2.0):
    B.tube('antb', (x, y, z), (x, y, z + 0.12), 0.05, 0.04, M['dark'], 8)
    B.tube('ant', (x, y, z + 0.12), (x, y, z + h), 0.016, 0.01, M['dark'], 6)


def kit_log(B, M, x0, x1, y, z, r=0.12):
    B.tube('logx', (x0, y, z + r), (x1, y, z + r), r, r * 0.9, M['wood'], 10)


def kit_cable_loops(B, M, x0, x1, y, z):
    """Буксирный трос с петлями на концах вдоль борта."""
    B.tube('cbl', (x0, y, z), (x1, y, z), 0.03, 0.03, M['steel'], 6)
    for x in (x0, x1):
        B.tube('cbll', (x - 0.12, y, z), (x + 0.12, y, z), 0.06, 0.06, M['steel'], 8)


def kit_weld(B, P, p0, p1):
    B.tube('weld', p0, p1, 0.016, 0.016, P, 6)


# ---------- по машинам
def deck_louvres(B, P, x0, x1, y0, y1, top, count):
    pitch = (x1 - x0) / count
    for i in range(count):
        x = x0 + (i + 0.2) * pitch
        B.box('louvre', x, x + pitch * 0.48, y0, y1, top - 0.012, top + 0.022, P, 0.005)


def det_tiger(B, T, P, M, fac):
    cv = M['canvas_' + fac]
    for s in (-1, 1):
        y0, y1 = sorted((s * 0.23, s * 0.77))
        deck_louvres(B, P, -1.92, -1.23, y0, y1, 1.90, 6)
        kit_periscope(B, P, M, 2.2, s * 0.75, 1.86)
        kit_tools(B, M, -1.0, s * 1.68, 1.16, s)               # на крыльях
        kit_bolts(B, P, -2.9, 2.3, s * 1.6, 1.8, 18, s)          # крыша на болтах по кромке
    kit_bolt_frame(B, P, -2.0, -1.15, -0.85, 0.85, 1.86)
    kit_tarp(B, M, cv, -2.9, -1.1, 1.1, 1.86, 0.16)
    kit_box(B, P, M, -3.3, -3.15, -1.2, -0.4, 0.8, 1.15)       # ящик на корме
    B.tube('jack', (-3.22, 0.3, 0.75), (-3.22, 0.3, 1.1), 0.09, 0.09, M['steel'], 10)
    kit_antenna(B, M, -2.6, 1.2, 1.86, 2.0)
    kit_hooks(T, M, [(0.6, 0.75), (0.6, -0.75), (-1.0, 0.0)], 2.68)
    kit_bolts_top(T, P, [(0.75, y) for y in (-0.6, -0.3, 0.3, 0.6)], 2.68)


def det_pz4(B, T, P, M, fac):
    cv = M['canvas_' + fac]
    deck_louvres(B, P, -2.57, -1.43, -0.75, 0.75, 1.75, 9)
    for s in (-1, 1):
        kit_bolts(B, M['steel'], -2.33, 2.08, s * 1.647, 1.48, 10, s, r=0.036)
        kit_periscope(B, P, M, 2.15, s * 0.6, 1.72)
    kit_tarp(B, M, cv, -2.75, -1.0, 1.0, 1.72, 0.15)
    kit_jerrycan(B, M['can_ger'], M, -2.2, 0.75, 1.72); kit_jerrycan(B, M['can_ger'], M, -2.2, 0.55, 1.72)
    kit_box(B, P, M, -2.9, -2.4, 1.02, 1.4, 1.07, 1.35)
    kit_tools(B, M, 0.4, -1.2, 1.07, -1)
    kit_bolt_frame(B, P, -2.6, -1.4, -0.8, 0.8, 1.72)
    for i in range(2):   # запасные катки на корме
        B.tube('srw%d' % i, (-3.0, -0.45 + i * 0.6, 1.3), (-3.08, -0.45 + i * 0.6, 1.3), 0.235, 0.235, M['rubber'], 18)
        B.tube('srwd%d' % i, (-3.07, -0.45 + i * 0.6, 1.3), (-3.1, -0.45 + i * 0.6, 1.3), 0.2, 0.2, P, 18)
    kit_antenna(B, M, -2.4, 1.2, 1.72, 2.0)
    kit_hooks(T, M, [(0.4, 0.8), (0.4, -0.8)], 2.4)


def det_luchs(B, T, P, M, fac):
    cv = M['canvas_' + fac]
    deck_louvres(B, P, -2.07, -1.23, -0.66, 0.66, 1.55, 7)
    B.box('visor_slot', 1.82, 1.835, -0.65, -0.4, 1.312, 1.345, M['dark'], 0)
    kit_tarp(B, M, cv, -2.15, -0.9, 0.9, 1.52, 0.13)
    kit_jerrycan(B, M['can_ger'], M, -1.6, 0.95, 1.52); kit_jerrycan(B, M['can_ger'], M, -1.6, -0.95, 1.52)
    kit_tools(B, M, -0.9, -1.02, 1.53, -1)
    kit_periscope(B, P, M, 1.5, -0.5, 1.55)
    for y in (-0.36, 0.36):
        kit_periscope(T, P, M, 0.25, y, 2.12)
    kit_antenna(B, M, -1.9, 1.0, 1.52, 1.6)
    kit_bolts(B, P, -2.2, 1.6, 1.22, 1.45, 14, 1); kit_bolts(B, P, -2.2, 1.6, -1.22, 1.45, 14, -1)


def det_sherman(B, T, P, M, fac):
    cv = M['canvas_' + fac]
    for i in range(10):
        x = -2.43 + i * (1.10 / 9)
        z = 2.03 + (x + 0.75) * (0.31 / 1.95)
        B.box('deck_louvre', x - 0.018, x + 0.018, -0.89, 0.89, z, z + 0.021, P, 0.006)
    for s in (-1, 1):
        kit_links_side(B, M, 0.45, s * 1.31, 1.2, 4, s)
        kit_jerrycan(B, M['can_usa'], M, -2.95, s * 0.75, 0.98, False)
        kit_tools(B, M, -1.3, s * 1.12, 1.91, s)
        kit_bolts(B, P, 2.5, 2.5, s * 1.0, 0.75, 1, s)
    kit_bolts_top(B, P, [(2.45, y) for y in (-0.9, -0.6, -0.3, 0.0, 0.3, 0.6, 0.9)], 1.17)   # фланец картера
    kit_tarp(B, M, cv, -2.2, -1.0, 1.0, 1.76, 0.12)
    kit_hooks(B, M, [(1.7, 1.15), (1.7, -1.15)], 2.0)
    kit_hooks(B, M, [(-2.5, 1.15), (-2.5, -1.15)], 1.72)
    kit_hooks(T, M, [(0.3, 0.7), (0.3, -0.7), (-0.9, 0.6)], 2.72)
    kit_periscope(T, P, M, 0.2, -0.40, 2.84)
    kit_antenna(T, M, -1.05, -0.45, 2.55, 2.1)


def det_stuart(B, T, P, M, fac):
    cv = M['canvas_' + fac]
    deck_louvres(B, P, -2.07, -1.13, -0.65, 0.65, 1.63, 8)
    kit_tarp(B, M, cv, -2.15, -0.8, 0.8, 1.6, 0.13)
    kit_jerrycan(B, M['can_usa'], M, -2.42, 0.5, 0.92, False); kit_jerrycan(B, M['can_usa'], M, -2.42, -0.5, 0.92, False)
    kit_tools(B, M, -0.9, 0.78, 1.6, 1)
    for s in (-1, 1):
        kit_bolts(B, P, -2.2, 1.0, s * 1.1, 1.0, 12, s)
        kit_periscope(B, P, M, 0.96, s * 0.4, 1.645)
    kit_antenna(B, M, -1.9, 0.75, 1.6, 1.8)
    kit_hooks(T, M, [(0.2, 0.55), (0.2, -0.55)], 2.18)


def det_pershing(B, T, P, M, fac):
    for x0, x1 in ((-2.89, -2.23), (-2.15, -1.35)):
        for y0, y1 in ((-1.24, -0.09), (0.09, 1.24)):
            B.box('deck_grille', x0, x1, y0, y1, 1.77, 1.81, M['dark'], 0.010)
            deck_louvres(B, P, x0, x1, y0 + 0.04, y1 - 0.04, 1.81, 10)
            kit_bolt_frame(B, P, x0, x1, y0, y1, 1.81)
    for side in (-1, 1):
        kit_periscope(B, P, M, 1.88, side * 0.68, 1.89)
        B.box('rear_light_base', -3.25, -3.15, side * 1.13, side * 1.30, 1.41, 1.57, P, 0.021)
        B.box('rear_light', -3.26, -3.24, side * 1.17, side * 1.26, 1.46, 1.51, M['red'], 0.010)

    oval = [(math.cos(i * math.tau / 24), math.sin(i * math.tau / 24)) for i in range(24)]
    B.hull('exhaust_cowl', [(x, y * width, 1.46 + z * height)
                            for x, width, height in ((-3.15, 0.29, 0.14), (-3.38, 0.24, 0.10))
                            for y, z in oval], P, 0.018, smooth_angle=45)
    B.hull('exhaust_recess', [(x, y * 0.205, 1.46 + z * 0.075)
                              for x in (-3.391, -3.38) for y, z in oval], M['dark'], 0.006)
    cable = [(-3.23, -1.03, 1.51), (-3.28, -0.87, 1.13), (-3.30, -0.46, 1.04),
             (-3.30, 0.44, 1.04), (-3.28, 0.85, 1.14), (-3.23, 1.03, 1.51)]
    for start, finish in zip(cable, cable[1:]):
        B.tube('rear_tow_cable', start, finish, 0.022, 0.022, M['steel'], 10)

    kit_links_side(T, M, -0.44, -1.07, 2.15, 3, -1, h=0.28, pitch=0.16)
    kit_hooks(T, M, [(0.55, 0.76), (0.55, -0.76), (-1.12, 0.0)], 2.60)
    kit_antenna(T, M, -1.26, -0.36, 2.55, 2.1)


def det_t34(B, T, P, M, fac):
    cv = M['canvas_' + fac]
    deck_louvres(B, P, -2.27, -1.23, -0.71, 0.71, 1.65, 9)
    for s in (-1, 1):
        kit_box(B, P, M, 0.9, 1.6, s * 1.18, s * 1.48, 0.93, 1.25)    # ящики ЗИП на надгусеничных полках
        kit_cable_loops(B, M, -1.9, 0.6, s * 1.42, 1.07)
        kit_weld(B, P, (-2.4, s * 1.0, 1.62), (1.85, s * 1.0, 1.62))
    kit_tarp(B, M, cv, -2.64, -0.7, 0.7, 1.52, 0.12)
    kit_bolt_frame(B, P, -2.3, -1.2, -0.75, 0.75, 1.65)
    kit_bolts_top(B, P, [(-2.6, y) for y in (-0.6, -0.3, 0.0, 0.3, 0.6)], 1.55)
    kit_tools(B, M, -0.2, -1.32, 1.12, -1)
    kit_hooks(T, M, [(0.55, 0.85), (0.55, -0.85), (-1.25, 0.6), (-1.25, -0.6)], 2.42)
    kit_antenna(T, M, 0.55, 0.92, 2.2, 2.0)
    kit_periscope(T, P, M, 0.45, -0.55, 2.42)


def det_is2(B, T, P, cast, M, fac):
    cv = M['canvas_' + fac]
    deck_louvres(B, P, -2.57, -1.38, -0.8, 0.8, 1.65, 10)
    for s in (-1, 1):
        kit_links_flat(B, M, 2.62, s * 1.34, s * 1.6, 1.03, 3) if s > 0 else kit_links_flat(B, M, 2.62, -1.6, -1.34, 1.03, 3)
        kit_bolts(B, P, -2.7, 2.2, s * 1.15, 1.58, 20, s)
        kit_weld(B, P, (-2.7, s * 1.15, 1.62), (2.2, s * 1.15, 1.62))
    kit_tools(B, M, -0.95, -1.36, 1.03, -1)
    kit_box(B, P, M, -0.9, -0.2, 1.3, 1.6, 1.03, 1.28)
    kit_tarp(B, M, cv, -2.85, -0.9, 0.9, 1.62, 0.16)
    kit_bolt_frame(B, P, -2.6, -1.35, -0.85, 0.85, 1.65)
    kit_periscope(B, P, M, 2.1, -0.35, 1.62)
    kit_hooks(T, M, [(0.6, 0.78), (0.6, -0.78), (-1.32, 0.6), (-1.32, -0.6)], 2.41)
    kit_antenna(T, M, 0.45, 1.05, 2.45, 2.0)
    kit_periscope(T, cast, M, 0.49, -0.34, 2.37)


def det_t70(B, T, P, M, fac):
    cv = M['canvas_' + fac]
    deck_louvres(B, P, -1.87, -1.03, -0.56, 0.56, 1.33, 7)
    kit_tarp(B, M, cv, -1.75, -0.75, 0.75, 1.3, 0.12)
    kit_tools(B, M, -1.2, 1.09, 0.85, 1)
    kit_box(B, P, M, 0.6, 1.2, -1.0, -1.18, 0.85, 1.08)
    for s in (-1, 1):
        B.tube('ftk%d' % s, (-2.15, s * 0.75, 0.62), (-2.55, s * 0.75, 0.62), 0.14, 0.14, P, 14)
        kit_bolts(B, P, -1.8, 1.3, s * 1.0, 1.15, 12, s)
    kit_bolt_frame(B, P, -1.9, -1.0, -0.6, 0.6, 1.33)
    kit_hooks(T, M, [(0.18, 0.34), (0.18, -0.34)], 1.85)


DETAILS = {'sherman': det_sherman, 'stuart': det_stuart, 'pershing': det_pershing,
           't34': det_t34}


def with_details(fn):
    det = DETAILS[fn.__name__]
    def f(hr, tr, fac):
        m = fn(hr, tr, fac)
        if fac == 'usa':
            M = usa_tank_mats()
            P = M['paint']
        else:
            P, M = paint(fac), mats()
        det(Builder(hr, K), Builder(tr, K), P, M, fac)
        if fn is t34:
            # Вытягиваем верх силуэта, сохраняя основание и ось ствола.
            shoulder = 2.08 * K
            roof_lift = (2.42 * K - shoulder) * 0.35
            for part in tr.children:
                # Командирская башенка поднимается вместе с крышей, сохраняя свой профиль.
                if part.name.startswith('cup'):
                    part.location.z += roof_lift
                    continue
                for vertex in part.data.vertices:
                    vertex.co.z += max(0, vertex.co.z - shoulder) * 0.35
        return m
    return f


VEHICLES = {
    'ger_light': ('tank', luchs), 'ger_medium': ('tank', pz4), 'ger_heavy': ('tank', tiger),
    'ger_pz2_f': ('tank', pz2_f), 'ger_pz3_l': ('tank', pz3_l), 'ger_pz4_f1': ('tank', pz4_f1),
    'usa_light': ('tank', with_details(stuart)), 'usa_medium': ('tank', with_details(sherman)), 'usa_heavy': ('tank', with_details(pershing)),
    'ussr_light': ('tank', t70), 'ussr_medium': ('tank', with_details(t34)), 'ussr_heavy': ('tank', is2),
    'ussr_t34_1941': ('tank', t34_1941),
    'ussr_kv1': ('tank', kv1), 'ussr_kv2': ('tank', kv2),
    'ussr_ba20': ('tank', ba20),
    'ger_truck': ('obj', opel_blitz), 'usa_truck': ('obj', gmc), 'ussr_truck': ('obj', zis5),
    'usa_transport': ('transport', m3a1_halftrack),
    'ger_halftrack_1941': ('obj', halftrack_251_c), 'ger_halftrack_1943': ('obj', halftrack_251_d),
    'ger_atgun': ('obj', pak40), 'usa_atgun': ('obj', m1_57), 'ussr_atgun': ('obj', zis3),
    'ger_howitzer': ('obj', lefh18), 'usa_howitzer': ('obj', m2a1), 'ussr_howitzer': ('obj', m30),
}
