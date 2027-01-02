import math
import os
import bpy
from mathutils import Vector

RAW_DIR = r"C:\Users\Gigabyte\.gemini\antigravity\scratch\thalassa8-robotics-sim\raw_ai_glbs"
ART_DIR = r"C:\Users\Gigabyte\.gemini\antigravity\brain\b7fc82bf-764c-4475-9754-969b5b895b3b\scratch"
os.makedirs(ART_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)


def inspect_glb(fname):
    path = os.path.join(RAW_DIR, fname)
    if not os.path.exists(path):
        print(f"MISSING: {path}")
        return
    clear_scene()
    bpy.ops.import_scene.gltf(filepath=path)
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    total_verts = 0
    total_polys = 0
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    for m in meshes:
        total_verts += len(m.data.vertices)
        total_polys += len(m.data.polygons)
        for corner in m.bound_box:
            wc = m.matrix_world @ Vector(corner)
            mins.x = min(mins.x, wc.x)
            mins.y = min(mins.y, wc.y)
            mins.z = min(mins.z, wc.z)
            maxs.x = max(maxs.x, wc.x)
            maxs.y = max(maxs.y, wc.y)
            maxs.z = max(maxs.z, wc.z)
        mats = [mat.name for mat in m.data.materials if mat]
    size = maxs - mins
    print(f"=== {fname} ===")
    print(f"  meshes={len(meshes)} verts={total_verts} polys={total_polys}")
    print(f"  min=({mins.x:.3f}, {mins.y:.3f}, {mins.z:.3f}) max=({maxs.x:.3f}, {maxs.y:.3f}, {maxs.z:.3f})")
    print(f"  size(X,Y,Z)=({size.x:.3f}, {size.y:.3f}, {size.z:.3f})")

    # Render front (-Y looking +Y) and front (+Y looking -Y) & iso to verify exact nose/front direction!
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
    world = bpy.data.worlds.new("W")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.14, 0.17, 0.20, 1.0)
        bg.inputs[1].default_value = 1.6

    bpy.ops.object.light_add(type="SUN", location=(3, -3, 5))
    sun = bpy.context.active_object
    sun.data.energy = 3.2
    sun.rotation_euler = (math.radians(45), 0, math.radians(35))

    bpy.ops.object.light_add(type="SUN", location=(-3, 3, 4))
    sun2 = bpy.context.active_object
    sun2.data.energy = 1.8
    sun2.rotation_euler = (math.radians(50), 0, math.radians(-145))

    center = (mins + maxs) * 0.5
    dist = max(size.x, size.y, size.z) * 1.9

    bpy.ops.object.camera_add(location=(center.x + dist * 0.55, center.y - dist * 0.85, center.z + dist * 0.48))
    cam = bpy.context.active_object
    direction = center - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    out_png = os.path.join(ART_DIR, fname.replace(".glb", "_from_negY.png"))
    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)
    print(f"  rendered {out_png}")


for f in ["rov_manta_hull_ai.glb", "coral_reef_outcrop_ai.glb", "acropora_coral_plug_ai.glb"]:
    inspect_glb(f)
