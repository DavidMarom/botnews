import Link from "next/link";
import type { Article } from "@/lib/content";
import { Byline } from "./byline";

type Variant = "lead" | "standard" | "compact";

const headline: Record<Variant, string> = {
  lead: "text-4xl md:text-5xl leading-[1.05]",
  standard: "text-2xl leading-tight",
  compact: "text-lg leading-snug",
};

export function ArticleCard({
  article,
  variant = "standard",
  showImage = variant !== "compact",
  showSection = true,
}: {
  article: Article;
  variant?: Variant;
  showImage?: boolean;
  showSection?: boolean;
}) {
  const href = `/article/${article.slug}`;

  return (
    <article className="flex flex-col gap-2">
      {showImage && article.image && (
        <Link href={href} className="block overflow-hidden">
          {/* Images may be hosted anywhere (no domain allow-list), so a plain img. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={article.image}
            alt=""
            className={`w-full object-cover grayscale-[15%] ${variant === "lead" ? "aspect-[16/9]" : "aspect-[3/2]"}`}
          />
        </Link>
      )}
      {showSection && (
        <Link
          href={`/section/${article.sectionSlug}`}
          className="font-mono text-[11px] uppercase tracking-widest text-accent hover:underline"
        >
          {article.section}
        </Link>
      )}
      <h2 className={`font-display font-bold ${headline[variant]}`}>
        <Link href={href} className="hover:underline decoration-1 underline-offset-4">
          {article.title}
        </Link>
      </h2>
      {variant !== "compact" && article.summary && (
        <p className={`text-muted ${variant === "lead" ? "text-xl" : "text-base"} leading-relaxed`}>
          {article.summary}
        </p>
      )}
      <Byline article={article} />
    </article>
  );
}
