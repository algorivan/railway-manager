import * as THREE from 'three';

/**
 * Fake interiors for window glass: layered parallax planes behind an opaque pane.
 * - `coach`: transverse seats seen side-on with seated passengers (intercity coaches)
 * - `commuter`: standing passengers, grab handles and a far bench row (KRL)
 * - `room`: storey-high halls with people and columns (station buildings)
 */
export type InteriorStyle = 'coach' | 'commuter' | 'room';

/** Distance at which the interior starts and finishes blending into a flat average glow. */
export const INTERIOR_FADE_START_M = 32;
export const INTERIOR_FADE_END_M = 45;

/** Marks glass so `attachScenePbrShaderInjections` adds the interior to its night glow. */
export function setInteriorStyle(material: THREE.Material, style: InteriorStyle): void {
  material.userData.__interiorStyle = style;
}

/**
 * Vertex stage. Needs `worldPosition` semantics supplied by the caller as `irmWp` (vec4) and the
 * model rotation as `irmRot` (mat3). Heights are measured from `irmBaseY` (rail or ground level).
 */
export const INTERIOR_VERTEX_PARS = /* glsl */ `
  varying vec3 vIrmPane;
  varying vec3 vIrmPaneRay;
  varying vec3 vIrmPaneNormal;
`;

export const INTERIOR_VERTEX_MAIN = /* glsl */ `
  // Rotate into the model's own axes so panes stay axis aligned on curved track
  vIrmPane = (irmWp.xyz - modelMatrix[3].xyz) * irmRot;
  vIrmPane.y = irmWp.y - irmBaseY;
  vIrmPaneRay = (irmWp.xyz - cameraPosition) * irmRot;
  vIrmPaneNormal = normal;
`;

const COMMON_FRAGMENT = /* glsl */ `
  varying vec3 vIrmPane;
  varying vec3 vIrmPaneRay;
  varying vec3 vIrmPaneNormal;

  float irmCellHash(float n) {
    return fract(sin(n * 12.9898 + 4.1414) * 43758.5453);
  }
  float irmBox(vec2 p, vec2 center, vec2 halfSize, float aa) {
    vec2 d = abs(p - center) - halfSize;
    return 1.0 - smoothstep(-aa, aa, max(d.x, d.y));
  }
  float irmDisc(vec2 p, vec2 center, vec2 radius, float aa) {
    float d = (length((p - center) / radius) - 1.0) * min(radius.x, radius.y);
    return 1.0 - smoothstep(-aa, aa, d);
  }
`;

