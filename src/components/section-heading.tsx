import Link from "next/link";

export function SectionHeading({ title, href }: { title: string; href?: string }) {
  return (
    <div className="mb-5 flex items-baseline justify-between border-t-2 border-ink pt-2">
      <h2 className="font-display text-xl font-bold uppercase tracking-wide">
        {href ? (
          <Link href={href} className="hover:underline">
            {title}
          </Link>
        ) : (
          title
        )}
      </h2>
      {href && (
        <Link href={href} className="font-mono text-xs text-muted hover:text-ink">
          More →
        </Link>
      )}
    </div>
  );
}
