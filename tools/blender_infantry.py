# Пехота v2: анатомия, снаряжение по армиям, детальное оружие, живые циклы движения.
# Подключается из blender_units.py через exec (использует Builder, mat_paint, mat_flat, lin, ik, INF_COL).
# Координаты как у остальных моделей: x — вперёд, y — вправо (Builder сам переворачивает), z — вверх.

POSES = ['stand', 'aim', 'throw', 'prone'] + ['w%d' % i for i in range(8)] + ['c%d' % i for i in range(4)]


def _rot(v, lean, twist=0.0):
    """наклон корпуса вперёд (вокруг y) и поворот плеч (вокруг z)"""
    c, s = math.cos(lean), math.sin(lean)
    x, y, z = v.x * c + v.z * s, v.y, -v.x * s + v.z * c
    c2, s2 = math.cos(twist), math.sin(twist)
    return Vector((x * c2 - y * s2, x * s2 + y * c2, z))


def usa_inf_material(name, color, roughness, dust, grain, depth, metal=0.0):
    material = mat_paint('usa_inf_' + name, color, roughness, dust, metal, grime=0.19)
    tree = material.node_tree
    shader = tree.nodes['Principled BSDF']
    if not shader.inputs['Normal'].is_linked:
        noise = tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = grain
        noise.inputs['Detail'].default_value = 2.0
        tree.links.new(tree.nodes.get('Texture Coordinate').outputs['Object'], noise.inputs['Vector'])
        bump = tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = 0.30
        bump.inputs['Distance'].default_value = depth
        tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
        tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    return material


def german_inf_material(name, color, roughness, grain, depth, metal=0.0, dust=0.14):
    material = mat_paint('ger_inf_' + name, color, roughness, dust, metal, grime=0.18)
    if depth:
        tree = material.node_tree
        fibers = tree.nodes.new('ShaderNodeTexNoise')
        fibers.inputs['Scale'].default_value = grain
        fibers.inputs['Detail'].default_value = 2.0
        tree.links.new(tree.nodes['Texture Coordinate'].outputs['Object'], fibers.inputs['Vector'])
        bump = tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = 0.28
        bump.inputs['Distance'].default_value = depth
        tree.links.new(fibers.outputs['Fac'], bump.inputs['Height'])
        tree.links.new(bump.outputs['Normal'], tree.nodes['Principled BSDF'].inputs['Normal'])
    return material


def soviet_surface(name, color, roughness, dust, grain, depth, metal=0.0, sheen=0.0, stretch=None):
    material = mat_paint('rkka_' + name, color, roughness, dust, metal, grime=0.20)
    tree = material.node_tree
    shader = tree.nodes['Principled BSDF']
    if shader.inputs['Normal'].is_linked:
        return material
    shader.inputs['Sheen Weight'].default_value = sheen
    vector = tree.nodes['Texture Coordinate'].outputs['Object']
    if stretch:
        grain_axes = tree.nodes.new('ShaderNodeVectorMath')
        grain_axes.operation = 'MULTIPLY'
        grain_axes.inputs[1].default_value = stretch
        tree.links.new(vector, grain_axes.inputs[0])
        vector = grain_axes.outputs['Vector']
    noise = tree.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = grain
    noise.inputs['Detail'].default_value = 2
    tree.links.new(vector, noise.inputs['Vector'])
    bump = tree.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.26
    bump.inputs['Distance'].default_value = depth
    tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
    tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
    return material


