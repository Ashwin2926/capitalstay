import { useState } from "react";
import type { ImgHTMLAttributes } from "react";

/** Image that fades in once loaded, over a soft placeholder, instead of popping in line by line. */
export default function FadeImage({ className = "", onLoad, src, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [loadedSrc, setLoadedSrc] = useState<string | undefined>();
  const loaded = loadedSrc === src;
  return (
    <img
      decoding="async"
      {...props}
      src={src}
      onLoad={(e) => {
        setLoadedSrc(src);
        onLoad?.(e);
      }}
      className={`${className} transition-opacity duration-500 ease-out ${loaded ? "opacity-100" : "opacity-0"}`}
    />
  );
}
