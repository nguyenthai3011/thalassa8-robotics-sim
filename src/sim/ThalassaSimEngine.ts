import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  createLidarPointCloudMaterial,
  createSeafloorCausticsMaterial,
  createSonarBathymetryMaterial,
  createTorqueXRayMaterial,
  SensorMode,
} from './glslShaders';
import {
  applyJointAngles,
  ARM_CONSTRAINTS,
  ArmKinematicChain,
  bindArmChain,
  enforceArmOutsideSolidReef,
  ReefSolidCollider,
  solveArmIK,
} from './ikSolver';
import { oceanAudio } from './oceanAudio';
import { downloadTextFile, generateThalassaUrdfXml, TrajectoryFrame } from './urdfExporter';

export type ControlMode = 'auto' | 'pilot_wasd' | 'teleop_ik' | 'manual_fk';

export interface SimTelemetrySnapshot {
  ready: boolean;
  fps: number;
  controlMode: ControlMode;
  sensorMode: SensorMode;
  wireframeOverlay: boolean;
  lidarCloudEnabled: boolean;
  lidarPointCount: number;
  stormSurgeActive: boolean;
  fpvCockpit: boolean;
  directorCam: boolean;
  directorShotName: string;
  pipEnabled: boolean;
  recordingWebm: boolean;
  recordingSec: number;
  ecosystemReborn: boolean;
  luminaStatus: string;
  laserRangeMm: number;
  missionStage: string;
  phaseCode: string;
  activeSocketIdx: number;
  debrisClearedSockets: boolean[];
  graftedSockets: boolean[];
  currentSpeedMs: number;
  currentWaveform: number[];
  stationErrorMm: number;
  depthMeters: number;
  rovRollDeg: number;
  rovPitchDeg: number;
  thrustersN: number[];
  leftAnglesDeg: number[];
  rightAnglesDeg: number[];
  leftTorquesNm: number[];
  rightTorquesNm: number[];
  leftIkErrorMm: number;
  rightIkErrorMm: number;
  minReefClearanceMm: number;
  collisionGuardActive: boolean;
  gripperClosed: boolean;
  uvLaserActive: boolean;
  selectedArm: 'left' | 'right';
  recordedFrames: number;
  muted: boolean;
}

interface ReefSocket {
  index: number;
  localPos: THREE.Vector3;
  worldPos: THREE.Vector3;
  debrisCleared: boolean;
  grafted: boolean;
  reticle: THREE.Mesh;
  debrisObj: THREE.Object3D | null;
  plantedCoral: THREE.Object3D | null;
}

interface ThrusterBubble {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

export class ThalassaSimEngine {
  private container: HTMLElement;
  private onTelemetry: (snap: SimTelemetrySnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private noseCam: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private loader = new GLTFLoader();
  private clock = new THREE.Clock();
  private rafId = 0;
  private disposed = false;

  // Performance, Telemetry & WebM Showcase Video Recorder (Package 5)
  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private uiEmitAccum = 0;
  private recordAccum = 0;
  private waveAccum = 0;
  private currentWaveform: number[] = Array(28).fill(0.65);
  private trajectoryLog: TrajectoryFrame[] = [];
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private recordingWebm = false;
  private recordingStartT = 0;

  // Modes & v5.0 Judge-Stopper Extensions
  private ready = false;
  private controlMode: ControlMode = 'auto';
  private sensorMode: SensorMode = 'optical';
  private wireframeOverlay = false;
  private lidarCloudEnabled = false;
  private lidarPointCount = 0;
  private stormSurgeActive = false;
  private fpvCockpit = false;
  private directorCam = false;
  private directorShotName = 'MANUAL ORBIT';
  private pipEnabled = true;
  private ecosystemReborn = false;
  private luminaStatus = 'ORBITING // 532nm LASER';
  private laserRangeMm = 680.0;
  private selectedArm: 'left' | 'right' = 'left';

  // Pilot WASD Keyboard State (Package 3)
  private keysDown = new Set<string>();
  private pilotOffset = new THREE.Vector3(0, 0, 0);
  private pilotVel = new THREE.Vector3(0, 0, 0);
  private pilotYaw = 0;

  // Environment, Caustics, 3D LiDAR Point-Cloud & Shaders (Packages 1, 4, 5)
  private sunShaftLight!: THREE.DirectionalLight;
  private seafloorMat = createSeafloorCausticsMaterial();
  private sonarMat = createSonarBathymetryMaterial();
  private lidarMat = createLidarPointCloudMaterial();
  private lidarPointsObj: THREE.Points | null = null;
  private clayMat = new THREE.MeshStandardMaterial({
    color: 0xcbd2d9,
    roughness: 0.6,
    metalness: 0.08,
  });
  private originalMaterials = new Map<string, THREE.Material | THREE.Material[]>();
  private xrayMaterials = new Map<string, THREE.ShaderMaterial>();
  private marineSnow!: THREE.Points;
  private thrusterBubblesPoints!: THREE.Points;
  private bubbles: ThrusterBubble[] = [];
  private godRays: THREE.Mesh[] = [];
  private seaFans: Array<{ obj: THREE.Object3D; baseRotZ: number; phase: number }> = [];
  private satelliteReefs: THREE.Object3D[] = [];

  // Marine Fauna: 16 Lyretail Anthias Reef Fish + Majestic AI-3D Green Sea Turtle (Package 1)
  private fishGroup = new THREE.Group();
  private fishes: Array<{ obj: THREE.Object3D; radius: number; speed: number; phase: number; y: number }> = [];
  private fishSwimUniform = { value: 0 };
  private seaTurtle: THREE.Object3D | null = null;
  private turtleSwimUniform = { value: 0 };
  private turtleOrbitRadius = 2.05;
  private turtleOrbitY = 1.82;
  private shockwaveProgress = 0;

  // Package 2: Overhead TMS Tether Winch Cage + Dynamic Physical Catenary Fiber-Optic Cable + LUMINA-2 Drone
  private tmsCageOrigin = new THREE.Vector3(-0.48, 4.35, -1.75);
  private tetherSocketAnchor: THREE.Object3D | null = null;
  private tetherLine!: THREE.Line;
  private tetherGlowLine!: THREE.Line;
  private tetherPackets: THREE.Mesh[] = [];
  private tetherPointsCount = 26;
  private luminaDrone: THREE.Object3D | null = null;
  private luminaRotorL: THREE.Object3D | null = null;
  private luminaRotorR: THREE.Object3D | null = null;
  private luminaLaserCone!: THREE.Mesh;
  private luminaSpot!: THREE.SpotLight;

  // ROV & Sub-Assemblies
  private rovRoot = new THREE.Group();
  private rovBaseNominal = new THREE.Vector3(0, 1.58, -0.54);
  private rovOffset = new THREE.Vector3();
  private rovVel = new THREE.Vector3();
  private rovRoll = 0;
  private rovPitch = 0;
  private currentSpeedMs = 0.65;
  private stationErrorMm = 1.2;
  private thrustersN = [14.2, 14.2, 13.8, 13.8, 9.4, 9.4];
  private thrusterAnchors: THREE.Object3D[] = [];
  private impellerRotors: THREE.Object3D[] = [];
  private spotLeft!: THREE.SpotLight;
  private spotRight!: THREE.SpotLight;

  // Carousel, Debris Basket & Templates
  private carouselTray: THREE.Object3D | null = null;
  private debrisBasket: THREE.Object3D | null = null;
  private carouselSpecimens: Array<THREE.Object3D | null> = [];
  private coralTemplate: THREE.Object3D | null = null;
  private debrisTemplate: THREE.Object3D | null = null;
  private fishTemplate: THREE.Object3D | null = null;
  private heldCoral: THREE.Object3D | null = null;
  private heldDebris: THREE.Object3D | null = null;

  // Dual 5-DOF Robotic Arms & Smooth Cubic Trajectory Waypoints
  private leftArm: ArmKinematicChain | null = null;
  private rightArm: ArmKinematicChain | null = null;
  private leftTargetWorld = new THREE.Vector3(-0.38, 0.98, 0.22);
  private rightTargetWorld = new THREE.Vector3(0.38, 1.02, 0.22);
  private smoothedLeftTarget = new THREE.Vector3(-0.38, 0.98, 0.22);
  private smoothedRightTarget = new THREE.Vector3(0.38, 1.02, 0.22);
  private leftStageStart = new THREE.Vector3(-0.38, 0.98, 0.22);
  private rightStageStart = new THREE.Vector3(0.38, 1.02, 0.22);
  private leftGizmo!: THREE.Mesh;
  private rightGizmo!: THREE.Mesh;

  // UV Curing Laser & Acoustic Scan Cone
  private uvLaserActive = false;
  private uvBeamMesh!: THREE.Mesh;
  private uvImpactGlow!: THREE.PointLight;
  private sonarConeMesh!: THREE.Mesh;

  // Reef, Solid-Body 3D Collision Envelope & 3 Verified 10cm-Grid Grafting Sockets
  private reefRoot = new THREE.Group();
  private reefCollider: ReefSolidCollider | null = null;
  private sockets: ReefSocket[] = [];

  // Autonomous 6-Stage Surgery State Machine
  private activeSocketIdx = 0;
  private autoStage: 'SCAN' | 'CLEAR_DEBRIS' | 'PICK' | 'INSERT' | 'UV_CURE' | 'BLOOM' | 'COMPLETE' = 'SCAN';
  private stageTimer = 0;
  private phaseCode = 'PHASE 01/06';
  private missionStageLabel = 'INITIALIZING SUBSEA SYSTEMS';

  // Interactive 3D Gizmo Dragging
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane();
  private draggingArm: 'left' | 'right' | null = null;
  private dragHit = new THREE.Vector3();

  constructor(container: HTMLElement, onTelemetry: (snap: SimTelemetrySnapshot) => void) {
    this.container = container;
    this.onTelemetry = onTelemetry;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x041320);
    this.scene.fog = new THREE.FogExp2(0x051929, 0.062);

    const w = Math.max(320, container.clientWidth);
    const h = Math.max(320, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(43, w / h, 0.05, 90);
    this.camera.position.set(1.98, 2.28, 3.15);

    // Secondary ROV Nose-Cam inside Sapphire Pressure Dome (used for both PiP & Full-Screen FPV Cockpit!)
    this.noseCam = new THREE.PerspectiveCamera(58, 264 / 152, 0.04, 28);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.autoClear = false;

    while (container.firstChild) {
      container.removeChild(container.firstChild);
    }
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.target.set(0, 0.92, 0.04);
    this.controls.minDistance = 1.1;
    this.controls.maxDistance = 10.5;
    this.controls.maxPolarAngle = Math.PI * 0.492;

    this.setupLightingAndAbyssalSeafloor();
    this.setupVisualHelpersAndCatenaryTether();
    void this.loadAllRoboticsAssemblies();

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);

    this.emitTelemetry();
    this.animate();
  }

  private setupLightingAndAbyssalSeafloor(): void {
    this.scene.add(new THREE.HemisphereLight(0x58cbf9, 0x041322, 0.86));

    this.sunShaftLight = new THREE.DirectionalLight(0x90e0ff, 1.32);
    this.sunShaftLight.position.set(3.6, 9.5, 4.2);
    this.scene.add(this.sunShaftLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.74);
    rimLight.position.set(-5.2, 4.2, -4.6);
    this.scene.add(rimLight);

    // 360° Undulating Abyssal Sand-Dune Valley Terrain Mesh with Caustics & Bioluminescent Shockwave
    const terrainGeo = new THREE.PlaneGeometry(36, 36, 80, 80);
    terrainGeo.rotateX(-Math.PI / 2);
    const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const x = tPos.getX(i);
      const z = tPos.getZ(i);
      const dist = Math.hypot(x, z);
      const outer = THREE.MathUtils.smoothstep(dist, 1.4, 5.8);
      const dune =
        (Math.sin(x * 0.62 + Math.cos(z * 0.48)) * 0.36 +
          Math.cos(z * 1.05 - x * 0.38) * 0.20 +
          Math.sin(x * 3.2 + z * 2.1) * 0.038) *
        outer;
      tPos.setY(i, -0.16 + dune);
    }
    terrainGeo.computeVertexNormals();
    const floor = new THREE.Mesh(terrainGeo, this.seafloorMat);
    floor.name = '__env_floor';
    this.scene.add(floor);

