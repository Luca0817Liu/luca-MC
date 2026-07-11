// Procedural Voxel Texture Generator for Minecraft 3D Sandbox Game
// Generates 16x16 pixel textures dynamically onto canvases and returns THREE.CanvasTexture

import * as THREE from "three";
import { BlockType } from "../types";

export interface BlockMaterials {
  materials: Record<number, THREE.Material | THREE.Material[]>;
  textures: Record<string, THREE.Texture>;
}

// Generates a 16x16 noise-based pixel grid canvas
function createNoiseCanvas(
  baseColor: [number, number, number],
  noiseAmount: number,
  drawFunc?: (ctx: CanvasRenderingContext2D) => void
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d")!;

  // Draw base noise
  for (let x = 0; x < 16; x++) {
    for (let y = 0; y < 16; y++) {
      const factor = 1 - noiseAmount + Math.random() * noiseAmount * 2;
      const r = Math.min(255, Math.max(0, Math.floor(baseColor[0] * factor)));
      const g = Math.min(255, Math.max(0, Math.floor(baseColor[1] * factor)));
      const b = Math.min(255, Math.max(0, Math.floor(baseColor[2] * factor)));
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // Draw custom layers on top
  if (drawFunc) {
    drawFunc(ctx);
  }

  return canvas;
}

export function generateTexturesAndMaterials(): BlockMaterials {
  const textures: Record<string, THREE.Texture> = {};

  const makeTex = (name: string, canvas: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    textures[name] = tex;
    return tex;
  };

  // --- DIRT ---
  const dirtCanvas = createNoiseCanvas([110, 75, 45], 0.12);
  const tDirt = makeTex("dirt", dirtCanvas);

  // --- STONE ---
  const stoneCanvas = createNoiseCanvas([120, 120, 120], 0.1);
  const tStone = makeTex("stone", stoneCanvas);

  // --- GRASS TOP ---
  const grassTopCanvas = createNoiseCanvas([85, 140, 50], 0.08);
  const tGrassTop = makeTex("grass_top", grassTopCanvas);

  // --- GRASS SIDE ---
  const grassSideCanvas = createNoiseCanvas([110, 75, 45], 0.12, (ctx) => {
    // Draw grassy top trim
    for (let x = 0; x < 16; x++) {
      const h = 3 + Math.floor(Math.sin(x * 1.5) * 1.5 + Math.random() * 1.5);
      for (let y = 0; y < h; y++) {
        const factor = 0.9 + Math.random() * 0.2;
        const r = Math.floor(85 * factor);
        const g = Math.floor(140 * factor);
        const b = Math.floor(50 * factor);
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
  const tGrassSide = makeTex("grass_side", grassSideCanvas);

  // --- WOOD SIDE ---
  const woodSideCanvas = createNoiseCanvas([80, 50, 30], 0.1, (ctx) => {
    // Vertical dark brown lines representing bark
    ctx.fillStyle = "rgba(45, 25, 10, 0.5)";
    for (let i = 0; i < 4; i++) {
      const x = i * 4 + 1;
      ctx.fillRect(x, 0, 1, 16);
    }
  });
  const tWoodSide = makeTex("wood_side", woodSideCanvas);

  // --- WOOD TOP ---
  const woodTopCanvas = createNoiseCanvas([145, 115, 75], 0.08, (ctx) => {
    // Concentric wooden ring shapes
    ctx.strokeStyle = "rgba(80, 50, 30, 0.4)";
    ctx.lineWidth = 1;
    ctx.strokeRect(2.5, 2.5, 11, 11);
    ctx.strokeRect(5.5, 5.5, 5, 5);
  });
  const tWoodTop = makeTex("wood_top", woodTopCanvas);

  // --- LEAVES ---
  const leavesCanvas = createNoiseCanvas([45, 115, 30], 0.15, (ctx) => {
    // Add green translucent punchouts
    for (let i = 0; i < 20; i++) {
      const rx = Math.floor(Math.random() * 16);
      const ry = Math.floor(Math.random() * 16);
      ctx.fillStyle = "rgba(30, 80, 20, 0.7)";
      ctx.fillRect(rx, ry, 1, 1);
    }
  });
  const tLeaves = makeTex("leaves", leavesCanvas);

  // --- GLASS ---
  const glassCanvas = createNoiseCanvas([200, 235, 255], 0.02, (ctx) => {
    ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
    ctx.fillRect(0, 0, 16, 16);
    // Darker outline
    ctx.strokeStyle = "rgba(100, 180, 230, 0.6)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0.5, 0.5, 15, 15);
    // Diagonal sheen glares
    ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
    ctx.beginPath();
    ctx.moveTo(3, 13);
    ctx.lineTo(13, 3);
    ctx.moveTo(6, 14);
    ctx.lineTo(14, 6);
    ctx.stroke();
  });
  const tGlass = makeTex("glass", glassCanvas);

  // --- SAND ---
  const sandCanvas = createNoiseCanvas([225, 215, 165], 0.06);
  const tSand = makeTex("sand", sandCanvas);

  // --- SANDSTONE ---
  const sandstoneCanvas = createNoiseCanvas([215, 200, 140], 0.05, (ctx) => {
    // Horizontal stratified lines
    ctx.fillStyle = "rgba(180, 160, 100, 0.4)";
    ctx.fillRect(0, 4, 16, 2);
    ctx.fillRect(0, 11, 16, 2);
  });
  const tSandstone = makeTex("sandstone", sandstoneCanvas);

  // --- ORES HELPER ---
  const makeOreCanvas = (oreColor: [number, number, number]) => {
    return createNoiseCanvas([120, 120, 120], 0.08, (ctx) => {
      // Draw mineral specks on gray stone base
      ctx.fillStyle = `rgb(${oreColor[0]}, ${oreColor[1]}, ${oreColor[2]})`;
      const specs = [
        [3, 2], [4, 2], [11, 3], [12, 4], [2, 8], [3, 9], [8, 9],
        [9, 10], [13, 11], [14, 12], [5, 13], [6, 14], [10, 14]
      ];
      specs.forEach(([ox, oy]) => {
        ctx.fillRect(ox, oy, 2, 1);
        ctx.fillRect(ox + (Math.random() > 0.5 ? 1 : 0), oy + 1, 1, 1);
      });
    });
  };

  const tCoal = makeTex("coal_ore", makeOreCanvas([30, 30, 30]));
  const tIron = makeTex("iron_ore", makeOreCanvas([210, 175, 145]));
  const tGold = makeTex("gold_ore", makeOreCanvas([245, 215, 30]));
  const tDiamond = makeTex("diamond_ore", makeOreCanvas([95, 235, 245]));

  // --- TNT ---
  const tntSideCanvas = createNoiseCanvas([185, 35, 25], 0.1, (ctx) => {
    // White background band in middle
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 5, 16, 6);
    // Red horizontal lines
    ctx.fillStyle = "#aa1a15";
    ctx.fillRect(0, 0, 16, 1);
    ctx.fillRect(0, 15, 16, 1);
    // Draw "TNT" text blocky
    ctx.fillStyle = "#000000";
    ctx.font = "bold 6px monospace";
    ctx.fillText("TNT", 2, 10);
  });
  const tTntSide = makeTex("tnt_side", tntSideCanvas);

  const tntTopCanvas = createNoiseCanvas([185, 35, 25], 0.1, (ctx) => {
    // Fuse detail in center
    ctx.fillStyle = "#ddddcc";
    ctx.fillRect(7, 7, 2, 2);
    ctx.fillStyle = "#111111";
    ctx.fillRect(8, 8, 1, 1);
    ctx.fillStyle = "rgba(100, 100, 100, 0.4)";
    ctx.strokeRect(3, 3, 10, 10);
  });
  const tTntTop = makeTex("tnt_top", tntTopCanvas);

  // --- PLANK ---
  const plankCanvas = createNoiseCanvas([175, 145, 95], 0.08, (ctx) => {
    // Wooden planks line dividers
    ctx.fillStyle = "rgba(85, 65, 35, 0.4)";
    ctx.fillRect(0, 0, 16, 1);
    ctx.fillRect(0, 5, 16, 1);
    ctx.fillRect(0, 10, 16, 1);
    ctx.fillRect(0, 15, 16, 1);
    ctx.fillRect(5, 0, 1, 5);
    ctx.fillRect(11, 5, 1, 5);
    ctx.fillRect(3, 10, 1, 5);
  });
  const tPlank = makeTex("plank", plankCanvas);

  // --- CRAFTING TABLE ---
  const craftTopCanvas = createNoiseCanvas([145, 115, 75], 0.08, (ctx) => {
    // 3x3 checkered wooden grid
    ctx.strokeStyle = "rgba(80, 50, 30, 0.6)";
    ctx.strokeRect(1, 1, 14, 14);
    ctx.strokeRect(5.5, 1, 1, 14);
    ctx.strokeRect(1, 5.5, 14, 1);
  });
  const tCraftTop = makeTex("craft_top", craftTopCanvas);

  const craftSideCanvas = createNoiseCanvas([100, 70, 45], 0.1, (ctx) => {
    // Draw hanging tool outlines (hammer and saw)
    ctx.fillStyle = "#ddddcc";
    // Hammer
    ctx.fillRect(2, 3, 3, 2);
    ctx.fillRect(3, 5, 1, 6);
    // Saw
    ctx.fillStyle = "#cccccc";
    ctx.fillRect(10, 4, 3, 5);
    ctx.fillStyle = "#704020";
    ctx.fillRect(11, 9, 1, 3);
  });
  const tCraftSide = makeTex("craft_side", craftSideCanvas);

  // --- FURNACE ---
  const furnaceFrontCanvas = createNoiseCanvas([90, 90, 90], 0.08, (ctx) => {
    // Dark open mouth
    ctx.fillStyle = "#222222";
    ctx.fillRect(2, 5, 12, 8);
    // Inner lining
    ctx.fillStyle = "#dd7711";
    ctx.fillRect(4, 7, 8, 4);
    ctx.fillStyle = "#ffdd33";
    ctx.fillRect(6, 8, 4, 2);
    // Beveled frame
    ctx.strokeStyle = "#555555";
    ctx.strokeRect(1, 1, 14, 14);
  });
  const tFurnaceFront = makeTex("furnace_front", furnaceFrontCanvas);

  const furnaceSideCanvas = createNoiseCanvas([95, 95, 95], 0.08, (ctx) => {
    ctx.strokeStyle = "#555555";
    ctx.strokeRect(1, 1, 14, 14);
  });
  const tFurnaceSide = makeTex("furnace_side", furnaceSideCanvas);

  // --- CHEST ---
  const chestFrontCanvas = createNoiseCanvas([140, 90, 50], 0.1, (ctx) => {
    // Dark brown lock plate border and lock in center
    ctx.fillStyle = "#2b221a";
    ctx.strokeRect(1.5, 1.5, 13, 13);
    // Silver padlock
    ctx.fillStyle = "#cccccc";
    ctx.fillRect(7, 7, 2, 3);
    ctx.fillStyle = "#333333";
    ctx.fillRect(8, 8, 1, 1);
  });
  const tChestFront = makeTex("chest_front", chestFrontCanvas);

  const chestSideCanvas = createNoiseCanvas([140, 90, 50], 0.1, (ctx) => {
    ctx.fillStyle = "#2b221a";
    ctx.strokeRect(1.5, 1.5, 13, 13);
  });
  const tChestSide = makeTex("chest_side", chestSideCanvas);

  // --- WATER ---
  const waterCanvas = createNoiseCanvas([40, 110, 220], 0.05, (ctx) => {
    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.fillRect(1, 4, 4, 1);
    ctx.fillRect(8, 10, 6, 1);
  });
  const tWater = makeTex("water", waterCanvas);

  // --- LAVA ---
  const lavaCanvas = createNoiseCanvas([230, 90, 20], 0.1, (ctx) => {
    ctx.fillStyle = "#ffdd33";
    ctx.fillRect(2, 2, 3, 2);
    ctx.fillRect(10, 9, 4, 3);
  });
  const tLava = makeTex("lava", lavaCanvas);

  // --- SNOW ---
  const snowTopCanvas = createNoiseCanvas([245, 250, 255], 0.02);
  const tSnowTop = makeTex("snow_top", snowTopCanvas);

  const snowSideCanvas = createNoiseCanvas([110, 75, 45], 0.12, (ctx) => {
    // Top is thick pure white snow cover hanging down
    ctx.fillStyle = "#f5faff";
    for (let x = 0; x < 16; x++) {
      const h = 4 + Math.floor(Math.sin(x * 1.8) * 1.5 + Math.random() * 1.5);
      ctx.fillRect(x, 0, 1, h);
    }
  });
  const tSnowSide = makeTex("snow_side", snowSideCanvas);

  // --- MOSS STONE ---
  const mossCanvas = createNoiseCanvas([110, 110, 110], 0.08, (ctx) => {
    // Mossy splotches of green
    ctx.fillStyle = "#456a25";
    ctx.fillRect(1, 2, 4, 3);
    ctx.fillRect(10, 4, 5, 4);
    ctx.fillRect(3, 11, 4, 4);
  });
  const tMoss = makeTex("moss_stone", mossCanvas);

  // --- PRISMARINE (OCEAN DUNGEON) ---
  const prismarineCanvas = createNoiseCanvas([65, 130, 120], 0.08, (ctx) => {
    // Dark teal tile joints
    ctx.strokeStyle = "#25504d";
    ctx.strokeRect(0.5, 0.5, 15, 15);
    ctx.strokeRect(4.5, 4.5, 7, 7);
  });
  const tPrismarine = makeTex("prismarine", prismarineCanvas);

  // --- SPONGE ---
  const spongeCanvas = createNoiseCanvas([210, 205, 75], 0.1, (ctx) => {
    // Circular pocket holes
    ctx.fillStyle = "#baa420";
    const pockets = [[2, 2], [9, 3], [5, 7], [13, 8], [3, 12], [10, 12]];
    pockets.forEach(([px, py]) => {
      ctx.fillRect(px, py, 2, 2);
    });
  });
  const tSponge = makeTex("sponge", spongeCanvas);

  // --- SPAWNER ---
  const spawnerCanvas = createNoiseCanvas([40, 40, 40], 0.1, (ctx) => {
    // Metal cage bars
    ctx.strokeStyle = "#888888";
    ctx.lineWidth = 1;
    ctx.strokeRect(1, 1, 14, 14);
    ctx.beginPath();
    ctx.moveTo(4, 1); ctx.lineTo(4, 15);
    ctx.moveTo(8, 1); ctx.lineTo(8, 15);
    ctx.moveTo(12, 1); ctx.lineTo(12, 15);
    ctx.moveTo(1, 4); ctx.lineTo(15, 4);
    ctx.moveTo(1, 8); ctx.lineTo(15, 8);
    ctx.moveTo(1, 12); ctx.lineTo(15, 12);
    ctx.stroke();
    // Inner glow
    ctx.fillStyle = "rgba(255, 100, 20, 0.4)";
    ctx.fillRect(5, 5, 6, 6);
  });
  const tSpawner = makeTex("spawner", spawnerCanvas);


  // --- CREATE THREE.JS MATERIALS ---
  // A helper to make a basic material with the texture
  const mat = (tex: THREE.Texture, transparent = false, opacity = 1) => {
    return new THREE.MeshLambertMaterial({
      map: tex,
      transparent,
      opacity,
      alphaTest: transparent ? 0.3 : 0,
      side: THREE.DoubleSide
    });
  };

  const materials: Record<number, THREE.Material | THREE.Material[]> = {};

  // Standard blocks
  materials[BlockType.DIRT] = mat(tDirt);
  materials[BlockType.STONE] = mat(tStone);
  materials[BlockType.LEAVES] = mat(tLeaves, true);
  materials[BlockType.GLASS] = mat(tGlass, true);
  materials[BlockType.SAND] = mat(tSand);
  materials[BlockType.SANDSTONE] = mat(tSandstone);
  materials[BlockType.COAL_ORE] = mat(tCoal);
  materials[BlockType.IRON_ORE] = mat(tIron);
  materials[BlockType.GOLD_ORE] = mat(tGold);
  materials[BlockType.DIAMOND_ORE] = mat(tDiamond);
  materials[BlockType.PLANK] = mat(tPlank);
  materials[BlockType.MOSS_STONE] = mat(tMoss);
  materials[BlockType.PRISMARINE] = mat(tPrismarine);
  materials[BlockType.SPONGE] = mat(tSponge);
  materials[BlockType.SPAWNER] = mat(tSpawner);

  // Multi-faced blocks (using array [right, left, top, bottom, front, back])
  // GRASS (Top green, Side grass, Bottom dirt)
  materials[BlockType.GRASS] = [
    mat(tGrassSide), // right
    mat(tGrassSide), // left
    mat(tGrassTop),  // top
    mat(tDirt),      // bottom
    mat(tGrassSide), // front
    mat(tGrassSide), // back
  ];

  // WOOD (Side bark, Top Rings)
  materials[BlockType.WOOD] = [
    mat(tWoodSide),
    mat(tWoodSide),
    mat(tWoodTop),
    mat(tWoodTop),
    mat(tWoodSide),
    mat(tWoodSide)
  ];

  // TNT
  materials[BlockType.TNT] = [
    mat(tTntSide),
    mat(tTntSide),
    mat(tTntTop),
    mat(tTntTop),
    mat(tTntSide),
    mat(tTntSide)
  ];

  // CRAFTING TABLE
  materials[BlockType.CRAFTING_TABLE] = [
    mat(tCraftSide),
    mat(tCraftSide),
    mat(tCraftTop),
    mat(tPlank), // bottom
    mat(tCraftSide),
    mat(tCraftSide)
  ];

  // FURNACE
  materials[BlockType.FURNACE] = [
    mat(tFurnaceSide), // right
    mat(tFurnaceSide), // left
    mat(tFurnaceSide), // top
    mat(tFurnaceSide), // bottom
    mat(tFurnaceFront),// front
    mat(tFurnaceSide)  // back
  ];

  // CHEST
  materials[BlockType.CHEST] = [
    mat(tChestSide),
    mat(tChestSide),
    mat(tChestSide),
    mat(tChestSide),
    mat(tChestFront),
    mat(tChestSide)
  ];

  // WATER (Semi-transparent)
  const waterMat = new THREE.MeshLambertMaterial({
    map: tWater,
    transparent: true,
    opacity: 0.6,
    side: THREE.DoubleSide
  });
  materials[BlockType.WATER] = waterMat;

  // LAVA (Opaque self-glowing-like)
  const lavaMat = new THREE.MeshLambertMaterial({
    map: tLava,
    emissive: new THREE.Color(0xff5500),
    emissiveIntensity: 0.8,
    side: THREE.DoubleSide
  });
  materials[BlockType.LAVA] = lavaMat;

  // SNOW
  materials[BlockType.SNOW] = [
    mat(tSnowSide),
    mat(tSnowSide),
    mat(tSnowTop),
    mat(tDirt),
    mat(tSnowSide),
    mat(tSnowSide)
  ];

  // Non-solid/Custom blocks like TORCH or LADDER or cross meshes (we can render as simplified meshes)
  // For simplicity in standard instancing, we'll assign materials, but in GameEngine we can draw them with smaller scaling or custom offsets.
  materials[BlockType.TORCH] = new THREE.MeshBasicMaterial({
    color: 0xffaa44,
    transparent: true,
    opacity: 0.95
  });

  return { materials, textures };
}
