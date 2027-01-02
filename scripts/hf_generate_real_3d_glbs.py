import os
import shutil
import time
from gradio_client import Client, handle_file

TOKEN = os.environ.get("HF_TOKEN")
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IN_DIR = os.path.join(BASE_DIR, "meshy-inputs")
OUT_DIR = os.path.join(BASE_DIR, "raw_ai_glbs")
os.makedirs(OUT_DIR, exist_ok=True)

ASSETS = [
    ("rov_manta_hull.jpg", "rov_manta_hull_ai.glb", 0.93, 1024),
    ("coral_reef_outcrop.jpg", "coral_reef_outcrop_ai.glb", 0.92, 1024),
    ("acropora_coral_plug.jpg", "acropora_coral_plug_ai.glb", 0.94, 1024),
]


def generate_via_trellis(client: Client, src_path: str, dst_path: str, simplify: float, tex_size: int) -> bool:
    print(f"[TRELLIS] Preprocessing {os.path.basename(src_path)} ...")
    try:
        client.predict(api_name="/start_session")
    except Exception as e:
        print(f"[TRELLIS] start_session note: {e}")

    pre = client.predict(image=handle_file(src_path), api_name="/preprocess_image")
    pre_path = pre["path"] if isinstance(pre, dict) and "path" in pre else pre
    print(f"[TRELLIS] Reconstructing 3D mesh + {tex_size}px PBR texture (simplify={simplify}) ...")
    t0 = time.time()
    res = client.predict(
        image=handle_file(pre_path),
        multiimages=[],
        seed=42,
        ss_guidance_strength=7.5,
        ss_sampling_steps=12,
        slat_guidance_strength=3.2,
        slat_sampling_steps=12,
        multiimage_algo="stochastic",
        mesh_simplify=simplify,
        texture_size=tex_size,
        api_name="/generate_and_extract_glb",
    )
    dt = time.time() - t0
    glb_candidate = res[2] if len(res) > 2 and res[2] else res[1]
    if isinstance(glb_candidate, dict):
        glb_candidate = glb_candidate.get("path") or glb_candidate.get("value")
    if glb_candidate and os.path.exists(glb_candidate):
        shutil.copy2(glb_candidate, dst_path)
        sz_kb = os.path.getsize(dst_path) / 1024.0
        print(f"[TRELLIS] SUCCESS -> {dst_path} ({sz_kb:.1f} KB in {dt:.1f}s)")
        return True
    return False


def generate_via_sf3d(src_path: str, dst_path: str) -> bool:
    print(f"[SF3D] Connecting to stabilityai/stable-fast-3d for {os.path.basename(src_path)} ...")
    c = Client("stabilityai/stable-fast-3d", token=TOKEN)
    t0 = time.time()
    res = c.predict(
        input_image=handle_file(src_path),
        foreground_ratio=0.86,
        remesh_option="Triangle",
        vertex_count=16000,
        texture_size=1024,
        api_name="/run_button",
    )
    dt = time.time() - t0
    glb_candidate = res[1]
    if isinstance(glb_candidate, dict):
        glb_candidate = glb_candidate.get("path") or glb_candidate.get("value")
    if glb_candidate and os.path.exists(glb_candidate):
        shutil.copy2(glb_candidate, dst_path)
        sz_kb = os.path.getsize(dst_path) / 1024.0
        print(f"[SF3D] SUCCESS -> {dst_path} ({sz_kb:.1f} KB in {dt:.1f}s)")
        return True
    return False


def main():
    trellis_client = None
    try:
        trellis_client = Client("trellis-community/TRELLIS", token=TOKEN)
    except Exception as e:
        print(f"[WARN] Could not init TRELLIS client: {e}")

    for src_name, dst_name, simplify, tex_size in ASSETS:
        src_path = os.path.join(IN_DIR, src_name)
        dst_path = os.path.join(OUT_DIR, dst_name)
        if os.path.exists(dst_path) and os.path.getsize(dst_path) > 50_000:
            print(f"[SKIP] Already exists: {dst_path} ({os.path.getsize(dst_path)/1024:.1f} KB)")
            continue

        ok = False
        if trellis_client is not None:
            try:
                ok = generate_via_trellis(trellis_client, src_path, dst_path, simplify, tex_size)
            except Exception as e:
                print(f"[TRELLIS ERR] {src_name}: {e}")

        if not ok:
            try:
                ok = generate_via_sf3d(src_path, dst_path)
            except Exception as e:
                print(f"[SF3D ERR] {src_name}: {e}")

        if not ok:
            raise RuntimeError(f"Failed generating real AI 3D GLB for {src_name}")


if __name__ == "__main__":
    main()