    // Distant Deep-Sea Volcanic Seamount Canyon Walls
    const spireMat = new THREE.MeshStandardMaterial({ color: 0x071d2e, roughness: 0.92, metalness: 0.05 });
    [
      [-7.5, -6.4, 3.6, 2.0],
      [-4.2, -8.2, 4.4, 2.5],
      [4.8, -7.4, 3.8, 2.1],
      [8.0, -5.2, 3.2, 1.8],
      [-8.2, 2.2, 2.8, 1.7],
      [7.6, 2.8, 3.0, 1.8],
    ].forEach(([sx, sz, sh, sr], idx) => {
      const m = new THREE.Mesh(new THREE.ConeGeometry(sr, sh, 9), spireMat);
      m.position.set(sx, sh * 0.42 - 0.3, sz);
      m.rotation.y = idx * 1.1;
      m.name = '__env_spire';
      this.scene.add(m);
    });

    // Volumetric Underwater Sunlight God-Ray Shafts
    const rayGeo = new THREE.CylinderGeometry(0.42, 1.65, 9.5, 16, 1, true);
    const rayMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.045,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    [
      [-2.4, 4.2, -2.5, -0.22],
      [0.7, 4.4, -1.8, -0.18],
      [3.0, 4.0, -2.9, -0.24],
    ].forEach(([rx, ry, rz, tilt]) => {
      const ray = new THREE.Mesh(rayGeo, rayMat);
      ray.position.set(rx, ry, rz);
      ray.rotation.z = tilt;
      ray.rotation.x = 0.16;
      ray.name = '__env_godray';
      this.scene.add(ray);
      this.godRays.push(ray);
    });

    // Marine Snow / Plankton Micro-Particles
    const pCount = 260;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 13;
      pPos[i * 3 + 1] = Math.random() * 5.6;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 13;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    this.marineSnow = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({ color: 0x99f6e4, size: 0.026, transparent: true, opacity: 0.62 })
    );
    this.marineSnow.name = '__env_particles';
    this.scene.add(this.marineSnow);

    // 6-Thruster Cavitation Micro-Bubble Stream Particles
    const bCount = 170;
    const bPos = new Float32Array(bCount * 3);
    for (let i = 0; i < bCount; i++) {
      this.bubbles.push({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, life: 0 });
      bPos[i * 3 + 1] = -10;
    }
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    this.thrusterBubblesPoints = new THREE.Points(
      bGeo,
      new THREE.PointsMaterial({
        color: 0xe0f2fe,
        size: 0.032,
        transparent: true,
        opacity: 0.74,
        blending: THREE.AdditiveBlending,
      })
    );
    this.thrusterBubblesPoints.name = '__env_bubbles';
    this.scene.add(this.thrusterBubblesPoints);