def build_soldier(fac, wt, pose, root):
    medic = wt == 'medic'
    if medic:
        wt = 'rifle'
    B = Builder(root)
    uni, helm, gear = INF_COL[fac]
    if wt == 'sniper':
        uni = {'ger': '#4f5a40', 'usa': '#5a5e3c', 'ussr': '#56603a'}[fac]
    m_uni = mat_paint('uni_' + fac + wt, uni, 0.92, 0.38, 0, 0.3)
    m_uni2 = mat_paint('uni2_' + fac + wt, {'ger': '#565a4c', 'usa': '#6a6448', 'ussr': '#6e6a46'}[fac] if wt != 'sniper' else uni, 0.92, 0.45, 0, 0.3)
    m_helm = mat_paint('helm_' + fac, helm, 0.55, 0.15, 0, 0.3)
    m_gear = mat_paint('gear_' + fac, gear, 0.85, 0.15, 0, 0.25)
    m_web = mat_paint('web_' + fac, {'ger': '#2b241c', 'usa': '#7a6e4c', 'ussr': '#4a3a26'}[fac], 0.7, 0.1, 0, 0.2)
    m_skin = mat_flat('skin', lin('#c99a76'), 0.6)
    m_skin2 = mat_flat('skin2', lin('#b08060'), 0.6)
    m_boot = mat_paint('boot', '#2a2018', 0.5, 0.25, 0, 0.3)
    m_legg = mat_paint('legg', '#9c8f68', 0.9, 0.35, 0, 0.25)
    m_wood = mat_paint('gunwood', '#5a3e26', 0.55, 0.05, 0, 0.2)
    m_metal = mat_flat('gunmetal', (0.03, 0.03, 0.032, 1), 0.38, 0.8)
    m_canv = mat_paint('canv_' + fac, {'ger': '#6a6650', 'usa': '#6e6a4c', 'ussr': '#646044'}[fac], 0.9, 0.3, 0, 0.25)
    m_roll = mat_paint('roll', '#5e5a44', 0.95, 0.3, 0, 0.3)
    ger = fac == 'ger'
    if ger:
        # Шерстяной полевой китель 1943 года, Australian War Memorial C104954.
        jacket = '#545b4b' if wt != 'sniper' else '#4c5946'
        m_uni = german_inf_material('wool_jacket', jacket, 0.93, 26, 0.032)
        m_uni2 = german_inf_material('wool_trousers', '#626357', 0.94, 29, 0.031, dust=0.21)
        m_seam = german_inf_material('wool_seam', '#50574a', 0.90, 30, 0.020)
        m_helm = german_inf_material('painted_steel', '#454d46', 0.63, 24, 0.014, metal=0.18)
        m_hardware = german_inf_material('edge_and_hardware', '#464945', 0.62, 16, 0.010, metal=0.28)
        m_canv = german_inf_material('canvas', '#756b51', 0.90, 32, 0.029)
        m_web = german_inf_material('dark_leather', '#40372e', 0.72, 26, 0.021)
        m_boot = german_inf_material('boot_leather', '#38332e', 0.64, 21, 0.027, dust=0.23)
        m_sole = mat_flat('ger_inf_sole', lin('#292622'), 0.88)
        m_wood = german_inf_material('dark_walnut', '#735035', 0.56, 20, 0.014)
        m_metal = german_inf_material('dark_metal', '#363b3d', 0.52, 28, 0.013, metal=0.44, dust=0.05)
        m_skin = mat_flat('ger_inf_skin', lin('#c6a083'), 0.69)
        m_skin2 = mat_flat('ger_inf_skin_warm', lin('#ad8069'), 0.71)
    usa = fac == 'usa'
    if usa:
        # Куртка M1941, шерстяные брюки, брезентовые гамаши и ремни.
        # https://www.armyupress.army.mil/Journals/Military-Review/Online-Exclusive/2021-French-OLE/Part-3-Equipment/
        jacket = '#65694a' if wt == 'sniper' else '#838061'
        m_uni = usa_inf_material('jacket_' + wt, jacket, 0.88, 0.20, 33, 0.022)
        m_uni2 = usa_inf_material('wool', '#605747', 0.94, 0.24, 21, 0.040)
        m_helm = usa_inf_material('helmet', '#4b503b', 0.62, 0.12, 14, 0.035)
        m_web = usa_inf_material('webbing', '#928468', 0.86, 0.18, 30, 0.027)
        m_canv = usa_inf_material('canvas', '#756a4d', 0.91, 0.23, 24, 0.032)
        m_legg = usa_inf_material('leggings', '#a5976c', 0.89, 0.30, 27, 0.026)
        m_boot = usa_inf_material('leather', '#50372b', 0.57, 0.23, 19, 0.028)
        m_wood = usa_inf_material('walnut', '#6a4930', 0.53, 0.03, 12, 0.016)
        m_metal = usa_inf_material('park', '#3b3e3a', 0.49, 0.03, 24, 0.012, metal=0.46)
        m_seam = usa_inf_material('jacket_seams', '#6c6951', 0.90, 0.10, 28, 0.018)
        m_hardware = mat_flat('usa_inf_hardware', lin('#595745'), 0.58, 0.35)
        m_sole = mat_flat('usa_inf_bootsole', lin('#332b26'), 0.88)
    soviet = fac == 'ussr'
    if soviet:
        m_uni = soviet_surface('cotton', '#827851', 0.88, 0.32, 13, 0.031, sheen=0.24)
        m_uni2 = soviet_surface('trousers', '#716a4a', 0.90, 0.40, 13, 0.033, sheen=0.20)
        m_helm = soviet_surface('helmet', '#4b5537', 0.54, 0.12, 8, 0.019, metal=0.10)
        m_web = soviet_surface('leather', '#503a29', 0.69, 0.12, 14, 0.022)
        m_boot = soviet_surface('boots', '#322b24', 0.62, 0.30, 15, 0.028)
        m_canv = soviet_surface('canvas', '#726a4b', 0.94, 0.26, 10, 0.033, sheen=0.20)
        m_roll = soviet_surface('wool', '#6c614c', 0.95, 0.22, 10, 0.037, sheen=0.29)
        m_wood = soviet_surface('stock', '#69482e', 0.53, 0.07, 4, 0.019, stretch=(0.22, 1.8, 1.8))
        m_metal = soviet_surface('gun_steel', '#384041', 0.47, 0.08, 14, 0.012, metal=0.60)
        m_button = mat_flat('rkka_button', lin('#545741'), 0.50, 0.24)
    V = lambda x, y, z: Vector((x, y, z))
    T3 = lambda v: tuple(v)

    def limb(name, a, b, r0, r1, mat, segs=12):
        B.tube(name, T3(a), T3(b), r0, r1, mat, segs)

    def fabric_limb(name, a, b, r0, r1, material):
        axis = (b - a).normalized()
        across = axis.to_track_quat('Z', 'Y') @ V(1, 0, 0)
        around = axis.cross(across)
        bm = bmesh.new()
        rows = []
        for t, bulge in ((0, 0.97), (0.25, 1.05), (0.49, 0.99), (0.69, 1.045),
                         (0.84, 0.96), (1, 1.0)):
            radius = (r0 * (1 - t) + r1 * t) * bulge
            center = a.lerp(b, t)
            row = []
            for i in range(12):
                angle = math.tau * i / 12
                fold = 1 + 0.07 * math.sin(angle * 3 + t * 7)
                point = center + radius * fold * (across * math.cos(angle) +
                                                  around * 0.90 * math.sin(angle))
                row.append(bm.verts.new(B.G(*point)))
            rows.append(row)
        for start, finish in zip(rows, rows[1:]):
            for i in range(12):
                j = (i + 1) % 12
                bm.faces.new((start[i], start[j], finish[j], finish[i]))
        bm.faces.new(tuple(reversed(rows[0])))
        bm.faces.new(tuple(rows[-1]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        B._obj(name, bm, material, smooth_angle=50)

    cloth_limb = fabric_limb if usa else limb

    def ball(name, c, r, mat, sx=1.0, sy=1.0, sz=1.0):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=r,
                                  matrix=Matrix.Translation(B.G(*c)) @ Matrix.Diagonal((sx, sy, sz, 1)))
        B._obj(name, bm, mat, 0, 60)

    def ring(z, ax, ay, n=12, x0=0.0, flat_back=1.0):
        out = []
        for i in range(n):
            a = i / n * 2 * math.pi
            x = math.cos(a) * ax
            if x < 0: x *= flat_back
            out.append(V(x0 + x, math.sin(a) * ay, z))
        return out

    # ------------------------------------------------------------ скелет по позе
    kneel = pose == 'kneel'
    prone = pose == 'prone'
    crawl = pose.startswith('c')
    walk = pose.startswith('w')
    low = prone or crawl
    ph = (int(pose[1]) / 8.0) if walk else ((int(pose[1]) + 0.5) / 4.0 if crawl else 0.0)
    twist = 0.0
    if kneel:
        # Left foot planted, right knee down, back boot balanced on the toe.
        pelvis = V(0, 0, 3.18)
        lean = math.radians(21)
        twist = math.radians(-8)
        legs = [
            (V(0, -0.62, 3.08), V(2.56, -1.02, 2.98), V(2.22, -1.04, 0.43), 0, -1),
            (V(0, 0.62, 3.08), V(0.35, 0.96, 0.50), V(-2.15, 1.02, 1.04), math.radians(80), 1),
        ]
    elif low:
        lean = math.radians(84)
        sway = math.sin(ph * 2 * math.pi) * 0.25 if crawl else 0.0
        pelvis = V(-2.4, sway, 1.0)
        twist = math.sin(ph * 2 * math.pi) * math.radians(6) if crawl else 0.0
    else:
        legs = []
        for side, off in ((-1, 0.0), (1, 0.5)):
            hip = V(0, side * 0.62, 0)
            if walk:
                f = (ph + off) * 2 * math.pi
                a = math.radians(32) * math.sin(f) + math.radians(6)
                swing = max(0.0, math.cos(f))           # нога идёт вперёд по воздуху — колено сгибается сильнее
                bend = math.radians(18) + math.radians(78) * swing ** 1.3
                if math.sin(f) < -0.3: bend = math.radians(10) + math.radians(30) * swing   # толчок назад
                foot_p = (a - bend) * 0.6 + (math.radians(25) if math.sin(f) < -0.5 else 0)
            elif pose == 'aim':
                a = math.radians(16 if side < 0 else -10); bend = math.radians(8); foot_p = 0
            elif pose == 'throw':
                a = math.radians(24 if side < 0 else -18); bend = math.radians(14 if side < 0 else 4); foot_p = 0
            else:
                a = math.radians(3 if side < 0 else -2); bend = math.radians(4 if side < 0 else 9); foot_p = 0
            knee = hip + V(math.sin(a), 0, -math.cos(a)) * 2.65
            ank = knee + V(math.sin(a - bend), 0, -math.cos(a - bend)) * 2.55
            legs.append([hip, knee, ank, foot_p, side])
        # ступня: пятка и носок; самая низкая точка — на земле
        def foot_pts(ank, fp):
            fwd = V(math.cos(fp), 0, -math.sin(fp))
            dn = V(math.sin(fp), 0, math.cos(fp))
            return ank - fwd * 0.45 - dn * 0.42, ank + fwd * 1.0 - dn * 0.4
        lows = []
        for hip, knee, ank, fp, sd in legs:
            h_, t_ = foot_pts(ank, fp); lows += [h_.z, t_.z]
        lift = -min(lows)
        if walk: lift += 0.32 * max(0.0, math.cos(ph * 4 * math.pi))   # фаза полёта бегуна
        for l in legs:
            for j in range(3): l[j] = l[j] + V(0, 0, lift)
        pelvis = V(0, 0, lift + 0.1)
        if walk:
            lean = math.radians(16); twist = math.sin(ph * 2 * math.pi) * math.radians(9)
        elif pose == 'throw':
            lean = math.radians(-14); twist = math.radians(-28)
        elif pose == 'aim':
            lean = math.radians(6); twist = math.radians(-12)
        else:
            lean = math.radians(4)
    T = lambda x, y, z: pelvis + _rot(V(x, y, z), lean, twist)          # точка в системе корпуса
    TP = lambda x, y, z: pelvis + _rot(V(x, y, z), lean * (0.25 if not low else 1.0), twist * 0.3)   # таз

    # ------------------------------------------------------------ туловище
    long_tunic = fac in ('ger', 'ussr')
    B.hull('hips', [TP(*p) for p in ring(0.35, 0.55, 0.86, 10) + ring(-0.55, 0.58, 0.98, 10)], m_uni2, 0.1, 50)
    torso = ring(0.25, 0.6, 0.9, 12) + ring(1.5, 0.66, 1.0, 12, 0.05) + ring(2.6, 0.68, 1.12, 12, 0.08) + ring(3.2, 0.5, 1.05, 12, 0.02)
    B.hull('torso', [T(*p) for p in torso], m_uni, 0.1, 50)
    skirt_z = -1.2 if long_tunic else -0.7
    B.hull('skirt', [T(*p) for p in ring(0.3, 0.64, 0.94, 12) + ring(skirt_z, 0.72, 1.02, 12)], m_uni, 0.05, 50)
    # карманы на груди, воротник
    if usa:
        limb('zipper_placket', T(0.66, 0, 0.73), T(0.69, 0, 2.78), 0.048, 0.048, m_seam, 8)
        for sd in (-1, 1):
            B.hull('collar_point', [T(x + dx, sd * y, z) for x, y, z in
                                    ((0.38, 0.46, 3.35), (0.56, 0.15, 3.32),
                                     (0.65, 0.30, 2.87), (0.58, 0.60, 3.06))
                                    for dx in (0, 0.08)], m_uni, 0.026)
            limb('slanted_pocket_welt', T(0.64, sd * 0.30, 0.68), T(0.60, sd * 0.65, 1.34),
                 0.052, 0.045, m_seam, 8)
    elif ger:
        limb('button_placket', T(0.65, 0, -0.78), T(0.72, 0, 2.96), 0.052, 0.049, m_seam, 8)
        for z, x in ((-0.77, 0.72), (0.95, 0.68), (1.48, 0.71), (2.02, 0.74), (2.55, 0.77)):
            limb('tunic_button', T(x, 0.035, z), T(x + 0.085, 0.035, z),
                 0.066, 0.062, m_hardware, 9)
        for sd in (-1, 1):
            B.hull('folded_collar', [T(x + dx, sd * y, z) for dx in (0, 0.12) for x, y, z in
                                    ((0.29, 0.57, 3.40), (0.48, 0.45, 3.45), (0.66, 0.15, 3.37),
                                     (0.71, 0.28, 2.94), (0.53, 0.58, 3.08))], m_seam, 0.026)
            limb('shoulder_tab', T(0.05, sd * 0.58, 3.26), T(0.06, sd * 0.96, 3.22),
                 0.078, 0.095, m_seam, 8)
            for x, y, z, width, height in ((0.63, 0.50, 2.25, 0.29, 0.34), (0.56, 0.66, -0.62, 0.33, 0.32)):
                B.hull('bellows_pocket', [T(x + dx, sd * (y + dy), z + dz)
                                         for dz in (-height, height) for dy in (-width, width)
                                         for dx in (0, 0.17)], m_uni, 0.065)
                B.hull('pocket_flap', [T(x + dx, sd * (y + dy), z + height + dz)
                                     for dx in (0.12, 0.24) for dy, dz in
                                     ((-width, 0.04), (width, 0.04), (width, -0.17), (-width, -0.17))],
                       m_seam, 0.033)
                limb('pocket_button', T(x + 0.22, sd * y, z + height - 0.15),
                     T(x + 0.28, sd * y, z + height - 0.15), 0.055, 0.05, m_hardware, 8)
    elif soviet:   # гимнастёрка образца 1943 года, стоячий воротник и короткая планка
        B.hull('placket', [T(x, y, z) for x, z in ((0.75, 1.87), (0.77, 2.70), (0.56, 3.22),
                                                  (0.80, 2.68), (0.60, 3.25))
                           for y in (-0.12, 0.12)], m_uni, 0.015)
        for x, z in ((0.795, 2.10), (0.805, 2.48), (0.743, 2.89), (0.496, 3.40)):
            limb('tunic_button', T(x - 0.025, 0, z), T(x + 0.018, 0, z), 0.049, 0.049, m_button, 8)
        for sd in (-1, 1):
            B.hull('shoulder_board', [T(x, sd * y, z) for y, h in ((0.59, 3.27), (1.04, 3.13))
                                      for x in (-0.24, 0.18) for z in (h - 0.055, h)],
                   m_uni2, 0.024)
        collar = (0.43, 0.48)
        B.hull('collar', [T(*p) for p in ring(3.2, 0.5, 0.62, 10) + ring(3.5, *collar, 10)], m_uni, 0.04, 50)
    neck = T(0.05, 0, 3.5)
    if low:
        head = neck + V(0.7, 0, 0.5)
    elif pose == 'throw':
        head = neck + V(0.0, 0, 0.75)
    else:
        head = neck + _rot(V(0.12, 0, 0.72), -lean * 0.6, twist * 0.5)
    limb('neck', neck, head, 0.33, 0.3, m_skin)
    fdir = (head - neck); fdir.z = 0
    fdir = fdir.normalized() if fdir.length > 0.05 else V(1, 0, 0)
    if low: fdir = V(1, 0, 0)
    if usa:
        across_face = V(-fdir.y, fdir.x, 0)
        rings = ((-0.58, 0.43, 0.31, 0.14), (-0.40, 0.52, 0.44, 0.08),
                 (-0.13, 0.62, 0.51, 0.02), (0.11, 0.59, 0.54, 0),
                 (0.34, 0.54, 0.50, -0.04), (0.61, 0.32, 0.33, -0.05))
        angles = [i * math.tau / 18 for i in range(18)]
        B.hull('face', [head + fdir * (offset + depth * math.cos(a)) +
                        across_face * (width * math.sin(a)) + V(0, 0, z)
                        for z, depth, width, offset in rings for a in angles], m_skin, 0.055, 48)
        B.hull('nose', [head + fdir * x + across_face * y + V(0, 0, z) for x, y, z in
                        ((0.60, -0.10, 0.19), (0.60, 0.10, 0.19), (0.73, 0, 0.04),
                         (0.63, -0.11, -0.10), (0.63, 0.11, -0.10), (0.72, 0, -0.11))], m_skin, 0.033)
        for side in (-1, 1):
            ball('ear', head + across_face * side * 0.51 - fdir * 0.09, 0.13, m_skin2, 0.8, 0.66, 1.12)
            limb('eye_shadow', head + fdir * 0.57 + across_face * side * 0.14 + V(0, 0, 0.10),
                 head + fdir * 0.49 + across_face * side * 0.31 + V(0, 0, 0.12),
                 0.024, 0.018, m_skin2, 6)
    elif soviet:
        side_axis = V(-fdir.y, fdir.x, 0)
        jaw = ring(-0.54, 0.31, 0.37, x0=0.11)
        cheeks = ring(-0.25, 0.56, 0.52, x0=0.045)
        temples = ring(0.12, 0.62, 0.58) + ring(0.50, 0.54, 0.52)
        B.hull('head', [head + fdir * p.x + side_axis * p.y + V(0, 0, p.z)
                        for p in jaw + cheeks + temples], m_skin, 0.075, 52)
        ball('nose', head + fdir * 0.63 + V(0, 0, -0.13), 0.11, m_skin, 1, 0.85, 1.17)
        for sd in (-1, 1): ball('ear%d' % sd, head + V(-fdir.y, fdir.x, 0) * 0.58 * sd, 0.12, m_skin2, 0.6, 1, 1)
    else:
        ball('head', head + V(0, 0, 0.05), 0.66, m_skin, 1.02, 0.94, 1.1)
        ball('nose', head + fdir * 0.66 + V(0, 0, -0.02), 0.14, m_skin2)
        for sd in (-1, 1): ball('ear%d' % sd, head + V(-fdir.y, fdir.x, 0) * 0.58 * sd, 0.12, m_skin2, 0.6, 1, 1)

    # каска
    def helmet(kind):
        hc = head + V(0, 0, 0.3)
        fw = fdir
        sideV = V(-fw.y, fw.x, 0)
        def P(x, y, z): return hc + fw * x + sideV * y + V(0, 0, z)
        if kind == 'ger':
            bm = bmesh.new()
            outline = []
            for i in range(24):
                a = i * math.tau / 24
                x, y = math.cos(a), math.sin(a)
                brow = max(0.0, min(1.0, (x - 0.12) / 0.73))
                outline.append((x, y, -0.68 + 0.47 * (brow * brow * (3 - 2 * brow))))
            bands = [
                [bm.verts.new(B.G(*P(x * scale_x - offset, y * scale_y, height + brim * z)))
                 for x, y, z in outline]
                for scale_x, scale_y, offset, height, brim in (
                    (1.09, 0.91, 0.025, 0.0, 1.0), (0.93, 0.81, 0.03, 0.0, 0.57),
                    (0.86, 0.77, 0.06, 0.24, 0.0), (0.70, 0.67, 0.08, 0.52, 0.0),
                    (0.42, 0.43, 0.09, 0.67, 0.0), (0.15, 0.17, 0.10, 0.72, 0.0))
            ]
            for lower, upper in zip(bands, bands[1:]):
                for i in range(24):
                    j = (i + 1) % 24
                    bm.faces.new((lower[i], lower[j], upper[j], upper[i]))
            bm.faces.new(bands[-1])
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            shell = B._obj('stahlhelm_shell', bm, m_helm, smooth_angle=52)
            thickness = shell.modifiers.new('steel_shell', 'SOLIDIFY')
            thickness.thickness = 0.043
            for sd in (-1, 1):
                limb('chin_leather', P(0.10, sd * 0.72, -0.36),
                     P(0.47, sd * 0.33, -0.83), 0.044, 0.040, m_web, 7)
                ball('helmet_rivet', P(-0.15, sd * 0.79, 0.06), 0.06, m_hardware)
        elif kind == 'usa':
            angles = [i * math.tau / 24 for i in range(24)]
            brim = [(math.cos(a), math.sin(a), -0.24 + 0.11 * math.cos(a)) for a in angles]
            pts = [P((0.99 + 0.10 * max(0, x)) * x, 0.86 * y, z) for x, y, z in brim]
            pts += [P(math.cos(a) * r - 0.06, math.sin(a) * r * 0.91, z)
                    for a in angles for r, z in ((0.94, -0.03), (0.88, 0.27), (0.72, 0.53), (0.40, 0.68))]
            B.hull('m1_helmet_shell', pts, m_helm, 0.03, 45)
            B.hull('m1_rim', [P((1.01 + 0.10 * max(0, x)) * x, 0.88 * y, z + dz)
                             for x, y, z in brim for dz in (-0.023, 0.020)], m_hardware, 0.010, 52)
            for sd in (-1, 1):
                limb('chin%d' % sd, P(-0.02, sd * 0.83, -0.21), P(0.25, sd * 0.45, -0.77),
                     0.046, 0.046, m_web, 6)
        else:                  # СШ-40: нижний край глубже на затылке
            pts = []
            for i in range(28):
                a = math.tau * i / 28
                x, y = math.cos(a), math.sin(a)
                edge = -0.30 + 0.12 * x
                for r, z in ((1.02, edge), (0.99, edge + 0.08), (0.91, 0.26), (0.72, 0.52), (0.44, 0.67), (0.15, 0.72)):
                    pts.append(P(r * x, r * y * 0.94, z))
            B.hull('helmet', pts, m_helm, 0.028, 46)
            for sd in (-1, 1):
                for x, y in ((-0.64, 0.70), (0.15, 0.95), (0.74, 0.62)):
                    ball('helmet_rivet', P(x, sd * y, -0.18 + 0.12 * x), 0.044, m_helm)
                limb('chinstrap', P(0.04, sd * 0.83, -0.24), P(0.40, sd * 0.30, -0.73),
                     0.041, 0.041, m_web, 6)
    helmet(fac)

    # ------------------------------------------------------------ ноги
    m_shin = m_uni2 if usa else m_boot

    def us_leggings(knee, ankle, side):
        calf = knee.lerp(ankle, 0.44)
        top_boot = knee.lerp(ankle, 0.83)
        limb('canvas_gaiter', calf, top_boot, 0.502, 0.468, m_legg, 14)
        limb('boot_ankle', top_boot, ankle, 0.43, 0.42, m_boot, 14)
        limb('gaiter_lacing', calf + V(0.39, side * 0.21, 0),
             top_boot + V(0.35, side * 0.22, 0), 0.047, 0.047, m_web, 6)

    if not low:
        for i, (hip, knee, ank, fp, sd) in enumerate(legs):
            hipw = TP(0, sd * 0.6, -0.15)
            cloth_limb('thigh%d' % i, hipw, knee, 0.66, 0.5, m_uni2)
            if fac == 'ussr':   # галифе
                mid = hipw.lerp(knee, 0.45) + V(0, sd * 0.18, 0)
                ball('galife%d' % i, mid, 0.62, m_uni2, 1, 1.05, 1.25)
            ball('knee%d' % i, knee, 0.5, m_uni2)
            top = knee.lerp(ank, 0.08 if fac != 'usa' else 0.12)
            cloth_limb('shin%d' % i, top, ank, 0.5, 0.42, m_shin)
            if usa:
                us_leggings(knee, ank, sd)
            if fac == 'ger':   # раструб голенища
                limb('cuff%d' % i, knee.lerp(ank, 0.06), knee.lerp(ank, 0.22), 0.54, 0.5, m_boot)
            fwd = V(math.cos(fp), 0, -math.sin(fp)); dn = V(math.sin(fp), 0, math.cos(fp)); sv = V(0, 1, 0)
            pts = []
            for along, w, zb, zt in ((-0.45, 0.3, -0.42, 0.15), (0.2, 0.36, -0.42, 0.05), (0.85, 0.3, -0.4, -0.12), (1.02, 0.18, -0.38, -0.2)):
                for s2 in (-1, 1):
                    for zz in (zb, zt):
                        pts.append(ank + fwd * along + sv * s2 * w + dn * zz)
            B.hull('boot%d' % i, pts, m_boot, 0.06, 40)
            if ger or usa:
                B.hull('boot_sole', [ank + fwd * along + sv * s * width + dn * z
                                     for along, width in ((-0.44, 0.30), (0.25, 0.35), (0.91, 0.24))
                                     for s in (-1, 1) for z in (-0.43, -0.33)], m_sole, 0.034)
    else:
        for i, sd in enumerate((-1, 1)):
            hip = TP(0, sd * 0.6, -0.3) + V(0, 0, -0.1)
            if crawl:
                u = max(0.0, math.sin((ph + (0 if sd < 0 else 0.5)) * 2 * math.pi))   # колено подтянуто
                knee = hip + V(-2.5 + 1.5 * u, sd * (0.35 + 1.1 * u), -0.3)
                ank = knee + V(-2.4 + 0.9 * u, sd * (0.15 - 0.4 * u), 0.15 + 0.3 * u)
            else:
                knee = hip + V(-2.6, sd * 0.45, -0.25)
                ank = knee + V(-2.45, sd * 0.4, 0.0)
            knee.z = max(knee.z, 0.5); ank.z = max(ank.z, 0.45)
            cloth_limb('thigh%d' % i, hip, knee, 0.64, 0.5, m_uni2)
            cloth_limb('shin%d' % i, knee, ank, 0.5, 0.42, m_shin)
            if usa:
                us_leggings(knee, ank, sd)
            ball('knee%d' % i, knee, 0.5, m_uni2)
            # стопа носком в землю
            ld = (ank - knee).normalized()
            limb('boot%d' % i, ank - ld * 0.1, ank + ld * 0.45, 0.43, 0.4, m_boot, 12)
            tip = ank + ld * 0.3
            B.hull('toe%d' % i, [tip + V(dx, s2 * 0.28, dz) for dx in (-0.25, 0.25) for s2 in (-1, 1) for dz in (-tip.z + 0.02, 0.1)], m_boot, 0.08)

    # ------------------------------------------------------------ снаряжение
    belt_z = 0.45
    B.hull('belt', [T(*p) for p in ring(belt_z - 0.18, 0.66, 0.97, 14) + ring(belt_z + 0.18, 0.66, 0.97, 14)], m_web, 0.03, 50)
    buckle = m_hardware if ger else mat_flat('brass', lin('#7a6a40'), 0.4, 0.6)
    B.hull('buckle', [T(0.66 + dx, dy, belt_z + dz) for dx in (0, 0.08) for dy in (-0.2, 0.2) for dz in (-0.17, 0.17)], buckle, 0.02)
    if not soviet:
        for sd in (-1, 1):
            pf = [T(0.66, sd * 0.55, belt_z), T(0.72, sd * 0.6, 2.4), T(0.25, sd * 0.75, 3.35), T(-0.55, sd * 0.55, 2.6), T(-0.62, sd * 0.15, 1.4)]
            for k in range(len(pf) - 1):
                limb('strap%d%d' % (sd, k), pf[k], pf[k + 1], 0.1, 0.1, m_web, 6)

    def pouch(name, x, y, z, w, h, d, mat=m_gear, flap=True):
        pts = [T(x + dx, y + dy, z + dz) for dx in (0, d) for dy in (-w / 2, w / 2) for dz in (-h / 2, h / 2)]
        B.hull(name, pts, mat, 0.05)
        if flap:
            B.hull(name + 'f', [T(x + d + dx, y + dy, z + h / 2 + dz) for dx in (-0.02, 0.05) for dy in (-w / 2 - 0.03, w / 2 + 0.03) for dz in (-0.3, 0.03)], mat, 0.02)

    if fac == 'ger':
        if wt in ('rifle', 'sniper', 'at'):
            for sd in (-1, 1):
                for j in range(3):   # тройные подсумки
                    pouch('pch%d%d' % (sd, j), 0.62, sd * (0.32 + j * 0.24), belt_z - 0.2, 0.22, 0.5, 0.22, m_web)
        elif wt == 'smg':
            for sd in (-1, 1): pouch('magp%d' % sd, 0.62, sd * 0.55, belt_z - 0.5, 0.42, 1.1, 0.2, m_canv)
        else:
            B.hull('tool', [T(0.62 + dx, 0.6 + dy, belt_z - 0.3 + dz) for dx in (0, 0.25) for dy in (-0.25, 0.25) for dz in (-0.3, 0.3)], m_web, 0.05)
        # противогаз (рифлёный цилиндр), сухарная сумка, котелок, лопатка
        g0, g1 = T(-0.95, 0.35, 0.0), T(-0.95, 0.35, 1.6)
        limb('canister', g0, g1, 0.33, 0.33, m_helm, 14)
        for k in range(7):
            limb('canister_rib', g0.lerp(g1, k / 7), g0.lerp(g1, (k + 0.30) / 7),
                 0.371, 0.36, m_helm, 14)
        limb('canister_lid', g1, T(-0.95, 0.35, 1.77), 0.38, 0.355, m_hardware, 14)
        pouch('bread', -0.85, -0.55, belt_z - 0.55, 0.75, 0.75, -0.35, m_canv)
        ball('mess', T(-1.0, -0.2, belt_z + 0.6), 0.38, m_gear, 0.8, 1, 1.1)
        B.hull('spade', [T(-0.75 + dx, 0.75 + dy, belt_z - 0.4 + dz) for dx in (-0.06, 0.06) for dy in (-0.25, 0.25) for dz in (-0.75, 0.15)], m_web, 0.03)
        limb('spadeh', T(-0.75, 0.75, belt_z + 0.15), T(-0.72, 0.75, belt_z + 1.0), 0.07, 0.07, m_wood, 6)
    elif fac == 'usa':
        if wt in ('rifle', 'sniper'):
            for side in (-1, 1):
                for j in range(3):
                    a = 0.27 + 0.34 * j
                    x, y = math.cos(a) * 0.68, side * math.sin(a) * 1.0
                    pouch('cartridge_pocket', x, y, belt_z - 0.10, 0.26, 0.47, 0.18, m_web)
                    ball('pocket_snap', T(x + 0.23, y, belt_z + 0.02), 0.043, m_hardware, 0.55, 1, 1)
        else:
            for side in (-1, 1):
                pouch('equipment_pouch', 0.55, side * 0.64, belt_z - 0.23,
                      0.36 if wt == 'smg' else 0.47, 0.74, 0.19, m_web)
        ball('canteen_cover', T(-0.37, 0.93, belt_z - 0.52), 0.40, m_canv, 0.73, 1.0, 1.16)
        ball('canteen_cap', T(-0.37, 0.93, belt_z - 0.08), 0.13, m_hardware)
        pouch('pack', -0.67, 0, 2.20, 1.32, 1.63, -0.56, m_canv, False)
        B.hull('pack_flap', [T(x, y, z) for x, z in
                            ((-0.64, 3.03), (-1.24, 3.03), (-1.30, 2.56), (-1.21, 2.48))
                            for y in (-0.68, 0.68)], m_canv, 0.049)
        for side in (-1, 1):
            limb('pack_strap', T(-1.24, side * 0.38, 2.94), T(-1.27, side * 0.38, 1.48),
                 0.063, 0.064, m_web, 8)
            B.hull('pack_buckle', [T(-1.33 + x, side * 0.38 + y, 2.05 + z)
                                  for x in (0, 0.09) for y in (-0.095, 0.095)
                                  for z in (-0.12, 0.12)], m_hardware, 0.017)
        B.hull('shovel_cover', [T(-1.22 + dx, y, z) for dx in (-0.15, 0.03) for y, z in
                                ((-0.31, 1.39), (0.32, 1.39), (0.28, 0.88), (0, 0.64), (-0.28, 0.88))],
               m_canv, 0.035)
        limb('shovel_handle', T(-1.26, 0, 1.36), T(-1.26, 0, 2.35), 0.061, 0.061, m_wood, 8)
    else:
        if wt in ('smg', 'mg'):
            pouch('ammo_bag', 0.59, 0.72, belt_z - 0.33, 0.66, 0.76, 0.24, m_canv)
        else:
            for sd in (-1, 1):
                pouch('pch%d' % sd, 0.62, sd * 0.5, belt_z - 0.2, 0.45, 0.5, 0.22, m_web)
        # вещмешок и скатка шинели через плечо
        ball('sack', T(-1.0, 0, 2.1), 0.75, m_canv, 0.7, 1.15, 1.0)
        limb('sackn', T(-0.95, 0, 2.7), T(-0.9, 0, 3.0), 0.25, 0.15, m_canv, 8)
        prev = None
        for k in range(15):
            a = k / 14 * 2 * math.pi
            # эллипс через левое плечо и правый бок
            p = T(math.cos(a) * 0.95, -math.sin(a) * 0.6 + 0.2 * math.cos(a) - 0.15, 2.1 + math.sin(a) * 1.25)
            if prev is not None: limb('roll%d' % k, prev, p, 0.29, 0.29, m_roll, 12)
            prev = p
        limb('cant', T(-0.6, -0.85, belt_z - 0.15), T(-0.6, -0.85, belt_z - 0.85), 0.27, 0.27, m_gear, 10)

    # ------------------------------------------------------------ оружие
    WL = {'ger': {'rifle': 6.9, 'sniper': 6.9, 'smg': 5.1, 'mg': 7.5, 'at': 10.1},
          'usa': {'rifle': 6.8, 'sniper': 6.8, 'smg': 5.3, 'mg': 8.3, 'at': 9.6},
          'ussr': {'rifle': 7.6, 'sniper': 7.6, 'smg': 5.2, 'mg': 7.8, 'at': 12.4}}
    L = WL[fac][wt]
    tube_at = wt == 'at' and fac != 'ussr'
    sh_r, sh_l = T(0.05, 1.12, 3.0), T(0.05, -1.12, 3.0)
    chest = T(0.2, 0, 2.4)
    bob = V(0, 0, 0.18 * math.sin(ph * 4 * math.pi)) if walk else V(0, 0, 0)
    slung = False
    if prone:
        butt = sh_r + V(-0.2, -0.5, 0.15); dirv = V(1, 0, 0.03).normalized()
    elif crawl:
        butt = chest + V(0.3 + 0.6 * max(0.0, math.sin(ph * 2 * math.pi)), 1.1, -0.45); dirv = V(1, -0.08, 0.02).normalized()
    elif pose == 'throw':
        slung = True
        butt = T(-0.8, 0.7, -0.5); dirv = (T(-0.75, -0.7, 3.6) - butt).normalized()
    elif pose == 'aim':
        butt = sh_r + V(0.1, -0.45, 0.35 if tube_at else 0.05); dirv = V(1, 0, 0.0)
        if wt == 'mg': butt = chest + V(0.1, 0.6, -1.6); dirv = V(1, 0, 0.08).normalized()
    elif tube_at:
        butt = sh_r + V(-1.6, -0.4, 0.45) + bob; dirv = V(1, 0, 0.12).normalized()
    elif wt == 'mg':
        butt = chest + V(-0.3, 0.75, -1.9) + bob; dirv = V(1, -0.15, 0.25).normalized()
    else:
        butt = chest + V(-0.25, 0.8, -1.65) + bob; dirv = V(0.72, -0.38, 0.58).normalized()
        if walk: dirv = V(0.8, -0.35, 0.48).normalized()
    up = (V(0, 0, 1) - dirv * dirv.z)
    up = up.normalized() if up.length > 0.05 else V(1, 0, 0)
    sv = dirv.cross(up).normalized()
    W_ = lambda t, u=0.0, s=0.0: butt + dirv * t + up * u + sv * s   # точка вдоль оружия

    def bx(name, t0, t1, u0, u1, s0, s1, mat, bev=0.03):
        B.hull(name, [W_(t, u, s) for t in (t0, t1) for u in (u0, u1) for s in (s0, s1)], mat, bev)

    if kneel:
        # Reach towards the gun with both hands, without a personal weapon.
        grip_r = sh_r + V(2.65, -0.48, -1.44)
        grip_l = sh_l + V(3.12, 0.34, -0.92)
    elif tube_at:
        r = 0.3 if fac == 'ger' else 0.22
        limb('tube', W_(-0.5), W_(L), r, r, m_helm if fac == 'ger' else mat_paint('bazooka', '#4a4a30', 0.6, 0.15), 14)
        limb('tubeb', W_(L - 0.4), W_(L), r + 0.07, r + 0.07, m_metal, 14)
        bx('grip1', 1.4, 1.65, -0.9, -r, -0.1, 0.1, m_wood)
        bx('grip2', 2.9, 3.15, -0.8, -r, -0.1, 0.1, m_wood)
        if fac == 'ger':
            bx('shield', 2.4, 2.52, -0.5, 1.1, -0.95, 0.95, m_helm, 0.02)
        else:
            B.hull('shoulder_pad', [W_(t, u, s) for t, u in
                                    ((-0.44, -0.24), (0.94, -0.24), (0.51, -0.66), (-0.34, -0.72))
                                    for s in (-0.17, 0.17)], m_wood, 0.046)
        bx('sight', 3.6, 3.75, r, r + 0.35, -0.05, 0.05, m_metal)
        grip_r, grip_l = W_(1.5, -0.85), W_(3.0, -0.75)
    elif wt == 'at':    # ПТРД
        limb('barrel', W_(1.6), W_(L), 0.2, 0.17, m_metal, 10)
        limb('brake', W_(L - 0.7), W_(L), 0.3, 0.3, m_metal, 10)
        bx('recv', 0.6, 2.3, -0.3, 0.3, -0.25, 0.25, m_metal)
        bx('stock', -0.3, 0.8, -0.45, 0.3, -0.18, 0.18, m_wood)
        bx('pad', -0.45, -0.2, -0.5, 0.45, -0.2, 0.2, m_canv)
        bx('handle', 2.6, 3.4, 0.3, 0.45, -0.06, 0.06, m_wood)
        for s2 in (-1, 1):
            limb('bip%d' % s2, W_(L * 0.62), W_(L * 0.62, -1.6 if not low else -0.9, s2 * 0.8), 0.07, 0.07, m_metal, 6)
        grip_r, grip_l = W_(0.7, -0.4), W_(2.5, -0.2)
    else:
        mg = wt == 'mg'
        th = 0.42 if mg else 0.3
        metal_stock = wt == 'smg' and fac == 'ger'
        if metal_stock:   # складной приклад MP 40
            for s2 in (-1, 1): limb('stk%d' % s2, W_(0), W_(L * 0.32, 0.1, s2 * 0.12), 0.06, 0.06, m_metal, 6)
            bx('stkp', -0.08, 0.08, -0.35, 0.3, -0.15, 0.15, m_metal)
        elif ger:
            # Внешний профиль ложи для игрового спрайта.
            B.hull('wood_stock', [W_(L * t, u, s)
                                  for t, lower, upper, width in ((0.0, -0.53, 0.24, 0.17),
                                                                (0.13, -0.45, 0.22, 0.18),
                                                                (0.27, -0.27, 0.19, 0.15),
                                                                (0.35, -0.24, 0.21, 0.15))
                                  for u in (lower, upper) for s in (-width, width)], m_wood, 0.052)
            bx('stock_end', -0.035, 0.045, -0.50, 0.22, -0.16, 0.16, m_hardware, 0.026)
        elif usa and wt in ('rifle', 'sniper', 'smg'):
            # Внешний профиль деревянной ложи. Пропорции рассчитаны под игровой спрайт.
            outline = ((-0.04, -0.48), (-0.04, 0.22), (L * 0.17, 0.12),
                       (L * 0.31, 0.12), (L * 0.35, -0.13), (L * 0.19, -0.24))
            B.hull('walnut_stock', [W_(t, u, s) for t, u in outline for s in (-0.16, 0.16)],
                   m_wood, 0.056)
            bx('stock_end', -0.075, 0.0, -0.45, 0.19, -0.165, 0.165, m_metal, 0.025)
        else:
            B.hull('stock', [W_(0, u, s) for u in (-0.55 if not mg else -0.6, 0.25) for s in (-0.17, 0.17)] +
                   [W_(L * 0.3, u, s) for u in (-0.2, 0.22) for s in (-0.14, 0.14)], m_wood, 0.06)
        # ствольная коробка и цевьё
        bx('recv', L * 0.28, L * 0.5, -0.2, th * 0.75, -th * 0.55, th * 0.55, m_metal)
        if ger and wt == 'smg':
            bx('dark_foregrip', L * 0.36, L * 0.64, -0.29, -0.04, -0.16, 0.16, m_sole, 0.035)
        elif ger and not mg:
            bx('wood_fore_end', L * 0.46, L * 0.77, -0.24, 0.16, -0.16, 0.16, m_wood, 0.048)
            bx('fore_end_band', L * 0.741, L * 0.772, -0.251, 0.17, -0.173, 0.173, m_hardware, 0.018)
        elif not (wt == 'smg' and fac == 'ger'):
            bx('fore', L * 0.48, L * (0.72 if wt in ('rifle', 'sniper') else 0.62), -0.2, 0.18, -0.15, 0.15, m_wood if not mg or fac == 'ussr' else m_metal)
        limb('barrel', W_(L * 0.6), W_(L), 0.2 if mg else 0.11, 0.1, m_metal, 8)
        bx('fsight', L - 0.25, L - 0.12, 0.08, 0.3, -0.04, 0.04, m_metal)
        if wt in ('rifle', 'sniper'):
            if usa:
                B.hull('walnut_handguard', [W_(L * t, u, s) for t, u in
                                           ((0.48, -0.21), (0.49, 0.19), (0.83, 0.12), (0.85, -0.14))
                                           for s in (-0.142, 0.142)], m_wood, 0.038)
                bx('handguard_band', L * 0.81, L * 0.86, -0.19, 0.16, -0.151, 0.151, m_metal, 0.021)
            else:
                limb('bolt', W_(L * 0.42, 0.1, 0.1), W_(L * 0.42, -0.05, 0.5), 0.05, 0.05, m_metal, 6)
                ball('boltk', W_(L * 0.42, -0.05, 0.52), 0.1, m_metal)
            # ремень: от приклада провисает к цевью
            s0, s2_ = W_(L * 0.18, -0.4), W_(L * 0.66, -0.2)
            mid = s0.lerp(s2_, 0.5) - up * 0.55
            limb('sling1', s0, mid, 0.06, 0.06, m_web, 5); limb('sling2', mid, s2_, 0.06, 0.06, m_web, 5)
        if wt == 'rifle' and fac == 'ussr':
            limb('bayo', W_(L), W_(L + 2.0, 0.05), 0.06, 0.02, m_metal, 6)
        if wt == 'sniper':
            bx('mnt', L * 0.33, L * 0.47, 0.18, 0.38, -0.06, 0.06, m_metal)
            limb('scope', W_(L * 0.26, 0.5), W_(L * 0.55, 0.5), 0.17, 0.17, m_metal, 10)
            limb('scopeo', W_(L * 0.52, 0.5), W_(L * 0.58, 0.5), 0.22, 0.22, m_metal, 10)
        if wt == 'smg':
            if fac == 'ger':   bx('mag', L * 0.42, L * 0.5, -1.5, -0.15, -0.09, 0.09, m_metal)
            elif fac == 'usa':
                bx('box_magazine', L * 0.43, L * 0.54, -0.94, -0.15, -0.13, 0.13, m_metal)
                bx('thompson_foregrip', L * 0.53, L * 0.71, -0.36, 0.02, -0.16, 0.16, m_wood, 0.045)
            else:
                limb('drum', W_(L * 0.45, -0.25), W_(L * 0.45, -0.85), 0.62, 0.62, m_metal, 16)
                limb('jacket', W_(L * 0.6), W_(L * 0.95), 0.2, 0.2, m_metal, 10)
        if mg:
            if fac == 'ussr':
                limb('pan', W_(L * 0.38, 0.35), W_(L * 0.38, 0.6), 1.0, 1.0, m_metal, 18)
                limb('jacket', W_(L * 0.6), W_(L * 0.88), 0.28, 0.24, m_metal, 10)
            else:
                limb('jacket', W_(L * 0.52), W_(L * 0.9), 0.32, 0.3, m_metal, 10)
                bx('feed', L * 0.33, L * 0.45, 0.2, 0.42, -0.25, 0.25, m_metal)
                if fac == 'usa': limb('handle', W_(L * 0.45, 0.35), W_(L * 0.58, 0.35), 0.07, 0.07, m_metal, 6)
                if fac == 'ger':   # хвост ленты
                    for k in range(5):
                        bx('belt%d' % k, L * 0.36 + k * 0.05, L * 0.36 + k * 0.05 + 0.12, -0.3 - k * 0.22, -0.12 - k * 0.22, 0.25 + k * 0.08, 0.6 + k * 0.08, mat_flat('brass', lin('#7a6a40'), 0.4, 0.6), 0.01)
            b0 = W_(L * 0.8)
            for s2 in (-1, 1):
                if low or pose == 'aim':
                    limb('bip%d' % s2, b0, W_(L * 0.8, -1.4, s2 * 0.55), 0.07, 0.07, m_metal, 6)
                else:
                    limb('bip%d' % s2, b0, W_(L * 0.55, -0.15, s2 * 0.12), 0.07, 0.07, m_metal, 6)
        grip_r = W_(L * 0.3, -0.25)
        grip_l = W_(L * (0.62 if wt == 'smg' else 0.55), -0.18)

    # ------------------------------------------------------------ руки
    def blouse_sleeve(name, shoulder, elbow, hand):
        wrist = elbow.lerp(hand, 0.91)
        centers = (
            (shoulder, 0.43), (shoulder.lerp(elbow, 0.16), 0.48),
            (shoulder.lerp(elbow, 0.56), 0.43), (shoulder.lerp(elbow, 0.86), 0.405),
            (elbow, 0.409), (elbow.lerp(wrist, 0.18), 0.425), (elbow.lerp(wrist, 0.52), 0.38),
            (elbow.lerp(wrist, 0.81), 0.36), (elbow.lerp(wrist, 0.91), 0.376), (wrist, 0.332),
        )
        incoming, outgoing = (elbow - shoulder).normalized(), (wrist - elbow).normalized()
        cross = incoming.cross(outgoing)
        if cross.length < 0.01:
            cross = incoming.cross(V(0, 1, 0))
        if cross.length < 0.01:
            cross = incoming.cross(V(0, 0, 1))
        cross.normalize()
        bm = bmesh.new()
        sections = []
        for i, (center, radius) in enumerate(centers):
            before, after = centers[max(0, i - 1)][0], centers[min(i + 1, len(centers) - 1)][0]
            lateral = (after - before).normalized().cross(cross).normalized()
            section = []
            for j in range(12):
                angle = math.tau * j / 12
                bulge = radius + 0.016 * math.sin(3 * angle + i * 0.9)
                p = center + bulge * (cross * math.cos(angle) + lateral * math.sin(angle))
                section.append(bm.verts.new(B.G(*p)))
            sections.append(section)
        for start, end in zip(sections, sections[1:]):
            for j in range(12):
                k = (j + 1) % 12
                bm.faces.new((start[j], start[k], end[k], end[j]))
        bm.faces.new(sections[0])
        bm.faces.new(sections[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        B._obj(name, bm, m_uni, 0, 60)

    def arm(name, sh, hand, hint, glove=True):
        el = ik(sh, hand, 1.95, 1.85, hint)
        if soviet:
            blouse_sleeve(name + '_sleeve', sh, el, hand)
        else:
            ball(name + 's', sh, 0.42, m_uni)
            cloth_limb(name + 'u', sh, el, 0.46, 0.4, m_uni)
            ball(name + 'e', el, 0.4, m_uni)
            cloth_limb(name + 'f', el, el.lerp(hand, 0.86), 0.39, 0.34, m_uni)
            limb(name + 'c', el.lerp(hand, 0.78), el.lerp(hand, 0.9), 0.37, 0.37, m_seam if ger else m_uni2)
            if ger:
                fore = hand - el
                fold = fore.cross(V(0, 1, 0)).normalized() * 0.33
                for t, radius in ((0.12, 0.059), (0.21, 0.047)):
                    p = el.lerp(hand, t) + fold
                    limb('sleeve_fold', p - V(0, 0.19, 0), p + V(0, 0.15, 0) + fore * 0.06,
                         radius, 0.031, m_uni, 7)
        if medic and name == 'arml':
            cloth = mat_flat('medic_armband', lin('#f5f2e8'), 0.88)
            limb('medic_armband', sh.lerp(el, 0.20), sh.lerp(el, 0.59),
                 0.515, 0.476, cloth, 16)
        ball(name + 'h', hand, 0.3, m_skin, 1.2, 0.9, 1.0)
        if usa:
            limb(name + '_cuff_seam', el.lerp(hand, 0.82), el.lerp(hand, 0.86),
                 0.374, 0.372, m_seam, 10)

    if slung:
        # бросок гранаты: правая рука отведена назад-вверх, левая вытянута к цели
        hand_r = T(-1.2, 1.3, 4.6)
        arm('armr', sh_r, hand_r, V(0, 1, 1))
        g = hand_r + V(-0.15, 0, 0.3)
        if fac == 'ger':
            gd = V(-0.75, 0.1, -0.65).normalized()
            limb('gren_h', hand_r - gd * 0.2, hand_r + gd * 1.2, 0.13, 0.13, m_wood, 8)
            limb('gren', hand_r + gd * 1.2, hand_r + gd * 1.75, 0.33, 0.33, m_helm, 12)
        else:
            ball('gren', g, 0.36, m_helm if fac == 'ussr' else m_gear, 1, 1, 1.25)
        arm('arml', sh_l, sh_l + V(1.9, -0.3, 0.9), V(0, -1, -1))
        # оружие за спиной на ремне
        limb('sling', T(-0.6, 0.9, 3.3), T(0.6, -0.8, 0.6), 0.06, 0.06, m_web, 5)
    elif crawl:
        u = math.sin(ph * 2 * math.pi)
        arm('armr', sh_r, W_(L * 0.4 if not tube_at else 2.0, -0.1, 0.3), V(0, 1, -1))
        hand_l = sh_l + V(1.5 + 0.9 * max(0.0, -u), -0.4, -0.95)
        hand_l.z = max(hand_l.z, 0.3)
        arm('arml', sh_l, hand_l, V(0, -1, -1))
    else:
        arm('armr', sh_r, grip_r, V(-0.3, 1, -1))
        arm('arml', sh_l, grip_l, V(-0.2, -1, -1))
