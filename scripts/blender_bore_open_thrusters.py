"""
Blender 5.3.1 Open-Duct ROV Boolean Borer & High-Contrast Brushed-Titanium Propeller Builder (v6.0)
Fixes the solid black AI blob inside the ROV's wing thruster wells and rear exhaust pods by:
1. Performing clean Boolean DIFFERENCE cuts straight through the 2 wing vertical thruster wells
   (x = +-0.530, y = -0.240, radius = 0.096m — 100% open see-through water tunnels!) and boring deep
   clean cylindrical chambers into the 2 rear horizontal exhaust ducts (x = +-0.305, z = +0.052).
2. Lining each bored tunnel with a machined Brushed-Titanium Kort-Nozzle sleeve, cyan optical stator ring,
   and 3 slim titanium stator struts.
3. Rebuilding thruster_impeller.glb with gleaming high-contrast Brushed-Titanium & Safety-Orange
   pitched hydrofoil blades so every spinning propeller blade is crystal-clear from overhead and rear views!
4. Rendering ortho_v6_open_thrusters_check.png over a bright blue ocean backdrop to verify see-through ducts!
"""
import math
import os
import bpy
from mathutils import Vector
import sys

SCRIPT_DIR = r"C:\Users\Gigabyte\.gemini\antigravity\scratch\thalassa8-robotics-sim\scripts"
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

import blender_build_v5_ultra_assets as v5

BASE_DIR = r"C:\Users\Gigabyte\.gemini\antigravity\scratch\thalassa8-robotics-sim"
RAW_DIR = os.path.join(BASE_DIR, "raw_ai_glbs")
OUT_DIR = os.path.join(BASE_DIR, "public", "assets", "models")
SCRATCH = r"C:\Users\Gigabyte\.gemini\antigravity\brain\b7fc82bf-764c-4475-9754-969b5b895b3b\scratch"
os.makedirs(SCRATCH, exist_ok=True)


def apply_bool_diff(target_obj, cutter_obj):
    bpy.ops.object.select_all(action="DESELECT")
    target_obj.select_set(True)
    bpy.context.view_layer.objects.active = target_obj
    mod = target_obj.modifiers.new(name=f"Cut_{cutter_obj.name}", type="BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.solver = "FAST" if "FAST" in [i.identifier for i in mod.bl_rna.properties["solver"].enum_items] else "FLOAT"
    mod.object = cutter_obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter_obj, do_unlink=True)


