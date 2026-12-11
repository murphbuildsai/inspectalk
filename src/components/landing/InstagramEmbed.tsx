"use client";

import Script from "next/script";

type Instgrm = { Embeds?: { process?: () => void } };

/**
 * Instagram's official embed (D-077): the post renders from Instagram with Napster's own caption and credit; we don't
 * copy their photo. The script loads only when the browser is idle. Without it, the quote stays a plain link to the post.
 */
export function InstagramEmbed({ permalink, label }: { permalink: string; label: string }) {
  const url = `${permalink.replace(/\/?$/, "/")}?utm_source=ig_embed&utm_campaign=loading`;
  return (
    <>
      <blockquote
        className="instagram-media mx-auto !my-0 w-full max-w-[540px] overflow-hidden rounded-xl border border-white/10 bg-white"
        data-instgrm-permalink={url}
        data-instgrm-version="14"
      >
        <a href={permalink} target="_blank" rel="noopener noreferrer" className="block p-6 text-center text-sm font-semibold text-[#102825] underline">
          {label}
        </a>
      </blockquote>
      <Script
        src="https://www.instagram.com/embed.js"
        strategy="lazyOnload"
        onReady={() => (window as unknown as { instgrm?: Instgrm }).instgrm?.Embeds?.process?.()}
      />
    </>
  );
}
