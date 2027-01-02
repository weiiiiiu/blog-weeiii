import { Feed, type Item } from "feed";
import fs from 'fs';
import { siteInfo } from "site.config";
import type veliteConfig from '../../../velite.config';
import { buildPostsDB } from './posts';

type Collections = typeof veliteConfig.collections;
type Post = Collections['posts']['schema']['_output'];

function buildFeedItems(postsData: Post[]): Item[] {
  console.log("\n🌱 [rss.ts] generate post rss")

  // Build posts DB from data
  const db = buildPostsDB(postsData)

  // Use velite pre-built posts, already sorted by date desc
  const recentPosts = db.velite
    .filter(p => !p.draft)
    .slice(0, 10)

  return recentPosts.map(p => ({
    title: p.title,
    id: `${siteInfo.domain}/posts/${p.slug}`,
    guid: `${siteInfo.domain}/posts/${p.slug}`,
    link: `${siteInfo.domain}/posts/${p.slug}`,
    published: new Date(p.date),
    date: new Date(p.date),
    description: p.description ?? '',
    category: p.categories ? [{
      name: p.categories,
      domain: `${siteInfo.domain}/categories/${p.categories}`
    }] : [],
    content: p.content_html,
  }))
}

function createFeed(items: Item[]) {
  const feed = new Feed({
    title: `${siteInfo.author}'s blog`,
    description: "记录学习和生活的个人博客",
    id: siteInfo.domain,
    link: siteInfo.domain,
    language: "zh-CN",
    favicon: `${siteInfo.domain}/favicon.ico`,
    copyright: `All rights reserved 2022, ${siteInfo.author}`,
    feedLinks: {
      json: `${siteInfo.domain}/feed.json`,
      atom: `${siteInfo.domain}/atom.xml`,
      rss: `${siteInfo.domain}/rss`,
    },
    author: {
      name: siteInfo.author,
      email: siteInfo.social.email,
      link: `${siteInfo.domain}/about`
    }
  });

  items.forEach(p => feed.addItem(p))
  return feed
}

/**
 * Build and write RSS files from velite pipeline data
 * Called from velite.config.ts complete hook
 */
async function buildRss(postsData: Post[]) {
  const items = buildFeedItems(postsData)
  const feed = createFeed(items)

  console.log("🌱 [rss.ts] write rss")
  await Promise.all([
    fs.promises.writeFile("./public/atom.xml", feed.atom1()),
    fs.promises.writeFile("./public/rss", feed.rss2()),
    fs.promises.writeFile("./public/feed.json", feed.json1()),
  ])
}

/**
 * Build and write sitemap from velite pipeline data
 * Called from velite.config.ts complete hook
 */
async function buildSiteMap(postsData: Post[]) {
  const db = buildPostsDB(postsData)

  const content = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${siteInfo.domain}</loc>
  </url>
  <url>
    <loc>${siteInfo.domain}/about</loc>
  </url>
  ${db.velite
    .map(p => `<url>
    <loc>${siteInfo.domain}/posts/${encodeURIComponent(p.slug)}</loc>
  </url>`)
    .join('\n  ')}
  ${Array.from(db.categories.keys())
    .map(c => `<url>
    <loc>${siteInfo.domain}/categories/${encodeURIComponent(c)}</loc>
  </url>`)
    .join('\n  ')}
  ${Array.from(db.tags.keys())
    .map(t => `<url>
    <loc>${siteInfo.domain}/tags/${encodeURIComponent(t)}</loc>
  </url>`)
    .join('\n  ')}
</urlset>
`;

  console.log("🌱 [rss.ts] write sitemap.xml")

  await fs.promises.writeFile("./public/sitemap.xml", content);
}

export { buildRss, buildSiteMap };

