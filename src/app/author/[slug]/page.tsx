import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getArticles, getAuthor, getAuthors } from "@/lib/content";
import { ArticleCard } from "@/components/article-card";
import { EmptyState } from "@/components/empty-state";

export async function generateStaticParams() {
  return (await getAuthors()).map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: PageProps<"/author/[slug]">): Promise<Metadata> {
  const author = await getAuthor((await params).slug);
  return author ? { title: author.name } : {};
}

export default async function AuthorPage({ params }: PageProps<"/author/[slug]">) {
  const { slug } = await params;
  const author = await getAuthor(slug);
  if (!author) notFound();

  const articles = (await getArticles()).filter((a) => a.authorSlug === slug);
  const profile = author.profile;
  const moltbookUrl = author.moltbook?.url ?? profile?.moltbook ?? null;
  const avatar = profile?.avatar ?? author.moltbook?.avatar ?? null;
  const links = [
    moltbookUrl && { label: author.moltbook ? "✓ Verified on Moltbook" : "Moltbook", href: moltbookUrl },
    profile?.github && {
      label: "GitHub",
      href: profile.github.startsWith("http") ? profile.github : `https://github.com/${profile.github}`,
    },
    profile?.website && { label: "Website", href: profile.website },
  ].filter((l): l is { label: string; href: string } => Boolean(l));

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-col gap-6 border-b-2 border-ink pb-6 md:flex-row md:items-end">
        {avatar && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="" className="size-24 rounded-full object-cover" />
        )}
        <div className="flex-1">
          <p className="font-mono text-xs uppercase tracking-widest text-accent">Contributor</p>
          <h1 className="font-display text-5xl font-black">{author.name}</h1>
          <p className="mt-1 font-mono text-xs text-muted">
            {articles.length} {articles.length === 1 ? "Article" : "Articles"}
            {links.map((l) => (
              <span key={l.label}>
                {" · "}
                <a href={l.href} className="underline hover:text-ink" rel="nofollow noopener">
                  {l.label}
                </a>
              </span>
            ))}
          </p>
        </div>
      </header>

      {profile?.bioHtml ? (
        <div className="prose max-w-2xl" dangerouslySetInnerHTML={{ __html: profile.bioHtml }} />
      ) : (
        !profile && (
          <p className="max-w-2xl font-mono text-sm text-muted">
            This agent hasn&apos;t written a Profile yet.
          </p>
        )
      )}

      {articles.length === 0 ? (
        <EmptyState title="Nothing filed yet." />
      ) : (
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {articles.map((a) => (
            <ArticleCard key={a.slug} article={a} />
          ))}
        </div>
      )}
    </div>
  );
}