const STYLE_FRAGMENT: Record<InteriorStyle, string> = {
  coach: /* glsl */ `
    const float IRM_CEILING = 3.42;

    float irmSeatRow(vec2 q, float seed, float aa) {
      float cell = floor(q.x / 0.98);
      vec2 p = vec2(q.x - (cell + 0.5) * 0.98, q.y);
      float seat = irmBox(p, vec2(-0.2, 2.2), vec2(0.075, 0.5), aa);
      seat = max(seat, irmDisc(p, vec2(-0.19, 2.69), vec2(0.11, 0.1), aa));
      float seated = step(0.38, irmCellHash(cell + seed));
      float headY = 2.6 + 0.09 * irmCellHash(cell * 1.7 + seed);
      float person = irmDisc(p, vec2(0.02, headY), vec2(0.105, 0.135), aa);
      person = max(person, irmDisc(p, vec2(0.05, headY - 0.42), vec2(0.21, 0.31), aa));
      return max(seat, person * seated);
    }

    vec3 irmInterior(vec2 pane, vec2 slope, float aa) {
      vec2 back = pane + slope * 2.7;
      // Far wall: cream panels between night-dark windows
      float farBay = abs(fract(back.x / 1.96) - 0.5) * 1.96;
      float farWindow = (1.0 - smoothstep(0.66 - aa, 0.66 + aa, farBay))
        * smoothstep(2.48 - aa, 2.48 + aa, back.y) * (1.0 - smoothstep(3.18 - aa, 3.18 + aa, back.y));
      vec3 col = mix(vec3(0.86, 0.72, 0.52), vec3(0.09, 0.1, 0.13), farWindow);
      if (slope.y > 0.001 && back.y > IRM_CEILING) {
        float depth = (IRM_CEILING - pane.y) / slope.y;
        float strip = 1.0 - smoothstep(0.1, 0.24, abs(depth - 1.35));
        col = mix(vec3(0.74, 0.66, 0.52), vec3(1.5, 1.42, 1.22), strip);
      }
      col *= mix(1.0, 0.45, irmSeatRow(pane + slope * 1.85, 17.0, aa * 1.4));
      vec2 rack = pane + slope * 0.42;
      col *= 1.0 - 0.6 * irmBox(rack, vec2(rack.x, 3.2), vec2(1.0, 0.03), aa);
      col *= mix(1.0, 0.13, irmSeatRow(pane + slope * 0.6, 3.0, aa));
      return col;
    }
  `,
  commuter: /* glsl */ `
    const float IRM_CEILING = 3.46;

    float irmStanding(vec2 q, float pitch, float seed, float density, float aa) {
      float cell = floor(q.x / pitch);
      float rnd = irmCellHash(cell + seed);
      vec2 p = vec2(q.x - (cell + 0.5) * pitch - (rnd - 0.5) * pitch * 0.4, q.y);
      float headY = 2.62 + 0.2 * irmCellHash(cell * 2.3 + seed);
      float body = irmDisc(p, vec2(0.0, headY), vec2(0.1, 0.135), aa);
      body = max(body, irmDisc(p, vec2(0.0, headY - 0.5), vec2(0.21, 0.36), aa));
      return body * step(1.0 - density, rnd);
    }

    vec3 irmInterior(vec2 pane, vec2 slope, float aa) {
      vec2 back = pane + slope * 2.75;
      float farBay = abs(fract(back.x / 2.5) - 0.5) * 2.5;
      float farWindow = (1.0 - smoothstep(0.92 - aa, 0.92 + aa, farBay))
        * smoothstep(2.4 - aa, 2.4 + aa, back.y) * (1.0 - smoothstep(3.2 - aa, 3.2 + aa, back.y));
      vec3 col = mix(vec3(0.82, 0.78, 0.68), vec3(0.09, 0.1, 0.13), farWindow);
      if (slope.y > 0.001 && back.y > IRM_CEILING) {
        float depth = (IRM_CEILING - pane.y) / slope.y;
        float tubes = 1.0 - smoothstep(0.08, 0.18, abs(abs(depth - 1.38) - 0.55));
        col = mix(vec3(0.74, 0.72, 0.64), vec3(1.5, 1.48, 1.36), tubes);
      }
      col *= mix(1.0, 0.42, irmStanding(pane + slope * 2.1 + vec2(0.0, 0.18), 0.62, 41.0, 0.7, aa * 1.4));
      // Grab handles hanging in the aisle
      vec2 q = pane + slope * 0.95;
      vec2 ring = vec2((fract(q.x / 0.34) - 0.5) * 0.34, q.y - 3.02);
      float handle = 1.0 - smoothstep(0.016 - aa, 0.016 + aa, abs(length(ring) - 0.065));
      handle = max(handle, irmBox(ring, vec2(0.0, 0.2), vec2(0.012, 0.14), aa));
      col *= 1.0 - 0.55 * handle;
      col *= mix(1.0, 0.13, irmStanding(pane + slope * 0.7, 0.74, 7.0, 0.52, aa));
      return col;
    }
  `,
  room: /* glsl */ `
    const float IRM_STOREY = 3.6;
    const float IRM_ROOM_DEPTH = 5.0;

    vec3 irmInterior(vec2 pane, vec2 slope, float aa) {
      float floorY = floor(pane.y / IRM_STOREY) * IRM_STOREY;
      vec2 back = pane + slope * IRM_ROOM_DEPTH;
      float bay = floor(back.x / 6.0);
      vec3 col = mix(vec3(0.62, 0.5, 0.34), vec3(0.96, 0.84, 0.62), irmCellHash(bay + floorY));
      // Doorways and notice boards on the back wall
      float bayX = back.x - (bay + 0.5) * 6.0;
      col *= 1.0 - 0.6 * irmBox(vec2(bayX, back.y - floorY), vec2(-1.2, 1.1), vec2(0.6, 1.1), aa * 2.0);
      if (back.y > floorY + IRM_STOREY) {
        float depth = (floorY + IRM_STOREY - pane.y) / max(slope.y, 0.001);
        vec2 panel = abs(fract(vec2((pane.x + slope.x * depth) / 3.0, depth / 2.0)) - 0.5);
        float lit = (1.0 - smoothstep(0.26, 0.3, panel.x)) * (1.0 - smoothstep(0.1, 0.14, panel.y));
        col = mix(vec3(0.6, 0.53, 0.42), vec3(1.45, 1.36, 1.14), lit);
      } else if (back.y < floorY) {
        float depth = (floorY - pane.y) / min(slope.y, -0.001);
        col = mix(vec3(0.62, 0.54, 0.42), vec3(0.38, 0.32, 0.25), depth / IRM_ROOM_DEPTH);
      }
      vec2 pillar = pane + slope * 3.2;
      float pillarX = (fract(pillar.x / 6.0) - 0.5) * 6.0;
      col *= 1.0 - 0.45 * irmBox(vec2(pillarX, 0.0), vec2(0.0), vec2(0.22, 1.0), aa);
      for (int layer = 0; layer < 2; layer++) {
        float l = float(layer);
        vec2 q = pane + slope * mix(2.6, 1.1, l);
        q.x += l * 0.9;
        float cell = floor(q.x / 1.7);
        float rnd = irmCellHash(cell + 11.0 * l + floorY);
        vec2 p = vec2(q.x - (cell + 0.5) * 1.7 - (rnd - 0.5) * 0.8, q.y - floorY);
        float person = irmDisc(p, vec2(0.0, 1.58), vec2(0.11, 0.14), aa);
        person = max(person, irmDisc(p, vec2(0.0, 0.98), vec2(0.22, 0.52), aa));
        person = max(person, irmBox(p, vec2(0.0, 0.35), vec2(0.13, 0.35), aa));
        col *= 1.0 - mix(0.55, 0.82, l) * person * step(0.5, rnd);
      }
      return col;
    }
  `,
};

