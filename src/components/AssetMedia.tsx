import { useEffect, useState } from "react";
import { Film, Image as ImageIcon, Music } from "lucide-react";
import type { MediaAsset } from "../types/studio";
import { useStudio } from "../lib/store";

interface AssetMediaProps {
  asset: MediaAsset;
  className?: string;
  alt?: string;
  controls?: boolean;
}

export function AssetThumb({ asset, className = "w-full h-full object-cover", alt }: AssetMediaProps) {
  const { getAssetUrl } = useStudio();
  const [url, setUrl] = useState<string | null>(asset.publicUrl || null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    setFailed(false);
    if (asset.publicUrl) {
      setUrl(asset.publicUrl);
      return;
    }
    getAssetUrl(asset).then((resolved) => {
      if (mounted) setUrl(resolved);
    });
    return () => {
      mounted = false;
    };
  }, [asset, getAssetUrl]);

  if (asset.kind === "audio") {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 ${className}`}
      >
        <Music className="w-7 h-7 mb-1.5 text-blue-600 dark:text-blue-400" />
        <span className="text-[11px] font-mono tabular-nums px-2 truncate max-w-full">
          {asset.durationSec ? `${asset.durationSec.toFixed(1)} s` : "Audio"}
        </span>
      </div>
    );
  }

  if (!url || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-zinc-200 to-zinc-100 dark:from-zinc-800 dark:to-zinc-900 text-zinc-500 ${className}`}
      >
        {asset.kind === "video" ? <Film className="w-7 h-7 mb-1" /> : <ImageIcon className="w-7 h-7 mb-1" />}
        <span className="text-[11px] truncate max-w-[85%]">{asset.name}</span>
      </div>
    );
  }

  if (asset.kind === "video") {
    return (
      <video
        src={url}
        className={className}
        muted
        playsInline
        preload="metadata"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <img
      src={url}
      alt={alt || asset.name}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
