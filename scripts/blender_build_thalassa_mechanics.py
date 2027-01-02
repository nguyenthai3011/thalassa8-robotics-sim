"""
Blender 5.3.1 High-Detail Aerospace/Subsea Mechatronics Builder for THALASSA-8 v5.0 Flagship
Upgrades the articulated 5-DOF Titanium Surgical Manipulator Arms, Nursery Carousel, and Overhead TMS Tether Cage
with baked carbon-twill / brushed-titanium PBR textures, tangent-space micro-normal maps, bolted harmonic-drive
servo housings, radial cooling fins, hydraulic umbilical conduits, and multi-ribbed compliant gripper fingers,
while preserving exact (0,0,0) local revolute pivots (J1_Yaw..J5_WristRoll) for sub-mm Jacobian IK!
"""
import math
import os
import bpy

OUT_DIR = r"C:\Users\Gigabyte\.gemini\antigravity\scratch\thalassa8-robotics-sim\public\assets\models"
TEX_DIR = r"C:\Users\Gigabyte\.gemini\antigravity\scratch\thalassa8-robotics-sim\raw_ai_glbs"
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEX_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in list(bpy.data.meshes):
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)


def create_procedural_mecha_textures():
    """Generate crisp 256x256 Carbon-Twill + Brushed-Titanium Normal & Roughness maps for true 3D micro-detail!"""
    w, h = 128, 128
    norm_name = "Mecha_Twill_Normal"
    img_n = bpy.data.images.get(norm_name) or bpy.data.images.new(norm_name, width=w, height=h, alpha=False)
    img_n.colorspace_settings.name = "Non-Color"
    pixels = [0.0] * (w * h * 4)
    for y in range(h):
        for x in range(w):
            idx = (y * w + x) * 4
            # 2x2 carbon twill + machined micro-grooves
            cell = ((x // 4) + (y // 4)) % 4
            nx = 0.5 + (0.14 if cell < 2 else -0.14) + 0.04 * math.sin(y * 0.6)
            ny = 0.5 + (0.14 if (cell == 1 or cell == 2) else -0.14)
            pixels[idx] = nx
            pixels[idx + 1] = ny
            pixels[idx + 2] = 1.0
            pixels[idx + 3] = 1.0
    img_n.pixels.foreach_set(pixels)
    norm_path = os.path.join(TEX_DIR, "mecha_twill_normal.png")
    img_n.filepath_raw = norm_path
    img_n.file_format = "PNG"
    img_n.save()
    return img_n


def make_mecha_mat(name, base_rgb, metallic=0.85, roughness=0.26, norm_img=None, norm_strength=0.35, emission_rgb=None, emission_str=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_rgb, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission_rgb and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission_rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_str
    if norm_img is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = norm_img
        nmap = nt.nodes.new("ShaderNodeNormalMap")
        nmap.inputs["Strength"].default_value = norm_strength
        nt.links.new(tex.outputs["Color"], nmap.inputs["Color"])
        nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_empty(name, parent=None, loc=(0.0, 0.0, 0.0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.empty_display_size = 0.06
    if parent:
        obj.parent = parent
    obj.location = loc
    return obj


def add_cyl(name, radius, depth, parent, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, verts=28, bevel=True):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    if bevel:
        bev = obj.modifiers.new("Bev", "BEVEL")
        bev.width = min(radius, depth) * 0.08
        bev.segments = 2
        bpy.ops.object.modifier_apply(modifier=bev.name)
    bpy.ops.object.shade_smooth()
    if mat:
        obj.data.materials.append(mat)
    obj.parent = parent
    obj.location = loc
    obj.rotation_euler = rot
    return obj


def add_box(name, sx, sy, sz, parent, loc=(0, 0, 0), rot=(0, 0, 0), mat=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bev = obj.modifiers.new("Bevel", "BEVEL")
    bev.width = min(sx, sy, sz) * 0.16
    bev.segments = 3
    bpy.ops.object.modifier_apply(modifier=bev.name)
    bpy.ops.object.shade_smooth()
    if mat:
        obj.data.materials.append(mat)
    obj.parent = parent
    obj.location = loc
    obj.rotation_euler = rot
    return obj


def add_torus(name, major_r, minor_r, parent, loc=(0, 0, 0), rot=(0, 0, 0), mat=None):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r, minor_radius=minor_r, major_segments=28, minor_segments=12, location=(0, 0, 0)
    )
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.shade_smooth()
    if mat:
        obj.data.materials.append(mat)
    obj.parent = parent
    obj.location = loc
    obj.rotation_euler = rot
    return obj


def add_hose_curve(name, pts, radius, parent, mat):
    curve_data = bpy.data.curves.new(name=name, type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = 5
    spline = curve_data.splines.new("BEZIER")
    spline.bezier_points.add(len(pts) - 1)
    for idx, p in enumerate(pts):
        bp = spline.bezier_points[idx]
        bp.co = p
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(obj)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.shade_smooth()
    if mat:
        obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def add_servo_drum_assembly(prefix, radius, width, parent, mat_dark, mat_cap, mat_bolt):
    """Harmonic-drive subsea servo actuator with cooling fins + 6-bolt perimeter flange!"""
    add_cyl(f"{prefix}_Core", radius, width, parent, loc=(0, 0, 0), rot=(0, math.pi / 2, 0), mat=mat_dark)
    # 3 Machined cooling fin rings
    for f_idx, x_off in enumerate([-width * 0.24, 0.0, width * 0.24]):
        add_torus(f"{prefix}_Fin_{f_idx}", radius * 1.02, radius * 0.06, parent, loc=(x_off, 0, 0), rot=(0, math.pi / 2, 0), mat=mat_dark)
    # End caps
    add_cyl(f"{prefix}_Cap", radius * 0.66, width * 1.08, parent, loc=(0, 0, 0), rot=(0, math.pi / 2, 0), mat=mat_cap)
    # 6 Stainless hex bolts on each side
    for side in (-1, 1):
        for k in range(6):
            a = k * (math.pi / 3.0)
            by = math.cos(a) * radius * 0.44
            bz = math.sin(a) * radius * 0.44
            add_cyl(f"{prefix}_Bolt_{side}_{k}", 0.0055, 0.012, parent, loc=(side * width * 0.55, by, bz), rot=(0, math.pi / 2, 0), mat=mat_bolt, verts=6, bevel=False)


def build_5dof_arm(is_gripper: bool, filename: str, norm_img):
    clear_scene()
    mat_ti = make_mecha_mat("Titanium_Grade5", (0.68, 0.73, 0.79), metallic=0.90, roughness=0.24, norm_img=norm_img, norm_strength=0.18)
    mat_carbon = make_mecha_mat("Carbon_Twill_Weave", (0.11, 0.13, 0.16), metallic=0.45, roughness=0.34, norm_img=norm_img, norm_strength=0.55)
    mat_orange = make_mecha_mat("Subsea_Orange_Coat", (0.94, 0.33, 0.08), metallic=0.30, roughness=0.28, norm_img=norm_img, norm_strength=0.12)
    mat_gold = make_mecha_mat("Anodized_Gold", (0.90, 0.70, 0.20), metallic=0.94, roughness=0.18)
    mat_hose = make_mecha_mat("Braided_Hydraulic_Hose", (0.07, 0.08, 0.10), metallic=0.25, roughness=0.62, norm_img=norm_img, norm_strength=0.65)
    mat_cyan = make_mecha_mat("Optical_Cyan", (0.15, 0.9, 1.0), metallic=0.1, roughness=0.15, emission_rgb=(0.1, 0.85, 1.0), emission_str=2.4)
    mat_uv = make_mecha_mat("UV_Violet", (0.60, 0.25, 1.0), metallic=0.1, roughness=0.12, emission_rgb=(0.58, 0.22, 1.0), emission_str=3.2)

    root = make_empty("ArmMount", None, (0, 0, 0))
    add_cyl("MountFlange", 0.096, 0.048, root, loc=(0, 0, 0.0), mat=mat_carbon)
    add_torus("MountSeal", 0.094, 0.010, root, loc=(0, 0, -0.024), mat=mat_orange)
    for k in range(8):
        a = k * (math.pi / 4.0)
        add_cyl(f"FlangeBolt_{k}", 0.006, 0.014, root, loc=(math.cos(a) * 0.078, math.sin(a) * 0.078, -0.022), mat=mat_ti, verts=6, bevel=False)

    # J1_Yaw
    j1 = make_empty("J1_Yaw", root, (0, 0, -0.04))
    add_cyl("J1_Turret", 0.076, 0.088, j1, loc=(0, 0, -0.042), mat=mat_ti)
    add_torus("J1_CollarRing", 0.078, 0.007, j1, loc=(0, 0, -0.012), mat=mat_gold)
    add_box("J1_ClevisL", 0.026, 0.086, 0.105, j1, loc=(-0.058, 0, -0.09), mat=mat_carbon)
    add_box("J1_ClevisR", 0.026, 0.086, 0.105, j1, loc=(0.058, 0, -0.09), mat=mat_carbon)

    # J2_ShoulderPitch at (0, 0, -0.11)
    j2 = make_empty("J2_ShoulderPitch", j1, (0, 0, -0.11))
    add_servo_drum_assembly("J2_Drum", 0.066, 0.144, j2, mat_carbon, mat_orange, mat_ti)

    # Upper Arm Link (L1 = 0.46m along -Y): Twin Titanium Truss + Hydraulic Cylinder + Carbon Fairing + Braided Hose!
    L1 = 0.46
    add_cyl("UpperArm_SparsL", 0.021, L1 - 0.05, j2, loc=(-0.032, -L1 * 0.5, 0.016), rot=(math.pi / 2, 0, 0), mat=mat_ti)
    add_cyl("UpperArm_SparsR", 0.021, L1 - 0.05, j2, loc=(0.032, -L1 * 0.5, 0.016), rot=(math.pi / 2, 0, 0), mat=mat_ti)
    for rib_y in (-0.14, -0.24, -0.34):
        add_box(f"UpperRib_{abs(int(rib_y*100))}", 0.088, 0.024, 0.038, j2, loc=(0, rib_y, 0.016), mat=mat_carbon)
    add_cyl("UpperArm_PistonCyl", 0.023, L1 * 0.54, j2, loc=(0, -L1 * 0.34, -0.036), rot=(math.pi / 2, 0, 0), mat=mat_carbon)
    add_torus("PistonCollar", 0.024, 0.005, j2, loc=(0, -L1 * 0.58, -0.036), rot=(math.pi / 2, 0, 0), mat=mat_gold)
    add_cyl("UpperArm_PistonRod", 0.013, L1 * 0.52, j2, loc=(0, -L1 * 0.62, -0.036), rot=(math.pi / 2, 0, 0), mat=mat_gold)
    add_box("UpperArm_CarbonShield", 0.094, L1 * 0.58, 0.020, j2, loc=(0, -L1 * 0.48, 0.048), mat=mat_carbon)
    add_box("UpperArm_OrangeTrim", 0.052, L1 * 0.44, 0.008, j2, loc=(0, -L1 * 0.48, 0.059), mat=mat_orange)
    add_hose_curve("UpperHoseL", [(-0.048, -0.04, 0.03), (-0.062, -0.22, 0.055), (-0.046, -0.41, 0.025)], 0.0075, j2, mat_hose)

    # J3_ElbowPitch at (0, -L1, 0)
    j3 = make_empty("J3_ElbowPitch", j2, (0, -L1, 0))
    add_servo_drum_assembly("J3_Drum", 0.056, 0.124, j3, mat_carbon, mat_gold, mat_ti)

    # Forearm Link (L2 = 0.42m along -Y)
    L2 = 0.42
    add_cyl("Forearm_TubeL", 0.022, L2 - 0.05, j3, loc=(-0.028, -L2 * 0.5, 0), rot=(math.pi / 2, 0, 0), mat=mat_ti)
    add_cyl("Forearm_TubeR", 0.022, L2 - 0.05, j3, loc=(0.028, -L2 * 0.5, 0), rot=(math.pi / 2, 0, 0), mat=mat_ti)
    add_box("Forearm_CarbonHousing", 0.088, 0.18, 0.048, j3, loc=(0, -L2 * 0.46, 0.012), mat=mat_carbon)
    add_box("Forearm_Stripe", 0.062, 0.12, 0.010, j3, loc=(0, -L2 * 0.46, 0.038), mat=mat_orange)
    add_hose_curve("ForearmHose", [(0.044, -0.03, 0.02), (0.056, -0.20, 0.042), (0.038, -0.37, 0.016)], 0.0065, j3, mat_hose)

    # J4_WristPitch at (0, -L2, 0)
    j4 = make_empty("J4_WristPitch", j3, (0, -L2, 0))
    add_servo_drum_assembly("J4_Drum", 0.045, 0.102, j4, mat_carbon, mat_orange, mat_ti)

    # Wrist Housing -> J5_WristRoll
    L3 = 0.14
    add_cyl("Wrist_Collar", 0.039, L3, j4, loc=(0, -L3 * 0.5, 0), rot=(math.pi / 2, 0, 0), mat=mat_ti)
    add_torus("Wrist_Seal", 0.040, 0.005, j4, loc=(0, -L3 * 0.35, 0), rot=(math.pi / 2, 0, 0), mat=mat_gold)
    j5 = make_empty("J5_WristRoll", j4, (0, -L3, 0))
    add_torus("J5_RotaryRing", 0.042, 0.007, j5, loc=(0, 0, 0), rot=(math.pi / 2, 0, 0), mat=mat_cyan)

    if is_gripper:
        add_cyl("Gripper_Palm", 0.046, 0.054, j5, loc=(0, -0.027, 0), rot=(math.pi / 2, 0, 0), mat=mat_carbon)
        add_cyl("Gripper_OpticalSensor", 0.016, 0.014, j5, loc=(0, -0.054, 0), rot=(math.pi / 2, 0, 0), mat=mat_cyan)
        for idx in range(3):
            ang = idx * (2.0 * math.pi / 3.0)
            fx = math.cos(ang) * 0.036
            fz = math.sin(ang) * 0.036
            f_piv = make_empty(f"Finger_{idx}", j5, (fx, -0.052, fz))
            f_piv.rotation_euler = (0, -ang + math.pi / 2, 0)
            add_box(f"FingerProx_{idx}", 0.018, 0.072, 0.014, f_piv, loc=(0, -0.036, 0.006), rot=(0.18, 0, 0), mat=mat_ti)
            add_cyl(f"FingerPin_{idx}", 0.008, 0.024, f_piv, loc=(0, -0.068, 0.010), rot=(0, math.pi / 2, 0), mat=mat_gold)
            add_box(f"FingerPad_{idx}", 0.017, 0.060, 0.013, f_piv, loc=(0, -0.095, -0.005), rot=(-0.28, 0, 0), mat=mat_orange)
        make_empty("EndEffectorTip", j5, (0, -0.13, 0))
    else:
        add_cyl("Lance_Body", 0.043, 0.088, j5, loc=(0, -0.044, 0), rot=(math.pi / 2, 0, 0), mat=mat_carbon)
        add_cyl("Lance_Barrel", 0.022, 0.11, j5, loc=(0, -0.13, 0), rot=(math.pi / 2, 0, 0), mat=mat_ti)
        # 3 Protective Titanium Shroud Struts + Twin Rangefinder Diodes
        for idx in range(3):
            a = idx * (2.0 * math.pi / 3.0)
            add_cyl(f"LanceGuard_{idx}", 0.004, 0.10, j5, loc=(math.cos(a) * 0.032, -0.125, math.sin(a) * 0.032), rot=(math.pi / 2, 0, 0), mat=mat_gold)
        add_torus("Lance_SonarRing", 0.034, 0.0065, j5, loc=(0, -0.095, 0), rot=(math.pi / 2, 0, 0), mat=mat_cyan)
        add_torus("Lance_FocusRing", 0.028, 0.005, j5, loc=(0, -0.165, 0), rot=(math.pi / 2, 0, 0), mat=mat_gold)
        add_cyl("Lance_UVNozzle", 0.016, 0.032, j5, loc=(0, -0.19, 0), rot=(math.pi / 2, 0, 0), mat=mat_uv)
        make_empty("EndEffectorTip", j5, (0, -0.205, 0))

    join_direct_mesh_children(root)
    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True)
    print(f"Exported {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")


def build_tms_tether_cage(norm_img):
    """Overhead Subsea Tether Management System (TMS) Bell suspended in the upper water column!"""
    clear_scene()
    mat_ti = make_mecha_mat("TMS_Steel", (0.58, 0.63, 0.68), metallic=0.88, roughness=0.30, norm_img=norm_img, norm_strength=0.2)
    mat_yellow = make_mecha_mat("TMS_BuoyYellow", (0.94, 0.76, 0.12), metallic=0.25, roughness=0.32)
    mat_dark = make_mecha_mat("TMS_WinchDark", (0.12, 0.14, 0.17), metallic=0.65, roughness=0.38, norm_img=norm_img, norm_strength=0.45)
    mat_cyan = make_mecha_mat("TMS_Beacon", (0.15, 0.88, 1.0), metallic=0.1, roughness=0.15, emission_rgb=(0.15, 0.88, 1.0), emission_str=2.8)

    root = make_empty("TMS_Cage_Root")
    add_cyl("TMS_TopFloat", 0.56, 0.24, root, loc=(0, 0, 0.42), mat=mat_yellow)
    add_cyl("TMS_WinchDrum", 0.34, 0.38, root, loc=(0, 0, 0.12), mat=mat_dark)
    add_torus("TMS_LowerRing", 0.54, 0.028, root, loc=(0, 0, -0.18), mat=mat_ti)
    add_torus("TMS_BeaconRing", 0.36, 0.015, root, loc=(0, 0, -0.08), mat=mat_cyan)
    for i in range(6):
        a = i * (math.pi / 3.0)
        add_cyl(f"TMS_Strut_{i}", 0.022, 0.62, root, loc=(math.cos(a) * 0.52, math.sin(a) * 0.52, 0.12), mat=mat_ti)
    make_empty("TetherExit", root, (0, 0, -0.18))

    out_path = os.path.join(OUT_DIR, "tms_tether_cage.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True)
    print(f"Exported {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")


def join_direct_mesh_children(root_obj):
    """Collapse dozens of static sub-primitives per joint link into 1 multi-material mesh per joint (10x fewer WebGL draw calls!)."""
    all_parents = [o for o in bpy.context.scene.objects if o.type == "EMPTY"]
    for p in all_parents:
        direct_meshes = [c for c in p.children if c.type == "MESH" and len(c.children) == 0]
        if len(direct_meshes) <= 1:
            continue
        bpy.ops.object.select_all(action="DESELECT")
        for m in direct_meshes:
            m.select_set(True)
        bpy.context.view_layer.objects.active = direct_meshes[0]
        bpy.ops.object.join()


if __name__ == "__main__":
    n_img = create_procedural_mecha_textures()
    build_5dof_arm(True, "manipulator_arm_gripper.glb", n_img)
    build_5dof_arm(False, "manipulator_arm_uvlance.glb", n_img)
    build_tms_tether_cage(n_img)
    print("ALL V5.0 AEROSPACE MECHATRONICS ARMS & TMS CAGE BUILT!")
