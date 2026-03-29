/**
 * physics.js
 * Physics helpers for The Apex Residence VR
 *
 * Uses aframe-physics-system (ammo.js driver) when available,
 * with a lightweight fallback for environments without it.
 *
 * Load AFTER aframe.min.js and BEFORE index.html scene init.
 * CDN: https://cdn.jsdelivr.net/npm/aframe-physics-system@4.0.1/dist/aframe-physics-system.min.js
 */

(function () {
  'use strict';

  /* ──────────────────────────────────────────────────────────────────────────
     UTILITY: check if the physics system is loaded
  ────────────────────────────────────────────────────────────────────────── */
  function physicsAvailable() {
    return typeof CANNON !== 'undefined' || typeof Ammo !== 'undefined';
  }

  /* ──────────────────────────────────────────────────────────────────────────
     1. GRAVITY-LOCKED PLAYER CONTROLLER
     Keeps the player at ground height unless on a staircase/ramp entity.
     Attach to the #rig entity.
  ────────────────────────────────────────────────────────────────────────── */
  AFRAME.registerComponent('gravity-lock', {
    schema: {
      groundY:     { type: 'number', default: 1.6 },   // eye height
      stairHeight: { type: 'number', default: 0.4 },   // max step-up
      smooth:      { type: 'number', default: 0.15 },  // lerp factor
    },

    init() {
      this.targetY  = this.data.groundY;
      this.velocity = 0;

      // Collect floor zones (different heights per level)
      this.floorZones = [
        // [xMin, xMax, zMin, zMax, floorY (eye height)]
        // Ground floor (y=0 slab → eye = 1.6)
        { x0: -18, x1: 18,  z0: -23, z1: -2.5, y: 1.6 },   // main block
        { x0: -32, x1: -18, z0: -20, z1: -12,  y: 1.6 },   // wellness wing
        { x0: -19, x1:  -6, z0: -12, z1: -2,   y: 1.6 },   // garage 1
        { x0: 19,  x1:  41, z0: -26, z1: -10,  y: 1.6 },   // garage 2
        // Upper floor (y=4.7 slab → eye = 4.7+1.6 = 6.3)
        { x0: -18, x1: 18,  z0: -23, z1: -2.5, y: 6.3, minElev: 4.5 },
        // Roof level (y=9.35 → eye = 9.35+1.6 = 10.95)
        { x0:  -8, x1:  8,  z0: -17, z1: -5,   y: 10.95, minElev: 9.0 },
        // Outdoors / pool / driveway (ground level)
        { x0: -50, x1: 60,  z0: -45, z1: 50,   y: 1.6 },
      ];
    },

    tick() {
      const pos = this.el.getAttribute('position');
      if (!pos) return;

      let bestY = this.data.groundY;
      for (const z of this.floorZones) {
        if (z.minElev && pos.y < z.minElev) continue; // not on this level yet
        if (pos.x >= z.x0 && pos.x <= z.x1 &&
            pos.z >= z.z0 && pos.z <= z.z1) {
          bestY = z.y;
          break;
        }
      }

      this.targetY += (bestY - this.targetY) * this.data.smooth;
      // Only snap if we're more than a stair-height off
      if (Math.abs(pos.y - this.targetY) > this.data.stairHeight * 2) {
        this.el.object3D.position.y = this.targetY;
      } else {
        this.el.object3D.position.y +=
          (this.targetY - this.el.object3D.position.y) * this.data.smooth;
      }
    },
  });


  /* ──────────────────────────────────────────────────────────────────────────
     2. COLLISION BOUNDARY COMPONENT
     Simple axis-aligned bounding box (AABB) that pushes the player out.
     Lighter than full physics — ideal for walls.
     Add to any wall/garage entity:
       <a-box aabb-collider ...>
  ────────────────────────────────────────────────────────────────────────── */
  AFRAME.registerComponent('aabb-collider', {
    schema: {
      playerRig: { type: 'selector', default: '#rig' },
      margin:    { type: 'number', default: 0.6 },   // half player width
    },

    init() {
      this.box    = new THREE.Box3();
      this.center = new THREE.Vector3();
      this.size   = new THREE.Vector3();
    },

    tick() {
      const rig = this.data.playerRig;
      if (!rig) return;
      const mesh = this.el.getObject3D('mesh');
      if (!mesh) return;

      mesh.geometry.computeBoundingBox();
      this.box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
      this.box.getCenter(this.center);
      this.box.getSize(this.size);

      // Expand by margin
      const expanded = this.box.clone().expandByScalar(this.data.margin);
      const pPos = rig.object3D.position;

      if (expanded.containsPoint(pPos)) {
        // Find closest face and push out
        const dx1 = pPos.x - this.box.min.x;
        const dx2 = this.box.max.x - pPos.x;
        const dz1 = pPos.z - this.box.min.z;
        const dz2 = this.box.max.z - pPos.z;
        const min  = Math.min(dx1, dx2, dz1, dz2);
        if (min === dx1) pPos.x = this.box.min.x - this.data.margin;
        else if (min === dx2) pPos.x = this.box.max.x + this.data.margin;
        else if (min === dz1) pPos.z = this.box.min.z - this.data.margin;
        else pPos.z = this.box.max.z + this.data.margin;
      }
    },
  });


  /* ──────────────────────────────────────────────────────────────────────────
     3. POOL WATER PHYSICS (ripple on proximity)
     Animate the water surface wave amplitude based on player distance.
     Attach to the water-shader plane.
  ────────────────────────────────────────────────────────────────────────── */
  AFRAME.registerComponent('pool-physics', {
    schema: {
      playerRig:   { type: 'selector', default: '#rig' },
      maxWave:     { type: 'number', default: 0.12 },
      calmWave:    { type: 'number', default: 0.04 },
      activRadius: { type: 'number', default: 6 },
    },

    tick() {
      const rig = this.data.playerRig;
      if (!rig) return;
      const pPos = rig.getAttribute('position');
      const ePos = this.el.getAttribute('position');
      if (!pPos || !ePos) return;
      const dx   = pPos.x - ePos.x, dz = pPos.z - ePos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const t    = Math.max(0, 1 - dist / this.data.activRadius);
      const wave = this.data.calmWave + t * (this.data.maxWave - this.data.calmWave);
      this.el.setAttribute('water-shader', 'waveScale', wave.toFixed(4));
    },
  });


  /* ──────────────────────────────────────────────────────────────────────────
     4. ELEVATOR / STAIR TRIGGER
     When the player steps on a trigger pad, teleport them to a target position.
     <a-cylinder elevator-trigger="target: 0 6.3 -12; label: UPPER FLOOR" class="interactive">
  ────────────────────────────────────────────────────────────────────────── */
  AFRAME.registerComponent('elevator-trigger', {
    schema: {
      target:   { type: 'vec3', default: { x: 0, y: 1.6, z: -12 } },
      label:    { type: 'string', default: 'TELEPORT' },
      radius:   { type: 'number', default: 1.5 },
      cooldown: { type: 'number', default: 2000 },
    },

    init() {
      this.lastUsed = 0;
      this.rig = document.getElementById('rig');

      // Visual label
      const lEl = document.createElement('a-text');
      lEl.setAttribute('value', this.data.label);
      lEl.setAttribute('color', '#e8d5a3');
      lEl.setAttribute('align', 'center');
      lEl.setAttribute('position', '0 0.5 0');
      lEl.setAttribute('width', 3);
      this.el.appendChild(lEl);
    },

    tick(t) {
      if (!this.rig || t - this.lastUsed < this.data.cooldown) return;
      const pPos = this.rig.getAttribute('position');
      const ePos = this.el.getAttribute('position');
      if (!pPos || !ePos) return;
      const dx   = pPos.x - ePos.x, dz = pPos.z - ePos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < this.data.radius) {
        this.lastUsed = t;
        const tgt = this.data.target;
        this.rig.setAttribute('position', { x: tgt.x, y: tgt.y, z: tgt.z });
        console.log(`[Elevator] Transported to ${this.data.label}`);
      }
    },
  });


  /* ──────────────────────────────────────────────────────────────────────────
     5. VEHICLE DOOR ANIMATION
     Opens a car door when the player is close and looking at it.
     Attach to a door entity child of a car entity.
     <a-box car-door="openAngle: -70">
  ────────────────────────────────────────────────────────────────────────── */
  AFRAME.registerComponent('car-door', {
    schema: {
      openAngle:  { type: 'number', default: -65 },
      speed:      { type: 'number', default: 80 },
      triggerDist:{ type: 'number', default: 3 },
    },

    init() {
      this.isOpen   = false;
      this.curAngle = 0;
      this.rig      = document.getElementById('rig');
      this.el.addEventListener('click', () => { this.isOpen = !this.isOpen; });
    },

    tick(t, dt) {
      const target = this.isOpen ? this.data.openAngle : 0;
      const diff   = target - this.curAngle;
      if (Math.abs(diff) < 0.5) return;
      this.curAngle += Math.sign(diff) * Math.min(Math.abs(diff), (dt / 1000) * this.data.speed);
      const rot = this.el.getAttribute('rotation') || { x: 0, y: 0, z: 0 };
      rot.y = this.curAngle;
      this.el.setAttribute('rotation', rot);
    },
  });


  /* ──────────────────────────────────────────────────────────────────────────
     6. PERFORMANCE STATS (lightweight — no external dep)
     Displays FPS in top-right corner for optimization checking.
     Add <a-entity perf-stats> anywhere in the scene.
  ────────────────────────────────────────────────────────────────────────── */
  AFRAME.registerComponent('perf-stats', {
    init() {
      this.frames = 0;
      this.last   = performance.now();
      this.div    = document.createElement('div');
      Object.assign(this.div.style, {
        position: 'fixed', bottom: '16px', right: '20px',
        color: '#6cc0ff', fontFamily: 'monospace', fontSize: '11px',
        zIndex: '200', pointerEvents: 'none',
        background: 'rgba(0,0,0,0.4)', padding: '4px 10px', borderRadius: '4px',
        letterSpacing: '1px',
      });
      document.body.appendChild(this.div);
    },

    tick() {
      this.frames++;
      const now = performance.now();
      if (now - this.last >= 1000) {
        this.div.textContent = `${this.frames} FPS`;
        this.frames = 0;
        this.last   = now;
      }
    },

    remove() { this.div.remove(); },
  });


  console.log('[Apex Residence] physics.js loaded — 6 physics/utility components registered.');
})();
