import {
  isValidElement,
  useMemo,
  type ComponentProps,
  type ComponentType,
} from "react";
import * as runtime from "react/jsx-runtime";
import { siteInfo } from "site.config";

interface MDXProps {
  code: string;
  components?: Record<string, ComponentType<any>>;
}

type MDXModule = {
  default: ComponentType<{
    components?: Record<string, ComponentType<any>>;
  }>;
};

// parse the Velite generated MDX code into a React component function
export const MDXContent = ({ code, components }: MDXProps) => {
  // Velite already compiled this trusted repository content to a function body.
  // This is the same evaluation used by MDX's runSync, without shipping its compiler.
  const MDXModule = useMemo(
    () => new Function(code)(runtime) as MDXModule,
    [code],
  );
  const mdxComponents = useMemo(() => ({ ...components }), [components]);

  return <MDXModule.default components={mdxComponents} />;
};

const siteOrigin = new URL(siteInfo.domain).origin;

export function MDParagraph({ children, ...props }: ComponentProps<"p">) {
  const paragraph = <p {...props}>{children}</p>;
  if (!isValidElement<ComponentProps<"a">>(children) || children.type !== "a") {
    return paragraph;
  }

  const { href, title, children: label } = children.props;
  if (!href || !/^https?:\/\//i.test(href) || typeof label !== "string") {
    return paragraph;
  }

  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return paragraph;
  }
  if (url.origin === siteOrigin || url.username || url.password) return paragraph;

  const host = url.hostname.replace(/^www\./i, "") || url.hostname;
  return (
    <p {...props}>
      <a className="md-bookmark" href={href}>
        <span className="md-bookmark-icon" aria-hidden="true">
          {host.charAt(0).toUpperCase()}
          <img
            key={url.origin}
            src={`${url.origin}/favicon.ico`}
            alt=""
            width={20}
            height={20}
            loading="lazy"
            referrerPolicy="no-referrer"
            ref={(image) => {
              if (image?.complete && !image.naturalWidth) image.hidden = true;
            }}
            onError={(event) => {
              event.currentTarget.hidden = true;
            }}
          />
        </span>
        <span className="md-bookmark-title">
          {label === href ? host : label}
        </span>
        {title && <span className="md-bookmark-description">{title}</span>}
        <span className="md-bookmark-url">{href}</span>
      </a>
    </p>
  );
}
