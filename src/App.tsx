import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Aperture,
  ArrowsClockwise,
  Broadcast,
  CaretLeft,
  CaretRight,
  Check,
  Compass,
  Cpu,
  Crosshair,
  Cube,
  DownloadSimple,
  Eye,
  FilmSlate,
  GameController,
  Lightning,
  Polygon,
  Pulse,
  Record,
  Scan,
  ShieldCheck,
  Sliders,
  SpeakerHigh,
  SpeakerSlash,
  Target,
  VideoCamera,
  WaveSine,
  Wind,
  X,
} from '@phosphor-icons/react';
import { SensorMode } from './sim/glslShaders';
import { ARM_CONSTRAINTS } from './sim/ikSolver';
import { ControlMode, SimTelemetrySnapshot, ThalassaSimEngine } from './sim/ThalassaSimEngine';

const INITIAL_TELEMETRY: SimTelemetrySnapshot = {
  ready: false,
  fps: 60,
  controlMode: 'auto',
  sensorMode: 'optical',
  wireframeOverlay: false,
  lidarCloudEnabled: false,
  lidarPointCount: 25900,
  stormSurgeActive: false,
  fpvCockpit: false,
  directorCam: false,
  directorShotName: 'MANUAL ORBIT',
  pipEnabled: true,
  recordingWebm: false,
  recordingSec: 0,
  ecosystemReborn: false,
  luminaStatus: 'ORBITING // 532nm LASER',
  laserRangeMm: 684.2,
  missionStage: 'INITIALIZING MULTI-ROBOT SUBSEA KINEMATICS & OPTICS',
  phaseCode: 'BOOT 00/06',
  activeSocketIdx: 0,
  debrisClearedSockets: [false, false, false],
  graftedSockets: [false, false, false],
  currentSpeedMs: 0.65,
  currentWaveform: Array(28).fill(0.65),
  stationErrorMm: 1.0,
  depthMeters: 113.42,
  rovRollDeg: 0,
  rovPitchDeg: 0,
  thrustersN: [14, 14, 14, 14, 10, 10],
  leftAnglesDeg: [0, 10, -41, 20, 0],
  rightAnglesDeg: [0, 10, -41, 20, 0],
  leftTorquesNm: [12, 10, 7, 3, 1],
  rightTorquesNm: [12, 10, 7, 3, 1],
  leftIkErrorMm: 0.42,
  rightIkErrorMm: 0.45,
  minReefClearanceMm: 94,
  collisionGuardActive: false,
  gripperClosed: false,
  uvLaserActive: false,
  selectedArm: 'left',
  recordedFrames: 0,
  muted: false,
};

const THRUSTER_LABELS = ['T1-FL', 'T2-FR', 'T3-RL', 'T4-RR', 'T5-AFTL', 'T6-AFTR'];

