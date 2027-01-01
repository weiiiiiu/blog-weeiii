import { Folder } from "lucide-react";
import { Link } from "react-router";

type PostType = {
  slug: string;
  date: string;
  title?: string;
  categories?: string | null;
  description?: string | null;
};

type Props = {
  post: PostType;
  dateLabel: string;
};

export default function ArticleItem({ post, dateLabel }: Props) {
  return (
    <Link
      to={`/posts/${post.slug}`}
      className="article-card group relative block pb-10 pl-6 @2xl:pl-9"
    >
      <span className="bg-accent-hover ring-bg group-hover:bg-accent absolute top-3 left-[-0.5px] size-2.5 -translate-1/2 rounded-full ring-4" />
      <div className="text-text-gray mb-1.5 flex items-center text-sm leading-6">
        <time dateTime={post.date.replace(" ", "T")}>{dateLabel}</time>
        {post.categories && (
          <>
            <Folder size="1em" className="mr-1 ml-2" />
            {post.categories}
          </>
        )}
      </div>
      <div className="post-container">
        <span className="title text-xl font-medium">{post.title}</span>
        {post.description && (
          <div className="text-text-secondary mt-2 text-sm leading-relaxed">
            {post.description}
          </div>
        )}
      </div>
    </Link>
  );
}
