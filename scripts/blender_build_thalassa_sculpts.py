"""
Blender 5.3.1 High-Detail Biomimetic & Organic PBR Sculpt Builder for THALASSA-8 (v2.0 Rich PBR Reef Edition)
Upgrades coral_reef_outcrop.glb from flat white clay to rich procedural-baked 512x512 Albedo + Tangent Normal Map
PBR textures + deep-sea marine biodiversity (labyrinth brain corals, radial septa table corals with coralline purple rims,
amber tube sponges, crimson sea-fan gorgonians, and volcanic basalt crust) so zero surfaces blow out to flat white!
"""
import array
import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, noise

OUT_DIR = r"C:\Users\Gigabyte\.gemini\antigravity\scratch\thalassa8-robotics-sim\public\assets\models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in list(bpy.data.meshes):
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)
    for img in list(bpy.data.images):
        if img.users == 0:
            bpy.data.images.remove(img)


def make_pbr_mat(name, base_rgb, metallic=0.2, roughness=0.45, emission_rgb=None, emission_str=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_rgb, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission_rgb and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission_rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_str
    return mat


def make_textured_coral_mat(name: str, mode: str, roughness=0.78):
    """
    Generates a packed 256x256 procedural PBR Albedo + Tangent-Space Normal Map directly in Blender memory
    so glTF 2.0 exports authentic high-frequency coral pores, brain-coral grooves, radial septa & coralline algae!
    """
    size = 256
    albedo_img = bpy.data.images.new(f"{name}_Albedo", width=size, height=size, alpha=False)
    norm_img = bpy.data.images.new(f"{name}_Normal", width=size, height=size, alpha=False)
    norm_img.colorspace_settings.name = "Non-Color"

    alb_px = array.array("f", [0.0] * (size * size * 4))
    nrm_px = array.array("f", [0.0] * (size * size * 4))
    heights = [0.0] * (size * size)

    for y in range(size):
        v = y / size
        for x in range(size):
            u = x / size
            idx = y * size + x
            p = Vector((u * 8.0, v * 8.0, 0.35))

            if mode == "brain":
                # Meandroid labyrinth grooves: warm golden-amber ridges + deep umber-terracotta valleys
                w = math.sin(u * 38.0 + 2.4 * noise.noise(p * 1.4)) * math.cos(v * 38.0 + 2.4 * noise.noise(p * 1.6 + Vector((3, 1, 0))))
                ridge = 0.5 + 0.5 * math.sin(w * 4.2)
                pores = 0.5 + 0.5 * math.sin(u * 150.0) * math.cos(v * 150.0)
                h = ridge * 0.82 + pores * 0.18
                r = 0.30 + 0.46 * ridge
                g = 0.19 + 0.35 * ridge
                b = 0.13 + 0.21 * ridge
            elif mode == "table":
                # Radial calcareous septa ribs + warm sandy-tan limestone + rose-purple coralline outer rim
                du = u - 0.5
                dv = v - 0.5
                rad = min(1.0, math.hypot(du, dv) * 2.0)
                ang = math.atan2(dv, du)
                ribs = 0.5 + 0.5 * math.sin(ang * 44.0 + noise.noise(p * 2.2) * 2.0)
                pores = 0.5 + 0.5 * noise.noise(Vector((u * 42.0, v * 42.0, 0.7)))
                h = ribs * 0.65 + pores * 0.35
                # Center weathered sandy-ochre -> outer rose-violet coralline crust
                coralline = max(0.0, min(1.0, (rad - 0.42) * 1.9))
                base_r = 0.48 + 0.20 * h
                base_g = 0.41 + 0.17 * h
                base_b = 0.33 + 0.13 * h
                rim_r = 0.46 + 0.16 * h
                rim_g = 0.23 + 0.10 * h
                rim_b = 0.38 + 0.16 * h
                r = base_r * (1.0 - coralline) + rim_r * coralline
                g = base_g * (1.0 - coralline) + rim_g * coralline
                b = base_b * (1.0 - coralline) + rim_b * coralline
            elif mode == "limestone":
                # Porous weathered reef limestone with olive-ochre & purple coralline algae patches (NEVER chalk white!)
                n_macro = 0.5 + 0.5 * noise.noise(p * 1.2)
                n_mid = 0.5 + 0.5 * noise.noise(p * 3.8)
                n_pore = 0.5 + 0.5 * noise.noise(Vector((u * 36.0, v * 36.0, 1.3)))
                h = n_mid * 0.55 + n_pore * 0.45
                algae = max(0.0, min(1.0, (n_macro - 0.48) * 2.6))
                r = (0.38 + 0.22 * h) * (1.0 - algae * 0.45) + 0.34 * algae * 0.45
                g = (0.34 + 0.19 * h) * (1.0 - algae * 0.45) + 0.20 * algae * 0.45
                b = (0.28 + 0.15 * h) * (1.0 - algae * 0.45) + 0.33 * algae * 0.45
            else:
                # Volcanic dark basalt with deep marine sediment & purple-teal encrusting coralline spots
                n_macro = 0.5 + 0.5 * noise.noise(p * 1.5)
                n_fine = 0.5 + 0.5 * noise.noise(Vector((u * 28.0, v * 28.0, 2.1)))
                h = n_macro * 0.6 + n_fine * 0.4
                crust = max(0.0, min(1.0, (n_macro - 0.58) * 3.2))
                r = 0.10 + 0.11 * h + 0.16 * crust
                g = 0.12 + 0.11 * h + 0.07 * crust
                b = 0.15 + 0.12 * h + 0.16 * crust

            heights[idx] = h
            p4 = idx * 4
            alb_px[p4] = r
            alb_px[p4 + 1] = g
            alb_px[p4 + 2] = b
            alb_px[p4 + 3] = 1.0

    # Compute tangent-space normals from heightfield
    strength = 2.6
    for y in range(size):
        ym = (y - 1) % size
        yp = (y + 1) % size
        for x in range(size):
            xm = (x - 1) % size
            xp = (x + 1) % size
            dx = (heights[y * size + xp] - heights[y * size + xm]) * strength
            dy = (heights[yp * size + x] - heights[ym * size + x]) * strength
            nx, ny, nz = -dx, -dy, 1.0
            inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            p4 = (y * size + x) * 4
            nrm_px[p4] = nx * inv * 0.5 + 0.5
            nrm_px[p4 + 1] = ny * inv * 0.5 + 0.5
            nrm_px[p4 + 2] = nz * inv * 0.5 + 0.5
            nrm_px[p4 + 3] = 1.0

    albedo_img.pixels.foreach_set(alb_px)
    albedo_img.pack()
    norm_img.pixels.foreach_set(nrm_px)
    norm_img.pack()

    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = 0.03

    tex_alb = nt.nodes.new("ShaderNodeTexImage")
    tex_alb.image = albedo_img
    nt.links.new(tex_alb.outputs["Color"], bsdf.inputs["Base Color"])

    tex_nrm = nt.nodes.new("ShaderNodeTexImage")
    tex_nrm.image = norm_img
    nrm_node = nt.nodes.new("ShaderNodeNormalMap")
    nrm_node.inputs["Strength"].default_value = 1.15
    nt.links.new(tex_nrm.outputs["Color"], nrm_node.inputs["Color"])
    nt.links.new(nrm_node.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_empty(name, parent=None, loc=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.empty_display_size = 0.08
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


def build_rov_manta_hull():
    clear_scene()
    random.seed(42)

    mat_white = make_pbr_mat("Marine_White_Ti", (0.82, 0.86, 0.90), metallic=0.32, roughness=0.30)
    mat_carbon = make_pbr_mat("Carbon_Weave", (0.11, 0.13, 0.16), metallic=0.45, roughness=0.34)
    mat_orange = make_pbr_mat("Safety_Orange_Trim", (0.96, 0.34, 0.07), metallic=0.22, roughness=0.28)
    mat_yellow = make_pbr_mat("Syntactic_Foam_Yellow", (0.94, 0.74, 0.12), metallic=0.12, roughness=0.34)
    mat_glass = make_pbr_mat("Sapphire_Dome", (0.05, 0.14, 0.23), metallic=0.85, roughness=0.06)
    mat_lens = make_pbr_mat("Optical_Lens", (0.08, 0.75, 0.95), metallic=0.5, roughness=0.1, emission_rgb=(0.08, 0.75, 0.95), emission_str=1.5)
    mat_led = make_pbr_mat("Spotlight_LED", (0.95, 0.98, 1.0), metallic=0.1, roughness=0.1, emission_rgb=(0.85, 0.95, 1.0), emission_str=3.0)

    root = make_empty("ROV_Hull_Root")

    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, radius=1.0, location=(0, 0, 0))
    hull = bpy.context.active_object
    hull.name = "Manta_Main_Shell"
    bm = bmesh.new()
    bm.from_mesh(hull.data)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        wing_span = 0.80 * math.exp(-1.2 * (y - 0.05) ** 2) + 0.28
        nx = x * wing_span
        ny = y * 0.68
        center_factor = math.exp(-2.8 * (x ** 2))
        nz = z * (0.23 * center_factor + 0.075 * (1.0 - center_factor))
        ny += 0.22 * (abs(x) ** 1.6)
        if nz < -0.14:
            nz = -0.14 + (nz + 0.14) * 0.35
        v.co = Vector((nx, ny, nz))
    bm.to_mesh(hull.data)
    bm.free()
    sub = hull.modifiers.new("Subsurf", "SUBSURF")
    sub.levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)
    bpy.ops.object.shade_smooth()
    hull.data.materials.append(mat_white)
    hull.parent = root

    bpy.ops.mesh.primitive_uv_sphere_add(segments=36, ring_count=24, radius=1.0, location=(0, 0.02, 0.035))
    spine = bpy.context.active_object
    spine.name = "Carbon_Dorsal_Spine"
    spine.scale = (0.38, 0.62, 0.21)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.shade_smooth()
    spine.data.materials.append(mat_carbon)
    spine.parent = root

    for sx in (-0.155, 0.155):
        for sy, ly in ((-0.16, 0.23), (0.17, 0.24)):
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=(sx, sy, 0.185))
            pod = bpy.context.active_object
            pod.scale = (0.19, ly, 0.085)
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            bev = pod.modifiers.new("Bev", "BEVEL")
            bev.width = 0.028
            bev.segments = 3
            bpy.ops.object.modifier_apply(modifier=bev.name)
            bpy.ops.object.shade_smooth()
            pod.data.materials.append(mat_yellow)
            pod.parent = root

    for side in (-1.0, 1.0):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=1.0, location=(side * 0.74, 0.16, 0.0))
        tip = bpy.context.active_object
        tip.scale = (0.11, 0.24, 0.055)
        tip.rotation_euler = (0, 0, -side * 0.28)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bpy.ops.object.shade_smooth()
        tip.data.materials.append(mat_orange)
        tip.parent = root

        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.095, minor_radius=0.026, major_segments=28, minor_segments=12,
            location=(side * 0.27, -0.52, -0.01), rotation=(math.pi / 2, 0, side * 0.22)
        )
        cheek = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        cheek.data.materials.append(mat_orange)
        cheek.parent = root

        bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.058, location=(side * 0.27, -0.53, -0.01))
        spot = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        spot.data.materials.append(mat_led)
        spot.parent = root

    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.185, minor_radius=0.026, major_segments=36, minor_segments=14,
        location=(0, -0.62, -0.01), rotation=(math.pi / 2, 0, 0)
    )
    bezel = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    bezel.data.materials.append(mat_carbon)
    bezel.parent = root

    bpy.ops.mesh.primitive_uv_sphere_add(segments=36, ring_count=24, radius=0.175, location=(0, -0.63, -0.01))
    dome = bpy.context.active_object
    dome.scale = (1.0, 0.72, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.shade_smooth()
    dome.data.materials.append(mat_glass)
    dome.parent = root

    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.068, depth=0.05, location=(0, -0.71, -0.01), rotation=(math.pi / 2, 0, 0))
    cam = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    cam.data.materials.append(mat_lens)
    cam.parent = root

    thruster_mounts = [
        ("Thruster_FL", (-0.52, -0.12, 0.02), (0, 0, 0)),
        ("Thruster_FR", (0.52, -0.12, 0.02), (0, 0, 0)),
        ("Thruster_RL", (-0.48, 0.34, 0.02), (0, 0, 0)),
        ("Thruster_RR", (0.48, 0.34, 0.02), (0, 0, 0)),
        ("Thruster_AftL", (-0.28, 0.64, 0.01), (math.pi / 2, 0, -0.18)),
        ("Thruster_AftR", (0.28, 0.64, 0.01), (math.pi / 2, 0, 0.18)),
    ]
    for tname, tloc, trot in thruster_mounts:
        bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.148, depth=0.09, location=tloc, rotation=trot)
        duct = bpy.context.active_object
        duct.name = f"{tname}_Cowling"
        bpy.ops.object.shade_smooth()
        duct.data.materials.append(mat_carbon)
        duct.parent = root
        make_empty(tname, root, tloc)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0.52, 0.24))
    fin = bpy.context.active_object
    fin.scale = (0.032, 0.22, 0.16)
    fin.rotation_euler = (-0.32, 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bev = fin.modifiers.new("Bev", "BEVEL")
    bev.width = 0.01
    bpy.ops.object.modifier_apply(modifier=bev.name)
    bpy.ops.object.shade_smooth()
    fin.data.materials.append(mat_orange)
    fin.parent = root

    out_path = os.path.join(OUT_DIR, "rov_manta_hull.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True)
    print(f"Exported {out_path} ({os.path.getsize(out_path)} bytes)")


def add_tube_sponge_cluster(parent, center_loc, mat_sponge):
    cx, cy, cz = center_loc
    for i in range(4):
        ang = i * 1.57 + 0.4
        ox = cx + math.cos(ang) * 0.065
        oy = cy + math.sin(ang) * 0.065
        h = 0.16 + (i % 3) * 0.055
        r = 0.032 + (i % 2) * 0.008
        bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=r, depth=h, location=(ox, oy, cz + h * 0.45))
        tube = bpy.context.active_object
        tube.rotation_euler = ((i - 1.5) * 0.12, (1.5 - i) * 0.1, 0)
        bpy.ops.object.shade_smooth()
        tube.data.materials.append(mat_sponge)
        tube.parent = parent

        bpy.ops.mesh.primitive_torus_add(
            major_radius=r * 0.85, minor_radius=r * 0.28, major_segments=16, minor_segments=8,
            location=(ox, oy, cz + h * 0.90)
        )
        lip = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        lip.data.materials.append(mat_sponge)
        lip.parent = parent


def add_sea_fan_gorgonian(parent, base_loc, yaw, mat_fan):
    fan_root = make_empty("SeaFan", parent, base_loc)
    fan_root.rotation_euler = (0, 0, yaw)
    branches = [
        (Vector((0, 0, 0)), Vector((0, 0, 0.14)), 0.018, 0.012),
        (Vector((0, 0, 0.12)), Vector((-0.11, 0.01, 0.28)), 0.012, 0.006),
        (Vector((0, 0, 0.12)), Vector((0.11, -0.01, 0.29)), 0.012, 0.006),
        (Vector((0, 0, 0.14)), Vector((0.0, 0.0, 0.34)), 0.012, 0.005),
        (Vector((-0.06, 0, 0.20)), Vector((-0.18, 0.02, 0.33)), 0.009, 0.004),
        (Vector((0.06, 0, 0.21)), Vector((0.18, -0.02, 0.34)), 0.009, 0.004),
    ]
    for idx, (p0, p1, r0, r1) in enumerate(branches):
        add_coral_branch(fan_root, p0, p1, r0, r1, mat_fan, f"FanBr_{idx}")


def build_coral_reef_outcrop():
    """
    Richly Textured Multi-Species Deep-Sea Coral Reef Outcrop (Zero White-Out!):
    - Packed 256x256 Albedo + Normal PBR maps for Basalt, Porous Reef Limestone, Brain Coral & Table Coral
    - Surrounding Amber/Violet Tube Sponges, Crimson Sea-Fan Gorgonians & Coralline Boulders
    - 3 Proudly Elevated Table-Coral Shelves with Bio-Ceramic Grafting Sockets (Socket_0, Socket_1, Socket_2)
    """
    clear_scene()
    random.seed(108)

    mat_basalt = make_textured_coral_mat("Volcanic_Basalt_PBR", "basalt", roughness=0.88)
    mat_limestone = make_textured_coral_mat("Reef_Limestone_PBR", "limestone", roughness=0.82)
    mat_brain = make_textured_coral_mat("Brain_Coral_Labyrinth_PBR", "brain", roughness=0.72)
    mat_table = make_textured_coral_mat("Table_Coral_Septa_PBR", "table", roughness=0.76)

    mat_socket = make_pbr_mat("Bio_Socket_Ring", (0.14, 0.68, 0.78), metallic=0.35, roughness=0.32, emission_rgb=(0.08, 0.62, 0.75), emission_str=0.65)
    mat_sponge_amber = make_pbr_mat("Tube_Sponge_Amber", (0.86, 0.42, 0.14), metallic=0.02, roughness=0.68)
    mat_sponge_violet = make_pbr_mat("Tube_Sponge_Violet", (0.56, 0.24, 0.68), metallic=0.02, roughness=0.68)
    mat_seafan = make_pbr_mat("Gorgonian_Crimson", (0.88, 0.22, 0.34), metallic=0.04, roughness=0.58, emission_rgb=(0.45, 0.08, 0.16), emission_str=0.25)

    root = make_empty("Coral_Reef_Root")

    # 1. Displaced Volcanic Basalt Reef Mound
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1.22, location=(0, 0, 0.06))
    rock = bpy.context.active_object
    rock.name = "Basalt_Reef_Base"
    bm = bmesh.new()
    bm.from_mesh(rock.data)
    for v in bm.verts:
        p = v.co
        n1 = noise.turbulence_vector(p * 1.45, 4, False)[0]
        n2 = noise.noise(p * 3.8)
        r_mult = 1.0 + 0.18 * n1 + 0.06 * n2
        nx = p.x * 1.25 * r_mult
        ny = p.y * 1.05 * r_mult
        nz = p.z * 0.36 * r_mult
        if nz < -0.18:
            nz = -0.18
        v.co = Vector((nx, ny, nz))
    bm.to_mesh(rock.data)
    bm.free()
    bpy.ops.object.shade_smooth()
    smart_uv(rock)
    rock.data.materials.append(mat_basalt)
    rock.parent = root

    # 2. Upper Porous Limestone & Coralline Algae Reef Terrace
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=0.88, location=(0, 0.04, 0.34))
    crown = bpy.context.active_object
    crown.name = "Porous_Coral_Crown"
    bm = bmesh.new()
    bm.from_mesh(crown.data)
    for v in bm.verts:
        p = v.co
        porous = math.sin(p.x * 14.0) * math.cos(p.y * 14.0) * math.sin(p.z * 14.0)
        turb = noise.noise(p * 2.6)
        sc = 1.0 + 0.14 * turb + 0.055 * porous
        v.co = Vector((p.x * 1.06 * sc, p.y * 0.92 * sc, max(-0.22, p.z * 0.34 * sc)))
    bm.to_mesh(crown.data)
    bm.free()
    bpy.ops.object.shade_smooth()
    smart_uv(crown)
    crown.data.materials.append(mat_limestone)
    crown.parent = root

    # 3. Two Sculpted Gyroid Brain-Coral Domes (Rich Golden-Ochre Labyrinth Ridges!)
    for b_idx, (bloc, brad) in enumerate([((-0.16, 0.36, 0.72), 0.36), ((0.44, 0.32, 0.60), 0.25)]):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=56, ring_count=40, radius=brad, location=bloc)
        brain = bpy.context.active_object
        brain.name = f"Brain_Coral_Dome_{b_idx}"
        bm = bmesh.new()
        bm.from_mesh(brain.data)
        for v in bm.verts:
            p = v.co
            gyroid = math.sin(p.x * 28.0 + math.sin(p.y * 19.0)) * math.cos(p.y * 28.0 + math.sin(p.z * 19.0))
            disp = 1.0 + 0.065 * gyroid
            v.co = Vector((p.x * disp, p.y * disp, max(-0.15, p.z * 0.80 * disp)))
        bm.to_mesh(brain.data)
        bm.free()
        bpy.ops.object.shade_smooth()
        brain.data.materials.append(mat_brain)
        brain.parent = root

    # 4. Three Layered Table-Coral Shelves with Radial Septa PBR Texture & Bio-Grafting Sockets!
    socket_defs = [
        ("Socket_0", (-0.48, -0.16, 0.72)),
        ("Socket_1", (0.04, -0.34, 0.66)),
        ("Socket_2", (0.50, -0.12, 0.74)),
    ]
    for idx, (sname, sloc) in enumerate(socket_defs):
        bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.38, depth=0.075, location=(sloc[0], sloc[1], sloc[2] - 0.032))
        shelf = bpy.context.active_object
        shelf.name = f"TableCoral_Shelf_{idx}"
        bm = bmesh.new()
        bm.from_mesh(shelf.data)
        uv_layer = bm.loops.layers.uv.verify()
        for f in bm.faces:
            for loop in f.loops:
                vx, vy = loop.vert.co.x, loop.vert.co.y
                loop[uv_layer].uv = (0.5 + vx / 0.82, 0.5 + vy / 0.82)
        for v in bm.verts:
            ang = math.atan2(v.co.y, v.co.x)
            rad = math.hypot(v.co.x, v.co.y)
            ruffle = 1.0 + 0.14 * math.sin(ang * 9.0 + idx * 2.1) + 0.06 * math.cos(ang * 17.0)
            if rad > 0.12:
                v.co.x *= ruffle
                v.co.y *= ruffle
                v.co.z += 0.024 * math.sin(ang * 13.0)
        bm.to_mesh(shelf.data)
        bm.free()
        bpy.ops.object.shade_smooth()
        shelf.data.materials.append(mat_table)
        shelf.parent = root

        # Recessed Dark Socket Basin + Glowing Bio-Ceramic Rim
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.082, depth=0.025, location=(sloc[0], sloc[1], sloc[2] + 0.004))
        basin = bpy.context.active_object
        bpy.ops.object.shade_smooth()
        basin.data.materials.append(mat_basalt)
        basin.parent = root

        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.088, minor_radius=0.018, major_segments=28, minor_segments=12,
            location=(sloc[0], sloc[1], sloc[2] + 0.014)
        )
        cup = bpy.context.active_object
        cup.name = f"{sname}_Rim"
        bpy.ops.object.shade_smooth()
        cup.data.materials.append(mat_socket)
        cup.parent = root
        make_empty(sname, root, (sloc[0], sloc[1], sloc[2] + 0.022))

    # 5. Deep-Sea Marine Biodiversity Around Reef Flanks (Tube Sponges + Sea-Fan Gorgonians)
    add_tube_sponge_cluster(root, (-0.88, 0.24, 0.24), mat_sponge_amber)
    add_tube_sponge_cluster(root, (0.86, 0.28, 0.22), mat_sponge_violet)
    add_tube_sponge_cluster(root, (-0.58, -0.68, 0.16), mat_sponge_violet)
    add_sea_fan_gorgonian(root, (-0.72, 0.56, 0.36), 0.55, mat_seafan)
    add_sea_fan_gorgonian(root, (0.74, -0.52, 0.26), -0.75, mat_seafan)

    out_path = os.path.join(OUT_DIR, "coral_reef_outcrop.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True)
    print(f"Exported {out_path} ({os.path.getsize(out_path)} bytes)")


def add_coral_branch(parent, start: Vector, end: Vector, r0: float, r1: float, mat, idx_name: str):
    vec = end - start
    length = vec.length
    mid = (start + end) * 0.5
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=r0, radius2=r1, depth=length, location=mid)
    br = bpy.context.active_object
    br.name = idx_name
    br.rotation_mode = "QUATERNION"
    br.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(vec.normalized())
    br.rotation_mode = "XYZ"
    sub = br.modifiers.new("Sub", "SUBSURF")
    sub.levels = 1
    bpy.ops.object.modifier_apply(modifier=sub.name)
    bpy.ops.object.shade_smooth()
    br.data.materials.append(mat)
    br.parent = parent

    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=r1 * 1.08, location=end)
    tip = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    tip.data.materials.append(mat)
    tip.parent = parent


