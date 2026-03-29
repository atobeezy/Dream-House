/**
 * components.js
 * Custom A-Frame components for The Apex Residence VR
 * Covers: pool water shader, RGB lighting system, animated fire,
 *         proximity room labels, day/night cycle stub, security camera sweep
 */

/* ═══════════════════════════════════════════════════════════════════════════
   1. WATER SHADER COMPONENT
   Uses a GLSL fragment shader for animated, refractive-looking water.
   Attach to a flat plane over the pool:
   <a-plane water-shader width="25" height="10" ...>
═══════════════════════════════════════════════════════════════════════════ */
AFRAME.registerComponent('water-shader', {
  schema: {
    color:     { type: 'color',  default: '#00c8f0' },
    speed:     { type: 'number', default: 0.4 },
    waveScale: { type: 'number', default: 0.08 },
    opacity:   { type: 'number', default: 0.82 },
  },

  init() {
    const data = this.data;
    const vertShader = `
      varying vec2 vUv;
      varying vec3 vNormal;
      uniform float uTime;
      uniform float uWaveScale;

      void main() {
        vUv = uv;
        vNormal = normal;
        vec3 pos = position;
        // Two overlapping sine waves at different frequencies & angles
        pos.z += sin(pos.x * 1.2 + uTime * 1.8) * uWaveScale;
        pos.z += sin(pos.y * 0.9 - uTime * 1.2) * uWaveScale * 0.6;
        pos.z += sin((pos.x + pos.y) * 0.7 + uTime * 2.2) * uWaveScale * 0.4;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }`;

    const fragShader = `
      uniform float uTime;
      uniform vec3  uColor;
      uniform float uOpacity;
      varying vec2  vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i + vec2(0,0)), hash(i + vec2(1,0)), u.x),
                   mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
      }

      void main() {
        vec2 uv = vUv;
        // Animated noise layers for caustics
        float n1 = noise(uv * 6.0  + vec2(uTime * 0.3,  uTime * 0.2));
        float n2 = noise(uv * 12.0 - vec2(uTime * 0.5,  uTime * 0.1));
        float n3 = noise(uv * 3.0  + vec2(-uTime * 0.1, uTime * 0.4));
        float caustic = pow(n1 * 0.5 + n2 * 0.35 + n3 * 0.15, 1.6);
        // Specular highlight band
        float spec = pow(max(0.0, sin(uv.x * 3.14159 + uTime * 0.7)), 12.0) * 0.4;
        // Color mix: deep pool → bright highlight
        vec3 deepCol  = uColor * 0.55;
        vec3 brightCol = uColor * 1.4 + 0.25;
        vec3 col = mix(deepCol, brightCol, caustic) + spec;
        // Edge foam (lighter near edges)
        float edgeFoam = smoothstep(0.45, 0.5, abs(uv.x - 0.5)) +
                         smoothstep(0.45, 0.5, abs(uv.y - 0.5));
        col += edgeFoam * 0.18;
        gl_FragColor = vec4(col, uOpacity);
      }`;

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime:      { value: 0.0 },
        uColor:     { value: new THREE.Color(data.color) },
        uOpacity:   { value: data.opacity },
        uWaveScale: { value: data.waveScale },
      },
      vertexShader:   vertShader,
      fragmentShader: fragShader,
      transparent: true,
      side: THREE.DoubleSide,
    });

    this.el.getObject3D('mesh').material = mat;
    this.mat = mat;
    this.clock = new THREE.Clock();
  },

  tick() {
    if (this.mat) {
      this.mat.uniforms.uTime.value += this.clock.getDelta() * this.data.speed;
    }
  },

  remove() { if (this.mat) this.mat.dispose(); },
});


