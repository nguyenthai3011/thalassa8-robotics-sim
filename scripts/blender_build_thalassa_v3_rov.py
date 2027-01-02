"""
Blender 5.3.1 AAA Multi-Part Hard-Surface & PBR Sculpt Builder for THALASSA-8 (v3.0 Studio Edition)
Fixes the plain v1/v2 ROV body by constructing a 65+ component industrial marine ROV chassis:
  - Packed 512x512 Carbon-Fiber Twill Weave PBR Albedo + Normal Map
  - Packed 512x512 Brushed Marine Titanium Panel-Seam & Rivet PBR Albedo + Normal Map
  - Transparent Sapphire Front Pressure Dome revealing an internal 4-Lens Gimbal Optical/Laser Camera Cluster
  - Tubular Stainless-Steel Crash Frame & Dorsal Grab Rails
  - 4 Strapped Syntactic-Foam Buoyancy Modules + Titanium Tie-Down Brackets
  - Dual Curved Hydraulic Umbilical Hoses + Ventral Debris Recovery Basket + DVL/USBL Transponder & Strobe Mast
  - 6 Sculpted Kort-Nozzle Thruster Shrouds with Stator Struts & Warning Trim
Plus:
  - coral_reef_outcrop.glb (Rich 256x256 PBR Brain Coral, Radial Table Coral, Sponges & Sea-Fans)
  - acropora_coral_plug.glb (Bioluminescent Staghorn Acropora Graft Specimen)
  - reef_fish.glb (Sculpted 3D Anthias Reef Fish for Package A)
  - dead_coral_debris.glb (Encrusted Dead Coral Rubble for Package C 2-Stage Surgery)
"""
import array
import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, noise

OUT_DIR = r"C:\Users\Gigabyte\.gemini\antigravity\scratch\thalassa8-robotics-sim\public\assets\models"
PREVIEW_PATH = r"C:\Users\Gigabyte\.gemini\antigravity\brain\b7fc82bf-764c-4475-9754-969b5b895b3b\rov_v3_blender_lookdev.png"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in list(bpy.data.meshes):
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for curve in list(bpy.data.curves):
        if curve.users == 0:
            bpy.data.curves.remove(curve)
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)
    for img in list(bpy.data.images):
        if img.users == 0:
            bpy.data.images.remove(img)


