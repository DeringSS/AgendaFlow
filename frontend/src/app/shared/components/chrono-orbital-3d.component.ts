import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import type * as ThreeTypes from 'three';

@Component({
  selector: 'app-chrono-orbital-3d',
  standalone: true,
  template: `
    <div class="relative flex h-full w-full items-center justify-center overflow-hidden">
      <!-- Ambient obsidian halo glow behind sculpture -->
      <div
        class="pointer-events-none absolute inset-0"
        style="
          background:
            radial-gradient(circle at 50% 48%, rgba(34, 211, 238, 0.22) 0%, rgba(99, 102, 241, 0.12) 34%, transparent 68%);
          animation: af-pulse-soft 6s ease-in-out infinite;
        "
      ></div>

      @if (webglFailed()) {
        <!-- Crisp SVG Orbital Fallback if WebGL is unavailable -->
        <div class="relative flex h-64 w-64 items-center justify-center sm:h-80 sm:w-80">
          <svg viewBox="0 0 260 260" class="h-full w-full">
            <defs>
              <linearGradient id="af-ring-cyan" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.9" />
                <stop offset="100%" stop-color="#6366f1" stop-opacity="0.25" />
              </linearGradient>
            </defs>
            <g style="transform-origin: 130px 130px; animation: af-spin-slow 24s linear infinite;">
              <ellipse
                cx="130"
                cy="130"
                rx="108"
                ry="44"
                fill="none"
                stroke="url(#af-ring-cyan)"
                stroke-width="1.5"
              />
              <circle cx="238" cy="130" r="3.5" fill="#22d3ee" />
            </g>
            <g style="transform-origin: 130px 130px; animation: af-spin-reverse 18s linear infinite;">
              <ellipse
                cx="130"
                cy="130"
                rx="88"
                ry="88"
                fill="none"
                stroke="#6366f1"
                stroke-opacity="0.45"
                stroke-width="1"
                stroke-dasharray="4 6"
              />
              <circle cx="130" cy="42" r="3" fill="#818cf8" />
            </g>
            <polygon
              points="130,84 170,108 170,152 130,176 90,152 90,108"
              fill="rgba(8,47,73,0.65)"
              stroke="#22d3ee"
              stroke-width="1.5"
            />
            <circle cx="130" cy="130" r="14" fill="#22d3ee" fill-opacity="0.28" stroke="#67e8f9" />
          </svg>
        </div>
      } @else {
        <div
          #canvasHost
          class="relative z-10 h-full w-full cursor-grab active:cursor-grabbing"
          aria-hidden="true"
        ></div>
      }
    </div>
  `,
})
export class ChronoOrbital3dComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvasHost', { static: false }) canvasHost?: ElementRef<HTMLDivElement>;

  private readonly ngZone = inject(NgZone);
  readonly webglFailed = signal(false);

  private renderer: ThreeTypes.WebGLRenderer | null = null;
  private scene: ThreeTypes.Scene | null = null;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private destroyed = false;

  private pointerMoveListener: ((e: PointerEvent) => void) | null = null;
  private pointerLeaveListener: (() => void) | null = null;
  private visibilityListener: (() => void) | null = null;

  async ngAfterViewInit(): Promise<void> {
    const host = this.canvasHost?.nativeElement;
    if (!host) return;

    this.ngZone.runOutsideAngular(() => {
      void this.initScene(host);
    });
  }

  private async initScene(host: HTMLDivElement): Promise<void> {
    try {
      const THREE = await import('three');
      if (this.destroyed) return;

      const width = host.clientWidth || 420;
      const height = host.clientHeight || 420;

      const scene = new THREE.Scene();
      this.scene = scene;

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
      camera.position.set(0, 0.2, 6.4);

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      host.appendChild(renderer.domElement);
      this.renderer = renderer;

      // Root group for subtle mouse parallax
      const root = new THREE.Group();
      scene.add(root);

      // Lighting rig
      scene.add(new THREE.AmbientLight(0x94a3b8, 0.65));

      const keyLight = new THREE.DirectionalLight(0x22d3ee, 2.4);
      keyLight.position.set(4, 3.5, 5);
      scene.add(keyLight);

      const rimLight = new THREE.PointLight(0x6366f1, 22, 16, 1.5);
      rimLight.position.set(-4, -2.5, -2);
      scene.add(rimLight);

      const topLight = new THREE.DirectionalLight(0xe0f2fe, 1.4);
      topLight.position.set(0, 6, 2);
      scene.add(topLight);

      // 1) Faceted obsidian crystal core
      const coreGroup = new THREE.Group();
      root.add(coreGroup);

      const coreGeo = new THREE.IcosahedronGeometry(1.06, 0);
      const coreMat = new THREE.MeshPhysicalMaterial({
        color: 0x0b152a,
        metalness: 0.35,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
        emissive: 0x082f49,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.9,
        flatShading: true,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreGroup.add(coreMesh);

      const coreEdgesGeo = new THREE.EdgesGeometry(coreGeo);
      const coreEdgesMat = new THREE.LineBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.85,
      });
      coreGroup.add(new THREE.LineSegments(coreEdgesGeo, coreEdgesMat));

      // 2) Inner glowing crystal nucleus
      const nucleusGeo = new THREE.OctahedronGeometry(0.42, 0);
      const nucleusMat = new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.28,
      });
      const nucleusGroup = new THREE.Group();
      nucleusGroup.add(new THREE.Mesh(nucleusGeo, nucleusMat));
      nucleusGroup.add(
        new THREE.LineSegments(
          new THREE.EdgesGeometry(nucleusGeo),
          new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.9 }),
        ),
      );
      root.add(nucleusGroup);

      // 3) Outer gyroscopic time ring (cyan) + 12 clock ticks
      const outerRingGroup = new THREE.Group();
      outerRingGroup.rotation.x = Math.PI * 0.38;
      outerRingGroup.rotation.y = Math.PI * 0.14;
      root.add(outerRingGroup);

      const outerRingGeo = new THREE.TorusGeometry(2.08, 0.013, 16, 128);
      const outerRingMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.9,
        metalness: 0.6,
        roughness: 0.2,
        transparent: true,
        opacity: 0.82,
      });
      outerRingGroup.add(new THREE.Mesh(outerRingGeo, outerRingMat));

      const tickGeo = new THREE.SphereGeometry(0.032, 10, 10);
      const tickMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const tick = new THREE.Mesh(tickGeo, tickMat);
        tick.position.set(Math.cos(angle) * 2.08, Math.sin(angle) * 2.08, 0);
        if (i % 3 === 0) {
          tick.scale.setScalar(1.45);
        }
        outerRingGroup.add(tick);
      }

      // 4) Middle gyroscopic ring (indigo)
      const midRingGroup = new THREE.Group();
      midRingGroup.rotation.x = -Math.PI * 0.32;
      midRingGroup.rotation.z = Math.PI * 0.26;
      root.add(midRingGroup);

      const midRingGeo = new THREE.TorusGeometry(1.72, 0.011, 16, 128);
      const midRingMat = new THREE.MeshStandardMaterial({
        color: 0x6366f1,
        emissive: 0x4f46e5,
        emissiveIntensity: 0.85,
        metalness: 0.5,
        roughness: 0.25,
        transparent: true,
        opacity: 0.72,
      });
      midRingGroup.add(new THREE.Mesh(midRingGeo, midRingMat));

      // 5) Inner orbital ring (sky blue) with glowing beacon
      const innerRingGroup = new THREE.Group();
      innerRingGroup.rotation.x = Math.PI * 0.12;
      innerRingGroup.rotation.y = -Math.PI * 0.35;
      root.add(innerRingGroup);

      const innerRingGeo = new THREE.TorusGeometry(1.42, 0.009, 14, 96);
      const innerRingMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.55,
      });
      innerRingGroup.add(new THREE.Mesh(innerRingGeo, innerRingMat));

      const beaconGeo = new THREE.SphereGeometry(0.06, 14, 14);
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.set(1.42, 0, 0);
      const beaconLight = new THREE.PointLight(0x22d3ee, 8, 4, 2);
      beacon.add(beaconLight);
      innerRingGroup.add(beacon);

      // 6) Floating micro-particles shell
      const particleCount = 110;
      const positions = new Float32Array(particleCount * 3);
      const colors = new Float32Array(particleCount * 3);
      const cyanColor = new THREE.Color(0x22d3ee);
      const indigoColor = new THREE.Color(0x818cf8);

      for (let i = 0; i < particleCount; i++) {
        const radius = 2.3 + Math.random() * 1.15;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = radius * Math.cos(phi);

        const c = i % 3 === 0 ? indigoColor : cyanColor;
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }

      const particlesGeo = new THREE.BufferGeometry();
      particlesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      particlesGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const particlesMat = new THREE.PointsMaterial({
        size: 0.032,
        vertexColors: true,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      });
      const particles = new THREE.Points(particlesGeo, particlesMat);
      root.add(particles);

      // Pointer parallax targets
      let targetRotX = 0;
      let targetRotY = 0;

      this.pointerMoveListener = (e: PointerEvent) => {
        const rect = host.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        targetRotY = nx * 0.45;
        targetRotX = ny * 0.35;
      };
      this.pointerLeaveListener = () => {
        targetRotX = 0;
        targetRotY = 0;
      };
      host.addEventListener('pointermove', this.pointerMoveListener, { passive: true });
      host.addEventListener('pointerleave', this.pointerLeaveListener, { passive: true });

      // Resize handling
      this.resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry || !this.renderer) return;
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        this.renderer.setSize(w, h, false);
      });
      this.resizeObserver.observe(host);

      // Reduced motion preference
      const prefersReduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      renderer.render(scene, camera);
      if (prefersReduced) return;

      let paused = document.hidden;
      this.visibilityListener = () => {
        paused = document.hidden;
      };
      document.addEventListener('visibilitychange', this.visibilityListener);

      const clock = new THREE.Clock();
      const animate = () => {
        if (this.destroyed) return;
        this.rafId = requestAnimationFrame(animate);
        if (paused) return;

        const elapsed = clock.getElapsedTime();

        coreGroup.rotation.y += 0.0028;
        coreGroup.rotation.x += 0.0011;
        coreGroup.position.y = Math.sin(elapsed * 0.9) * 0.08;

        nucleusGroup.rotation.y -= 0.006;
        nucleusGroup.rotation.z += 0.003;
        nucleusGroup.position.y = coreGroup.position.y;

        outerRingGroup.rotation.z += 0.0022;
        midRingGroup.rotation.y += 0.0031;
        midRingGroup.rotation.x -= 0.001;
        innerRingGroup.rotation.z -= 0.0046;
        particles.rotation.y += 0.0007;

        root.rotation.x += (targetRotX - root.rotation.x) * 0.04;
        root.rotation.y += (targetRotY - root.rotation.y) * 0.04;

        renderer.render(scene, camera);
      };
      animate();
    } catch {
      this.ngZone.run(() => {
        this.webglFailed.set(true);
      });
    }
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    const host = this.canvasHost?.nativeElement;
    if (host) {
      if (this.pointerMoveListener) {
        host.removeEventListener('pointermove', this.pointerMoveListener);
      }
      if (this.pointerLeaveListener) {
        host.removeEventListener('pointerleave', this.pointerLeaveListener);
      }
    }
    if (this.visibilityListener) {
      document.removeEventListener('visibilitychange', this.visibilityListener);
    }
    if (this.scene) {
      this.scene.traverse((obj) => {
        const mesh = obj as ThreeTypes.Mesh;
        if (mesh.geometry) {
          mesh.geometry.dispose();
        }
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else if (mat) {
          mat.dispose();
        }
      });
      this.scene = null;
    }
    if (this.renderer) {
      this.renderer.domElement.remove();
      this.renderer.dispose();
      this.renderer = null;
    }
  }
}
