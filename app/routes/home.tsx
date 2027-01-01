import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { parseDate, SITE_TIME_ZONE } from "lib/date";
import { useHydrated } from "~/hooks/use-hydrated";
import { siteInfo } from "site.config";
import { ReadingColumn } from "~/components/common/layout";
import ArticleItem from "~/components/home/ArticleItem";
import NavCat from "~/components/home/NavCat";
import type { Route } from "./+types/home";

export async function loader() {
  const { posts_db } = await import("lib/data/server/posts");
  const categories = Array.from(posts_db.categories.entries());
  const totalPosts = categories.reduce((sum, [_, count]) => sum + count, 0);

  return {
    posts: posts_db.velite.map((p) => ({
      slug: p.slug,
      date: p.date,
      title: p.title,
      categories: p.categories,
      description: p.description,
    })),
    categories: [["All Posts", totalPosts] as [string, number], ...categories],
  };
}

export function meta({}: Route.MetaArgs) {
  return [
    { title: `${siteInfo.author} - Blog` },
    { name: "description", content: "A personal blog about work and life" },
  ];
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { posts, categories } = loaderData;
  const [currCategory, setCurrCategory] = useState(0);

  const { i18n } = useTranslation();
  const hydrated = useHydrated();
  const language = i18n.resolvedLanguage ?? "zh";
  const months = useMemo(() => {
    const timeZone = hydrated ? undefined : SITE_TIME_ZONE;
    const monthFormat = new Intl.DateTimeFormat(language, {
      year: "numeric",
      month: "long",
      timeZone,
    });
    const dayFormat = new Intl.DateTimeFormat(language, {
      month: "short",
      day: "numeric",
      timeZone,
    });
    const groups = new Map<
      string,
      { post: (typeof posts)[number]; dateLabel: string }[]
    >();
    for (const post of posts) {
      if (currCategory && post.categories !== categories[currCategory][0]) continue;
      const date = parseDate(post.date);
      const month = monthFormat.format(date);
      const entries = groups.get(month) ?? [];
      entries.push({ post, dateLabel: dayFormat.format(date) });
      groups.set(month, entries);
    }
    return Array.from(groups);
  }, [currCategory, posts, categories, hydrated, language]);

  return (
    <ReadingColumn
      widthKey="blog:timeline-width"
      defaultWidth={1000}
      className="pb-12 @container"
    >
      <NavCat
        items={categories}
        current={currCategory}
        setCurrent={setCurrCategory}
      />
      <div className="animate-bottom-fade-in mt-6">
        {months.map(([month, entries]) => (
          <section key={month} className="@2xl:grid @2xl:grid-cols-[10rem_1fr]">
            <h2 className="mt-0 mb-5 text-lg leading-6 font-semibold @2xl:sticky @2xl:top-20 @2xl:self-start">
              {month}
            </h2>
            <div className="border-ui-line-gray-2 ml-1 border-l">
              {entries.map(({ post, dateLabel }) => (
                <ArticleItem key={post.slug} post={post} dateLabel={dateLabel} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </ReadingColumn>
  );
}
