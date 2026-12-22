import { parseFilters } from "@/lib/analytics/queries";
import { Nav, type SearchParams } from "../ui";
import { LinkBuilder } from "./LinkBuilder";

export default async function LinksPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <Nav current="/admin/links" filters={parseFilters(await searchParams)} show={[]} />
      <LinkBuilder />
    </>
  );
}
