import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Play, Sparkles, BookOpen, Settings, Trophy, Eye, Volume2, VolumeX, Shield, ArrowLeft } from "lucide-react";
import { GameMode, StructureInfo, AchievementInfo } from "../types";
import { initialStructures } from "../game/World";

interface MenuProps {
  onStartGame: (mode: GameMode) => void;
  unlockedStructures: string[];
  unlockedAchievements: string[];
  quality: "low" | "medium" | "high";
  setQuality: (q: "low" | "medium" | "high") => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onResetWorld: () => void;
}

const initialAchievements: AchievementInfo[] = [
  { id: "mine_first", title: "开天辟地", description: "挖掘第一个体素方块，开启属于你的生存篇章。", unlocked: false, xp: 50, icon: "🪵" },
  { id: "builder", title: "小试身手", description: "在地图中放置10个及以上方块，打造你的简陋庇护所。", unlocked: false, xp: 100, icon: "🧱" },
  { id: "hunter", title: "怪物猎手", description: "成功击杀地表或深层幽光中的第一只敌对怪物。", unlocked: false, xp: 150, icon: "⚔️" },
  { id: "diamond_mine", title: "璀璨星光", description: "开采出第一颗晶莹剔透的钻石，向钻石装备迈进！", unlocked: false, xp: 300, icon: "💎" },
  { id: "explorer", title: "探险大师", description: "进入并探索至少3个隐藏的大型地下或丛林遗迹。", unlocked: false, xp: 400, icon: "🏛️" },
  { id: "aqua_king", title: "深海大洋避水王", description: "喝下海底遗迹珍藏的避水仙丹，从此在水下如履平地。", unlocked: false, xp: 500, icon: "🧪" },
  { id: "spawner_slayer", title: "毁灭怪源", description: "破坏隐藏地牢中不断涌出骷髅怪物的远古刷怪笼。", unlocked: false, xp: 250, icon: "🔥" }
];

