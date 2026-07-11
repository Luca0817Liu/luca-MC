import React, { useEffect, useState } from "react";
import { motion } from "motion/react";

interface LoadingScreenProps {
  progress: number; // 0-100
  stage: string;
}

const STAGE_MESSAGES: Record<string, string> = {
  terrain: "正在生成地形群系...",
  meshes: "正在构建 3D 体素网格...",
  mobs: "正在召唤生物...",
  complete: "即将进入世界！",
};

const BLOCK_COLORS = [
  "#5a8f3c", // grass
  "#8b5a2b", // wood
  "#6d4c41", // dirt
  "#9e9e9e", // stone
  "#ffaa00", // gold
  "#00e5ff", // diamond
];

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ progress, stage }) => {
  const [bouncingBlock, setBouncingBlock] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setBouncingBlock((prev) => (prev + 1) % BLOCK_COLORS.length);
    }, 400);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-b from-[#1a0e0a] via-[#0d1b0e] to-[#0a0a12] select-none">
      {/* Background floating voxel particles */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {Array.from({ length: 18 }).map((_, i) => {
          const size = 12 + Math.random() * 24;
          const left = Math.random() * 100;
          const delay = Math.random() * 4;
          const duration = 2.5 + Math.random() * 3;
          return (
            <motion.div
              key={i}
              className="absolute rounded-[2px]"
              style={{
                width: size,
                height: size,
                left: `${left}%`,
                bottom: "-30px",
                backgroundColor: BLOCK_COLORS[i % BLOCK_COLORS.length],
                opacity: 0.15,
              }}
              animate={{
                y: [0, -120 - Math.random() * 80],
                rotate: [0, 180 + Math.random() * 180],
                opacity: [0, 0.25, 0],
              }}
              transition={{
                duration,
                delay,
                repeat: Infinity,
                ease: "easeOut",
              }}
            />
          );
        })}
      </div>

      {/* Main loading card */}
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="relative z-10 flex flex-col items-center gap-6 p-10 bg-zinc-900/90 border-4 border-t-zinc-600 border-l-zinc-600 border-r-zinc-950 border-b-zinc-950 rounded shadow-2xl"
        style={{ imageRendering: "pixelated" }}
      >
        {/* Title */}
        <div className="flex items-center gap-3">
          <motion.div
            animate={{ rotate: [0, 90, 180, 270, 360] }}
            transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
            className="w-10 h-10 rounded-[4px] flex items-center justify-center"
            style={{ backgroundColor: BLOCK_COLORS[bouncingBlock] }}
          >
            <span className="text-white text-lg font-bold">⛏️</span>
          </motion.div>
          <div>
            <h1 className="text-2xl font-display font-black text-white tracking-wider">
              我的世界 <span className="text-emerald-400">3D建造</span>
            </h1>
            <p className="text-[10px] text-zinc-500 font-mono tracking-[0.3em] uppercase mt-0.5">
              Loading Voxel Sandbox
            </p>
          </div>
        </div>

        {/* Progress bar - Minecraft pixel style */}
        <div className="w-80">
          <div className="relative h-5 bg-zinc-950 border-2 border-zinc-700 overflow-hidden rounded-[1px]">
            <motion.div
              className="h-full bg-gradient-to-r from-emerald-600 via-emerald-400 to-amber-400"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
              transition={{ duration: 0.3, ease: "easeOut" }}
            />
            {/* Pixel grid overlay */}
            <div className="absolute inset-0 flex pointer-events-none">
              {Array.from({ length: 10 }).map((_, i) => (
                <div key={i} className="flex-1 border-r border-zinc-950/30 last:border-r-0" />
              ))}
            </div>
          </div>

          <div className="flex justify-between mt-1.5">
            <span className="text-[10px] font-mono text-zinc-500 font-bold">
              {STAGE_MESSAGES[stage] || stage}
            </span>
            <span className="text-[10px] font-mono text-emerald-400 font-bold">
              {Math.round(progress)}%
            </span>
          </div>
        </div>

        {/* Loading tip */}
        <p className="text-[9px] text-zinc-600 font-mono max-w-xs text-center leading-relaxed">
          {stage === "terrain" && "150×32×150 体素世界 · 5 大群系 · 8 个隐藏地下遗迹"}
          {stage === "meshes" && "构建可见面网格 · 数百万三角形 · 实时阴影渲染"}
          {stage === "mobs" && "初始化 35 个生物实体 · AI 状态机 · 夜晚刷怪"}
          {stage === "complete" && "地形生成完成，初始化 WebGL 视图..."}
        </p>
      </motion.div>
    </div>
  );
};