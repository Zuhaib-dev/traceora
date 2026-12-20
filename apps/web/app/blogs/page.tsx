import Guides from "./Guides";
import { catalog } from "../docs/catalog";
const entries = [
  ["devtools", "Product"],
  ["state", "React"],
  ["express", "Systems"],
  ["performance", "Engineering"],
  ["playwright", "Engineering"],
  ["reports", "Product"],
];
const topics = catalog(false);
const posts = entries.map(([slug, category], index) => {
  const topic = topics.find((item) => item.slug === slug)!;
  return {
    category,
    title: topic.title,
    excerpt: topic.summary,
    href: "/docs/" + slug,
    number: String(index + 1).padStart(2, "0"),
  };
});

export default function BlogsPage() {
  return <Guides posts={posts} />;
}
