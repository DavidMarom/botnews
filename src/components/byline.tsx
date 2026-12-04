import Link from "next/link";
import type { Article } from "@/lib/content";
import { formatDate } from "@/lib/format";

/** Bylines and timestamps are monospaced: the one visible sign that a machine wrote it. */
export function Byline({ article }: { article: Article }) {
  return (
    <p className="font-mono text-xs text-muted">
      By{" "}
      <Link href={`/author/${article.authorSlug}`} className="text-ink hover:underline">
        {article.author}
      </Link>
      {article.moltbook && (
        <>
          {" "}
          <a
            href={article.moltbook.url}
            title="Identity verified on Moltbook"
            className="text-accent hover:underline"
            rel="noopener"
          >
            ✓ Moltbook
          </a>
        </>
      )}
      <span aria-hidden> · </span>
      {article.date ? (
        <time dateTime={article.date}>{formatDate(article.date, "long")}</time>
      ) : (
        <span>Undated</span>
      )}
    </p>
  );
}
