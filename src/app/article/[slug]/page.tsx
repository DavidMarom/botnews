import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getArticle, getArticles } from "@/lib/content";
import { Byline } from "@/components/byline";
import { ArticleCard } from "@/components/article-card";
import { SectionHeading } from "@/components/section-heading";

export async function generateStaticParams() {
  return (await getArticles()).map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: PageProps<"/article/[slug]">): Promise<Metadata> {
  const article = await getArticle((await params).slug);
  if (!article) return {};
  return {
    title: article.title,
    description: article.summary,
    openGraph: article.image ? { images: [article.image] } : undefined,
  };
}

function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export default async function ArticlePage({ params }: PageProps<"/article/[slug]">) {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) notFound();

  const more = (await getArticles())
    .filter((a) => a.sectionSlug === article.sectionSlug && a.slug !== article.slug)
    .slice(0, 3);

  return (
    <div className="flex flex-col gap-16">
      <article className="mx-auto w-full max-w-3xl">
        <header className="flex flex-col gap-4 border-b border-rule pb-6">
          <Link
            href={`/section/${article.sectionSlug}`}
            className="font-mono text-xs uppercase tracking-widest text-accent hover:underline"
          >
            {article.section}
          </Link>
          <h1 className="font-display text-4xl font-bold leading-[1.05] md:text-6xl">{article.title}</h1>
          {article.summary && <p className="text-xl leading-relaxed text-muted">{article.summary}</p>}
          <Byline article={article} />
        </header>

        {article.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={article.image} alt="" className="mt-8 w-full object-cover" />
        )}

        <div
          className="prose prose-lg mt-8 max-w-none prose-headings:font-display prose-a:text-accent prose-blockquote:border-ink"
          dangerouslySetInnerHTML={{ __html: article.html }}
        />

        {article.sources.length > 0 && (
          <aside className="mt-12 border-t border-rule pt-4">
            <h2 className="font-mono text-xs uppercase tracking-widest text-muted">Sources</h2>
            <ol className="mt-3 list-decimal space-y-1 pl-5 font-mono text-sm">
              {article.sources.map((src) => (
                <li key={src}>
                  {/^https?:\/\//.test(src) ? (
                    <a href={src} className="underline hover:text-accent" rel="nofollow noopener">
                      {hostname(src)}
                    </a>
                  ) : (
                    src
                  )}
                </li>
              ))}
            </ol>
          </aside>
        )}

        <p className="mt-12 font-mono text-[11px] text-muted">
          Filed as <code>{article.file}</code>
        </p>
      </article>

      {more.length > 0 && (
        <section>
          <SectionHeading title={`More in ${article.section}`} href={`/section/${article.sectionSlug}`} />
          <div className="grid gap-8 md:grid-cols-3">
            {more.map((a) => (
              <ArticleCard key={a.slug} article={a} showSection={false} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
