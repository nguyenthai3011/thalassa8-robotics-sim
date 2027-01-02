import math
import os
import bpy
from mathutils import Vector

OUT_DIR = r"C:\Users\Gigabyte\.gemini\antigravity\scratch\thalassa8-robotics-sim\public\assets\models"
SCRATCH = r"C:\Users\Gigabyte\.gemini\antigravity\brain\b7fc82bf-764c-4475-9754-969b5b895b3b\scratch"
os.makedirs(SCRATCH, exist_ok=True)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def add_grid_markers(x_range, y_range, z_val, step=0.10):
    mat_r = bpy.data.materials.new("GridR")
    mat_r.use_nodes = True
    mat_r.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1.0, 0.15, 0.15, 1.0)
    mat_r.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1.0, 0.15, 0.15, 1.0)
    mat_r.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 3.0

    mat_g = bpy.data.materials.new("GridG")
    mat_g.use_nodes = True
    mat_g.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.15, 1.0, 0.3, 1.0)
    mat_g.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (0.15, 1.0, 0.3, 1.0)
    mat_g.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 3.0

    # Origin marker (green)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.022, location=(0, 0, z_val))
    bpy.context.active_object.data.materials.append(mat_g)

    x = x_range[0]
    while x <= x_range[1] + 1e-5:
        y = y_range[0]
        while y <= y_range[1] + 1e-5:
            if abs(x) > 0.01 or abs(y) > 0.01:
                r = 0.014 if (round(x * 10) % 2 == 0 and round(y * 10) % 2 == 0) else 0.008
                bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, z_val))
                bpy.context.active_object.data.materials.append(mat_r)
            y += step
        x += step


def render_ortho(glb_name, cam_loc, cam_rot, ortho_scale, out_name, grid_mode="top"):
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT_DIR, glb_name))
    if grid_mode == "top":
        add_grid_markers((-0.7, 0.7), (-0.7, 0.7), 1.35, step=0.10)
    elif grid_mode == "rear":
        # Rear view looking from +Y toward -Y: place grid in X-Z plane at Y = 0.85!
        mat_g = bpy.data.materials.new("RearG")
        mat_g.use_nodes = True
        mat_g.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (0.1, 1.0, 0.3, 1.0)
        mat_g.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 3.0
        mat_c = bpy.data.materials.new("RearC")
        mat_c.use_nodes = True
        mat_c.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (1.0, 0.2, 0.2, 1.0)
        mat_c.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 3.0
        for ix in range(-7, 8):
            for iz in range(-3, 4):
                x = ix * 0.10
                z = iz * 0.10
                rad = 0.015 if (ix == 0 and iz == 0) else (0.011 if ix % 2 == 0 else 0.006)
                bpy.ops.mesh.primitive_uv_sphere_add(radius=rad, location=(x, 0.80, z))
                bpy.context.active_object.data.materials.append(mat_g if (ix == 0 and iz == 0) else mat_c)

    s = bpy.context.scene
    s.render.engine = "BLENDER_EEVEE"
    s.render.resolution_x = 700
    s.render.resolution_y = 700

    bpy.ops.object.light_add(type="SUN", location=cam_loc)
    sun = bpy.context.active_object
    sun.data.energy = 3.2
    sun.rotation_euler = cam_rot

    bpy.ops.object.camera_add(location=cam_loc, rotation=cam_rot)
    cam = bpy.context.active_object
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = ortho_scale
    s.camera = cam
    s.render.filepath = os.path.join(SCRATCH, out_name)
    bpy.ops.render.render(write_still=True)
    print("SAVED", out_name)


# 1. Reef Top-Down Ortho: camera at (0, 0, 3.0) looking straight -Z (Blender +X is right, +Y is up in image, -Y front is bottom of image!)
render_ortho("coral_reef_outcrop.glb", (0, 0, 3.0), (0, 0, 0), 1.8, "ortho_reef_top.png", "top")

# 2. ROV Top-Down Ortho: camera at (0, 0, 3.0) looking straight -Z (+X right, +Y rear at top of image, -Y nose at bottom of image!)
render_ortho("rov_manta_hull.glb", (0, 0, 3.0), (0, 0, 0), 1.7, "ortho_rov_top.png", "top")

# 3. ROV Rear Ortho: camera at (0, 2.5, 0) looking toward -Y (rot = (90 deg, 0, 180 deg) => image left is +X, right is -X, or rot=(90 deg, 0, 0)? Wait: default Blender cam looks -Z with +Y up and +X right. Rot X=+90 deg looks +Y; Rot X=+90, Z=180 looks -Y with +Z up and -X right!)
render_ortho("rov_manta_hull.glb", (0, 2.5, 0), (math.pi / 2, 0, math.pi), 1.7, "ortho_rov_rear.png", "rear")
