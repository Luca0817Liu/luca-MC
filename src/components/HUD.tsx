import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Heart, Activity, Compass, Flame, ShieldAlert, Swords, Pickaxe, Blocks, ArrowUp, RefreshCw, Volume2, VolumeX, Sun, CloudRain, CloudSnow, Sparkles } from "lucide-react";
import { Item, BlockType, GameMode } from "../types";
import { WORLD_WIDTH, WORLD_HEIGHT, WORLD_DEPTH } from "../game/World";

interface HUDProps {
  hp: number;
  hunger: number;
  breath: number;
  activeBiome: string;
  statistics: {
    blocksMined: number;
    blocksPlaced: number;
    mobsKilled: number;
    structuresDiscovered: number;
    diamondsCollected: number;
  };
  currentMode: GameMode;
  hotbar: (Item | null)[];
  activeHotbarIndex: number;
  onSelectHotbar: (idx: number) => void;
  // Mobile virtual joystick trigger
  onMobileMove: (dx: number, dy: number) => void;
  onMobileJump: (press: boolean) => void;
  onMobileDig: () => void;
  onMobilePlace: () => void;
  onMobileAttack: () => void;
  onToggleCamera: () => void;
  onOpenMenu: () => void;
  onOpenMods?: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  // Radar world coordinates
  playerPos: { x: number; y: number; z: number };
  worldBlocks: Record<string, number>;
  currentWeather: "clear" | "rain" | "snow";
  nearbyZombies?: { id: string; hp: number; maxHp: number; dist: number }[];
  onChangeWeather: (weather: "clear" | "rain" | "snow") => void;
}

