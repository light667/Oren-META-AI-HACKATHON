import { notFound } from "next/navigation";
import { PublicChat } from "@/components/public-chat";
import { getPublicBusiness, isValidSlug } from "@/lib/public-business";

export const instant = false;

export default async function PublicBusinessPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!isValidSlug(slug)) notFound();
  const business = await getPublicBusiness(slug);
  if (!business) notFound();

  return (
    <PublicChat
      slug={business.slug}
      businessName={business.name}
      whatsappDigits={business.whatsappDigits}
      menuItems={business.menuItems}
      isOpen={business.isOpen}
      todayHours={business.todayHours}
      openingHours={business.openingHours}
      timezone={business.timezone}
    />
  );
}
