// Voxel World State and Procedural Generator for Minecraft 3D Clone
import { BlockType, StructureInfo, Item } from "../types";

export const WORLD_WIDTH = 150;
export const WORLD_DEPTH = 150;
export const WORLD_HEIGHT = 32;
export const SEA_LEVEL = 18;

// Initial structures template
export const initialStructures: StructureInfo[] = [
  {
    id: "shallow_cave",
    name: "浅层天然洞穴",
    description: "隐蔽在山坡缝隙底部的天然洞群，富含煤炭、铁矿，是探险的初始之地。",
    biome: "山地 / 森林",
    found: false,
    color: "#8e9297",
    icon: "🕳️"
  },
  {
    id: "mineshaft",
    name: "废弃矿井遗迹",
    description: "纵横交错的地下支柱和古老铁轨，布满了密麻的蛛网，蕴藏着先辈留下的钻石和附魔书。",
    biome: "中层岩石层",
    found: false,
    color: "#a0522d",
    icon: "🪵"
  },
  {
    id: "lava_dungeon",
    name: "深层熔岩地牢",
    description: "最地底的黑曜石密室，四周流淌着滚烫的岩浆，骷髅刷怪笼在其核心守卫着远古极品金库。",
    biome: "深层熔岩层",
    found: false,
    color: "#ff4500",
    icon: "🔥"
  },
  {
    id: "jungle_temple",
    name: "丛林神庙遗迹",
    description: "深藏在巨树密林深处的苔石古殿，地下室藏有绊线机关，稍有不慎便会粉身碎骨。",
    biome: "热带雨林",
    found: false,
    color: "#2e8b57",
    icon: "🏛️"
  },
  {
    id: "ocean_ruins",
    name: "海底水下遗迹",
    description: "沉没在深海之底的海晶石古殿，由海底守卫者保护，藏有湿海绵以及永久避水的避水神药。",
    biome: "深海大洋",
    found: false,
    color: "#008b8b",
    icon: "🔱"
  },
  {
    id: "waterfall_secret",
    name: "瀑布水帘溶洞",
    description: "奔腾飞泻的瀑布后方隐秘凿空的藏宝密室，摆放着精致的水蜜蛋糕与黄金圣剑。",
    biome: "飞流瀑布",
    found: false,
    color: "#1e90ff",
    icon: "🌊"
  },
  {
    id: "floating_cave",
    name: "高空浮岛岩洞",
    description: "高耸云端的极寒雪山峰顶，由浮空岩块围绕的小型矿脉，蕴含天然暴露的璀璨钻石。",
    biome: "极寒雪山",
    found: false,
    color: "#e0ffff",
    icon: "☁️"
  },
  {
    id: "sealed_chamber",
    name: "地下孤立密室",
    description: "被千万吨坚硬岩石完全密封的真空密室，埋藏着封印终极大洋之力的钻石神殿核心。",
    biome: "坚实地底",
    found: false,
    color: "#4b0082",
    icon: "📦"
  }
];

export class World {
  public blocks: Record<string, BlockType> = {};
  public chests: Record<string, (Item | null)[]> = {}; // Coords "x,y,z" -> array of items
  public structures: StructureInfo[] = [...initialStructures];

  constructor() {
    this.blocks = {};
    this.chests = {};
    this.structures = JSON.parse(JSON.stringify(initialStructures));
  }

