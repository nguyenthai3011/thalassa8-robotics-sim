import os
import shutil
import time
from gradio_client import Client, handle_file

TOKEN = os.environ.get("HF_TOKEN")
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IN_DIR = os.path.join(BASE_DIR, "meshy-inputs")
OUT_DIR = os.path.join(BASE_DIR, "raw_ai_glbs")
os.makedirs(OUT_DIR, exist_ok=True)

V5_ASSETS = [
    ("green_sea_turtle.jpg", "sea_turtle_ai.glb", 0.92, 1024),
    ("lumina2_auv.jpg", "lumina_drone_ai.glb", 0.92, 1024),
    ("gorgonian_seafan.jpg", "gorgonian_seafan_ai.glb", 0.93, 1024),
]


def run_trellis(c: Client, src: str, dst: str, simplify: float, tex_sz: int) -> bool:
    try:
        c.predict(api_name="/start_session")
    except Exception:
        pass
    pre = c.predict(image=handle_file(src), api_name="/preprocess_image")
    pp = pre["path"] if isinstance(pre, dict) and "path" in pre else pre
    t0 = time.time()
    res = c.predict(
        image=handle_file(pp),
        multiimages=[],
        seed=42,
        ss_guidance_strength=7.6,
        ss_sampling_steps=12,
        slat_guidance_strength=3.3,
        slat_sampling_steps=12,
        multiimage_algo="stochastic",
        mesh_simplify=simplify,
        texture_size=tex_sz,
        api_name="/generate_and_extract_glb",
    )
    g = res[2] if len(res) > 2 and res[2] else res[1]
    if isinstance(g, dict):
        g = g.get("path") or g.get("value")
    if g and os.path.exists(g):
        shutil.copy2(g, dst)
        print(f"[TRELLIS OK] {os.path.basename(dst)} ({os.path.getsize(dst)/1024:.1f} KB in {time.time()-t0:.1f}s)")
        return True
    return False


def run_sf3d(src: str, dst: str) -> bool:
    c = Client("stabilityai/stable-fast-3d", token=TOKEN)
    res = c.predict(
        input_image=handle_file(src),
        foreground_ratio=0.86,
        remesh_option="Triangle",
        vertex_count=16000,
        texture_size=1024,
        api_name="/run_button",
    )
    g = res[1]
    if isinstance(g, dict):
        g = g.get("path") or g.get("value")
    if g and os.path.exists(g):
        shutil.copy2(g, dst)
        print(f"[SF3D OK] {os.path.basename(dst)} ({os.path.getsize(dst)/1024:.1f} KB)")
        return True
    return False


def main():
    tc = None
    try:
        tc = Client("trellis-community/TRELLIS", token=TOKEN)
    except Exception as e:
        print("TRELLIS init err:", e)

    for src_name, dst_name, simp, tsz in V5_ASSETS:
        src = os.path.join(IN_DIR, src_name)
        dst = os.path.join(OUT_DIR, dst_name)
        if os.path.exists(dst) and os.path.getsize(dst) > 50_000:
            print("SKIP existing:", dst_name)
            continue
        ok = False
        if tc is not None:
            try:
                ok = run_trellis(tc, src, dst, simp, tsz)
            except Exception as e:
                print(f"TRELLIS err on {src_name}: {e}")
        if not ok:
            ok = run_sf3d(src, dst)
        if not ok:
            raise RuntimeError(f"Failed 3D reconstruction for {src_name}")


if __name__ == "__main__":
    main()
