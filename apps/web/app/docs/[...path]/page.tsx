import { archiveVersion } from "../releases";
import { catalog } from "../catalog";
import { Guide, guideMetadata } from "../Guide";

export const dynamicParams = false;
export function generateStaticParams() {
  return [false, true].flatMap((archived) =>
    catalog(archived)
      .filter((topic) => archived || topic.slug)
      .map(({ slug }) => ({
        path: [archived ? archiveVersion : "", slug].filter(Boolean),
      })),
  );
}

type Props = { params: Promise<{ path: string[] }> };
async function resolveGuide({ params }: Props) {
  const { path } = await params;
  const archived = path[0] === archiveVersion;
  return { archived, slug: path.slice(archived ? 1 : 0).join("/") };
}
export async function generateMetadata(props: Props) {
  const { slug, archived } = await resolveGuide(props);
  return guideMetadata(slug, archived);
}
export default async function TopicPage(props: Props) {
  return <Guide {...await resolveGuide(props)} />;
}