export const App: React.FC = () => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ThalassaSimEngine | null>(null);
  const [snap, setSnap] = useState<SimTelemetrySnapshot>(INITIAL_TELEMETRY);
  const [showPipelineModal, setShowPipelineModal] = useState(false);
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  useEffect(() => {
    if (!viewportRef.current) return;
    const eng = new ThalassaSimEngine(viewportRef.current, setSnap);
    engineRef.current = eng;
    return () => {
      eng.dispose();
      engineRef.current = null;
    };
  }, []);

  const graftedCount = snap.graftedSockets.filter(Boolean).length;
  const clearedCount = snap.debrisClearedSockets.filter(Boolean).length;
  const activeAngles = snap.selectedArm === 'left' ? snap.leftAnglesDeg : snap.rightAnglesDeg;
  const activeTorques = snap.selectedArm === 'left' ? snap.leftTorquesNm : snap.rightTorquesNm;

  const phaseNum = useMemo(() => {
    if (snap.ecosystemReborn || snap.phaseCode.includes('REBORN') || snap.phaseCode.includes('COMPLETE')) {
      return 6;
    }
    const m = snap.phaseCode.match(/0([1-6])\/06/);
    return m ? parseInt(m[1], 10) : 1;
  }, [snap.phaseCode, snap.ecosystemReborn]);

  const headingDeg = useMemo(() => {
    const base = 274 + (snap.activeSocketIdx - 1) * 7 + Math.round(snap.rovRollDeg * 1.5);
    return ((base % 360) + 360) % 360;
  }, [snap.activeSocketIdx, snap.rovRollDeg]);

  const altitudeM = useMemo(() => {
    return Math.max(1.05, 114.98 - snap.depthMeters).toFixed(2);
  }, [snap.depthMeters]);

  const waveformPoints = useMemo(() => {
    const arr = snap.currentWaveform;
    if (!arr.length) return '0,22 230,22';
    return arr
      .map((val, idx) => {
        const x = (idx / Math.max(1, arr.length - 1)) * 230;
        const y = 30 - Math.min(28, (val / 2.6) * 28);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [snap.currentWaveform]);

  // Live 2D Sagittal Kinematic Chain SVG coordinates computed from active J2, J3, J4 angles!
  const armSvgJoints = useMemo(() => {
    const base = { x: 42, y: 15 };
    const a2 = ((activeAngles[1] ?? 10) * Math.PI) / 180 + 0.45;
    const a3 = a2 + ((activeAngles[2] ?? -40) * Math.PI) / 180 * 0.55;
    const a4 = a3 + ((activeAngles[3] ?? 20) * Math.PI) / 180 * 0.5;
    const elbow = { x: base.x + Math.cos(a2) * 32, y: base.y + Math.sin(a2) * 24 };
    const wrist = { x: elbow.x + Math.cos(a3) * 28, y: elbow.y + Math.sin(a3) * 21 };
    const tip = { x: wrist.x + Math.cos(a4) * 16, y: Math.min(55, wrist.y + Math.sin(a4) * 14) };
    return { base, elbow, wrist, tip };
  }, [activeAngles]);

  return (
    <div className="gcs-shell">
      <div ref={viewportRef} className="gcs-viewport" />

      {/* FPV SAPPHIRE DOME COCKPIT HUD RETICLE */}
      {snap.fpvCockpit && (
        <div className="fpv-dome-overlay" aria-hidden="true">
          <svg className="fpv-crosshair" viewBox="0 0 240 160">
            <circle cx="120" cy="80" r="34" fill="none" stroke="#38BDF8" strokeOpacity="0.42" strokeDasharray="4 4" />
            <line x1="74" y1="80" x2="104" y2="80" stroke="#38BDF8" strokeWidth="1" />
            <line x1="136" y1="80" x2="166" y2="80" stroke="#38BDF8" strokeWidth="1" />
            <line x1="120" y1="44" x2="120" y2="66" stroke="#38BDF8" strokeWidth="1" />
            <line x1="120" y1="94" x2="120" y2="116" stroke="#38BDF8" strokeWidth="1" />
          </svg>
        </div>
      )}

      {/* AEROSPACE AVIONICS VIEWPORT FRAME */}
      <div className="viewport-frame-ticks" aria-hidden="true">
        <span className="tick tl" />
        <span className="tick tr" />
        <span className="tick bl" />
        <span className="tick br" />

        <div className="avionics-tape left-tape">
          <div className="tape-row">
            <span className="tape-mark" />
            <span>+10°</span>
          </div>
          <div className="tape-row dim">
            <span className="tape-mark short" />
            <span>+05°</span>
          </div>
          <div className="tape-row active">
            <span className="tape-mark bold" />
            <span>
              {snap.rovPitchDeg >= 0 ? '+' : ''}
              {snap.rovPitchDeg.toFixed(1)}°
            </span>
          </div>
          <div className="tape-row dim">
            <span className="tape-mark short" />
            <span>-05°</span>
          </div>
          <div className="tape-row">
            <span className="tape-mark" />
            <span>-10°</span>
          </div>
        </div>

        <div className="avionics-tape right-tape">
          <div className="tape-row">
            <span>ALT {altitudeM}m</span>
            <span className="tape-mark" />
          </div>
          <div className="tape-row">
            <span>
              ROLL {snap.rovRollDeg >= 0 ? '+' : ''}
              {snap.rovRollDeg.toFixed(1)}°
            </span>
            <span className="tape-mark short" />
          </div>
          <div className={`tape-row ${snap.uvLaserActive ? 'uv-live' : 'dim'}`}>
            <span>UV {snap.uvLaserActive ? '405nm ON' : '405nm STBY'}</span>
            <span className="tape-mark bold" />
          </div>
          <div className="tape-row active-emerald">
            <span>CLR {snap.minReefClearanceMm}mm</span>
            <span className="tape-mark short" />
          </div>
        </div>
      </div>

      <div className="gcs-layout">
        {/* TOP AEROSPACE COMMAND DECK (v6.0 Tactical Telemetry Bar, 0% Emojis) */}
        <header className="gcs-topbar">
          <div className="gcs-id">
            <div className="brand-hex" aria-hidden="true">
              <svg viewBox="0 0 20 20" width="18" height="18">
                <polygon
                  points="10,1.5 18,6 18,14 10,18.5 2,14 2,6"
                  fill="rgba(56,189,248,0.14)"
                  stroke="#38BDF8"
                  strokeWidth="1.4"
                />
                <circle cx="10" cy="10" r="2.6" fill="#34D399" />
              </svg>
            </div>
            <div className="id-stack">
              <div className="id-title-row">
                <span className="id-code">THALASSA-8</span>
                <span className="ver-badge">GCS v6.0</span>
              </div>
              <span className="id-sub">2K AI-3D MULTI-ROBOT SUBSEA DIGITAL TWIN</span>
            </div>
          </div>

          <nav className="gcs-sensors" aria-label="Sensor Shader and Camera Modes">
            <div className="btn-rail">
              {(
                [
                  ['optical', 'OPTICAL', Eye],
                  ['sonar', 'SONAR', Broadcast],
                  ['xray', 'X-RAY', Lightning],
                  ['clay', 'CLAY', Cube],
                ] as const
              ).map(([mode, label, Icon]) => (
                <button
                  key={mode}
                  type="button"
                  className={`tac-btn rail-item ${snap.sensorMode === mode ? 'active' : ''}`}
                  onClick={() => engineRef.current?.setSensorMode(mode)}
                >
                  <Icon size={12} weight="bold" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
              <button
                type="button"
                className={`tac-btn rail-item ${snap.lidarCloudEnabled ? 'active-emerald' : ''}`}
                onClick={() => engineRef.current?.toggleLidarCloud()}
                title="Toggle ROS2 RViz 3D Bathymetry Point-Cloud"
              >
                <Scan size={12} weight="bold" aria-hidden="true" />
                <span>LIDAR 3D</span>
              </button>
              <button
                type="button"
                className={`tac-btn rail-item ${snap.wireframeOverlay ? 'active' : ''}`}
                onClick={() => engineRef.current?.setWireframeOverlay(!snap.wireframeOverlay)}
                title="Toggle Real 2K AI-3D Mesh Wireframe Topology"
              >
                <Polygon size={12} weight="bold" aria-hidden="true" />
                <span>WIRE</span>
              </button>
            </div>

            <div className="btn-rail">
              <button
                type="button"
                className={`tac-btn rail-item ${snap.fpvCockpit ? 'active' : ''}`}
                onClick={() => engineRef.current?.toggleFpvCockpit()}
                title="First-Person Sapphire Pressure Dome Cockpit View"
              >
                <Compass size={12} weight="bold" aria-hidden="true" />
                <span>FPV DOME</span>
              </button>
              <button
                type="button"
                className={`tac-btn rail-item ${snap.directorCam ? 'active-amber' : ''}`}
                onClick={() => engineRef.current?.toggleDirectorCam()}
                title="Automated 5-Angle Broadcast Camera Choreography"
              >
                <FilmSlate size={12} weight="bold" aria-hidden="true" />
                <span>DIRECTOR</span>
              </button>
              <button
                type="button"
                className={`tac-btn rail-item ${snap.pipEnabled ? 'active' : ''}`}
                onClick={() => engineRef.current?.togglePip()}
                title="Toggle Sapphire Nose-Cam Picture-in-Picture"
              >
                <VideoCamera size={12} weight="bold" aria-hidden="true" />
                <span>NOSE-CAM</span>
              </button>
              <button
                type="button"
                className={`tac-btn rail-item ${snap.recordingWebm ? 'active-rec' : ''}`}
                onClick={() => engineRef.current?.toggleShowcaseRecording()}
                title="Record 60s WebM Showcase Video Directly from Viewport"
              >
                <Record size={12} weight="fill" aria-hidden="true" />
                <span>{snap.recordingWebm ? `REC ${snap.recordingSec}s` : 'REC .WEBM'}</span>
              </button>
            </div>
          </nav>

          <div className="gcs-readouts">
            <div className="telemetry-cluster">
              <div className="kv-cell">
                <span className="k">FPS</span>
                <span className="v ok">{snap.fps}</span>
              </div>
              <div className="kv-cell">
                <span className="k">DEPTH</span>
                <span className="v">{snap.depthMeters.toFixed(1)}m</span>
              </div>
              <div className="kv-cell">
                <span className="k">BAR</span>
                <span className="v cyan">12.4</span>
              </div>
            </div>
            <button
              type="button"
              className="tac-btn spec-btn"
              onClick={() => setShowPipelineModal(true)}
            >
              <Cpu size={12} weight="bold" aria-hidden="true" />
              <span>ARCHITECTURE</span>
            </button>
            <button
              type="button"
              className="tac-btn icon-only"
              onClick={() => engineRef.current?.toggleMute()}
              aria-label={snap.muted ? 'Unmute Hydrophone Audio' : 'Mute Hydrophone Audio'}
            >
              {snap.muted ? <SpeakerSlash size={13} weight="bold" /> : <SpeakerHigh size={13} weight="bold" />}
            </button>
          </div>
        </header>

        {/* TOP-CENTER MISSION TELEMETRY RIBBON + HEADING & SWARM BUS */}
        <div className="gcs-status-stack">
          <div className="gcs-status-strip">
            <span className={`phase-tag ${snap.ecosystemReborn ? 'reborn' : snap.uvLaserActive ? 'uv' : ''}`}>
              {snap.phaseCode}
            </span>
            <span className="stage-label">{snap.missionStage}</span>
            <span className="status-divider" />
            <span className="metric-tag">
              DEBRIS <strong>{clearedCount}/3</strong>
            </span>
            <span className="metric-tag ok">
              GRAFTS <strong>{graftedCount}/3</strong>
            </span>
            <div className="phase-ticks" aria-hidden="true">
              {[1, 2, 3, 4, 5, 6].map((idx) => (
                <span
                  key={idx}
                  className={`p-tick ${
                    snap.ecosystemReborn || idx < phaseNum
                      ? 'done'
                      : idx === phaseNum
                      ? snap.uvLaserActive
                        ? 'uv'
                        : 'curr'
                      : ''
                  }`}
                />
              ))}
            </div>
            {(snap.directorCam || snap.fpvCockpit) && <span className="cam-tag">{snap.directorShotName}</span>}
          </div>

          <div className="heading-tape" aria-label="ROV Magnetic Heading & LUMINA-2 Swarm Link">
            <span>{headingDeg - 20}°</span>
            <span className="hdg-sep">·</span>
            <span>{headingDeg - 10}°</span>
            <span className="hdg-sep">·</span>
            <span className="hdg-lock">
              <Compass size={11} weight="bold" aria-hidden="true" />
              HDG {headingDeg}° W
            </span>
            <span className="hdg-sep">·</span>
            <span>{headingDeg + 10}°</span>
            <span className="hdg-sep">·</span>
            <span className="swarm-pill">AUV LUMINA-2 // {snap.luminaStatus}</span>
            {snap.lidarCloudEnabled && (
              <span className="lidar-pill">LIDAR {snap.lidarPointCount.toLocaleString()} PTS</span>
            )}
          </div>
        </div>

        {/* MAIN WORKSPACE COLUMNS WITH COLLAPSIBLE AEROSPACE CONSOLES */}
        <div className="gcs-workspace">
          {/* LEFT CONSOLE: SYS-01 PROPULSION, VECTOR SCHEMATIC & 6-THRUSTER PID */}
          {leftCollapsed ? (
            <button
              type="button"
              className="drawer-tab left"
              onClick={() => setLeftCollapsed(false)}
              title="Expand Flight & 6-Thruster PID Console"
            >
              <CaretRight size={13} weight="bold" />
              <span>SYS-01 FLIGHT</span>
            </button>
          ) : (
            <aside className="tac-panel">
              <span className="c-bracket br-bl" aria-hidden="true" />
              <span className="c-bracket br-br" aria-hidden="true" />

              <div className="panel-hdr">
                <div className="hdr-left">
                  <WaveSine size={13} weight="bold" aria-hidden="true" />
                  <div className="hdr-titles">
                    <span className="sys-code">SYS-01 // HYDRODYNAMICS</span>
                    <span className="sys-name">FLIGHT &amp; 6-THRUSTER PID</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="collapse-btn"
                  onClick={() => setLeftCollapsed(true)}
                  aria-label="Collapse Flight Panel"
                >
                  <CaretLeft size={12} weight="bold" />
                </button>
              </div>

              <div className="grid-2">
                {(
                  [
                    ['auto', 'AUTO SURGERY', Pulse],
                    ['pilot_wasd', 'PILOT [WASD]', GameController],
                    ['teleop_ik', 'TELE-OP IK', Crosshair],
                    ['manual_fk', 'MANUAL FK', Sliders],
                  ] as const
                ).map(([m, label, Icon]) => (
                  <button
                    key={m}
                    type="button"
                    className={`seg-btn ${snap.controlMode === m ? 'active' : ''}`}
                    onClick={() => engineRef.current?.setControlMode(m)}
                  >
                    <Icon size={12} weight="bold" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {snap.controlMode === 'pilot_wasd' && (
                <div className="sub-block highlight-emerald">
                  <div className="micro-note">
                    <b>W/A/S/D</b> SURGE &amp; SWAY · <b>Q/E</b> HEAVE · SOLID REEF COLLIDER ACTIVE:
                  </div>
                  <button
                    type="button"
                    className="tac-btn full-btn active-emerald"
                    onClick={() => engineRef.current?.executePilotSurgicalAction()}
                  >
                    <Target size={13} weight="bold" aria-hidden="true" />
                    <span>EXECUTE SURGICAL STEP [F]</span>
                  </button>
                </div>
              )}

              {snap.controlMode === 'teleop_ik' && (
                <div className="sub-block">
                  <div className="micro-note">
                    DRAG CYAN (L-ARM) OR VIOLET (R-ARM) 3D GIZMO OR SNAP TO CRATER:
                  </div>
                  <div className="grid-3">
                    {[0, 1, 2].map((idx) => (
                      <button
                        key={idx}
                        type="button"
                        className={`tac-btn compact ${snap.graftedSockets[idx] ? 'done' : ''}`}
                        onClick={() => engineRef.current?.snapTeleopToSocket(idx)}
                      >
                        <span>CRATER 0{idx + 1}</span>
                        {snap.graftedSockets[idx] && <Check size={11} weight="bold" />}
                      </button>
                    ))}
                  </div>
                  <div className="grid-2">
                    <button
                      type="button"
                      className={`tac-btn compact ${snap.gripperClosed ? 'active' : ''}`}
                      onClick={() => engineRef.current?.toggleGripper()}
                    >
                      <Aperture size={12} weight="bold" aria-hidden="true" />
                      <span>GRIP: {snap.gripperClosed ? 'LOCKED' : 'OPEN'}</span>
                    </button>
                    <button
                      type="button"
                      className={`tac-btn compact ${snap.uvLaserActive ? 'active-uv' : ''}`}
                      onClick={() => engineRef.current?.toggleUvLaser()}
                    >
                      <Target size={12} weight="bold" aria-hidden="true" />
                      <span>405nm UV: {snap.uvLaserActive ? 'ON' : 'STBY'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* LIVE VECTOR SVG MANTA ROV TOP-DOWN THRUSTER & ATTITUDE SCHEMATIC */}
              <div className="rov-schematic-box">
                <svg viewBox="0 0 116 74" className="rov-svg" aria-hidden="true">
                  {/* Subtle cross-grid */}
                  <line x1="58" y1="4" x2="58" y2="70" stroke="#1c2a35" strokeWidth="0.8" strokeDasharray="2 2" />
                  <line x1="8" y1="37" x2="108" y2="37" stroke="#1c2a35" strokeWidth="0.8" strokeDasharray="2 2" />
                  {/* Manta ROV Vector Outline */}
                  <path
                    d="M58,8 L71,15 L104,31 L98,44 L76,47 L73,63 L58,59 L43,63 L40,47 L18,44 L12,31 L45,15 Z"
                    fill="rgba(56, 189, 248, 0.08)"
                    stroke="#38BDF8"
                    strokeWidth="1.2"
                  />
                  {/* Sapphire Nose Dome */}
                  <circle cx="58" cy="14" r="5" fill="rgba(52,211,153,0.22)" stroke="#34D399" strokeWidth="1" />
                  {/* Open Wing Thruster Wells T1-FL & T2-FR */}
                  <circle
                    cx="27"
                    cy="34"
                    r={4.5 + Math.min(4, (snap.thrustersN[0] ?? 12) * 0.08)}
                    fill="rgba(56,189,248,0.22)"
                    stroke="#38BDF8"
                    strokeWidth="1.1"
                  />
                  <circle
                    cx="89"
                    cy="34"
                    r={4.5 + Math.min(4, (snap.thrustersN[1] ?? 12) * 0.08)}
                    fill="rgba(56,189,248,0.22)"
                    stroke="#38BDF8"
                    strokeWidth="1.1"
                  />
                  {/* Ventral Auxiliary Heave Jets T3-RL & T4-RR */}
                  <circle cx="46" cy="46" r="3.2" fill="rgba(251,191,36,0.28)" stroke="#FBBF24" strokeWidth="0.9" />
                  <circle cx="70" cy="46" r="3.2" fill="rgba(251,191,36,0.28)" stroke="#FBBF24" strokeWidth="0.9" />
                  {/* Aft Surge Exhaust Plumes T5-AFTL & T6-AFTR */}
                  <line
                    x1="46"
                    y1="62"
                    x2="46"
                    y2={64 + Math.min(10, (snap.thrustersN[4] ?? 14) * 0.2)}
                    stroke="#38BDF8"
                    strokeWidth="2.6"
                  />
                  <line
                    x1="70"
                    y1="62"
                    x2="70"
                    y2={64 + Math.min(10, (snap.thrustersN[5] ?? 14) * 0.2)}
                    stroke="#38BDF8"
                    strokeWidth="2.6"
                  />
                </svg>
                <div className="schem-metrics">
                  <div className="sm-row">
                    <span>PID DRIFT</span>
                    <strong className="ok-txt">{snap.stationErrorMm.toFixed(1)} mm</strong>
                  </div>
                  <div className="sm-row">
                    <span>PITCH / ROLL</span>
                    <strong>
                      {snap.rovPitchDeg.toFixed(1)}° / {snap.rovRollDeg.toFixed(1)}°
                    </strong>
                  </div>
                  <div className="sm-row">
                    <span>DUCT FLOW</span>
                    <strong className="cyan-txt">OPEN BORE</strong>
                  </div>
                </div>
              </div>

              <div className="sub-block">
                <div className="row-between">
                  <span className="field-lbl">ABYSSAL CURRENT</span>
                  <div className="row-inline">
                    <span className="mono-val">{snap.currentSpeedMs.toFixed(2)} m/s</span>
                    <button
                      type="button"
                      className={`tac-btn micro-storm ${snap.stormSurgeActive ? 'active-amber' : ''}`}
                      onClick={() => engineRef.current?.toggleStormSurge()}
                      title="Trigger 2.25 m/s Abyssal Vortex PID Disturbance Test"
                    >
                      <Wind size={11} weight="bold" aria-hidden="true" />
                      <span>STORM</span>
                    </button>
                  </div>
                </div>
                <input
                  type="range"
                  className="tac-slider"
                  min={0}
                  max={2.5}
                  step={0.05}
                  value={snap.currentSpeedMs}
                  aria-label="Ocean Current Disturbance Speed"
                  onChange={(e) => engineRef.current?.setCurrentSpeed(parseFloat(e.target.value))}
                />

                <div className="oscilloscope" aria-hidden="true">
                  <svg viewBox="0 0 230 34" preserveAspectRatio="none">
                    <line x1="0" y1="17" x2="230" y2="17" stroke="#1b2a34" strokeDasharray="3 3" strokeWidth="1" />
                    <polyline
                      fill="none"
                      stroke={snap.stormSurgeActive ? '#FBBF24' : '#38BDF8'}
                      strokeWidth="1.6"
                      points={waveformPoints}
                    />
                  </svg>
                </div>
              </div>

              <div className="sec-divider">6-THRUSTER VECTOR ALLOCATION (N)</div>
              <div className="meter-stack">
                {THRUSTER_LABELS.map((lbl, idx) => {
                  const val = snap.thrustersN[idx] ?? 0;
                  const pct = Math.min(100, (val / 50) * 100);
                  return (
                    <div key={lbl} className="meter-row">
                      <span className="m-lbl">{lbl}</span>
                      <div className="m-track">
                        <div className={`m-fill ${idx >= 2 && idx <= 3 ? 'heave' : ''}`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="m-num">{val.toFixed(1)} N</span>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                className="tac-btn full-btn"
                onClick={() => engineRef.current?.resetMission()}
              >
                <ArrowsClockwise size={12} weight="bold" aria-hidden="true" />
                <span>RESET SURGICAL SEQUENCE</span>
              </button>
            </aside>
          )}

          {/* RIGHT CONSOLE: SYS-02 DUAL 5-DOF KINEMATICS & SOLID REEF COLLISION GUARD */}
          {rightCollapsed ? (
            <button
              type="button"
              className="drawer-tab right"
              onClick={() => setRightCollapsed(false)}
              title="Expand Dual 5-DOF Jacobian IK Console"
            >
              <CaretLeft size={13} weight="bold" />
              <span>SYS-02 5-DOF IK</span>
            </button>
          ) : (
            <aside className="tac-panel">
              <span className="c-bracket br-bl" aria-hidden="true" />
              <span className="c-bracket br-br" aria-hidden="true" />

              <div className="panel-hdr">
                <div className="hdr-left">
                  <Crosshair size={13} weight="bold" aria-hidden="true" />
                  <div className="hdr-titles">
                    <span className="sys-code">SYS-02 // MANIPULATORS</span>
                    <span className="sys-name">DUAL 5-DOF JACOBIAN IK</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="collapse-btn"
                  onClick={() => setRightCollapsed(true)}
                  aria-label="Collapse Kinematics Panel"
                >
                  <CaretRight size={12} weight="bold" />
                </button>
              </div>

              {/* LIVE SOLID REEF COLLISION GUARD TELEMETRY + 2D KINEMATIC LINKAGE SVG */}
              <div className={`collision-guard-box ${snap.collisionGuardActive ? 'repel' : ''}`}>
                <svg viewBox="0 0 112 62" className="arm-svg" aria-hidden="true">
                  {/* Solid Reef Terrain Horizon Line */}
                  <path
                    d="M6,56 Q34,47 62,53 T108,50 L108,62 L6,62 Z"
                    fill="rgba(52, 211, 153, 0.10)"
                    stroke={snap.collisionGuardActive ? '#FBBF24' : '#34D399'}
                    strokeWidth="1"
                    strokeDasharray="3 2"
                  />
                  {/* Articulated 5-DOF Arm Linkage Preview */}
                  <polyline
                    fill="none"
                    stroke={snap.selectedArm === 'right' ? '#A78BFA' : '#38BDF8'}
                    strokeWidth="2.2"
                    points={`${armSvgJoints.base.x},${armSvgJoints.base.y} ${armSvgJoints.elbow.x.toFixed(1)},${armSvgJoints.elbow.y.toFixed(1)} ${armSvgJoints.wrist.x.toFixed(1)},${armSvgJoints.wrist.y.toFixed(1)} ${armSvgJoints.tip.x.toFixed(1)},${armSvgJoints.tip.y.toFixed(1)}`}
                  />
                  <circle cx={armSvgJoints.base.x} cy={armSvgJoints.base.y} r="3" fill="#FBBF24" />
                  <circle cx={armSvgJoints.elbow.x} cy={armSvgJoints.elbow.y} r="2.6" fill="#38BDF8" />
                  <circle cx={armSvgJoints.wrist.x} cy={armSvgJoints.wrist.y} r="2.3" fill="#38BDF8" />
                  <circle cx={armSvgJoints.tip.x} cy={armSvgJoints.tip.y} r="2.6" fill="#34D399" />
                </svg>
                <div className="guard-info">
                  <div className="guard-badge">
                    <ShieldCheck size={12} weight="bold" />
                    <span>{snap.collisionGuardActive ? 'REEF REPULSION' : 'SOLID REEF GUARD'}</span>
                  </div>
                  <div className="guard-clr">
                    MIN CLEARANCE <strong>{snap.minReefClearanceMm} mm</strong>
                  </div>
                  <div className="guard-sub">72x72 MESH ENVELOPE</div>
                </div>
              </div>

              <div className="grid-2">
                <button
                  type="button"
                  className={`arm-switch ${snap.selectedArm === 'left' ? 'sel-cyan' : ''}`}
                  onClick={() => engineRef.current?.setSelectedArm('left')}
                >
                  <span className="a-title">L-ARM GRIPPER</span>
                  <span className="a-err">RES {snap.leftIkErrorMm.toFixed(2)} mm</span>
                </button>
                <button
                  type="button"
                  className={`arm-switch ${snap.selectedArm === 'right' ? 'sel-uv' : ''}`}
                  onClick={() => engineRef.current?.setSelectedArm('right')}
                >
                  <span className="a-title">R-ARM UV LANCE</span>
                  <span className="a-err">RES {snap.rightIkErrorMm.toFixed(2)} mm</span>
                </button>
              </div>

              <div className="servo-stack">
                {ARM_CONSTRAINTS.map((c, idx) => {
                  const deg = activeAngles[idx] ?? 0;
                  const nm = activeTorques[idx] ?? 0;
                  const loadPct = Math.min(100, (nm / c.maxTorqueNm) * 100);
                  return (
                    <div key={c.name} className="servo-row">
                      <div className="row-between">
                        <span className="s-name">{c.name.replace('_', ' ').toUpperCase()}</span>
                        <span className="s-telemetry">
                          <b>{deg.toFixed(1)}°</b>
                          <span className="sep">/</span>
                          <em className={snap.selectedArm === 'right' ? 'uv-txt' : ''}>{nm.toFixed(1)} Nm</em>
                        </span>
                      </div>
                      <input
                        type="range"
                        className="tac-slider"
                        min={c.minDeg}
                        max={c.maxDeg}
                        step={0.5}
                        value={deg}
                        aria-label={`${c.name} angle in degrees`}
                        onChange={(e) =>
                          engineRef.current?.setManualJointAngleDeg(
                            snap.selectedArm,
                            idx,
                            parseFloat(e.target.value)
                          )
                        }
                      />
                      <div className="load-bar">
                        <div
                          className={`load-fill ${loadPct > 72 ? 'warn' : snap.selectedArm === 'right' ? 'uv' : ''}`}
                          style={{ width: `${loadPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="sec-divider">ROS2 SIM-TO-REAL BUS ({snap.recordedFrames} SAMPLES)</div>
              <div className="grid-2">
                <button type="button" className="tac-btn compact" onClick={() => engineRef.current?.exportUrdf()}>
                  <DownloadSimple size={12} weight="bold" aria-hidden="true" />
                  <span>ROS2 .URDF</span>
                </button>
                <button
                  type="button"
                  className="tac-btn compact"
                  onClick={() => engineRef.current?.exportTrajectoryJson()}
                >
                  <DownloadSimple size={12} weight="bold" aria-hidden="true" />
                  <span>TRAJ .JSON</span>
                </button>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* ROV SAPPHIRE DOME NOSE-CAM PiP SUB-MONITOR */}
      {snap.pipEnabled && (
        <div className="nosecam-pip-hud" aria-label="ROV Nose Camera Sub-Monitor">
          <div className="pip-top-strip">
            <span>{snap.fpvCockpit ? 'EXT CHASE CAM // CANYON' : 'NOSE-CAM 01 // SAPPHIRE OPTIC'}</span>
            <span className="pip-range">RNG {snap.laserRangeMm.toFixed(0)} mm</span>
          </div>
          <svg className="pip-reticle" viewBox="0 0 264 152" aria-hidden="true">
            <line x1="114" y1="76" x2="126" y2="76" stroke="#38BDF8" strokeWidth="1" />
            <line x1="138" y1="76" x2="150" y2="76" stroke="#38BDF8" strokeWidth="1" />
            <line x1="132" y1="58" x2="132" y2="70" stroke="#38BDF8" strokeWidth="1" />
            <line x1="132" y1="82" x2="132" y2="94" stroke="#38BDF8" strokeWidth="1" />
            <circle cx="132" cy="76" r="18" fill="none" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1" />
            <polyline points="14,32 14,24 22,24" fill="none" stroke="#38BDF8" strokeWidth="1.2" />
            <polyline points="250,32 250,24 242,24" fill="none" stroke="#38BDF8" strokeWidth="1.2" />
            <polyline points="14,134 14,142 22,142" fill="none" stroke="#38BDF8" strokeWidth="1.2" />
            <polyline points="250,134 250,142 242,142" fill="none" stroke="#38BDF8" strokeWidth="1.2" />
          </svg>
          <div className="pip-bot-strip">
            <span>FOV 58° · LASER LOCK</span>
            <span>CRATER 0{Math.min(3, snap.activeSocketIdx + 1)}</span>
          </div>
        </div>
      )}

      {/* V6.0 FLAGSHIP ARCHITECTURE SPECIFICATION MODAL */}
      {showPipelineModal && (
        <div className="gcs-modal-scrim" onClick={() => setShowPipelineModal(false)}>
          <div className="gcs-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-hdr">
              <span>SYSTEM ARCHITECTURE // 5-MODEL MESHY 7.5 FLAGSHIP TO BLENDER 5.3.1 SIM-TO-REAL DIGITAL TWIN</span>
              <button
                type="button"
                className="tac-btn icon-only"
                onClick={() => setShowPipelineModal(false)}
                aria-label="Close Architecture Modal"
              >
                <X size={14} weight="bold" />
              </button>
            </div>
            <p className="modal-desc">
              THALASSA-8 v6.0 fuses 5 official Meshy 7.5 Flagship 2K PBR sculptures and structured-latent 3D meshes
              with NumPy Sobel tangent-space normal maps, Boolean-bored open Kort-nozzle thruster tunnels, a watertight
              72x72 solid-reef kinematic collision barrier, and cooperative multi-robot AUV laser profiling.
            </p>
            <div className="spec-cols">
              <div className="spec-card">
                <h4>01 // 5 MESHY 7.5 FLAGSHIP MODELS (2K PBR)</h4>
                <ul>
                  <li>
                    <strong>Manta ROV Hull:</strong> 1,869,936 faces (<code>01a2bdc5-7ff2-718c-944c-88ccf299b92d</code>)
                  </li>
                  <li>
                    <strong>Porous Coral Reef:</strong> 7,622,416 faces (<code>01a2bdca-0ebd-76ec-97d5-0e1e22bcd3f1</code>)
                  </li>
                  <li>
                    <strong>Acropora Colony:</strong> 6,073,415 faces (<code>01a2bdcc-71ca-7794-be2d-88a5f4c3aec2</code>)
                  </li>
                  <li>
                    <strong>Green Sea Turtle:</strong> 911,800 faces (<code>01a2c74d-8f73-7168-867d-35fbdf75c4d4</code>)
                  </li>
                  <li>
                    <strong>LUMINA-2 AUV Drone:</strong> 2,162,188 faces (<code>01a2c74f-3172-755c-b7f8-f6118652586b</code>)
                  </li>
                </ul>
              </div>
              <div className="spec-card">
                <h4>02 // OPEN-DUCT CAD &amp; SOLID REEF COLLIDER</h4>
                <ul>
                  <li>Boolean-bored open through-hull wing thruster tunnels with brushed-titanium 5-blade hydrofoil rotors</li>
                  <li>Watertight 72x72 solid coral reef collision heightfield preventing arm or ROV penetration across all modes</li>
                  <li>NumPy 3x3 Sobel tangent-space normal maps + bolted harmonic-drive 5-DOF titanium manipulator arms</li>
                </ul>
              </div>
              <div className="spec-card">
                <h4>03 // MULTI-ROBOT SIM-TO-REAL GCS v6.0</h4>
                <ul>
                  <li>Cooperative LUMINA-2 AUV 532nm laser profiling + dynamic catenary fiber-optic umbilical tether</li>
                  <li>25,900-point ROS2 RViz 3D Bathymetry Point-Cloud, Storm Surge 2.25 m/s PID test &amp; WASD FPV Dome flight</li>
                  <li>360° Mesophotic Coral Canyon with Green Sea Turtle ecosystem rebirth shockwave &amp; 1-click .WEBM recorder</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
