import { catalog } from "../../docs/catalog";
import { url } from "../../docs/releases";

export const dynamic = "force-static";
export const dynamicParams = false;
export function generateStaticParams() {
  return [{ edition: "stable" }, { edition: "preview" }];
}
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ edition: string }> },
) {
  const preview = (await params).edition === "preview";
  return Response.json(
    catalog(preview).flatMap((topic) => {
      const href = url(topic.slug, preview);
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