def build_acropora_coral_plug():
    clear_scene()
    mat_plug = make_pbr_mat("BioCeramic_Plug", (0.42, 0.46, 0.50), metallic=0.12, roughness=0.65)
    mat_stem = make_pbr_mat("Coral_Stem_Cyan", (0.12, 0.78, 0.86), metallic=0.05, roughness=0.35, emission_rgb=(0.06, 0.58, 0.72), emission_str=0.85)
    mat_tip = make_pbr_mat("Coral_Tip_Magenta", (0.92, 0.28, 0.74), metallic=0.05, roughness=0.30, emission_rgb=(0.86, 0.18, 0.64), emission_str=1.25)

    root = make_empty("Acropora_Plug_Root")

    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.072, depth=0.024, location=(0, 0, 0.012))
    hex_base = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    hex_base.data.materials.append(mat_plug)
    hex_base.parent = root

    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.036, depth=0.035, location=(0, 0, -0.015))
    peg = bpy.context.active_object
    bpy.ops.object.shade_smooth()
    peg.data.materials.append(mat_plug)
    peg.parent = root

    trunk_top = Vector((0, 0, 0.10))
    add_coral_branch(root, Vector((0, 0, 0.02)), trunk_top, 0.032, 0.024, mat_stem, "Trunk")

    num_arms = 6
    for i in range(num_arms):
        a = i * (2.0 * math.pi / num_arms) + 0.2
        p1 = trunk_top + Vector((math.cos(a) * 0.085, math.sin(a) * 0.085, 0.095))
        add_coral_branch(root, trunk_top, p1, 0.022, 0.015, mat_stem, f"BranchA_{i}")
        for s in (-0.42, 0.42):
            p2 = p1 + Vector((math.cos(a + s) * 0.055, math.sin(a + s) * 0.055, 0.075))
            add_coral_branch(root, p1, p2, 0.014, 0.0085, mat_tip, f"Tip_{i}_{s:.1f}")

    spire_mid = Vector((0.0, 0.0, 0.21))
    add_coral_branch(root, trunk_top, spire_mid, 0.020, 0.013, mat_stem, "Center_Spire")
    for k in range(3):
        ak = k * (2.0 * math.pi / 3.0)
        pk = spire_mid + Vector((math.cos(ak) * 0.04, math.sin(ak) * 0.04, 0.065))
        add_coral_branch(root, spire_mid, pk, 0.012, 0.008, mat_tip, f"CrownTip_{k}")

    out_path = os.path.join(OUT_DIR, "acropora_coral_plug.glb")
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_yup=True)
    print(f"Exported {out_path} ({os.path.getsize(out_path)} bytes)")


if __name__ == "__main__":
    build_rov_manta_hull()
    build_coral_reef_outcrop()
    build_acropora_coral_plug()
    print("ALL THALASSA-8 v2.0 PBR TEXTURED REEF & BIOMIMETIC SCULPTS EXPORTED!")
