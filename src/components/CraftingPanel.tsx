import React, { useState, useEffect } from "react";
import { motion } from "motion/react";
import { Hammer, Flame, Archive, X, Trash2, ArrowRight, Sparkles } from "lucide-react";
import { Item, BlockType } from "../types";
import { audioManager } from "../utils/audio";

interface CraftingPanelProps {
  inventory: (Item | null)[];
  setInventory: React.Dispatch<React.SetStateAction<(Item | null)[]>>;
  currentTab: "craft" | "smelt" | "inventory" | "chest" | "mods";
  onClose: () => void;
  // Furnace active state
  furnaceInput: Item | null;
  setFurnaceInput: React.Dispatch<React.SetStateAction<Item | null>>;
  furnaceFuel: Item | null;
  setFurnaceFuel: React.Dispatch<React.SetStateAction<Item | null>>;
  furnaceOutput: Item | null;
  setFurnaceOutput: React.Dispatch<React.SetStateAction<Item | null>>;
  // Chest coordinates and contents
  activeChestCoords: { x: number; y: number; z: number } | null;
  chestContents: (Item | null)[];
  setChestContents: (coords: string, items: (Item | null)[]) => void;

  // Mods system
  activeMods?: {
    superJump: boolean;
    veinMiner: boolean;
    lightningStrike: boolean;
    speedHacks: boolean;
    regenMod: boolean;
    creativeFly: boolean;
  };
  onToggleMod?: (mod: string) => void;
}

interface Recipe {
  name: string;
  icon: string;
  ingredients: { name: string; icon: string; count: number; checkId: string }[];
  result: Partial<Item>;
}