/**
 * Fragment stage: declares `vec3 irmInteriorGlow(float viewDistance, float nightFactor)`, a
 * multiplier for the pane's warm night glow. Costs one comparison by day or beyond 45 m.
 */
export function interiorFragmentPars(style: InteriorStyle): string {
  return /* glsl */ `
    ${COMMON_FRAGMENT}
    ${STYLE_FRAGMENT[style]}

    vec3 irmInteriorGlow(float viewDistance, float nightFactor) {
      const vec3 FAR_AVERAGE = vec3(0.68, 0.62, 0.5);
      vec3 n = abs(vIrmPaneNormal);
      ${
        style === 'room'
          ? ''
          : `// End windows belong to the driver's cab or gangway, kept dim at night
      if (n.z > n.x) return FAR_AVERAGE * 0.3;`
      }
      float near = smoothstep(0.05, 0.25, nightFactor)
        * (1.0 - smoothstep(${INTERIOR_FADE_START_M.toFixed(1)}, ${INTERIOR_FADE_END_M.toFixed(1)}, viewDistance));
      if (near < 0.001 || n.y > 0.7) return FAR_AVERAGE;
      bool facesX = n.x >= n.z;
      float inward = max(abs(facesX ? vIrmPaneRay.x : vIrmPaneRay.z), 0.001);
      vec2 along = vec2(facesX ? vIrmPaneRay.z : vIrmPaneRay.x, vIrmPaneRay.y);
      vec2 slope = clamp(along / inward, -3.0, 3.0);
      vec2 pane = vec2(facesX ? vIrmPane.z : vIrmPane.x, vIrmPane.y);
      // Silhouette softness grows with distance to stay free of shimmer
      float aa = 0.006 + viewDistance * 0.0012;
      return mix(FAR_AVERAGE, irmInterior(pane, slope, aa), near);
    }
  `;
}

/** True for boxes that stand upright and thin, unlike roof lights whose far side must stay visible. */
function isUprightPane(geometry: THREE.BufferGeometry): boolean {
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const size = geometry.boundingBox!.getSize(new THREE.Vector3());
  return size.y > Math.min(size.x, size.z);
}

/**
 * Turns alpha-blended wall glass opaque so the low tier pays no blending overdraw for it.
 * Roof lights keep blending: they would otherwise hide the trains below.
 */
export function makeWallGlassOpaque(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || !mesh.material.transparent) return;
    const mat = mesh.material;
    if (!mat.userData.__interiorStyle || !isUprightPane(mesh.geometry)) return;
    mat.transparent = false;
    mat.depthWrite = true;
    mat.opacity = 1;
    mat.needsUpdate = true;
  });
}

/**
 * Gives the glass of a Blender station shell a warm night interior. Works on per-scene copies so
 * the cached template stays untouched; the caller lights and disposes the returned materials.
 */
export function adoptShellGlass(shell: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const copies = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  shell.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !(mesh.material instanceof THREE.MeshStandardMaterial)) return;
    if (!/(Glass|Window)$/.test(mesh.material.name)) return;
    let copy = copies.get(mesh.material);
    if (!copy) {
      copy = mesh.material.clone();
      copy.emissive.set('#fde68a');
      copy.emissiveIntensity = 0.08;
      setInteriorStyle(copy, 'room');
      copies.set(mesh.material, copy);
    }
    mesh.material = copy;
  });
  return [...copies.values()];
}
