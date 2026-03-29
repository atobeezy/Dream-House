# THE APEX RESIDENCE — VR Project
## A-Frame 1.5.0 · GLSL Water Shader · Custom Components

---

## Folder Structure
```
Examination/
├── index.html              ← Main entry point (open in browser)
├── assets/
│   ├── models/             ← Drop .glb files here (see manifest below)
│   ├── textures/           ← 15 procedurally generated PNGs (auto-generated)
│   ├── images/             ← One Piece posters + UI SVGs (auto-generated)
│   └── audio/              ← Drop ambient .mp3 files here (optional)
├── js/
│   ├── components.js       ← 10 custom components (water shader, RGB, fire, etc.)
│   └── physics.js          ← 6 physics/utility components (gravity, collision, etc.)
└── README.md
```

---

## How to Run
1. **Simple**: Open `index.html` in any modern browser (Chrome / Firefox / Edge).
2. **Local server** (recommended for models): Run `python -m http.server 8080` in this folder, then go to `http://localhost:8080`.
3. **VR**: Click the VR headset icon in the bottom-right corner (WebXR compatible headset required).

---

## Controls
| Action            | Input                        |
|-------------------|------------------------------|
| Move forward/back | W / S                        |
| Strafe            | A / D                        |
| Look              | Mouse drag                   |
| Floor buttons     | Right-side UI panel          |
| Teleport pads     | Walk onto gold/blue glowing circles |
| VR Mode           | Click VR icon (bottom-right) |

---

## 3D Model Manifest (assets/models/)
Download free models from **Sketchfab**, **Poly Haven**, or **TurboSquid** and place them as named below.
Uncomment the `<a-asset-item>` lines in `index.html` assets block once files are added.

### Vehicles (most important for visual quality)
| File                          | Description                  | Suggested Sketchfab search       |
|-------------------------------|------------------------------|----------------------------------|
| `bmw_m4.glb`                  | BMW M4 Competition 2024 Black| "BMW M4 G82 free"               |
| `lamborghini_aventador.glb`   | Lamborghini Aventador Orange | "Lamborghini Aventador glb"     |
| `ferrari_488.glb`             | Ferrari 488 Spider Red       | "Ferrari 488 Spider free"       |
| `porsche_gt3rs.glb`           | Porsche 911 GT3 RS Orange    | "Porsche 911 GT3 free"          |
| `mercedes_g63.glb`            | Mercedes G63 AMG Silver      | "Mercedes G63 AMG glb"         |
| `ram_1500srt.glb`             | RAM 1500 SRT Dark            | "RAM 1500 truck glb"            |

### Furniture & Interior
| File                | Description              | Suggested source                     |
|---------------------|--------------------------|--------------------------------------|
| `sofa_luxury.glb`   | Modern luxury sectional  | Poly Haven or Sketchfab              |
| `king_bed.glb`      | California King bed      | Sketchfab "modern bed free"          |
| `gaming_pc.glb`     | Custom water-cooled PC   | Sketchfab "gaming PC rig glb"        |
| `dining_chair.glb`  | Luxury dining chair      | Sketchfab                            |
| `gym_rack.glb`      | Squat rack / power rack  | Sketchfab "gym equipment free"       |

### Landscaping
| File          | Description           | Suggested source               |
|---------------|-----------------------|--------------------------------|
| `tree.glb`    | Realistic tree        | Poly Haven "tree"              |
| `cypress.glb` | Cypress/Italian tree  | Sketchfab                      |
| `hedge.glb`   | Box hedge section     | Sketchfab                      |

### Audio (assets/audio/) — Optional
| File               | Used for                 |
|--------------------|--------------------------|
| `pool_ambient.mp3` | Water splash near pool   |
| `fire_crackle.mp3` | Fire pit lounge          |
| `night_ambience.mp3` | Crickets / outdoor hum |
| `engine_revs.mp3`  | Played near garage       |

---

## Custom Components Reference

### components.js
| Component          | Usage                                        |
|--------------------|----------------------------------------------|
| `water-shader`     | GLSL animated water on pool plane            |
| `rgb-cycle`        | Hue-cycling point light (game room ceiling)  |
| `rgb-emissive`     | Hue-cycling emissive mesh (PC cases)         |
| `fire-flicker`     | Random scale flicker on flame cones          |
| `proximity-labels` | Room name label when player walks near       |
| `floating-label`   | Billboard text facing camera                 |
| `star-field`       | Instanced stars on sky sphere                |
| `audio-zone`       | Proximity-based audio trigger                |
| `pool-ripples`     | Expanding torus ring spawner                 |

### physics.js
| Component            | Usage                                        |
|----------------------|----------------------------------------------|
| `gravity-lock`       | Keeps player grounded per floor level        |
| `aabb-collider`      | Lightweight wall collision (AABB)            |
| `pool-physics`       | Wave amplitude increases near player         |
| `elevator-trigger`   | Teleport pad between floors                  |
| `car-door`           | Click to open/close car door (interactive)   |
| `perf-stats`         | Live FPS counter (bottom-right)              |

---

## Water Shader Notes
The pool uses a real GLSL vertex+fragment shader (`water-shader` component):
- **Vertex shader**: 3 overlapping sine wave functions deform the mesh surface
- **Fragment shader**: 3-layer noise-based caustic lighting + specular highlight + edge foam
- **`pool-physics`**: Increases wave amplitude when player is within 7m of pool edge
- **`pool-ripples`**: Spawns expanding torus rings at pool center every 2.2s
- Requires WebGL2 (all modern browsers ✓)

---

## Performance Tips
- Target: **60fps** on a mid-range GPU
- Shadow map: 2048×2048 directional (reduce to 1024 if needed)
- Reduce `star-field` count (default 2200) if FPS drops
- Disable fog: remove `fog` attribute from `<a-scene>`
- Use `stats` attribute on `<a-scene>` for detailed performance breakdown
- Far plane is 600m — reduce to 400m if needed

---

## Generated Textures (assets/textures/)
All 15 textures were procedurally generated with Python/Pillow:
`grass.png` · `concrete_floor.png` · `marble_floor.png` · `slate_path.png`
`exterior_wall.png` · `dark_wood.png` · `oak_wood.png` · `glass_normal.png`
`garage_floor.png` · `pool_tile.png` · `sky_night.png` · `hedge.png`
`water_normal.png` · `sofa_fabric.png` · `rgb_strip.png`

Replace any of these with higher-resolution versions for enhanced quality.

---

*The Apex Residence · 4,800 m² · 1:1 scale · A-Frame 1.5.0 · WebXR*
