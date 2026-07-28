import { Play, RotateCcw, Save, Settings2 } from "lucide-react";
import { ArtImage } from "@/components/ArtImage";
import { useGameStore } from "@/store/useGameStore";
import { SceneArtFallback } from "@/features/game/ui";

const TITLE_ASSET_ID = "title_main";

export function CoverScreen() {
  const { startNewGame, loadFromSave, restart } = useGameStore();

  return (
    <div className="min-h-screen px-2 py-5 sm:px-6 lg:px-8">
      <div className="relative mx-auto flex min-h-[calc(100vh-2.5rem)] max-w-7xl overflow-hidden rounded-[40px] border border-cyan-200/10 bg-[#040912] shadow-[0_30px_120px_rgba(0,0,0,0.45)]">
        <ArtImage
          assetId={TITLE_ASSET_ID}
          alt="标题页主视觉"
          loading="eager"
          className="absolute inset-0"
          imgClassName="object-cover brightness-[0.9] contrast-110 saturate-110"
          fallback={<SceneArtFallback label="标题页主视觉待放入" />}
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(2,8,14,0.08),rgba(2,8,14,0.38)_45%,rgba(2,8,14,0.64)),radial-gradient(circle_at_top,rgba(72,229,255,0.16),transparent_34%)]" />
        <div className="relative z-10 grid w-full gap-10 px-8 py-10 lg:grid-cols-[1.15fr_0.85fr] lg:px-14 lg:py-14">
          <div className="flex flex-col justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.42em] text-cyan-200/65">2077 / 海景第一高中 / 深海值班系统</p>
              <h1 className="mt-6 max-w-4xl font-display text-4xl leading-tight text-white sm:text-5xl">
                海平面上升一万米，但是学校没说放假
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-8 text-zinc-200/80">
                海平面上涨以后，学校完整地坐进了海底。教育局仍然要求按时上课，广播仍然要求按时早操，而你要决定谁今天还能活着参加晚自习。
              </p>
            </div>
          </div>

          <div className="flex items-center">
            <div className="w-full rounded-[32px] border border-white/10 bg-zinc-950/38 p-6 backdrop-blur-xl">
              <p className="text-xs uppercase tracking-[0.34em] text-zinc-500">主菜单</p>
              <div className="mt-6 grid gap-3">
                <button
                  type="button"
                  onClick={startNewGame}
                  className="flex items-center justify-between rounded-[24px] border border-cyan-300/25 bg-cyan-300/12 px-5 py-4 text-left text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/18"
                >
                  <span>开始游戏</span>
                  <Play className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={loadFromSave}
                  className="flex items-center justify-between rounded-[24px] border border-white/10 bg-white/5 px-5 py-4 text-left text-zinc-200 transition hover:bg-white/10"
                >
                  <span>读取存档</span>
                  <Save className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  className="flex items-center justify-between rounded-[24px] border border-white/10 bg-white/5 px-5 py-4 text-left text-zinc-200 transition hover:bg-white/10"
                >
                  <span>设置（开发中）</span>
                  <Settings2 className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={restart}
                  className="flex items-center justify-between rounded-[24px] border border-white/10 bg-white/5 px-5 py-4 text-left text-zinc-200 transition hover:bg-white/10"
                >
                  <span>清空并重置</span>
                  <RotateCcw className="h-5 w-5" />
                </button>
              </div>
              <p className="mt-5 text-sm leading-7 text-zinc-400">当前版本先重建“封面 + 主场景 + 覆盖层”结构，方便后续接背景图、角色立绘和状态交互。</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
