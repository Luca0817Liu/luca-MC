export enum BlockType {
  AIR = 0,
  GRASS = 1,
  DIRT = 2,
  STONE = 3,
  WOOD = 4,
  LEAVES = 5,
  GLASS = 6,
  SAND = 7,
  COAL_ORE = 8,
  IRON_ORE = 9,
  GOLD_ORE = 10,
  DIAMOND_ORE = 11,
  TNT = 12,
  LAVA = 13,
  WATER = 14,
  PLANK = 15,
  CRAFTING_TABLE = 16,
  FURNACE = 17,
  CHEST = 18,
  TORCH = 19,
  LADDER = 20,
  SNOW = 21,
  MOSS_STONE = 22,
  SANDSTONE = 23,
  PRISMARINE = 24,
  SPONGE = 25,
  SPAWNER = 26
}

export enum GameMode {
  SURVIVAL = "survival",
  CREATIVE = "creative"
}

export interface Item {
  id: string;
  name: string;
  type: "block" | "tool" | "food" | "material" | "potion";
  blockType?: BlockType;
  count: number;
  maxCount: number;
  durability?: number;
  maxDurability?: number;
  strength?: number; // for pickaxes, swords
  healing?: number;  // for foods
  icon: string;      // emoji or SVG representation
  description?: string;
}

export interface CraftingRecipe {
  id: string;
  grid: (string | null)[]; // 3x3 pattern of item IDs or categories
  result: {
    itemId: string;
    count: number;
  };
}

export interface SmeltingRecipe {
  input: string;
  result: string;
  resultCount: number;
  cookTimeMs: number;
}

export interface StructureInfo {
  id: string;
  name: string;
  description: string;
  biome: string;
  found: boolean;
  color: string;
  icon: string;
}

export interface AchievementInfo {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  xp: number;
  icon: string;
}

export interface PlayerStats {
  blocksMined: number;
  blocksPlaced: number;
  mobsKilled: number;
  structuresDiscovered: number;
  diamondsCollected: number;
}

export interface GameSaveData {
  worldBlocks: Record<string, number>; // "x,y,z" -> BlockType
  chestContents: Record<string, (Item | null)[]>; // "x,y,z" -> inventory of chests
  inventory: (Item | null)[];
  mode: GameMode;
  stats: PlayerStats;
  unlockedStructures: string[];
  unlockedAchievements: string[];
  playerX: number;
  playerY: number;
  playerZ: number;
  hp: number;
  hunger: number;
}
