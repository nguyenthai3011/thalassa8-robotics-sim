import { ARM_CONSTRAINTS } from './ikSolver';

export interface TrajectoryFrame {
  t: number;
  leftRad: number[];
  rightRad: number[];
  leftErrMm: number;
  rightErrMm: number;
  thrustersN: number[];
  graftedCount: number;
}

export function generateThalassaUrdfXml(): string {
  const makeArmXml = (prefix: 'left' | 'right', mountY: number) => {
    const linkLengths = [0.09, 0.46, 0.42, 0.14, 0.13];
    let xml = `
  <joint name="${prefix}_mount_fixed" type="fixed">
    <parent link="rov_manta_base_link"/>
    <child link="${prefix}_link_0"/>
    <origin xyz="0.48 ${mountY.toFixed(3)} -0.14" rpy="0 0 0"/>
  </joint>
  <link name="${prefix}_link_0"/>`;

    ARM_CONSTRAINTS.forEach((c, idx) => {
      const axisVec = c.axis === 'x' ? '1 0 0' : c.axis === 'y' ? '0 1 0' : '0 0 1';
      const lower = ((c.minDeg * Math.PI) / 180).toFixed(4);
      const upper = ((c.maxDeg * Math.PI) / 180).toFixed(4);
      const len = linkLengths[idx];
      xml += `
  <joint name="${prefix}_${c.name}" type="revolute">
    <parent link="${prefix}_link_${idx}"/>
    <child link="${prefix}_link_${idx + 1}"/>
    <origin xyz="${idx === 0 ? '0 0 -0.04' : `${len} 0 0`}" rpy="0 0 0"/>
    <axis xyz="${axisVec}"/>
    <limit lower="${lower}" upper="${upper}" effort="${c.maxTorqueNm}" velocity="2.2"/>
  </joint>
  <link name="${prefix}_link_${idx + 1}">
    <inertial>
      <mass value="${(1.8 - idx * 0.25).toFixed(2)}"/>
      <inertia ixx="0.012" ixy="0" ixz="0" iyy="0.012" iyz="0" izz="0.008"/>
    </inertial>
  </link>`;
    });
    return xml;
  };

  return `<?xml version="1.0"?>
<!-- THALASSA-8: Autonomous Dual-Arm Deep-Sea Coral Micro-Grafting ROV (ROS2 Humble / Jazzy URDF) -->
<!-- Meshy Z-Axis Awards Robotics Track — Hybrid Meshy 7.5 Biomimetic Hull + Blender 5.3.1 Precision Kinematics -->
<robot name="thalassa8_coral_surgeon_rov">
  <link name="rov_manta_base_link">
    <inertial>
      <mass value="42.5"/>
      <origin xyz="0 0 0" rpy="0 0 0"/>
      <inertia ixx="3.45" ixy="0" ixz="0" iyy="4.12" iyz="0" izz="5.80"/>
    </inertial>
    <visual>
      <geometry>
        <mesh filename="package://thalassa8_description/meshes/rov_manta_hull.glb"/>
      </geometry>
    </visual>
  </link>
${makeArmXml('left', 0.28)}
${makeArmXml('right', -0.28)}
</robot>
`;
}

export function downloadTextFile(filename: string, content: string, mime = 'application/xml'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