export const HUD: React.FC<HUDProps> = ({
  hp,
  hunger,
  breath,
  activeBiome,
  statistics,
  currentMode,
  hotbar,
  activeHotbarIndex,
  onSelectHotbar,
  onMobileMove,
  onMobileJump,
  onMobileDig,
  onMobilePlace,
  onMobileAttack,
  onToggleCamera,
  onOpenMenu,
  onOpenMods = () => {},
  isMuted,
  onToggleMute,
  playerPos,
  worldBlocks,
  currentWeather,
  nearbyZombies = [],
  onChangeWeather
}) => {
  const [showJoystick, setShowJoystick] = useState(false);
  const joystickRef = useRef<HTMLDivElement>(null);
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(null);
  const [joystickOffset, setJoystickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [damageVignette, setDamageVignette] = useState(false);

  // Subtle screen-edge damage vignette (not full screen flash)
  useEffect(() => {
    if (hp < 20 && hp > 0) {
      setDamageVignette(true);
      const t = setTimeout(() => setDamageVignette(false), 400);
      return () => clearTimeout(t);
    }
  }, [hp]);

  // Detect mobile environment
  useEffect(() => {
    const checkTouch = () => {
      setShowJoystick("ontouchstart" in window || navigator.maxTouchPoints > 0);
    };
    checkTouch();
  }, []);

  // Joystick touch handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    setTouchStart({ x: touch.clientX, y: touch.clientY });
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStart) return;
    const touch = e.touches[0];
    const dx = touch.clientX - touchStart.x;
    const dy = touch.clientY - touchStart.y;
    
    // Max constraint
    const maxRadius = 40;
    const dist = Math.sqrt(dx * dx + dy * dy);
    let clampedX = dx;
    let clampedY = dy;

    if (dist > maxRadius) {
      clampedX = (dx / dist) * maxRadius;
      clampedY = (dy / dist) * maxRadius;
    }

    setJoystickOffset({ x: clampedX, y: clampedY });
    // Normalize and trigger movement callback
    onMobileMove(clampedX / maxRadius, clampedY / maxRadius);
  };

  const handleTouchEnd = () => {
    setTouchStart(null);
    setJoystickOffset({ x: 0, y: 0 });
    onMobileMove(0, 0); // Stop moving
  };

  // Radar top-down renderer using Canvas
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;

    // Clean canvas - using design's map green bg
    ctx.clearRect(0, 0, 96, 96);
    ctx.fillStyle = "#2D4F1E";
    ctx.fillRect(0, 0, 96, 96);

    // Grid dots style
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    for (let x = 0; x < 96; x += 8) {
      for (let y = 0; y < 96; y += 8) {
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // Grid center is 48, 48
    const cx = 48;
    const cy = 48;

    // Draw terrain block approximations around player (radius = 12 blocks)
    const rad = 12;
    const px = Math.floor(playerPos.x);
    const pz = Math.floor(playerPos.z);
    const py = Math.floor(playerPos.y);

    const scale = 96 / (rad * 2);

    for (let dx = -rad; dx <= rad; dx++) {
      for (let dz = -rad; dz <= rad; dz++) {
        const wx = px + dx;
        const wz = pz + dz;

        if (wx >= 0 && wx < WORLD_WIDTH && wz >= 0 && wz < WORLD_DEPTH) {
          // Get topmost block at this coordinate
          let topBlock = BlockType.AIR;
          let topY = 0;
          for (let y = WORLD_HEIGHT - 1; y >= 0; y--) {
            const b = worldBlocks[`${wx},${y},${wz}`];
            if (b && b !== BlockType.AIR) {
              topBlock = b;
              topY = y;
              break;
            }
          }

          if (topBlock !== BlockType.AIR) {
            // Pick radar block colors matching standard design style
            let col = "rgba(118, 198, 87, 0.45)"; // Bright Grass green
            if (topBlock === BlockType.SAND) col = "rgba(225, 205, 120, 0.7)"; // Desert sand
            else if (topBlock === BlockType.SNOW) col = "rgba(240, 245, 255, 0.8)"; // Snow
            else if (topBlock === BlockType.WATER) col = "rgba(33, 150, 243, 0.65)"; // Water blue
            else if (topBlock === BlockType.LAVA) col = "rgba(244, 67, 54, 0.8)"; // Lava orange
            else if (topBlock === BlockType.CHEST) col = "rgba(255, 193, 7, 1.0)"; // Golden chest

            const drawX = cx + dx * scale;
            const drawY = cy + dz * scale;
            ctx.fillStyle = col;
            ctx.fillRect(drawX, drawY, scale, scale);
          }
        }
      }
    }

    // Draw central Player dot with compass heading cone (rotated block pointer)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4); // Elegant diamond rotation as shown in design HTML
    ctx.beginPath();
    ctx.rect(-3, -3, 6, 6);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // Map circular clipping frame border
    ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
    ctx.lineWidth = 1;
    ctx.strokeRect(0, 0, 96, 96);
  }, [playerPos, worldBlocks]);

  return (
    <div className="absolute inset-0 pointer-events-none select-none font-sans flex flex-col justify-between p-3 z-30">
      
      {/* 1. TOP STATS HEADER BAR - IMMERSIVE DESIGN OVERLAY */}
      <div className="flex justify-between items-start w-full pointer-events-auto bg-gradient-to-b from-black/50 to-transparent p-2">
        {/* Game Stats & Biome */}
        <div className="flex flex-col bg-black/40 p-2 border border-white/10 rounded-sm text-xs text-white max-w-xs space-y-1">
          <div className="font-display font-bold text-emerald-400 tracking-wider flex items-center gap-1">
            <Compass className="w-3.5 h-3.5 animate-pulse" /> {activeBiome}
          </div>
          <div className="font-mono text-[10px] text-zinc-300 flex flex-wrap gap-x-2">
            <span>⛏️ Mined: {statistics.blocksMined}</span>
            <span>🧱 Placed: {statistics.blocksPlaced}</span>
            <span>💎 Diamonds: {statistics.diamondsCollected}</span>
          </div>
        </div>

        {/* Center Game Controls & Icons */}
        <div className="flex gap-2 items-center">
          <button
            onClick={onOpenMenu}
            className="px-3 py-1 bg-zinc-800 hover:bg-zinc-700 border-2 border-t-zinc-600 border-l-zinc-600 border-r-zinc-950 border-b-zinc-950 text-[10px] uppercase font-bold tracking-wider text-white pointer-events-auto flex items-center gap-1 cursor-pointer"
          >
            📋 Menu
          </button>
          <button
            onClick={onOpenMods}
            className="px-3 py-1 bg-emerald-900 hover:bg-emerald-800 border-2 border-t-emerald-600 border-l-emerald-600 border-r-emerald-950 border-b-emerald-950 text-[10px] uppercase font-bold tracking-wider text-emerald-300 pointer-events-auto flex items-center gap-1 cursor-pointer animate-pulse"
          >
            <Sparkles className="w-3 h-3" /> 🧬 Mods
          </button>
          <button
            onClick={onToggleMute}
            className="p-1 bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 pointer-events-auto text-white cursor-pointer"
            title="静音开关"
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          {/* Minecraft Voxel Weather Selector Pill */}
          <div className="flex items-center bg-black/60 border-2 border-zinc-700 rounded-sm p-0.5 gap-1 pointer-events-auto">
            <button
              onClick={() => onChangeWeather("clear")}
              className={`p-1 rounded-[1px] transition-all cursor-pointer ${
                currentWeather === "clear"
                  ? "bg-amber-500/80 text-white shadow-[inset_0_1px_3px_rgba(0,0,0,0.5)] border border-amber-300"
                  : "text-zinc-400 hover:text-white hover:bg-zinc-800 border border-transparent"
              }`}
              title="晴空 (Clear)"
            >
              <Sun className="w-3 h-3" />
            </button>
            <button
              onClick={() => onChangeWeather("rain")}
              className={`p-1 rounded-[1px] transition-all cursor-pointer ${
                currentWeather === "rain"
                  ? "bg-blue-600/80 text-white shadow-[inset_0_1px_3px_rgba(0,0,0,0.5)] border border-blue-400"
                  : "text-zinc-400 hover:text-white hover:bg-zinc-800 border border-transparent"
              }`}
              title="降雨 (Rain)"
            >
              <CloudRain className="w-3 h-3" />
            </button>
            <button
              onClick={() => onChangeWeather("snow")}
              className={`p-1 rounded-[1px] transition-all cursor-pointer ${
                currentWeather === "snow"
                  ? "bg-zinc-100/90 text-zinc-900 shadow-[inset_0_1px_3px_rgba(0,0,0,0.5)] border border-white"
                  : "text-zinc-400 hover:text-white hover:bg-zinc-800 border border-transparent"
              }`}
              title="降雪 (Snow)"
            >
              <CloudSnow className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Right Corner Coordinates & Mini-Map Radar */}
        <div className="flex flex-col items-end gap-1.5">
          <div className="text-[10px] font-mono bg-black/50 px-2 py-0.5 border border-white/20 text-zinc-300">
            FPS: 60 | POS: {Math.floor(playerPos.x)}, {Math.floor(playerPos.y)}, {Math.floor(playerPos.z)}
          </div>
          <div className="relative w-24 h-24 border-[3px] border-[#8B8B8B] rounded-xs overflow-hidden shadow-xl bg-[#2D4F1E]">
            <canvas ref={canvasRef} width={96} height={96} className="w-full h-full" />
            <div className="absolute top-1 left-1 bg-black/80 px-1 py-0.5 rounded-[1px] text-[7px] font-bold text-white font-mono uppercase tracking-widest leading-none">
              RADAR v1.0
            </div>
          </div>
        </div>
      </div>

      {/* 2. CENTER IMMERSIVE CROSSHAIR */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center pointer-events-none z-10">
        <div className="w-3 h-[2px] bg-white opacity-85"></div>
        <div className="h-3 w-[2px] bg-white opacity-85 absolute"></div>
      </div>

      {/* 3. SUBTLE SCREEN-EDGE DAMAGE VIGNETTE */}
      <AnimatePresence>
        {damageVignette && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 pointer-events-none z-10"
            style={{
              boxShadow: "inset 0 0 80px 20px rgba(255, 0, 0, 0.3)",
              background: "radial-gradient(ellipse at center, transparent 60%, rgba(255, 0, 0, 0.12) 100%)",
            }}
          />
        )}
      </AnimatePresence>

      {/* 4. MOBILE TOUCH INTERACTION HUD CONTROLS */}
      {showJoystick && (
        <div className="flex justify-between items-end w-full px-4 mb-2 z-20">
          {/* Left Side Virtual Joystick */}
          <div className="relative w-32 h-32 flex items-center justify-center pointer-events-auto select-none">
            <div
              ref={joystickRef}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              className="w-24 h-24 bg-black/45 border-4 border-zinc-600 rounded-full flex items-center justify-center active:scale-95 transition-transform cursor-move"
            >
              {/* Inner Joystick Thumb knob */}
              <motion.div
                animate={{ x: joystickOffset.x, y: joystickOffset.y }}
                transition={{ type: "spring", stiffness: 300, damping: 20 }}
                className="w-10 h-10 bg-zinc-300 border-2 border-white rounded-full shadow-md"
              />
            </div>
            <div className="absolute text-[8px] text-zinc-400 font-mono tracking-widest top-0">JOYSTICK</div>
          </div>

          {/* Right Action Trigger Buttons */}
          <div className="flex flex-col gap-2 items-end pointer-events-auto">
            <div className="flex gap-2">
              <button
                onTouchStart={onMobileAttack}
                className="w-12 h-12 rounded-full bg-red-600 border-2 border-white flex items-center justify-center text-white active:bg-red-700 cursor-pointer shadow-lg active:scale-90 transition-all"
                title="挥剑攻击"
              >
                <Swords className="w-5 h-5" />
              </button>
              <button
                onTouchStart={onMobileDig}
                className="w-12 h-12 rounded-full bg-amber-600 border-2 border-white flex items-center justify-center text-white active:bg-amber-700 cursor-pointer shadow-lg active:scale-90 transition-all"
                title="挖掘方块"
              >
                <Pickaxe className="w-5 h-5" />
              </button>
              <button
                onTouchStart={onMobilePlace}
                className="w-12 h-12 rounded-full bg-emerald-600 border-2 border-white flex items-center justify-center text-white active:bg-emerald-700 cursor-pointer shadow-lg active:scale-90 transition-all"
                title="放置方块"
              >
                <Blocks className="w-5 h-5" />
              </button>
            </div>
            <div className="flex gap-2">
              <button
                onClick={onToggleCamera}
                className="w-12 h-12 rounded-full bg-zinc-700 border-2 border-white flex items-center justify-center text-white cursor-pointer shadow-lg active:scale-90"
                title="视角切换"
              >
                <RefreshCw className="w-5 h-5" />
              </button>
              <button
                onTouchStart={() => onMobileJump(true)}
                onTouchEnd={() => onMobileJump(false)}
                className="w-14 h-14 rounded-full bg-blue-600 border-2 border-white flex items-center justify-center text-white active:bg-blue-700 cursor-pointer shadow-lg active:scale-90 transition-all"
                title="跳跃"
              >
                <ArrowUp className="w-6 h-6" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. BOTTOM HOTBAR & MINECRAFT HEART INDICATORS */}
      <div className="flex flex-col items-center w-full mt-auto space-y-2 z-20">
        
        {/* Indicators Row (HP, Hunger, Bubbles) - Only visible in Survival Mode */}
        {currentMode === GameMode.SURVIVAL && (
          <div className="flex flex-col sm:flex-row justify-between w-full max-w-sm px-2 text-white font-mono text-[10px] space-y-1 sm:space-y-0">
            {/* Heart HP Bars */}
            <div className="flex items-center gap-0.5">
              <span className="text-red-500 mr-1 flex items-center font-bold">HP:</span>
              {Array.from({ length: 10 }).map((_, idx) => {
                const filled = hp >= (idx + 1) * 2;
                const half = hp === idx * 2 + 1;
                return (
                  <motion.span
                    key={idx}
                    animate={damageVignette ? { y: [0, -3, 0] } : {}}
                    transition={{ delay: idx * 0.03 }}
                    className="text-red-500 font-bold text-xs"
                  >
                    {filled ? "❤️" : half ? "💔" : "🖤"}
                  </motion.span>
                );
              })}
            </div>

            {/* Hunger Drumstick indicators */}
            <div className="flex items-center gap-0.5">
              <span className="text-amber-600 mr-1 font-bold">HUNGER:</span>
              {Array.from({ length: 10 }).map((_, idx) => {
                const filled = hunger >= (idx + 1) * 2;
                const half = hunger === idx * 2 + 1;
                return (
                  <span key={idx} className="text-amber-500 text-xs">
                    {filled ? "🍗" : half ? "🍖" : "🦴"}
                  </span>
                );
              })}
            </div>

            {/* Air Diving Bubbles (Only if swimming/breath is low) */}
            {breath < 10 && (
              <div className="flex items-center gap-0.5 absolute left-1/2 -translate-x-1/2 -translate-y-6 bg-black/40 px-2 py-0.5 rounded border border-blue-500 animate-pulse">
                <span className="text-cyan-400 font-bold mr-1">AIR:</span>
                {Array.from({ length: 10 }).map((_, idx) => (
                  <span key={idx} className="text-cyan-400 text-xs">
                    {breath > idx ? "🫧" : "·"}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tooltip hovering directly above selected hotbar item */}
        <div className="bg-black/85 px-4 py-1 text-xs border border-white/15 text-center shadow-lg animate-pulse">
          <span className="text-[#33EBCB] font-bold">
            {hotbar[activeHotbarIndex]?.name || "Empty Hand (空手)"}
          </span>
        </div>

        {/* 9-Slot Hotbar Items Row - IMMERSIVE BEZEL GREY DESIGN */}
        <div className="flex gap-1 p-1 bg-[#8B8B8B] border-[3px] border-t-[#C6C6C6] border-l-[#C6C6C6] border-r-[#373737] border-b-[#373737] shadow-2xl pointer-events-auto">
          {hotbar.map((item, idx) => {
            const isActive = idx === activeHotbarIndex;
            return (
              <div
                key={idx}
                onClick={() => onSelectHotbar(idx)}
                className={`relative w-12 h-12 flex items-center justify-center cursor-pointer select-none transition-all ${
                  isActive
                    ? "bg-[#8B8B8B] border-2 border-white shadow-inner scale-105"
                    : "bg-[#8B8B8B] border-2 border-black/40 opacity-85 hover:opacity-100"
                }`}
              >
                {/* Hotbar short key label */}
                <div className="absolute top-0.5 left-1 text-[8px] text-zinc-800 font-bold font-mono">
                  {idx + 1}
                </div>

                {/* Item emoji or visual representation */}
                {item ? (
                  <div className="flex flex-col items-center justify-center w-full h-full">
                    <span className="text-xl filter drop-shadow">{item.icon}</span>
                    {item.count > 1 && (
                      <span className="absolute bottom-0.5 right-1 bg-black/85 px-1 rounded-[1px] text-[9px] font-bold text-white font-mono leading-none scale-90">
                        {item.count}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="w-4 h-4 bg-black/10 rounded-sm" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. NEARBY ZOMBIES DYNAMIC HEALTH BARS */}
      <div className="absolute top-16 left-1/2 -translate-x-1/2 flex flex-col gap-1.5 z-40 w-64 pointer-events-none select-none">
        <AnimatePresence>
          {nearbyZombies.length > 0 &&
            nearbyZombies.slice(0, 3).map((zombie) => (
              <motion.div
                key={zombie.id}
                initial={{ opacity: 0, y: -10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -5, scale: 0.95 }}
                transition={{ duration: 0.2 }}
                className="bg-black/90 border-2 border-zinc-700 p-1.5 rounded-[1px] shadow-2xl flex flex-col gap-1 font-mono text-[9px] pointer-events-auto"
                style={{ imageRendering: "pixelated" }}
              >
                <div className="flex justify-between items-center text-[9px] font-bold text-red-400">
                  <span className="flex items-center gap-1">
                    <span className="animate-pulse text-xs">🧟</span> 
                    <span>僵尸 (Zombie) #{zombie.id}</span>
                  </span>
                  <span className="text-zinc-400 text-[8px]">{zombie.dist.toFixed(1)}m</span>
                </div>
                
                {/* Health Bar Track */}
                <div className="relative w-full h-2.5 bg-zinc-950 border border-zinc-800 flex items-center overflow-hidden">
                  <motion.div
                    className="h-full bg-gradient-to-r from-red-600 to-rose-500"
                    initial={{ width: 0 }}
                    animate={{ width: `${(zombie.hp / zombie.maxHp) * 100}%` }}
                    transition={{ type: "spring", stiffness: 100, damping: 15 }}
                  />
                  
                  {/* Grid divisions for retro-pixel style */}
                  <div className="absolute inset-0 flex justify-between pointer-events-none">
                    <span className="w-[1px] h-full bg-zinc-950/40"></span>
                    <span className="w-[1px] h-full bg-zinc-950/40"></span>
                    <span className="w-[1px] h-full bg-zinc-950/40"></span>
                    <span className="w-[1px] h-full bg-zinc-950/40"></span>
                  </div>
                  
                  {/* HP Value */}
                  <div className="absolute inset-0 flex items-center justify-center text-[7px] font-bold text-white drop-shadow-[0_1px_1.5px_rgba(0,0,0,1)]">
                    {Math.ceil(zombie.hp)} / {zombie.maxHp} HP
                  </div>
                </div>
              </motion.div>
            ))}
        </AnimatePresence>
      </div>
    </div>
  );
};
