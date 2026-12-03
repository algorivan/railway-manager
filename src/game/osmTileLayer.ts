import { Container, Sprite, Texture } from 'pixi.js';
import { WORLD_MERCATOR_SCALE, tileToWorldRect, worldToMercator } from './isoProjection';

export type BasemapStyle = 'relief' | 'natgeo' | 'minimal' | 'dark';

interface TileEntry {
  key: string;
  z: number;
  tx: number;
  ty: number;
  sprite: Sprite | null;
  texture: Texture | null;
  overlaySprite: Sprite | null;
  overlayTexture: Texture | null;
  loading: boolean;
  failed: boolean;
  lastUsedMs: number;
}

const SUBDOMAINS = ['a', 'b', 'c', 'd'];
const MAX_CACHED_TILES = 84;
const MIN_TILE_ZOOM = 7;
const MAX_TILE_ZOOM = 12;

/**
 * 100% Free, No-API-Key, CORS-enabled simple basemap styles focused on mountains, borders & cities (NO dense road clutter!):
 * - 'relief'  : Esri World_Terrain_Base (mountains/volcanoes/coast) + World_Reference_Overlay (ONLY borders & city labels — ZERO roads!)
 * - 'natgeo'  : Esri NatGeo_World_Map (clean geographic atlas with relief & cities)
 * - 'minimal' : CartoDB Positron @2x (ultra-clean light minimalist canvas)
 * - 'dark'    : CartoDB Dark Matter @2x (AM4 tactical dark radar)
 */
function buildBaseTileUrl(style: BasemapStyle, z: number, tx: number, ty: number, fallbackLevel = 0): string {
  const sub = SUBDOMAINS[(tx + ty) % SUBDOMAINS.length];
  if (fallbackLevel === 1) {
    return `https://${sub}.basemaps.cartocdn.com/light_nolabels/${z}/${tx}/${ty}@2x.png`;
  }
  if (fallbackLevel >= 2) {
    return `https://${sub}.basemaps.cartocdn.com/light_all/${z}/${tx}/${ty}@2x.png`;
  }

  switch (style) {
    case 'relief':
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/${z}/${ty}/${tx}`;
    case 'natgeo':
      return `https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/${z}/${ty}/${tx}`;
    case 'minimal':
      return `https://${sub}.basemaps.cartocdn.com/light_all/${z}/${tx}/${ty}@2x.png`;
    case 'dark':
      return `https://${sub}.basemaps.cartocdn.com/dark_all/${z}/${tx}/${ty}@2x.png`;
  }
}

function buildOverlayTileUrl(style: BasemapStyle, z: number, tx: number, ty: number): string | null {
  if (style === 'relief') {
    // Transparent PNG containing ONLY administrative boundaries & clean city/region names — ZERO road networks!
    return `https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Reference_Overlay/MapServer/tile/${z}/${ty}/${tx}`;
  }
  return null;
}

/**
 * Lightweight Slippy Map Tile Layer for PixiJS v8.
 * Supports crisp Terrain + Borders/Cities overlay without API key, dynamic zoom up to z=12, and LRU eviction.
 */
export class OsmTileLayer {
  public readonly container = new Container();
  private readonly baseLayer = new Container();
  private readonly detailLayer = new Container();
  private readonly overlayBaseLayer = new Container();
  private readonly overlayDetailLayer = new Container();
  private tiles = new Map<string, TileEntry>();
  private style: BasemapStyle = 'relief';
  private lastQueryKey = '';
  private destroyed = false;

  constructor(initialStyle: BasemapStyle = 'relief') {
    this.style = initialStyle;
    this.container.addChild(
      this.baseLayer,
      this.detailLayer,
      this.overlayBaseLayer,
      this.overlayDetailLayer
    );
  }

  public setStyle(nextStyle: BasemapStyle): void {
    if (this.style === nextStyle) return;
    this.style = nextStyle;
    this.clearAllTiles();
    this.lastQueryKey = '';
  }

  private clearAllTiles(): void {
    for (const entry of this.tiles.values()) {
      if (entry.sprite) entry.sprite.destroy();
      if (entry.texture) entry.texture.destroy(true);
      if (entry.overlaySprite) entry.overlaySprite.destroy();
      if (entry.overlayTexture) entry.overlayTexture.destroy(true);
    }
    this.tiles.clear();
    this.baseLayer.removeChildren();
    this.detailLayer.removeChildren();
    this.overlayBaseLayer.removeChildren();
    this.overlayDetailLayer.removeChildren();
  }

  public destroy(): void {
    this.destroyed = true;
    this.clearAllTiles();
    this.container.destroy({ children: true });
  }

