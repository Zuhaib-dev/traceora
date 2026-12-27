import { catalog } from "../../docs/catalog";
import { url } from "../../docs/releases";

export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return [{ edition: "stable" }, { edition: "archived" }];
}
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ edition: string }> },
) {
  const archived = (await params).edition === "archived";
  return Response.json(
    catalog(archived).flatMap((topic) => {
      const href = url(topic.slug, archived);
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