/* ═══════════════════════════════════════════════════════════════════════════
   2. RGB LIGHT CYCLE COMPONENT
   Smoothly cycles a point-light through a hue rainbow.
   <a-light rgb-cycle="speed: 0.5" type="point" ...>
═══════════════════════════════════════════════════════════════════════════ */
AFRAME.registerComponent('rgb-cycle', {
  schema: {
    speed:      { type: 'number', default: 0.4 },
    saturation: { type: 'number', default: 1.0 },
    brightness: { type: 'number', default: 1.0 },
  },

  init() { this.hue = 0; },

  tick(t, dt) {
    this.hue = (this.hue + (dt / 1000) * this.data.speed) % 1;
    const col = new THREE.Color();
    col.setHSL(this.hue, this.data.saturation, this.data.brightness * 0.5);
    this.el.setAttribute('light', 'color', '#' + col.getHexString());
  },
});


/* ═══════════════════════════════════════════════════════════════════════════
   3. EMISSIVE RGB PULSE COMPONENT
   Pulses the emissive color of a mesh (for PC cases, LED strips).
   <a-box rgb-emissive="speed:0.6">
═══════════════════════════════════════════════════════════════════════════ */
AFRAME.registerComponent('rgb-emissive', {
  schema: {
    speed:     { type: 'number', default: 0.5 },
    intensity: { type: 'number', default: 1.2 },
  },

  init() { this.hue = Math.random(); },

  tick(t, dt) {
    this.hue = (this.hue + (dt / 1000) * this.data.speed) % 1;
    const col = new THREE.Color();
    col.setHSL(this.hue, 1.0, 0.5);
    const mesh = this.el.getObject3D('mesh');
    if (mesh && mesh.material) {
      mesh.material.emissive = col;
      mesh.material.emissiveIntensity = this.data.intensity;
    }
  },
});


/* ═══════════════════════════════════════════════════════════════════════════
   4. FIRE FLICKER COMPONENT
   Randomizes scale and emissive intensity to simulate a flame.
   <a-cone fire-flicker>
═══════════════════════════════════════════════════════════════════════════ */
AFRAME.registerComponent('fire-flicker', {
  schema: {
    minScale: { type: 'number', default: 0.85 },
    maxScale: { type: 'number', default: 1.15 },
    speed:    { type: 'number', default: 8 },
  },

  init() { this.t = Math.random() * 100; },

  tick(t, dt) {
    this.t += dt * 0.001 * this.data.speed;
    const s = this.data.minScale +
      (Math.sin(this.t * 1.7) * 0.5 + 0.5) *
      (this.data.maxScale - this.data.minScale);
    const sy = this.data.minScale +
      (Math.sin(this.t * 2.3 + 1) * 0.5 + 0.5) *
      (this.data.maxScale - this.data.minScale);
    this.el.object3D.scale.set(s, sy, s);

    const mesh = this.el.getObject3D('mesh');
    if (mesh && mesh.material) {
      mesh.material.emissiveIntensity = 2.5 + Math.sin(this.t * 3.1) * 1.5;
    }
  },
});


