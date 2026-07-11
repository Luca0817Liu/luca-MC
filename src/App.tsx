import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Trophy, HelpCircle, Eye, Compass, Volume2, VolumeX, Shield, Play, RotateCcw, Swords, ArrowLeft, RotateCw } from "lucide-react";
import { GameMode, Item, BlockType, PlayerStats } from "./types";
import { World, WORLD_WIDTH, WORLD_HEIGHT, WORLD_DEPTH, initialStructures } from "./game/World";
import { GameEngine } from "./game/GameEngine";
import { audioManager } from "./utils/audio";
import { Menu } from "./components/Menu";
import { HUD } from "./components/HUD";
import { CraftingPanel } from "./components/CraftingPanel";
import { LoadingScreen } from "./components/LoadingScreen";

// Starter Item Pack for a solid, fun, non-grindy immediate sandbox experience
const createStarterInventory = (): (Item | null)[] => {
  const inv: (Item | null)[] = Array(36).fill(null);
  
  // Slot 1: Stone Pickaxe
  inv[0] = { id: "stone_pick", name: "石镐", type: "tool", count: 1, maxCount: 1, icon: "⛏️", strength: 2, durability: 131, maxDurability: 131, description: "坚固的石镐，可以用来采集铁矿石。" };
  // Slot 2: Iron Sword
  inv[1] = { id: "iron_sword", name: "铁剑", type: "tool", count: 1, maxCount: 1, icon: "⚔️", strength: 6, durability: 250, maxDurability: 250, description: "锋利坚硬的钢铁长剑，斩妖除魔。" };
  // Slot 3: Wood Logs (WOOD block)
  inv[2] = { id: "wood_log", name: "橡木原木", type: "block", blockType: BlockType.WOOD, count: 16, maxCount: 64, icon: "🪵" };
  // Slot 4: Dirt Blocks (DIRT block)
  inv[3] = { id: "dirt_block", name: "泥土方块", type: "block", blockType: BlockType.DIRT, count: 32, maxCount: 64, icon: "🟫" };
  // Slot 5: Stone Blocks (STONE block)
  inv[4] = { id: "stone_block", name: "石头方块", type: "block", blockType: BlockType.STONE, count: 16, maxCount: 64, icon: "🪨" };
  // Slot 6: Coal Items
  inv[5] = { id: "coal", name: "煤炭", type: "material", count: 12, maxCount: 64, icon: "⚫" };
  // Slot 7: Bread Food Items
  inv[6] = { id: "bread", name: "小麦面包", type: "food", count: 10, maxCount: 64, icon: "🍞", healing: 6, description: "松软的小麦面包，迅速充饥。" };
  // Slot 8: Torches (TORCH block)
  inv[7] = { id: "torch", name: "自发光火把", type: "block", blockType: BlockType.TORCH, count: 16, maxCount: 64, icon: "🕯️" };
  // Slot 9: Water Breathing Potion Potion
  inv[8] = { id: "water_breath_potion", name: "水下呼吸药水", type: "potion", count: 1, maxCount: 1, icon: "🧪", description: "喝下后解锁在深渊大洋水底无限呼吸的能力。" };

  return inv;
};

