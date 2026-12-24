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
      @if (webglFailed()) {
        <!-- Ruby Red Calendar + Analog Clock SVG Fallback if WebGL is unavailable -->
        <div class="relative flex h-64 w-72 items-center justify-center sm:h-72 sm:w-80">
          <svg viewBox="0 0 280 260" class="h-full w-full" fill="none">
            <ellipse
              cx="140"
              cy="136"
              rx="126"
              ry="42"
              transform="rotate(-12 140 136)"
              stroke="#FFA3AE"
              stroke-width="1.3"
              stroke-dasharray="5 5"
            />

            <!-- Calendar tablet body -->
            <rect
              x="56"
              y="62"
              width="148"
              height="148"
              rx="14"
              fill="#FFFFFF"
              stroke="#E6DBDA"
              stroke-width="1.6"
            />

            <!-- Top crimson header -->
            <path
              d="M56 76a14 14 0 0114-14h120a14 14 0 0114 14v20H56V76z"
              fill="#5B0A14"
            />

            <!-- Binding rings -->
            <rect x="88" y="46" width="12" height="28" rx="6" fill="#FFE8EB" stroke="#8F0417" stroke-width="2" />
            <rect x="160" y="46" width="12" height="28" rx="6" fill="#FFE8EB" stroke="#8F0417" stroke-width="2" />

            <!-- 4x3 day slot grid -->
            <rect x="72" y="110" width="24" height="22" rx="4" fill="#F4EEED" stroke="#E6DBDA" />
            <rect x="102" y="110" width="24" height="22" rx="4" fill="#E11D3A" />
            <rect x="132" y="110" width="24" height="22" rx="4" fill="#F4EEED" stroke="#E6DBDA" />
            <rect x="162" y="110" width="24" height="22" rx="4" fill="#F4EEED" stroke="#E6DBDA" />

            <rect x="72" y="139" width="24" height="22" rx="4" fill="#FF4757" />
            <rect x="102" y="139" width="24" height="22" rx="4" fill="#F4EEED" stroke="#E6DBDA" />
            <rect x="132" y="139" width="24" height="22" rx="4" fill="#0F6B4B" />
            <path d="M139 150l3.5 3.5 6.5-7" stroke="#FFFFFF" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            <rect x="162" y="139" width="24" height="22" rx="4" fill="#8F0417" />

            <rect x="72" y="168" width="24" height="22" rx="4" fill="#F4EEED" stroke="#E6DBDA" />
            <rect x="102" y="168" width="24" height="22" rx="4" fill="#FFA3AE" />
            <rect x="132" y="168" width="24" height="22" rx="4" fill="#5B0A14" />
            <rect x="162" y="168" width="24" height="22" rx="4" fill="#F4EEED" stroke="#E6DBDA" />

            <!-- Floating clock -->
            <circle cx="212" cy="84" r="32" fill="#FFFFFF" stroke="#8F0417" stroke-width="2.2" />
            <circle cx="212" cy="84" r="24" stroke="#FFA3AE" stroke-width="1.1" stroke-dasharray="2 5" />
            <path d="M212 84V66M212 84l11 7" stroke="#E11D3A" stroke-width="2.4" stroke-linecap="round" />
            <circle cx="212" cy="84" r="3" fill="#5B0A14" />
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
  private intersectionObserver: IntersectionObserver | null = null;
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

  private createRoundedRectShape(
    THREE: typeof ThreeTypes,
    width: number,
    height: number,
    radius: number,
  ): ThreeTypes.Shape {
    const shape = new THREE.Shape();
    const x = -width / 2;
    const y = -height / 2;
    shape.moveTo(x + radius, y);
    shape.lineTo(x + width - radius, y);
    shape.quadraticCurveTo(x + width, y, x + width, y + radius);
    shape.lineTo(x + width, y + height - radius);
    shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    shape.lineTo(x + radius, y + height);
    shape.quadraticCurveTo(x, y + height, x, y + height - radius);
    shape.lineTo(x, y + radius);
    shape.quadraticCurveTo(x, y, x + radius, y);
    return shape;
  }

  private async initScene(host: HTMLDivElement): Promise<void> {
    try {
      const THREE = await import('three');
      if (this.destroyed) return;

      const width = host.clientWidth || 440;
      const height = host.clientHeight || 420;

      const scene = new THREE.Scene();
      this.scene = scene;

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
      camera.position.set(0, 0.2, 7.5);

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

      // Root group for smooth pointer parallax
      const root = new THREE.Group();
      root.position.y = 0.22;
      scene.add(root);

      // Warm studio lighting rig for Ruby Red palette on editorial light canvas
      scene.add(new THREE.AmbientLight(0xffffff, 1.05));

      const keyLight = new THREE.DirectionalLight(0xfff5f6, 1.9);
      keyLight.position.set(4.5, 4.5, 6);
      scene.add(keyLight);

      const rimLight = new THREE.PointLight(0xffa3ae, 10, 18, 1.4);
      rimLight.position.set(-4.5, -2.5, -3);
      scene.add(rimLight);

      const topLight = new THREE.DirectionalLight(0xffffff, 1.2);
      topLight.position.set(0, 6, 3);
      scene.add(topLight);

      // 1) Double-sided 3D Calendar Tablet (Ruby Red matte/satin)
      const calendarGroup = new THREE.Group();
      calendarGroup.position.set(0, -0.05, 0);
      calendarGroup.rotation.x = 0.08;
      root.add(calendarGroup);

      const bodyShape = this.createRoundedRectShape(THREE, 2.45, 2.55, 0.22);
      const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.035,
        bevelSegments: 3,
      });
      bodyGeo.translate(0, 0, -0.07);

      const bodyMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0.06,
        roughness: 0.34,
        clearcoat: 0.35,
        clearcoatRoughness: 0.28,
      });
      calendarGroup.add(new THREE.Mesh(bodyGeo, bodyMat));

      const bodyEdges = new THREE.EdgesGeometry(bodyGeo, 24);
      calendarGroup.add(
        new THREE.LineSegments(
          bodyEdges,
          new THREE.LineBasicMaterial({ color: 0xcebdbc, transparent: true, opacity: 0.9 }),
        ),
      );

      // Deep ruby top header bar (#5B0A14)
      const headerShape = this.createRoundedRectShape(THREE, 2.44, 0.46, 0.12);
      const headerGeo = new THREE.ExtrudeGeometry(headerShape, {
        depth: 0.18,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.015,
        bevelSegments: 2,
      });
      headerGeo.translate(0, 0, -0.09);

      const headerMat = new THREE.MeshStandardMaterial({
        color: 0x5b0a14,
        metalness: 0.12,
        roughness: 0.38,
      });
      const headerMesh = new THREE.Mesh(headerGeo, headerMat);
      headerMesh.position.set(0, 1.02, 0);
      calendarGroup.add(headerMesh);

      // Header indicator bars on both faces
      const headerBarGeo = new THREE.BoxGeometry(0.95, 0.075, 0.024);
      const headerBarMat = new THREE.MeshBasicMaterial({ color: 0xffe8eb });
      for (const zSide of [0.115, -0.115]) {
        const bar = new THREE.Mesh(headerBarGeo, headerBarMat);
        bar.position.set(-0.42, 1.02, zSide);
        calendarGroup.add(bar);

        const pill = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.075, 0.024),
          new THREE.MeshBasicMaterial({ color: 0xffa3ae }),
        );
        pill.position.set(0.72, 1.02, zSide);
        calendarGroup.add(pill);
      }

      // Two sculpted binding rings in crimson (#8F0417)
      const ringGeo = new THREE.TorusGeometry(0.22, 0.048, 16, 40);
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0x8f0417,
        metalness: 0.45,
        roughness: 0.28,
      });
      for (const xPos of [-0.68, 0.68]) {
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(xPos, 1.32, 0);
        ring.rotation.y = Math.PI / 2;
        calendarGroup.add(ring);
      }

      // 4x3 Grid of 3D day-slot tiles in Ruby Red ramp + emerald confirmed slot
      const cols = [-0.78, -0.26, 0.26, 0.78];
      const rows = [0.42, -0.14, -0.7];
      const primaryBooked = new Set([1, 4, 9]);
      const deepBooked = new Set([7, 10]);
      const heroIndex = 6;

      const stdTileGeo = new THREE.BoxGeometry(0.4, 0.36, 0.23);
      const heroTileGeo = new THREE.BoxGeometry(0.42, 0.38, 0.32);

      const availMat = new THREE.MeshStandardMaterial({
        color: 0xf4eeed,
        metalness: 0.04,
        roughness: 0.55,
      });
      const primaryMat = new THREE.MeshStandardMaterial({
        color: 0xe11d3a,
        metalness: 0.08,
        roughness: 0.35,
      });
      const deepMat = new THREE.MeshStandardMaterial({
        color: 0x8f0417,
        metalness: 0.1,
        roughness: 0.36,
      });
      const heroMat = new THREE.MeshPhysicalMaterial({
        color: 0x0f6b4b,
        metalness: 0.08,
        roughness: 0.28,
        clearcoat: 0.4,
      });

      const availEdgesGeo = new THREE.EdgesGeometry(stdTileGeo);
      const availEdgesMat = new THREE.LineBasicMaterial({
        color: 0xcebdbc,
        transparent: true,
        opacity: 0.8,
      });
      const heroEdgesGeo = new THREE.EdgesGeometry(heroTileGeo);
      const heroEdgesMat = new THREE.LineBasicMaterial({
        color: 0xb6dfd0,
        transparent: true,
        opacity: 0.9,
      });

      const checkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const shortLegGeo = new THREE.BoxGeometry(0.11, 0.04, 0.02);
      const longLegGeo = new THREE.BoxGeometry(0.21, 0.04, 0.02);

      let index = 0;
      for (const y of rows) {
        for (const x of cols) {
          if (index === heroIndex) {
            const tile = new THREE.Mesh(heroTileGeo, heroMat);
            tile.position.set(x, y, 0);
            tile.add(new THREE.LineSegments(heroEdgesGeo, heroEdgesMat));

            for (const dir of [1, -1]) {
              const checkGroup = new THREE.Group();
              checkGroup.position.set(0, 0, dir * 0.17);
              if (dir === -1) checkGroup.rotation.y = Math.PI;

              const shortLeg = new THREE.Mesh(shortLegGeo, checkMat);
              shortLeg.position.set(-0.065, -0.025, 0);
              shortLeg.rotation.z = -Math.PI / 4;
              checkGroup.add(shortLeg);

              const longLeg = new THREE.Mesh(longLegGeo, checkMat);
              longLeg.position.set(0.035, 0.012, 0);
              longLeg.rotation.z = Math.PI / 4;
              checkGroup.add(longLeg);

              tile.add(checkGroup);
            }

            calendarGroup.add(tile);
          } else if (primaryBooked.has(index)) {
            const tile = new THREE.Mesh(stdTileGeo, primaryMat);
            tile.position.set(x, y, 0);
            calendarGroup.add(tile);
          } else if (deepBooked.has(index)) {
            const tile = new THREE.Mesh(stdTileGeo, deepMat);
            tile.position.set(x, y, 0);
            calendarGroup.add(tile);
          } else {
            const tile = new THREE.Mesh(stdTileGeo, availMat);
            tile.position.set(x, y, 0);
            tile.add(new THREE.LineSegments(availEdgesGeo, availEdgesMat));
            calendarGroup.add(tile);
          }
          index++;
        }
      }

      // 2) Floating 3D Analog Clock
      const clockGroup = new THREE.Group();
      clockGroup.position.set(1.52, 0.88, 0.55);
      clockGroup.rotation.y = -0.25;
      root.add(clockGroup);

      const clockRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.54, 0.034, 16, 64),
        new THREE.MeshStandardMaterial({
          color: 0x8f0417,
          metalness: 0.4,
          roughness: 0.28,
        }),
      );
      clockGroup.add(clockRing);

      const dialGeo = new THREE.CylinderGeometry(0.51, 0.51, 0.06, 40);
      dialGeo.rotateX(Math.PI / 2);
      const dialMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0.04,
        roughness: 0.28,
        clearcoat: 0.35,
      });
      clockGroup.add(new THREE.Mesh(dialGeo, dialMat));

      const cardinalTickGeo = new THREE.BoxGeometry(0.035, 0.085, 0.02);
      const minorTickGeo = new THREE.BoxGeometry(0.022, 0.055, 0.02);
      const cardinalTickMat = new THREE.MeshBasicMaterial({ color: 0x5b0a14 });
      const minorTickMat = new THREE.MeshBasicMaterial({ color: 0xcebdbc });

      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        const isCardinal = i % 3 === 0;
        const tick = new THREE.Mesh(
          isCardinal ? cardinalTickGeo : minorTickGeo,
          isCardinal ? cardinalTickMat : minorTickMat,
        );
        tick.position.set(Math.sin(angle) * 0.41, Math.cos(angle) * 0.41, 0.038);
        tick.rotation.z = -angle;
        clockGroup.add(tick);
      }

      const minuteHandPivot = new THREE.Group();
      minuteHandPivot.position.set(0, 0, 0.055);
      const minuteHand = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.34, 0.018),
        new THREE.MeshBasicMaterial({ color: 0xe11d3a }),
      );
      minuteHand.position.set(0, 0.135, 0);
      minuteHandPivot.add(minuteHand);
      clockGroup.add(minuteHandPivot);

      const hourHandPivot = new THREE.Group();
      hourHandPivot.position.set(0, 0, 0.068);
      const hourHand = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.22, 0.02),
        new THREE.MeshBasicMaterial({ color: 0x5b0a14 }),
      );
      hourHand.position.set(0, 0.085, 0);
      hourHandPivot.add(hourHand);
      clockGroup.add(hourHandPivot);

      const hub = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 14, 14),
        new THREE.MeshBasicMaterial({ color: 0x8f0417 }),
      );
      hub.position.set(0, 0, 0.075);
      clockGroup.add(hub);

      // 3) Floating Appointment Ribbon Card
      const cardGroup = new THREE.Group();
      cardGroup.position.set(-1.52, -0.52, 0.52);
      cardGroup.rotation.y = 0.24;
      root.add(cardGroup);

      const cardGeo = new THREE.BoxGeometry(1.12, 0.44, 0.06);
      const cardMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0.05,
        roughness: 0.3,
        clearcoat: 0.3,
      });
      cardGroup.add(new THREE.Mesh(cardGeo, cardMat));
      cardGroup.add(
        new THREE.LineSegments(
          new THREE.EdgesGeometry(cardGeo),
          new THREE.LineBasicMaterial({ color: 0xffa3ae, transparent: true, opacity: 0.95 }),
        ),
      );

      const statusDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 14, 14),
        new THREE.MeshBasicMaterial({ color: 0x0f6b4b }),
      );
      statusDot.position.set(-0.38, 0, 0.04);
      cardGroup.add(statusDot);

      const line1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.055, 0.018),
        new THREE.MeshBasicMaterial({ color: 0x5b0a14 }),
      );
      line1.position.set(0.08, 0.068, 0.038);
      cardGroup.add(line1);

      const line2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.045, 0.018),
        new THREE.MeshBasicMaterial({ color: 0xe11d3a }),
      );
      line2.position.set(-0.01, -0.068, 0.038);
      cardGroup.add(line2);

      // 4) Thin tilted orbital ring & sparse Ruby Red depth accents
      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.38, 0.009, 12, 128),
        new THREE.MeshBasicMaterial({
          color: 0xffa3ae,
          transparent: true,
          opacity: 0.85,
        }),
      );
      orbitRing.rotation.x = Math.PI * 0.42;
      orbitRing.rotation.y = Math.PI * 0.1;
      root.add(orbitRing);

      const particleCount = 48;
      const positions = new Float32Array(particleCount * 3);
      const colors = new Float32Array(particleCount * 3);
      const crimsonColor = new THREE.Color(0x8f0417);
      const roseColor = new THREE.Color(0xff4757);

      for (let i = 0; i < particleCount; i++) {
        const radius = 2.55 + Math.random() * 1.0;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = radius * Math.cos(phi);

        const c = i % 2 === 0 ? crimsonColor : roseColor;
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }

      const particlesGeo = new THREE.BufferGeometry();
      particlesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      particlesGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const particles = new THREE.Points(
        particlesGeo,
        new THREE.PointsMaterial({
          size: 0.036,
          vertexColors: true,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        }),
      );
      root.add(particles);

      // Pointer parallax targets
      let targetRotX = 0;
      let targetRotY = 0;

      this.pointerMoveListener = (e: PointerEvent) => {
        const rect = host.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        targetRotY = nx * 0.36;
        targetRotX = ny * 0.22;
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
        this.renderer.render(scene, camera);
      });
      this.resizeObserver.observe(host);

      // Set readable initial hand positions before first render
      minuteHandPivot.rotation.z = -0.35;
      hourHandPivot.rotation.z = -0.8;

      const prefersReduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      renderer.render(scene, camera);
      if (prefersReduced) return;

      let tabHidden = document.hidden;
      let inViewport = true;
      const clock = new THREE.Clock();

      const stopLoop = () => {
        if (this.rafId !== null) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
      };

      const animate = () => {
        if (this.destroyed || tabHidden || !inViewport) {
          this.rafId = null;
          return;
        }
        this.rafId = requestAnimationFrame(animate);

        const elapsed = clock.getElapsedTime();

        calendarGroup.rotation.y += 0.0038;
        calendarGroup.position.y = -0.05 + Math.sin(elapsed * 0.85) * 0.07;
        calendarGroup.rotation.x = 0.08 + Math.sin(elapsed * 0.45) * 0.035;

        clockGroup.position.y = 0.88 + Math.sin(elapsed * 1.1 + 1.0) * 0.08;
        minuteHandPivot.rotation.z = -elapsed * 0.5;
        hourHandPivot.rotation.z = -elapsed * 0.07 - 0.8;

        cardGroup.position.y = -0.52 + Math.sin(elapsed * 1.0 + 2.4) * 0.07;

        orbitRing.rotation.z += 0.0016;
        particles.rotation.y += 0.0005;

        root.rotation.x += (targetRotX - root.rotation.x) * 0.04;
        root.rotation.y += (targetRotY - root.rotation.y) * 0.04;

        renderer.render(scene, camera);
      };

      const syncLoop = () => {
        if (this.destroyed) return;
        if (tabHidden || !inViewport) {
          stopLoop();
        } else if (this.rafId === null) {
          animate();
        }
      };

      this.visibilityListener = () => {
        tabHidden = document.hidden;
        syncLoop();
      };
      document.addEventListener('visibilitychange', this.visibilityListener);

      if (typeof IntersectionObserver !== 'undefined') {
        this.intersectionObserver = new IntersectionObserver(
          (entries) => {
            inViewport = entries.some((e) => e.isIntersecting);
            syncLoop();
          },
          { threshold: 0.02 },
        );
        this.intersectionObserver.observe(host);
      }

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
    if (this.intersectionObserver) {
      this.intersectionObserver.disconnect();
      this.intersectionObserver = null;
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
