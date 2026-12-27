import { Guide, guideMetadata } from "./Guide";

export const metadata = guideMetadata("", false);
export default function DocsPage() {
  return <Guide slug="" archived={false} />;
}
