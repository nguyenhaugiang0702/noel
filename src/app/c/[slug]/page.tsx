import type { Metadata } from 'next';
import NoelExperience from '../../../components/NoelExperience';
import { SITE_METADATA_LABELS } from '../../../config/labelConst';
import { fetchRoomBySlug } from '../../../lib/roomDb';
import { isValidSlug } from '../../../lib/security';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;

  const baseRobots = { index: false, follow: false };
  if (!isValidSlug(slug)) {
    return {
      title: SITE_METADATA_LABELS.coupleRoomInvalid.title,
      robots: baseRobots,
    };
  }

  const room = await fetchRoomBySlug(slug);
  if (!room) {
    return {
      title: SITE_METADATA_LABELS.coupleRoomNotFound.title,
      description: SITE_METADATA_LABELS.coupleRoomNotFound.description,
      robots: baseRobots,
    };
  }

  const pairLabel = `${room.sender_name} & ${room.receiver_name}`;
  const title = room.title
    ? `${room.title} — ${pairLabel}`
    : SITE_METADATA_LABELS.coupleRoomFallbackTitle(pairLabel);
  const description = SITE_METADATA_LABELS.coupleRoomDescription(
    room.sender_name,
    room.receiver_name
  );

  return {
    title,
    description,
    robots: baseRobots,
    openGraph: {
      title,
      description,
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function CoupleRoomPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <NoelExperience roomSlug={slug} />;
}

