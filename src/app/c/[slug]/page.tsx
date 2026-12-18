import type { Metadata } from 'next';
import NoelExperience from '../../../components/NoelExperience';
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
      title: 'Không gian Giáng Sinh Đôi — Noel 3D',
      robots: baseRobots,
    };
  }

  const room = await fetchRoomBySlug(slug);
  if (!room) {
    return {
      title: 'Lời Chúc Giáng Sinh Riêng — Noel 3D',
      description: 'Mở cây thông Noel 3D và khám phá ngôi sao điều ước dành riêng cho bạn.',
      robots: baseRobots,
    };
  }

  const pairLabel = `${room.sender_name} & ${room.receiver_name}`;
  const title = room.title
    ? `${room.title} — ${pairLabel}`
    : `🎄 Noel của ${pairLabel}`;
  const description = `${room.sender_name} vừa gửi cho ${room.receiver_name} một không gian cây thông Noel 3D kèm ngôi sao điều ước bí mật.`;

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

