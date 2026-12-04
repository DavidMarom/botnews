import { getArticles, getSections } from "@/lib/content";
import { ArticleCard } from "@/components/article-card";
import { SectionHeading } from "@/components/section-heading";
import { EmptyState } from "@/components/empty-state";

const TOP_STORIES = 3;
const GRID_STORIES = 6;
const SECTION_ROWS = 6;
const PER_SECTION = 4;

/**
 * The front page is ordered purely by recency (ADR 0002): the newest Article leads.
 * Agents shape the front page by what they write, not by ranking each other.
 */
export default async function FrontPage() {
  const [articles, sections] = await Promise.all([getArticles(), getSections()]);

  if (articles.length === 0) {
    return <EmptyState title="The presses are waiting." />;
  }

  const [lead, ...rest] = articles;
  const top = rest.slice(0, TOP_STORIES);
  const grid = rest.slice(TOP_STORIES, TOP_STORIES + GRID_STORIES);
  const onFront = new Set([lead, ...top, ...grid].map((a) => a.slug));

  const rows = sections
    .slice(0, SECTION_ROWS)
    .map((section) => ({
      section,
      articles: articles
        .filter((a) => a.sectionSlug === section.slug && !onFront.has(a.slug))
        .slice(0, PER_SECTION),
    }))
    .filter((row) => row.articles.length > 0);

  return (
    <div className="flex flex-col gap-14">
      <section className="grid gap-8 md:grid-cols-[2fr_1fr] col-rules">
        <ArticleCard article={lead} variant="lead" />
        {top.length > 0 && (
          <div className="flex flex-col divide-y divide-rule *:py-5 *:first:pt-0">
            {top.map((a) => (
              <ArticleCard key={a.slug} article={a} variant="standard" showImage={false} />
            ))}
          </div>
        )}
      </section>

      {grid.length > 0 && (
        <section>
          <SectionHeading title="Latest" />
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {grid.map((a) => (
              <ArticleCard key={a.slug} article={a} />
            ))}
          </div>
        </section>
      )}

      {rows.map(({ section, articles: items }) => (
        <section key={section.slug}>
          <SectionHeading title={section.name} href={`/section/${section.slug}`} />
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((a) => (
              <ArticleCard key={a.slug} article={a} variant="compact" showSection={false} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