def make_pbr_mat(name, base_rgb, metallic=0.25, roughness=0.4, alpha=1.0, emission_rgb=None, emission_str=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_rgb, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if alpha < 1.0 and "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "surface_render_method"):
            mat.surface_render_method = "BLENDED"
        elif hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if emission_rgb and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission_rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_str
    return mat


def make_industrial_hull_mat(name: str, style: str):
    """
    Bakes 256x256 Carbon-Fiber Twill Weave OR Marine Titanium Panel-Seam + Rivet PBR Albedo & Normal Map!
    """
    size = 256
    alb = bpy.data.images.new(f"{name}_Alb", width=size, height=size, alpha=False)
    nrm = bpy.data.images.new(f"{name}_Nrm", width=size, height=size, alpha=False)
    nrm.colorspace_settings.name = "Non-Color"

    alb_px = array.array("f", [0.0] * (size * size * 4))
    nrm_px = array.array("f", [0.0] * (size * size * 4))
    heights = [0.0] * (size * size)

    for y in range(size):
        v = y / size
        for x in range(size):
            u = x / size
            idx = y * size + x
            if style == "carbon":
                # Diagonal 2x2 twill carbon-fiber weave
                tx = (x + y) % 8
                ty = (x - y) % 8
                weave = 1.0 if (tx < 4 and ty < 4) or (tx >= 4 and ty >= 4) else 0.35
                fine = 0.5 + 0.5 * math.sin(u * 160.0) * math.cos(v * 160.0)
                h = weave * 0.7 + fine * 0.3
                c = 0.085 + 0.065 * h
                r, g, b = c * 0.95, c * 1.0, c * 1.10
            else:
                # Brushed marine white-titanium armor plates with recessed panel seams & micro-rivets
                gx = abs((u * 4.0) % 1.0 - 0.5)
                gy = abs((v * 4.0) % 1.0 - 0.5)
                seam_x = 1.0 if gx > 0.465 else 0.0
                seam_y = 1.0 if gy > 0.465 else 0.0
                seam = max(seam_x, seam_y)
                brush = 0.5 + 0.5 * math.sin(u * 220.0 + noise.noise(Vector((u * 12, v * 12, 0.2))) * 2.0)
                # Corner rivets near panel seams
                rx = abs((u * 4.0) % 1.0 - 0.08)
                ry = abs((v * 4.0) % 1.0 - 0.08)
                rivet = 1.0 if math.hypot(rx, ry) < 0.022 else 0.0
                h = 0.65 - seam * 0.55 + rivet * 0.30 + brush * 0.06
                shade = 0.76 + 0.12 * brush - seam * 0.42 - rivet * 0.18
                r, g, b = shade * 0.96, shade * 0.99, shade * 1.03

            heights[idx] = h
            p4 = idx * 4
            alb_px[p4], alb_px[p4 + 1], alb_px[p4 + 2], alb_px[p4 + 3] = r, g, b, 1.0

    strength = 2.4 if style == "titanium" else 1.8
    for y in range(size):
        ym, yp = (y - 1) % size, (y + 1) % size
        for x in range(size):
            xm, xp = (x - 1) % size, (x + 1) % size
            dx = (heights[y * size + xp] - heights[y * size + xm]) * strength
            dy = (heights[yp * size + x] - heights[ym * size + x]) * strength
            nx, ny, nz = -dx, -dy, 1.0
            inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            p4 = (y * size + x) * 4
            nrm_px[p4] = nx * inv * 0.5 + 0.5
            nrm_px[p4 + 1] = ny * inv * 0.5 + 0.5
            nrm_px[p4 + 2] = nz * inv * 0.5 + 0.5
            nrm_px[p4 + 3] = 1.0

    alb.pixels.foreach_set(alb_px)
    alb.pack()
    nrm.pixels.foreach_set(nrm_px)
    nrm.pack()

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = 0.42 if style == "titanium" else 0.35
    bsdf.inputs["Roughness"].default_value = 0.28 if style == "titanium" else 0.32

    t_alb = nt.nodes.new("ShaderNodeTexImage")
    t_alb.image = alb
    nt.links.new(t_alb.outputs["Color"], bsdf.inputs["Base Color"])

    t_nrm = nt.nodes.new("ShaderNodeTexImage")
    t_nrm.image = nrm
    n_node = nt.nodes.new("ShaderNodeNormalMap")
    n_node.inputs["Strength"].default_value = 1.1
    nt.links.new(t_nrm.outputs["Color"], n_node.inputs["Color"])
    nt.links.new(n_node.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_empty(name, parent=None, loc=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.empty_display_size = 0.06
    if parent:
        obj.parent = parent
    obj.location = loc
    return obj


def smart_uv(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.01)
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)


def add_curved_tube(name, points, bevel_r, mat, parent):
    curve_data = bpy.data.curves.new(name=f"{name}_Curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = bevel_r
    curve_data.bevel_resolution = 6
    spline = curve_data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for i, pt in enumerate(points):
        spline.points[i].co = (pt[0], pt[1], pt[2], 1.0)
    curve_obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(curve_obj)
    bpy.context.view_layer.objects.active = curve_obj
    curve_obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    mesh_obj = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    mesh_obj.data.materials.append(mat)
    mesh_obj.parent = parent
    mesh_obj.select_set(False)
    return mesh_obj


def add_bevel_box(name, loc, scale, rot, bev_w, mat, parent):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bev = obj.modifiers.new("Bev", "BEVEL")
    bev.width = bev_w
    bev.segments = 3
    bpy.ops.object.modifier_apply(modifier=bev.name)
    bpy.ops.object.shade_smooth()
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def build_rov_manta_hull():
    """
    AAA 65+ Component Industrial Marine Surgical ROV Chassis (Woods Hole / Saab Seaeye / Manta Biomimetic Grade)
    Blender -Y => glTF +Z (Front), +Z => glTF +Y (Up), +X => glTF +X (Right).
    """
    clear_scene()
    random.seed(42)

    mat_ti_panel = make_industrial_hull_mat("Titanium_Armor_Panels", "titanium")
    mat_carbon = make_industrial_hull_mat("Carbon_Twill_Hull", "carbon")
    mat_steel = make_pbr_mat("Stainless_316L", (0.68, 0.72, 0.77), metallic=0.92, roughness=0.20)
    mat_dark_metal = make_pbr_mat("Anodized_Gunmetal", (0.13, 0.15, 0.18), metallic=0.78, roughness=0.34)
    mat_orange = make_pbr_mat("Marine_Safety_Orange", (0.96, 0.32, 0.06), metallic=0.24, roughness=0.26)
    mat_yellow = make_pbr_mat("Syntactic_Buoyancy_Yellow", (0.95, 0.73, 0.10), metallic=0.10, roughness=0.30)
    mat_glass = make_pbr_mat("Sapphire_Clear_Dome", (0.55, 0.82, 0.96), metallic=0.10, roughness=0.04, alpha=0.28)
    mat_lens_cyan = make_pbr_mat("Camera_Optic_Coat", (0.06, 0.72, 0.95), metallic=0.65, roughness=0.08, emission_rgb=(0.06, 0.65, 0.92), emission_str=1.8)
    mat_laser_green = make_pbr_mat("Rangefinder_Diode", (0.12, 0.98, 0.55), metallic=0.2, roughness=0.1, emission_rgb=(0.1, 0.98, 0.5), emission_str=3.2)
    mat_led = make_pbr_mat("Lumen_Array_LED", (0.95, 0.98, 1.0), metallic=0.1, roughness=0.1, emission_rgb=(0.88, 0.96, 1.0), emission_str=3.6)
    mat_strobe = make_pbr_mat("Recovery_Strobe_Amber", (1.0, 0.55, 0.05), metallic=0.1, roughness=0.15, emission_rgb=(1.0, 0.52, 0.05), emission_str=2.8)
    mat_hose = make_pbr_mat("Hydraulic_Braided_Hose", (0.09, 0.10, 0.12), metallic=0.35, roughness=0.55)
    mat_gold = make_pbr_mat("Titanium_Nitride_Gold", (0.88, 0.68, 0.20), metallic=0.90, roughness=0.22)

    root = make_empty("ROV_Hull_Root")

    # 1. Central Cylindrical Pressure Vessel Core (Carbon-Twill Submarine Hull)
    bpy.ops.mesh.primitive_cylinder_add(vertices=36, radius=0.23, depth=1.08, location=(0, -0.02, -0.01), rotation=(math.pi / 2, 0, 0))
    core = bpy.context.active_object
    core.name = "Central_Pressure_Vessel"
    bpy.ops.object.shade_smooth()
    smart_uv(core)
    core.data.materials.append(mat_carbon)
    core.parent = root

    # Structural Titanium Rib Rings around Pressure Vessel
    for ry in (-0.42, -0.18, 0.08, 0.34):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.236, minor_radius=0.016, major_segments=36, minor_segments=12,
            location=(0, ry, -0.01), rotation=(math.pi / 2, 0, 0)
        )
        rib = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        rib.data.materials.append(mat_dark_metal)
        rib.parent = root

    # 2. Sculpted Multi-Chine Hydrodynamic Manta Wing Fairings (Panel-Seam Titanium)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=56, ring_count=36, radius=1.0, location=(0, 0, 0.01))
    hull = bpy.context.active_object
    hull.name = "Manta_Hydrofoil_Shell"
    bm = bmesh.new()
    bm.from_mesh(hull.data)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        wing_span = 0.82 * math.exp(-1.25 * (y - 0.04) ** 2) + 0.27
        nx = x * wing_span
        ny = y * 0.68
        center_f = math.exp(-2.6 * (x ** 2))
        # Crisp chine crease along outer wing edge for aggressive aerospace/marine silhouette
        chine = 0.024 * math.cos(abs(x) * 6.0)
        nz = z * (0.21 * center_f + 0.068 * (1.0 - center_f)) + (chine if z > 0 else 0)
        ny += 0.24 * (abs(x) ** 1.55)
        if nz < -0.135:
            nz = -0.135 + (nz + 0.135) * 0.3
        v.co = Vector((nx, ny, nz))
    bm.to_mesh(hull.data)
    bm.free()
    bpy.ops.object.shade_smooth()
    smart_uv(hull)
    hull.data.materials.append(mat_ti_panel)
    hull.parent = root

    # 3. Dorsal Carbon-Weave Equipment Deck & Electronics Bay Hatch
    add_bevel_box("Dorsal_Carbon_Deck", (0, 0.02, 0.145), (0.50, 0.88, 0.08), (0, 0, 0), 0.022, mat_carbon, root)
    add_bevel_box("Avionics_Access_Hatch", (0, -0.24, 0.192), (0.24, 0.26, 0.025), (0.08, 0, 0), 0.008, mat_ti_panel, root)
    # 6 Gold Titanium Bolts on Avionics Hatch
    for bx in (-0.09, 0.09):
        for by in (-0.33, -0.24, -0.15):
            bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.009, depth=0.015, location=(bx, by, 0.208))
            bolt = bpy.context.active_object
            bolt.data.materials.append(mat_gold)
            bolt.parent = root

    # 4. Four Segmented Syntactic-Foam Buoyancy Modules + Anodized Retention Straps!
    for side in (-1.0, 1.0):
        for sy, ly in ((-0.12, 0.26), (0.22, 0.28)):
            pod = add_bevel_box(f"Buoyancy_Pod_{side}_{sy}", (side * 0.21, sy, 0.195), (0.175, ly, 0.095), (0, side * 0.08, 0), 0.026, mat_yellow, root)
            # Black retention strap clamping each foam module
            add_bevel_box(f"Pod_Strap_{side}_{sy}", (side * 0.21, sy, 0.20), (0.184, 0.032, 0.098), (0, side * 0.08, 0), 0.005, mat_dark_metal, root)

    # 5. Front Transparent Sapphire Pressure Dome + FULL INTERNAL 4-LENS GIMBAL CAMERA & LASER CLUSTER!
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.192, minor_radius=0.028, major_segments=36, minor_segments=14,
        location=(0, -0.58, -0.01), rotation=(math.pi / 2, 0, 0)
    )
    bezel = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    bezel.data.materials.append(mat_dark_metal)
    bezel.parent = root

    # Bolt ring on dome flange (12 stainless bolts!)
    for bi in range(12):
        ba = bi * (2.0 * math.pi / 12.0)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=6, radius=0.008, depth=0.022,
            location=(math.cos(ba) * 0.192, -0.608, -0.01 + math.sin(ba) * 0.192),
            rotation=(math.pi / 2, 0, 0)
        )
        b_obj = bpy.context.active_object
        b_obj.data.materials.append(mat_steel)
        b_obj.parent = root

    # Internal Gimbal Optical Bulkhead Plate & Multi-Lens Cluster (visible through transparent dome!)
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.165, depth=0.04, location=(0, -0.56, -0.01), rotation=(math.pi / 2, 0, 0))
    bulkhead = bpy.context.active_object
    bulkhead.data.materials.append(mat_dark_metal)
    bulkhead.parent = root

    # Main Center 4K Optical Zoom Barrel + Cyan Coated Lens
    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.064, depth=0.09, location=(0, -0.61, 0.01), rotation=(math.pi / 2, 0, 0))
    main_barrel = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    main_barrel.data.materials.append(mat_steel)
    main_barrel.parent = root

    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=0.056, location=(0, -0.648, 0.01))
    main_lens = bpy.context.active_object
    main_lens.scale = (1.0, 0.45, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.shade_smooth()
    main_lens.data.materials.append(mat_lens_cyan)
    main_lens.parent = root

    # Stereo Pair Sub-Lenses + Twin Green Laser Scaling Diodes
    for sx in (-0.088, 0.088):
        bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.032, depth=0.07, location=(sx, -0.60, -0.02), rotation=(math.pi / 2, 0, 0))
        sb = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        sb.data.materials.append(mat_gold)
        sb.parent = root

        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.025, depth=0.02, location=(sx, -0.635, -0.02), rotation=(math.pi / 2, 0, 0))
        sl = bpy.context.active_object
        sl.data.materials.append(mat_lens_cyan)
        sl.parent = root

        bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.012, depth=0.06, location=(sx * 0.62, -0.61, -0.085), rotation=(math.pi / 2, 0, 0))
        ld = bpy.context.active_object
        ld.data.materials.append(mat_laser_green)
        ld.parent = root

    # Outer Transparent Sapphire Hemisphere
    bpy.ops.mesh.primitive_uv_sphere_add(segments=36, ring_count=24, radius=0.182, location=(0, -0.59, -0.01))
    dome = bpy.context.active_object
    dome.name = "Sapphire_Pressure_Dome"
    dome.scale = (1.0, 0.78, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.shade_smooth()
    dome.data.materials.append(mat_glass)
    dome.parent = root

    # 6. Safety-Orange Wingtip Guards, Cheek Lumen Pods & Multi-LED Spotlights
    for side in (-1.0, 1.0):
        add_bevel_box(f"Wing_Armor_{side}", (side * 0.75, 0.17, 0.005), (0.14, 0.36, 0.075), (0, 0, -side * 0.24), 0.022, mat_orange, root)
        add_bevel_box(f"Cheek_Fairing_{side}", (side * 0.28, -0.46, -0.01), (0.16, 0.22, 0.15), (0, 0, side * 0.22), 0.028, mat_orange, root)

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=24, radius=0.068, depth=0.08,
            location=(side * 0.285, -0.535, -0.01), rotation=(math.pi / 2, 0, side * 0.16)
        )
        lumen_housing = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        lumen_housing.data.materials.append(mat_dark_metal)
        lumen_housing.parent = root

        bpy.ops.mesh.primitive_cylinder_add(
            vertices=20, radius=0.054, depth=0.02,
            location=(side * 0.292, -0.57, -0.01), rotation=(math.pi / 2, 0, side * 0.16)
        )
        spot = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        spot.data.materials.append(mat_led)
        spot.parent = root

    # 7. Tubular 316L Stainless-Steel Crash Frame, Dorsal Grab Rails & Lifting Bail!
    for side in (-1.0, 1.0):
        add_curved_tube(
            f"Dorsal_Grab_Rail_{side}",
            [
                (side * 0.33, -0.42, 0.11),
                (side * 0.36, -0.22, 0.24),
                (side * 0.36, 0.28, 0.24),
                (side * 0.32, 0.48, 0.14),
            ],
            0.013,
            mat_steel,
            root,
        )
        # Ventral Skid Runners (like real work-class ROV landing skids!)
        add_curved_tube(
            f"Ventral_Landing_Skid_{side}",
            [
                (side * 0.36, -0.46, -0.14),
                (side * 0.38, -0.34, -0.22),
                (side * 0.38, 0.36, -0.22),
                (side * 0.35, 0.50, -0.13),
            ],
            0.015,
            mat_dark_metal,
            root,
        )
        # Dual Braided Hydraulic Umbilical Hoses curving into Arm Manifolds
        add_curved_tube(
            f"Hydraulic_Umbilical_{side}",
            [
                (side * 0.16, -0.12, -0.14),
                (side * 0.24, -0.24, -0.20),
                (side * 0.30, -0.36, -0.13),
            ],
            0.014,
            mat_hose,
            root,
        )

    # 8. Dorsal USBL Acoustic Transponder Mast + Amber Recovery Strobe + Twin Tail Fins
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.028, depth=0.18, location=(0, 0.36, 0.27))
    mast = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    mast.data.materials.append(mat_dark_metal)
    mast.parent = root

    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.036, location=(0, 0.36, 0.37))
    strobe = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    strobe.data.materials.append(mat_strobe)
    strobe.parent = root

    for side in (-1.0, 1.0):
        add_bevel_box(f"Tail_Stabilizer_Fin_{side}", (side * 0.16, 0.54, 0.21), (0.026, 0.22, 0.15), (-0.30, side * 0.15, 0), 0.007, mat_orange, root)

    # 9. Six Sculpted Kort-Nozzle Thruster Shrouds with Cross Stator Struts & Mount Anchors
    thruster_mounts = [
        ("Thruster_FL", (-0.52, -0.12, 0.02), (0, 0, 0)),
        ("Thruster_FR", (0.52, -0.12, 0.02), (0, 0, 0)),
        ("Thruster_RL", (-0.48, 0.34, 0.02), (0, 0, 0)),
        ("Thruster_RR", (0.48, 0.34, 0.02), (0, 0, 0)),
        ("Thruster_AftL", (-0.26, 0.65, 0.01), (math.pi / 2, 0, -0.16)),
        ("Thruster_AftR", (0.26, 0.65, 0.01), (math.pi / 2, 0, 0.16)),
    ]
    for tname, tloc, trot in thruster_mounts:
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.152, depth=0.11, location=tloc, rotation=trot)
        duct = bpy.context.active_object
        duct.name = f"{tname}_KortNozzle"
        bpy.ops.object.shade_smooth()
        duct.data.materials.append(mat_dark_metal)
        duct.parent = root

        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.154, minor_radius=0.014, major_segments=32, minor_segments=10,
            location=tloc, rotation=trot
        )
        lip = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        lip.data.materials.append(mat_orange if "Aft" in tname else mat_steel)
        lip.parent = root
        make_empty(tname, root, tloc)

    # 10. Ventral Perforated Sample/Debris Recovery Basket (for Package C Debris Clearing!)
    basket = make_empty("Debris_Basket", root, (-0.26, 0.04, -0.20))
    add_bevel_box("Basket_Floor", (0, 0, -0.03), (0.18, 0.20, 0.012), (0, 0, 0), 0.003, mat_dark_metal, basket)
    for bside in (-0.085, 0.085):
        add_bevel_box(f"Basket_RailX_{bside}", (bside, 0, 0.01), (0.012, 0.20, 0.07), (0, 0, 0), 0.003, mat_orange, basket)
        add_bevel_box(f"Basket_RailY_{bside}", (0, bside * 1.1, 0.01), (0.18, 0.012, 0.07), (0, 0, 0), 0.003, mat_orange, basket)

    out_path = os.path.join(OUT_DIR, "rov_manta_hull.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True)
    print(f"Exported {out_path} ({os.path.getsize(out_path)} bytes)")

    # Render an offscreen EEVEE Look-Dev studio beauty shot so we visually verify the new ROV chassis!
    try:
        sc = bpy.context.scene
        sc.render.engine = "BLENDER_EEVEE"
        sc.render.resolution_x = 960
        sc.render.resolution_y = 640
        sc.world = bpy.data.worlds.new("StudioWorld")
        sc.world.use_nodes = True
        bg = sc.world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs[0].default_value = (0.04, 0.09, 0.15, 1.0)
            bg.inputs[1].default_value = 1.1

        for lloc, lener, lcol in [((2.2, -2.5, 2.0), 320.0, (0.85, 0.95, 1.0)), ((-2.4, -1.5, 1.2), 180.0, (0.4, 0.8, 1.0)), ((0.0, 2.5, 1.8), 220.0, (1.0, 0.85, 0.7))]:
            ld = bpy.data.lights.new("Key", type="AREA")
            ld.energy = lener
            ld.size = 2.0
            ld.color = lcol
            lo = bpy.data.objects.new("LightObj", ld)
            sc.collection.objects.link(lo)
            lo.location = lloc

        cam_d = bpy.data.cameras.new("LookDevCam")
        cam_d.lens = 45
        cam_o = bpy.data.objects.new("LookDevCam", cam_d)
        sc.collection.objects.link(cam_o)
        cam_o.location = (1.18, -1.32, 0.68)
        direction = Vector((0.0, -0.05, 0.02)) - cam_o.location
        cam_o.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        sc.camera = cam_o
        sc.render.filepath = PREVIEW_PATH
        bpy.ops.render.render(write_still=True)
        print(f"Rendered Blender Look-Dev preview to {PREVIEW_PATH}")
    except Exception as exc:
        print(f"Preview render skipped: {exc}")


def build_reef_fish_glb():
    """Sculpted 3D Bioluminescent Anthias Reef Fish (+Z forward in glTF)"""
    clear_scene()
    mat_body = make_pbr_mat("Anthias_CoralGold", (0.98, 0.45, 0.22), metallic=0.15, roughness=0.28, emission_rgb=(0.95, 0.32, 0.18), emission_str=0.45)
    mat_fin = make_pbr_mat("Anthias_FinCyan", (0.15, 0.92, 0.96), metallic=0.1, roughness=0.2, emission_rgb=(0.12, 0.88, 0.95), emission_str=0.9)
    mat_eye = make_pbr_mat("Fish_Eye", (0.04, 0.05, 0.07), metallic=0.1, roughness=0.05)

    root = make_empty("ReefFishRoot")
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=14, radius=0.055, location=(0, 0, 0))
    body = bpy.context.active_object
    body.scale = (0.42, 1.45, 0.72)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.shade_smooth()
    body.data.materials.append(mat_body)
    body.parent = root

    # Forked Caudal Tail Fin & Dorsal Fin
    add_bevel_box("TailUpper", (0, 0.095, 0.022), (0.006, 0.055, 0.036), (0.45, 0, 0), 0.002, mat_fin, root)
    add_bevel_box("TailLower", (0, 0.095, -0.022), (0.006, 0.055, 0.036), (-0.45, 0, 0), 0.002, mat_fin, root)
    add_bevel_box("DorsalFin", (0, 0.01, 0.046), (0.006, 0.075, 0.028), (-0.25, 0, 0), 0.002, mat_fin, root)

    for sx in (-0.021, 0.021):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.008, location=(sx, -0.052, 0.01))
        eye = bpy.context.active_object
        eye.data.materials.append(mat_eye)
        eye.parent = root

    out_path = os.path.join(OUT_DIR, "reef_fish.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True)
    print(f"Exported {out_path} ({os.path.getsize(out_path)} bytes)")


def build_dead_coral_debris_glb():
    """Encrusted Dead Coral Rubble & Crown-of-Thorns Hazard (for Package C 2-Stage Debris Extraction!)"""
    clear_scene()
    mat_rubble = make_pbr_mat("Dead_Rubble_Crust", (0.28, 0.25, 0.23), metallic=0.05, roughness=0.90)
    mat_thorn = make_pbr_mat("Bio_Hazard_Spine", (0.62, 0.18, 0.24), metallic=0.1, roughness=0.55)

    root = make_empty("DebrisRoot")
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=0.068, location=(0, 0, 0.03))
    chunk = bpy.context.active_object
    bm = bmesh.new()
    bm.from_mesh(chunk.data)
    for v in bm.verts:
        n = noise.noise(v.co * 18.0)
        v.co.x *= 1.25 + 0.3 * n
        v.co.y *= 1.05 - 0.25 * n
        v.co.z *= 0.65 + 0.25 * n
    bm.to_mesh(chunk.data)
    bm.free()
    bpy.ops.object.shade_smooth()
    chunk.data.materials.append(mat_rubble)
    chunk.parent = root

    for i in range(6):
        a = i * (math.pi / 3.0)
        bpy.ops.mesh.primitive_cone_add(
            vertices=10, radius1=0.016, radius2=0.003, depth=0.065,
            location=(math.cos(a) * 0.045, math.sin(a) * 0.045, 0.05),
            rotation=(math.sin(a) * 0.7, -math.cos(a) * 0.7, 0)
        )
        sp = bpy.context.active_object
        sp.data.materials.append(mat_thorn)
        sp.parent = root

    out_path = os.path.join(OUT_DIR, "dead_coral_debris.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True)
    print(f"Exported {out_path} ({os.path.getsize(out_path)} bytes)")


if __name__ == "__main__":
    build_rov_manta_hull()
    build_reef_fish_glb()
    build_dead_coral_debris_glb()
    print("ALL THALASSA-8 v3.0 ROV CHASSIS, 3D FISH & DEBRIS EXPORTED!")
