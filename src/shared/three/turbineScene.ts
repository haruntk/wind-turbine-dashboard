import * as THREE from 'three';

/**
 * Procedural digital-twin turbine — plain Three.js, no R3F (rationale in
 * docs/windguard-evolution.md §3). The whole module is a lazy chunk; nothing
 * here may be imported statically from app code except via dynamic import in
 * Turbine3D.tsx.
 *
 * The animation is information, not decoration: rotor behavior follows real
 * turbine practice for the monitoring verdict (nominal → steady rotation,
 * elevated severity → derated, critical → near-stop) and the nacelle beacon
 * carries the severity color. No RPM/wind/power values are invented.
 */

export type TurbineHealth = 'nominal' | 'elevated' | 'critical' | 'idle' | 'unknown';

export interface ZoneAnchor {
  id: string;
  label: string;
}

export interface ProjectedZone {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface TurbineSceneOptions {
  canvas: HTMLCanvasElement;
  container: HTMLElement;
  interactive?: boolean;
  zones?: ZoneAnchor[];
  onZoneProject?: (zones: ProjectedZone[]) => void;
}

interface HealthProfile {
  rotorSpeed: number; // rad/s
  beacon: string; // CSS var name
  pulseHz: number;
  pulseAmp: number;
}

const HEALTH_PROFILES: Record<TurbineHealth, HealthProfile> = {
  nominal: { rotorSpeed: 0.9, beacon: '--ok', pulseHz: 0.4, pulseAmp: 0.25 },
  elevated: { rotorSpeed: 0.42, beacon: '--sev-medium', pulseHz: 1.0, pulseAmp: 0.5 },
  critical: { rotorSpeed: 0.06, beacon: '--sev-high', pulseHz: 1.7, pulseAmp: 0.7 },
  idle: { rotorSpeed: 0.16, beacon: '--text-faint', pulseHz: 0, pulseAmp: 0 },
  unknown: { rotorSpeed: 0.3, beacon: '--text-faint', pulseHz: 0.2, pulseAmp: 0.15 },
};

/** World-space anchor points for the sensor window groups (zone markers). */
const ZONE_POSITIONS: Record<string, THREE.Vector3> = {
  NACELLE: new THREE.Vector3(0.55, 4.85, -0.1),
  BEARING: new THREE.Vector3(0.1, 4.45, 0.62),
  TOWER: new THREE.Vector3(0.42, 2.5, 0),
  SLOW: new THREE.Vector3(1.5, 0.3, 0.7),
};

const TARGET = new THREE.Vector3(0, 2.7, 0);
const DPR_CAP = 2;

function cssColor(name: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || '#4fd1e0';
}

export class TurbineScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly container: HTMLElement;
  private readonly interactive: boolean;
  private readonly zones: ZoneAnchor[];
  private readonly onZoneProject: ((zones: ProjectedZone[]) => void) | undefined;

  private readonly turbine = new THREE.Group();
  private readonly rotor = new THREE.Group();
  private beaconMaterial!: THREE.MeshStandardMaterial;
  private structureMaterial!: THREE.MeshStandardMaterial;
  private nacelleMaterial!: THREE.MeshStandardMaterial;
  private grid!: THREE.PolarGridHelper;
  private gridMaterial!: THREE.LineBasicMaterial;
  private hemiLight!: THREE.HemisphereLight;

  private health: TurbineHealth = 'unknown';
  private currentSpeed = 0;
  private pointerX = 0;
  private pointerY = 0;
  private targetPointerX = 0;
  private targetPointerY = 0;
  private raf = 0;
  private clock = new THREE.Clock(false);
  private elapsed = 0;
  private reduced: MediaQueryList;
  private resizeObserver: ResizeObserver;
  private themeObserver: MutationObserver;
  private disposed = false;