interface PickupNotice {
  id: string;
  name: string;
  icon: string;
  count: number;
}

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const worldRef = useRef<World | null>(null);

  // Active Screen states
  const [isGameActive, setIsGameActive] = useState(false);
  const [tabActive, setTabActive] = useState<"hud" | "craft" | "smelt" | "inventory" | "chest" | "pause" | "mods">("pause");

  // Loading state
  const [isLoading, setIsLoading] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadStage, setLoadStage] = useState("terrain");

  const [activeMods, setActiveMods] = useState({
    superJump: false,
    veinMiner: false,
    lightningStrike: false,
    speedHacks: false,
    regenMod: false,
    creativeFly: false,
  });

  const handleToggleMod = (modName: string) => {
    setActiveMods((prev) => {
      const nextActive = !prev[modName as keyof typeof prev];
      engineRef.current?.setModActive(modName, nextActive);
      return {
        ...prev,
        [modName]: nextActive,
      };
    });
  };

  // Survival HP and stats
  const [hp, setHp] = useState(20);
  const [hunger, setHunger] = useState(20);
  const [breath, setBreath] = useState(10);
  const [activeBiome, setActiveBiome] = useState("温暖平原 (Plains)");
  const [currentWeather, setCurrentWeather] = useState<"clear" | "rain" | "snow">("clear");
  const [nearbyZombies, setNearbyZombies] = useState<{ id: string; hp: number; maxHp: number; dist: number }[]>([]);
  const [currentMode, setCurrentMode] = useState<GameMode>(GameMode.SURVIVAL);
  const [statistics, setStatistics] = useState<PlayerStats>({
    blocksMined: 0,
    blocksPlaced: 0,
    mobsKilled: 0,
    structuresDiscovered: 0,
    diamondsCollected: 0
  });

  // Hotbar indices
  const [inventory, setInventory] = useState<(Item | null)[]>(createStarterInventory());
  const [activeHotbarIndex, setActiveHotbarIndex] = useState(0);

  const inventoryRef = useRef<(Item | null)[]>(inventory);
  useEffect(() => {
    inventoryRef.current = inventory;
  }, [inventory]);

  // Discoveries and Achievements Lists loaded from storage
  const [unlockedStructures, setUnlockedStructures] = useState<string[]>([]);
  const [unlockedAchievements, setUnlockedAchievements] = useState<string[]>([]);

  // Sound and settings
  const [quality, setQuality] = useState<"low" | "medium" | "high">("medium");
  const [isMuted, setIsMuted] = useState(false);

  // Smelting Furnace active containers
  const [furnaceInput, setFurnaceInput] = useState<Item | null>(null);
  const [furnaceFuel, setFurnaceFuel] = useState<Item | null>(null);
  const [furnaceOutput, setFurnaceOutput] = useState<Item | null>(null);

  // Chest interactive containers
  const [activeChestCoords, setActiveChestCoords] = useState<{ x: number; y: number; z: number } | null>(null);
  const [chestContents, setChestContentsState] = useState<(Item | null)[]>(Array(27).fill(null));

  // Dynamic banner alert notices
  const [alertNotice, setAlertNotice] = useState<{ title: string; subtitle: string; icon: string } | null>(null);

  // Item pickup notification overlay
  const [pickupNotices, setPickupNotices] = useState<PickupNotice[]>([]);

  const addPickupNotice = (item: Item) => {
    setPickupNotices((prev) => {
      const existingIdx = prev.findIndex((n) => n.name === item.name);
      if (existingIdx !== -1) {
        const copy = [...prev];
        copy[existingIdx] = {
          ...copy[existingIdx],
          count: copy[existingIdx].count + item.count
        };
        return copy;
      } else {
        return [...prev, { id: Math.random().toString(), name: item.name, icon: item.icon, count: item.count }];
      }
    });
    
    setTimeout(() => {
      setPickupNotices((prev) => prev.filter((n) => n.name !== item.name));
    }, 3000);
  };

  const handleItemPickup = (pickedItem: Item): boolean => {
    const currentInv = inventoryRef.current;
    let canFit = false;
    let tempCount = pickedItem.count;
    
    for (const item of currentInv) {
      if (item && item.id === pickedItem.id && item.count < item.maxCount) {
        tempCount -= (item.maxCount - item.count);
        if (tempCount <= 0) {
          canFit = true;
          break;
        }
      }
    }
    
    if (tempCount > 0) {
      const hasEmpty = currentInv.some(item => item === null);
      if (hasEmpty) {
        canFit = true;
      }
    }
    
    if (!canFit) {
      setAlertNotice({
        title: "🎒 背包已满！",
        subtitle: `无法捡起 ${pickedItem.icon} ${pickedItem.name}`,
        icon: "⚠️"
      });
      setTimeout(() => setAlertNotice(null), 2500);
      return false;
    }

    setInventory((prev) => {
      const copy = [...prev];
      let remaining = pickedItem.count;
      
      for (let i = 0; i < copy.length; i++) {
        const item = copy[i];
        if (item && item.id === pickedItem.id && item.count < item.maxCount) {
          const addAmt = Math.min(remaining, item.maxCount - item.count);
          item.count += addAmt;
          remaining -= addAmt;
          if (remaining <= 0) break;
        }
      }
      
      if (remaining > 0) {
        const emptyIdx = copy.indexOf(null);
        if (emptyIdx !== -1) {
          copy[emptyIdx] = { ...pickedItem, count: remaining };
        }
      }
      
      return copy;
    });

    addPickupNotice(pickedItem);
    return true;
  };

  // Radar coordinate tracking
  const [playerX, setPlayerX] = useState(24);
  const [playerY, setPlayerY] = useState(25);
  const [playerZ, setPlayerZ] = useState(24);
  const [worldBlocksSave, setWorldBlocksSave] = useState<Record<string, number>>({});

  // 1. Initial State Loading on Mount (LIGHTWEIGHT - no world generation)
  useEffect(() => {
    // Load muting
    const savedMuted = localStorage.getItem("minecraft_muted") === "true";
    setIsMuted(savedMuted);
    audioManager.setMute(savedMuted);

    // Load quality
    const savedQual = localStorage.getItem("minecraft_quality") as "low" | "medium" | "high";
    if (savedQual) setQuality(savedQual);

    // Load achievements & structures
    const savedStructs = localStorage.getItem("minecraft_unlocked_structures");
    if (savedStructs) setUnlockedStructures(JSON.parse(savedStructs));

    const savedAchs = localStorage.getItem("minecraft_unlocked_achievements");
    if (savedAchs) setUnlockedAchievements(JSON.parse(savedAchs));

    // Load inventory
    const savedInv = localStorage.getItem("minecraft_inventory_bag");
    if (savedInv) setInventory(JSON.parse(savedInv));

    // Create world instance (don't generate yet - defer to game start)
    const worldInstance = new World();
    worldRef.current = worldInstance;

    // Load world from save if exists, otherwise mark as needing generation
    const savedBlocks = localStorage.getItem("minecraft_world_blocks");
    if (savedBlocks) {
      worldInstance.blocks = JSON.parse(savedBlocks);
      setWorldBlocksSave({ ...worldInstance.blocks });
    }

    // Load chest contents
    const savedChests = localStorage.getItem("minecraft_world_chests");
    if (savedChests) {
      worldInstance.chests = JSON.parse(savedChests);
    }
  }, []);

  // Update selected hotbar item reference in 3D Engine
  useEffect(() => {
    if (engineRef.current) {
      const activeItem = inventory[activeHotbarIndex];
      engineRef.current.updateSelectedItem(activeItem);

      // Trigger food eating if right click is holding edible items
      if (activeItem && activeItem.type === "potion" && activeItem.id === "water_breath_potion") {
        engineRef.current.activateWaterPotion();
        // Consume potion
        setInventory((prev) => {
          const copy = [...prev];
          copy[activeHotbarIndex] = null;
          return copy;
        });
      } else if (activeItem && activeItem.type === "food" && hunger < 20) {
        // Simple click eat or trigger
        if (hp > 0) {
          engineRef.current.eatFood(activeItem.healing || 4);
          setInventory((prev) => {
            const copy = [...prev];
            if (copy[activeHotbarIndex]!.count > 1) {
              copy[activeHotbarIndex]!.count--;
            } else {
              copy[activeHotbarIndex] = null;
            }
            return copy;
          });
        }
      }
    }
    // Save inventory changes to local storage on modification
    localStorage.setItem("minecraft_inventory_bag", JSON.stringify(inventory));
  }, [inventory, activeHotbarIndex]);

  // Pause and Keyboard Hotkeys manager
  useEffect(() => {
    const handleKeys = (e: KeyboardEvent) => {
      if (!isGameActive) return;

      const key = e.key;
      // Numeric shortcuts 1-9
      if (key >= "1" && key <= "9") {
        setActiveHotbarIndex(parseInt(key) - 1);
      }

      // E or I keys open the inventory/crafting panels
      if (e.code === "KeyE" || e.code === "KeyI") {
        if (tabActive === "hud") {
          setTabActive("inventory");
        } else {
          setTabActive("hud");
        }
      }

      // M key opens Mods panel
      if (e.code === "KeyM") {
        if (tabActive === "hud") {
          setTabActive("mods");
        } else {
          setTabActive("hud");
        }
      }

      // ESC key opens pause overlay
      if (e.key === "Escape") {
        if (tabActive === "hud") {
          setTabActive("pause");
        } else {
          setTabActive("hud");
        }
      }
    };

    window.addEventListener("keydown", handleKeys);
    return () => window.removeEventListener("keydown", handleKeys);
  }, [isGameActive, tabActive]);

  // Start voxel 3D game sandbox viewport (async with loading screen)
  const handleStartGame = async (mode: GameMode) => {
    setCurrentMode(mode);
    setIsGameActive(true);
    setTabActive("hud");
    setIsLoading(true);
    setLoadProgress(0);
    setLoadStage("terrain");

    // Start atmospheric BGM
    audioManager.setMute(isMuted);
    audioManager.startBGM("overworld");

    const world = worldRef.current!;

    // Phase 1: Generate world if needed (async chunked)
    if (Object.keys(world.blocks).length === 0) {
      setLoadStage("terrain");
      await world.generateWorldAsync((progress: number) => {
        setLoadProgress(progress * 0.45); // terrain = 0-45%
      });
    }
    setLoadProgress(45);
    setWorldBlocksSave({ ...world.blocks });

    // Phase 2: Build 3D meshes (async chunked)
    setLoadStage("meshes");
    await new Promise<void>(async (resolve) => {
      if (containerRef.current && !engineRef.current) {
        const engine = new GameEngine(containerRef.current, world, {
          onUpdateStats: (newHp, newHunger, newBreath, biome, stats) => {
            setHp(newHp);
            setHunger(newHunger);
            setBreath(newBreath);
            setActiveBiome(biome);
            setStatistics({ ...stats });
            if (engineRef.current) {
              setPlayerX(engineRef.current.playerPos.x);
              setPlayerY(engineRef.current.playerPos.y);
              setPlayerZ(engineRef.current.playerPos.z);
            }
          },
          onStructureDiscovered: (name, icon) => {
            handleStructureDiscovered(name, icon);
          },
          onAchievementUnlocked: (id, title) => {
            handleAchievementUnlocked(id, title);
          },
          onInventoryUpdate: (inv) => {
            setInventory(inv);
          },
          onOpenChest: (x, y, z, contents) => {
            setActiveChestCoords({ x, y, z });
            setChestContentsState([...contents]);
            setTabActive("chest");
          },
          onWeatherChange: (weather) => {
            setCurrentWeather(weather);
          },
          onNearbyZombiesUpdate: (zombies) => {
            setNearbyZombies(zombies);
          },
          onItemPickup: (item) => {
            return handleItemPickup(item);
          }
        });

        engine.setGameMode(mode);
        engine.setQuality(quality);
        engineRef.current = engine;

        // Await the async mesh rebuilding
        await engine.rebuildVoxelMeshesAsync((progress: number) => {
          setLoadProgress(45 + progress * 0.45); // meshes = 45-90%
        });
        setLoadProgress(90);
        resolve();
      } else if (engineRef.current) {
        engineRef.current.setGameMode(mode);
        await engineRef.current.rebuildVoxelMeshesAsync((progress: number) => {
          setLoadProgress(45 + progress * 0.45);
        });
        setLoadProgress(90);
        resolve();
      } else {
        resolve();
      }
    });

    // Phase 3: Spawn mobs (reduced count, async)
    setLoadStage("mobs");
    if (engineRef.current) {
      engineRef.current.spawnMobsAsync(15, (progress: number) => {
        setLoadProgress(90 + progress * 0.1); // mobs = 90-100%
      });
    }

    // Complete!
    setLoadProgress(100);
    setLoadStage("complete");

    // Brief delay to show 100% complete
    await new Promise(r => setTimeout(r, 300));
    setIsLoading(false);
  };

  const handleResetWorld = async () => {
    // Wipe saves
    localStorage.removeItem("minecraft_world_blocks");
    localStorage.removeItem("minecraft_world_chests");
    localStorage.removeItem("minecraft_unlocked_structures");
    localStorage.removeItem("minecraft_unlocked_achievements");
    localStorage.removeItem("minecraft_inventory_bag");

    setUnlockedStructures([]);
    setUnlockedAchievements([]);
    setInventory(createStarterInventory());

    // Show loading screen during regeneration
    setIsLoading(true);
    setLoadProgress(0);
    setLoadStage("terrain");

    // Regenerate fresh world
    const worldInstance = new World();
    await worldInstance.generateWorldAsync((progress: number) => {
      setLoadProgress(progress * 0.5);
    });
    worldRef.current = worldInstance;
    setWorldBlocksSave({ ...worldInstance.blocks });

    // Rebuild meshes
    setLoadStage("meshes");
    if (engineRef.current) {
      engineRef.current.world = worldInstance;
      await engineRef.current.rebuildVoxelMeshesAsync((progress: number) => {
        setLoadProgress(50 + progress * 0.5);
      });
    }

    setLoadProgress(100);
    setLoadStage("complete");
    await new Promise(r => setTimeout(r, 300));
    setIsLoading(false);
  };

  const handleAchievementUnlocked = (id: string, title: string) => {
    setUnlockedAchievements((prev) => {
      if (prev.includes(id)) return prev;
      const updated = [...prev, id];
      localStorage.setItem("minecraft_unlocked_achievements", JSON.stringify(updated));

      // Trigger banner popup alert notice
      setAlertNotice({
        title: "🏆 达成荣耀成就！",
        subtitle: title,
        icon: "✨"
      });
      setTimeout(() => setAlertNotice(null), 3500);

      return updated;
    });
  };

  const handleStructureDiscovered = (name: string, icon: string) => {
    // Add to unlocked list
    const foundId = initialStructures.find((s) => s.name === name)?.id;
    if (foundId) {
      setUnlockedStructures((prev) => {
        if (prev.includes(foundId)) return prev;
        const updated = [...prev, foundId];
        localStorage.setItem("minecraft_unlocked_structures", JSON.stringify(updated));

        // Trigger banner alert notice
        setAlertNotice({
          title: "🏛️ 发现神秘地下空间！",
          subtitle: `${icon} ${name}`,
          icon: "🌟"
        });
        setTimeout(() => setAlertNotice(null), 4000);

        return updated;
      });
    }
  };

  // Mute volume toggler
  const handleToggleMute = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    audioManager.setMute(nextMute);
    localStorage.setItem("minecraft_muted", nextMute ? "true" : "false");
  };

  // Quality adjuster
  const handleSetQuality = (q: "low" | "medium" | "high") => {
    setQuality(q);
    localStorage.setItem("minecraft_quality", q);
    if (engineRef.current) {
      engineRef.current.setQuality(q);
    }
  };

  // Save chest loot contents synchronized with World
  const handleSetChestContents = (coordKey: string, items: (Item | null)[]) => {
    setChestContentsState(items);
    if (worldRef.current) {
      worldRef.current.chests[coordKey] = items;
      localStorage.setItem("minecraft_world_chests", JSON.stringify(worldRef.current.chests));
    }
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black text-white select-none">

      {/* 0. LOADING SCREEN (shown during async world generation) */}
      {isLoading && (
        <LoadingScreen progress={loadProgress} stage={loadStage} />
      )}

      {/* 3D WebGL Canvas container element viewport */}
      <div
        ref={containerRef}
        className={`w-full h-full transition-all duration-300 ${
          tabActive !== "hud" || isLoading ? "blur-md pointer-events-none scale-95" : ""
        }`}
      />

      {/* 1. INTERACTIVE BOTTOM HEADS UP HUD LAYER */}
      {isGameActive && tabActive === "hud" && (
        <HUD
          hp={hp}
          hunger={hunger}
          breath={breath}
          activeBiome={activeBiome}
          statistics={statistics}
          currentMode={currentMode}
          hotbar={inventory.slice(0, 9)}
          activeHotbarIndex={activeHotbarIndex}
          onSelectHotbar={setActiveHotbarIndex}
          onMobileMove={(dx, dy) => engineRef.current?.mobileMove(dx, dy)}
          onMobileJump={(press) => engineRef.current?.mobileJump(press)}
          onMobileDig={() => engineRef.current?.mobileDig()}
          onMobilePlace={() => engineRef.current?.mobilePlace()}
          onMobileAttack={() => engineRef.current?.attackMob()}
          onToggleCamera={() => engineRef.current?.toggleCamera()}
          onOpenMenu={() => setTabActive("pause")}
          onOpenMods={() => setTabActive("mods")}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          playerPos={{ x: playerX, y: playerY, z: playerZ }}
          worldBlocks={worldBlocksSave}
          currentWeather={currentWeather}
          nearbyZombies={nearbyZombies}
          onChangeWeather={(w) => engineRef.current?.setWeather(w)}
        />
      )}

      {/* 2. MAIN ENTRANCE MENU OR PAUSE PARENT MODALS */}
      {(!isGameActive || tabActive === "pause") && (
        <div className="absolute inset-0 flex flex-col justify-center items-center bg-black/60 z-50 backdrop-blur-xs">
          {tabActive === "pause" && isGameActive && (
            <button
              onClick={() => setTabActive("hud")}
              className="absolute top-4 left-4 mc-btn px-3 py-1.5 text-xs text-white flex items-center gap-1 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> 继续探索世界
            </button>
          )}

          <Menu
            onStartGame={handleStartGame}
            unlockedStructures={unlockedStructures}
            unlockedAchievements={unlockedAchievements}
            quality={quality}
            setQuality={handleSetQuality}
            isMuted={isMuted}
            onToggleMute={handleToggleMute}
            onResetWorld={handleResetWorld}
          />
        </div>
      )}

      {/* 3. MULTI-INTERACTIVE CONTAINERS OVERLAYS (Backpack, Crafting, Smelting, Chests) */}
      <AnimatePresence>
        {isGameActive && tabActive !== "hud" && tabActive !== "pause" && (
          <CraftingPanel
            inventory={inventory}
            setInventory={setInventory}
            currentTab={tabActive === "chest" ? "chest" : tabActive}
            onClose={() => setTabActive("hud")}
            furnaceInput={furnaceInput}
            setFurnaceInput={setFurnaceInput}
            furnaceFuel={furnaceFuel}
            setFurnaceFuel={setFurnaceFuel}
            furnaceOutput={furnaceOutput}
            setFurnaceOutput={setFurnaceOutput}
            activeChestCoords={activeChestCoords}
            chestContents={chestContents}
            setChestContents={handleSetChestContents}
            activeMods={activeMods}
            onToggleMod={handleToggleMod}
          />
        )}
      </AnimatePresence>

      {/* 4. FLYING REWARD GOLD ACHIEVEMENTS & EXPLORABLE DISCOVERY POPUP BANNERS */}
      <AnimatePresence>
        {alertNotice && (
          <motion.div
            initial={{ y: -60, opacity: 0, scale: 0.95 }}
            animate={{ y: 20, opacity: 1, scale: 1 }}
            exit={{ y: -60, opacity: 0, scale: 0.95 }}
            className="absolute top-4 left-1/2 -translate-x-1/2 z-50 bg-zinc-900 border-4 border-yellow-500 p-3 rounded shadow-2xl flex items-center gap-3 w-80 mc-pixel-border"
          >
            <span className="text-3xl filter drop-shadow animate-bounce">{alertNotice.icon}</span>
            <div className="flex-1">
              <h3 className="text-xs font-display font-black text-yellow-400 uppercase tracking-widest leading-none">
                {alertNotice.title}
              </h3>
              <p className="text-[11px] text-white font-bold mt-1 font-mono">{alertNotice.subtitle}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 5. ITEM PICKUP FLOATING NOTIFICATIONS */}
      <div className="absolute right-6 top-1/4 flex flex-col gap-2 z-40 pointer-events-none">
        <AnimatePresence>
          {pickupNotices.map((notice) => (
            <motion.div
              key={notice.id}
              initial={{ opacity: 0, x: 50, scale: 0.9 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 50, scale: 0.9 }}
              transition={{ duration: 0.2 }}
              className="bg-zinc-900/95 border-2 border-green-500 p-2.5 rounded shadow-xl flex items-center gap-3 pointer-events-none mc-pixel-border w-48"
            >
              <span className="text-2xl filter drop-shadow">{notice.icon}</span>
              <div className="flex flex-col">
                <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">已拾取</span>
                <span className="text-xs font-black text-green-400 font-mono">
                  +{notice.count} {notice.name}
                </span>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

    </div>
  );
}
export { App };