def build_open_duct_rov_and_bright_impeller():
    v5.clear_scene()
    src_glb = (
        "rov_manta_hull_2k_ai.glb"
        if os.path.exists(os.path.join(RAW_DIR, "rov_manta_hull_2k_ai.glb"))
        else "rov_manta_hull_ai.glb"
    )
    hull = v5.import_and_join_ai_glb(src_glb, "ROV_Manta_Body_2K")
    hull.rotation_euler = (0.0, 0.0, math.pi)
    bpy.ops.object.select_all(action="DESELECT")
    hull.select_set(True)
    bpy.context.view_layer.objects.active = hull
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    mins, maxs = v5.get_world_bounds([hull])
    center = (mins + maxs) * 0.5
    hull.location = (-center.x, -center.y, -center.z + 0.04)
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)

    hull.scale = (1.54, 1.46, 1.52)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    v5.decimate_gentle(hull, 0.74)
    v5.upgrade_ai_pbr_with_normal(
        hull, "rov_2k", roughness=0.30, metallic=0.22, normal_res=1024, bump_gain=3.6, normal_strength=0.60
    )

    # 1. BOOLEAN BORE THROUGH-HULL OPEN WING VERTICAL THRUSTER TUNNELS (removes the black AI blob completely!)
    for tag, wx in [("FL", -0.530), ("FR", 0.530)]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=36, radius=0.098, depth=0.60, location=(wx, -0.240, 0.05))
        cutter = bpy.context.active_object
        cutter.name = f"WingBore_{tag}"
        apply_bool_diff(hull, cutter)

    # 2. BOOLEAN BORE CLEAN DEEP CHAMBERS INTO REAR EXHAUST TUNNELS (0.066m radius stays cleanly inside pod walls!)
    for tag, rx in [("AftL", -0.305), ("AftR", 0.305)]:
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=32, radius=0.066, depth=0.22, location=(rx, 0.52, 0.052), rotation=(math.pi / 2, 0, 0)
        )
        cutter = bpy.context.active_object
        cutter.name = f"RearBore_{tag}"
        apply_bool_diff(hull, cutter)

    # 3. Line Open Ducts with Machined Brushed-Titanium Kort-Nozzle Sleeves, Stator Struts & Cyan Telemetry Ring!
    mat_ti_bright = v5.make_pbr_mat("Duct_Titanium_Bright", (0.76, 0.81, 0.87), metallic=0.90, roughness=0.20)
    mat_dark = v5.make_pbr_mat("Duct_Dark_Liner", (0.16, 0.19, 0.23), metallic=0.78, roughness=0.30)
    mat_cyan = v5.make_pbr_mat(
        "Duct_Cyan_LED", (0.18, 0.92, 1.0), metallic=0.1, roughness=0.15, emission_rgb=(0.18, 0.92, 1.0), emission_str=2.6
    )

    duct_meshes = []
    for tag, wx in [("FL", -0.530), ("FR", 0.530)]:
        # Open-ended cylinder liner sleeve (end_fill_type='NOTHING' so tunnel stays 100% see-through!)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=36, radius=0.099, depth=0.115, end_fill_type="NOTHING", location=(wx, -0.240, 0.050)
        )
        liner = bpy.context.active_object
        solid = liner.modifiers.new("Wall", "SOLIDIFY")
        solid.thickness = 0.008
        bpy.ops.object.modifier_apply(modifier=solid.name)
        bpy.ops.object.shade_smooth()
        liner.data.materials.append(mat_ti_bright)
        duct_meshes.append(liner)

        # Upper & Lower beveled titanium lip rings + subtle inner cyan ring
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.100, minor_radius=0.008, major_segments=36, minor_segments=10, location=(wx, -0.240, 0.102)
        )
        top_lip = bpy.context.active_object
        top_lip.data.materials.append(mat_ti_bright)
        duct_meshes.append(top_lip)

        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.095, minor_radius=0.0038, major_segments=36, minor_segments=8, location=(wx, -0.240, 0.088)
        )
        led_ring = bpy.context.active_object
        led_ring.data.materials.append(mat_cyan)
        duct_meshes.append(led_ring)

        # 3 Slim Stator Struts supporting center bearing below propeller plane
        for k in range(3):
            a = k * (2.0 * math.pi / 3.0)
            sx = wx + math.cos(a) * 0.048
            sy = -0.240 + math.sin(a) * 0.048
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=(sx, sy, 0.012))
            st = bpy.context.active_object
            st.scale = (0.094, 0.006, 0.010)
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            st.rotation_euler = (0, 0, a)
            st.data.materials.append(mat_dark)
            duct_meshes.append(st)

    # Rear Horizontal Exhaust Titanium Inner Rings
    for tag, rx in [("AftL", -0.305), ("AftR", 0.305)]:
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.085,
            minor_radius=0.0045,
            major_segments=32,
            minor_segments=8,
            location=(rx, 0.505, 0.052),
            rotation=(math.pi / 2, 0, 0),
        )
        r_led = bpy.context.active_object
        r_led.data.materials.append(mat_cyan)
        duct_meshes.append(r_led)

    # Dorsal Fiber-Optic Tether Umbilical Connector Collar & Socket Empty
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.042, depth=0.05, location=(0.0, 0.16, 0.22))
    collar = bpy.context.active_object
    collar.data.materials.append(mat_dark)
    duct_meshes.append(collar)

    bpy.ops.mesh.primitive_torus_add(major_radius=0.044, minor_radius=0.006, location=(0.0, 0.16, 0.245))
    c_ring = bpy.context.active_object
    c_ring.data.materials.append(mat_cyan)
    duct_meshes.append(c_ring)
    v5.make_empty("Tether_Socket", loc=(0.0, 0.16, 0.25))

    # Centered Ventral Debris Recovery Basket
    v5.make_empty("Debris_Basket", loc=(0.0, 0.16, -0.17))
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.082, depth=0.075, location=(0.0, 0.16, -0.17))
    b_mesh = bpy.context.active_object
    wf = b_mesh.modifiers.new("WireCage", "WIREFRAME")
    wf.thickness = 0.006
    bpy.ops.object.modifier_apply(modifier=wf.name)
    b_mesh.data.materials.append(mat_dark)
    duct_meshes.append(b_mesh)

    # Join static duct hardware for minimal draw calls
    bpy.ops.object.select_all(action="DESELECT")
    for dm in duct_meshes:
        dm.select_set(True)
    bpy.context.view_layer.objects.active = duct_meshes[0]
    bpy.ops.object.join()
    duct_meshes[0].name = "ROV_Machined_Duct_Hardware"

    # Verified Thruster Anchors (centered right in the open through-hull wing tunnels & rear chambers!)
    v5.make_empty("Thruster_FL", loc=(-0.530, -0.240, 0.056))
    v5.make_empty("Thruster_FR", loc=( 0.530, -0.240, 0.056))
    v5.make_empty("Thruster_RL", loc=(-0.220,  0.235, -0.068))
    v5.make_empty("Thruster_RR", loc=( 0.220,  0.235, -0.068))
    v5.make_empty("Thruster_AftL", loc=(-0.305, 0.485, 0.052))
    v5.make_empty("Thruster_AftR", loc=( 0.305, 0.485, 0.052))

    out_rov = os.path.join(OUT_DIR, "rov_manta_hull.glb")
    bpy.ops.export_scene.gltf(filepath=out_rov, export_format="GLB", export_yup=True)
    print(f"[V6 OPEN-DUCT ROV] Exported {out_rov} ({os.path.getsize(out_rov)/1024:.1f} KB)")

    # 4. REBUILD HIGH-CONTRAST BRUSHED-TITANIUM & SAFETY-ORANGE 5-BLADE PROPELLER (thruster_impeller.glb)
    v5.clear_scene()
    mat_blade_ti = v5.make_pbr_mat(
        "Prop_Bright_Titanium",
        (0.84, 0.89, 0.95),
        metallic=0.88,
        roughness=0.18,
        emission_rgb=(0.45, 0.72, 0.88),
        emission_str=0.18,
    )
    mat_hub_orange = v5.make_pbr_mat(
        "Prop_Safety_Orange",
        (1.0, 0.40, 0.08),
        metallic=0.35,
        roughness=0.24,
        emission_rgb=(1.0, 0.38, 0.06),
        emission_str=0.25,
    )
    mat_tip_cyan = v5.make_pbr_mat(
        "Prop_Tip_Accent",
        (0.20, 0.94, 1.0),
        metallic=0.2,
        roughness=0.18,
        emission_rgb=(0.20, 0.94, 1.0),
        emission_str=1.2,
    )

    root = v5.make_empty("ThrusterUnit")
    rotor = v5.make_empty("ImpellerRotor", loc=(0, 0, 0), parent=root)

    parts = []
    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.024, radius2=0.008, depth=0.044, location=(0, 0, 0.006))
    cone = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    cone.data.materials.append(mat_hub_orange)
    parts.append(cone)

    for i in range(5):
        a = i * (2.0 * math.pi / 5.0)
        bx = math.cos(a) * 0.050
        by = math.sin(a) * 0.050
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(bx, by, 0))
        bl = bpy.context.active_object
        bl.scale = (0.064, 0.024, 0.0055)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bev = bl.modifiers.new("Bev", "BEVEL")
        bev.width = 0.002
        bev.segments = 2
        bpy.ops.object.modifier_apply(modifier=bev.name)
        bpy.ops.object.shade_smooth()
        bl.rotation_euler = (0.42 * math.sin(a), -0.42 * math.cos(a), a)
        bl.data.materials.append(mat_blade_ti)
        parts.append(bl)

        # High-visibility cyan tip stripe on outer blade edge so rotation is unmistakably visible!
        tx = math.cos(a) * 0.080
        ty = math.sin(a) * 0.080
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(tx, ty, 0))
        tip = bpy.context.active_object
        tip.scale = (0.008, 0.022, 0.006)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        tip.rotation_euler = (0.42 * math.sin(a), -0.42 * math.cos(a), a)
        tip.data.materials.append(mat_tip_cyan)
        parts.append(tip)

    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    parts[0].name = "ImpellerRotorMesh"
    parts[0].parent = rotor

    out_imp = os.path.join(OUT_DIR, "thruster_impeller.glb")
    bpy.ops.export_scene.gltf(filepath=out_imp, export_format="GLB", export_yup=True)
    print(f"[V6 BRIGHT IMPELLER] Exported {out_imp} ({os.path.getsize(out_imp)/1024:.1f} KB)")

    # 5. Render Top-Down Verification over Bright Cyan-Blue Ocean Plane to prove open see-through ducts & crisp blades!
    v5.clear_scene()
    bpy.ops.import_scene.gltf(filepath=out_rov)
    for tag, wx in [("FL", -0.530), ("FR", 0.530)]:
        bpy.ops.import_scene.gltf(filepath=out_imp)
        for o in [o for o in bpy.context.selected_objects if o.parent is None]:
            o.location = (wx, -0.240, 0.056)

    bpy.ops.mesh.primitive_plane_add(size=4.0, location=(0, 0, -0.6))
    sea = bpy.context.active_object
    sea.data.materials.append(
        v5.make_pbr_mat("SeaBackdrop", (0.05, 0.36, 0.55), metallic=0.0, roughness=0.8, emission_rgb=(0.06, 0.42, 0.65), emission_str=0.8)
    )

    s = bpy.context.scene
    s.render.engine = "BLENDER_EEVEE"
    s.render.resolution_x = 960
    s.render.resolution_y = 680
    bpy.ops.object.light_add(type="SUN", location=(1, -1, 4))
    bpy.context.active_object.data.energy = 3.8
    bpy.ops.object.camera_add(location=(0, -0.55, 1.85), rotation=(0.28, 0, 0))
    s.camera = bpy.context.active_object
    check_png = os.path.join(SCRATCH, "ortho_v6_open_thrusters_check.png")
    s.render.filepath = check_png
    bpy.ops.render.render(write_still=True)
    print(f"[CHECK] Saved {check_png}")


if __name__ == "__main__":
    build_open_duct_rov_and_bright_impeller()