    this.fishGroup.name = '__env_fish';
    this.scene.add(this.fishGroup);
  }

  private setupVisualHelpersAndCatenaryTether(): void {
    const makeGizmo = (hex: number) => {
      const g = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.068, 1),
        new THREE.MeshBasicMaterial({ color: hex, wireframe: true })
      );
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), new THREE.MeshBasicMaterial({ color: hex })));
      g.visible = false;
      g.name = '__env_gizmo';
      this.scene.add(g);
      return g;
    };
    this.leftGizmo = makeGizmo(0x6cd3f7);
    this.rightGizmo = makeGizmo(0xa78bfa);

    // 405nm UV Bio-Cement Laser Beam
    const beamGeo = new THREE.CylinderGeometry(0.010, 0.024, 1.0, 12, 1, true);
    beamGeo.translate(0, 0.5, 0);
    beamGeo.rotateX(Math.PI / 2);
    this.uvBeamMesh = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0xb794f4,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    this.uvBeamMesh.visible = false;
    this.uvBeamMesh.name = '__env_uvbeam';
    this.scene.add(this.uvBeamMesh);

    this.uvImpactGlow = new THREE.PointLight(0xc084fc, 0, 2.5);
    this.scene.add(this.uvImpactGlow);

    // Acoustic Bathymetry Sonar Cone
    const coneGeo = new THREE.ConeGeometry(0.26, 0.82, 24, 1, true);
    coneGeo.translate(0, -0.41, 0);
    coneGeo.rotateX(-Math.PI / 2);
    this.sonarConeMesh = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({
        color: 0x6cd3f7,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.sonarConeMesh.visible = false;
    this.sonarConeMesh.name = '__env_sonarcone';
    this.scene.add(this.sonarConeMesh);

    // Package 2A: Dynamic Physical Catenary Fiber-Optic Umbilical Tether + Optical Data Pulse Nodes!
    const tetherBuf = new Float32Array(this.tetherPointsCount * 3);
    const tetherGeo = new THREE.BufferGeometry();
    tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherBuf, 3));
    this.tetherLine = new THREE.Line(
      tetherGeo,
      new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.88 })
    );
    this.tetherLine.name = '__env_tether';
    this.tetherLine.frustumCulled = false;
    this.scene.add(this.tetherLine);

    this.tetherGlowLine = new THREE.Line(
      tetherGeo,
      new THREE.LineBasicMaterial({
        color: 0x6cd3f7,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
      })
    );
    this.tetherGlowLine.name = '__env_tetherglow';
    this.tetherGlowLine.frustumCulled = false;
    this.scene.add(this.tetherGlowLine);

    const pktGeo = new THREE.SphereGeometry(0.022, 10, 8);
    const pktMat = new THREE.MeshBasicMaterial({
      color: 0x6cd3f7,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
    });
    for (let i = 0; i < 5; i++) {
      const pkt = new THREE.Mesh(pktGeo, pktMat);
      pkt.name = '__env_tetherpkt';
      this.scene.add(pkt);
      this.tetherPackets.push(pkt);
    }

    // Package 2B: LUMINA-2 Companion Micro-AUV 532nm Emerald Laser Profiling Cone + Cross-Spotlight
    const lConeGeo = new THREE.ConeGeometry(0.19, 0.95, 20, 1, true);
    lConeGeo.translate(0, -0.475, 0);
    lConeGeo.rotateX(-Math.PI / 2);
    this.luminaLaserCone = new THREE.Mesh(
      lConeGeo,
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.luminaLaserCone.name = '__env_luminalaser';
    this.scene.add(this.luminaLaserCone);

    this.luminaSpot = new THREE.SpotLight(0xa7f3d0, 1.35, 4.8, Math.PI * 0.24, 0.65, 1.3);
    this.scene.add(this.luminaSpot, this.luminaSpot.target);
  }

  private loadGlb(file: string): Promise<THREE.Group> {
    return new Promise((resolve, reject) => {
      this.loader.load(
        `./assets/models/${file}`,
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => reject(err)
      );
    });
  }

  private attachTurtleFlipperVertexAnimation(turtleRoot: THREE.Object3D): void {
    turtleRoot.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uSwimTime = this.turtleSwimUniform;
        shader.vertexShader = `uniform float uSwimTime;\n` + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          /* glsl */ `
            #include <begin_vertex>
            float wingSpan = max(0.0, abs(transformed.x) - 0.17);
            transformed.y += sin(uSwimTime * 2.8 - wingSpan * 2.6) * wingSpan * 0.48;
            transformed.z -= cos(uSwimTime * 2.8) * wingSpan * 0.08;
          `
        );
      };
      mesh.material = mat;
    });
  }

  private attachFishUndulationVertexAnimation(fishRoot: THREE.Object3D, phaseOffset: number): void {
    fishRoot.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const mesh = obj as THREE.Mesh;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uFishTime = this.fishSwimUniform;
        shader.uniforms.uFishPhase = { value: phaseOffset };
        shader.vertexShader = `uniform float uFishTime;\nuniform float uFishPhase;\n` + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          /* glsl */ `
            #include <begin_vertex>
            float tailDist = max(0.0, 0.06 - transformed.z);
            transformed.x += sin(uFishTime * 11.5 + uFishPhase - tailDist * 14.0) * tailDist * tailDist * 1.45;
          `
        );
      };
      mesh.material = mat;
    });
  }

  private registerInspectableMaterials(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (!mesh.geometry.attributes.normal) {
          mesh.geometry.computeVertexNormals();
        }
        if (!this.originalMaterials.has(mesh.uuid)) {
          this.originalMaterials.set(mesh.uuid, mesh.material);
          this.xrayMaterials.set(mesh.uuid, createTorqueXRayMaterial(0.22));
        }
      }
    });
  }

  private buildReefLidarPointCloud(reefObj: THREE.Object3D): void {
    // Package 4: Sample ~14,500 real 3D surface points directly from the AI-reconstructed coral reef geometry!
    const sampled: number[] = [];
    reefObj.updateMatrixWorld(true);
    reefObj.traverse((node) => {
      if (!(node as THREE.Mesh).isMesh) return;
      const mesh = node as THREE.Mesh;
      const posAttr = mesh.geometry.attributes.position as THREE.BufferAttribute;
      if (!posAttr) return;
      const stride = Math.max(1, Math.floor(posAttr.count / 14500));
      const v = new THREE.Vector3();
      for (let i = 0; i < posAttr.count; i += stride) {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
        // Lift 8mm off surface so laser splats never Z-fight against PBR rock
        sampled.push(v.x, v.y + 0.008, v.z);
      }
    });
    if (sampled.length === 0) return;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(sampled, 3));
    this.lidarPointsObj = new THREE.Points(geo, this.lidarMat);
    this.lidarPointsObj.name = '__env_lidarcloud';
    this.lidarPointsObj.visible = this.lidarCloudEnabled;
    this.lidarPointCount = sampled.length / 3;
    this.scene.add(this.lidarPointsObj);
  }

  private async loadAllRoboticsAssemblies(): Promise<void> {
    try {
      const [
        hull,
        reef,
        reefSat,
        coralPlug,
        armGrip,
        armUv,
        impeller,
        carousel,
        fishGlb,
        debrisGlb,
        turtleGlb,
        luminaGlb,
        seaFanGlb,
        tmsCageGlb,
      ] = await Promise.all([
        this.loadGlb('rov_manta_hull.glb'),
        this.loadGlb('coral_reef_outcrop.glb'),
        this.loadGlb('coral_reef_satellite.glb'),
        this.loadGlb('acropora_coral_plug.glb'),
        this.loadGlb('manipulator_arm_gripper.glb'),
        this.loadGlb('manipulator_arm_uvlance.glb'),
        this.loadGlb('thruster_impeller.glb'),
        this.loadGlb('specimen_carousel.glb'),
        this.loadGlb('reef_fish.glb'),
        this.loadGlb('dead_coral_debris.glb'),
        this.loadGlb('sea_turtle.glb'),
        this.loadGlb('lumina_drone.glb'),
        this.loadGlb('gorgonian_seafan.glb'),
        this.loadGlb('tms_tether_cage.glb'),
      ]);
      if (this.disposed) return;

      this.coralTemplate = coralPlug;
      this.debrisTemplate = debrisGlb;
      this.fishTemplate = fishGlb;

      // 1. Populate 16 Normal-Mapped 3D Lyretail Anthias Reef Fish with GPU Body-Tail Undulation
      for (let i = 0; i < 16; i++) {
        const fClone = this.fishTemplate.clone(true);
        const phase = Math.random() * Math.PI * 2;
        fClone.scale.setScalar(0.85 + (i % 3) * 0.18);
        this.attachFishUndulationVertexAnimation(fClone, phase);
        this.fishGroup.add(fClone);
        this.fishes.push({
          obj: fClone,
          radius: 0.9 + Math.random() * 1.25,
          speed: 0.52 + Math.random() * 0.52,
          phase,
          y: 0.48 + Math.random() * 1.05,
        });
      }

      // 2. Assemble Primary Normal-Mapped Porous AI Coral Reef + 14,500-Point 3D LiDAR Cloud
      this.reefRoot.position.set(0, -0.08, 0.16);
      this.reefRoot.add(reef);
      this.scene.add(this.reefRoot);
      this.reefRoot.updateMatrixWorld(true);
      this.registerInspectableMaterials(reef);
      this.buildReefLidarPointCloud(this.reefRoot);

      // Package 1A: 360° Mesophotic Coral Canyon — 3 Surrounding Satellite Reef Outcrops + 7 Swaying Gorgonian Sea Fans!
      [
        [-2.75, -0.22, -1.35, 0.76, 1.15],
        [2.85, -0.24, -1.15, 0.80, -1.35],
        [-0.35, -0.28, -3.35, 0.88, 2.45],
      ].forEach(([rx, ry, rz, rs, ryaw]) => {
        const sat = reefSat.clone(true);
        sat.position.set(rx, ry, rz);
        sat.scale.setScalar(rs);
        sat.rotation.y = ryaw;
        this.registerInspectableMaterials(sat);
        this.scene.add(sat);
        this.satelliteReefs.push(sat);
      });

      [
        [-1.42, -0.14, 0.58, 0.92, 0.45],
        [1.46, -0.14, 0.52, 0.96, -0.62],
        [-1.95, -0.12, -0.65, 1.08, 1.18],
        [2.02, -0.12, -0.55, 1.04, -1.12],
        [-1.08, -0.15, -1.55, 0.88, 0.85],
        [1.18, -0.15, -1.48, 0.90, -0.95],
        [0.12, -0.16, 1.48, 0.76, 2.75],
      ].forEach(([fx, fy, fz, fs, fyaw], idx) => {
        const fan = seaFanGlb.clone(true);
        fan.position.set(fx, fy, fz);
        fan.scale.setScalar(fs);
        fan.rotation.y = fyaw;
        this.registerInspectableMaterials(fan);
        this.scene.add(fan);
        this.seaFans.push({ obj: fan, baseRotZ: 0, phase: idx * 1.15 });
      });

      // Package 1B: Majestic AI-3D Green Sea Turtle (Chelonia mydas) with GPU Flipper-Flapping Vertex Shader!
      this.attachTurtleFlipperVertexAnimation(turtleGlb);
      this.registerInspectableMaterials(turtleGlb);
      turtleGlb.position.set(-3.2, 2.15, -1.5);
      this.scene.add(turtleGlb);
      this.seaTurtle = turtleGlb;

      // Package 2: Overhead TMS Tether Winch Cage + LUMINA-2 Autonomous Companion Micro-AUV Drone!
      tmsCageGlb.position.set(-0.48, 4.52, -1.75);
      this.registerInspectableMaterials(tmsCageGlb);
      this.scene.add(tmsCageGlb);
      tmsCageGlb.updateMatrixWorld(true);
      const tmsExit = tmsCageGlb.getObjectByName('TetherExit');
      if (tmsExit) tmsExit.getWorldPosition(this.tmsCageOrigin);

      this.registerInspectableMaterials(luminaGlb);
      this.luminaRotorL = luminaGlb.getObjectByName('DroneRotor_L') ?? null;
      this.luminaRotorR = luminaGlb.getObjectByName('DroneRotor_R') ?? null;
      luminaGlb.position.set(1.15, 1.25, 0.75);
      this.scene.add(luminaGlb);
      this.luminaDrone = luminaGlb;

      // Bind 3 Verified 10cm-Grid Carved Reef Sockets
      const fallbackSockets = [
        new THREE.Vector3(-0.32, 0.87, 0.115),
        new THREE.Vector3(0.085, 0.77, 0.265),
        new THREE.Vector3(0.335, 0.85, 0.005),
      ];
      for (let i = 0; i < 3; i++) {
        const node = reef.getObjectByName(`Socket_${i}`);
        const wp = new THREE.Vector3();
        if (node) {
          node.getWorldPosition(wp);
        } else {
          wp.copy(fallbackSockets[i]).add(this.reefRoot.position);
        }
        const reticle = new THREE.Mesh(
          new THREE.RingGeometry(0.092, 0.118, 28),
          new THREE.MeshBasicMaterial({
            color: 0x6cd3f7,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.88,
          })
        );
        reticle.rotation.x = -Math.PI / 2;
        reticle.position.copy(wp).add(new THREE.Vector3(0, 0.015, 0));
        reticle.name = '__env_reticle';
        this.scene.add(reticle);

        this.sockets.push({
          index: i,
          localPos: wp.clone().sub(this.reefRoot.position),
          worldPos: wp,
          debrisCleared: false,
          grafted: false,
          reticle,
          debrisObj: null,
          plantedCoral: null,
        });
      }

      // Build watertight 72x72 Solid-Mesh 3D Coral Reef Collision Envelope from actual reef triangles!
      this.reefCollider = new ReefSolidCollider(
        this.reefRoot,
        this.sockets.map((s) => s.worldPos)
      );

      // 3. Assemble Ultra-HD 2K Open-Duct Manta ROV Hull + 6 High-Contrast Brushed-Titanium Thrusters
      // Hover at (0, 1.76, -0.28) — clear overhead crane surgical geometry for all 3 carved reef sockets!
      this.rovBaseNominal.set(0, 1.76, -0.28);
      this.rovRoot.position.copy(this.rovBaseNominal);
      this.rovRoot.add(hull);
      this.scene.add(this.rovRoot);
      this.registerInspectableMaterials(hull);
      this.debrisBasket = hull.getObjectByName('Debris_Basket') ?? this.rovRoot;
      this.tetherSocketAnchor = hull.getObjectByName('Tether_Socket') ?? this.rovRoot;

      this.noseCam.position.set(0, -0.03, 0.76);
      this.noseCam.lookAt(0, -0.82, 1.38);
      this.rovRoot.add(this.noseCam);

      const makeSpot = (xOff: number) => {
        const sp = new THREE.SpotLight(0xbae6fd, 2.15, 6.8, Math.PI * 0.29, 0.62, 1.32);
        sp.position.set(xOff, -0.02, 0.56);
        sp.target.position.set(xOff * 0.35, -1.05, 1.18);
        this.rovRoot.add(sp, sp.target);
        return sp;
      };
      this.spotLeft = makeSpot(-0.28);
      this.spotRight = makeSpot(0.28);

      const thrusterNames = ['Thruster_FL', 'Thruster_FR', 'Thruster_RL', 'Thruster_RR', 'Thruster_AftL', 'Thruster_AftR'];
      thrusterNames.forEach((tName, idx) => {
        const anchor = hull.getObjectByName(tName);
        const unit = impeller.clone(true);
        this.registerInspectableMaterials(unit);
        if (anchor) {
          unit.position.copy(anchor.position);
          if (idx < 2) {
            unit.rotation.x = Math.PI / 2;
            unit.scale.setScalar(1.05);
          } else if (idx < 4) {
            unit.rotation.x = Math.PI / 2;
            unit.scale.setScalar(0.55);
          } else {
            unit.scale.setScalar(1.12);
          }
        }
        this.rovRoot.add(unit);
        this.thrusterAnchors.push(unit);
        const rotor = unit.getObjectByName('ImpellerRotor') ?? unit;
        this.impellerRotors.push(rotor);
      });

      // 4. Ventral 5-Slot Rotating Coral Specimen Nursery Carousel (forward surgical bay for ergonomic front-of-shoulder reach)
      carousel.position.set(0, -0.18, 0.16);
      this.rovRoot.add(carousel);
      this.registerInspectableMaterials(carousel);
      this.carouselTray = carousel.getObjectByName('CarouselTray') ?? carousel;
      this.populateCarouselSpecimens();

      // 5. Dual 5-DOF Aerospace Titanium Surgical Manipulator Arms (with Carbon-Twill Normal Maps & Hydraulic Hoses!)
      armGrip.position.set(-0.30, -0.12, 0.38);
      armGrip.rotation.set(0.32, 0, 0);
      this.rovRoot.add(armGrip);
      this.registerInspectableMaterials(armGrip);
      this.leftArm = bindArmChain(armGrip, 'left');

      armUv.position.set(0.30, -0.12, 0.38);
      armUv.rotation.set(0.32, 0, 0);
      this.rovRoot.add(armUv);
      this.registerInspectableMaterials(armUv);
      this.rightArm = bindArmChain(armUv, 'right');

      this.rovRoot.updateMatrixWorld(true);
      this.ready = true;
      this.resetMission();
      this.emitTelemetry();
    } catch (err) {
      console.error('Failed loading THALASSA-8 v5.0 Flagship assemblies:', err);
    }
  }

  private populateCarouselSpecimens(): void {
    for (const old of this.carouselSpecimens) {
      if (old && old.parent) old.parent.remove(old);
    }
    this.carouselSpecimens = [];
    if (!this.carouselTray || !this.coralTemplate) return;

    for (let i = 0; i < 5; i++) {
      const anchor = this.carouselTray.getObjectByName(`SlotAnchor_${i}`);
      const clone = this.coralTemplate.clone(true);
      clone.scale.setScalar(0.72);
      this.setCoralBioluminescence(clone, 0.28);
      this.registerInspectableMaterials(clone);
      if (anchor) {
        anchor.add(clone);
      } else {
        const a = (i * Math.PI * 2) / 5;
        clone.position.set(Math.cos(a) * 0.155, 0.025, Math.sin(a) * 0.155);
        this.carouselTray.add(clone);
      }
      this.carouselSpecimens.push(clone);
    }
  }

  private populateSocketDebris(): void {
    if (!this.debrisTemplate) return;
    for (const s of this.sockets) {
      if (s.debrisObj && s.debrisObj.parent) {
        s.debrisObj.parent.remove(s.debrisObj);
      }
      const d = this.debrisTemplate.clone(true);
      d.position.copy(s.worldPos);
      d.rotation.y = s.index * 2.1;
      this.registerInspectableMaterials(d);
      this.scene.add(d);
      s.debrisObj = d;
      s.debrisCleared = false;
    }
  }

  private setCoralBioluminescence(coralObj: THREE.Object3D, glowStrength: number): void {
    coralObj.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        if (Array.isArray(mesh.material)) return;
        // Clone once per coral specimen so per-frame UV curing only updates a float uniform (zero shader recompile lag!)
        if (!mesh.userData.__uniqueBioMat) {
          const cloned = (mesh.material as THREE.MeshStandardMaterial).clone();
          mesh.material = cloned;
          mesh.userData.__uniqueBioMat = cloned;
          this.originalMaterials.set(mesh.uuid, cloned);
        }
        const bioMat = mesh.userData.__uniqueBioMat as THREE.MeshStandardMaterial;
        if ('emissiveIntensity' in bioMat) {
          bioMat.emissiveIntensity = glowStrength;
        }
      }
    });
  }

  // ==================== PUBLIC CONTROLS FOR V5.0 UI ====================

  public setControlMode(mode: ControlMode): void {
    oceanAudio.unlock();
    this.controlMode = mode;
    this.leftGizmo.visible = mode === 'teleop_ik';
    this.rightGizmo.visible = mode === 'teleop_ik';
    if (this.leftArm) {
      this.leftArm.endEffector.getWorldPosition(this.smoothedLeftTarget);
      this.leftStageStart.copy(this.smoothedLeftTarget);
      for (let i = 0; i < 5; i++) {
        this.leftArm.ikAnglesRad[i] = this.leftArm.anglesRad[i];
        this.leftArm.jointVelRad[i] = 0;
      }
    }
    if (this.rightArm) {
      this.rightArm.endEffector.getWorldPosition(this.smoothedRightTarget);
      this.rightStageStart.copy(this.smoothedRightTarget);
      for (let i = 0; i < 5; i++) {
        this.rightArm.ikAnglesRad[i] = this.rightArm.anglesRad[i];
        this.rightArm.jointVelRad[i] = 0;
      }
    }
    if (mode === 'pilot_wasd') {
      this.uvLaserActive = false;
      this.sonarConeMesh.visible = false;
      this.pilotOffset.set(0, 0, 0);
      this.pilotVel.set(0, 0, 0);
      this.phaseCode = 'PILOT [WASD]';
      this.missionStageLabel = 'WASD SURGE/SWAY · Q/E HEAVE · [F] EXECUTE SURGICAL GRAFT';
    } else if (mode === 'teleop_ik') {
      this.uvLaserActive = false;
      this.sonarConeMesh.visible = false;
      if (this.leftArm) this.leftArm.endEffector.getWorldPosition(this.leftTargetWorld);
      if (this.rightArm) this.rightArm.endEffector.getWorldPosition(this.rightTargetWorld);
      this.phaseCode = 'TELE-OP IK';
      this.missionStageLabel = 'DRAG 3D TARGET GIZMOS OR SELECT REEF SOCKET';
    } else if (mode === 'manual_fk') {
      this.uvLaserActive = false;
      this.sonarConeMesh.visible = false;
      this.phaseCode = 'MANUAL FK';
      this.missionStageLabel = 'DIRECT JOINT SERVO ACTUATION (J1–J5)';
    } else {
      this.pilotOffset.set(0, 0, 0);
      this.pilotYaw = 0;
      this.stageTimer = 0;
    }
    this.emitTelemetry();
  }

  public executePilotSurgicalAction(): void {
    oceanAudio.unlock();
    // Find nearest un-grafted socket & perform instant interactive step (Clear Rubble -> Graft & UV Cure!)
    let targetSock = this.sockets.find((s) => !s.grafted);
    if (!targetSock) {
      this.resetMission();
      this.setControlMode('pilot_wasd');
      return;
    }
    this.activeSocketIdx = targetSock.index;
    if (!targetSock.debrisCleared) {
      if (targetSock.debrisObj && targetSock.debrisObj.parent) {
        targetSock.debrisObj.parent.remove(targetSock.debrisObj);
      }
      targetSock.debrisObj = null;
      targetSock.debrisCleared = true;
      (targetSock.reticle.material as THREE.MeshBasicMaterial).color.setHex(0x6cd3f7);
      oceanAudio.playServoLock();
      this.missionStageLabel = `SOCKET 0${targetSock.index + 1}/03 // RUBBLE CLEARED — PRESS [F] AGAIN TO GRAFT & UV CURE`;
    } else {
      const spec = this.coralTemplate?.clone(true);
      if (spec) {
        spec.position.copy(targetSock.worldPos);
        spec.rotation.set(0, targetSock.index * 1.7, 0);
        spec.scale.setScalar(1.05);
        this.setCoralBioluminescence(spec, 2.55);
        this.registerInspectableMaterials(spec);
        this.scene.add(spec);
        targetSock.plantedCoral = spec;
      }
      targetSock.grafted = true;
      (targetSock.reticle.material as THREE.MeshBasicMaterial).color.setHex(0x4ade80);
      this.uvLaserActive = true;
      setTimeout(() => {
        this.uvLaserActive = false;
      }, 900);
      oceanAudio.playUvCureChord();

      const allDone = this.sockets.every((s) => s.grafted);
      if (allDone) {
        this.ecosystemReborn = true;
        this.shockwaveProgress = 0.01;
        this.phaseCode = 'ECOSYSTEM REBORN';
        this.missionStageLabel = 'ALL 3/3 GRAFTS CURED — GREEN SEA TURTLE & REEF BLOOM ACTIVE';
      } else {
        this.missionStageLabel = `SOCKET 0${targetSock.index + 1}/03 // ACROPORA GRAFT BONDED — FLY TO NEXT SOCKET`;
      }
    }
    this.applyActiveSensorMaterials();
    this.emitTelemetry();
  }

  public setSensorMode(mode: SensorMode): void {
    oceanAudio.unlock();
    if (mode === 'sonar') oceanAudio.playSonarPing();
    this.sensorMode = mode;
    this.applyActiveSensorMaterials();
    this.emitTelemetry();
  }

  public setWireframeOverlay(enabled: boolean): void {
    this.wireframeOverlay = enabled;
    this.applyActiveSensorMaterials();
    this.emitTelemetry();
  }

  public toggleLidarCloud(): void {
    oceanAudio.unlock();
    this.lidarCloudEnabled = !this.lidarCloudEnabled;
    if (this.lidarPointsObj) {
      this.lidarPointsObj.visible = this.lidarCloudEnabled;
    }
    if (this.lidarCloudEnabled) oceanAudio.playSonarPing();
    this.emitTelemetry();
  }

  public toggleStormSurge(): void {
    oceanAudio.unlock();
    this.stormSurgeActive = !this.stormSurgeActive;
    this.currentSpeedMs = this.stormSurgeActive ? 2.25 : 0.65;
    this.emitTelemetry();
  }

  public toggleFpvCockpit(): void {
    oceanAudio.unlock();
    this.fpvCockpit = !this.fpvCockpit;
    if (this.fpvCockpit) {
      this.directorCam = false;
      this.directorShotName = 'SAPPHIRE FPV DOME';
    } else {
      this.directorShotName = 'MANUAL ORBIT';
    }
    this.emitTelemetry();
  }

  public toggleDirectorCam(): void {
    this.directorCam = !this.directorCam;
    if (this.directorCam) {
      this.fpvCockpit = false;
    } else {
      this.directorShotName = 'MANUAL ORBIT';
    }
    this.emitTelemetry();
  }

  public togglePip(): void {
    this.pipEnabled = !this.pipEnabled;
    this.emitTelemetry();
  }

  public toggleShowcaseRecording(): void {
    if (this.recordingWebm) {
      if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
      this.recordingWebm = false;
      this.emitTelemetry();
      return;
    }

    try {
      const stream = this.renderer.domElement.captureStream(30);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      this.recordedChunks = [];
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_500_000 });
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this.recordedChunks.push(ev.data);
      };
      rec.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'thalassa8_v5_robotics_showcase.webm';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        this.recordingWebm = false;
        this.emitTelemetry();
      };
      // Automatically turn on Director Cam if user wasn't in FPV or Tele-op so showcase recording looks cinematic!
      if (!this.directorCam && !this.fpvCockpit && this.controlMode === 'auto') {
        this.directorCam = true;
      }
      rec.start(250);
      this.mediaRecorder = rec;
      this.recordingWebm = true;
      this.recordingStartT = this.clock.elapsedTime;
      this.emitTelemetry();
    } catch (err) {
      console.warn('WebM captureStream unavailable:', err);
    }
  }

  private applyActiveSensorMaterials(): void {
    const applyToTree = (root: THREE.Object3D | null) => {
      if (!root) return;
      root.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        if (mesh.name.startsWith('__env')) return;

        if (this.sensorMode === 'optical') {
          const orig = this.originalMaterials.get(mesh.uuid);
          if (orig) mesh.material = orig;
        } else if (this.sensorMode === 'sonar') {
          mesh.material = this.sonarMat;
        } else if (this.sensorMode === 'xray') {
          const xr = this.xrayMaterials.get(mesh.uuid);
          if (xr) mesh.material = xr;
        } else if (this.sensorMode === 'clay') {
          mesh.material = this.clayMat;
        }

        const mat = mesh.material as THREE.MeshStandardMaterial;
        if ('wireframe' in mat && this.sensorMode !== 'sonar') {
          mat.wireframe = this.wireframeOverlay;
        }
      });
    };

    applyToTree(this.rovRoot);
    applyToTree(this.reefRoot);
    applyToTree(this.seaTurtle);
    applyToTree(this.luminaDrone);
    applyToTree(this.heldCoral);
    for (const sat of this.satelliteReefs) applyToTree(sat);
    for (const fan of this.seaFans) applyToTree(fan.obj);
    for (const s of this.sockets) {
      if (s.plantedCoral) applyToTree(s.plantedCoral);
      if (s.debrisObj) applyToTree(s.debrisObj);
    }
  }

  public setCurrentSpeed(speedMs: number): void {
    this.currentSpeedMs = THREE.MathUtils.clamp(speedMs, 0, 2.5);
    this.stormSurgeActive = this.currentSpeedMs >= 2.0;
    this.emitTelemetry();
  }

  public setSelectedArm(arm: 'left' | 'right'): void {
    this.selectedArm = arm;
    this.emitTelemetry();
  }

  public setManualJointAngleDeg(arm: 'left' | 'right', jointIdx: number, deg: number): void {
    const chain = arm === 'left' ? this.leftArm : this.rightArm;
    if (!chain || jointIdx < 0 || jointIdx >= 5) return;
    if (this.controlMode !== 'manual_fk') {
      this.setControlMode('manual_fk');
    }
    const c = ARM_CONSTRAINTS[jointIdx];
    const clamped = THREE.MathUtils.clamp(deg, c.minDeg, c.maxDeg);
    chain.anglesRad[jointIdx] = THREE.MathUtils.degToRad(clamped);
    applyJointAngles(chain);
    enforceArmOutsideSolidReef(chain, this.reefCollider);
    this.emitTelemetry();
  }

  public toggleGripper(): void {
    oceanAudio.unlock();
    oceanAudio.playServoLock();
    if (!this.leftArm) return;
    this.leftArm.targetGripperClosed = this.leftArm.targetGripperClosed > 0.5 ? 0 : 1;
    if (this.controlMode === 'manual_fk') {
      this.leftArm.gripperClosed = this.leftArm.targetGripperClosed;
      applyJointAngles(this.leftArm);
    }
    this.emitTelemetry();
  }

  public toggleUvLaser(): void {
    oceanAudio.unlock();
    this.uvLaserActive = !this.uvLaserActive;
    if (this.uvLaserActive) oceanAudio.playUvCureChord();
    this.emitTelemetry();
  }

  public snapTeleopToSocket(socketIdx: number): void {
    const s = this.sockets[socketIdx];
    if (!s) return;
    if (this.controlMode !== 'teleop_ik') {
      this.setControlMode('teleop_ik');
    }
    if (this.selectedArm === 'left') {
      this.leftTargetWorld.copy(s.worldPos).add(new THREE.Vector3(0, 0.06, 0));
    } else {
      this.rightTargetWorld.copy(s.worldPos).add(new THREE.Vector3(0.14, 0.16, 0.1));
    }
    oceanAudio.playServoLock();
    this.emitTelemetry();
  }

  public resetMission(): void {
    oceanAudio.unlock();
    for (const s of this.sockets) {
      s.grafted = false;
      s.debrisCleared = false;
      if (s.plantedCoral) {
        this.scene.remove(s.plantedCoral);
        s.plantedCoral = null;
      }
      (s.reticle.material as THREE.MeshBasicMaterial).color.setHex(0xfbbf24);
    }
    if (this.heldCoral && this.heldCoral.parent) {
      this.heldCoral.parent.remove(this.heldCoral);
      this.heldCoral = null;
    }
    if (this.heldDebris && this.heldDebris.parent) {
      this.heldDebris.parent.remove(this.heldDebris);
      this.heldDebris = null;
    }
    this.populateCarouselSpecimens();
    this.populateSocketDebris();
    this.applyActiveSensorMaterials();
    this.activeSocketIdx = 0;
    this.autoStage = 'SCAN';
    this.stageTimer = 0;
    const initL = this.rovBaseNominal.clone().add(new THREE.Vector3(-0.36, -0.38, 0.85));
    const initR = this.rovBaseNominal.clone().add(new THREE.Vector3(0.36, -0.38, 0.85));
    this.leftTargetWorld.copy(initL);
    this.rightTargetWorld.copy(initR);
    this.smoothedLeftTarget.copy(initL);
    this.smoothedRightTarget.copy(initR);
    this.leftStageStart.copy(initL);
    this.rightStageStart.copy(initR);
    if (this.leftArm) {
      this.leftArm.gripperClosed = 0;
      this.leftArm.targetGripperClosed = 0;
      this.leftArm.jointVelRad.fill(0);
    }
    if (this.rightArm) {
      this.rightArm.jointVelRad.fill(0);
    }
    this.ecosystemReborn = false;
    this.shockwaveProgress = 0;
    this.seafloorMat.uniforms.uPulseProgress.value = 0;
    this.uvLaserActive = false;
    this.controlMode = 'auto';
    this.pilotOffset.set(0, 0, 0);
    this.pilotYaw = 0;
    this.leftGizmo.visible = false;
    this.rightGizmo.visible = false;
    this.trajectoryLog = [];
    this.emitTelemetry();
  }

  public exportUrdf(): void {
    downloadTextFile('thalassa8_coral_surgeon_rov.urdf', generateThalassaUrdfXml(), 'application/xml');
  }

  public exportTrajectoryJson(): void {
    const payload = {
      robot: 'THALASSA-8 + LUMINA-2 Cooperative Multi-Agent Subsea Coral Micro-Grafting Digital Twin (v5.0 Flagship)',
      pipeline:
        '5 Meshy 7.5 Flagship 2K PBR Sculptures + TRELLIS 2K Structured-Latent + Blender 5.3.1 Sobel Normal Maps & 5-DOF Kinematics',
      meshyTaskIds: {
        rovMantaHull: '01a2bdc5-7ff2-718c-944c-88ccf299b92d',
        porousCoralReef: '01a2bdca-0ebd-76ec-97d5-0e1e22bcd3f1',
        acroporaCoralPlug: '01a2bdcc-71ca-7794-be2d-88a5f4c3aec2',
        greenSeaTurtle: '01a2c74d-8f73-7168-867d-35fbdf75c4d4',
        lumina2CompanionAuv: '01a2c74f-3172-755c-b7f8-f6118652586b',
      },
      sampleCount: this.trajectoryLog.length,
      frames: this.trajectoryLog,
    };
    downloadTextFile('thalassa8_v5_sim2real_trajectory.json', JSON.stringify(payload, null, 2), 'application/json');
  }

  public toggleMute(): void {
    oceanAudio.unlock();
    oceanAudio.muted = !oceanAudio.muted;
    this.emitTelemetry();
  }

  // ==================== MAIN 60 FPS SIMULATION & DUAL-VIEWPORT RENDER LOOP ====================

  private animate = (): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const dt = Math.min(0.05, this.clock.getDelta());
    const t = this.clock.elapsedTime;

    this.fpsFrames++;
    this.fpsAccum += dt;
    if (this.fpsAccum >= 0.45) {
      this.currentFps = Math.min(144, Math.round(this.fpsFrames / this.fpsAccum));
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    // Auto-stop WebM showcase recorder at 60s
    if (this.recordingWebm && t - this.recordingStartT >= 60.0) {
      this.toggleShowcaseRecording();
    }

    if (this.directorCam && !this.fpvCockpit) {
      this.updateDirectorCamera(dt, t);
    }
    if (!this.fpvCockpit) {
      this.controls.update();
    }

    this.updateEcosystemTurtleAndLuminaSwarm(dt, t);

    if (this.ready && this.leftArm && this.rightArm) {
      this.updatePilotAndPidStationKeeping(dt, t);
      this.updateCatenaryFiberOpticTether(t);
      this.updateRoboticsControl(dt, t);
      this.updateLaserNoseCamAndXRay(t);
      this.recordTrajectorySample(dt, t);
    }

    this.renderMainAndNoseCamPip();

    this.uiEmitAccum += dt;
    if (this.uiEmitAccum >= 0.1) {
      this.uiEmitAccum = 0;
      this.emitTelemetry();
    }
  };

  private renderMainAndNoseCamPip(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;

    // 1. Full-Screen Main Viewport (either Orbit/Director 3rd-person OR Full-Screen Sapphire FPV Cockpit!)
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, w, h);
    this.renderer.clear();
    if (this.fpvCockpit && this.ready) {
      this.noseCam.aspect = w / Math.max(1, h);
      this.noseCam.updateProjectionMatrix();
      this.renderer.render(this.scene, this.noseCam);
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // 2. Picture-in-Picture Sub-Monitor (shows Nose-Cam when in 3rd-person, or External Chase Cam when in FPV Cockpit!)
    if (this.pipEnabled && this.ready && w >= 720 && h >= 480) {
      const pipW = 264;
      const pipH = 152;
      const pipX = Math.round((w - pipW) * 0.5);
      const pipY = 14;

      this.renderer.setScissorTest(true);
      this.renderer.setScissor(pipX, pipY, pipW, pipH);
      this.renderer.setViewport(pipX, pipY, pipW, pipH);
      this.renderer.clearDepth();

      if (this.fpvCockpit) {
        const origAspect = this.camera.aspect;
        this.camera.aspect = pipW / pipH;
        this.camera.updateProjectionMatrix();
        this.renderer.render(this.scene, this.camera);
        this.camera.aspect = origAspect;
        this.camera.updateProjectionMatrix();
      } else {
        this.noseCam.aspect = pipW / pipH;
        this.noseCam.updateProjectionMatrix();
        this.renderer.render(this.scene, this.noseCam);
      }
      this.renderer.setScissorTest(false);
    }
  }

  private updateDirectorCamera(dt: number, t: number): void {
    // 5-Shot Cinema Broadcast Choreography (includes Ecosystem Sea Turtle & LUMINA-2 Swarm Angle!)
    const cycle = this.ecosystemReborn ? 4 : Math.floor((t / 6.5) % 4);
    const desiredPos = new THREE.Vector3();
    const desiredTgt = new THREE.Vector3(0, 0.9, 0.08);
    const activeSock = this.sockets[Math.min(2, this.activeSocketIdx)]?.worldPos ?? desiredTgt;

    if (cycle === 0) {
      this.directorShotName = 'CAM 01 // WIDE CANYON ORBIT';
      const a = t * 0.23;
      desiredPos.set(Math.sin(a) * 3.15, 2.08, Math.cos(a) * 3.15);
      desiredTgt.set(0, 0.95, 0.02);
    } else if (cycle === 1) {
      this.directorShotName = 'CAM 02 // MACRO SURGICAL';
      desiredPos.set(activeSock.x + 0.88, activeSock.y + 0.52, activeSock.z + 1.08);
      desiredTgt.copy(activeSock).add(new THREE.Vector3(0, 0.06, 0));
    } else if (cycle === 2) {
      this.directorShotName = 'CAM 03 // SWARM & UMBILICAL';
      desiredPos.set(-1.65, 2.55, 1.35);
      desiredTgt.copy(this.rovRoot.position).add(new THREE.Vector3(0.2, -0.25, 0.35));
    } else if (cycle === 3) {
      this.directorShotName = 'CAM 04 // LOW REEF HERO';
      desiredPos.set(-1.55 + Math.sin(t * 0.3) * 0.45, 0.86, 2.15);
      desiredTgt.set(0, 0.96, 0.06);
    } else {
      this.directorShotName = 'CAM 05 // ECOSYSTEM FINALE';
      const a = t * 0.32;
      desiredPos.set(Math.sin(a) * 3.35, 1.85, Math.cos(a) * 3.35);
      desiredTgt.set(0, 1.12, 0.05);
    }

    this.camera.position.lerp(desiredPos, dt * 1.9);
    this.controls.target.lerp(desiredTgt, dt * 2.2);
  }

  private updateEcosystemTurtleAndLuminaSwarm(dt: number, t: number): void {
    this.seafloorMat.uniforms.uTime.value = t;
    this.sonarMat.uniforms.uTime.value = t;
    this.sonarMat.uniforms.uScanOrigin.value.copy(this.rovRoot.position);
    this.lidarMat.uniforms.uTime.value = t;
    this.lidarMat.uniforms.uScanZ.value = Math.sin(t * 1.45) * 0.85 + 0.16;

    // Animated Caustic Sunlight Shimmer across ROV carbon hull & coral shelves (Package 5)
    this.sunShaftLight.intensity = 1.28 + Math.sin(t * 3.1) * 0.14 + Math.cos(t * 4.7) * 0.08;

    // Bioluminescent Shockwave Ring Expansion during Ecosystem Reborn Finale!
    if (this.shockwaveProgress > 0) {
      this.shockwaveProgress += dt * 0.28;
      if (this.shockwaveProgress >= 1.0) {
        this.shockwaveProgress = this.ecosystemReborn ? 0.01 : 0;
      }
      this.seafloorMat.uniforms.uPulseProgress.value = this.shockwaveProgress;
    }

    this.godRays.forEach((ray, i) => {
      (ray.material as THREE.MeshBasicMaterial).opacity = 0.038 + Math.sin(t * 0.9 + i * 1.7) * 0.015;
    });

    // Swaying Crimson & Violet Gorgonian Sea-Fan Colonies in Ocean Current
    const swayAmp = 0.025 + this.currentSpeedMs * 0.038;
    for (const sf of this.seaFans) {
      sf.obj.rotation.z = sf.baseRotZ + Math.sin(t * 1.55 + sf.phase) * swayAmp;
      sf.obj.rotation.x = Math.cos(t * 1.2 + sf.phase) * swayAmp * 0.6;
    }

    // Drift Marine Snow
    const pos = this.marineSnow.geometry.attributes.position as THREE.BufferAttribute;
    const driftX = (0.14 + this.currentSpeedMs * 0.58) * dt;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i) + driftX;
      let y = pos.getY(i) - 0.075 * dt;
      if (x > 6.5) x = -6.5;
      if (y < -0.1) y = 5.4;
      pos.setX(i, x);
      pos.setY(i, y);
    }
    pos.needsUpdate = true;

    // 6-Thruster Cavitation Micro-Bubble Physics
    if (this.ready && this.thrusterAnchors.length > 0) {
      const bAttr = this.thrusterBubblesPoints.geometry.attributes.position as THREE.BufferAttribute;
      const tmpW = new THREE.Vector3();
      for (let i = 0; i < this.bubbles.length; i++) {
        const b = this.bubbles[i];
        b.life -= dt;
        if (b.life <= 0) {
          const tIdx = i % this.thrusterAnchors.length;
          const force = this.thrustersN[tIdx] ?? 12;
          if (Math.random() < (force / 46) * 0.52) {
            this.thrusterAnchors[tIdx].getWorldPosition(tmpW);
            b.x = tmpW.x + (Math.random() - 0.5) * 0.07;
            b.y = tmpW.y + (Math.random() - 0.5) * 0.05;
            b.z = tmpW.z + (Math.random() - 0.5) * 0.07;
            b.vx = (Math.random() - 0.5) * 0.35 + this.currentSpeedMs * 0.32;
            b.vy = (tIdx < 4 ? 0.58 : 0.26) + Math.random() * 0.45;
            b.vz = (tIdx >= 4 ? -0.9 : 0) + (Math.random() - 0.5) * 0.3;
            b.life = 0.6 + Math.random() * 0.9;
          } else {
            b.y = -10;
          }
        } else {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.z += b.vz * dt;
        }
        bAttr.setXYZ(i, b.x, b.y, b.z);
      }
      bAttr.needsUpdate = true;
    }

    // Swim 16 3D Lyretail Anthias Reef Fish with GPU Vertex Body-Tail Undulation
    this.fishSwimUniform.value = t;
    const graftedCount = this.sockets.filter((s) => s.grafted).length;
    const visibleFish = 6 + graftedCount * 3 + (this.ecosystemReborn ? 1 : 0);
    this.fishes.forEach((f, idx) => {
      f.obj.visible = idx < visibleFish;
      if (!f.obj.visible) return;
      const a = t * f.speed + f.phase;
      const r = f.radius - graftedCount * 0.09;
      const nx = Math.cos(a) * r;
      const nz = 0.16 + Math.sin(a) * r * 0.78;
      const ny = f.y + Math.sin(t * 2.1 + f.phase) * 0.08;
      f.obj.position.set(nx, ny, nz);
      f.obj.rotation.y = -a;
    });

    // Package 1B: Animate Majestic AI-3D Green Sea Turtle visibly across center canyon & close reef pass on finale!
    this.turtleSwimUniform.value = t * (this.ecosystemReborn ? 1.3 : 1.0);
    if (this.seaTurtle) {
      const targetR = this.ecosystemReborn ? 1.28 : 2.05;
      const targetY = this.ecosystemReborn ? 1.22 : 1.82;
      this.turtleOrbitRadius = THREE.MathUtils.lerp(this.turtleOrbitRadius, targetR, dt * 1.2);
      this.turtleOrbitY = THREE.MathUtils.lerp(this.turtleOrbitY, targetY, dt * 1.2);

      const ta = t * (this.ecosystemReborn ? 0.42 : 0.28) + 1.15;
      const tx = Math.cos(ta) * this.turtleOrbitRadius;
      const tz = (this.ecosystemReborn ? 0.35 : -0.35) + Math.sin(ta) * this.turtleOrbitRadius * 0.62;
      const ty = this.turtleOrbitY + Math.sin(t * 1.15) * 0.12;
      const nextA = ta + 0.05;
      const lookX = Math.cos(nextA) * this.turtleOrbitRadius;
      const lookZ = (this.ecosystemReborn ? 0.35 : -0.35) + Math.sin(nextA) * this.turtleOrbitRadius * 0.62;

      this.seaTurtle.position.set(tx, ty, tz);
      this.seaTurtle.lookAt(lookX, ty + Math.cos(t * 1.15) * 0.02, lookZ);
      this.seaTurtle.rotateZ(this.ecosystemReborn ? 0.20 : 0.12);
    }

    // Package 2B: LUMINA-2 Autonomous Companion Micro-AUV Cooperative Swarm Orbit + 532nm Laser Fan!
    if (this.luminaDrone) {
      const activeSock = this.sockets[Math.min(2, this.activeSocketIdx)]?.worldPos ?? new THREE.Vector3(0, 0.8, 0.2);
      const da = t * 0.48;
      const dx = Math.cos(da) * 1.18 + 0.25;
      const dz = 0.32 + Math.sin(da) * 0.92;
      const dy = 1.18 + Math.sin(t * 1.9) * 0.08;
      this.luminaDrone.position.set(dx, dy, dz);
      this.luminaDrone.lookAt(activeSock);

      if (this.luminaRotorL) this.luminaRotorL.rotation.y += dt * 26.0;
      if (this.luminaRotorR) this.luminaRotorR.rotation.y -= dt * 26.0;

      const laserOrig = this.luminaDrone.getObjectByName('LuminaLaserOrigin') ?? this.luminaDrone;
      const lw = new THREE.Vector3();
      laserOrig.getWorldPosition(lw);
      const dist = lw.distanceTo(activeSock);
      this.luminaLaserCone.position.copy(lw);
      this.luminaLaserCone.lookAt(activeSock);
      this.luminaLaserCone.scale.set(1, 1, dist / 0.95);
      (this.luminaLaserCone.material as THREE.MeshBasicMaterial).opacity =
        0.13 + Math.sin(t * 8.0) * 0.04;

      this.luminaSpot.position.copy(lw);
      this.luminaSpot.target.position.copy(activeSock);
      this.luminaStatus = this.ecosystemReborn
        ? 'SWARM BIO-SCAN // 100%'
        : `LOCKED SOCK 0${Math.min(3, this.activeSocketIdx + 1)} // ${(dist * 1000).toFixed(0)}mm`;
    }

    // Pulse Reef Socket Reticles
    for (let i = 0; i < this.sockets.length; i++) {
      const s = this.sockets[i];
      const pulse = i === this.activeSocketIdx && !s.grafted ? 1.0 + Math.sin(t * 7) * 0.14 : 1.0;
      s.reticle.scale.setScalar(pulse);
    }
  }

  private updateCatenaryFiberOpticTether(t: number): void {
    // Package 2A: Compute physical sagging + ocean-current-bowed catenary curve from TMS Cage to ROV dorsal socket!
    const endPos = new THREE.Vector3();
    if (this.tetherSocketAnchor) {
      this.tetherSocketAnchor.getWorldPosition(endPos);
    } else {
      endPos.copy(this.rovRoot.position).add(new THREE.Vector3(0, 0.24, -0.16));
    }

    const attr = this.tetherLine.geometry.attributes.position as THREE.BufferAttribute;
    const n = this.tetherPointsCount;
    const tmp = new THREE.Vector3();

    const sampleCatenary = (u: number, out: THREE.Vector3) => {
      out.lerpVectors(this.tmsCageOrigin, endPos, u);
      const sag = Math.sin(u * Math.PI);
      // Gravity catenary sag + downstream hydrodynamic drag bow!
      out.y -= sag * 0.42;
      out.x += sag * (0.18 + this.currentSpeedMs * 0.34 + Math.sin(t * 2.1 + u * 4.0) * 0.04);
      out.z += sag * (0.14 + Math.cos(t * 1.7 + u * 3.0) * 0.04);
    };

    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      sampleCatenary(u, tmp);
      attr.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
    attr.needsUpdate = true;

    // Zip 5 Glowing Cyan Optical Telemetry Packets along the fiber-optic tether!
    this.tetherPackets.forEach((pkt, idx) => {
      const u = (t * 0.45 + idx / this.tetherPackets.length) % 1.0;
      sampleCatenary(u, pkt.position);
    });
  }

  private updatePilotAndPidStationKeeping(dt: number, t: number): void {
    const rawCurrentWave =
      this.currentSpeedMs * (0.78 + 0.22 * Math.sin(t * 1.8) + 0.12 * Math.cos(t * 3.1));
    this.waveAccum += dt;
    if (this.waveAccum >= 0.12) {
      this.waveAccum = 0;
      this.currentWaveform.push(Number(rawCurrentWave.toFixed(2)));
      if (this.currentWaveform.length > 28) this.currentWaveform.shift();
    }

    // Package 3: Interactive WASD Pilot Flight Propulsion
    let pilotThrottleMag = 0;
    if (this.controlMode === 'pilot_wasd') {
      let fwd = 0;
      let strafe = 0;
      let heave = 0;
      if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) fwd += 1;
      if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) fwd -= 1;
      if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) strafe += 1;
      if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) strafe -= 1;
      if (this.keysDown.has('KeyE') || this.keysDown.has('Space')) heave += 1;
      if (this.keysDown.has('KeyQ') || this.keysDown.has('ShiftLeft')) heave -= 1;

      pilotThrottleMag = Math.hypot(fwd, strafe, heave);
      this.pilotVel.x = THREE.MathUtils.lerp(this.pilotVel.x, -strafe * 1.15, dt * 4.5);
      this.pilotVel.y = THREE.MathUtils.lerp(this.pilotVel.y, heave * 0.85, dt * 4.5);
      this.pilotVel.z = THREE.MathUtils.lerp(this.pilotVel.z, fwd * 1.15, dt * 4.5);

      this.pilotOffset.addScaledVector(this.pilotVel, dt);
      this.pilotOffset.x = THREE.MathUtils.clamp(this.pilotOffset.x, -1.8, 1.8);
      this.pilotOffset.y = THREE.MathUtils.clamp(this.pilotOffset.y, -0.45, 1.35);
      this.pilotOffset.z = THREE.MathUtils.clamp(this.pilotOffset.z, -1.6, 1.25);
      this.pilotYaw = THREE.MathUtils.lerp(this.pilotYaw, strafe * 0.25, dt * 3.5);
    }

    const distForceX = Math.sin(t * 1.35) * this.currentSpeedMs * 0.55 + this.currentSpeedMs * 0.35;
    const distForceY = Math.cos(t * 1.9) * this.currentSpeedMs * 0.28;
    const distForceZ = Math.sin(t * 1.1 + 1.2) * this.currentSpeedMs * 0.42;

    const kp = 26.0;
    const kd = 9.5;
    const ax = distForceX - kp * this.rovOffset.x - kd * this.rovVel.x;
    const ay = distForceY - kp * this.rovOffset.y - kd * this.rovVel.y;
    const az = distForceZ - kp * this.rovOffset.z - kd * this.rovVel.z;

    this.rovVel.x += ax * dt;
    this.rovVel.y += ay * dt;
    this.rovVel.z += az * dt;
    this.rovOffset.addScaledVector(this.rovVel, dt);

    this.rovRoll = THREE.MathUtils.lerp(
      this.rovRoll,
      -distForceX * 0.042 - this.pilotVel.x * 0.12,
      dt * 5
    );
    this.rovPitch = THREE.MathUtils.lerp(
      this.rovPitch,
      distForceZ * 0.038 + this.pilotVel.z * 0.10,
      dt * 5
    );

    const desiredHoverX =
      this.controlMode === 'auto' && this.sockets[this.activeSocketIdx]
        ? this.sockets[this.activeSocketIdx].worldPos.x * 0.45
        : 0;
    this.rovBaseNominal.x = THREE.MathUtils.lerp(this.rovBaseNominal.x, desiredHoverX, dt * 1.6);

    this.rovRoot.position.copy(this.rovBaseNominal).add(this.pilotOffset).add(this.rovOffset);
    // Solid-Reef ROV Hull Floor Protection: prevent ROV belly/arms from diving into solid coral rock!
    if (this.reefCollider) {
      let minSafeRovY = 0.65;
      for (const [ox, oz] of [
        [0, 0],
        [-0.45, 0.25],
        [0.45, 0.25],
        [0, 0.52],
        [0, -0.35],
      ] as const) {
        const ceil = this.reefCollider.queryCeilingY(
          this.rovRoot.position.x + ox,
          this.rovRoot.position.z + oz,
          false
        );
        minSafeRovY = Math.max(minSafeRovY, ceil + 0.44);
      }
      if (this.rovRoot.position.y < minSafeRovY) {
        const lift = minSafeRovY - this.rovRoot.position.y;
        this.rovRoot.position.y = minSafeRovY;
        if (this.controlMode === 'pilot_wasd') {
          this.pilotOffset.y += lift;
          this.pilotVel.y = Math.max(0, this.pilotVel.y);
        }
      }
    }
    this.rovRoot.rotation.set(this.rovPitch, this.pilotYaw, this.rovRoll);
    this.rovRoot.updateMatrixWorld(true);

    this.stationErrorMm = Number((this.rovOffset.length() * 1000).toFixed(1));

    const baseHeave = 13.5 + Math.abs(ay) * 8.0 + Math.abs(this.pilotVel.y) * 14.0;
    const rollDiff = this.rovRoll * 45;
    const pitchDiff = this.rovPitch * 45;
    const surgeLoad = 8.5 + this.currentSpeedMs * 12.4 + Math.abs(ax) * 6.0 + pilotThrottleMag * 12.5;

    this.thrustersN = [
      Number(THREE.MathUtils.clamp(baseHeave - rollDiff + pitchDiff, 2, 49).toFixed(1)),
      Number(THREE.MathUtils.clamp(baseHeave + rollDiff + pitchDiff, 2, 49).toFixed(1)),
      Number(THREE.MathUtils.clamp(baseHeave - rollDiff - pitchDiff, 2, 49).toFixed(1)),
      Number(THREE.MathUtils.clamp(baseHeave + rollDiff - pitchDiff, 2, 49).toFixed(1)),
      Number(THREE.MathUtils.clamp(surgeLoad + distForceX * 5.0, 2, 52).toFixed(1)),
      Number(THREE.MathUtils.clamp(surgeLoad - distForceX * 5.0, 2, 52).toFixed(1)),
    ];

    this.impellerRotors.forEach((rotor, idx) => {
      const rpmSpeed = 8.0 + (this.thrustersN[idx] ?? 12) * 0.68;
      rotor.rotation.z += dt * rpmSpeed * (idx % 2 === 0 ? 1 : -1);
    });
  }

  private transitionAutoStage(
    next: 'SCAN' | 'CLEAR_DEBRIS' | 'PICK' | 'INSERT' | 'UV_CURE' | 'BLOOM' | 'COMPLETE'
  ): void {
    this.leftStageStart.copy(this.smoothedLeftTarget);
    this.rightStageStart.copy(this.smoothedRightTarget);
    this.autoStage = next;
    this.stageTimer = 0;
  }

  private updateRoboticsControl(dt: number, t: number): void {
    if (!this.leftArm || !this.rightArm) return;

    if (this.controlMode === 'auto') {
      this.stepAutonomousTwoStageSurgery(dt, t);
      const smoothAlpha = 1.0 - Math.exp(-dt * 10.5);
      this.smoothedLeftTarget.lerp(this.leftTargetWorld, smoothAlpha);
      this.smoothedRightTarget.lerp(this.rightTargetWorld, smoothAlpha);
      const carrying = this.heldCoral !== null || this.heldDebris !== null;
      solveArmIK(this.leftArm, this.smoothedLeftTarget, dt, this.currentSpeedMs, carrying, 8, this.reefCollider);
      solveArmIK(this.rightArm, this.smoothedRightTarget, dt, this.currentSpeedMs, false, 8, this.reefCollider);
    } else if (this.controlMode === 'pilot_wasd') {
      const nearest = this.sockets.find((s) => !s.grafted) ?? this.sockets[0];
      if (nearest && this.rovRoot.position.distanceTo(nearest.worldPos) < 1.95) {
        this.activeSocketIdx = nearest.index;
        this.leftTargetWorld.copy(nearest.worldPos).add(new THREE.Vector3(0, 0.08, 0));
        this.rightTargetWorld.copy(nearest.worldPos).add(new THREE.Vector3(0.16, 0.18, 0.14));
      } else {
        this.leftTargetWorld.copy(this.rovRoot.position).add(new THREE.Vector3(-0.36, -0.38, 0.85));
        this.rightTargetWorld.copy(this.rovRoot.position).add(new THREE.Vector3(0.36, -0.38, 0.85));
      }
      const smoothAlpha = 1.0 - Math.exp(-dt * 9.0);
      this.smoothedLeftTarget.lerp(this.leftTargetWorld, smoothAlpha);
      this.smoothedRightTarget.lerp(this.rightTargetWorld, smoothAlpha);
      solveArmIK(this.leftArm, this.smoothedLeftTarget, dt, this.currentSpeedMs, false, 8, this.reefCollider);
      solveArmIK(this.rightArm, this.smoothedRightTarget, dt, this.currentSpeedMs, false, 8, this.reefCollider);
    } else if (this.controlMode === 'teleop_ik') {
      if (this.reefCollider) {
        this.reefCollider.clampTargetOutsideReef(this.leftTargetWorld, 0.022, true);
        this.reefCollider.clampTargetOutsideReef(this.rightTargetWorld, 0.022, true);
      }
      this.leftGizmo.position.copy(this.leftTargetWorld);
      this.rightGizmo.position.copy(this.rightTargetWorld);
      this.leftGizmo.rotation.y = t * 1.4;
      this.rightGizmo.rotation.y = -t * 1.4;
      this.smoothedLeftTarget.copy(this.leftTargetWorld);
      this.smoothedRightTarget.copy(this.rightTargetWorld);
      solveArmIK(
        this.leftArm,
        this.leftTargetWorld,
        dt,
        this.currentSpeedMs,
        this.leftArm.targetGripperClosed > 0.5,
        8,
        this.reefCollider
      );
      solveArmIK(this.rightArm, this.rightTargetWorld, dt, this.currentSpeedMs, false, 8, this.reefCollider);
    } else {
      enforceArmOutsideSolidReef(this.leftArm, this.reefCollider);
      enforceArmOutsideSolidReef(this.rightArm, this.reefCollider);
    }
  }

  private stepAutonomousTwoStageSurgery(dt: number, t: number): void {
    if (!this.leftArm || !this.rightArm) return;
    this.stageTimer += dt;

    const easeCubic = (x: number) => {
      const c = THREE.MathUtils.clamp(x, 0, 1);
      return c * c * (3 - 2 * c);
    };

    const socket = this.sockets[this.activeSocketIdx];
    if (!socket || this.autoStage === 'COMPLETE') {
      if (!this.ecosystemReborn) {
        this.ecosystemReborn = true;
        this.shockwaveProgress = 0.01;
      }
      this.phaseCode = 'ECOSYSTEM REBORN';
      this.missionStageLabel = 'ALL 3/3 REEF SOCKETS RESTORED — GREEN SEA TURTLE & BIOLUMINESCENCE ACTIVE';
      this.uvLaserActive = false;
      this.sonarConeMesh.visible = false;
      const u = easeCubic(this.stageTimer / 1.2);
      this.leftTargetWorld.lerpVectors(
        this.leftStageStart,
        this.rovRoot.position.clone().add(new THREE.Vector3(-0.38, -0.36, 0.90)),
        u
      );
      this.rightTargetWorld.lerpVectors(
        this.rightStageStart,
        this.rovRoot.position.clone().add(new THREE.Vector3(0.38, -0.36, 0.90)),
        u
      );
      if (this.stageTimer >= 8.0) {
        this.resetMission();
      }
      return;
    }

    const carouselPickupPos = this.rovRoot.position.clone().add(new THREE.Vector3(-0.12, -0.25, 0.40));
    const basketDropPos = this.rovRoot.position.clone().add(new THREE.Vector3(-0.15, -0.24, 0.38));
    const leftStowPos = this.rovRoot.position.clone().add(new THREE.Vector3(-0.35, -0.38, 0.82));
    const socketPos = socket.worldPos;
    const tag = `SOCKET 0${this.activeSocketIdx + 1}/03`;

    if (this.autoStage === 'SCAN') {
      this.phaseCode = 'PHASE 01/06';
      this.missionStageLabel = `${tag} // COOPERATIVE ACOUSTIC & LUMINA-2 LASER SCAN`;
      this.uvLaserActive = false;
      this.sonarConeMesh.visible = true;
      this.leftArm.targetGripperClosed = 0;

      const u = easeCubic(this.stageTimer / 0.85);
      this.leftTargetWorld.lerpVectors(this.leftStageStart, leftStowPos, u);
      const scanOrbit = new THREE.Vector3(
        socketPos.x + Math.sin(t * 2.2) * 0.09,
        socketPos.y + 0.34,
        socketPos.z + Math.cos(t * 2.2) * 0.09
      );
      this.rightTargetWorld.lerpVectors(this.rightStageStart, scanOrbit, u);

      const rightTip = new THREE.Vector3();
      this.rightArm.endEffector.getWorldPosition(rightTip);
      this.sonarConeMesh.position.copy(rightTip);
      this.sonarConeMesh.lookAt(socketPos);

      if (this.stageTimer >= 1.9) {
        oceanAudio.playSonarPing();
        this.sonarConeMesh.visible = false;
        this.transitionAutoStage(socket.debrisCleared ? 'PICK' : 'CLEAR_DEBRIS');
      }
    } else if (this.autoStage === 'CLEAR_DEBRIS') {
      this.phaseCode = 'PHASE 02/06';
      this.missionStageLabel = `${tag} // EXTRACTING DEAD RUBBLE TO RECOVERY BASKET`;
      const standbyR = new THREE.Vector3(socketPos.x + 0.24, socketPos.y + 0.34, socketPos.z + 0.16);
      this.rightTargetWorld.lerpVectors(this.rightStageStart, standbyR, easeCubic(this.stageTimer / 0.8));

      const grabPos = socketPos.clone().add(new THREE.Vector3(0, 0.03, 0));
      if (this.stageTimer < 1.2) {
        const u = easeCubic(this.stageTimer / 1.1);
        this.leftTargetWorld.lerpVectors(this.leftStageStart, grabPos, u);
        this.leftTargetWorld.y += Math.sin(u * Math.PI) * 0.10;
      } else if (this.stageTimer < 2.4) {
        if (!this.heldDebris && socket.debrisObj) {
          this.leftArm.targetGripperClosed = 1;
          oceanAudio.playServoLock();
          if (socket.debrisObj.parent) socket.debrisObj.parent.remove(socket.debrisObj);
          socket.debrisObj.position.set(0, -0.02, 0.04);
          this.leftArm.endEffector.add(socket.debrisObj);
          this.heldDebris = socket.debrisObj;
          socket.debrisObj = null;
          socket.debrisCleared = true;
          (socket.reticle.material as THREE.MeshBasicMaterial).color.setHex(0x6cd3f7);
        }
        const u = easeCubic((this.stageTimer - 1.2) / 1.1);
        this.leftTargetWorld.lerpVectors(grabPos, basketDropPos, u);
        this.leftTargetWorld.y += Math.sin(u * Math.PI) * 0.16;
      } else {
        if (this.heldDebris) {
          this.leftArm.targetGripperClosed = 0;
          if (this.heldDebris.parent) this.heldDebris.parent.remove(this.heldDebris);
          if (this.debrisBasket) {
            this.heldDebris.position.set((this.activeSocketIdx - 1) * 0.035, 0.015, 0);
            this.heldDebris.scale.setScalar(0.62);
            this.debrisBasket.add(this.heldDebris);
          }
          this.heldDebris = null;
        }
        this.transitionAutoStage('PICK');
      }
    } else if (this.autoStage === 'PICK') {
      this.phaseCode = 'PHASE 03/06';
      this.missionStageLabel = `${tag} // RETRIEVING ACROPORA PLUG FROM NURSERY CAROUSEL`;
      const u = easeCubic(this.stageTimer / 0.95);
      this.leftTargetWorld.lerpVectors(this.leftStageStart, carouselPickupPos, u);
      const standbyR = new THREE.Vector3(socketPos.x + 0.24, socketPos.y + 0.32, socketPos.z + 0.18);
      this.rightTargetWorld.lerpVectors(this.rightStageStart, standbyR, u);

      if (this.carouselTray) {
        const desiredYaw = -(this.activeSocketIdx * Math.PI * 2) / 5;
        this.carouselTray.rotation.y = THREE.MathUtils.lerp(this.carouselTray.rotation.y, desiredYaw, dt * 5);
      }

      if (this.stageTimer >= 1.2 && !this.heldCoral) {
        this.leftArm.targetGripperClosed = 1;
        oceanAudio.playServoLock();
        const spec = this.carouselSpecimens[this.activeSocketIdx];
        if (spec) {
          if (spec.parent) spec.parent.remove(spec);
          const tipW = new THREE.Vector3();
          this.leftArm.endEffector.getWorldPosition(tipW);
          spec.position.set(tipW.x, tipW.y - 0.04, tipW.z);
          spec.rotation.set(0, this.activeSocketIdx * 1.7, 0);
          spec.scale.setScalar(0.95);
          this.scene.add(spec);
          this.heldCoral = spec;
        }
      }

      if (this.stageTimer >= 1.95) {
        this.transitionAutoStage('INSERT');
      }
    } else if (this.autoStage === 'INSERT') {
      this.phaseCode = 'PHASE 04/06';
      this.missionStageLabel = `${tag} // SUB-MM 5-DOF JACOBIAN IK MICRO-INSERTION`;
      const smoothU = easeCubic(this.stageTimer / 2.0);
      const arcY = Math.sin(smoothU * Math.PI) * 0.24;

      this.leftTargetWorld.lerpVectors(
        this.leftStageStart,
        socketPos.clone().add(new THREE.Vector3(0, 0.04, 0)),
        smoothU
      );
      this.leftTargetWorld.y += arcY;

      const cureApproachR = new THREE.Vector3(socketPos.x + 0.18, socketPos.y + 0.21, socketPos.z + 0.15);
      this.rightTargetWorld.lerpVectors(this.rightStageStart, cureApproachR, smoothU);

      if (this.stageTimer >= 2.15) {
        oceanAudio.playServoLock();
        this.transitionAutoStage('UV_CURE');
      }
    } else if (this.autoStage === 'UV_CURE') {
      this.phaseCode = 'PHASE 05/06';
      this.missionStageLabel = `${tag} // 405nm UV BIO-CEMENT LASER CURING`;
      this.uvLaserActive = true;
      this.leftTargetWorld.copy(socketPos).add(new THREE.Vector3(0, 0.04, 0));
      const smoothCureOrbit = new THREE.Vector3(
        socketPos.x + 0.16 + Math.sin(t * 2.5) * 0.016,
        socketPos.y + 0.18,
        socketPos.z + 0.14 + Math.cos(t * 2.5) * 0.016
      );
      this.rightTargetWorld.lerpVectors(this.rightStageStart, smoothCureOrbit, easeCubic(this.stageTimer / 0.55));

      if (this.heldCoral) {
        const progress = THREE.MathUtils.clamp(this.stageTimer / 2.05, 0, 1);
        this.setCoralBioluminescence(this.heldCoral, 0.35 + progress * 2.2);
      }

      if (this.stageTimer >= 2.05) {
        this.uvLaserActive = false;
        oceanAudio.playUvCureChord();

        if (this.heldCoral) {
          if (this.heldCoral.parent) this.heldCoral.parent.remove(this.heldCoral);
          this.heldCoral.position.copy(socketPos);
          this.heldCoral.rotation.set(0, this.activeSocketIdx * 1.7, 0);
          this.heldCoral.scale.setScalar(1.05);
          this.setCoralBioluminescence(this.heldCoral, 2.55);
          this.scene.add(this.heldCoral);
          socket.plantedCoral = this.heldCoral;
          this.heldCoral = null;
          this.applyActiveSensorMaterials();
        }
        socket.grafted = true;
        (socket.reticle.material as THREE.MeshBasicMaterial).color.setHex(0x4ade80);
        this.leftArm.targetGripperClosed = 0;
        this.transitionAutoStage('BLOOM');
      }
    } else if (this.autoStage === 'BLOOM') {
      this.phaseCode = 'PHASE 06/06';
      this.missionStageLabel = `${tag} // GRAFT BONDED — BIOLUMINESCENCE ACTIVE`;
      const u = easeCubic(this.stageTimer / 1.0);
      this.leftTargetWorld.lerpVectors(
        this.leftStageStart,
        this.rovRoot.position.clone().add(new THREE.Vector3(-0.38, -0.36, 0.88)),
        u
      );
      this.rightTargetWorld.lerpVectors(
        this.rightStageStart,
        this.rovRoot.position.clone().add(new THREE.Vector3(0.38, -0.36, 0.88)),
        u
      );

      if (this.stageTimer >= 1.2) {
        this.activeSocketIdx++;
        if (this.activeSocketIdx >= this.sockets.length) {
          this.ecosystemReborn = true;
          this.shockwaveProgress = 0.01;
          this.transitionAutoStage('COMPLETE');
        } else {
          this.transitionAutoStage('SCAN');
        }
      }
    }
  }

  private updateLaserNoseCamAndXRay(t: number): void {
    if (!this.leftArm || !this.rightArm) return;

    // Keep held coral locked upright below gripper fingers (branches +Y up, ceramic peg -Y down!)
    if (this.heldCoral && this.leftArm) {
      const tipWorld = new THREE.Vector3();
      this.leftArm.endEffector.getWorldPosition(tipWorld);
      this.heldCoral.position.set(tipWorld.x, tipWorld.y - 0.04, tipWorld.z);
      this.heldCoral.rotation.set(this.rovPitch * 0.35, this.activeSocketIdx * 1.7, this.rovRoll * 0.35);
    }

    const focalPoint =
      (this.controlMode === 'auto' || this.controlMode === 'pilot_wasd') &&
      this.sockets[Math.min(2, this.activeSocketIdx)]
        ? this.sockets[Math.min(2, this.activeSocketIdx)].worldPos
        : this.leftTargetWorld;
    const noseWorld = new THREE.Vector3();
    this.noseCam.getWorldPosition(noseWorld);
    this.noseCam.lookAt(focalPoint);
    this.laserRangeMm = Number((noseWorld.distanceTo(focalPoint) * 1000).toFixed(1));

    if (this.uvLaserActive) {
      const tip = new THREE.Vector3();
      this.rightArm.endEffector.getWorldPosition(tip);
      const target =
        (this.controlMode === 'auto' || this.controlMode === 'pilot_wasd') &&
        this.sockets[Math.min(2, this.activeSocketIdx)]
          ? this.sockets[Math.min(2, this.activeSocketIdx)].worldPos
          : this.rightTargetWorld.clone().add(new THREE.Vector3(0, -0.22, -0.15));
      const dist = Math.max(0.05, tip.distanceTo(target));
      this.uvBeamMesh.visible = true;
      this.uvBeamMesh.position.copy(tip);
      this.uvBeamMesh.lookAt(target);
      this.uvBeamMesh.scale.set(1 + Math.sin(t * 35) * 0.18, 1 + Math.sin(t * 35) * 0.18, dist);
      this.uvImpactGlow.position.copy(target).add(new THREE.Vector3(0, 0.08, 0));
      this.uvImpactGlow.intensity = 3.4 + Math.sin(t * 28) * 0.9;
    } else {
      this.uvBeamMesh.visible = false;
      this.uvImpactGlow.intensity = 0;
    }

    if (this.sensorMode === 'xray') {
      const avgLoad =
        (this.leftArm.torquesNm[1] / 40 + this.rightArm.torquesNm[1] / 40 + this.currentSpeedMs * 0.28) * 0.5;
      for (const mat of this.xrayMaterials.values()) {
        mat.uniforms.uTime.value = t;
        mat.uniforms.uLoad.value = THREE.MathUtils.clamp(avgLoad, 0.12, 0.98);
      }
    }
  }

  private recordTrajectorySample(dt: number, t: number): void {
    if (!this.leftArm || !this.rightArm) return;
    this.recordAccum += dt;
    if (this.recordAccum < 0.25) return;
    this.recordAccum = 0;
    if (this.trajectoryLog.length >= 600) this.trajectoryLog.shift();
    this.trajectoryLog.push({
      t: Number(t.toFixed(2)),
      leftRad: this.leftArm.anglesRad.map((v) => Number(v.toFixed(4))),
      rightRad: this.rightArm.anglesRad.map((v) => Number(v.toFixed(4))),
      leftErrMm: this.leftArm.residualErrorMm,
      rightErrMm: this.rightArm.residualErrorMm,
      thrustersN: [...this.thrustersN],
      graftedCount: this.sockets.filter((s) => s.grafted).length,
    });
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.keysDown.add(e.code);
    if (e.code === 'KeyF' && this.controlMode === 'pilot_wasd') {
      this.executePilotSurgicalAction();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    oceanAudio.unlock();
    if (this.fpvCockpit) return;
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    if (this.controlMode === 'teleop_ik') {
      const gizmoHits = this.raycaster.intersectObjects([this.leftGizmo, this.rightGizmo], true);
      if (gizmoHits.length > 0) {
        let obj: THREE.Object3D | null = gizmoHits[0].object;
        while (obj && obj !== this.leftGizmo && obj !== this.rightGizmo) obj = obj.parent;
        this.draggingArm = obj === this.rightGizmo ? 'right' : 'left';
        this.selectedArm = this.draggingArm;
        this.controls.enabled = false;
        const camDir = new THREE.Vector3();
        this.camera.getWorldDirection(camDir);
        const anchor = this.draggingArm === 'left' ? this.leftTargetWorld : this.rightTargetWorld;
        this.dragPlane.setFromNormalAndCoplanarPoint(camDir, anchor);
        return;
      }
    }

    const reticles = this.sockets.map((s) => s.reticle);
    const rHits = this.raycaster.intersectObjects(reticles, false);
    if (rHits.length > 0) {
      const idx = reticles.indexOf(rHits[0].object as THREE.Mesh);
      if (idx !== -1) {
        if (this.controlMode === 'pilot_wasd') {
          this.activeSocketIdx = idx;
          this.executePilotSurgicalAction();
        } else {
          this.snapTeleopToSocket(idx);
        }
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.draggingArm) return;
    this.updatePointerNdc(e);
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragHit)) {
      this.dragHit.x = THREE.MathUtils.clamp(this.dragHit.x, -1.3, 1.3);
      this.dragHit.y = THREE.MathUtils.clamp(this.dragHit.y, 0.25, 1.75);
      this.dragHit.z = THREE.MathUtils.clamp(this.dragHit.z, -1.25, 0.95);
      if (this.draggingArm === 'left') {
        this.leftTargetWorld.copy(this.dragHit);
      } else {
        this.rightTargetWorld.copy(this.dragHit);
      }
    }
  };

  private handlePointerUp = (): void => {
    if (this.draggingArm) {
      this.draggingArm = null;
      this.controls.enabled = true;
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(320, this.container.clientWidth);
    const h = Math.max(320, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private emitTelemetry(): void {
    const toDeg = (arr?: number[]) =>
      arr ? arr.map((r) => Number(THREE.MathUtils.radToDeg(r).toFixed(1))) : [0, 0, 0, 0, 0];
    this.onTelemetry({
      ready: this.ready,
      fps: this.currentFps,
      controlMode: this.controlMode,
      sensorMode: this.sensorMode,
      wireframeOverlay: this.wireframeOverlay,
      lidarCloudEnabled: this.lidarCloudEnabled,
      lidarPointCount: this.lidarPointCount,
      stormSurgeActive: this.stormSurgeActive,
      fpvCockpit: this.fpvCockpit,
      directorCam: this.directorCam,
      directorShotName: this.directorShotName,
      pipEnabled: this.pipEnabled,
      recordingWebm: this.recordingWebm,
      recordingSec: this.recordingWebm ? Math.round(this.clock.elapsedTime - this.recordingStartT) : 0,
      ecosystemReborn: this.ecosystemReborn,
      luminaStatus: this.luminaStatus,
      laserRangeMm: this.laserRangeMm,
      missionStage: this.missionStageLabel,
      phaseCode: this.phaseCode,
      activeSocketIdx: this.activeSocketIdx,
      debrisClearedSockets: this.sockets.map((s) => s.debrisCleared),
      graftedSockets: this.sockets.map((s) => s.grafted),
      currentSpeedMs: this.currentSpeedMs,
      currentWaveform: [...this.currentWaveform],
      stationErrorMm: this.stationErrorMm,
      depthMeters: Number((114.2 - this.rovRoot.position.y * 0.5).toFixed(2)),
      rovRollDeg: Number(THREE.MathUtils.radToDeg(this.rovRoll).toFixed(1)),
      rovPitchDeg: Number(THREE.MathUtils.radToDeg(this.rovPitch).toFixed(1)),
      thrustersN: [...this.thrustersN],
      leftAnglesDeg: toDeg(this.leftArm?.anglesRad),
      rightAnglesDeg: toDeg(this.rightArm?.anglesRad),
      leftTorquesNm: this.leftArm ? [...this.leftArm.torquesNm] : [0, 0, 0, 0, 0],
      rightTorquesNm: this.rightArm ? [...this.rightArm.torquesNm] : [0, 0, 0, 0, 0],
      leftIkErrorMm: this.leftArm?.residualErrorMm ?? 0,
      rightIkErrorMm: this.rightArm?.residualErrorMm ?? 0,
      minReefClearanceMm: Math.min(
        this.leftArm?.minReefClearanceMm ?? 120,
        this.rightArm?.minReefClearanceMm ?? 120
      ),
      collisionGuardActive: Boolean(
        this.leftArm?.collisionGuardActive || this.rightArm?.collisionGuardActive
      ),
      gripperClosed: (this.leftArm?.gripperClosed ?? 0) > 0.5,
      uvLaserActive: this.uvLaserActive,
      selectedArm: this.selectedArm,
      recordedFrames: this.trajectoryLog.length,
      muted: oceanAudio.muted,
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
