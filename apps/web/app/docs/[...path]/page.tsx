import { catalog } from "../catalog";
import { Guide, guideMetadata } from "../Guide";

export const dynamicParams = false;
export function generateStaticParams() {
  return [false, true].flatMap((preview) =>
    catalog(preview)
      .filter((topic) => preview || topic.slug)
      .map(({ slug }) => ({
        path: [preview ? "preview" : "", slug].filter(Boolean),
      })),
  );
}

type Props = { params: Promise<{ path: string[] }> };
async function resolveGuide({ params }: Props) {
  const { path } = await params;
  const preview = path[0] === "preview";
  return { preview, slug: path.slice(preview ? 1 : 0).join("/") };
}
export async function generateMetadata(props: Props) {
  const { slug, preview } = await resolveGuide(props);
  return guideMetadata(slug, preview);
}
export default async function TopicPage(props: Props) {
  return <Guide {...await resolveGuide(props)} />;
}