export const Menu: React.FC<MenuProps> = ({
  onStartGame,
  unlockedStructures,
  unlockedAchievements,
  quality,
  setQuality,
  isMuted,
  onToggleMute,
  onResetWorld
}) => {
  const [view, setView] = useState<"main" | "encyclopedia" | "achievements" | "controls" | "settings">("main");

  return (
    <div className="fixed inset-0 flex flex-col justify-between p-4 z-50 text-white select-none">
      
      {/* 3D-styled Minecraft Grass CSS Backdrop */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#2e4c22] to-[#14230e] -z-10 overflow-hidden">
        {/* Floating animated pixel blocks */}
        {Array.from({ length: 15 }).map((_, idx) => (
          <motion.div
            key={idx}
            initial={{ y: "105vh", x: `${Math.random() * 100}vw`, rotate: 0 }}
            animate={{ y: "-10vh", rotate: 360 }}
            transition={{
              duration: 10 + Math.random() * 15,
              repeat: Infinity,
              ease: "linear"
            }}
            className="absolute w-8 h-8 bg-emerald-700/10 border-4 border-emerald-600/5 rounded-xs"
            style={{
              width: `${24 + Math.random() * 32}px`,
              height: `${24 + Math.random() * 32}px`
            }}
          />
        ))}
      </div>

      {/* TOP TITLE ROW */}
      <div className="flex flex-col items-center justify-center mt-12 mb-4">
        <motion.div
          initial={{ y: -30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 100, damping: 15 }}
          className="text-center"
        >
          <span className="text-[10px] font-bold text-amber-500 font-mono tracking-[0.3em] uppercase block mb-1">
            Pure Voxel 3D Sandbox Game
          </span>
          <h1 className="text-4xl md:text-5xl font-display font-black text-white tracking-wider filter drop-shadow-[0_4px_0_#272727] flex items-center justify-center gap-2">
            ⛏️ 我的世界 <span className="text-emerald-400">3D建造</span>
          </h1>
          <p className="text-xs text-zinc-400 mt-2 max-w-md mx-auto leading-relaxed">
            极速加载纯 3D 物理引擎世界。包含多层立体地下洞穴、丛林神庙、海底沉船遗迹等隐藏世界。
          </p>
        </motion.div>
      </div>

      {/* INNER VIEW CONTENT SWAP CONTAINER */}
      <div className="flex-1 max-w-xl w-full mx-auto flex items-center justify-center min-h-0 py-2">
        <AnimatePresence mode="wait">
          
          {/* Main start game screen selection */}
          {view === "main" && (
            <motion.div
              key="main"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="flex flex-col gap-3 w-full"
            >
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => onStartGame(GameMode.SURVIVAL)}
                  className="mc-btn py-4 text-sm font-bold flex flex-col items-center justify-center gap-2 text-white hover:scale-[1.03] active:scale-95 transition-all cursor-pointer"
                >
                  <span className="text-2xl">🪵</span>
                  <div className="text-center">
                    <div className="font-display">生存模式</div>
                    <div className="text-[9px] text-zinc-300 font-normal">受限生命饥饿/怪物威胁</div>
                  </div>
                </button>

                <button
                  onClick={() => onStartGame(GameMode.CREATIVE)}
                  className="mc-btn py-4 text-sm font-bold flex flex-col items-center justify-center gap-2 text-white hover:scale-[1.03] active:scale-95 transition-all cursor-pointer"
                >
                  <span className="text-2xl">⚡</span>
                  <div className="text-center">
                    <div className="font-display">创造模式</div>
                    <div className="text-[9px] text-zinc-300 font-normal">无限飞行/方块一键极速建造</div>
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setView("encyclopedia")}
                  className="mc-btn py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer text-white"
                >
                  <BookOpen className="w-4 h-4 text-amber-400" /> 隐藏结构图鉴
                </button>
                <button
                  onClick={() => setView("achievements")}
                  className="mc-btn py-2.5 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer text-white"
                >
                  <Trophy className="w-4 h-4 text-yellow-400" /> 荣誉勋章成就
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setView("controls")}
                  className="mc-btn py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer text-white"
                >
                  🎮 操作控制指南
                </button>
                <button
                  onClick={() => setView("settings")}
                  className="mc-btn py-2 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer text-white"
                >
                  <Settings className="w-4 h-4" /> 游戏引擎画质
                </button>
              </div>
            </motion.div>
          )}

          {/* Tab 2: Chambers Encyclopedia (图鉴) */}
          {view === "encyclopedia" && (
            <motion.div
              key="encyclopedia"
              initial={{ x: 50, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -50, opacity: 0 }}
              className="w-full mc-panel-bg p-4 h-[350px] flex flex-col"
            >
              <div className="flex justify-between items-center pb-2 border-b border-black/20 mb-2 shrink-0">
                <span className="font-display font-black text-xs text-zinc-800 flex items-center gap-1">
                  🏛️ 地底隐藏空间图鉴
                </span>
                <button onClick={() => setView("main")} className="text-[10px] font-bold text-zinc-800 hover:text-black flex items-center gap-0.5 cursor-pointer bg-black/5 px-2 py-0.5 border border-black/20">
                  <ArrowLeft className="w-3 h-3" /> 返回
                </button>
              </div>

              <div className="space-y-2 flex-1 mc-inner-bg p-2 overflow-y-auto">
                {initialStructures.map((struct) => {
                  const isFound = unlockedStructures.includes(struct.id);
                  return (
                    <div
                      key={struct.id}
                      className={`p-2.5 rounded border border-zinc-800 flex items-start gap-2.5 transition-all ${
                        isFound ? "bg-zinc-800/80 border-l-4 border-l-emerald-500" : "bg-black/35 opacity-60"
                      }`}
                    >
                      <span className={`text-2xl p-1 rounded bg-zinc-950/40 ${isFound ? "" : "grayscale"}`}>
                        {struct.icon}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-center">
                          <h4 className={`text-xs font-bold ${isFound ? "text-white" : "text-zinc-500"}`}>
                            {struct.name}
                          </h4>
                          <span className="text-[8px] px-1 py-0.5 rounded bg-zinc-950 font-mono text-zinc-400">
                            {struct.biome}
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-400 mt-1 leading-relaxed">
                          {isFound ? struct.description : "【未解锁：该隐藏空间隐藏于深处，靠近后有微弱环境浮光...】"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Tab 3: Achievements Badge Panel */}
          {view === "achievements" && (
            <motion.div
              key="achievements"
              initial={{ x: 50, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -50, opacity: 0 }}
              className="w-full mc-panel-bg p-4 h-[350px] flex flex-col"
            >
              <div className="flex justify-between items-center pb-2 border-b border-black/20 mb-2 shrink-0">
                <span className="font-display font-black text-xs text-zinc-800 flex items-center gap-1">
                  🏆 荣誉勋章成就系统
                </span>
                <button onClick={() => setView("main")} className="text-[10px] font-bold text-zinc-800 hover:text-black flex items-center gap-0.5 cursor-pointer bg-black/5 px-2 py-0.5 border border-black/20">
                  <ArrowLeft className="w-3 h-3" /> 返回
                </button>
              </div>

              <div className="space-y-2 flex-1 mc-inner-bg p-2 overflow-y-auto">
                {initialAchievements.map((ach) => {
                  const isUnlocked = unlockedAchievements.includes(ach.id);
                  return (
                    <div
                      key={ach.id}
                      className={`p-2 rounded border border-zinc-800 flex items-center gap-3 ${
                        isUnlocked ? "bg-amber-950/30 border-l-4 border-l-yellow-500" : "bg-black/35 opacity-60"
                      }`}
                    >
                      <span className="text-2xl bg-zinc-950/50 p-1.5 rounded font-bold">
                        {isUnlocked ? ach.icon : "🔒"}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-center">
                          <h4 className={`text-xs font-bold ${isUnlocked ? "text-yellow-400" : "text-zinc-500"}`}>
                            {ach.title}
                          </h4>
                          <span className="text-[8px] font-bold font-mono text-amber-500 bg-amber-950/55 px-1 rounded">
                            +{ach.xp} XP
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-400 mt-0.5 leading-tight">{ach.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Tab 4: Tutorial Controls Guide */}
          {view === "controls" && (
            <motion.div
              key="controls"
              initial={{ x: 50, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -50, opacity: 0 }}
              className="w-full mc-panel-bg p-4 h-[350px] flex flex-col"
            >
              <div className="flex justify-between items-center pb-2 border-b border-black/20 mb-2 shrink-0">
                <span className="font-display font-black text-xs text-zinc-800">
                  🎮 双端操作快捷键控制指南
                </span>
                <button onClick={() => setView("main")} className="text-[10px] font-bold text-zinc-800 hover:text-black flex items-center gap-0.5 cursor-pointer bg-black/5 px-2 py-0.5 border border-black/20">
                  <ArrowLeft className="w-3 h-3" /> 返回
                </button>
              </div>

              <div className="space-y-3 flex-1 mc-inner-bg p-2.5 overflow-y-auto text-xs text-zinc-300">
                <div>
                  <h4 className="font-bold text-amber-400 text-xs mb-1 font-mono uppercase tracking-wider">
                    💻 电脑端键盘与鼠标
                  </h4>
                  <ul className="list-disc pl-4 space-y-1 text-[11px] leading-relaxed">
                    <li><span className="text-white font-mono bg-zinc-800 px-1 border border-zinc-700 rounded-xs">W, A, S, D</span> : 前后左右三维位移走动。</li>
                    <li><span className="text-white font-mono bg-zinc-800 px-1 border border-zinc-700 rounded-xs">Shift</span> : 潜行缓慢移动，防止边缘坠落。</li>
                    <li><span className="text-white font-mono bg-zinc-800 px-1 border border-zinc-700 rounded-xs">鼠标拖拽</span> : 3D 自由环绕旋转视角，滚动缩放视野。</li>
                    <li><span className="text-white font-mono bg-zinc-800 px-1 border border-zinc-700 rounded-xs">鼠标左键</span> : 挥舞工具挖掘/摧毁准心方块。</li>
                    <li><span className="text-white font-mono bg-zinc-800 px-1 border border-zinc-700 rounded-xs">鼠标右键</span> : 在临近面放置选择的快捷栏方块，或交互箱子。</li>
                    <li><span className="text-white font-mono bg-zinc-800 px-1 border border-zinc-700 rounded-xs">空格键</span> : 跳跃，水下向上划水游泳；创造模式下双击开启飞行。</li>
                    <li><span className="text-white font-mono bg-zinc-800 px-1 border border-zinc-700 rounded-xs">1 ~ 9</span> : 快速切换九宫格底部工具栏所持物品。</li>
                  </ul>
                </div>

                <div>
                  <h4 className="font-bold text-amber-400 text-xs mb-1 font-mono uppercase tracking-wider">
                    📱 手机或平板触屏操作
                  </h4>
                  <ul className="list-disc pl-4 space-y-1 text-[11px] leading-relaxed">
                    <li><span className="text-white font-mono">左下角虚拟摇杆</span> : 手指按住滑动控制角色前后左右移动。</li>
                    <li><span className="text-white font-mono">滑动屏幕</span> : 单指滑动3D游戏视口任意位置，可平滑旋转镜头。</li>
                    <li><span className="text-white font-mono">右侧虚拟动作按钮</span> : 包含独立 挖掘⛏️、放置🧱、跳跃、视角切换 等动作。</li>
                  </ul>
                </div>
              </div>
            </motion.div>
          )}

          {/* Tab 5: Settings and Quality selection */}
          {view === "settings" && (
            <motion.div
              key="settings"
              initial={{ x: 50, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: -50, opacity: 0 }}
              className="w-full mc-panel-bg p-4 h-[350px] flex flex-col"
            >
              <div className="flex justify-between items-center pb-2 border-b border-black/20 mb-2 shrink-0">
                <span className="font-display font-black text-xs text-zinc-800">
                  ⚙️ 游戏引擎与画质参数调节
                </span>
                <button onClick={() => setView("main")} className="text-[10px] font-bold text-zinc-800 hover:text-black flex items-center gap-0.5 cursor-pointer bg-black/5 px-2 py-0.5 border border-black/20">
                  <ArrowLeft className="w-3 h-3" /> 返回
                </button>
              </div>

              <div className="flex-1 mc-inner-bg p-3 overflow-y-auto space-y-4 flex flex-col justify-between">
                <div className="space-y-4">
                  {/* Quality selectors */}
                  <div>
                    <label className="text-[10px] text-zinc-400 font-bold block mb-1.5 font-mono uppercase tracking-widest">
                      WebGL 渲染画质:
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["low", "medium", "high"] as const).map((q) => (
                        <button
                          key={q}
                          onClick={() => setQuality(q)}
                          className={`mc-btn py-1.5 text-[10px] font-bold text-white cursor-pointer ${
                            quality === q ? "!bg-amber-700 !border-white ring-1 ring-white/30" : ""
                          }`}
                        >
                          {q === "low" && "低配流畅"}
                          {q === "medium" && "标准画质"}
                          {q === "high" && "极致光影"}
                        </button>
                      ))}
                    </div>
                    <span className="text-[9px] text-zinc-500 mt-1 block">
                      【流畅】不设阴影和额外粒子；【极致】支持实时环境软阴影与全粒子渲染。
                    </span>
                  </div>

                  {/* Audio mute settings */}
                  <div className="flex justify-between items-center bg-black/35 p-2 rounded border border-zinc-950">
                    <div>
                      <span className="text-[10px] font-bold text-zinc-200 block">舒缓背景乐与和声电音</span>
                      <span className="text-[8px] text-zinc-500">开启 C418 风格的沙盒探险背景弦乐</span>
                    </div>
                    <button
                      onClick={onToggleMute}
                      className="mc-btn px-2.5 py-1 text-[10px] font-bold text-white flex items-center gap-1 cursor-pointer"
                    >
                      {isMuted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                      {isMuted ? "静音" : "开启"}
                    </button>
                  </div>
                </div>

                {/* Reset World data */}
                <button
                  onClick={() => {
                    if (confirm("确定要摧毁当前整个世界并重新随机生成一片未知的 3D 疆域吗？该动作无法撤销！")) {
                      onResetWorld();
                      setView("main");
                    }
                  }}
                  className="mc-btn w-full py-2 bg-red-900 text-white hover:bg-red-800 text-[10px] font-bold tracking-wide cursor-pointer"
                >
                  💥 销毁当前世界并生成全新随机疆域
                </button>
              </div>
            </motion.div>
          )}

        </AnimatePresence>
      </div>

      {/* BOTTOM FOOTER */}
      <div className="text-center text-[10px] text-zinc-500 font-mono mt-auto py-2">
        MINECRAFT 3D CLONE v1.0.4 · 2026 AI STUDIO HIGH CRAFT
      </div>
    </div>
  );
};
