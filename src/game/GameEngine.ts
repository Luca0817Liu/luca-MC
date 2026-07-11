// Minecraft 3D Voxel SandBox Game Engine
// Built on Three.js WebGL and procedural particle/collision systems

import * as THREE from "three";
import { BlockType, GameMode, Item } from "../types";
import { World, WORLD_WIDTH, WORLD_HEIGHT, WORLD_DEPTH, SEA_LEVEL } from "./World";
import { audioManager } from "../utils/audio";
// Import custom texture module safely
import { generateTexturesAndMaterials as generateVoxelTextures } from "../utils/texture";

export interface EngineCallbacks {
  onUpdateStats: (hp: number, hunger: number, breath: number, activeBiome: string, stats: any) => void;
  onStructureDiscovered: (name: string, icon: string) => void;
  onAchievementUnlocked: (id: string, title: string) => void;
  onInventoryUpdate: (inv: (Item | null)[]) => void;
  onOpenChest: (x: number, y: number, z: number, contents: (Item | null)[]) => void;
  onWeatherChange?: (weather: "clear" | "rain" | "snow") => void;
  onNearbyZombiesUpdate?: (zombies: { id: string; hp: number; maxHp: number; dist: number }[]) => void;
  onItemPickup?: (item: Item) => boolean;
}

interface Mob {
  id: string;
  type: "zombie" | "skeleton" | "creeper" | "spider" | "pig" | "sheep";
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  mesh: THREE.Group;
  hp: number;
  maxHp: number;
  isFriendly: boolean;
  state: "idle" | "chase" | "flee";
  timer: number;
  flashColorTimer: number; // for damage indicator
  nameplateSprite?: THREE.Sprite;
}

interface DroppedItem {
  id: string;
  item: Item;
  position: THREE.Vector3;
  mesh: THREE.Group;
  baseY: number;
  age: number;
}

interface Particle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  color: THREE.Color;
  size: number;
  life: number;
  maxLife: number;
  gravity: number;
}

export class GameEngine {
  private container: HTMLDivElement;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  public world: World;
  private callbacks: EngineCallbacks;

  // Render arrays
  private instancedMeshes: Record<number, THREE.InstancedMesh> = {};
  private activeMaterials: Record<number, THREE.Material | THREE.Material[]> = {};
  private textures: Record<string, THREE.Texture> = {};

  // Player physics
  public playerPos = new THREE.Vector3(WORLD_WIDTH / 2, 25, WORLD_DEPTH / 2);
  private playerVel = new THREE.Vector3();
  private playerSpeed = 0.08;
  private playerHeight = 1.8;
  private playerWidth = 0.6;
  public isGrounded = false;
  private isSwimming = false;
  private isFlying = false;
  private waterBreathCooldown = 0;
  private permanentWaterBreath = false;

  // Camera angles (Euler rotation)
  private cameraYaw = 0;
  private cameraPitch = 0;
  private thirdPerson = false;
  private cameraDistance = 4;

  // Keyboard input state
  private keys: Record<string, boolean> = {};

  // Graphics options
  private quality: "low" | "medium" | "high" = "medium";

  // Lighting
  private dirLight!: THREE.DirectionalLight;
  private ambientLight!: THREE.AmbientLight;
  private dayTime = 0.3; // 0..1 representing day cycle

  // Entity Lists
  private mobs: Mob[] = [];
  private zombieSpawnTimer = 0;
  private zombieUpdateTick = 0;
  private droppedItems: DroppedItem[] = [];
  public activeMods = {
    superJump: false,
    veinMiner: false,
    lightningStrike: false,
    speedHacks: false,
    regenMod: false,
    creativeFly: false,
  };
  private particles: Particle[] = [];
  private particleGeometry!: THREE.BufferGeometry;
  private particleMaterial!: THREE.PointsMaterial;
  private particlePoints!: THREE.Points;

  // Weather system state variables
  public currentWeather: "clear" | "rain" | "snow" = "clear";
  private weatherTimer = 0;
  private weatherDuration = 30.0; // random weather transitions every 30s
  private weatherGeometry!: THREE.BufferGeometry;
  private weatherMaterial!: THREE.PointsMaterial;
  private weatherPoints!: THREE.Points;
  private weatherParticlesCount = 1000;
  private weatherParticlesData: { pos: THREE.Vector3; vel: THREE.Vector3; type: "rain" | "snow" }[] = [];

  // Selected hotbar item
  private selectedItem: Item | null = null;

  // Destructible targeted block
  private targetBlock: { x: number; y: number; z: number; face: THREE.Vector3 } | null = null;
  private targetOutlineMesh!: THREE.BoxHelper;

  // Object pools for GC-free per-frame operations
  private poolRaycaster = new THREE.Raycaster();
  private poolMatrix = new THREE.Matrix4();
  private poolColor = new THREE.Color();
  private poolVec3_forward = new THREE.Vector3(0, 0, -1);
  private poolVec3_side = new THREE.Vector3(1, 0, 0);
  private poolVec3_up = new THREE.Vector3(0, 1, 0);
  private poolVec3_moveDir = new THREE.Vector3();
  private poolVec3_temp = new THREE.Vector3();
  private poolVec3_temp2 = new THREE.Vector3();
  private poolVec2_center = new THREE.Vector2(0, 0);

  // Incremental mesh update tracking
  private pendingBlockUpdates: { x: number; y: number; z: number; type: number }[] = [];
  private pendingFullRebuild = false;
  private rebuildTimer: number | null = null;

  // Temporary meshes for instant placement feedback
  private tempMeshes: THREE.Mesh[] = [];

  // Frame counters for throttled checks
  private frameCount = 0;

  // Mouse drag looking state
  private isPointerLocked = false;
  private isDragging = false;
  private prevMouseX = 0;
  private prevMouseY = 0;

  // Survival state variables
  private hp = 20;
  private hunger = 20;
  private breath = 10;
  private lavaDamageTimer = 0;
  private suffocationTimer = 0;
  private hungerTimer = 0;
  private attackCooldown = 0;
  private stats = {
    blocksMined: 0,
    blocksPlaced: 0,
    mobsKilled: 0,
    structuresDiscovered: 0,
    diamondsCollected: 0
  };
  private currentMode = GameMode.SURVIVAL;

  constructor(container: HTMLDivElement, world: World, callbacks: EngineCallbacks) {
    this.container = container;
    this.world = world;
    this.callbacks = callbacks;

    this.initThree();
    this.initEnvironment();
    this.initControls();

    // Note: rebuildVoxelMeshes() and spawnInitialMobs() are now called externally
    // via rebuildVoxelMeshesAsync() and spawnMobsAsync() for better loading UX

    // Start simulation loop (renders empty scene until meshes are built)
    this.animate();
  }