export const CraftingPanel: React.FC<CraftingPanelProps> = ({
  inventory,
  setInventory,
  currentTab,
  onClose,
  furnaceInput,
  setFurnaceInput,
  furnaceFuel,
  setFurnaceFuel,
  furnaceOutput,
  setFurnaceOutput,
  activeChestCoords,
  chestContents,
  setChestContents,
  activeMods = {
    superJump: false,
    veinMiner: false,
    lightningStrike: false,
    speedHacks: false,
    regenMod: false,
    creativeFly: false,
  },
  onToggleMod = (mod: string) => {}
}) => {
  const [tab, setTab] = useState<"craft" | "smelt" | "inventory" | "chest" | "mods">(currentTab);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);

  // Furnace active burning simulation state
  const [isSmelting, setIsSmelting] = useState(false);
  const [smeltProgress, setSmeltProgress] = useState(0);
  const [fuelProgress, setFuelProgress] = useState(0);

  useEffect(() => {
    setTab(currentTab);
  }, [currentTab]);

  // Crafting recipes definitions list
  const recipes: Recipe[] = [
    {
      name: "木板 x4",
      icon: "🧱",
      ingredients: [{ name: "原木", icon: "🪵", count: 1, checkId: "wood" }],
      result: { id: "plank", name: "木板", type: "block", blockType: BlockType.PLANK, count: 4, icon: "🧱" }
    },
    {
      name: "木棍 x4",
      icon: "🥢",
      ingredients: [{ name: "木板", icon: "🧱", count: 2, checkId: "plank" }],
      result: { id: "stick", name: "木棍", type: "material", count: 4, icon: "🥢" }
    },
    {
      name: "工作台",
      icon: "🟫",
      ingredients: [{ name: "木板", icon: "🧱", count: 4, checkId: "plank" }],
      result: { id: "craft_table", name: "工作台", type: "block", blockType: BlockType.CRAFTING_TABLE, count: 1, icon: "🟫" }
    },
    {
      name: "熔炉",
      icon: "⬛",
      ingredients: [{ name: "石头", icon: "🪨", count: 8, checkId: "stone" }],
      result: { id: "furnace", name: "熔炉", type: "block", blockType: BlockType.FURNACE, count: 1, icon: "⬛" }
    },
    {
      name: "箱子",
      icon: "📦",
      ingredients: [{ name: "木板", icon: "🧱", count: 8, checkId: "plank" }],
      result: { id: "chest", name: "箱子", type: "block", blockType: BlockType.CHEST, count: 1, icon: "📦" }
    },
    {
      name: "火把 x4",
      icon: "🕯️",
      ingredients: [
        { name: "煤炭", icon: "⚫", count: 1, checkId: "coal" },
        { name: "木棍", icon: "🥢", count: 1, checkId: "stick" }
      ],
      result: { id: "torch", name: "火把", type: "block", blockType: BlockType.TORCH, count: 4, icon: "🕯️" }
    },
    {
      name: "梯子 x3",
      icon: "🪜",
      ingredients: [{ name: "木棍", icon: "🥢", count: 7, checkId: "stick" }],
      result: { id: "ladder", name: "梯子", type: "block", blockType: BlockType.LADDER, count: 3, icon: "🪜" }
    },
    {
      name: "木镐",
      icon: "⛏️",
      ingredients: [
        { name: "木板", icon: "🧱", count: 3, checkId: "plank" },
        { name: "木棍", icon: "🥢", count: 2, checkId: "stick" }
      ],
      result: { id: "wood_pick", name: "木镐", type: "tool", count: 1, icon: "⛏️", strength: 1.5, durability: 60, maxDurability: 60, description: "最基础的简陋木镐。" }
    },
    {
      name: "石镐",
      icon: "⛏️",
      ingredients: [
        { name: "石头", icon: "🪨", count: 3, checkId: "stone" },
        { name: "木棍", icon: "🥢", count: 2, checkId: "stick" }
      ],
      result: { id: "stone_pick", name: "石镐", type: "tool", count: 1, icon: "⛏️", strength: 2, durability: 131, maxDurability: 131, description: "坚固的石镐，可以采集铁矿石。" }
    },
    {
      name: "铁镐",
      icon: "⛏️",
      ingredients: [
        { name: "铁锭", icon: "🪙", count: 3, checkId: "iron_ingot" },
        { name: "木棍", icon: "🥢", count: 2, checkId: "stick" }
      ],
      result: { id: "iron_pick", name: "铁镐", type: "tool", count: 1, icon: "⛏️", strength: 3, durability: 250, maxDurability: 250, description: "坚硬铁镐，能够开采钻石。" }
    },
    {
      name: "铁剑",
      icon: "⚔️",
      ingredients: [
        { name: "铁锭", icon: "🪙", count: 2, checkId: "iron_ingot" },
        { name: "木棍", icon: "🥢", count: 1, checkId: "stick" }
      ],
      result: { id: "iron_sword", name: "铁剑", type: "tool", count: 1, icon: "⚔️", strength: 6, durability: 250, maxDurability: 250, description: "锋利的铁剑，能对怪物造成高额伤害。" }
    },
    {
      name: "面包",
      icon: "🍞",
      ingredients: [{ name: "麦子/小麦", icon: "🌾", count: 3, checkId: "wheat" }],
      result: { id: "bread", name: "面包", type: "food", count: 1, icon: "🍞", healing: 6, description: "小麦烘烤的松软面包，恢复饥饿。" }
    }
  ];

  // Helper: Count items in inventory of a specific type
  const countItem = (checkId: string): number => {
    return inventory.reduce((acc, item) => {
      if (item && item.id === checkId) {
        return acc + item.count;
      }
      // Check blockTypes
      if (item && item.blockType !== undefined) {
        if (checkId === "wood" && item.blockType === BlockType.WOOD) return acc + item.count;
        if (checkId === "plank" && item.blockType === BlockType.PLANK) return acc + item.count;
        if (checkId === "stone" && item.blockType === BlockType.STONE) return acc + item.count;
        if (checkId === "coal" && item.blockType === BlockType.COAL_ORE) return acc + item.count;
      }
      return acc;
    }, 0);
  };

  // Quick craft action handler
  const handleCraft = (recipe: Recipe) => {
    // 1. Verify materials
    const canCraft = recipe.ingredients.every((ing) => countItem(ing.checkId) >= ing.count);
    if (!canCraft) {
      audioManager.playHit();
      return;
    }

    // 2. Consume materials
    let updatedInv = [...inventory];
    recipe.ingredients.forEach((ing) => {
      let needed = ing.count;
      for (let i = 0; i < updatedInv.length; i++) {
        const item = updatedInv[i];
        if (item) {
          const isMatch =
            item.id === ing.checkId ||
            (ing.checkId === "wood" && item.blockType === BlockType.WOOD) ||
            (ing.checkId === "plank" && item.blockType === BlockType.PLANK) ||
            (ing.checkId === "stone" && item.blockType === BlockType.STONE) ||
            (ing.checkId === "coal" && item.id === "coal");

          if (isMatch) {
            if (item.count > needed) {
              item.count -= needed;
              needed = 0;
              break;
            } else {
              needed -= item.count;
              updatedInv[i] = null;
            }
          }
        }
      }
    });

    // 3. Add crafted item to bag inventory
    const resultItem: Item = {
      id: recipe.result.id!,
      name: recipe.result.name!,
      type: recipe.result.type!,
      blockType: recipe.result.blockType,
      count: recipe.result.count!,
      maxCount: recipe.result.maxCount || 64,
      icon: recipe.result.icon!,
      strength: recipe.result.strength,
      healing: recipe.result.healing,
      description: recipe.result.description,
      durability: recipe.result.durability,
      maxDurability: recipe.result.maxDurability
    };

    let placed = false;
    // Try stacking
    for (let i = 0; i < updatedInv.length; i++) {
      const slot = updatedInv[i];
      if (slot && slot.id === resultItem.id && slot.count < slot.maxCount) {
        slot.count = Math.min(slot.maxCount, slot.count + resultItem.count);
        placed = true;
        break;
      }
    }

    // Place in empty slot
    if (!placed) {
      for (let i = 0; i < updatedInv.length; i++) {
        if (updatedInv[i] === null) {
          updatedInv[i] = resultItem;
          placed = true;
          break;
        }
      }
    }

    setInventory(updatedInv);
    audioManager.playPlace();
  };

  // Simulated Furnace Roast Ticking Loop
  useEffect(() => {
    let timer: number;
    if (isSmelting) {
      timer = window.setInterval(() => {
        // Core ticking progress
        setSmeltProgress((prev) => {
          if (prev >= 100) {
            // Process Smelt Complete!
            finishSmelting();
            return 0;
          }
          return prev + 5; // progress step
        });

        setFuelProgress((prev) => {
          if (prev <= 0) {
            // Check if there is more fuel to consume
            const hasMoreFuel = consumeFuel();
            if (!hasMoreFuel) {
              setIsSmelting(false);
              return 0;
            }
            return 100;
          }
          return prev - 2.5;
        });
      }, 200);
    }
    return () => clearInterval(timer);
  }, [isSmelting, furnaceInput, furnaceFuel]);

  // Start smelt if conditions are met
  useEffect(() => {
    const canSmelt =
      furnaceInput &&
      (furnaceInput.id === "iron_ore" || furnaceInput.id === "gold_ore" || furnaceInput.id === "raw_meat") &&
      furnaceFuel &&
      (furnaceFuel.id === "coal" || furnaceFuel.id === "plank" || furnaceFuel.id === "wood");

    if (canSmelt && !isSmelting) {
      setIsSmelting(true);
      setFuelProgress(100);
      setSmeltProgress(0);
    }
  }, [furnaceInput, furnaceFuel]);

  const consumeFuel = (): boolean => {
    if (furnaceFuel && furnaceFuel.count > 0) {
      setFurnaceFuel((prev) => {
        if (!prev) return null;
        if (prev.count > 1) {
          return { ...prev, count: prev.count - 1 };
        }
        return null;
      });
      return true;
    }
    return false;
  };

  const finishSmelting = () => {
    audioManager.playSwim(); // sizzle water-like sound

    // Derive result item based on inputs
    let result: Item | null = null;
    if (furnaceInput?.id === "iron_ore" || furnaceInput?.blockType === BlockType.IRON_ORE) {
      result = { id: "iron_ingot", name: "铁锭", type: "material", count: 1, maxCount: 64, icon: "🪙" };
    } else if (furnaceInput?.id === "gold_ore" || furnaceInput?.blockType === BlockType.GOLD_ORE) {
      result = { id: "gold_ingot", name: "金锭", type: "material", count: 1, maxCount: 64, icon: "🟡" };
    } else if (furnaceInput?.id === "coal_ore" || furnaceInput?.blockType === BlockType.COAL_ORE) {
      result = { id: "coal", name: "煤炭", type: "material", count: 1, maxCount: 64, icon: "⚫" };
    }

    if (result) {
      // Deduct input
      setFurnaceInput((prev) => {
        if (!prev) return null;
        if (prev.count > 1) return { ...prev, count: prev.count - 1 };
        return null;
      });

      // Append to output
      setFurnaceOutput((prev) => {
        if (!prev) return result;
        if (prev.id === result!.id) {
          return { ...prev, count: prev.count + 1 };
        }
        return prev;
      });
    }
  }

  // Quick swap inventory slots helper (swaps/moves slots)
  const handleSlotClick = (idx: number, isChest = false) => {
    if (tab === "chest" && activeChestCoords) {
      // Move between Chest and Inventory
      const coordStr = `${activeChestCoords.x},${activeChestCoords.y},${activeChestCoords.z}`;
      if (isChest) {
        // Move from Chest to Bag
        const item = chestContents[idx];
        if (!item) return;

        let updatedBag = [...inventory];
        let placed = false;
        // Stacking
        for (let i = 0; i < updatedBag.length; i++) {
          if (updatedBag[i]?.id === item.id) {
            updatedBag[i]!.count += item.count;
            placed = true;
            break;
          }
        }
        // Empty slot placement
        if (!placed) {
          for (let i = 0; i < updatedBag.length; i++) {
            if (updatedBag[i] === null) {
              updatedBag[i] = item;
              placed = true;
              break;
            }
          }
        }

        if (placed) {
          let updatedChest = [...chestContents];
          updatedChest[idx] = null;
          setChestContents(coordStr, updatedChest);
          setInventory(updatedBag);
          audioManager.playPlace();
        }
      } else {
        // Move from Bag to Chest
        const item = inventory[idx];
        if (!item) return;

        let updatedChest = [...chestContents];
        let placed = false;
        // Stacking
        for (let i = 0; i < updatedChest.length; i++) {
          if (updatedChest[i]?.id === item.id) {
            updatedChest[i]!.count += item.count;
            placed = true;
            break;
          }
        }
        if (!placed) {
          for (let i = 0; i < updatedChest.length; i++) {
            if (updatedChest[i] === null) {
              updatedChest[i] = item;
              placed = true;
              break;
            }
          }
        }

        if (placed) {
          let updatedBag = [...inventory];
          updatedBag[idx] = null;
          setInventory(updatedBag);
          setChestContents(coordStr, updatedChest);
          audioManager.playPlace();
        }
      }
    } else if (tab === "smelt") {
      // Put item in Furnace Input or Fuel
      const item = inventory[idx];
      if (!item) return;

      const isOre = item.id === "iron_ore" || item.id === "gold_ore" || item.blockType === BlockType.IRON_ORE || item.blockType === BlockType.GOLD_ORE || item.blockType === BlockType.COAL_ORE;
      const isFuel = item.id === "coal" || item.blockType === BlockType.WOOD || item.blockType === BlockType.PLANK || item.id === "stick";

      if (isOre && !furnaceInput) {
        setFurnaceInput({ ...item, count: 1 });
        setInventory((prev) => {
          const copy = [...prev];
          if (copy[idx]!.count > 1) {
            copy[idx]!.count--;
          } else {
            copy[idx] = null;
          }
          return copy;
        });
        audioManager.playPlace();
      } else if (isFuel && !furnaceFuel) {
        setFurnaceFuel({ ...item, count: 1 });
        setInventory((prev) => {
          const copy = [...prev];
          if (copy[idx]!.count > 1) {
            copy[idx]!.count--;
          } else {
            copy[idx] = null;
          }
          return copy;
        });
        audioManager.playPlace();
      }
    } else {
      // Tab is Inventory, support discarding or moving to hotbar
      if (selectedSlot === null) {
        setSelectedSlot(idx);
      } else {
        // Swap slots
        const copy = [...inventory];
        const temp = copy[selectedSlot];
        copy[selectedSlot] = copy[idx];
        copy[idx] = temp;
        setInventory(copy);
        setSelectedSlot(null);
        audioManager.playPlace();
      }
    }
  };

  const handleDiscardSelected = () => {
    if (selectedSlot !== null) {
      const copy = [...inventory];
      copy[selectedSlot] = null;
      setInventory(copy);
      setSelectedSlot(null);
      audioManager.playBreak(BlockType.DIRT);
    }
  };

  const handleTakeFurnaceOutput = () => {
    if (furnaceOutput) {
      let updatedInv = [...inventory];
      let placed = false;
      for (let i = 0; i < updatedInv.length; i++) {
        if (updatedInv[i]?.id === furnaceOutput.id) {
          updatedInv[i]!.count += furnaceOutput.count;
          placed = true;
          break;
        }
      }
      if (!placed) {
        for (let i = 0; i < updatedInv.length; i++) {
          if (updatedInv[i] === null) {
            updatedInv[i] = furnaceOutput;
            placed = true;
            break;
          }
        }
      }

      if (placed) {
        setFurnaceOutput(null);
        setInventory(updatedInv);
        audioManager.playLevelUp();
      }
    }
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/75 z-40 p-4 font-sans backdrop-blur-xs select-none">
      <motion.div
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.92, opacity: 0 }}
        className="relative w-full max-w-3xl mc-panel-bg overflow-hidden flex flex-col md:flex-row h-[520px] md:h-[460px]"
      >
        
        {/* LEFT NAV PANEL TAB BUTTONS */}
        <div className="w-full md:w-38 bg-[#2d2d2d] flex md:flex-col border-b-[3px] md:border-b-0 md:border-r-[3px] border-black/40 p-2 gap-1.5 shrink-0 justify-center md:justify-start">
          <button
            onClick={() => setTab("inventory")}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white tracking-wide transition-all cursor-pointer ${
              tab === "inventory"
                ? "mc-btn !bg-[#313131] !border-black !text-amber-400 shadow-[inset_2px_2px_4px_rgba(0,0,0,0.65)]"
                : "mc-btn"
            }`}
          >
            <Archive className="w-3.5 h-3.5" /> 背包整理
          </button>
          <button
            onClick={() => setTab("craft")}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white tracking-wide transition-all cursor-pointer ${
              tab === "craft"
                ? "mc-btn !bg-[#313131] !border-black !text-amber-400 shadow-[inset_2px_2px_4px_rgba(0,0,0,0.65)]"
                : "mc-btn"
            }`}
          >
            <Hammer className="w-3.5 h-3.5" /> 快速合成
          </button>
          <button
            onClick={() => setTab("smelt")}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white tracking-wide transition-all cursor-pointer ${
              tab === "smelt"
                ? "mc-btn !bg-[#313131] !border-black !text-amber-400 shadow-[inset_2px_2px_4px_rgba(0,0,0,0.65)]"
                : "mc-btn"
            }`}
          >
            <Flame className="w-3.5 h-3.5" /> 熔炉烧炼
          </button>
          {activeChestCoords && (
            <button
              onClick={() => setTab("chest")}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white tracking-wide transition-all cursor-pointer ${
                tab === "chest"
                  ? "mc-btn !bg-[#313131] !border-black !text-amber-400 shadow-[inset_2px_2px_4px_rgba(0,0,0,0.65)]"
                  : "mc-btn"
              }`}
            >
              📦 储物箱子
            </button>
          )}
          <button
            onClick={() => setTab("mods")}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white tracking-wide transition-all cursor-pointer ${
              tab === "mods"
                ? "mc-btn !bg-[#313131] !border-black !text-emerald-400 shadow-[inset_2px_2px_4px_rgba(0,0,0,0.65)]"
                : "mc-btn"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" /> 模组中心
          </button>
          <button
            onClick={onClose}
            className="mt-auto hidden md:flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-red-900 border-2 border-black shadow-[inset_-2px_-2px_0px_#500] hover:bg-red-800 transition-all cursor-pointer"
          >
            <X className="w-3.5 h-3.5" /> 关闭面板
          </button>
        </div>

        {/* MAIN CONTAINER PANELS ROW */}
        <div className="flex-1 flex flex-col p-4 overflow-y-auto mc-inner-bg text-white min-w-0 m-2">
          
          {/* Header Title with Mobile close */}
          <div className="flex justify-between items-center pb-2 border-b border-zinc-800 mb-3">
            <h2 className="text-xs font-display font-bold tracking-wider text-amber-400 uppercase flex items-center gap-2">
              {tab === "inventory" && "👜 背包库房 & 快捷栏整理"}
              {tab === "craft" && "🔨 合成配方制造局"}
              {tab === "smelt" && "🔥 熔岩熔炉火力烧炼"}
              {tab === "chest" && "📦 宝藏储物箱"}
              {tab === "mods" && <span className="text-emerald-400 flex items-center gap-1"><Sparkles className="w-3.5 h-3.5 animate-pulse" /> 🧬 模组实验室 & 功能外挂</span>}
            </h2>
            <button onClick={onClose} className="md:hidden p-1 bg-red-800 hover:bg-red-700 rounded text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Tab 1: Backpack Inventory Grid */}
          {tab === "inventory" && (
            <div className="flex flex-col h-full justify-between">
              <div>
                <p className="text-[10px] text-zinc-400 mb-3 leading-relaxed">
                  点击物品可进行插槽位置对调，整理背包和底部的快捷栏。
                </p>
                
                {/* 27-slot Inventory Grid */}
                <div className="grid grid-cols-9 gap-1.5">
                  {inventory.map((item, idx) => {
                    const isSelected = selectedSlot === idx;
                    return (
                      <div
                        key={idx}
                        onClick={() => handleSlotClick(idx)}
                        className={`relative w-12 h-12 flex items-center justify-center mc-slot cursor-pointer rounded-sm active:scale-95 ${
                          isSelected ? "border-amber-400 scale-105 bg-zinc-700" : ""
                        }`}
                      >
                        {item ? (
                          <div className="flex flex-col items-center">
                            <span className="text-xl filter drop-shadow">{item.icon}</span>
                            <span className="absolute bottom-1 right-1 bg-black/80 px-1 rounded text-[9px] font-bold font-mono">
                              {item.count}
                            </span>
                          </div>
                        ) : (
                          <div className="w-4 h-4 bg-zinc-800/25 rounded-xs" />
                        )}
                        {idx < 9 && (
                          <div className="absolute top-0.5 left-0.5 text-[8px] text-zinc-500 font-mono">快捷{idx+1}</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Discard selection utility */}
              {selectedSlot !== null && (
                <div className="mt-4 p-3 bg-zinc-800 border-2 border-zinc-700 rounded flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{inventory[selectedSlot]?.icon}</span>
                    <span className="text-xs font-bold text-zinc-200">
                      已选中: {inventory[selectedSlot]?.name} (数量: {inventory[selectedSlot]?.count})
                    </span>
                  </div>
                  <button
                    onClick={handleDiscardSelected}
                    className="px-3 py-1 bg-red-700 hover:bg-red-600 rounded text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> 丢弃销毁
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Quick Craft recipes list */}
          {tab === "craft" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pb-4">
              {recipes.map((recipe, rIdx) => {
                const canCraft = recipe.ingredients.every((ing) => countItem(ing.checkId) >= ing.count);
                return (
                  <div
                    key={rIdx}
                    className={`p-2.5 rounded border-2 flex justify-between items-center transition-all bg-zinc-800/80 ${
                      canCraft ? "border-emerald-600/60" : "border-zinc-700 opacity-65"
                    }`}
                  >
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-2xl filter drop-shadow">{recipe.icon}</span>
                        <div>
                          <h4 className="text-xs font-bold text-white">{recipe.name}</h4>
                          <span className="text-[9px] text-zinc-400">{recipe.result.description || "基础工具方块"}</span>
                        </div>
                      </div>
                      
                      {/* Ingredients List */}
                      <div className="flex gap-2 mt-1.5">
                        {recipe.ingredients.map((ing, iIdx) => {
                          const current = countItem(ing.checkId);
                          const hasEnough = current >= ing.count;
                          return (
                            <span
                              key={iIdx}
                              className={`text-[8px] px-1 py-0.5 rounded flex items-center gap-0.5 font-mono ${
                                hasEnough ? "bg-emerald-950 text-emerald-400 border border-emerald-800" : "bg-red-950 text-red-400 border border-red-900"
                              }`}
                            >
                              {ing.icon} {ing.name}: {current}/{ing.count}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      disabled={!canCraft}
                      onClick={() => handleCraft(recipe)}
                      className={`mc-btn px-2.5 py-1.5 text-[10px] font-bold tracking-wider cursor-pointer text-white disabled:opacity-40 disabled:cursor-not-allowed`}
                    >
                      制造
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Tab 3: Furnace Smelting View */}
          {tab === "smelt" && (
            <div className="flex flex-col items-center justify-center py-6 h-full space-y-6">
              <div className="flex items-center justify-center gap-8 bg-zinc-800/90 p-6 rounded-lg border-2 border-zinc-700 shadow-md">
                
                {/* Fuel Left Slot */}
                <div className="flex flex-col items-center gap-1.5">
                  <span className="text-[10px] text-zinc-400 font-bold font-mono">1. 矿石输入</span>
                  <div className="w-14 h-14 bg-zinc-950 border-2 border-zinc-700 rounded flex items-center justify-center relative">
                    {furnaceInput ? (
                      <div className="flex flex-col items-center">
                        <span className="text-2xl">{furnaceInput.icon}</span>
                        <span className="absolute bottom-1 right-1 text-[9px] font-mono text-zinc-400 bg-black/80 px-1 rounded">
                          {furnaceInput.count}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[10px] text-zinc-600 font-mono">原矿/熟肉</span>
                    )}
                  </div>
                </div>

                {/* Animated Flame progress center */}
                <div className="flex flex-col items-center gap-1">
                  <div className="relative w-8 h-8 flex items-center justify-center">
                    <Flame
                      className={`w-6 h-6 transition-all ${
                        isSmelting ? "text-orange-500 animate-bounce scale-110" : "text-zinc-600 opacity-30"
                      }`}
                    />
                  </div>
                  {/* Progress bar */}
                  <div className="w-16 bg-zinc-900 h-2 rounded overflow-hidden">
                    <div
                      className="bg-orange-500 h-full transition-all duration-300"
                      style={{ width: `${smeltProgress}%` }}
                    />
                  </div>
                </div>

                {/* Fuel Middle Slot */}
                <div className="flex flex-col items-center gap-1.5">
                  <span className="text-[10px] text-zinc-400 font-bold font-mono">2. 燃料煤炭</span>
                  <div className="w-14 h-14 bg-zinc-950 border-2 border-zinc-700 rounded flex items-center justify-center relative">
                    {furnaceFuel ? (
                      <div className="flex flex-col items-center">
                        <span className="text-2xl">{furnaceFuel.icon}</span>
                        <span className="absolute bottom-1 right-1 text-[9px] font-mono text-zinc-400 bg-black/80 px-1 rounded">
                          {furnaceFuel.count}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[10px] text-zinc-600 font-mono">煤/木</span>
                    )}
                  </div>
                </div>

                <ArrowRight className="w-5 h-5 text-zinc-500" />

                {/* Output Right Slot */}
                <div className="flex flex-col items-center gap-1.5">
                  <span className="text-[10px] text-zinc-400 font-bold font-mono">3. 熔铸产出</span>
                  <div
                    onClick={handleTakeFurnaceOutput}
                    className={`w-16 h-16 bg-zinc-950 border-2 rounded flex items-center justify-center relative cursor-pointer ${
                      furnaceOutput ? "border-amber-500 hover:bg-zinc-900 active:scale-95 transition-all" : "border-zinc-700"
                    }`}
                  >
                    {furnaceOutput ? (
                      <div className="flex flex-col items-center">
                        <span className="text-3xl filter drop-shadow animate-pulse">{furnaceOutput.icon}</span>
                        <span className="absolute bottom-1 right-1 text-[10px] font-bold text-white bg-black/80 px-1 rounded">
                          {furnaceOutput.count}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[10px] text-zinc-600 font-mono">点击领取</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="w-full">
                <h4 className="text-[10px] text-zinc-400 mb-2 font-bold font-mono uppercase tracking-widest">可供快捷烧炼材料:</h4>
                <div className="grid grid-cols-9 gap-1.5">
                  {inventory.map((item, idx) => {
                    const isValidMaterial =
                      item &&
                      (item.id === "iron_ore" ||
                        item.id === "gold_ore" ||
                        item.id === "coal" ||
                        item.blockType === BlockType.IRON_ORE ||
                        item.blockType === BlockType.GOLD_ORE ||
                        item.blockType === BlockType.COAL_ORE ||
                        item.blockType === BlockType.WOOD ||
                        item.blockType === BlockType.PLANK ||
                        item.id === "stick");

                    return (
                      <div
                        key={idx}
                        onClick={() => handleSlotClick(idx)}
                        className={`w-11 h-11 flex items-center justify-center mc-slot cursor-pointer rounded-xs relative ${
                          isValidMaterial ? "border-amber-500/60 bg-zinc-800" : "opacity-40"
                        }`}
                      >
                        {item && (
                          <div className="flex flex-col items-center">
                            <span className="text-lg">{item.icon}</span>
                            <span className="absolute bottom-0.5 right-0.5 text-[8px] font-mono">{item.count}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Tab 4: Chest Side-by-Side storage */}
          {tab === "chest" && activeChestCoords && (
            <div className="flex flex-col space-y-4 h-full">
              {/* Chest grid (27 slots) */}
              <div>
                <h3 className="text-xs font-bold text-amber-500 font-mono mb-2">🎁 储物箱子存货 (点击物品存入背包):</h3>
                <div className="grid grid-cols-9 gap-1.5 bg-black/40 p-2.5 rounded border border-zinc-700">
                  {chestContents.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => handleSlotClick(idx, true)}
                      className="relative w-12 h-12 flex items-center justify-center mc-slot cursor-pointer rounded-sm hover:scale-105 active:scale-95 transition-transform"
                    >
                      {item ? (
                        <div className="flex flex-col items-center">
                          <span className="text-xl filter drop-shadow">{item.icon}</span>
                          <span className="absolute bottom-1 right-1 bg-black/80 px-1 rounded text-[9px] font-mono">
                            {item.count}
                          </span>
                        </div>
                      ) : (
                        <div className="w-4 h-4 bg-zinc-800/15 rounded-xs" />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Player Inventory (Quick deposit) */}
              <div>
                <h3 className="text-xs font-bold text-zinc-300 font-mono mb-2">👜 个人背包存货 (点击物品存入箱子):</h3>
                <div className="grid grid-cols-9 gap-1.5 bg-black/20 p-2.5 rounded border border-zinc-800">
                  {inventory.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => handleSlotClick(idx, false)}
                      className="relative w-12 h-12 flex items-center justify-center mc-slot cursor-pointer rounded-sm hover:scale-105 active:scale-95 transition-transform"
                    >
                      {item ? (
                        <div className="flex flex-col items-center">
                          <span className="text-xl filter drop-shadow">{item.icon}</span>
                          <span className="absolute bottom-1 right-1 bg-black/80 px-1 rounded text-[9px] font-mono">
                            {item.count}
                          </span>
                        </div>
                      ) : (
                        <div className="w-4 h-4 bg-zinc-800/15 rounded-xs" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tab 5: Mods Center */}
          {tab === "mods" && (
            <div className="flex flex-col h-full justify-between">
              <div>
                <p className="text-[10px] text-zinc-400 mb-3 leading-relaxed">
                  欢迎来到我的世界模组实验室！在此处可一键激活多种超强「拓展模组」，让你的生存之旅充满神话色彩。
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[340px] overflow-y-auto pr-1">
                  {[
                    {
                      id: "superJump",
                      name: "🚀 极速跃迁 (Super Jump)",
                      desc: "极大增强弹跳力，开启低重力滑翔模式，带你飞檐走壁！",
                      icon: "🚀",
                      color: "from-blue-600/30 to-cyan-600/30 font-bold text-cyan-400 border-cyan-500",
                    },
                    {
                      id: "veinMiner",
                      name: "⛏️ 连锁采矿 (Vein Miner)",
                      desc: "挖掘矿石或树木时，自动连锁挖掘相邻最多24个同类方块！",
                      icon: "⛏️",
                      color: "from-amber-600/30 to-yellow-600/30 font-bold text-amber-400 border-amber-500",
                    },
                    {
                      id: "lightningStrike",
                      name: "⚡ 索尔雷电 (Thor Strike)",
                      desc: "攻击怪物时天降狂雷，附带巨大打击特效与雷击追加伤害！",
                      icon: "⚡",
                      color: "from-purple-600/30 to-indigo-600/30 font-bold text-indigo-400 border-indigo-500",
                    },
                    {
                      id: "speedHacks",
                      name: "🏃 疾风行者 (Speed Runner)",
                      desc: "提升玩家地面与水下的移动速度2.5倍，畅游广袤大地上！",
                      icon: "🏃",
                      color: "from-emerald-600/30 to-teal-600/30 font-bold text-emerald-400 border-emerald-500",
                    },
                    {
                      id: "regenMod",
                      name: "🛡️ 不死泰坦 (Titan Totem)",
                      desc: "获得高速生命值再生。濒死时触发不死图腾免死护身！",
                      icon: "🛡️",
                      color: "from-rose-600/30 to-red-600/30 font-bold text-rose-400 border-rose-500",
                    },
                    {
                      id: "creativeFly",
                      name: "🦅 御风飞行 (Wings Mod)",
                      desc: "双击空格或按Space/Shift自由翱翔天空，全景俯瞰沙盒！",
                      icon: "🦅",
                      color: "from-pink-600/30 to-fuchsia-600/30 font-bold text-pink-400 border-pink-500",
                    }
                  ].map((mod) => {
                    const isActive = !!(activeMods as any)[mod.id];
                    return (
                      <div
                        key={mod.id}
                        onClick={() => {
                          audioManager.playPlace();
                          onToggleMod(mod.id);
                        }}
                        className={`flex flex-col justify-between p-3 rounded bg-gradient-to-br ${mod.color} border-2 ${
                          isActive ? "border-white shadow-lg scale-[1.01]" : "border-zinc-800 opacity-75 hover:opacity-100"
                        } cursor-pointer transition-all duration-150 select-none`}
                      >
                        <div>
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-xs font-bold tracking-wide font-display">{mod.name}</span>
                            <span className="text-lg filter drop-shadow">{mod.icon}</span>
                          </div>
                          <p className="text-[9px] text-zinc-300 leading-relaxed font-mono">
                            {mod.desc}
                          </p>
                        </div>

                        <div className="flex justify-end mt-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[8px] font-bold font-mono tracking-widest ${
                              isActive
                                ? "bg-emerald-500 text-white animate-pulse"
                                : "bg-zinc-800 text-zinc-400"
                            }`}
                          >
                            {isActive ? "● ACTIVE 已激活" : "○ DISABLED 已禁用"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

        </div>
      </motion.div>
    </div>
  );
};