/* ═══════════════════════════════════════════════════════════════════════════
   5. PROXIMITY ROOM LABEL COMPONENT
   Attach to the camera rig. Shows a 2D label when near defined zones.
   <a-entity proximity-labels>
═══════════════════════════════════════════════════════════════════════════ */
AFRAME.registerComponent('proximity-labels', {
  schema: {
    radius: { type: 'number', default: 12 },
  },

  init() {
    this.rooms = [
      { name: 'THE LIVING HALL — 18×14m',        x:   0, z: -12 },
      { name: "THE CHEF'S KITCHEN — 12×9m",      x:   9, z: -16 },
      { name: 'FORMAL DINING — 8×6m',            x:  -9, z: -16 },
      { name: 'GLASS GALLERY GARAGE — 12×10m',   x: -12, z:  -7 },
      { name: 'WELLNESS & GYM — 15×10m',         x: -28, z: -16 },
      { name: 'PERFORMANCE VAULT — 22×16m',      x:  30, z: -18 },
      { name: 'INFINITY POOL — 25×10m',          x: -10, z:  10 },
      { name: 'SUNKEN FIRE-PIT LOUNGE',           x: -10, z:  18 },
      { name: 'GAME ROOM — 10×9m',               x:  10, z: -10 },
      { name: 'ROOFTOP LOUNGE — 15×12m',         x:   0, z: -11, minY: 8 },
      { name: 'SMART INFRASTRUCTURE WING',        x:  20, z:  -7 },
      { name: 'MASTER SUITE — 12×10m',           x: -10, z:  -7, minY: 4 },
      { name: 'STUDY ROOM — 7×7m',               x: -14, z: -19, minY: 4 },
      { name: "KIDS' WING — EN-SUITE BEDROOMS",  x:   7, z: -13, minY: 4 },
    ];

    this.labelEl = document.getElementById('room-label');
    this.lastRoom = '';
  },

  tick() {
    const pos = this.el.getAttribute('position');
    if (!pos || !this.labelEl) return;
    let found = '';
    for (const r of this.rooms) {
      if (r.minY && pos.y < r.minY - 1) continue;
      const dx = pos.x - r.x, dz = pos.z - r.z;
      if (Math.sqrt(dx * dx + dz * dz) < this.data.radius) {
        found = r.name; break;
      }
    }
    if (found !== this.lastRoom) {
      this.lastRoom = found;
      this.labelEl.textContent = found;
      this.labelEl.classList.toggle('visible', !!found);
    }
  },
});


/* ═══════════════════════════════════════════════════════════════════════════
   6. SECURITY CAMERA SWEEP
   Rotates an entity back and forth (PTZ camera simulation).
   <a-entity security-cam-sweep="range:60; speed:0.3">
═══════════════════════════════════════════════════════════════════════════ */
AFRAME.registerComponent('security-cam-sweep', {
  schema: {
    range: { type: 'number', default: 60 },
    speed: { type: 'number', default: 0.3 },
    axis:  { type: 'string', default: 'y' },
  },

  init() { this.t = 0; },

  tick(t, dt) {
    this.t += dt * 0.001 * this.data.speed;
    const angle = Math.sin(this.t) * this.data.range;
    const rot = this.el.getAttribute('rotation') || { x: 0, y: 0, z: 0 };
    rot[this.data.axis] = angle;
    this.el.setAttribute('rotation', rot);
  },
});


/* ═══════════════════════════════════════════════════════════════════════════
   7. POOL RIPPLE RING COMPONENT
   Spawns expanding torus rings from the pool surface.
   <a-entity pool-ripples="origin: -10 0.12 10; interval: 2000">
═══════════════════════════════════════════════════════════════════════════ */
AFRAME.registerComponent('pool-ripples', {
  schema: {
    origin:   { type: 'vec3', default: { x: -10, y: 0.12, z: 10 } },
    interval: { type: 'number', default: 2200 },
    color:    { type: 'color', default: '#ffffff' },
    maxScale: { type: 'number', default: 5 },
    duration: { type: 'number', default: 3000 },
  },

  init() {
    this.lastSpawn = 0;
    this.rings = [];
  },

  tick(t) {
    // Spawn new ring
    if (t - this.lastSpawn > this.data.interval) {
      this.lastSpawn = t;
      this.spawnRing(t);
    }
    // Update existing rings
    this.rings = this.rings.filter(r => {
      const age  = t - r.birthTime;
      const prog = age / this.data.duration;
      if (prog >= 1) { r.el.parentNode && r.el.parentNode.removeChild(r.el); return false; }
      const s = prog * this.data.maxScale;
      r.el.object3D.scale.set(s, 1, s);
      const mesh = r.el.getObject3D('mesh');
      if (mesh && mesh.material) mesh.material.opacity = (1 - prog) * 0.5;
      return true;
    });
  },

  spawnRing(t) {
    const el = document.createElement('a-torus');
    const o = this.data.origin;
    el.setAttribute('position', `${o.x} ${o.y} ${o.z}`);
    el.setAttribute('radius', '1.5');
    el.setAttribute('radius-tubular', '0.04');
    el.setAttribute('material', `color: ${this.data.color}; opacity: 0.5; transparent: true; roughness: 0.05`);
    this.el.sceneEl.appendChild(el);
    this.rings.push({ el, birthTime: t });
  },
});