  constructor(options: TurbineSceneOptions) {
    this.container = options.container;
    this.interactive = options.interactive ?? true;
    this.zones = options.zones ?? [];
    this.onZoneProject = options.onZoneProject;
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));

    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 60);

    this.buildModel();
    this.applyTheme();
    this.resize();

    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
      if (this.reduced.matches) this.renderFrame(0);
    });
    this.resizeObserver.observe(this.container);

    this.themeObserver = new MutationObserver(() => {
      this.applyTheme();
      if (this.reduced.matches) this.renderFrame(0);
    });
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });

    if (this.interactive) {
      this.container.addEventListener('pointermove', this.onPointerMove);
      this.container.addEventListener('pointerleave', this.onPointerLeave);
    }
  }

  private buildModel(): void {
    this.structureMaterial = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.12 });
    this.nacelleMaterial = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.25 });
    this.beaconMaterial = new THREE.MeshStandardMaterial({
      emissiveIntensity: 1,
      roughness: 0.4,
    });

    // tower
    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.3, 4.4, 24),
      this.structureMaterial,
    );
    tower.position.y = 2.2;
    this.turbine.add(tower);

    // nacelle housing
    const nacelle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 1.0), this.nacelleMaterial);
    nacelle.position.set(0, 4.45, -0.14);
    this.turbine.add(nacelle);

    // hub + nose cone
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.22, 18),
      this.nacelleMaterial,
    );
    hub.rotation.x = Math.PI / 2;
    hub.position.set(0, 4.45, 0.42);
    this.turbine.add(hub);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 18), this.nacelleMaterial);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 4.45, 0.62);
    this.turbine.add(nose);

    // status beacon on the nacelle roof
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), this.beaconMaterial);
    beacon.position.set(0, 4.72, -0.3);
    this.turbine.add(beacon);

    // rotor: three tapered blades, 120° apart, slight pitch
    const bladeGeometry = TurbineScene.bladeGeometry();
    for (let i = 0; i < 3; i++) {
      const holder = new THREE.Group();
      const blade = new THREE.Mesh(bladeGeometry, this.structureMaterial);
      blade.rotation.y = 0.22; // pitch around the blade's long axis
      holder.add(blade);
      holder.rotation.z = (i * 2 * Math.PI) / 3;
      this.rotor.add(holder);
    }
    this.rotor.position.set(0, 4.45, 0.5);
    this.turbine.add(this.rotor);

    // ground reference — instrument polar grid, not terrain
    this.grid = new THREE.PolarGridHelper(4.4, 12, 4, 48);
    this.gridMaterial = this.grid.material as THREE.LineBasicMaterial;
    this.gridMaterial.transparent = true;
    this.gridMaterial.opacity = 0.3;
    this.scene.add(this.grid);

    this.scene.add(this.turbine);

    this.hemiLight = new THREE.HemisphereLight(0x9fd0dd, 0x131c2d, 1.0);
    this.scene.add(this.hemiLight);
    const key = new THREE.DirectionalLight(0xffffff, 1.7);
    key.position.set(4, 6, 5);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x4fd1e0, 0.3);
    fill.position.set(-4, 2, -3);
    this.scene.add(fill);
  }

  private static bladeGeometry(): THREE.ExtrudeGeometry {
    const shape = new THREE.Shape();
    shape.moveTo(-0.1, 0);
    shape.quadraticCurveTo(-0.15, 1.1, -0.025, 2.45);
    shape.lineTo(0.025, 2.45);
    shape.quadraticCurveTo(0.12, 1.1, 0.1, 0);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 1,
    });
    geometry.translate(0, 0.12, -0.022); // root clears the hub
    return geometry;
  }

  private applyTheme(): void {
    const dark = document.documentElement.dataset.theme !== 'light';
    this.structureMaterial.color.set(dark ? '#d4dee9' : '#5d6c80');
    this.nacelleMaterial.color.set(dark ? '#aebccd' : '#46566c');
    this.gridMaterial.color.set(cssColor('--border-strong'));
    this.hemiLight.groundColor.set(new THREE.Color(cssColor('--bg')));
    this.applyHealthColor();
  }

  private applyHealthColor(): void {
    const profile = HEALTH_PROFILES[this.health];
    const color = new THREE.Color(cssColor(profile.beacon));
    this.beaconMaterial.color.copy(color);
    this.beaconMaterial.emissive.copy(color);
  }

  setHealth(health: TurbineHealth): void {
    this.health = health;
    this.applyHealthColor();
    if (this.reduced.matches) this.renderFrame(0);
  }

  private onPointerMove = (event: PointerEvent): void => {
    const rect = this.container.getBoundingClientRect();
    this.targetPointerX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.targetPointerY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  };

  private onPointerLeave = (): void => {
    this.targetPointerX = 0;
    this.targetPointerY = 0;
  };

  private resize(): void {
    const rect = this.container.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private renderFrame(dt: number): void {
    if (this.disposed) return;
    this.elapsed += dt;
    const t = this.elapsed;
    const profile = HEALTH_PROFILES[this.health];
    const animate = !this.reduced.matches;

    // rotor: ease toward the verdict's speed; fixed aesthetic pose when static
    if (animate) {
      this.currentSpeed = THREE.MathUtils.lerp(this.currentSpeed, profile.rotorSpeed, dt * 0.8);
      this.rotor.rotation.z -= this.currentSpeed * dt;
      this.beaconMaterial.emissiveIntensity =
        0.9 + Math.sin(t * profile.pulseHz * Math.PI * 2) * profile.pulseAmp;
      // slow yaw drift — the machine quietly tracking the wind
      this.turbine.rotation.y = Math.sin(t * 0.05) * 0.07;
    } else {
      this.rotor.rotation.z = 0.5;
      this.beaconMaterial.emissiveIntensity = 1;
    }

    // camera: gentle orbit + pointer parallax
    this.pointerX = THREE.MathUtils.lerp(this.pointerX, this.targetPointerX, dt * 4);
    this.pointerY = THREE.MathUtils.lerp(this.pointerY, this.targetPointerY, dt * 4);
    const azimuth =
      0.62 +
      (animate ? Math.sin(t * 0.05) * 0.05 : 0) +
      this.pointerX * (this.interactive ? 0.16 : 0);
    const radius = 9.0;
    const baseY = 4.1 - this.pointerY * (this.interactive ? 0.5 : 0);
    this.camera.position.set(Math.sin(azimuth) * radius, baseY, Math.cos(azimuth) * radius);
    this.camera.lookAt(TARGET);

    this.renderer.render(this.scene, this.camera);
    this.projectZones();
  }

  private projectZones(): void {
    if (!this.onZoneProject || this.zones.length === 0) return;
    const rect = this.container.getBoundingClientRect();
    const projected: ProjectedZone[] = [];
    const v = new THREE.Vector3();
    for (const zone of this.zones) {
      const anchor = ZONE_POSITIONS[zone.id];
      if (!anchor) continue;
      v.copy(anchor).project(this.camera);
      projected.push({
        id: zone.id,
        x: ((v.x + 1) / 2) * rect.width,
        y: ((1 - v.y) / 2) * rect.height,
        visible: v.z < 1,
      });
    }
    this.onZoneProject(projected);
  }

  start(): void {
    if (this.disposed) return;
    if (this.reduced.matches) {
      this.renderFrame(0);
      return;
    }
    if (this.raf) return;
    this.clock.start();
    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.renderFrame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.clock.stop();
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    this.resizeObserver.disconnect();
    this.themeObserver.disconnect();
    if (this.interactive) {
      this.container.removeEventListener('pointermove', this.onPointerMove);
      this.container.removeEventListener('pointerleave', this.onPointerLeave);
    }
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        (object.geometry as THREE.BufferGeometry).dispose();
      }
    });
    this.structureMaterial.dispose();
    this.nacelleMaterial.dispose();
    this.beaconMaterial.dispose();
    this.gridMaterial.dispose();
    this.grid.geometry.dispose();
    this.renderer.dispose();
  }
}
