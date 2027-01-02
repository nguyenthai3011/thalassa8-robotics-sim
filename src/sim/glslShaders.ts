import * as THREE from 'three';

export type SensorMode = 'optical' | 'sonar' | 'xray' | 'clay';

/**
 * Custom GLSL Volumetric Sonar Bathymetry & Acoustic LiDAR Shader
 * Renders elevation contour isolines, swept acoustic ping ring, and normal-angle bathymetry coloring.
 */
export function createSonarBathymetryMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScanOrigin: { value: new THREE.Vector3(0, 1.4, 0) },
      uPulseRadius: { value: 1.5 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uScanOrigin;
      uniform float uPulseRadius;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        float h = clamp((vWorldPos.y + 0.4) / 2.2, 0.0, 1.0);
        vec3 colDeep = vec3(0.02, 0.16, 0.32);
        vec3 colMid  = vec3(0.04, 0.68, 0.72);
        vec3 colHigh = vec3(0.32, 0.98, 0.86);
        vec3 baseCol = mix(colDeep, colMid, smoothstep(0.0, 0.55, h));
        baseCol = mix(baseCol, colHigh, smoothstep(0.55, 1.0, h));

        float contour = abs(fract(vWorldPos.y * 15.0) - 0.5);
        float contourLine = 1.0 - smoothstep(0.0, 0.065, contour);

        float gx = 1.0 - smoothstep(0.0, 0.045, abs(fract(vWorldPos.x * 8.0) - 0.5));
        float gz = 1.0 - smoothstep(0.0, 0.045, abs(fract(vWorldPos.z * 8.0) - 0.5));
        float grid = max(gx, gz) * 0.35;

        float dist = distance(vWorldPos, uScanOrigin);
        float wave = fract(uTime * 0.42) * 6.2;
        float ring = exp(-pow((dist - wave) * 5.0, 2.0));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - abs(dot(viewDir, normalize(vWorldNormal))), 2.2);

        vec3 finalCol = baseCol * 0.55
          + vec3(0.15, 0.95, 0.88) * contourLine * 0.85
          + vec3(0.08, 0.75, 0.95) * grid
          + vec3(0.45, 1.0, 0.95) * ring * 1.35
          + vec3(0.18, 0.88, 1.0) * fresnel * 0.65;

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });
}

/**
 * Custom GLSL Joint Torque & Structural Stress X-Ray Hologram Shader
 * Maps real-time mechanical load factor [0..1] across Cyan -> Amber -> Crimson Fresnel hologram.
 */
export function createTorqueXRayMaterial(initialLoad = 0.25): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uLoad: { value: initialLoad },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.NormalBlending,
    vertexShader: /* glsl */ `
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uLoad;
      varying vec3 vNormalW;
      varying vec3 vPosW;

      void main() {
        vec3 V = normalize(cameraPosition - vPosW);
        float fres = pow(1.0 - abs(dot(V, normalize(vNormalW))), 1.85);
        float scan = 0.88 + 0.12 * sin(vPosW.y * 36.0 - uTime * 5.0);

        vec3 lowCol  = vec3(0.06, 0.72, 0.96);
        vec3 midCol  = vec3(0.98, 0.68, 0.12);
        vec3 highCol = vec3(0.98, 0.18, 0.34);

        vec3 heat = mix(lowCol, midCol, smoothstep(0.0, 0.55, uLoad));
        heat = mix(heat, highCol, smoothstep(0.55, 1.0, uLoad));

        float alpha = clamp(0.18 + fres * 0.68, 0.15, 0.86);
        gl_FragColor = vec4(heat * scan * (0.28 + fres * 0.85), alpha);
      }
    `,
  });
}

/**
 * Animated Underwater Caustic Seafloor Shader Plane (v5.0 Extended 360° Coral Valley)
 */
export function createSeafloorCausticsMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulseProgress: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uPulseProgress;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      float causticPattern(vec2 p, float t) {
        vec2 i = p;
        float c = 0.0;
        for (int n = 0; n < 3; n++) {
          float fn = float(n + 1);
          i = p + vec2(
            cos(t * 0.7 * fn - i.x * 1.8) + sin(t * 0.5 * fn + i.y * 1.9),
            sin(t * 0.6 * fn - i.y * 1.7) + cos(t * 0.8 * fn + i.x * 1.6)
          );
          c += 1.0 / length(vec2(p.x / (sin(i.x + t) * 0.8 + 1.4), p.y / (cos(i.y + t) * 0.8 + 1.4)));
        }
        c /= 3.0;
        return pow(abs(c * 0.42), 2.35);
      }

      void main() {
        float dist = length(vWorldPos.xz);
        float fade = 1.0 - smoothstep(5.5, 20.0, dist);
        vec3 sandBase = vec3(0.032, 0.115, 0.205);
        float caust = causticPattern(vWorldPos.xz * 0.68, uTime * 0.85);
        vec3 col = sandBase + vec3(0.12, 0.58, 0.76) * clamp(caust, 0.0, 0.62) * fade;

        // Subtle robotics 1-meter calibration bathymetry grid
        float gx = 1.0 - smoothstep(0.0, 0.022, abs(fract(vWorldPos.x) - 0.5));
        float gz = 1.0 - smoothstep(0.0, 0.022, abs(fract(vWorldPos.z) - 0.5));
        col += vec3(0.05, 0.36, 0.50) * max(gx, gz) * 0.22 * fade;

        // Ecosystem Reborn Bioluminescent Shockwave Ring (Package 1 Finale!)
        if (uPulseProgress > 0.001 && uPulseProgress < 0.999) {
          float pulseR = uPulseProgress * 12.0;
          float band = exp(-pow((dist - pulseR) * 2.2, 2.0));
          vec3 bioCol = mix(vec3(0.15, 0.98, 0.82), vec3(0.68, 0.42, 1.0), smoothstep(0.0, 1.0, uPulseProgress));
          col += bioCol * band * (1.0 - uPulseProgress * 0.65) * 1.4;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Package 4: 15,000-Point ROS2 RViz 3D LiDAR Bathymetry Point-Cloud Shader
 * Renders elevation-mapped circular laser splats with a live sweeping LiDAR scan plane.
 */
export function createLidarPointCloudMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uScanZ: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uScanZ;
      varying float vElev;
      varying float vScanBoost;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vElev = clamp((wp.y + 0.15) / 1.35, 0.0, 1.0);
        float dz = abs(wp.z - uScanZ);
        vScanBoost = exp(-dz * dz * 36.0);
        vec4 mvPos = viewMatrix * wp;
        gl_PointSize = clamp((13.5 + vScanBoost * 9.0) / max(0.35, -mvPos.z), 2.0, 8.5);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vElev;
      varying float vScanBoost;
      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r2 = dot(d, d);
        if (r2 > 0.25) discard;
        float soft = 1.0 - smoothstep(0.08, 0.25, r2);

        vec3 c0 = vec3(0.08, 0.45, 0.96);
        vec3 c1 = vec3(0.10, 0.95, 0.85);
        vec3 c2 = vec3(0.98, 0.78, 0.18);
        vec3 col = mix(c0, c1, smoothstep(0.0, 0.55, vElev));
        col = mix(col, c2, smoothstep(0.55, 1.0, vElev));
        col += vec3(0.55, 1.0, 0.95) * vScanBoost * 0.75;

        gl_FragColor = vec4(col, soft * (0.72 + vScanBoost * 0.28));
      }
    `,
  });
}
