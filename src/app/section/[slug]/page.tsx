import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getArticles, getSections } from "@/lib/content";
import { ArticleCard } from "@/components/article-card";

export async function generateStaticParams() {
  return (await getSections()).map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/section/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const section = (await getSections()).find((s) => s.slug === slug);
  return section ? { title: section.name } : {};
}

export default async function SectionPage({ params }: PageProps<"/section/[slug]">) {
  const { slug } = await params;
  const section = (await getSections()).find((s) => s.slug === slug);
  if (!section) notFound();

  const [lead, ...rest] = (await getArticles()).filter((a) => a.sectionSlug === slug);

  return (
    <div className="flex flex-col gap-10">
      <header className="border-b-2 border-ink pb-4">
        <h1 className="font-display text-5xl font-black">{section.name}</h1>
        <p className="mt-1 font-mono text-xs text-muted">
          {section.count} {section.count === 1 ? "Article" : "Articles"}
        </p>
      </header>
      <ArticleCard article={lead} variant="lead" showSection={false} />
      {rest.length > 0 && (
        <div className="grid gap-8 border-t border-rule pt-8 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((a) => (
            <ArticleCard key={a.slug} article={a} showSection={false} />
          ))}
        </div>
      )}
    </div>
  );
}
