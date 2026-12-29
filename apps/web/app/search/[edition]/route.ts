import { catalog } from "../../docs/catalog";
import { url, editions } from "../../docs/releases";

export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return editions.map((edition) => ({ edition }));
}
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ edition: string }> },
) {
  const { edition: name } = await params;
  const edition = editions.find((e) => e === name);
  if (!edition) return new Response(null, { status: 404 });
  return Response.json(
    catalog(edition).flatMap((topic) => {
      const href = url(topic.slug, edition);
      return [
        {
          href,
          title: topic.title,
          text: [
            topic.summary,
            topic.group === "Packages" ? "@traceora/" + topic.slug : "",
          ].join(" "),
        },
        ...topic.sections.map((section) => ({
          href: href + "#" + section.id,
          title: topic.title + " / " + section.title,
          text: [
            section.text,
            section.note,
            section.code,
            section.rows?.flat().join(" "),
          ].join(" "),
        })),
      ];
    }),
  );
}
