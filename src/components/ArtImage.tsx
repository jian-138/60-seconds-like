import { useEffect, useMemo, useState } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { getAssetById } from "@/data/artLibrary";

type ArtImageProps = {
  assetId: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  fallback?: React.ReactNode;
  loading?: "lazy" | "eager";
};

export function ArtImage({
  assetId,
  alt,
  className,
  imgClassName,
  fallback,
  loading = "lazy",
}: ArtImageProps) {
  const [status, setStatus] = useState<"loading" | "loaded" | "error">("loading");

  const asset = useMemo(() => getAssetById(assetId), [assetId]);

  useEffect(() => {
    setStatus("loading");
  }, [assetId]);

  if (!asset) {
    return (
      <div className={cn("flex items-center justify-center rounded-[24px] bg-white/5", className)}>
        {fallback ?? <MissingArtFallback label={`缺少资产：${assetId}`} />}
      </div>
    );
  }

  return (
    <div className={cn("relative overflow-hidden", className)}>
      {status !== "loaded" ? (
        <div className="absolute inset-0 animate-pulse bg-[linear-gradient(110deg,rgba(255,255,255,0.06),rgba(255,255,255,0.12),rgba(255,255,255,0.06))] bg-[length:200%_100%]" />
      ) : null}

      <img
        src={asset.src}
        alt={alt}
        loading={loading}
        onLoad={() => setStatus("loaded")}
        onError={() => setStatus("error")}
        className={cn(
          "h-full w-full transition duration-300",
          status === "loaded" ? "opacity-100" : "opacity-0",
          imgClassName,
        )}
      />

      {status === "error" ? (
        <div className="absolute inset-0">
          {fallback ?? <MissingArtFallback label={asset.status === "planned" ? "美术资产待放入" : "图片加载失败"} />}
        </div>
      ) : null}
    </div>
  );
}

function MissingArtFallback({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center rounded-[24px] border border-dashed border-white/15 bg-[radial-gradient(circle_at_top,rgba(72,229,255,0.14),transparent_38%),linear-gradient(180deg,rgba(7,17,28,0.92),rgba(3,9,17,0.98))] p-4 text-center">
      <div className="space-y-3">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/5">
          <ImageOff className="h-5 w-5 text-zinc-300" />
        </div>
        <p className="text-sm text-zinc-200">{label}</p>
      </div>
    </div>
  );
}
