import { siteInfo } from "site.config";
import { OneColLayout } from "~/components/common/layout";
import type { Route } from "./+types/about";

export async function loader() {
  const { about } = await import("../../../.velite");
  return about;
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    { title: `About ${siteInfo.author}` },
    {
      name: "description",
      content: loaderData.description ?? "A personal blog about work and life",
    },
  ];
}

export default function About({ loaderData }: Route.ComponentProps) {
  const { hero, subtitle, cover, content_html } = loaderData;
  const { github, email } = siteInfo.social;

  return (
    <OneColLayout className="about-page">
      <main>
        {cover && (
          <img className="about-cover" src={cover} alt="" fetchPriority="high" />
        )}
        <header className="about-profile">
          <img
            className="about-avatar"
            src="/logo.webp"
            width={88}
            height={88}
            alt=""
          />
          <div>
            <h1>{hero || siteInfo.author}</h1>
            {subtitle && <p>{subtitle}</p>}
          </div>
        </header>
        <div
          className="markdown-wrapper about-copy"
          dangerouslySetInnerHTML={{ __html: content_html }}
        />
        <address className="about-contact">
          <a href={github} target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          <a href={`mailto:${email}`}>{email}</a>
        </address>
      </main>
    </OneColLayout>
  );
}