  public getBlockKey(x: number, y: number, z: number): string {
    return `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;
  }

  public getBlock(x: number, y: number, z: number): BlockType {
    if (x < 0 || x >= WORLD_WIDTH || y < 0 || y >= WORLD_HEIGHT || z < 0 || z >= WORLD_DEPTH) {
      return BlockType.AIR;
    }
    const key = this.getBlockKey(x, y, z);
    return this.blocks[key] ?? BlockType.AIR;
  }

  public setBlock(x: number, y: number, z: number, type: BlockType) {
    if (x < 0 || x >= WORLD_WIDTH || y < 0 || y >= WORLD_HEIGHT || z < 0 || z >= WORLD_DEPTH) {
      return;
    }
    const key = this.getBlockKey(x, y, z);
    if (type === BlockType.AIR) {
      delete this.blocks[key];
    } else {
      this.blocks[key] = type;
    }
  }

  public scaleX(val: number): number {
    return Math.floor(val * (WORLD_WIDTH / 48));
  }

  public scaleZ(val: number): number {
    return Math.floor(val * (WORLD_DEPTH / 48));
  }

  // Get active biome based on coordinates
  public getBiomeAt(x: number, z: number): string {
    const w1 = WORLD_WIDTH / 3;
    const w2 = (WORLD_WIDTH * 2) / 3;
    const d1 = WORLD_DEPTH / 3;
    const d2 = (WORLD_DEPTH * 2) / 3;
    if (x < w1 && z > d2) return "冰雪群系 (Snowy)";
    if (x < w1 && z < d1) return "热带雨林 (Jungle)";
    if (x > w2 && z < d1) return "荒芜沙漠 (Desert)";
    if (x > w2 && z > d2) return "深海大洋 (Ocean)";
    return "温暖平原 (Plains)";
  }

  // Check if player is standing in water or lava
  public checkLiquid(x: number, y: number, z: number): BlockType {
    const b = this.getBlock(x, y, z);
    if (b === BlockType.WATER || b === BlockType.LAVA) return b;
    // Check at feet level
    const bFeet = this.getBlock(x, y - 0.5, z);
    if (bFeet === BlockType.WATER || bFeet === BlockType.LAVA) return bFeet;
    return BlockType.AIR;
  }

  // Create standard loot items for chest structures
  private createLoot(items: Partial<Item>[]): (Item | null)[] {
    const result: (Item | null)[] = Array(27).fill(null);
    items.forEach((item, index) => {
      if (index < 27) {
        result[index] = {
          id: item.id || `loot_${Math.random().toString(36).substr(2, 5)}`,
          name: item.name || "物品",
          type: item.type || "material",
          blockType: item.blockType,
          count: item.count || 1,
          maxCount: item.maxCount || 64,
          icon: item.icon || "📦",
          strength: item.strength,
          healing: item.healing,
          description: item.description,
          durability: item.durability,
          maxDurability: item.maxDurability
        };
      }
    });
    return result;
  }

  public generateWorld() {
    this.blocks = {};
    this.chests = {};

    // 1. Procedural Terrain Generation
    this.generateTerrain();

    // 2. CARVE AND BUILD THE FIVE EXCITING HIDDEN 3D STRUCTURES
    this.carveShallowCave();
    this.carveMineshaft();
    this.carveLavaDungeon();
    this.carveJungleTemple();
    this.carveOceanRuins();

    // Small Easter Eggs
    this.createWaterfallSecret();
    this.createFloatingIslandCave();
    this.createSealedChamber();
  }

  // Async chunked world generation - yields to main thread every few rows
  public async generateWorldAsync(onProgress?: (progress: number) => void): Promise<void> {
    this.blocks = {};
    this.chests = {};

    // Phase 1: Terrain (90% of work)
    await this.generateTerrainAsync(onProgress ? (p) => onProgress(p * 0.9) : undefined);

    if (onProgress) onProgress(0.9);

    // Phase 2: Structures (10% of work, synchronous since they're small)
    this.carveShallowCave();
    this.carveMineshaft();
    this.carveLavaDungeon();
    this.carveJungleTemple();
    this.carveOceanRuins();
    this.createWaterfallSecret();
    this.createFloatingIslandCave();
    this.createSealedChamber();

    if (onProgress) onProgress(1.0);
  }

  private generateTerrain() {
    for (let x = 0; x < WORLD_WIDTH; x++) {
      this.generateTerrainColumn(x, WORLD_DEPTH);
    }
  }

  // Async terrain generation - processes 5 rows per frame to keep UI responsive
  private async generateTerrainAsync(onProgress?: (progress: number) => void): Promise<void> {
    const CHUNK_SIZE = 5; // rows per animation frame
    const totalChunks = Math.ceil(WORLD_WIDTH / CHUNK_SIZE);

    for (let chunk = 0; chunk < totalChunks; chunk++) {
      const startX = chunk * CHUNK_SIZE;
      const endX = Math.min(startX + CHUNK_SIZE, WORLD_WIDTH);

      for (let x = startX; x < endX; x++) {
        this.generateTerrainColumn(x, WORLD_DEPTH);
      }

      if (onProgress) {
        onProgress((chunk + 1) / totalChunks);
      }

      // Yield to main thread - let React render loading progress
      if (chunk < totalChunks - 1) {
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
    }
  }

  // Extracted column generation for reuse
  private generateTerrainColumn(x: number, maxZ: number) {
    for (let z = 0; z < maxZ; z++) {
      // Base terrain profile
      const w1 = WORLD_WIDTH / 3;
      const w2 = (WORLD_WIDTH * 2) / 3;
      const d1 = maxZ / 3;
      const d2 = (maxZ * 2) / 3;

      const isSnow = x < w1 && z > d2;
      const isJungle = x < w1 && z < d1;
      const isDesert = x > w2 && z < d1;
      const isOcean = x > w2 && z > d2;

      let baseHeight = 20;
      let amp = 3;

      if (isSnow) {
        baseHeight = 22;
        amp = 6;
      } else if (isJungle) {
        baseHeight = 21;
        amp = 4;
      } else if (isDesert) {
        baseHeight = 20;
        amp = 2.5;
      } else if (isOcean) {
        baseHeight = 12;
        amp = 1.5;
      }

      const wave1 = Math.sin(x * 0.12) * Math.cos(z * 0.12) * amp;
      const wave2 = Math.sin(x * 0.04) * Math.sin(z * 0.04) * (amp * 1.5);
      const finalHeight = Math.floor(baseHeight + wave1 + wave2);

      // Fill columns
      for (let y = 0; y < WORLD_HEIGHT; y++) {
        if (y === 0) {
          this.setBlock(x, y, z, BlockType.STONE);
        } else if (y < finalHeight - 4) {
          let blockType = BlockType.STONE;
          const rand = Math.random();
          if (y < 8 && rand < 0.015) blockType = BlockType.DIAMOND_ORE;
          else if (y < 12 && rand < 0.02) blockType = BlockType.GOLD_ORE;
          else if (y < 18 && rand < 0.035) blockType = BlockType.IRON_ORE;
          else if (y < 24 && rand < 0.05) blockType = BlockType.COAL_ORE;
          this.setBlock(x, y, z, blockType);
        } else if (y < finalHeight) {
          if (isDesert) {
            this.setBlock(x, y, z, BlockType.SANDSTONE);
          } else if (isOcean) {
            this.setBlock(x, y, z, BlockType.SAND);
          } else {
            this.setBlock(x, y, z, BlockType.DIRT);
          }
        } else if (y === finalHeight) {
          if (isSnow) {
            this.setBlock(x, y, z, BlockType.SNOW);
          } else if (isDesert) {
            this.setBlock(x, y, z, BlockType.SAND);
          } else if (isOcean) {
            this.setBlock(x, y, z, BlockType.SAND);
          } else {
            this.setBlock(x, y, z, BlockType.GRASS);
          }
        } else {
          if (isOcean && y <= SEA_LEVEL) {
            this.setBlock(x, y, z, BlockType.WATER);
          } else {
            this.setBlock(x, y, z, BlockType.AIR);
          }
        }
      }

      // Add vegetation/cacti on surface
      const surfY = finalHeight;
      if (surfY > SEA_LEVEL && surfY < WORLD_HEIGHT - 6) {
        const vegRand = Math.random();
        if (isJungle && vegRand < 0.12) {
          this.generateTree(x, surfY + 1, z, true);
        } else if (isSnow && vegRand < 0.04) {
          this.generateTree(x, surfY + 1, z, false);
        } else if (isDesert && vegRand < 0.03) {
          this.setBlock(x, surfY + 1, z, BlockType.WOOD);
          this.setBlock(x, surfY + 2, z, BlockType.WOOD);
          this.setBlock(x, surfY + 3, z, BlockType.WOOD);
        } else if (!isOcean && !isDesert && !isSnow && vegRand < 0.03) {
          this.generateTree(x, surfY + 1, z, false);
        }
      }
    }
  }

  // Tree generator helper
  private generateTree(tx: number, ty: number, tz: number, isJungle: boolean) {
    const treeHeight = isJungle ? 6 + Math.floor(Math.random() * 3) : 4 + Math.floor(Math.random() * 2);
    // Trunk
    for (let y = 0; y < treeHeight; y++) {
      this.setBlock(tx, ty + y, tz, BlockType.WOOD);
    }
    // Leaves crown
    const leavesY = ty + treeHeight - 2;
    for (let x = tx - 2; x <= tx + 2; x++) {
      for (let z = tz - 2; z <= tz + 2; z++) {
        for (let y = leavesY; y <= ty + treeHeight; y++) {
          // skip corners occasionally for organic look
          if (Math.abs(x - tx) === 2 && Math.abs(z - tz) === 2 && Math.random() > 0.4) continue;
          if (this.getBlock(x, y, z) === BlockType.AIR) {
            this.setBlock(x, y, z, BlockType.LEAVES);
          }
        }
      }
    }
  }

  // Structure 1: Shallow Cave (🕳️)
  private carveShallowCave() {
    // Entrance: X=10, Y=25, Z=38 (Plains/Cave boundary)
    // Carve diagonal path down to a small room at X=12, Y=17, Z=38
    const entranceX = this.scaleX(10);
    const entranceZ = this.scaleZ(38);
    for (let i = 0; i <= 6; i++) {
      const cx = entranceX + Math.floor(i / 3);
      const cy = 24 - i;
      const cz = entranceZ;

      // Hollow out 3x3x3 space around path
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = 0; dy <= 2; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            this.setBlock(cx + dx, cy + dy, cz + dz, BlockType.AIR);
          }
        }
      }
    }

    // Inner chamber at X=12, Y=17, Z=38
    const rx = this.scaleX(12), ry = 17, rz = this.scaleZ(38);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = 0; dy <= 2; dy++) {
        for (let dz = -2; dz <= 2; dz++) {
          this.setBlock(rx + dx, ry + dy, rz + dz, BlockType.AIR);
        }
      }
    }

    // Add coal & iron ores decoration around chamber
    this.setBlock(rx - 2, ry, rz - 1, BlockType.IRON_ORE);
    this.setBlock(rx - 2, ry + 1, rz - 1, BlockType.IRON_ORE);
    this.setBlock(rx + 2, ry, rz + 1, BlockType.COAL_ORE);
    this.setBlock(rx + 2, ry + 1, rz + 1, BlockType.COAL_ORE);
    this.setBlock(rx, ry + 2, rz - 2, BlockType.COAL_ORE);

    // Place shallow cave treasure chest
    this.setBlock(rx, ry, rz + 2, BlockType.CHEST);
    this.chests[this.getBlockKey(rx, ry, rz + 2)] = this.createLoot([
      { id: "iron_pick", name: "铁镐", type: "tool", count: 1, icon: "⛏️", strength: 3, durability: 250, maxDurability: 250, description: "可以挖掘钻石等高级矿物的坚硬铁镐。" },
      { id: "iron_ingot", name: "铁锭", type: "material", count: 8, icon: "🪙" },
      { id: "coal", name: "煤炭", type: "material", count: 16, icon: "⚫" },
      { id: "bread", name: "面包", type: "food", count: 5, icon: "🍞", healing: 6 },
      { id: "torch", name: "火把", type: "block", blockType: BlockType.TORCH, count: 12, icon: "🕯️" },
      { id: "ladder", name: "梯子", type: "block", blockType: BlockType.LADDER, count: 8, icon: "🪜" }
    ]);
  }

  // Structure 2: Abandoned Mineshaft (🪵)
  private carveMineshaft() {
    // Coords: X=20..32, Z=10..24, Y=12..15
    // Carve horizontal crossing shaft hallways
    const mainY = 12;
    const minX = this.scaleX(20);
    const maxX = this.scaleX(32);
    const centerZ = this.scaleZ(16);
    const centerX = this.scaleX(26);
    const minZ = this.scaleZ(10);
    const maxZ = this.scaleZ(24);

    // Corridor 1: X from minX to maxX, Z=centerZ
    for (let x = minX; x <= maxX; x++) {
      for (let dy = 0; dy <= 2; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          this.setBlock(x, mainY + dy, centerZ + dz, BlockType.AIR);
        }
      }
      // Archways & Wood plank supports
      if (x % 4 === 0) {
        this.setBlock(x, mainY, centerZ - 1, BlockType.WOOD);
        this.setBlock(x, mainY, centerZ + 1, BlockType.WOOD);
        this.setBlock(x, mainY + 2, centerZ - 1, BlockType.PLANK);
        this.setBlock(x, mainY + 2, centerZ, BlockType.PLANK);
        this.setBlock(x, mainY + 2, centerZ + 1, BlockType.PLANK);
      }
    }

    // Corridor 2: Z from minZ to maxZ, X=centerX
    for (let z = minZ; z <= maxZ; z++) {
      for (let dy = 0; dy <= 2; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          this.setBlock(centerX + dx, mainY + dy, z, BlockType.AIR);
        }
      }
      // Supports
      if (z % 4 === 0) {
        this.setBlock(centerX - 1, mainY, z, BlockType.WOOD);
        this.setBlock(centerX + 1, mainY, z, BlockType.WOOD);
        this.setBlock(centerX - 1, mainY + 2, z, BlockType.PLANK);
        this.setBlock(centerX, mainY + 2, z, BlockType.PLANK);
        this.setBlock(centerX + 1, mainY + 2, z, BlockType.PLANK);
      }
    }

    // Place a Monster Spawner (cave spider/zombie) at center crossing
    this.setBlock(centerX, mainY, centerZ, BlockType.SPAWNER);

    // Place Mineshaft Minecart Chest at Z=minZ, X=centerX
    this.setBlock(centerX, mainY, minZ, BlockType.CHEST);
    this.chests[this.getBlockKey(centerX, mainY, minZ)] = this.createLoot([
      { id: "diamond", name: "钻石", type: "material", count: 3, icon: "💎", description: "亮晶晶的极品钻石，可以合成最强大的镐与剑。" },
      { id: "iron_ingot", name: "铁锭", type: "material", count: 12, icon: "🪙" },
      { id: "gold_ingot", name: "金锭", type: "material", count: 6, icon: "🟡" },
      { id: "enchanted_book", name: "附魔书 (效率V)", type: "material", count: 1, icon: "📖", description: "赋予工具极致挖掘效率的古老书籍。" },
      { id: "apple", name: "苹果", type: "food", count: 4, icon: "🍎", healing: 4 }
    ]);
  }

  // Structure 3: Deep Lava Dungeon (🔥)
  private carveLavaDungeon() {
    // Coords: X=21..28, Z=21..28, Y=3..8
    // Completely encase a 7x5x7 chamber with Moss Stone walls
    const dyX = this.scaleX(24), dyZ = this.scaleZ(24), dyY = 3;

    // First carve the room
    for (let x = dyX - 4; x <= dyX + 4; x++) {
      for (let z = dyZ - 4; z <= dyZ + 4; z++) {
        for (let y = dyY; y <= dyY + 4; y++) {
          const isBorder = x === dyX - 4 || x === dyX + 4 || z === dyZ - 4 || z === dyZ + 4 || y === dyY || y === dyY + 4;
          if (isBorder) {
            // Build walls out of Moss Stone
            this.setBlock(x, y, z, BlockType.MOSS_STONE);
          } else {
            // Hollow inside
            this.setBlock(x, y, z, BlockType.AIR);
          }
        }
      }
    }

    // Surround exterior with lava lake pools
    for (let x = dyX - 7; x <= dyX + 7; x++) {
      for (let z = dyZ - 7; z <= dyZ + 7; z++) {
        const isExt = x < dyX - 4 || x > dyX + 4 || z < dyZ - 4 || z > dyZ + 4;
        if (isExt) {
          // Dig out stone and place lava at Y=3,4
          this.setBlock(x, dyY, z, BlockType.LAVA);
          this.setBlock(x, dyY + 1, z, BlockType.LAVA);
        }
      }
    }

    // Place central Mob Spawner
    this.setBlock(dyX, dyY + 1, dyZ, BlockType.SPAWNER);

    // Place Lava Dungeon Chest
    this.setBlock(dyX + 2, dyY + 1, dyZ + 2, BlockType.CHEST);
    this.chests[this.getBlockKey(dyX + 2, dyY + 1, dyZ + 2)] = this.createLoot([
      { id: "diamond_sword", name: "钻石剑", type: "tool", count: 1, icon: "⚔️", strength: 8, durability: 1561, maxDurability: 1561, description: "锋利无双的钻石神剑，伤害惊人。" },
      { id: "diamond", name: "钻石", type: "material", count: 5, icon: "💎" },
      { id: "golden_apple", name: "附魔金苹果", type: "food", count: 2, icon: "🍏", healing: 20, description: "神话般的食物，瞬间回满生命，并提供高额抗性。" },
      { id: "gold_block", name: "金块", type: "material", count: 4, icon: "🧈" },
      { id: "obsidian", name: "黑曜石", type: "material", count: 10, icon: "🧱", description: "坚不可摧的黑曜石，由水与岩浆浇灌而成。" }
    ]);
  }

  // Structure 4: Jungle Temple (🏛️)
  private carveJungleTemple() {
    // Coords: Jungle area (X=6..11, Z=6..11) on surface (Y=23..29)
    const tx = this.scaleX(8), tz = this.scaleZ(8), ty = 23;

    // Moss stone shell
    for (let x = tx - 3; x <= tx + 3; x++) {
      for (let z = tz - 3; z <= tz + 3; z++) {
        for (let y = ty; y <= ty + 6; y++) {
          const isWall = x === tx - 3 || x === tx + 3 || z === tz - 3 || z === tz + 3 || y === ty + 6;
          if (isWall) {
            this.setBlock(x, y, z, BlockType.MOSS_STONE);
          } else {
            this.setBlock(x, y, z, BlockType.AIR);
          }
        }
      }
    }

    // Temple entrance door at front side
    this.setBlock(tx, ty + 1, tz - 3, BlockType.AIR);
    this.setBlock(tx, ty + 2, tz - 3, BlockType.AIR);

    // Dig a basement trap room
    for (let x = tx - 2; x <= tx + 2; x++) {
      for (let z = tz - 2; z <= tz + 2; z++) {
        for (let y = ty - 4; y < ty; y++) {
          this.setBlock(x, y, z, BlockType.AIR);
        }
      }
    }

    // Ladder down to basement
    for (let y = ty - 4; y < ty; y++) {
      this.setBlock(tx - 2, y, tz - 2, BlockType.LADDER);
    }

    // Trap trigger: Pressure Plate (represented by plank) at X=tx, Y=ty-4, Z=tz
    this.setBlock(tx, ty - 4, tz, BlockType.PLANK); // Redstone trap plate

    // Place explosive TNT underneath!
    this.setBlock(tx, ty - 5, tz, BlockType.TNT);

    // Temple Treasure Chest
    this.setBlock(tx + 2, ty - 4, tz + 2, BlockType.CHEST);
    this.chests[this.getBlockKey(tx + 2, ty - 4, tz + 2)] = this.createLoot([
      { id: "gold_ingot", name: "金锭", type: "material", count: 18, icon: "🟡" },
      { id: "diamond", name: "钻石", type: "material", count: 2, icon: "💎" },
      { id: "emerald", name: "绿宝石", type: "material", count: 12, icon: "🟢", description: "村民进行交易的珍贵绿宝石。" },
      { id: "cookie", name: "曲奇饼干", type: "food", count: 16, icon: "🍪", healing: 2 }
    ]);
  }

  // Structure 5: Underwater Ruins (🔱)
  private carveOceanRuins() {
    // Coords: Deep Ocean (X=38..44, Z=38..44, Y=10..16) submerged in deep water
    const ox = this.scaleX(41), oz = this.scaleZ(41), oy = 10;

    // Build subaqueous prismarine structure
    for (let x = ox - 3; x <= ox + 3; x++) {
      for (let z = oz - 3; z <= oz + 3; z++) {
        for (let y = oy; y <= oy + 5; y++) {
          const isWall = x === ox - 3 || x === ox + 3 || z === oz - 3 || z === oz + 3 || y === oy + 5;
          if (isWall) {
            this.setBlock(x, y, z, BlockType.PRISMARINE);
          } else {
            // Submerged inside, fill with WATER!
            this.setBlock(x, y, z, BlockType.WATER);
          }
        }
      }
    }

    // Create open entrance slits
    this.setBlock(ox, oy + 1, oz - 3, BlockType.WATER);
    this.setBlock(ox, oy + 2, oz - 3, BlockType.WATER);

    // Decorate with sponges
    this.setBlock(ox - 2, oy + 1, oz - 2, BlockType.SPONGE);
    this.setBlock(ox + 2, oy + 1, oz + 2, BlockType.SPONGE);

    // Chest with wet sponge and ocean diving potion!
    this.setBlock(ox, oy + 1, oz + 2, BlockType.CHEST);
    this.chests[this.getBlockKey(ox, oy + 1, oz + 2)] = this.createLoot([
      { id: "water_breath_potion", name: "水下呼吸药水", type: "potion", count: 1, icon: "🧪", description: "喝下后解锁在水底无限潜水、永远不会缺氧的祝福。" },
      { id: "sponge", name: "湿海绵", type: "block", blockType: BlockType.SPONGE, count: 4, icon: "🧽", description: "吸水能力极强的水晶海绵。" },
      { id: "prismarine_block", name: "海晶石方块", type: "block", blockType: BlockType.PRISMARINE, count: 16, icon: "🧱" },
      { id: "cooked_fish", name: "熟鱼", type: "food", count: 8, icon: "🐟", healing: 5 }
    ]);
  }

  // Small Easter Egg 1: Waterfall secret (🌊)
  private createWaterfallSecret() {
    // Cascade water down at X=6, Z=42, Y=18..31
    const wx = this.scaleX(6), wz = this.scaleZ(42);
    for (let y = 18; y <= 31; y++) {
      this.setBlock(wx, y, wz, BlockType.WATER);
    }

    // Behind water (Z=44, X=6, Y=22) - carve a secret stone room
    this.setBlock(wx, 21, wz + 2, BlockType.STONE);
    this.setBlock(wx, 22, wz + 2, BlockType.AIR);
    this.setBlock(wx, 23, wz + 2, BlockType.AIR);
    
    // Secret room expansion
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = 2; dz <= 3; dz++) {
        this.setBlock(wx + dx, 22, wz + dz, BlockType.AIR);
        this.setBlock(wx + dx, 23, wz + dz, BlockType.AIR);
      }
    }

    // Place secret chest
    this.setBlock(wx, 22, wz + 3, BlockType.CHEST);
    this.chests[this.getBlockKey(wx, 22, wz + 3)] = this.createLoot([
      { id: "gold_sword", name: "黄金圣剑", type: "tool", count: 1, icon: "🗡️", strength: 6, durability: 32, maxDurability: 32, description: "闪耀尊贵金光的远古宝剑。" },
      { id: "cake", name: "水蜜蛋糕", type: "food", count: 2, icon: "🍰", healing: 12, description: "香甜软糯的草莓蛋糕，恢复极高饥饿。" }
    ]);
  }

  // Small Easter Egg 2: Floating island cave (☁️)
  private createFloatingIslandCave() {
    // Generate a floating voxel cloud or rocky island high in the sky (X=12, Y=29, Z=32)
    const fx = this.scaleX(12), fy = 29, fz = this.scaleZ(32);

    // Small floating platform
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -2; dz <= 2; dz++) {
        const dist = Math.abs(dx) + Math.abs(dz);
        if (dist <= 3) {
          this.setBlock(fx + dx, fy, fz + dz, BlockType.STONE);
          this.setBlock(fx + dx, fy + 1, fz + dz, BlockType.SNOW);
        }
      }
    }

    // Place diamond ore on the floating island!
    this.setBlock(fx, fy + 1, fz, BlockType.DIAMOND_ORE);

    // Small chest
    this.setBlock(fx - 1, fy + 1, fz, BlockType.CHEST);
    this.chests[this.getBlockKey(fx - 1, fy + 1, fz)] = this.createLoot([
      { id: "enchanted_diamond_pick", name: "附魔钻石镐 (效率X)", type: "tool", count: 1, icon: "⛏️", strength: 10, durability: 1561, maxDurability: 1561, description: "至高天神祝福过的钻石镐，轻敲任何矿石便会瞬间粉碎。" },
      { id: "apple", name: "红苹果", type: "food", count: 6, icon: "🍎", healing: 4 }
    ]);
  }

  // Small Easter Egg 3: Sealed Chamber (📦)
  private createSealedChamber() {
    // Completely solid rock chamber at X=38, Z=38, Y=6
    const sx = this.scaleX(38), sy = 6, sz = this.scaleZ(38);

    // Enclosing stone is already stone. We just hollow a 1x1x1 room
    this.setBlock(sx, sy, sz, BlockType.AIR);
    this.setBlock(sx, sy + 1, sz, BlockType.AIR);

    // Place secret chest
    this.setBlock(sx, sy, sz, BlockType.CHEST);
    this.chests[this.getBlockKey(sx, sy, sz)] = this.createLoot([
      { id: "heart_of_ocean", name: "海洋之心", type: "material", count: 1, icon: "🔵", description: "凝聚了深渊潮汐力量的钻石级魔法核心，象征着征服海洋的最高荣誉。" },
      { id: "diamond_block", name: "钻石块", type: "material", count: 2, icon: "💎" }
    ]);
  }

  // Check structure discovery based on bounding boxes
  public checkStructureDiscovery(px: number, py: number, pz: number, onDiscover: (structId: string) => void) {
    const playerX = Math.floor(px);
    const playerY = Math.floor(py);
    const playerZ = Math.floor(pz);

    this.structures.forEach((struct) => {
      if (struct.found) return;

      let isInside = false;

      if (struct.id === "shallow_cave") {
        // Range: rx=12, ry=17, rz=38
        isInside = Math.abs(playerX - this.scaleX(12)) <= 3 && Math.abs(playerY - 17) <= 3 && Math.abs(playerZ - this.scaleZ(38)) <= 3;
      } else if (struct.id === "mineshaft") {
        // Range: X=20..32, Z=10..24, Y=12..15
        isInside = playerX >= this.scaleX(20) && playerX <= this.scaleX(32) && playerY >= 11 && playerY <= 16 && playerZ >= this.scaleZ(10) && playerZ <= this.scaleZ(24);
      } else if (struct.id === "lava_dungeon") {
        // Range: X=21..28, Z=21..28, Y=3..8
        isInside = playerX >= this.scaleX(21) && playerX <= this.scaleX(28) && playerY >= 3 && playerY <= 8 && playerZ >= this.scaleZ(21) && playerZ <= this.scaleZ(28);
      } else if (struct.id === "jungle_temple") {
        // Range: X=6..11, Z=6..11, Y=19..30
        isInside = playerX >= this.scaleX(5) && playerX <= this.scaleX(12) && playerY >= 18 && playerY <= 30 && playerZ >= this.scaleZ(5) && playerZ <= this.scaleZ(12);
      } else if (struct.id === "ocean_ruins") {
        // Range: X=38..44, Z=38..44, Y=10..16
        isInside = playerX >= this.scaleX(37) && playerX <= this.scaleX(45) && playerY >= 9 && playerY <= 17 && playerZ >= this.scaleZ(37) && playerZ <= this.scaleZ(45);
      } else if (struct.id === "waterfall_secret") {
        // Range: X=6, Y=22, Z=44
        isInside = Math.abs(playerX - this.scaleX(6)) <= 2 && Math.abs(playerY - 22) <= 2 && Math.abs(playerZ - this.scaleZ(44)) <= 2;
      } else if (struct.id === "floating_cave") {
        // Range: X=12, Y=29, Z=32
        isInside = Math.abs(playerX - this.scaleX(12)) <= 3 && Math.abs(playerY - 30) <= 3 && Math.abs(playerZ - this.scaleZ(32)) <= 3;
      } else if (struct.id === "sealed_chamber") {
        // Range: X=38, Y=6, Z=38
        isInside = Math.abs(playerX - this.scaleX(38)) <= 1 && Math.abs(playerY - 6) <= 1 && Math.abs(playerZ - this.scaleZ(38)) <= 1;
      }

      if (isInside) {
        struct.found = true;
        onDiscover(struct.id);
      }
    });
  }
}