/* ═══════════════════════════════════════════════════════════════════════════
   8. FLOATING TEXT LABEL
   Creates a billboard text label that always faces the camera.
   <a-entity floating-label="text: APEX RESIDENCE; color: #e8d5a3">
═══════════════════════════════════════════════════════════════════════════ */
AFRAME.registerComponent('floating-label', {
  schema: {
    text:  { type: 'string', default: 'Label' },
    color: { type: 'color',  default: '#ffffff' },
    size:  { type: 'number', default: 0.5 },
  },

  init() {
    const textEl = document.createElement('a-text');
    textEl.setAttribute('value', this.data.text);
    textEl.setAttribute('color', this.data.color);
    textEl.setAttribute('align', 'center');
    textEl.setAttribute('width', 8);
    textEl.setAttribute('scale', `${this.data.size} ${this.data.size} ${this.data.size}`);
    this.el.appendChild(textEl);

    this.camera = document.querySelector('[camera]');
  },

  tick() {
    if (!this.camera) return;
    const camPos = this.camera.object3D.getWorldPosition(new THREE.Vector3());
    this.el.object3D.lookAt(camPos);
  },
});


/* ═══════════════════════════════════════════════════════════════════════════
   9. STAR FIELD COMPONENT
   Generates instanced star particles in the sky dome.
   <a-entity star-field="count: 2000">
═══════════════════════════════════════════════════════════════════════════ */
AFRAME.registerComponent('star-field', {
  schema: {
    count:  { type: 'number', default: 2000 },
    radius: { type: 'number', default: 300 },
  },

  init() {
    const { count, radius } = this.data;
    const geo  = new THREE.BufferGeometry();
    const pos  = new Float32Array(count * 3);
    const rng  = () => (Math.random() - 0.5) * 2;

    for (let i = 0; i < count; i++) {
      // Random point on sphere, upper hemisphere bias
      const theta = Math.random() * Math.PI * 2;
      const phi   = Math.acos((Math.random() * 0.7) + 0.3); // upper hemisphere
      pos[i * 3]     = radius * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = radius * Math.cos(phi);
      pos[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }

    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.8,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.85,
    });

    const stars = new THREE.Points(geo, mat);
    this.el.setObject3D('stars', stars);
  },
});


/* ═══════════════════════════════════════════════════════════════════════════
   10. AMBIENT AUDIO ZONE
   Plays a sound when the player enters a radius.
   Requires <audio> elements in assets.
   <a-entity audio-zone="src: #poolSound; radius: 12; volume: 0.4" position="-10 1 10">
═══════════════════════════════════════════════════════════════════════════ */
AFRAME.registerComponent('audio-zone', {
  schema: {
    src:    { type: 'selector' },
    radius: { type: 'number', default: 10 },
    volume: { type: 'number', default: 0.5 },
  },

  init() {
    this.playing   = false;
    this.playerRig = document.getElementById('rig');
    if (this.data.src) {
      this.audio = this.data.src;
      this.audio.volume = 0;
      this.audio.loop   = true;
    }
  },

  tick() {
    if (!this.audio || !this.playerRig) return;
    const pPos = this.playerRig.getAttribute('position');
    const ePos = this.el.getAttribute('position');
    if (!pPos || !ePos) return;
    const dx = pPos.x - ePos.x, dz = pPos.z - ePos.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const vol  = Math.max(0, 1 - dist / this.data.radius) * this.data.volume;
    this.audio.volume = vol;
    if (vol > 0.01 && !this.playing) { this.audio.play(); this.playing = true; }
    if (vol < 0.01 && this.playing)  { this.audio.pause(); this.playing = false; }
  },
});

console.log('[Apex Residence] components.js loaded — 10 custom components registered.');