  public updateViewport(
    camX: number,
    camY: number,
    camScale: number,
    screenW: number,
    screenH: number
  ): void {
    if (this.destroyed || screenW <= 0 || screenH <= 0) return;

    const idealZ = Math.ceil(Math.log2((WORLD_MERCATOR_SCALE * camScale) / 260));
    const z = Math.max(MIN_TILE_ZOOM, Math.min(MAX_TILE_ZOOM, idealZ));

    const halfW = screenW / (2 * camScale);
    const halfH = screenH / (2 * camScale);
    const tl = worldToMercator(camX - halfW, camY - halfH);
    const br = worldToMercator(camX + halfW, camY + halfH);

    const n = Math.pow(2, z);
    const minTx = Math.max(0, Math.min(n - 1, Math.floor(tl.mx * n)));
    const maxTx = Math.max(0, Math.min(n - 1, Math.floor(br.mx * n)));
    const minTy = Math.max(0, Math.min(n - 1, Math.floor(tl.my * n)));
    const maxTy = Math.max(0, Math.min(n - 1, Math.floor(br.my * n)));

    const queryKey = `${this.style}_${z}_${minTx}_${maxTx}_${minTy}_${maxTy}`;
    if (queryKey === this.lastQueryKey) return;
    this.lastQueryKey = queryKey;

    const now = Date.now();
    const visibleKeys = new Set<string>();

    const tileCount = (maxTx - minTx + 1) * (maxTy - minTy + 1);
    if (tileCount > 45) return;

    for (let tx = minTx; tx <= maxTx; tx++) {
      for (let ty = minTy; ty <= maxTy; ty++) {
        const key = `${this.style}_${z}_${tx}_${ty}`;
        visibleKeys.add(key);
        this.ensureTile(key, z, tx, ty, now, true);

        if (z > MIN_TILE_ZOOM) {
          const pz = z - 1;
          const ptx = tx >> 1;
          const pty = ty >> 1;
          const pKey = `${this.style}_${pz}_${ptx}_${pty}`;
          const parent = this.tiles.get(pKey);
          if (parent) {
            parent.lastUsedMs = now;
            visibleKeys.add(pKey);
          }
        }
      }
    }

    for (const entry of this.tiles.values()) {
      const isVisible = visibleKeys.has(entry.key);
      if (entry.sprite) {
        entry.sprite.visible = isVisible;
        if (isVisible) {
          const targetParent = entry.z === z ? this.detailLayer : this.baseLayer;
          if (entry.sprite.parent !== targetParent) {
            targetParent.addChild(entry.sprite);
          }
        }
      }
      if (entry.overlaySprite) {
        entry.overlaySprite.visible = isVisible;
        if (isVisible) {
          const targetOverlay = entry.z === z ? this.overlayDetailLayer : this.overlayBaseLayer;
          if (entry.overlaySprite.parent !== targetOverlay) {
            targetOverlay.addChild(entry.overlaySprite);
          }
        }
      }
    }

    this.evictOldTiles(visibleKeys);
  }

  private ensureTile(
    key: string,
    z: number,
    tx: number,
    ty: number,
    now: number,
    isDetail: boolean
  ): void {
    const existing = this.tiles.get(key);
    if (existing) {
      existing.lastUsedMs = now;
      return;
    }

    const entry: TileEntry = {
      key,
      z,
      tx,
      ty,
      sprite: null,
      texture: null,
      overlaySprite: null,
      overlayTexture: null,
      loading: true,
      failed: false,
      lastUsedMs: now,
    };
    this.tiles.set(key, entry);

    const rect = tileToWorldRect(z, tx, ty);

    const loadBase = (fallbackLevel: number) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.decoding = 'async';
      img.onload = () => {
        if (this.destroyed || this.tiles.get(key) !== entry) return;
        try {
          const tex = Texture.from(img);
          const spr = new Sprite(tex);
          spr.position.set(rect.x, rect.y);
          spr.width = rect.size + 0.65;
          spr.height = rect.size + 0.65;
          entry.texture = tex;
          entry.sprite = spr;
          entry.loading = false;
          (isDetail ? this.detailLayer : this.baseLayer).addChild(spr);
        } catch {
          entry.loading = false;
          entry.failed = true;
        }
      };
      img.onerror = () => {
        if (this.destroyed || this.tiles.get(key) !== entry) return;
        if (fallbackLevel < 2) {
          loadBase(fallbackLevel + 1);
        } else {
          entry.loading = false;
          entry.failed = true;
        }
      };
      img.src = buildBaseTileUrl(this.style, z, tx, ty, fallbackLevel);
    };

    loadBase(0);

    const overlayUrl = buildOverlayTileUrl(this.style, z, tx, ty);
    if (overlayUrl) {
      const ovImg = new Image();
      ovImg.crossOrigin = 'anonymous';
      ovImg.decoding = 'async';
      ovImg.onload = () => {
        if (this.destroyed || this.tiles.get(key) !== entry) return;
        try {
          const ovTex = Texture.from(ovImg);
          const ovSpr = new Sprite(ovTex);
          ovSpr.position.set(rect.x, rect.y);
          ovSpr.width = rect.size + 0.65;
          ovSpr.height = rect.size + 0.65;
          ovSpr.alpha = 0.86;
          entry.overlayTexture = ovTex;
          entry.overlaySprite = ovSpr;
          (isDetail ? this.overlayDetailLayer : this.overlayBaseLayer).addChild(ovSpr);
        } catch {
          // Ignore optional overlay errors
        }
      };
      ovImg.src = overlayUrl;
    }
  }

  private evictOldTiles(keepKeys: Set<string>): void {
    if (this.tiles.size <= MAX_CACHED_TILES) return;
    const candidates = [...this.tiles.values()]
      .filter((e) => !keepKeys.has(e.key) && !e.loading)
      .sort((a, b) => a.lastUsedMs - b.lastUsedMs);

    const toRemove = this.tiles.size - MAX_CACHED_TILES;
    for (let i = 0; i < Math.min(toRemove, candidates.length); i++) {
      const e = candidates[i];
      if (e.sprite) e.sprite.destroy();
      if (e.texture) e.texture.destroy(true);
      if (e.overlaySprite) e.overlaySprite.destroy();
      if (e.overlayTexture) e.overlayTexture.destroy(true);
      this.tiles.delete(e.key);
    }
  }
}
