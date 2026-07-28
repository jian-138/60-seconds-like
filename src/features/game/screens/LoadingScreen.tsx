import { useEffect, useMemo, useState } from "react";
import { getLoadingCopy } from "@/store/gameStore/runtime";
import { useGameStore } from "@/store/useGameStore";

export function LoadingScreen() {
  const { loadingReason, loadingError, retryLoading, showCover, debugSeed } = useGameStore();
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const intervalId = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 250);
    return () => window.clearInterval(intervalId);
  }, []);

  const copy = useMemo(() => getLoadingCopy(loadingReason, debugSeed), [debugSeed, loadingReason]);
  const isSlowLoading = !loadingError && elapsedMs >= 30_000;
  const elapsedSeconds = (elapsedMs / 1000).toFixed(1);
  const isMissingApiKey = loadingError?.code === "missing_api_key" || /VITE_DEEPSEEK_API_KEY|missing_api_key/i.test(`${loadingError?.message ?? ""} ${loadingError?.detail ?? ""}`);

  return (
    <div className="min-h-screen px-2 py-5 sm:px-6 lg:px-8">
      <div className="relative mx-auto flex min-h-[calc(100vh-2.5rem)] max-w-7xl items-center justify-center overflow-hidden rounded-[40px] border border-cyan-200/10 bg-[#040912] shadow-[0_30px_120px_rgba(0,0,0,0.45)]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(72,229,255,0.16),transparent_26%),linear-gradient(180deg,rgba(3,13,20,0.88),rgba(2,8,14,0.98))]" />
        <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(rgba(255,255,255,0.18)_0.6px,transparent_0.6px)] [background-size:18px_18px]" />
        {[0, 1, 2, 3, 4].map((index) => (
          <span
            key={index}
            className="absolute rounded-full bg-cyan-100/10 blur-[1px] animate-[float_9s_ease-in-out_infinite]"
            style={{
              width: `${28 + index * 10}px`,
              height: `${28 + index * 10}px`,
              left: `${14 + index * 16}%`,
              top: `${26 + (index % 3) * 14}%`,
              animationDelay: `${index * 0.8}s`,
            }}
          />
        ))}
        <div className="relative z-10 w-[min(92vw,680px)] rounded-[32px] border border-cyan-200/10 bg-black/20 px-8 py-10 text-center backdrop-blur-xl">
          <p className="text-xs uppercase tracking-[0.42em] text-cyan-200/60">海景第一高中 / 今日回响</p>
          {!loadingError ? <p className="mt-6 font-display text-3xl leading-tight text-white sm:text-4xl">{copy}</p> : null}
          {isSlowLoading ? (
            <div className="mt-6 rounded-2xl border border-amber-200/15 bg-amber-100/5 p-4 text-left">
              <p className="text-sm text-amber-100/90">调试：本次初始化已等待 {elapsedSeconds}s，已超过 30s。</p>
              <p className="mt-2 text-sm leading-7 text-amber-50/75">
                当前会继续等待请求返回；如果最终失败，下面的错误详情会显示每次尝试的耗时、总耗时和 timeout 轨迹。
              </p>
            </div>
          ) : null}
          {loadingError ? (
            <div className="mt-6 text-left">
              <p className="font-display text-3xl leading-tight text-white sm:text-4xl">{loadingError.title}</p>
              <p className="mt-4 text-base leading-8 text-rose-100/90">{loadingError.message}</p>
              {isMissingApiKey ? (
                <div className="mt-4 rounded-2xl border border-amber-200/20 bg-amber-100/5 p-4 text-sm leading-7 text-amber-50/85">
                  当前版本必须使用 DeepSeek/LLM。请在 `.env.local` 配置 `VITE_DEEPSEEK_API_KEY`，必要时同步
                  `VITE_DEEPSEEK_MODEL=deepseek-chat` 和 `VITE_DEEPSEEK_BASE_URL=https://api.deepseek.com/v1`，然后重启开发服务器再重试。
                </div>
              ) : null}
              {loadingError.detail ? (
                <pre className="mt-4 overflow-x-auto rounded-2xl border border-rose-300/15 bg-rose-950/20 p-4 text-sm leading-7 text-rose-100/80">
                  {loadingError.detail}
                </pre>
              ) : null}
              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={retryLoading}
                  className="rounded-full border border-cyan-200/40 bg-cyan-300/15 px-5 py-3 text-sm text-white transition hover:-translate-y-0.5 hover:bg-cyan-300/20"
                >
                  重试
                </button>
                <button
                  type="button"
                  onClick={showCover}
                  className="rounded-full border border-white/10 bg-white/5 px-5 py-3 text-sm text-zinc-200 transition hover:bg-white/10"
                >
                  返回封面
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
