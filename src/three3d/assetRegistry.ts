import * as THREE from 'three';

/**
 * Shared low-poly BufferGeometry, Material & lightweight CanvasTexture pool
 * for the 3D Station & Rolling Stock Pipeline.
 * Keeps GPU memory footprint & draw calls minimal on Android WebView & Desktop.
 */
export class AssetRegistry3D {
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly materials = new Map<string, THREE.Material>();
  private readonly textures = new Map<string, THREE.Texture>();

  getGeometry<T extends THREE.BufferGeometry>(key: string, factory: () => T): T {
    const existing = this.geometries.get(key);
    if (existing) return existing as T;
    const created = factory();
    this.geometries.set(key, created);
    return created;
  }

  getBox(w: number, h: number, d: number): THREE.BoxGeometry {
    const key = `box:${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}`;
    return this.getGeometry(key, () => new THREE.BoxGeometry(w, h, d));
  }

  getCylinder(
    radiusTop: number,
    radiusBottom: number,
    height: number,
    radialSegments = 10
  ): THREE.CylinderGeometry {
    const key = `cyl:${radiusTop.toFixed(3)}:${radiusBottom.toFixed(3)}:${height.toFixed(3)}:${radialSegments}`;
    return this.getGeometry(
      key,
      () => new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments)
    );
  }

  getMaterial<T extends THREE.Material>(key: string, factory: () => T): T {
    const existing = this.materials.get(key);
    if (existing) return existing as T;
    const created = factory();
    this.materials.set(key, created);
    return created;
  }

  getStdMaterial(
    key: string,
    params: THREE.MeshStandardMaterialParameters
  ): THREE.MeshStandardMaterial {
    return this.getMaterial(key, () => new THREE.MeshStandardMaterial(params));
  }

  getBasicMaterial(
    key: string,
    params: THREE.MeshBasicMaterialParameters
  ): THREE.MeshBasicMaterial {
    return this.getMaterial(key, () => new THREE.MeshBasicMaterial(params));
  }

  /**
   * Generates a crisp KAI-style station sign / platform badge CanvasTexture.
   * Cached by key and disposed automatically on registry.dispose().
   */
  getSignTexture(
    key: string,
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  ): THREE.CanvasTexture | null {
    const existing = this.textures.get(key);
    if (existing) return existing as THREE.CanvasTexture;
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    draw(ctx, width, height);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    this.textures.set(key, tex);
    return tex;
  }

  /**
   * Generates and caches a linear (NoColorSpace) RGBA DataTexture for tangent-space normal maps,
   * packed ORM (R=AO, G=Roughness, B=Metalness) maps, or procedural masks.
   * Works deterministically in both browser WebGL and headless Node unit tests!
   */
  getDataTexture(
    key: string,
    width: number,
    height: number,
    buildRgba: (w: number, h: number) => Uint8Array,
    options?: {
      wrapS?: THREE.Wrapping;
      wrapT?: THREE.Wrapping;
      repeatX?: number;
      repeatY?: number;
      colorSpace?: THREE.ColorSpace;
    }
  ): THREE.DataTexture {
    const existing = this.textures.get(key);
    if (existing) return existing as THREE.DataTexture;
    const data = buildRgba(width, height);
    const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.colorSpace = options?.colorSpace ?? THREE.NoColorSpace;
    tex.wrapS = options?.wrapS ?? THREE.RepeatWrapping;
    tex.wrapT = options?.wrapT ?? THREE.RepeatWrapping;
    if (options?.repeatX !== undefined || options?.repeatY !== undefined) {
      tex.repeat.set(options?.repeatX ?? 1, options?.repeatY ?? 1);
    }
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 4;
    tex.channel = 0;
    tex.needsUpdate = true;
    this.textures.set(key, tex);
    return tex;
  }

  dispose(): void {
    for (const geo of this.geometries.values()) {
      geo.dispose();
    }
    for (const mat of this.materials.values()) {
      mat.dispose();
    }
    for (const tex of this.textures.values()) {
      tex.dispose();
    }
    this.geometries.clear();
    this.materials.clear();
    this.textures.clear();
  }
}

export function createStationNameboardTexture(
  registry: AssetRegistry3D,
  code: string,
  name: string,
  daop: string
): THREE.CanvasTexture | null {
  return registry.getSignTexture(`sign:station:${code}`, 512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#005a9c';
    ctx.fillRect(0, 0, w, h);

    // KAI orange bottom accent stripe
    ctx.fillStyle = '#ec7d00';
    ctx.fillRect(0, h - 14, w, 14);

    // Rounded-square station code badge on left
    ctx.fillStyle = '#ffffff';
    const rx = 16;
    const ry = 18;
    const rw = 108;
    const rh = 78;
    const rad = 14;
    ctx.beginPath();
    ctx.moveTo(rx + rad, ry);
    ctx.lineTo(rx + rw - rad, ry);
    ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
    ctx.lineTo(rx + rw, ry + rh - rad);
    ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
    ctx.lineTo(rx + rad, ry + rh);
    ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
    ctx.lineTo(rx, ry + rad);
    ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#004376';
    ctx.font = '900 36px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, rx + rw / 2, ry + rh / 2 + 2);

    // Station name & DAOP on right
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = '800 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(name.toUpperCase(), 142, 48, w - 160);

    ctx.fillStyle = '#dbeafe';
    ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`DAOP ${daop.toUpperCase()}`, 142, 86, w - 160);
  });
}

export function createTrackBadgeTexture(
  registry: AssetRegistry3D,
  trackNo: number
): THREE.CanvasTexture | null {
  return registry.getSignTexture(`sign:track:${trackNo}`, 160, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0f2540';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#ec7d00';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.fillStyle = '#93c5fd';
    ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JALUR', w / 2, 42);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 72px "JetBrains Mono", monospace';
    ctx.fillText(String(trackNo), w / 2, 102);
  });
}

export function createLocoPlateTexture(
  registry: AssetRegistry3D,
  code: string
): THREE.CanvasTexture | null {
  return registry.getSignTexture(`sign:loco:${code}`, 256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 34px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, w / 2, h / 2 + 2);
  });
}
