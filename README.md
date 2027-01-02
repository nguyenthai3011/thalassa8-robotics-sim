# THALASSA-8 // ROV-GCS v6.0
### Cooperative Multi-Robot Deep-Sea Coral Micro-Grafting ROV & 2K AI-3D Sim-to-Real Digital Twin

[![Live WebGL 2.0 Digital Twin](https://img.shields.io/badge/LIVE_DEMO-GitHub_Pages_(60_FPS_WebGL_2.0)-38BDF8?style=for-the-badge)](https://nguyenthai3011.github.io/thalassa8-robotics-sim/)
[![Meshy 7.5 Flagship](https://img.shields.io/badge/3D_AI-Meshy_7.5_Flagship_(18.6M_Polys)-34D399?style=for-the-badge)](./meshy-workflow-proof/)
[![Blender 5.3.1](https://img.shields.io/badge/CAD_%26_Rigging-Blender_5.3.1_Python-FBBF24?style=for-the-badge)](./scripts/)
[![ROS2 URDF](https://img.shields.io/badge/Sim--to--Real-ROS2_URDF_%2B_JSON-A78BFA?style=for-the-badge)](./src/sim/urdfExporter.ts)

> **Launch Live Interactive Simulator:** **[https://nguyenthai3011.github.io/thalassa8-robotics-sim/](https://nguyenthai3011.github.io/thalassa8-robotics-sim/)**

![THALASSA-8 GCS v6.0 Aerospace Mission-Control & Solid Reef Collision Guard](./docs/images/v6_uv_curing_collision_guard.png)

---

## 1. Project Overview

**`THALASSA-8` (`ROV-GCS v6.0`)** is a browser-native **22-DOF Cooperative Multi-Robot Subsea Surgical & Sim-to-Real Digital Twin** engineered to tackle mesophotic coral reef bleaching (`80m–150m` depth) beyond safe human scuba decompression limits.

Tethered via a **Dynamic Physical Catenary Fiber-Optic Umbilical** to an overhead subsea Tether Management System (`TMS`) winch bell and assisted by **`LUMINA-2`** (an autonomous `532nm` laser-profiling companion micro-AUV), `THALASSA-8` hovers against `0.0–2.5 m/s` 3D ocean currents using a **6-Thruster Open-Bore Kort-Nozzle PID Matrix**. It coordinates **Dual 5-DOF Aerospace Titanium Manipulator Arms** (`Left Soft Bio-Silicone Tri-Gripper` + `Right Acoustic Bathymetry Scanner & 405nm UV Bio-Cement Laser Lance`) with a **Watertight `72×72` Solid-Mesh Reef Collision Barrier** to autonomously clear dead coral rubble, micro-insert living *Acropora* coral plugs with **`< 0.65 mm` Damped Jacobian Inverse Kinematics**, cure bio-mineral bonds, and trigger a living ecosystem rebirth visited by an AI-reconstructed **Green Sea Turtle (*Chelonia mydas*)**.

---

## 2. Visual Gallery & Key Engineering Highlights

### A. Open-Bore See-Through Kort-Nozzle Thrusters & Solid-Mesh Reef Collision Guard (`v6.0`)
| Open Through-Hull Wing Thrusters (`v6.0` Boolean Bore) | `25,900-pt` ROS2 RViz 3D Bathymetry LiDAR + Storm Surge |
| :---: | :---: |
| ![Open-Duct Wing Thrusters](./docs/images/v6_open_ducts_topdown.png) | ![3D LiDAR Point Cloud & Storm Surge](./docs/images/v5_lidar_3d_storm.png) |
| *Boolean-bored through-hull wing thruster tunnels lined with brushed titanium sleeves & 5-blade cyan-tipped hydrofoil rotors.* | *Real-time surface-sampled `25,900`-point GLSL elevation LiDAR cloud during a `2.25 m/s` abyssal vortex PID stress test.* |

### B. First-Person Sapphire Dome Cockpit (`PILOT [WASD]`) & Ecosystem Rebirth Finale
| First-Person Sapphire Cockpit (`FPV DOME`) | Ecosystem Reborn — Green Sea Turtle & Bioluminescent Pulse |
| :---: | :---: |
| ![Sapphire FPV Dome Cockpit](./docs/images/v5_fpv_dome_pilot.png) | ![Ecosystem Reborn Finale](./docs/images/v5_ecosystem_reborn.png) |
| *Interactive `WASD + Q/E` flight from inside the forward Sapphire Pressure Dome with `EXT CHASE CAM` PiP.* | *Completing `3/3` grafts unleashes a bioluminescent reef shockwave and summons an AI-3D Green Sea Turtle.* |

---

## 3. End-to-End AI-3D to Sim-to-Real Architecture

```mermaid
flowchart LR
    A["1:1 Neutral Studio<br/>Orthographic Plates"] --> B["Meshy 7.5 Flagship (2K PBR)<br/>& Structured-Latent 3D AI<br/>(18.64M Source Faces)"]
    B --> C["Blender 5.3.1 Python Pipeline<br/>• NumPy 3x3 Sobel Normal Maps<br/>• Boolean Open-Bore Thrusters<br/>• 10cm-Grid Socket Raycasting<br/>• Zero-Gap 5-DOF Joint Pivots"]
    C --> D["Three.js WebGL 2.0 Engine<br/>• Damped CCD/Jacobian Dual IK<br/>• 72x72 Solid Reef Collider<br/>• 6-Thruster PID + Catenary Tether<br/>• 4 GLSL Shaders + 25.9k LiDAR"]
    D --> E["Aerospace GCS v6.0 HUD<br/>• Live SVG Vector Schematics<br/>• Dual-Pass Nose-Cam PiP<br/>• 1-Click .WEBM Video Recorder<br/>• ROS2 .URDF & .JSON Export"]
```

---

## 4. Complete 3D Asset & Meshy 7.5 Flagship Model Catalog

![Blender 5.3.1 Sobel Normal-Mapped Ultra-3D Asset Lineup](./docs/images/v5_blender_3d_lineup.png)

Every organic marine organism, porous reef substrate, and hydrodynamic vehicle fairing was generated via **Meshy 7.5 - Flagship (2K PBR)** and structured-latent 3D AI, then processed in **Blender 5.3.1** with **NumPy `3×3` Sobel Tangent-Space Normal Maps**, metric SI scaling, Boolean duct boring, and revolute joint pivot alignment:

| 3D Asset (`public/assets/models/`) | Role in Simulator | Source AI Mesh / Meshy 7.5 Task ID | WebGL Optimized Specs |
| :--- | :--- | :--- | :--- |
| **`rov_manta_hull.glb`** | Primary biomimetic Manta ROV hull with Boolean-bored open wing/aft thruster tunnels, dorsal `Tether_Socket` & ventral `Debris_Basket` | **Meshy 7.5 Flagship**: `1,869,936` faces<br/>Task: `01a2bdc5-7ff2-718c-944c-88ccf299b92d` | `25,583` tris · `2048×2048` Albedo + `1024×1024` Sobel Normal Map |
| **`coral_reef_outcrop.glb`** | Primary bleached brain & table coral reef with 3 `10cm`-grid calibrated surgical craters (`Socket_0..2`) & `72×72` solid collision envelope | **Meshy 7.5 Flagship**: `7,622,416` faces<br/>Task: `01a2bdca-0ebd-76ec-97d5-0e1e22bcd3f1` | `30,575` tris · `1024×1024` Albedo + `1024×1024` Sobel Normal Map |
| **`acropora_coral_plug.glb`** | Living *Acropora* branching polyp nursery specimen on hexagonal bio-ceramic grafting plug with UV-reactive bioluminescence | **Meshy 7.5 Flagship**: `6,073,415` faces<br/>Task: `01a2bdcc-71ca-7794-be2d-88a5f4c3aec2` | `5,022` tris · `1024×1024` Albedo + `512×512` Normal + Emissive Map |
| **`sea_turtle.glb`** | Adult Green Sea Turtle (*Chelonia mydas*) animated with seamless GPU vertex-shader flipper flapping | **Meshy 7.5 Flagship**: `911,800` faces<br/>Task: `01a2c74d-8f73-7168-867d-35fbdf75c4d4` | `8,240` tris · `1024×1024` Albedo + `512×512` Scute Normal Map |
| **`lumina_drone.glb`** | `LUMINA-2` autonomous companion micro-AUV with twin spinning ducted rotors (`DroneRotor_L/R`) & `532nm` laser cone | **Meshy 7.5 Flagship**: `2,162,188` faces<br/>Task: `01a2c74f-3172-755c-b7f8-f6118652586b` | `1` merged carbon/yellow hull + `2` rotors · Carbon-Twill Normal Map |
| **`reef_fish.glb`** | School of 16 tropical Lyretail Anthias (*Pseudanthias squamipinnis*) with GPU vertex body-tail undulation | AI Image-to-3D PBR Reconstruction | `2,080` tris · `1024×1024` Albedo + `512×512` Scale Normal Map |
| **`gorgonian_seafan.glb`** | 7 surrounding crimson *Gorgonian* sea-fan & bioluminescent violet coral colonies on volcanic basalt boulders | AI Coral Reconstruction + Blender Basalt | `984 KB` · Swaying dynamically with ocean current surge |
| **`manipulator_arm_gripper.glb`** | Left 5-DOF Aerospace Titanium Arm (`J1_Yaw..J5_WristRoll`) + 3 articulated soft bio-silicone fingers (`Finger_0..2`) | Blender 5.3.1 Precision CAD (`scripts/blender_build_thalassa_mechanics.py`) | Bolted harmonic-drive servo drums, cooling fins & hydraulic hoses |
| **`manipulator_arm_uvlance.glb`** | Right 5-DOF Aerospace Titanium Arm + Acoustic Bathymetry Scanner & `405nm` UV Bio-Cement Laser Curing Lance | Blender 5.3.1 Precision CAD | Zero-gap revolute pivots + protective gold titanium nozzle struts |
| **`thruster_impeller.glb`** | High-contrast 5-blade Brushed-Titanium, Safety-Orange & Cyan-Tip marine hydrofoil rotor (`×6` units) | Blender 5.3.1 Precision CAD (`scripts/blender_bore_open_thrusters.py`) | Spins proportionally to individual Newton thrust allocation (`T1..T6`) |
| **`specimen_carousel.glb`** | Ventral 5-slot rotating bio-ceramic coral nursery carousel (`CarouselTray`, `SlotAnchor_0..4`) | Blender 5.3.1 Precision CAD | Indexes automatically during `PHASE 03/06` specimen retrieval |
| **`tms_tether_cage.glb`** | Overhead Subsea Tether Management System (`TMS`) winch bell anchoring the dynamic catenary fiber-optic cable | Blender 5.3.1 Precision CAD | Suspended at `Y = 4.52m` with optical data packets streaming down |

### Official Meshy 7.5 - Flagship Generation Proofs (`meshy-workflow-proof/`)
| Manta ROV Hull (`1.87M` faces) | Porous Coral Reef (`7.62M` faces) | Acropora Graft (`6.07M` faces) |
| :---: | :---: | :---: |
| ![Meshy Proof 1](./meshy-workflow-proof/meshy_workflow_1_rov_hull.png) | ![Meshy Proof 2](./meshy-workflow-proof/meshy_workflow_2_coral_reef.png) | ![Meshy Proof 3](./meshy-workflow-proof/meshy_workflow_3_acropora_plug.png) |

| Green Sea Turtle (`911.8k` faces) | LUMINA-2 Underwater Drone (`2.16M` faces) |
| :---: | :---: |
| ![Meshy Proof 4](./meshy-workflow-proof/meshy_workflow_4_sea_turtle.png) | ![Meshy Proof 5](./meshy-workflow-proof/meshy_workflow_5_lumina_drone.png) |

---

## 5. Physics, Kinematics & Solid Collision Subsystems

1. **Dual 5-DOF Damped CCD / Jacobian Inverse Kinematics (`src/sim/ikSolver.ts`)**:
   - Solves `J1_Yaw`, `J2_ShoulderPitch`, `J3_ElbowPitch`, `J4_WristPitch`, and `J5_WristRoll` at `60 FPS` within strict mechanical joint angle limits (`deg`) and actuator torque ratings (`Nm`), achieving **`< 0.65 mm` steady-state tip accuracy** while estimating dynamic hydrodynamic + payload joint torques.
2. **Watertight `72×72` Solid-Mesh Coral Reef Collision Barrier (`ReefSolidCollider`)**:
   - Samples all `30,575` triangles of `coral_reef_outcrop.glb` into a dilated `72×72` solid elevation envelope (`~3.4 cm` spatial resolution).
   - Evaluates 8 bounding spheres across UpperArm, Elbow `J3`, Forearm, Wrist `J4/J5`, and End-Effector Tip every frame, projecting `(J2, J3, J4)` along `+∇(Clearance)` so **robotic arms, 3D IK gizmos, manual FK sliders, and WASD ROV flight can never clip through the solid coral reef**.
3. **6-Thruster PID Dynamic Station-Keeping & Catenary Fiber-Optic Tether (`src/sim/ThalassaSimEngine.ts`)**:
   - Rejects multi-frequency 3D abyssal current surges (`0.0–2.5 m/s`), computing individual Newton forces (`T1-FL..T6-AFTR`), propeller RPM, cavitation micro-bubble streams, and hydrodynamic drag bowing along the 26-node catenary umbilical cable.
4. **Custom GLSL Sensor Shaders & Dual-Viewport Scissor Rendering (`src/sim/glslShaders.ts`)**:
   - Live switchable **Optical Caustics**, **Volumetric Sonar Bathymetry**, **Joint Torque Stress X-Ray**, **Raw Clay + Wireframe**, and **`25,900`-point 3D Bathymetry LiDAR Point-Cloud** modes rendered simultaneously across the main viewport and the bottom-center **`NOSE-CAM 01 // SAPPHIRE OPTIC`** sub-monitor.

---

## 6. Interactive Controls Guide

- **`AUTO SURGERY`**: Autonomous 6-phase cooperative reef restoration (`01 Acoustic/Laser Scan` → `02 Dead Rubble Extraction to Recovery Basket` → `03 Nursery Carousel Pick` → `04 Sub-mm IK Insertion` → `05 405nm UV Laser Curing` → `06 Bioluminescent Bloom & Sea Turtle Finale`).
- **`PILOT [WASD]` + `FPV DOME`**: Fly `THALASSA-8` directly (`W/A/S/D` surge & sway, `Q/E` or `Shift/Space` heave depth, `[F]` or click socket to execute rubble removal & coral grafting) in 3rd-person or full-screen first-person Sapphire Dome view.
- **`TELE-OP IK` / `MANUAL FK`**: Drag the Cyan (Left Gripper) or Violet (Right UV Lance) 3D target gizmos directly in the viewport, snap to `CRATER 01–03`, or scrub individual `J1–J5` joint sliders while observing real-time `SOLID REEF GUARD` collision repulsion.
- **`LIDAR 3D` & `STORM`**: Overlay `25,900` elevation-colored bathymetric laser points and trigger a `2.25 m/s` abyssal vortex storm test.
- **`DIRECTOR` & `REC .WEBM`**: Engage automated 5-camera broadcast choreography and record a `60s` `.webm` video clip directly in-browser.
- **`ROS2 .URDF` & `TRAJ .JSON`**: Export standard ROS2 Unified Robot Description Format XML and recorded 22-DOF joint/thruster time-series telemetry.

---

## 7. Tech Stack & Local Development

### Tech Stack
- **3D Generative AI:** Meshy 7.5 - Flagship (2K PBR), Microsoft TRELLIS Structured-Latent 3D
- **3D CAD, Boolean Ducting & Normal Maps:** Blender 5.3.1 Python (`bpy`, `bmesh`, `mathutils.bvhtree`, `NumPy` Sobel Normal Synthesis)
- **Real-Time 3D & Shaders:** Three.js (`r170`), WebGL 2.0, Custom GLSL Vertex & Fragment Shaders
- **Aerospace Mission-Control UI:** React 18, TypeScript, Vite 6, Google Stitch Design System, Phosphor Vector Icons (`0%` emojis), Web Audio API Hydrophone Synthesizer

### Run Locally
```bash
# 1. Clone the repository
git clone https://github.com/nguyenthai3011/thalassa8-robotics-sim.git
cd thalassa8-robotics-sim

# 2. Install dependencies
npm install

# 3. Start the Vite development server (opens at http://localhost:5176/)
npm run dev

# 4. Build production bundle into dist/
npm run build
```

### Optional: Rebuild 3D Mechatronics & Open-Duct Assets via Blender 5.3.1 CLI
```bash
"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/blender_build_thalassa_mechanics.py
"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/blender_build_v5_ultra_assets.py
"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python scripts/blender_bore_open_thrusters.py
```

---

## 8. Repository Structure

```text
thalassa8-robotics-sim/
├── docs/images/                 # High-resolution v6.0 simulator & Blender look-dev screenshots
├── meshy-inputs/                # 1:1 neutral-studio orthographic reference plates
├── meshy-workflow-proof/        # 5 official Meshy 7.5 Flagship 2K PBR generation proofs
├── public/assets/models/        # 14 WebGL-optimized normal-mapped .glb 3D assemblies
├── scripts/                     # Automated Blender 5.3.1 Python CAD, Boolean & Normal-Map builders
├── src/
│   ├── sim/
│   │   ├── ThalassaSimEngine.ts # Dual-viewport WebGL 2.0 engine, 6-thruster PID, swarm & state machine
│   │   ├── ikSolver.ts          # 5-DOF Damped CCD/Jacobian IK & 72x72 Solid-Mesh Reef Collider
│   │   ├── glslShaders.ts       # Custom GLSL Caustics, Sonar Bathymetry, Torque X-Ray & 3D LiDAR
│   │   ├── oceanAudio.ts        # Procedural Web Audio API subsea hydrophone, servo & sonar synth
│   │   └── urdfExporter.ts      # ROS2 .URDF XML & Sim-to-Real .JSON trajectory exporter
│   ├── App.tsx                  # ROV-GCS v6.0 Aerospace Mission-Control HUD & live SVG schematics
│   └── styles.css               # Precision L-bracket, top-laser-rail & segmented LED styling
├── MESHY_ROBOTICS_SUBMISSION_PACK.md
└── README.md
```
