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
      <!-- Ambient obsidian halo glow behind holographic calendar -->
      <div
        class="pointer-events-none absolute inset-0"
        style="
          background:
            radial-gradient(circle at 48% 50%, rgba(34, 211, 238, 0.22) 0%, rgba(99, 102, 241, 0.13) 36%, transparent 70%);
          animation: af-pulse-soft 6s ease-in-out infinite;
        "
      ></div>

      @if (webglFailed()) {
        <!-- Holographic Calendar + Analog Clock SVG Fallback if WebGL is unavailable -->
        <div class="relative flex h-64 w-72 items-center justify-center sm:h-72 sm:w-80">
          <svg viewBox="0 0 280 260" class="h-full w-full" fill="none">
            <defs>
              <linearGradient id="af-cal-header" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#0ea5e9" />
                <stop offset="100%" stop-color="#22d3ee" />
              </linearGradient>
              <linearGradient id="af-cal-ring" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.85" />
                <stop offset="100%" stop-color="#6366f1" stop-opacity="0.25" />
              </linearGradient>
            </defs>

            <!-- Subtle tilted orbit ring -->
            <ellipse
              cx="140"
              cy="136"
              rx="126"
              ry="42"
              transform="rotate(-12 140 136)"
              stroke="url(#af-cal-ring)"
              stroke-width="1.2"
              stroke-dasharray="5 5"
            />

            <!-- Calendar tablet body -->
            <rect
              x="56"
              y="62"
              width="148"
              height="148"
              rx="16"
              fill="#091326"
              fill-opacity="0.92"
              stroke="#22d3ee"
              stroke-opacity="0.8"
              stroke-width="1.6"
            />

            <!-- Top cyan header -->
            <path
              d="M56 78a16 16 0 0116-16h116a16 16 0 0116 16v18H56V78z"
              fill="url(#af-cal-header)"
              fill-opacity="0.85"
            />

            <!-- Binding rings -->
            <rect x="88" y="46" width="12" height="28" rx="6" fill="#0d1b33" stroke="#67e8f9" stroke-width="2" />
            <rect x="160" y="46" width="12" height="28" rx="6" fill="#0d1b33" stroke="#67e8f9" stroke-width="2" />

            <!-- 4x3 day slot grid -->
            <rect x="72" y="110" width="24" height="22" rx="4" fill="#11203a" stroke="#22d3ee" stroke-opacity="0.35" />
            <rect x="102" y="110" width="24" height="22" rx="4" fill="#22d3ee" fill-opacity="0.78" />
            <rect x="132" y="110" width="24" height="22" rx="4" fill="#11203a" stroke="#22d3ee" stroke-opacity="0.35" />
            <rect x="162" y="110" width="24" height="22" rx="4" fill="#11203a" stroke="#22d3ee" stroke-opacity="0.35" />

            <rect x="72" y="139" width="24" height="22" rx="4" fill="#22d3ee" fill-opacity="0.65" />
            <rect x="102" y="139" width="24" height="22" rx="4" fill="#11203a" stroke="#22d3ee" stroke-opacity="0.35" />
            <!-- Active booked slot with checkmark -->
            <rect x="132" y="139" width="24" height="22" rx="4" fill="#34d399" stroke="#a7f3d0" stroke-width="1" />
            <path d="M139 150l3.5 3.5 6.5-7" stroke="#041017" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            <rect x="162" y="139" width="24" height="22" rx="4" fill="#6366f1" fill-opacity="0.78" />

            <rect x="72" y="168" width="24" height="22" rx="4" fill="#11203a" stroke="#22d3ee" stroke-opacity="0.35" />
            <rect x="102" y="168" width="24" height="22" rx="4" fill="#22d3ee" fill-opacity="0.65" />
            <rect x="132" y="168" width="24" height="22" rx="4" fill="#6366f1" fill-opacity="0.75" />
            <rect x="162" y="168" width="24" height="22" rx="4" fill="#11203a" stroke="#22d3ee" stroke-opacity="0.35" />

            <!-- Floating holographic clock -->
            <circle cx="212" cy="84" r="32" fill="#091326" stroke="#22d3ee" stroke-width="2.2" />
            <circle cx="212" cy="84" r="24" stroke="#67e8f9" stroke-opacity="0.25" stroke-width="1" stroke-dasharray="2 5" />
            <path d="M212 84V66M212 84l11 7" stroke="#22d3ee" stroke-width="2.4" stroke-linecap="round" />
            <circle cx="212" cy="84" r="3" fill="#e0f2fe" />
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

      // Lighting rig tailored for dark obsidian glass + neon cyan/indigo accents
      scene.add(new THREE.AmbientLight(0x94a3b8, 0.72));

      const keyLight = new THREE.DirectionalLight(0x22d3ee, 2.3);
      keyLight.position.set(4.5, 4, 6);
      scene.add(keyLight);

      const rimLight = new THREE.PointLight(0x6366f1, 24, 18, 1.4);
      rimLight.position.set(-4.5, -2.5, -3);
      scene.add(rimLight);

      const topLight = new THREE.DirectionalLight(0xe0f2fe, 1.6);
      topLight.position.set(0, 6, 3);
      scene.add(topLight);

      // ============================================================
      // 1) Double-sided 3D Holographic Calendar Tablet (rotates 360°)
      // ============================================================
      const calendarGroup = new THREE.Group();
      calendarGroup.position.set(0, -0.05, 0);
      calendarGroup.rotation.x = 0.08;
      root.add(calendarGroup);

      // Main extruded beveled obsidian-glass body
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
        color: 0x091326,
        metalness: 0.3,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
        emissive: 0x082f49,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.9,
      });
      calendarGroup.add(new THREE.Mesh(bodyGeo, bodyMat));

      const bodyEdges = new THREE.EdgesGeometry(bodyGeo, 24);
      calendarGroup.add(
        new THREE.LineSegments(
          bodyEdges,
          new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.78 }),
        ),
      );

      // Top electric cyan header bar
      const headerShape = this.createRoundedRectShape(THREE, 2.44, 0.46, 0.12);
      const headerGeo = new THREE.ExtrudeGeometry(headerShape, {
        depth: 0.18,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.015,
        bevelSegments: 2,
      });
      headerGeo.translate(0, 0, -0.09);

      const headerMat = new THREE.MeshPhysicalMaterial({
        color: 0x0ea5e9,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.7,
        metalness: 0.25,
        roughness: 0.18,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.85,
      });
      const headerMesh = new THREE.Mesh(headerGeo, headerMat);
      headerMesh.position.set(0, 1.02, 0);
      calendarGroup.add(headerMesh);

      // Subtle header indicator bars on both front & back faces
      const headerBarGeo = new THREE.BoxGeometry(0.95, 0.075, 0.024);
      const headerBarMat = new THREE.MeshBasicMaterial({ color: 0xa5f3fc });
      for (const zSide of [0.115, -0.115]) {
        const bar = new THREE.Mesh(headerBarGeo, headerBarMat);
        bar.position.set(-0.42, 1.02, zSide);
        calendarGroup.add(bar);

        const pill = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.075, 0.024),
          new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
        );
        pill.position.set(0.72, 1.02, zSide);
        calendarGroup.add(pill);
      }

      // Two sculpted 3D binding rings on top
      const ringGeo = new THREE.TorusGeometry(0.22, 0.048, 16, 40);
      const ringMat = new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x22d3ee,
        emissiveIntensity: 0.5,
        metalness: 0.75,
        roughness: 0.18,
      });
      for (const xPos of [-0.68, 0.68]) {
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(xPos, 1.32, 0);
        ring.rotation.y = Math.PI / 2;
        calendarGroup.add(ring);
      }

      // 4x3 Grid of 3D day-slot tiles (protruding equally on front & back)
      const cols = [-0.78, -0.26, 0.26, 0.78];
      const rows = [0.42, -0.14, -0.7];
      const cyanBooked = new Set([1, 4, 9]);
      const indigoBooked = new Set([7, 10]);
      const heroIndex = 6; // Row 2, Col 3: confirmed active reservation

      const stdTileGeo = new THREE.BoxGeometry(0.4, 0.36, 0.23);
      const heroTileGeo = new THREE.BoxGeometry(0.42, 0.38, 0.32);

      const availMat = new THREE.MeshStandardMaterial({
        color: 0x11203a,
        metalness: 0.35,
        roughness: 0.35,
        transparent: true,
        opacity: 0.92,
      });
      const cyanMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 0.85,
        metalness: 0.25,
        roughness: 0.2,
        transparent: true,
        opacity: 0.9,
      });
      const indigoMat = new THREE.MeshStandardMaterial({
        color: 0x6366f1,
        emissive: 0x4f46e5,
        emissiveIntensity: 0.85,
        metalness: 0.25,
        roughness: 0.22,
        transparent: true,
        opacity: 0.9,
      });
      const heroMat = new THREE.MeshPhysicalMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.85,
        metalness: 0.2,
        roughness: 0.14,
        clearcoat: 1.0,
      });

      const availEdgesGeo = new THREE.EdgesGeometry(stdTileGeo);
      const availEdgesMat = new THREE.LineBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.35,
      });
      const heroEdgesGeo = new THREE.EdgesGeometry(heroTileGeo);
      const heroEdgesMat = new THREE.LineBasicMaterial({
        color: 0xa7f3d0,
        transparent: true,
        opacity: 0.9,
      });

      const checkMat = new THREE.MeshBasicMaterial({ color: 0x041017 });
      const shortLegGeo = new THREE.BoxGeometry(0.11, 0.04, 0.02);
      const longLegGeo = new THREE.BoxGeometry(0.21, 0.04, 0.02);

      let index = 0;
      for (const y of rows) {
        for (const x of cols) {
          if (index === heroIndex) {
            const tile = new THREE.Mesh(heroTileGeo, heroMat);
            tile.position.set(x, y, 0);
            tile.add(new THREE.LineSegments(heroEdgesGeo, heroEdgesMat));

            // 3D checkmark mounted on both front & back faces of the active tile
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
          } else if (cyanBooked.has(index)) {
            const tile = new THREE.Mesh(stdTileGeo, cyanMat);
            tile.position.set(x, y, 0);
            calendarGroup.add(tile);
          } else if (indigoBooked.has(index)) {
            const tile = new THREE.Mesh(stdTileGeo, indigoMat);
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

      // ============================================================
      // 2) Floating 3D Holographic Analog Clock (stays readable)
      // ============================================================
      const clockGroup = new THREE.Group();
      clockGroup.position.set(1.52, 0.88, 0.55);
      clockGroup.rotation.y = -0.25;
      root.add(clockGroup);

      const clockRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.54, 0.032, 16, 64),
        new THREE.MeshStandardMaterial({
          color: 0x22d3ee,
          emissive: 0x06b6d4,
          emissiveIntensity: 0.9,
          metalness: 0.65,
          roughness: 0.18,
        }),
      );
      clockGroup.add(clockRing);

      const dialGeo = new THREE.CylinderGeometry(0.51, 0.51, 0.06, 40);
      dialGeo.rotateX(Math.PI / 2);
      const dialMat = new THREE.MeshPhysicalMaterial({
        color: 0x091326,
        metalness: 0.25,
        roughness: 0.16,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.9,
      });
      clockGroup.add(new THREE.Mesh(dialGeo, dialMat));

      // 12 radial hour ticks on front face
      const cardinalTickGeo = new THREE.BoxGeometry(0.035, 0.085, 0.02);
      const minorTickGeo = new THREE.BoxGeometry(0.022, 0.055, 0.02);
      const cardinalTickMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
      const minorTickMat = new THREE.MeshBasicMaterial({ color: 0x475569 });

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

      // Animated clock hands
      const minuteHandPivot = new THREE.Group();
      minuteHandPivot.position.set(0, 0, 0.055);
      const minuteHand = new THREE.Mesh(
        new THREE.BoxGeometry(0.032, 0.34, 0.018),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
      );
      minuteHand.position.set(0, 0.135, 0);
      minuteHandPivot.add(minuteHand);
      clockGroup.add(minuteHandPivot);

      const hourHandPivot = new THREE.Group();
      hourHandPivot.position.set(0, 0, 0.068);
      const hourHand = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.22, 0.02),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
      );
      hourHand.position.set(0, 0.085, 0);
      hourHandPivot.add(hourHand);
      clockGroup.add(hourHandPivot);

      const hub = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 14, 14),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9 }),
      );
      hub.position.set(0, 0, 0.075);
      clockGroup.add(hub);

      // ============================================================
      // 3) Floating 3D Appointment Ribbon Card
      // ============================================================
      const cardGroup = new THREE.Group();
      cardGroup.position.set(-1.52, -0.52, 0.52);
      cardGroup.rotation.y = 0.24;
      root.add(cardGroup);

      const cardGeo = new THREE.BoxGeometry(1.12, 0.44, 0.06);
      const cardMat = new THREE.MeshPhysicalMaterial({
        color: 0x0b162c,
        metalness: 0.28,
        roughness: 0.16,
        clearcoat: 0.9,
        transparent: true,
        opacity: 0.88,
      });
      cardGroup.add(new THREE.Mesh(cardGeo, cardMat));
      cardGroup.add(
        new THREE.LineSegments(
          new THREE.EdgesGeometry(cardGeo),
          new THREE.LineBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.72 }),
        ),
      );

      // Emerald live dot + two glowing schedule bars
      const statusDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 14, 14),
        new THREE.MeshBasicMaterial({ color: 0x34d399 }),
      );
      statusDot.position.set(-0.38, 0, 0.04);
      cardGroup.add(statusDot);

      const line1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.055, 0.018),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9 }),
      );
      line1.position.set(0.08, 0.068, 0.038);
      cardGroup.add(line1);

      const line2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.045, 0.018),
        new THREE.MeshBasicMaterial({ color: 0x818cf8 }),
      );
      line2.position.set(-0.01, -0.068, 0.038);
      cardGroup.add(line2);

      // ============================================================
      // 4) Thin tilted orbital ring & sparse depth particles
      // ============================================================
      const orbitRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.38, 0.008, 12, 128),
        new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.45,
        }),
      );
      orbitRing.rotation.x = Math.PI * 0.42;
      orbitRing.rotation.y = Math.PI * 0.1;
      root.add(orbitRing);

      const particleCount = 75;
      const positions = new Float32Array(particleCount * 3);
      const colors = new Float32Array(particleCount * 3);
      const cyanColor = new THREE.Color(0x22d3ee);
      const indigoColor = new THREE.Color(0x818cf8);

      for (let i = 0; i < particleCount; i++) {
        const radius = 2.55 + Math.random() * 1.1;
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
      const particles = new THREE.Points(
        particlesGeo,
        new THREE.PointsMaterial({
          size: 0.032,
          vertexColors: true,
          transparent: true,
          opacity: 0.55,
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
        targetRotY = nx * 0.42;
        targetRotX = ny * 0.28;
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

      // Set readable initial hand positions before first render
      minuteHandPivot.rotation.z = -0.35;
      hourHandPivot.rotation.z = -0.8;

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

        // Slow continuous 360° calendar showcase spin + gentle float
        calendarGroup.rotation.y += 0.0042;
        calendarGroup.position.y = -0.05 + Math.sin(elapsed * 0.9) * 0.08;
        calendarGroup.rotation.x = 0.08 + Math.sin(elapsed * 0.5) * 0.04;

        // Floating clock with live sweeping hands
        clockGroup.position.y = 0.88 + Math.sin(elapsed * 1.15 + 1.0) * 0.09;
        minuteHandPivot.rotation.z = -elapsed * 0.55;
        hourHandPivot.rotation.z = -elapsed * 0.08 - 0.8;

        // Appointment ribbon card bobbing out of phase
        cardGroup.position.y = -0.52 + Math.sin(elapsed * 1.05 + 2.4) * 0.08;

        // Orbit ring & particles gentle motion
        orbitRing.rotation.z += 0.0018;
        particles.rotation.y += 0.0006;

        // Pointer parallax smoothing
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
