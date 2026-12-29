import { editions, prefix } from "../releases";
import { catalog } from "../catalog";
import { Guide, guideMetadata } from "../Guide";
export const dynamicParams = false;
export function generateStaticParams() {
  return editions.flatMap((edition) =>
    catalog(edition)
      .filter((t) => prefix[edition] || t.slug)
      .map((t) => ({ path: [prefix[edition], t.slug].filter(Boolean) })),
  );
}
type Props = { params: Promise<{ path: string[] }> };
async function resolveGuide({ params }: Props) {
  const { path } = await params;
  const edition = editions.find((e) => prefix[e] === path[0]) ?? "stable";
  return { edition, slug: path.slice(prefix[edition] ? 1 : 0).join("/") };
}
export async function generateMetadata(props: Props) {
  const { slug, edition } = await resolveGuide(props);
  return guideMetadata(slug, edition);
}
export default async function TopicPage(props: Props) {
  return <Guide {...await resolveGuide(props)} />;
}