  private initThree() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcce0ff);
    this.scene.fog = new THREE.FogExp2(0xcce0ff, 0.015);

    this.camera = new THREE.PerspectiveCamera(
      70,
      this.container.clientWidth / this.container.clientHeight,
      0.1,
      100
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: this.quality !== "low" });
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.shadowMap.enabled = this.quality === "high";
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Procedural Textures & Materials
    const { materials, textures } = generateVoxelTextures();
    this.activeMaterials = materials;
    this.textures = textures;

    // Target outline box
    const outlineGeo = new THREE.BoxGeometry(1.01, 1.01, 1.01);
    const outlineMat = new THREE.MeshBasicMaterial({ color: 0x000000, wireframe: true });
    const outlineMesh = new THREE.Mesh(outlineGeo, outlineMat);
    this.targetOutlineMesh = new THREE.BoxHelper(outlineMesh, 0x000000);
    this.targetOutlineMesh.visible = false;
    this.scene.add(this.targetOutlineMesh);

    // Dynamic particle pool geometry
    this.particleGeometry = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(500 * 3);
    const particleColors = new Float32Array(500 * 3);
    this.particleGeometry.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
    this.particleGeometry.setAttribute("color", new THREE.BufferAttribute(particleColors, 3));

    this.particleMaterial = new THREE.PointsMaterial({
      size: 0.15,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      sizeAttenuation: true
    });
    this.particlePoints = new THREE.Points(this.particleGeometry, this.particleMaterial);
    this.scene.add(this.particlePoints);

    // Dynamic weather particle geometry setup
    this.weatherGeometry = new THREE.BufferGeometry();
    const weatherPositions = new Float32Array(this.weatherParticlesCount * 3);
    const weatherColors = new Float32Array(this.weatherParticlesCount * 3);
    for (let i = 0; i < this.weatherParticlesCount; i++) {
      weatherPositions[i * 3] = 0;
      weatherPositions[i * 3 + 1] = -1000; // Hide deep underground initially
      weatherPositions[i * 3 + 2] = 0;
      
      weatherColors[i * 3] = 1;
      weatherColors[i * 3 + 1] = 1;
      weatherColors[i * 3 + 2] = 1;
    }
    this.weatherGeometry.setAttribute("position", new THREE.BufferAttribute(weatherPositions, 3));
    this.weatherGeometry.setAttribute("color", new THREE.BufferAttribute(weatherColors, 3));

    this.weatherMaterial = new THREE.PointsMaterial({
      size: 0.12,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      sizeAttenuation: true
    });
    this.weatherPoints = new THREE.Points(this.weatherGeometry, this.weatherMaterial);
    this.scene.add(this.weatherPoints);

    // Position player safely on height map top
    const spawnX = Math.floor(WORLD_WIDTH / 2);
    const spawnZ = Math.floor(WORLD_DEPTH / 2);
    const h = Math.floor(20 + Math.sin(spawnX * 0.12) * Math.cos(spawnZ * 0.12) * 3);
    this.playerPos.set(spawnX, h + 3, spawnZ);
  }

  private initEnvironment() {
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
    this.scene.add(this.ambientLight);

    this.dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
    this.dirLight.position.set(20, 40, 20);
    this.dirLight.castShadow = this.quality === "high";
    if (this.quality === "high") {
      this.dirLight.shadow.mapSize.width = 1024;
      this.dirLight.shadow.mapSize.height = 1024;
      this.dirLight.shadow.camera.near = 0.5;
      this.dirLight.shadow.camera.far = 80;
      const d = 30;
      this.dirLight.shadow.camera.left = -d;
      this.dirLight.shadow.camera.right = d;
      this.dirLight.shadow.camera.top = d;
      this.dirLight.shadow.camera.bottom = -d;
    }
    this.scene.add(this.dirLight);
  }

  public resize() {
    this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
  }

  public setQuality(quality: "low" | "medium" | "high") {
    this.quality = quality;
    this.renderer.shadowMap.enabled = quality === "high";
    this.dirLight.castShadow = quality === "high";
    this.renderer.setPixelRatio(quality === "low" ? 0.8 : window.devicePixelRatio);
  }

  public setGameMode(mode: GameMode) {
    this.currentMode = mode;
    this.isFlying = mode === GameMode.CREATIVE;
  }

  public updateSelectedItem(item: Item | null) {
    this.selectedItem = item;
  }

  // Optimize block rendering using InstancedMesh with back-face occlusion check
  public rebuildVoxelMeshes() {
    this._rebuildMeshesSync();
  }

  // Async chunked mesh rebuilding - builds new meshes first, then swaps to avoid black screen
  public async rebuildVoxelMeshesAsync(onProgress?: (progress: number) => void): Promise<void> {
    // 1. Count visible blocks per type (using temp storage, old meshes still visible)
    const blockPositions: Record<number, THREE.Vector3[]> = {};

    const CHUNK_LAYERS = 4;
    const totalChunks = Math.ceil(WORLD_HEIGHT / CHUNK_LAYERS);

    for (let chunk = 0; chunk < totalChunks; chunk++) {
      const startY = chunk * CHUNK_LAYERS;
      const endY = Math.min(startY + CHUNK_LAYERS, WORLD_HEIGHT);

      for (let x = 0; x < WORLD_WIDTH; x++) {
        for (let y = startY; y < endY; y++) {
          for (let z = 0; z < WORLD_DEPTH; z++) {
            const type = this.world.getBlock(x, y, z);
            if (type === BlockType.AIR) continue;

            const neighbors = [
              this.world.getBlock(x + 1, y, z),
              this.world.getBlock(x - 1, y, z),
              this.world.getBlock(x, y + 1, z),
              this.world.getBlock(x, y - 1, z),
              this.world.getBlock(x, y, z + 1),
              this.world.getBlock(x, y, z - 1)
            ];

            const isVisible = neighbors.some(
              (nb) =>
                nb === BlockType.AIR ||
                nb === BlockType.WATER ||
                nb === BlockType.LAVA ||
                nb === BlockType.GLASS ||
                nb === BlockType.LEAVES ||
                nb === BlockType.TORCH ||
                nb === BlockType.LADDER
            );

            if (isVisible) {
              if (!blockPositions[type]) {
                blockPositions[type] = [];
              }
              blockPositions[type].push(new THREE.Vector3(x, y, z));
            }
          }
        }
      }

      if (onProgress) {
        onProgress(((chunk + 1) / totalChunks) * 0.5);
      }

      if (chunk < totalChunks - 1) {
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
    }

    // 2. Build new meshes in temp storage
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const matrix = new THREE.Matrix4();
    const newMeshes: Record<number, THREE.InstancedMesh> = {};
    const typeEntries = Object.entries(blockPositions);
    const totalTypes = typeEntries.length;
    let typeIndex = 0;

    for (const [typeStr, positions] of typeEntries) {
      const type = parseInt(typeStr);
      const count = positions.length;
      if (count === 0) continue;

      const matData = this.activeMaterials[type];
      if (!matData) continue;

      let instMesh: THREE.InstancedMesh;
      if (Array.isArray(matData)) {
        instMesh = new THREE.InstancedMesh(boxGeo, matData, count);
      } else {
        instMesh = new THREE.InstancedMesh(boxGeo, matData, count);
      }

      instMesh.castShadow = this.quality === "high";
      instMesh.receiveShadow = this.quality === "high";

      positions.forEach((pos, idx) => {
        matrix.makeTranslation(pos.x, pos.y, pos.z);
        instMesh.setMatrixAt(idx, matrix);
      });

      instMesh.instanceMatrix.needsUpdate = true;
      newMeshes[type] = instMesh;

      typeIndex++;
      if (onProgress && totalTypes > 0) {
        onProgress(0.5 + (typeIndex / totalTypes) * 0.5);
      }

      if (typeIndex % 2 === 0 && typeIndex < totalTypes) {
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
    }

    // 3. ATOMIC SWAP: remove old meshes, add new ones — no black screen gap
    Object.values(this.instancedMeshes).forEach((mesh) => {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    });
    this.instancedMeshes = newMeshes;
    Object.values(newMeshes).forEach((mesh) => this.scene.add(mesh));
  }

  private _rebuildMeshesSync() {
    // Clean old instanced meshes
    Object.values(this.instancedMeshes).forEach((mesh) => {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    });
    this.instancedMeshes = {};

    const blockPositions: Record<number, THREE.Vector3[]> = {};

    for (let x = 0; x < WORLD_WIDTH; x++) {
      for (let y = 0; y < WORLD_HEIGHT; y++) {
        for (let z = 0; z < WORLD_DEPTH; z++) {
          const type = this.world.getBlock(x, y, z);
          if (type === BlockType.AIR) continue;

          const neighbors = [
            this.world.getBlock(x + 1, y, z),
            this.world.getBlock(x - 1, y, z),
            this.world.getBlock(x, y + 1, z),
            this.world.getBlock(x, y - 1, z),
            this.world.getBlock(x, y, z + 1),
            this.world.getBlock(x, y, z - 1)
          ];

          const isVisible = neighbors.some(
            (nb) =>
              nb === BlockType.AIR ||
              nb === BlockType.WATER ||
              nb === BlockType.LAVA ||
              nb === BlockType.GLASS ||
              nb === BlockType.LEAVES ||
              nb === BlockType.TORCH ||
              nb === BlockType.LADDER
          );

          if (isVisible) {
            if (!blockPositions[type]) {
              blockPositions[type] = [];
            }
            blockPositions[type].push(new THREE.Vector3(x, y, z));
          }
        }
      }
    }

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const matrix = new THREE.Matrix4();

    Object.entries(blockPositions).forEach(([typeStr, positions]) => {
      const type = parseInt(typeStr);
      const count = positions.length;
      if (count === 0) return;

      const matData = this.activeMaterials[type];
      if (!matData) return;

      let instMesh: THREE.InstancedMesh;
      if (Array.isArray(matData)) {
        instMesh = new THREE.InstancedMesh(boxGeo, matData, count);
      } else {
        instMesh = new THREE.InstancedMesh(boxGeo, matData, count);
      }

      instMesh.castShadow = this.quality === "high";
      instMesh.receiveShadow = this.quality === "high";

      positions.forEach((pos, idx) => {
        matrix.makeTranslation(pos.x, pos.y, pos.z);
        instMesh.setMatrixAt(idx, matrix);
      });

      instMesh.instanceMatrix.needsUpdate = true;
      this.scene.add(instMesh);
      this.instancedMeshes[type] = instMesh;
    });
  }

  // Incremental block update: instantly hide/show single block without full rebuild
  private applyIncrementalBlockUpdate(x: number, y: number, z: number, newType: BlockType) {
    // Hide the old block's instance if it exists
    for (const [type, mesh] of Object.entries(this.instancedMeshes)) {
      const blockType = parseInt(type);
      // Check if there's an instance at this position
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, this.poolMatrix);
        this.poolVec3_temp.setFromMatrixPosition(this.poolMatrix);
        const mx = Math.round(this.poolVec3_temp.x);
        const my = Math.round(this.poolVec3_temp.y);
        const mz = Math.round(this.poolVec3_temp.z);
        if (mx === x && my === y && mz === z) {
          // Move this instance far away to hide it
          this.poolMatrix.makeTranslation(0, -1000, 0);
          mesh.setMatrixAt(i, this.poolMatrix);
          mesh.instanceMatrix.needsUpdate = true;
          return;
        }
      }
    }
  }

  // Instantly hide a block instance by moving it far away (public for dig use)
  private hideBlockInstance(x: number, y: number, z: number) {
    for (const [type, mesh] of Object.entries(this.instancedMeshes)) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, this.poolMatrix);
        this.poolVec3_temp.setFromMatrixPosition(this.poolMatrix);
        if (Math.round(this.poolVec3_temp.x) === x &&
            Math.round(this.poolVec3_temp.y) === y &&
            Math.round(this.poolVec3_temp.z) === z) {
          this.poolMatrix.makeTranslation(0, -1000, 0);
          mesh.setMatrixAt(i, this.poolMatrix);
          mesh.instanceMatrix.needsUpdate = true;
          return;
        }
      }
    }
  }

  // Instantly create a temporary block mesh for placement feedback
  private createTempBlock(x: number, y: number, z: number, blockType: BlockType) {
    const matData = this.activeMaterials[blockType];
    if (!matData) return;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mesh = Array.isArray(matData)
      ? new THREE.Mesh(geo, matData)
      : new THREE.Mesh(geo, matData);
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.tempMeshes.push(mesh);
  }

  // Remove all temporary block meshes (called before rebuild)
  private clearTempBlocks() {
    this.tempMeshes.forEach((mesh) => {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    });
    this.tempMeshes = [];
  }

  // Schedule a full rebuild on next idle frame (debounced)
  private scheduleFullRebuild() {
    this.clearTempBlocks(); // remove temp meshes before rebuild
    if (this.pendingFullRebuild) return;
    this.pendingFullRebuild = true;

    if (this.rebuildTimer !== null) {
      cancelAnimationFrame(this.rebuildTimer);
    }

    this.rebuildTimer = requestAnimationFrame(() => {
      this.rebuildTimer = null;
      this.pendingFullRebuild = false;
      this.rebuildVoxelMeshesAsync((progress) => {
        // silent rebuild
      });
    });
  }

  // Control listeners
  private initControls() {
    window.addEventListener("keydown", (e) => {
      const code = e.code;
      this.keys[code] = true;

      // Switch camera
      if (e.key === "f" || e.key === "F") {
        this.thirdPerson = !this.thirdPerson;
      }

      // Space double-tap for Creative mode fly
      if (e.key === " " && this.currentMode === GameMode.CREATIVE) {
        const doubleTapTime = 250;
        const now = Date.now();
        if ((this as any).lastSpaceTime && now - (this as any).lastSpaceTime < doubleTapTime) {
          this.isFlying = !this.isFlying;
          this.playerVel.set(0, 0, 0);
        }
        (this as any).lastSpaceTime = now;
      }
    });

    window.addEventListener("keyup", (e) => {
      this.keys[e.code] = false;
    });

    // Touch and Drag to look around (support both Desktop Mouse Drag & Mobile Touch Screen)
    const onLookStart = (clientX: number, clientY: number) => {
      this.isDragging = true;
      this.prevMouseX = clientX;
      this.prevMouseY = clientY;
    };

    const onLookMove = (clientX: number, clientY: number) => {
      if (!this.isDragging) return;
      const dx = clientX - this.prevMouseX;
      const dy = clientY - this.prevMouseY;

      this.cameraYaw -= dx * 0.005;
      this.cameraPitch -= dy * 0.005;

      // Limit pitch look bounds
      this.cameraPitch = Math.max(-Math.PI / 2.05, Math.min(Math.PI / 2.05, this.cameraPitch));

      this.prevMouseX = clientX;
      this.prevMouseY = clientY;
    };

    const onLookEnd = () => {
      this.isDragging = false;
    };

    // Desktop mouse drag
    this.container.addEventListener("mousedown", (e) => {
      if (e.button === 0 && !e.shiftKey) {
        // Voxel destruction or placement raycast checks
        this.performRaycast(e.button === 0 ? "dig" : "place");
      } else {
        onLookStart(e.clientX, e.clientY);
      }
    });

    this.container.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      this.performRaycast("place");
    });

    window.addEventListener("mousemove", (e) => {
      onLookMove(e.clientX, e.clientY);
    });

    window.addEventListener("mouseup", () => {
      onLookEnd();
    });

    // Mobile touch controls
    this.container.addEventListener("touchstart", (e) => {
      if (e.touches.length === 1) {
        onLookStart(e.touches[0].clientX, e.touches[0].clientY);
      }
    });

    this.container.addEventListener("touchmove", (e) => {
      if (e.touches.length === 1) {
        onLookMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    });

    this.container.addEventListener("touchend", () => {
      onLookEnd();
    });

    // Zoom mouse wheel camera distance
    this.container.addEventListener("wheel", (e) => {
      if (this.thirdPerson) {
        this.cameraDistance += e.deltaY * 0.005;
        this.cameraDistance = Math.max(1.5, Math.min(10, this.cameraDistance));
      }
    });
  }

  // --- MOBILE VIRTUAL CONTROLS ACTION ---
  public mobileMove(dx: number, dy: number) {
    // Simulate keyboard keys based on virtual joystick
    this.keys["KeyW"] = dy < -0.3;
    this.keys["KeyS"] = dy > 0.3;
    this.keys["KeyA"] = dx < -0.3;
    this.keys["KeyD"] = dx > 0.3;
  }

  public mobileJump(press: boolean) {
    this.keys["Space"] = press;
  }

  public mobileDig() {
    this.performRaycast("dig");
  }

  public mobilePlace() {
    this.performRaycast("place");
  }

  public toggleCamera() {
    this.thirdPerson = !this.thirdPerson;
  }

  // Fast procedural voxel raycaster (uses pooled raycaster)
  private performRaycast(action: "dig" | "place") {
    this.poolRaycaster.setFromCamera(this.poolVec2_center, this.camera);
    const intersects = this.poolRaycaster.intersectObjects(Object.values(this.instancedMeshes));

    if (intersects.length > 0) {
      const hit = intersects[0];
      if (hit.distance <= 5.5) {
        const instMesh = hit.object as THREE.InstancedMesh;
        const instanceId = hit.instanceId!;

        // Recover absolute 3D block coordinates using pooled matrix
        instMesh.getMatrixAt(instanceId, this.poolMatrix);
        const hitPos = this.poolVec3_temp.setFromMatrixPosition(this.poolMatrix);
        const bx = Math.round(hitPos.x);
        const by = Math.round(hitPos.y);
        const bz = Math.round(hitPos.z);

        const hitBlock = this.world.getBlock(bx, by, bz);

        if (action === "dig") {
          // Mine block
          audioManager.playBreak(hitBlock);
          this.world.setBlock(bx, by, bz, BlockType.AIR);

          // INSTANT hide: move the block's instance far away immediately
          this.hideBlockInstance(bx, by, bz);

          // Spawn particle explosion at the block center
          this.spawnBlockParticles(bx, by, bz, hitBlock);

          // Active Mods: Vein Miner (Chain Mine)
          if (this.activeMods.veinMiner && (
            hitBlock === BlockType.DIAMOND_ORE ||
            hitBlock === BlockType.IRON_ORE ||
            hitBlock === BlockType.COAL_ORE ||
            hitBlock === BlockType.WOOD ||
            hitBlock === BlockType.LEAVES
          )) {
            this.mineAdjacentSameBlocks(bx, by, bz, hitBlock);
          }

          // Statistics updates
          this.stats.blocksMined++;
          if (hitBlock === BlockType.DIAMOND_ORE) {
            this.stats.diamondsCollected++;
            audioManager.playLevelUp();
            this.spawnLevelUpParticles(bx, by, bz);
            if (this.stats.diamondsCollected === 1) {
              this.callbacks.onAchievementUnlocked("diamond_mine", "璀璨星光！");
            }
          }

          // If mined block is Chest, handle drop and chest close
          if (hitBlock === BlockType.CHEST) {
            // Drop random items
          }

          // Handle special spawner mining
          if (hitBlock === BlockType.SPAWNER) {
            this.callbacks.onAchievementUnlocked("spawner_slayer", "毁灭怪源！");
          }

          this.scheduleFullRebuild();
          this.triggerUpdateStats();
          this.checkAchievements();
        } else if (action === "place") {
          // Place block
          // Calculate placing coordinates using hit surface normal vector
          const normal = hit.face!.normal.clone();
          normal.transformDirection(instMesh.matrixWorld); // Adjust to world space coordinates
          const px = bx + Math.round(normal.x);
          const py = by + Math.round(normal.y);
          const pz = bz + Math.round(normal.z);

          // Prevent clipping with player body bounding box
          const pMinX = this.playerPos.x - this.playerWidth / 2;
          const pMaxX = this.playerPos.x + this.playerWidth / 2;
          const pMinY = this.playerPos.y - this.playerHeight / 2;
          const pMaxY = this.playerPos.y + this.playerHeight / 2;
          const pMinZ = this.playerPos.z - this.playerWidth / 2;
          const pMaxZ = this.playerPos.z + this.playerWidth / 2;

          const blockOverlap =
            px >= Math.floor(pMinX) &&
            px <= Math.floor(pMaxX) &&
            py >= Math.floor(pMinY) &&
            py <= Math.floor(pMaxY) &&
            pz >= Math.floor(pMinZ) &&
            pz <= Math.floor(pMaxZ);

          if (!blockOverlap && this.selectedItem && this.selectedItem.blockType !== undefined) {
            const placeType = this.selectedItem.blockType;

            // Chest interaction instead of overlaying blocks
            if (hitBlock === BlockType.CHEST && !this.keys["ShiftLeft"]) {
              const key = this.world.getBlockKey(bx, by, bz);
              let contents = this.world.chests[key];
              if (!contents) {
                this.world.chests[key] = Array(27).fill(null);
                contents = this.world.chests[key];
              }
              audioManager.playChest();
              this.callbacks.onOpenChest(bx, by, bz, contents);
              return;
            }

            // Crafting / Furnace Interaction
            if (hitBlock === BlockType.CRAFTING_TABLE) {
              // Open crafting
              return;
            }

            this.world.setBlock(px, py, pz, placeType);
            audioManager.playPlace();

            // INSTANT show: create temporary block mesh immediately
            this.createTempBlock(px, py, pz, placeType);

            this.stats.blocksPlaced++;
            
            // Consume count in survival
            if (this.currentMode === GameMode.SURVIVAL) {
              this.selectedItem.count--;
              if (this.selectedItem.count <= 0) {
                this.selectedItem = null;
              }
              // Force update UI
            }

            this.scheduleFullRebuild();
            this.triggerUpdateStats();
            this.checkAchievements();
          }
        }
      }
    }
  }

  // Mobs initial load
  private spawnInitialMobs() {
    const mobTypes: ("zombie" | "creeper" | "pig" | "sheep")[] = ["zombie", "creeper", "pig", "sheep"];
    // Distributed spawns across the 10x larger world
    for (let i = 0; i < 35; i++) {
      const type = mobTypes[i % mobTypes.length];
      const mx = 5 + Math.random() * (WORLD_WIDTH - 10);
      const mz = 5 + Math.random() * (WORLD_DEPTH - 10);
      const my = Math.floor(20 + Math.sin(mx * 0.12) * Math.cos(mz * 0.12) * 3) + 1;

      this.spawnMob(type, new THREE.Vector3(mx, my, mz));
    }
  }

  // Async mob spawning - yields between spawns for smooth loading
  public spawnMobsAsync(count: number, onProgress?: (progress: number) => void) {
    const mobTypes: ("zombie" | "creeper" | "pig" | "sheep")[] = ["zombie", "creeper", "pig", "sheep"];
    let spawned = 0;

    const spawnBatch = () => {
      const batchSize = 3;
      for (let i = 0; i < batchSize && spawned < count; i++) {
        const type = mobTypes[spawned % mobTypes.length];
        const mx = 5 + Math.random() * (WORLD_WIDTH - 10);
        const mz = 5 + Math.random() * (WORLD_DEPTH - 10);
        const my = Math.floor(20 + Math.sin(mx * 0.12) * Math.cos(mz * 0.12) * 3) + 1;
        this.spawnMob(type, new THREE.Vector3(mx, my, mz));
        spawned++;
      }

      if (onProgress) {
        onProgress(spawned / count);
      }

      if (spawned < count) {
        requestAnimationFrame(spawnBatch);
      }
    };

    spawnBatch();
  }

  private spawnMob(type: "zombie" | "skeleton" | "creeper" | "spider" | "pig" | "sheep", pos: THREE.Vector3) {
    const group = new THREE.Group();

    // Create a pixelated cubic model representation for mobs
    let bodyColor = 0xff5555;
    let headColor = 0xffaaaa;
    let bodyH = 1.2;
    let bodyW = 0.6;
    let headS = 0.5;

    if (type === "zombie") {
      bodyColor = 0x00a8a8; // Blue-green shirt
      headColor = 0x55aa55; // Green skin
    } else if (type === "creeper") {
      bodyColor = 0x33aa33; // Lime green
      headColor = 0x228822;
      bodyH = 1.4;
      bodyW = 0.5;
    } else if (type === "pig") {
      bodyColor = 0xffaaaa; // Pink pig
      headColor = 0xff8888;
      bodyH = 0.6;
      bodyW = 0.8;
      headS = 0.4;
    } else if (type === "sheep") {
      bodyColor = 0xeeeeee; // White woolly sheep
      headColor = 0xffddcc;
      bodyH = 0.7;
      bodyW = 0.8;
      headS = 0.45;
    }

    const boxGeo = new THREE.BoxGeometry(bodyW, bodyH, bodyW);
    const bodyMat = new THREE.MeshLambertMaterial({ color: bodyColor });
    const bodyMesh = new THREE.Mesh(boxGeo, bodyMat);
    bodyMesh.position.y = bodyH / 2;
    group.add(bodyMesh);

    const headGeo = new THREE.BoxGeometry(headS, headS, headS);
    const headMat = new THREE.MeshLambertMaterial({ color: headColor });
    const headMesh = new THREE.Mesh(headGeo, headMat);
    headMesh.position.y = bodyH + headS / 2;
    group.add(headMesh);

    group.position.copy(pos);
    this.scene.add(group);

    const mob: Mob = {
      id: `mob_${Math.random().toString(36).substr(2, 5)}`,
      type,
      position: pos,
      velocity: new THREE.Vector3(),
      mesh: group,
      hp: type === "zombie" || type === "creeper" ? 20 : 10,
      maxHp: type === "zombie" || type === "creeper" ? 20 : 10,
      isFriendly: type === "pig" || type === "sheep",
      state: "idle",
      timer: 0,
      flashColorTimer: 0
    };

    this.updateMobNameplate(mob);
    this.mobs.push(mob);
  }

  // Render particles
  private spawnBlockParticles(bx: number, by: number, bz: number, blockType: BlockType) {
    const count = 40;
    const centerX = bx + 0.5;
    const centerY = by + 0.5;
    const centerZ = bz + 0.5;

    // Pick vibrant color based on block type
    let col = this.poolColor.set(0x8e8e8e);
    if (blockType === BlockType.GRASS) col.setHex(0x7cb342);
    else if (blockType === BlockType.DIRT) col.setHex(0x8d6e4c);
    else if (blockType === BlockType.SAND || blockType === BlockType.SANDSTONE) col.setHex(0xf5d76e);
    else if (blockType === BlockType.WOOD || blockType === BlockType.PLANK) col.setHex(0xa0724e);
    else if (blockType === BlockType.LEAVES) col.setHex(0x4caf50);
    else if (blockType === BlockType.WATER) col.setHex(0x42a5f5);
    else if (blockType === BlockType.LAVA) col.setHex(0xff7043);
    else if (blockType === BlockType.DIAMOND_ORE) col.setHex(0x00e5ff);
    else if (blockType === BlockType.STONE) col.setHex(0x9e9e9e);

    // Outer burst ring - fast outward particles
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI - Math.PI / 2;
      const speed = 0.18 + Math.random() * 0.22;
      this.particles.push({
        position: new THREE.Vector3(centerX, centerY, centerZ),
        velocity: new THREE.Vector3(
          Math.cos(phi) * Math.cos(angle) * speed,
          Math.sin(phi) * speed + 0.06,
          Math.cos(phi) * Math.sin(angle) * speed
        ),
        color: col.clone().multiplyScalar(0.6 + Math.random() * 0.5),
        size: 0.12 + Math.random() * 0.14,
        life: 0,
        maxLife: 18 + Math.floor(Math.random() * 16),
        gravity: -0.008
      });
    }

    // Inner dust cloud - slower, smaller particles that linger
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * 0.4;
      this.particles.push({
        position: new THREE.Vector3(
          centerX + Math.cos(angle) * dist,
          centerY + Math.random() * 0.3,
          centerZ + Math.sin(angle) * dist
        ),
        velocity: new THREE.Vector3(
          Math.cos(angle) * (0.04 + Math.random() * 0.08),
          Math.random() * 0.06 + 0.02,
          Math.sin(angle) * (0.04 + Math.random() * 0.08)
        ),
        color: col.clone().multiplyScalar(0.5 + Math.random() * 0.3),
        size: 0.06 + Math.random() * 0.08,
        life: 0,
        maxLife: 25 + Math.floor(Math.random() * 20),
        gravity: -0.003
      });
    }
  }

  private spawnPlacementParticles(px: number, py: number, pz: number) {
    const col = new THREE.Color(0xeeeeee);
    for (let i = 0; i < 8; i++) {
      this.particles.push({
        position: new THREE.Vector3(px + 0.5, py + 0.1, pz + 0.5),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.05,
          Math.random() * 0.05,
          (Math.random() - 0.5) * 0.05
        ),
        color: col,
        size: 0.08,
        life: 0,
        maxLife: 15,
        gravity: -0.001
      });
    }
  }

  private spawnLevelUpParticles(bx: number, by: number, bz: number) {
    const count = 40;
    for (let i = 0; i < count; i++) {
      const col = new THREE.Color().setHSL(Math.random(), 1.0, 0.6);
      this.particles.push({
        position: new THREE.Vector3(bx + 0.5, by + 0.5, bz + 0.5),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.25,
          Math.random() * 0.3,
          (Math.random() - 0.5) * 0.25
        ),
        color: col,
        size: 0.12,
        life: 0,
        maxLife: 45 + Math.floor(Math.random() * 20),
        gravity: -0.004
      });
    }
  }

  // --- CORE GAME LOOP ANIMATION AND SIMULATION ---
  private animate() {
    requestAnimationFrame(() => this.animate());
    this.frameCount++;

    // 1. Time / Day Cycle Progression
    this.dayTime += 0.0001;
    if (this.dayTime > 1) this.dayTime = 0;

    // Use pooled colors instead of new allocations
    const skyCol = this.poolColor.set(0xcce0ff);
    let lightIntensity = 0.8;
    let ambientIntensity = 0.4;
    let fogDensity = 0.015;

    if (this.dayTime > 0.45 && this.dayTime < 0.55) {
      const ratio = (this.dayTime - 0.45) * 10;
      skyCol.lerpColors(this.poolColor.set(0xcce0ff), this.poolColor.set(0xfd5e53), ratio);
      lightIntensity = 0.8 - ratio * 0.6;
    } else if (this.dayTime >= 0.55 && this.dayTime <= 0.85) {
      skyCol.setHex(0x050510);
      lightIntensity = 0.15;
      ambientIntensity = 0.15;
    } else if (this.dayTime > 0.85 && this.dayTime < 0.95) {
      const ratio = (this.dayTime - 0.85) * 10;
      skyCol.lerpColors(this.poolColor.set(0x050510), this.poolColor.set(0xcce0ff), ratio);
      lightIntensity = 0.15 + ratio * 0.65;
      ambientIntensity = 0.15 + ratio * 0.25;
    }

    // --- WEATHER OVERRIDES ---
    if (this.currentWeather === "rain") {
      skyCol.lerp(this.poolColor.set(0x3e4554), 0.75);
      lightIntensity *= 0.45;
      ambientIntensity *= 0.7;
      fogDensity = 0.028;
    } else if (this.currentWeather === "snow") {
      skyCol.lerp(this.poolColor.set(0x9fa9ba), 0.65);
      lightIntensity *= 0.55;
      ambientIntensity *= 1.1;
      fogDensity = 0.024;
    }

    // Adjust environment based on player height
    if (this.playerPos.y < 14) {
      skyCol.setHex(0x020202);
      this.scene.fog!.color.setHex(0x020202);
      (this.scene.fog as THREE.FogExp2).density = 0.045;
      this.ambientLight.intensity = 0.08;
      this.dirLight.intensity = 0.02;
    } else {
      this.scene.background = skyCol;
      this.scene.fog!.color.copy(skyCol);
      (this.scene.fog as THREE.FogExp2).density = fogDensity;
      this.ambientLight.intensity = ambientIntensity;
      this.dirLight.intensity = lightIntensity;
    }

    // 2. Physics & Player Movement
    this.updatePlayerMovement();

    // 2a. Attack cooldown tick
    if (this.attackCooldown > 0) {
      this.attackCooldown -= 0.016;
    }

    // 2b. Nearby mob transparency (prevent view obstruction)
    this.updateMobTransparency();

    // 3. Entity and Mob AI updates
    this.updateMobs();

    // 4. Particle Physics (skip if no particles)
    if (this.particles.length > 0) {
      this.updateParticles();
    }

    // 4a. Dropped Items physics
    if (this.droppedItems.length > 0) {
      this.updateDroppedItems(0.016);
    }

    // 4b. Weather Ticks (skip in clear weather after timer)
    if (this.currentWeather !== "clear" || this.weatherParticlesData.length > 0) {
      this.updateWeather();
    }

    // 4c. Night Zombie Spawning
    this.updateZombieSpawning(0.016);

    // 4d. Nearby Zombies HUD (throttled to every 15 frames)
    if (this.frameCount % 15 === 0) {
      this.updateNearbyZombiesHUD();
    }

    // 5. Update targeted block outline (use pooled raycaster)
    this.updateTargetBlockOutline();

    // 6. Structure discovery (throttled to every 30 frames)
    if (this.frameCount % 30 === 0) {
      this.world.checkStructureDiscovery(
        this.playerPos.x,
        this.playerPos.y,
        this.playerPos.z,
        (structId) => {
          const found = this.world.structures.find((s) => s.id === structId);
          if (found) {
            audioManager.playLevelUp();
            this.callbacks.onStructureDiscovered(found.name, found.icon);
            this.spawnLevelUpParticles(this.playerPos.x, this.playerPos.y - 1, this.playerPos.z);
            this.stats.structuresDiscovered++;
            this.triggerUpdateStats();
            this.checkAchievements();
          }
        }
      );
    }

    // 7. Core Three.js render call
    this.renderView();
  }

  // Standard AABB Voxel physics collision resolver
  private updatePlayerMovement() {
    const isUnderLiquid = this.world.checkLiquid(this.playerPos.x, this.playerPos.y, this.playerPos.z);
    const isWater = isUnderLiquid === BlockType.WATER;
    const isLava = isUnderLiquid === BlockType.LAVA;

    // Gravity application
    if (!this.isFlying) {
      if (isWater) {
        this.playerVel.y += -0.003;
        if (this.playerVel.y < -0.04) this.playerVel.y = -0.04;
      } else if (isLava) {
        this.playerVel.y += -0.001;
        if (this.playerVel.y < -0.02) this.playerVel.y = -0.02;
      } else {
        const gravityVal = this.activeMods.superJump ? -0.007 : -0.015;
        this.playerVel.y += gravityVal;
        if (this.playerVel.y < -0.4) this.playerVel.y = -0.4;
      }
    }

    // Keyboard translation using pooled vectors
    const forwardVec = this.poolVec3_forward.set(0, 0, -1).applyAxisAngle(this.poolVec3_up.set(0, 1, 0), this.cameraYaw);
    const sideVec = this.poolVec3_side.set(1, 0, 0).applyAxisAngle(this.poolVec3_up.set(0, 1, 0), this.cameraYaw);

    let speedMultiplier = (this.keys["ShiftLeft"] ? 0.4 : 1.0) * (isUnderLiquid !== BlockType.AIR ? 0.5 : 1.0);
    if (this.activeMods.speedHacks) {
      speedMultiplier *= 2.5;
    }
    const finalSpeed = this.playerSpeed * speedMultiplier;

    const moveDir = this.poolVec3_moveDir.set(0, 0, 0);
    if (this.keys["KeyW"]) moveDir.add(forwardVec);
    if (this.keys["KeyS"]) moveDir.add(this.poolVec3_temp.copy(forwardVec).negate());
    if (this.keys["KeyA"]) moveDir.add(this.poolVec3_temp2.copy(sideVec).negate());
    if (this.keys["KeyD"]) moveDir.add(sideVec);

    moveDir.normalize().multiplyScalar(finalSpeed);

    this.playerVel.x = moveDir.x;
    this.playerVel.z = moveDir.z;

    // Flying / swim controls
    if (this.isFlying) {
      if (this.keys["Space"]) this.playerVel.y = 0.15;
      else if (this.keys["ShiftLeft"]) this.playerVel.y = -0.15;
      else this.playerVel.y = 0;
    } else {
      if (this.keys["Space"]) {
        if (this.isGrounded) {
          this.playerVel.y = this.activeMods.superJump ? 0.46 : 0.26;
          this.isGrounded = false;
        } else if (isWater || isLava) {
          this.playerVel.y = 0.06;
        }
      }
    }

    // CLIMB LADDERS
    const curBlockFeet = this.world.getBlock(this.playerPos.x, this.playerPos.y - 0.5, this.playerPos.z);
    if (curBlockFeet === BlockType.LADDER) {
      this.isGrounded = true;
      if (this.keys["KeyW"]) this.playerVel.y = 0.08;
      else if (this.keys["KeyS"]) this.playerVel.y = -0.08;
      else this.playerVel.y = 0;
    }

    // Resolve separate collisions X, Z, then Y to avoid micro-snapping clipping bugs
    // Step 1: X axis
    const prevY = this.playerPos.y; // Keep vertical height safe
    this.playerPos.x += this.playerVel.x;
    if (this.checkGridCollisions()) {
      this.playerPos.x -= this.playerVel.x;
    }

    // Step 2: Z axis
    this.playerPos.z += this.playerVel.z;
    if (this.checkGridCollisions()) {
      this.playerPos.z -= this.playerVel.z;
    }

    // Step 3: Y vertical axis
    const oldY = this.playerPos.y;
    this.playerPos.y += this.playerVel.y;
    if (this.checkGridCollisions()) {
      if (this.playerVel.y < 0) {
        // Landed on floor
        this.isGrounded = true;

        // Damage calculation from high falls in survival mode
        if (this.currentMode === GameMode.SURVIVAL) {
          const fallDistance = oldY - this.playerPos.y;
          if (fallDistance > 3.5) {
            const damage = Math.floor(fallDistance - 3);
            this.takeDamage(damage);
          }
        }
      }
      this.playerPos.y -= this.playerVel.y;
      this.playerVel.y = 0;
    } else {
      if (this.playerVel.y !== 0) {
        this.isGrounded = false;
      }
    }

    // --- TIMED LIQUIDS SURVIVAL EVENTS ---
    if (this.currentMode === GameMode.SURVIVAL) {
      const isDrowning = isWater && this.playerPos.y >= SEA_LEVEL - 0.4 && !this.permanentWaterBreath;
      // Drowning
      if (isWater && !this.permanentWaterBreath) {
        this.waterBreathCooldown += 0.016;
        if (this.waterBreathCooldown > 1.5) {
          this.waterBreathCooldown = 0;
          this.breath = Math.max(0, this.breath - 1);
          if (this.breath <= 0) {
            this.takeDamage(1);
          }
        }
      } else {
        this.breath = 10;
        this.waterBreathCooldown = 0;
      }

      // Lava burns
      if (isLava) {
        this.lavaDamageTimer += 0.016;
        if (this.lavaDamageTimer > 0.5) {
          this.lavaDamageTimer = 0;
          this.takeDamage(4);
        }
      }

      // Natural Hunger depletion & auto-regen
      this.hungerTimer += 0.016;
      if (this.hungerTimer > 8.0) {
        this.hungerTimer = 0;
        this.hunger = Math.max(0, this.hunger - 1);
        if (this.hunger <= 0) {
          this.takeDamage(1);
        }
      }

      // Active Mods: Titan Regen health regeneration
      if (this.activeMods.regenMod && this.hp < 20) {
        (this as any).modHealTimer = ((this as any).modHealTimer || 0) + 0.016;
        if ((this as any).modHealTimer > 1.5) { // Heal 1 HP every 1.5 seconds!
          (this as any).modHealTimer = 0;
          this.hp = Math.min(20, this.hp + 1);
          this.triggerUpdateStats();
        }
      }

      // Auto healing if full hunger
      if (this.hunger >= 18 && this.hp < 20) {
        (this as any).healTimer = ((this as any).healTimer || 0) + 0.016;
        if ((this as any).healTimer > 4.0) {
          (this as any).healTimer = 0;
          this.hp = Math.min(20, this.hp + 1);
          this.triggerUpdateStats();
        }
      }
    }
  }

  // Box-to-Box collision checks
  private checkGridCollisions(): boolean {
    if (this.currentMode === GameMode.CREATIVE && this.isFlying) return false;

    const minX = Math.floor(this.playerPos.x - this.playerWidth / 2);
    const maxX = Math.floor(this.playerPos.x + this.playerWidth / 2);
    const minY = Math.floor(this.playerPos.y - this.playerHeight / 2);
    const maxY = Math.floor(this.playerPos.y + this.playerHeight / 2);
    const minZ = Math.floor(this.playerPos.z - this.playerWidth / 2);
    const maxZ = Math.floor(this.playerPos.z + this.playerWidth / 2);

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          const block = this.world.getBlock(x, y, z);
          // Only collide against SOLID block types (exclude air, water, lava, ladders, torches)
          if (
            block !== BlockType.AIR &&
            block !== BlockType.WATER &&
            block !== BlockType.LAVA &&
            block !== BlockType.LADDER &&
            block !== BlockType.TORCH
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  // Update voxel mob units behaviors
  private updateMobs() {
    const dt = 0.016;
    const deadMobIndices: number[] = [];

    this.mobs.forEach((mob, i) => {
      mob.timer += dt;

      // Simple physics (gravity for mobs)
      mob.velocity.y += -0.015;
      if (mob.velocity.y < -0.3) mob.velocity.y = -0.3;

      // Burn zombies in daylight on the surface
      const isDay = this.dayTime < 0.45 || this.dayTime > 0.95;
      if (isDay && mob.type === "zombie" && mob.position.y >= 16) {
        const tx = Math.max(0, Math.min(WORLD_WIDTH - 1, Math.floor(mob.position.x)));
        const ty = Math.max(0, Math.min(WORLD_HEIGHT - 1, Math.floor(mob.position.y + 1.8)));
        const tz = Math.max(0, Math.min(WORLD_DEPTH - 1, Math.floor(mob.position.z)));
        const blockAbove = this.world.getBlock(tx, ty, tz);
        if (blockAbove === BlockType.AIR) {
          mob.hp -= 3.0 * dt; // lose ~3 HP per second
          this.updateMobNameplate(mob);
          mob.flashColorTimer = 0.15;
          mob.mesh.children.forEach((mesh) => {
            const m = mesh as THREE.Mesh;
            if (m.material) {
              (m.material as THREE.MeshLambertMaterial).emissive.setHex(0xff3300);
            }
          });
          if (Math.random() < 0.1) {
            this.spawnBlockParticles(mob.position.x, mob.position.y + 0.5, mob.position.z, BlockType.LAVA);
          }
        }
      }

      // Check if mob is dead
      if (mob.hp <= 0) {
        this.handleMobDeath(mob);
        deadMobIndices.push(i);
        return;
      }

      // AI decision state machines
      const distToPlayer = mob.position.distanceTo(this.playerPos);

      // Flash red timer
      if (mob.flashColorTimer > 0) {
        mob.flashColorTimer -= dt;
        if (mob.flashColorTimer <= 0) {
          mob.mesh.children.forEach((mesh) => {
            const m = mesh as THREE.Mesh;
            if (m.material) {
              (m.material as THREE.MeshLambertMaterial).emissive.setHex(0x000000);
              (m.material as THREE.MeshLambertMaterial).emissiveIntensity = 0.3;
            }
          });
        }
      }

      if (mob.isFriendly) {
        // Pig/Sheep wander randomly
        if (mob.timer > 3.0) {
          mob.timer = 0;
          if (Math.random() > 0.5) {
            mob.velocity.x = (Math.random() - 0.5) * 0.04;
            mob.velocity.z = (Math.random() - 0.5) * 0.04;
          } else {
            mob.velocity.x = 0;
            mob.velocity.z = 0;
          }
        }
      } else {
        // Monster aggro chase behavior
        if (distToPlayer < 12.0) {
          mob.state = "chase";
          const dir = new THREE.Vector3().subVectors(this.playerPos, mob.position);
          dir.y = 0;
          dir.normalize();

          // Move speed
          mob.velocity.x = dir.x * 0.035;
          mob.velocity.z = dir.z * 0.035;

          // Hissing countdown for Creepers
          if (mob.type === "creeper" && distToPlayer < 2.0) {
            if (!(mob as any).isHissing) {
              (mob as any).isHissing = true;
              audioManager.playTNTFizz();
              (mob as any).hissTime = 0;
            }
            
            (mob as any).hissTime += dt;
            // flash creeper red/white
            const flash = Math.sin((mob as any).hissTime * 15) * 0.5 + 0.5;
            mob.mesh.children.forEach((mesh) => {
              const m = mesh as THREE.Mesh;
              (m.material as THREE.MeshLambertMaterial).emissive.setHSL(0, 1, flash * 0.5);
            });

            if ((mob as any).hissTime > 1.2) {
              // Creeper Explodes!
              this.triggerCreeperExplosion(mob.position);
              // Remove mob
              this.scene.remove(mob.mesh);
              deadMobIndices.push(i);
              return;
            }
          } else {
            if ((mob as any).isHissing) {
              (mob as any).isHissing = false;
              // Reset flashing
              mob.mesh.children.forEach((mesh) => {
                const m = mesh as THREE.Mesh;
                (m.material as THREE.MeshLambertMaterial).emissive.setHex(0x000000);
              });
            }
          }

          // Damage player on touch
          if (distToPlayer < 1.2 && mob.type !== "creeper") {
            if (!(mob as any).damageCooldown || (mob as any).damageCooldown <= 0) {
              (mob as any).damageCooldown = 1.0;
              this.takeDamage(3);
            }
          }
        } else {
          mob.state = "idle";
          if (mob.timer > 3.0) {
            mob.timer = 0;
            mob.velocity.x = (Math.random() - 0.5) * 0.02;
            mob.velocity.z = (Math.random() - 0.5) * 0.02;
          }
        }
      }

      if ((mob as any).damageCooldown && (mob as any).damageCooldown > 0) {
        (mob as any).damageCooldown -= dt;
      }

      // Move mob coordinates and resolve collisions with terrain
      // Skip detailed collision for mobs very far from player (>32 blocks)
      const needsCollision = distToPlayer < 32;
      if (needsCollision) {
        mob.position.x += mob.velocity.x;
        if (this.checkMobCollisions(mob.position)) mob.position.x -= mob.velocity.x;

        mob.position.z += mob.velocity.z;
        if (this.checkMobCollisions(mob.position)) mob.position.z -= mob.velocity.z;

        mob.position.y += mob.velocity.y;
        if (this.checkMobCollisions(mob.position)) {
          mob.position.y -= mob.velocity.y;
          if (mob.velocity.y < 0) {
            if (mob.velocity.x !== 0 || mob.velocity.z !== 0) {
              mob.velocity.y = 0.2;
            } else {
              mob.velocity.y = 0;
            }
          }
        }
      } else {
        // Simple movement without collision for distant mobs
        mob.position.x += mob.velocity.x;
        mob.position.z += mob.velocity.z;
        mob.position.y += mob.velocity.y;
      }

      // Update mesh transforms
      mob.mesh.position.copy(mob.position);
      // Look direction
      if (mob.velocity.x !== 0 || mob.velocity.z !== 0) {
        const angle = Math.atan2(mob.velocity.x, mob.velocity.z);
        mob.mesh.rotation.y = angle;
      }
    });

    // Remove dead mobs from registry
    if (deadMobIndices.length > 0) {
      this.mobs = this.mobs.filter((_, idx) => !deadMobIndices.includes(idx));
      this.updateNearbyZombiesHUD();
    }
  }

  private checkMobCollisions(pos: THREE.Vector3): boolean {
    const mw = 0.5;
    const mh = 1.2;
    const minX = Math.floor(pos.x - mw / 2);
    const maxX = Math.floor(pos.x + mw / 2);
    const minY = Math.floor(pos.y);
    const maxY = Math.floor(pos.y + mh);
    const minZ = Math.floor(pos.z - mw / 2);
    const maxZ = Math.floor(pos.z + mw / 2);

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          const block = this.world.getBlock(x, y, z);
          if (
            block !== BlockType.AIR &&
            block !== BlockType.WATER &&
            block !== BlockType.LAVA &&
            block !== BlockType.LADDER
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  // Creeper explosion terrain breaking
  private triggerCreeperExplosion(pos: THREE.Vector3) {
    audioManager.playExplosion();
    const bx = Math.round(pos.x);
    const by = Math.round(pos.y);
    const bz = Math.round(pos.z);

    const radius = 3;
    const explodedBlocks: { x: number; y: number; z: number; type: BlockType }[] = [];

    for (let x = bx - radius; x <= bx + radius; x++) {
      for (let y = by - radius; y <= by + radius; y++) {
        for (let z = bz - radius; z <= bz + radius; z++) {
          const dist = pos.distanceTo(new THREE.Vector3(x, y, z));
          if (dist <= radius) {
            const type = this.world.getBlock(x, y, z);
            if (type !== BlockType.AIR) {
              explodedBlocks.push({ x, y, z, type });
              this.world.setBlock(x, y, z, BlockType.AIR);
            }
          }
        }
      }
    }

    // Damage player if within range
    const distToPlayer = pos.distanceTo(this.playerPos);
    if (distToPlayer <= radius * 1.5 && this.currentMode === GameMode.SURVIVAL) {
      const damage = Math.floor((radius * 1.5 - distToPlayer) * 5);
      this.takeDamage(damage);
    }

    // Exploding smoke particle mesh
    explodedBlocks.forEach((b) => {
      this.spawnBlockParticles(b.x, b.y, b.z, b.type);
    });

    // Ring smoke puffs
    for (let i = 0; i < 30; i++) {
      this.particles.push({
        position: pos.clone(),
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 0.35,
          Math.random() * 0.3 + 0.1,
          (Math.random() - 0.5) * 0.35
        ),
        color: new THREE.Color(0x555555),
        size: 0.3 + Math.random() * 0.2,
        life: 0,
        maxLife: 40 + Math.floor(Math.random() * 20),
        gravity: 0.001
      });
    }

    this.scheduleFullRebuild();
    this.triggerUpdateStats();
  }

  // Attack closest mob in front of player
  public attackMob() {
    // Cooldown check
    if (this.attackCooldown > 0) return;
    this.attackCooldown = 0.4;

    const swordRange = 3.0;
    const forwardVec = this.poolVec3_forward.set(0, 0, -1)
      .applyEuler(new THREE.Euler(this.cameraPitch, this.cameraYaw, 0));

    // Find the closest mob in front of player (wider angle, more forgiving)
    let targetedMob: Mob | null = null;
    let minDist = swordRange;

    this.mobs.forEach((mob) => {
      const dist = this.playerPos.distanceTo(mob.position);
      if (dist < minDist) {
        const toMob = this.poolVec3_temp2
          .set(mob.position.x - this.playerPos.x, mob.position.y - this.playerPos.y, mob.position.z - this.playerPos.z)
          .normalize();
        const dot = forwardVec.dot(toMob);
        if (dot > 0.5) { // wider angle: was 0.8
          targetedMob = mob;
          minDist = dist;
        }
      }
    });

    if (targetedMob) {
      const mob = targetedMob as Mob;
      audioManager.playHit();

      // Flash mob WHITE (more visible than red)
      mob.flashColorTimer = 0.2;
      mob.mesh.children.forEach((mesh) => {
        const m = mesh as THREE.Mesh;
        if (m.material) {
          (m.material as THREE.MeshLambertMaterial).emissive.setHex(0xffffff);
          (m.material as THREE.MeshLambertMaterial).emissiveIntensity = 1.5;
        }
      });

      // Hit spark particles at impact point
      this.spawnHitSparks(mob.position);

      let damage = this.selectedItem && this.selectedItem.strength ? this.selectedItem.strength : 2;

      // Active Mods: Lightning Strike Mod
      if (this.activeMods.lightningStrike) {
        this.summonLightning(mob.position);
        damage += 8;
      }

      mob.hp -= damage;
      this.updateMobNameplate(mob);

      // Strong knockback
      const knockVec = this.poolVec3_temp
        .set(mob.position.x - this.playerPos.x, 0, mob.position.z - this.playerPos.z)
        .normalize()
        .multiplyScalar(0.22);
      mob.velocity.add(knockVec);
      mob.velocity.y = 0.2;

      if (mob.hp <= 0) {
        // Kill explosion effect
        this.spawnKillExplosion(mob.position);
        this.handleMobDeath(mob);
        this.mobs = this.mobs.filter((m) => m.id !== mob.id);
        this.stats.mobsKilled++;
        this.triggerUpdateStats();
        this.checkAchievements();
      }

      this.updateNearbyZombiesHUD();
    } else {
      // Swipe air - subtle feedback
      audioManager.playBreak(BlockType.WOOD);
    }
  }

  // Hit impact sparks at mob position
  private spawnHitSparks(pos: THREE.Vector3) {
    const count = 12;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.5;
      const speed = 0.12 + Math.random() * 0.15;
      this.particles.push({
        position: new THREE.Vector3(pos.x, pos.y + 0.8, pos.z),
        velocity: new THREE.Vector3(
          Math.cos(phi) * Math.cos(angle) * speed,
          Math.sin(phi) * speed + 0.04,
          Math.cos(phi) * Math.sin(angle) * speed
        ),
        color: new THREE.Color(1, 1, 0.8 + Math.random() * 0.2),
        size: 0.08 + Math.random() * 0.06,
        life: 0,
        maxLife: 12 + Math.floor(Math.random() * 8),
        gravity: -0.005
      });
    }
  }

  // Kill explosion ring at mob death position
  private spawnKillExplosion(pos: THREE.Vector3) {
    const count = 20;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const speed = 0.2 + Math.random() * 0.15;
      this.particles.push({
        position: new THREE.Vector3(pos.x, pos.y + 0.8, pos.z),
        velocity: new THREE.Vector3(
          Math.cos(angle) * speed,
          Math.random() * 0.2 + 0.05,
          Math.sin(angle) * speed
        ),
        color: new THREE.Color().setHSL(0.05 + Math.random() * 0.15, 1, 0.5 + Math.random() * 0.3),
        size: 0.1 + Math.random() * 0.12,
        life: 0,
        maxLife: 20 + Math.floor(Math.random() * 10),
        gravity: -0.006
      });
    }
  }

  // Make nearby mobs translucent so they don't block player view
  private updateMobTransparency() {
    this.mobs.forEach((mob) => {
      const dist = this.playerPos.distanceTo(mob.position);
      const targetOpacity = dist < 1.8 ? 0.3 : 1.0;

      mob.mesh.children.forEach((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.material) {
          const mat = mesh.material as THREE.MeshLambertMaterial;
          // Smooth transition
          mat.opacity = mat.opacity !== undefined
            ? mat.opacity + (targetOpacity - mat.opacity) * 0.15
            : targetOpacity;
          mat.transparent = mat.opacity < 0.95;
        }
      });
    });
  }

  // Particle System Update (only when particles exist)
  private updateParticles() {
    const posAttr = this.particleGeometry.getAttribute("position") as THREE.BufferAttribute;
    const colAttr = this.particleGeometry.getAttribute("color") as THREE.BufferAttribute;

    const positions = posAttr.array as Float32Array;
    const colors = colAttr.array as Float32Array;

    let idx = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life++;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }

      p.velocity.y += p.gravity;
      p.position.add(p.velocity);

      if (idx < 500) {
        const offset = idx * 3;
        positions[offset] = p.position.x;
        positions[offset + 1] = p.position.y;
        positions[offset + 2] = p.position.z;

        colors[offset] = p.color.r;
        colors[offset + 1] = p.color.g;
        colors[offset + 2] = p.color.b;
        idx++;
      }
    }

    // Clear remaining slots
    for (let i = idx; i < 500; i++) {
      const offset = i * 3;
      positions[offset] = 0;
      positions[offset + 1] = -1000;
      positions[offset + 2] = 0;
      colors[offset] = 0;
      colors[offset + 1] = 0;
      colors[offset + 2] = 0;
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  private mineAdjacentSameBlocks(startX: number, startY: number, startZ: number, blockType: BlockType) {
    const queue: [number, number, number][] = [[startX, startY, startZ]];
    const visited = new Set<string>();
    visited.add(`${startX},${startY},${startZ}`);
    let minedCount = 0;
    const maxMined = 24;

    while (queue.length > 0 && minedCount < maxMined) {
      const [cx, cy, cz] = queue.shift()!;
      
      const dirs = [
        [1, 0, 0], [-1, 0, 0],
        [0, 1, 0], [0, -1, 0],
        [0, 0, 1], [0, 0, -1]
      ];

      for (const [dx, dy, dz] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        const nz = cz + dz;
        const key = `${nx},${ny},${nz}`;
        
        if (!visited.has(key)) {
          visited.add(key);
          const adjacentBlock = this.world.getBlock(nx, ny, nz);
          if (adjacentBlock === blockType) {
            this.world.setBlock(nx, ny, nz, BlockType.AIR);
            this.spawnBlockParticles(nx, ny, nz, blockType);
            minedCount++;
            this.stats.blocksMined++;
            
            if (blockType === BlockType.DIAMOND_ORE) {
              this.stats.diamondsCollected++;
              this.spawnLevelUpParticles(nx, ny, nz);
              audioManager.playLevelUp();
            }
            
            queue.push([nx, ny, nz]);
          }
        }
      }
    }
  }

  private summonLightning(pos: THREE.Vector3) {
    audioManager.playLevelUp(); // High pitch chime as thunder clap!
    
    // Create random lightning segments
    const points: THREE.Vector3[] = [];
    const segments = 12;
    const startY = pos.y + 35;
    
    points.push(new THREE.Vector3(pos.x, startY, pos.z));
    for (let i = 1; i < segments; i++) {
      const ratio = i / segments;
      const currentY = startY - (startY - pos.y) * ratio;
      const dx = (Math.random() - 0.5) * 1.5;
      const dz = (Math.random() - 0.5) * 1.5;
      points.push(new THREE.Vector3(pos.x + dx, currentY, pos.z + dz));
    }
    points.push(pos.clone());

    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: 0x55ffff,
      transparent: true,
      opacity: 1.0
    });
    
    const line = new THREE.Line(geometry, material);
    this.scene.add(line);

    // Glowing yellow/white cylinder
    const cylGeo = new THREE.CylinderGeometry(0.15, 0.35, 35, 4);
    const cylMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.8
    });
    const cyl = new THREE.Mesh(cylGeo, cylMat);
    cyl.position.set(pos.x, pos.y + 17.5, pos.z);
    this.scene.add(cyl);

    // Spawn electrical sparks
    for (let i = 0; i < 15; i++) {
      const vx = (Math.random() - 0.5) * 4.0;
      const vy = Math.random() * 8.0;
      const vz = (Math.random() - 0.5) * 4.0;
      this.particles.push({
        position: pos.clone(),
        velocity: new THREE.Vector3(vx, vy, vz),
        color: new THREE.Color(0xffff55),
        size: 0.25 + Math.random() * 0.2,
        life: 0.6 + Math.random() * 0.4,
        maxLife: 1.0,
        gravity: 0.15
      });
    }

    // Fade out and remove
    let t = 0;
    const fade = () => {
      t += 0.016;
      if (t < 0.25) {
        material.opacity = 1.0 - t / 0.25;
        cylMat.opacity = 0.8 * (1.0 - t / 0.25);
        requestAnimationFrame(fade);
      } else {
        this.scene.remove(line);
        this.scene.remove(cyl);
        geometry.dispose();
        material.dispose();
        cylGeo.dispose();
        cylMat.dispose();
      }
    };
    fade();
  }

  private handleMobDeath(mob: Mob) {
    this.spawnBlockParticles(mob.position.x, mob.position.y + 0.5, mob.position.z, BlockType.LAVA); // splash red particles
    this.scene.remove(mob.mesh);
    this.spawnMobDrops(mob);
  }

  private spawnMobDrops(mob: Mob) {
    if (mob.type === "zombie") {
      // 1. Rotten flesh (60% chance)
      if (Math.random() < 0.6) {
        this.spawnDroppedItem({
          id: "rotten_flesh",
          name: "腐肉",
          type: "food",
          count: 1,
          maxCount: 64,
          icon: "🥩",
          healing: 2,
          description: "僵尸掉落的腐烂肉质，紧急时刻可以食用。"
        }, mob.position);
      }
      // 2. Iron ingot (20% chance)
      if (Math.random() < 0.2) {
        this.spawnDroppedItem({
          id: "iron_ingot",
          name: "铁锭",
          type: "material",
          count: 1,
          maxCount: 64,
          icon: "🪙",
          description: "坚硬耐磨的金属铁锭，是制作高级铁器、防具的基石。"
        }, mob.position);
      }
      // 3. Carrot (10% chance)
      if (Math.random() < 0.1) {
        this.spawnDroppedItem({
          id: "carrot",
          name: "胡萝卜",
          type: "food",
          count: 1,
          maxCount: 64,
          icon: "🥕",
          healing: 3,
          description: "新鲜爽脆的胡萝卜。"
        }, mob.position);
      }
    } else if (mob.type === "creeper") {
      // Gunpowder (50% chance)
      if (Math.random() < 0.5) {
        this.spawnDroppedItem({
          id: "gunpowder",
          name: "火药",
          type: "material",
          count: 1,
          maxCount: 64,
          icon: "💥",
          description: "不稳定的易爆黑色火药，可用于合成TNT炸药。"
        }, mob.position);
      }
    } else if (mob.type === "pig") {
      // Porkchop (75% chance)
      if (Math.random() < 0.75) {
        this.spawnDroppedItem({
          id: "raw_porkchop",
          name: "生猪肉",
          type: "food",
          count: 1,
          maxCount: 64,
          icon: "🥩",
          healing: 3,
          description: "肥美多汁的生猪肉。"
        }, mob.position);
      }
    } else if (mob.type === "sheep") {
      // Wool (75% chance)
      if (Math.random() < 0.75) {
        this.spawnDroppedItem({
          id: "wool",
          name: "羊毛",
          type: "material",
          count: 1,
          maxCount: 64,
          icon: "🐏",
          description: "松软保暖的羊毛，可用来装饰或制作睡床。"
        }, mob.position);
      }
    }
  }

  private createDroppedItemMesh(item: Item): THREE.Group {
    const group = new THREE.Group();
    
    // Create an emoji billboard sprite
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, 128, 128);
    
    // Draw nice shadow/glowing background circles for premium look
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.beginPath();
    ctx.arc(64, 64, 45, 0, Math.PI * 2);
    ctx.fill();
    
    // Draw outer pixel border
    ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.font = "72px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(item.icon, 64, 64);
    
    const texture = new THREE.CanvasTexture(canvas);
    const spriteMaterial = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(spriteMaterial);
    sprite.scale.set(0.6, 0.6, 1);
    group.add(sprite);
    
    return group;
  }

  private spawnDroppedItem(item: Item, pos: THREE.Vector3) {
    const group = this.createDroppedItemMesh(item);
    // slightly randomize spawn position so items scatter
    const scatterPos = pos.clone().add(new THREE.Vector3(
      (Math.random() - 0.5) * 0.6,
      0.1,
      (Math.random() - 0.5) * 0.6
    ));
    group.position.copy(scatterPos);
    this.scene.add(group);
    
    this.droppedItems.push({
      id: `drop_${Math.random().toString(36).substring(2, 7)}`,
      item,
      position: scatterPos,
      mesh: group,
      baseY: scatterPos.y,
      age: 0
    });
  }

  private updateDroppedItems(dt: number) {
    const time = performance.now() * 0.003;
    const collectedIds: string[] = [];

    this.droppedItems.forEach((drop) => {
      drop.age += dt;

      // 1. Hover up & down
      drop.mesh.position.y = drop.baseY + Math.sin(time + drop.position.x * 2.0) * 0.12 + 0.25;

      // 2. Rotate around Y
      drop.mesh.rotation.y += 1.5 * dt;

      // 3. Distance check
      const dist = this.playerPos.distanceTo(drop.position);

      // Magnetic pull (vacuum effect) within 2.5 blocks range
      if (dist < 2.5) {
        // Accelerate pull speed as it gets closer
        const pullSpeed = Math.max(3.0, (2.5 - dist) * 6.0);
        const dir = new THREE.Vector3().subVectors(this.playerPos, drop.position);
        // We only care about general direction, pull Y slightly down to player feet height
        dir.y -= 0.5;
        dir.normalize();

        drop.position.addScaledVector(dir, pullSpeed * dt);
        // Sync mesh position
        drop.mesh.position.copy(drop.position);
        drop.baseY = drop.position.y;
      }

      // Collect if very close
      if (dist < 0.8) {
        // Attempt pickup callback
        if (this.callbacks.onItemPickup) {
          const success = this.callbacks.onItemPickup(drop.item);
          if (success) {
            audioManager.playLevelUp(); // pickup chime
            this.scene.remove(drop.mesh);
            collectedIds.push(drop.id);
          }
        } else {
          // Fallback if no callback
          audioManager.playLevelUp();
          this.scene.remove(drop.mesh);
          collectedIds.push(drop.id);
        }
      }
    });

    if (collectedIds.length > 0) {
      this.droppedItems = this.droppedItems.filter((drop) => !collectedIds.includes(drop.id));
    }
  }

  public setModActive(mod: string, active: boolean) {
    if (mod in this.activeMods) {
      (this.activeMods as any)[mod] = active;
      if (mod === "creativeFly") {
        this.isFlying = active;
        if (!active) {
          this.playerVel.set(0, 0, 0);
        }
      }
      audioManager.playPlace();
    }
  }

  public setWeather(weather: "clear" | "rain" | "snow") {
    this.currentWeather = weather;
    audioManager.setWeather(weather);
    if (this.callbacks.onWeatherChange) {
      this.callbacks.onWeatherChange(weather);
    }

    if (weather === "clear") {
      this.weatherParticlesData = [];
      const posAttr = this.weatherGeometry.getAttribute("position") as THREE.BufferAttribute;
      const positions = posAttr.array as Float32Array;
      positions.fill(0);
      for (let i = 0; i < this.weatherParticlesCount; i++) {
        positions[i * 3 + 1] = -1000; // hide deep underground
      }
      posAttr.needsUpdate = true;
    } else {
      // Initialize weather particles
      this.weatherParticlesData = [];
      const boxWidth = 24;
      const boxHeight = 16;
      for (let i = 0; i < this.weatherParticlesCount; i++) {
        const px = this.playerPos.x + (Math.random() - 0.5) * boxWidth;
        const py = this.playerPos.y - 4 + Math.random() * boxHeight;
        const pz = this.playerPos.z + (Math.random() - 0.5) * boxWidth;
        
        const speed = weather === "rain" ? (0.28 + Math.random() * 0.1) : (0.07 + Math.random() * 0.04);
        this.weatherParticlesData.push({
          pos: new THREE.Vector3(px, py, pz),
          vel: new THREE.Vector3(0, -speed, 0),
          type: weather
        });
      }
    }
  }

  private updateWeather() {
    const dt = 0.016; // Tick rate delta time (~60 FPS)
    this.weatherTimer += dt;
    
    // Randomly change weather once duration has elapsed
    if (this.weatherTimer >= this.weatherDuration) {
      this.weatherTimer = 0;
      
      // Weather choices: 50% clear, 25% rain, 25% snow
      const rand = Math.random();
      let nextWeather: "clear" | "rain" | "snow" = "clear";
      if (rand < 0.4) {
        nextWeather = "clear";
      } else if (rand < 0.7) {
        nextWeather = "rain";
      } else {
        nextWeather = "snow";
      }
      
      this.setWeather(nextWeather);
      this.weatherDuration = 30 + Math.random() * 45; // Next phase lasts 30 to 75 seconds
    }

    if (this.currentWeather === "clear" || this.weatherParticlesData.length === 0) {
      return;
    }

    // Update position & color buffers
    const posAttr = this.weatherGeometry.getAttribute("position") as THREE.BufferAttribute;
    const colAttr = this.weatherGeometry.getAttribute("color") as THREE.BufferAttribute;
    const positions = posAttr.array as Float32Array;
    const colors = colAttr.array as Float32Array;

    const boxWidth = 24;
    const boxHeight = 16;
    const halfWidth = boxWidth / 2;
    const bottomY = -4;
    const topY = 12;

    const time = Date.now() * 0.001;

    this.weatherParticlesData.forEach((p, idx) => {
      // Update physics
      p.pos.y += p.vel.y;
      p.pos.x += p.vel.x;
      p.pos.z += p.vel.z;

      if (p.type === "snow") {
        // Apply slow drift
        p.pos.x += Math.sin(time + idx * 0.1) * 0.015;
        p.pos.z += Math.cos(time * 0.8 + idx * 0.1) * 0.015;
      }

      // Boundary checks relative to player
      // 1. Below bottom limit -> wrap to top
      if (p.pos.y < this.playerPos.y + bottomY) {
        p.pos.y = this.playerPos.y + topY;
        p.pos.x = this.playerPos.x + (Math.random() - 0.5) * boxWidth;
        p.pos.z = this.playerPos.z + (Math.random() - 0.5) * boxWidth;
      }

      // 2. Wrap horizontal coordinates
      const dx = p.pos.x - this.playerPos.x;
      if (Math.abs(dx) > halfWidth) {
        p.pos.x = this.playerPos.x - Math.sign(dx) * halfWidth;
      }
      const dz = p.pos.z - this.playerPos.z;
      if (Math.abs(dz) > halfWidth) {
        p.pos.z = this.playerPos.z - Math.sign(dz) * halfWidth;
      }

      // Write to Float32Array buffers
      const offset = idx * 3;
      positions[offset] = p.pos.x;
      positions[offset + 1] = p.pos.y;
      positions[offset + 2] = p.pos.z;

      if (p.type === "rain") {
        // Grayish blue color
        colors[offset] = 0.45;
        colors[offset + 1] = 0.6;
        colors[offset + 2] = 0.85;
      } else {
        // Pure white color
        colors[offset] = 0.98;
        colors[offset + 1] = 0.98;
        colors[offset + 2] = 1.0;
      }
    });

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  }

  private getSurfaceHeight(x: number, z: number): number {
    const tx = Math.max(0, Math.min(WORLD_WIDTH - 1, Math.floor(x)));
    const tz = Math.max(0, Math.min(WORLD_DEPTH - 1, Math.floor(z)));
    
    for (let y = WORLD_HEIGHT - 1; y >= 0; y--) {
      const block = this.world.getBlock(tx, y, tz);
      if (block !== BlockType.AIR && block !== BlockType.WATER && block !== BlockType.LAVA && block !== BlockType.LEAVES) {
        return y + 1;
      }
    }
    return 20;
  }

  private updateZombieSpawning(dt: number) {
    if (this.dayTime >= 0.55 && this.dayTime <= 0.85) {
      this.zombieSpawnTimer += dt;
      if (this.zombieSpawnTimer >= 5.0) { // check and spawn every 5 seconds
        this.zombieSpawnTimer = 0;

        const hostileCount = this.mobs.filter((m) => !m.isFriendly).length;
        if (hostileCount < 12) {
          const angle = Math.random() * Math.PI * 2;
          const radius = 16 + Math.random() * 12;
          const sx = Math.floor(this.playerPos.x + Math.cos(angle) * radius);
          const sz = Math.floor(this.playerPos.z + Math.sin(angle) * radius);

          if (sx >= 2 && sx < WORLD_WIDTH - 2 && sz >= 2 && sz < WORLD_DEPTH - 2) {
            const sy = this.getSurfaceHeight(sx, sz);
            const blockUnder = this.world.getBlock(sx, sy - 1, sz);
            if (blockUnder !== BlockType.LAVA && blockUnder !== BlockType.WATER) {
              const spawnPos = new THREE.Vector3(sx, sy + 0.1, sz);
              this.spawnMob("zombie", spawnPos);
              audioManager.playZombieGroan();
            }
          }
        }
      }
    } else {
      this.zombieSpawnTimer = 0;
    }
  }

  // Raycast update to show targeted box outline (uses pooled raycaster)
  private updateTargetBlockOutline() {
    this.poolRaycaster.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const intersects = this.poolRaycaster.intersectObjects(Object.values(this.instancedMeshes));

    if (intersects.length > 0 && intersects[0].distance <= 5.5) {
      const hit = intersects[0];
      const instMesh = hit.object as THREE.InstancedMesh;
      const instanceId = hit.instanceId!;

      instMesh.getMatrixAt(instanceId, this.poolMatrix);
      const hitPos = this.poolVec3_temp.setFromMatrixPosition(this.poolMatrix);

      this.targetOutlineMesh.position.copy(hitPos);
      this.targetOutlineMesh.visible = true;
    } else {
      this.targetOutlineMesh.visible = false;
    }
  }

  // Frame Renderer view camera placement
  private renderView() {
    const targetY = this.playerPos.y + 0.6;

    if (this.thirdPerson) {
      const offset = this.poolVec3_temp.set(0, 0, this.cameraDistance)
        .applyAxisAngle(this.poolVec3_temp2.set(1, 0, 0), this.cameraPitch)
        .applyAxisAngle(this.poolVec3_up.set(0, 1, 0), this.cameraYaw);

      this.camera.position.copy(this.playerPos).add(this.poolVec3_moveDir.set(0, 0.6, 0)).add(offset);
      this.camera.lookAt(this.playerPos.x, targetY, this.playerPos.z);
    } else {
      this.camera.position.set(this.playerPos.x, targetY, this.playerPos.z);
      const targetLook = this.poolVec3_forward.set(0, 0, -1)
        .applyAxisAngle(this.poolVec3_temp2.set(1, 0, 0), this.cameraPitch)
        .applyAxisAngle(this.poolVec3_up.set(0, 1, 0), this.cameraYaw);

      this.camera.lookAt(this.camera.position.x + targetLook.x, this.camera.position.y + targetLook.y, this.camera.position.z + targetLook.z);
    }

    this.renderer.render(this.scene, this.camera);
  }

  // Drown / burn damage helper
  private takeDamage(amount: number) {
    if (this.currentMode === GameMode.CREATIVE) return;

    // Active Mods: Titan Regen / Undying Totem Mod
    if (this.activeMods.regenMod && (this.hp - amount) <= 0) {
      this.hp = 20;
      this.hunger = 20;
      this.breath = 10;
      audioManager.playLevelUp(); // Totem save sound
      this.spawnLevelUpParticles(this.playerPos.x, this.playerPos.y, this.playerPos.z);
      this.callbacks.onAchievementUnlocked("undying_totem", "🛡️ 泰坦图腾降临！成功抵御致命一击，满血复活！");
      this.triggerUpdateStats();
      return;
    }

    this.hp = Math.max(0, this.hp - amount);
    audioManager.playHit();

    // Trigger red flash overlay filter in HUD
    this.triggerUpdateStats();

    if (this.hp <= 0) {
      // Respawn player
      this.hp = 20;
      this.hunger = 20;
      this.breath = 10;
      this.playerPos.set(24, 25, 24);
      this.playerVel.set(0, 0, 0);
      audioManager.playExplosion();
      this.triggerUpdateStats();
    }
  }

  public eatFood(healing: number) {
    if (this.currentMode === GameMode.CREATIVE) return;
    this.hunger = Math.min(20, this.hunger + healing);
    this.hp = Math.min(20, this.hp + Math.floor(healing / 2));
    this.triggerUpdateStats();
  }

  public activateWaterPotion() {
    this.permanentWaterBreath = true;
    audioManager.playLevelUp();
    this.callbacks.onAchievementUnlocked("aqua_king", "深海呼吸避水仙丹！");
  }

  private triggerUpdateStats() {
    const curBiome = this.world.getBiomeAt(this.playerPos.x, this.playerPos.z);
    this.callbacks.onUpdateStats(this.hp, this.hunger, this.breath, curBiome, this.stats);
  }

  // Comprehensive Minecraft achievement unlocked thresholds check
  private checkAchievements() {
    if (this.stats.blocksMined >= 1 && !(this as any).ach_mine_first) {
      (this as any).ach_mine_first = true;
      this.callbacks.onAchievementUnlocked("mine_first", "开天辟地！(挖掘首个方块)");
    }
    if (this.stats.blocksPlaced >= 10 && !(this as any).ach_builder) {
      (this as any).ach_builder = true;
      this.callbacks.onAchievementUnlocked("builder", "小试身手！(放置10个方块)");
    }
    if (this.stats.mobsKilled >= 1 && !(this as any).ach_hunter) {
      (this as any).ach_hunter = true;
      this.callbacks.onAchievementUnlocked("hunter", "怪物猎手！(击杀首个怪物)");
    }
    if (this.stats.structuresDiscovered >= 3 && !(this as any).ach_explorer) {
      (this as any).ach_explorer = true;
      this.callbacks.onAchievementUnlocked("explorer", "探险大师！(发现3个隐藏结构)");
    }
  }

  private updateNearbyZombiesHUD() {
    if (!this.callbacks.onNearbyZombiesUpdate) return;
    
    // Filter and map out zombies within 16 blocks of the player
    const nearby = this.mobs
      .filter((m) => m.type === "zombie" && m.hp > 0)
      .map((m) => {
        const dist = this.playerPos.distanceTo(m.position);
        return {
          id: m.id,
          hp: m.hp,
          maxHp: m.maxHp,
          dist: dist
        };
      })
      .filter((m) => m.dist <= 16.0)
      .sort((a, b) => a.dist - b.dist); // closest first
    
    this.callbacks.onNearbyZombiesUpdate(nearby);
  }

  private getMobNameAndIcon(type: string): { name: string; icon: string } {
    switch (type) {
      case "zombie":
        return { name: "僵尸 (Zombie)", icon: "🧟" };
      case "creeper":
        return { name: "苦力怕 (Creeper)", icon: "💣" };
      case "pig":
        return { name: "小猪 (Pig)", icon: "🐷" };
      case "sheep":
        return { name: "绵羊 (Sheep)", icon: "🐑" };
      case "skeleton":
        return { name: "骷髅 (Skeleton)", icon: "💀" };
      case "spider":
        return { name: "蜘蛛 (Spider)", icon: "🕷️" };
      default:
        return { name: "生物", icon: "🐾" };
    }
  }

  private updateMobNameplate(mob: Mob) {
    const info = this.getMobNameAndIcon(mob.type);
    const text = `${info.icon} ${info.name} [HP: ${Math.ceil(mob.hp)}/${mob.maxHp}]`;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    
    canvas.width = 320;
    canvas.height = 64;
    
    // Clean canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Semi-transparent background
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    // Rounded rect
    ctx.beginPath();
    ctx.roundRect(10, 8, 300, 48, 8);
    ctx.fill();
    
    // Border for clean Minecraft-style UI borders
    ctx.lineWidth = 2;
    ctx.strokeStyle = mob.isFriendly ? "rgba(85, 255, 85, 0.7)" : "rgba(255, 85, 85, 0.7)";
    ctx.stroke();
    
    // Font and shadow
    ctx.font = "bold 16px 'Space Grotesk', 'Inter', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    
    // Fill color
    ctx.fillStyle = mob.isFriendly ? "#aaffaa" : "#ffaaff";
    
    // Draw shadow
    ctx.shadowColor = "rgba(0, 0, 0, 0.9)";
    ctx.shadowBlur = 3;
    ctx.shadowOffsetX = 1.5;
    ctx.shadowOffsetY = 1.5;
    
    ctx.fillText(text, 160, 32);
    
    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    
    if (!mob.nameplateSprite) {
      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: true,
        depthWrite: false
      });
      
      const sprite = new THREE.Sprite(material);
      
      // Determine height of the nameplate above the mob's head
      let bodyH = 1.2;
      let headS = 0.5;
      if (mob.type === "pig") {
        bodyH = 0.6;
        headS = 0.4;
      } else if (mob.type === "sheep") {
        bodyH = 0.7;
        headS = 0.45;
      } else if (mob.type === "creeper") {
        bodyH = 1.4;
        headS = 0.5;
      }
      
      sprite.position.y = bodyH + headS + 0.35;
      sprite.scale.set(1.8, 0.36, 1.0);
      
      mob.mesh.add(sprite);
      mob.nameplateSprite = sprite;
    } else {
      const sprite = mob.nameplateSprite;
      if (sprite.material.map) {
        sprite.material.map.dispose();
      }
      sprite.material.map = texture;
      sprite.material.needsUpdate = true;
    }
  }
}
