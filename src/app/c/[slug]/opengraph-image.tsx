import { ImageResponse } from 'next/og';
import { SITE_METADATA_LABELS } from '../../../config/labelConst';
import { fetchRoomBySlug } from '../../../lib/roomDb';
import { isValidSlug } from '../../../lib/security';

export const alt = 'Không gian Giáng Sinh 3D dành riêng cho cặp đôi';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';
export const dynamic = 'force-dynamic';

export default async function CoupleRoomOgImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const room = isValidSlug(slug) ? await fetchRoomBySlug(slug) : null;

  const ogLabels = SITE_METADATA_LABELS.coupleRoomOg;
  const sender = room?.sender_name || ogLabels.defaultSender;
  const receiver = room?.receiver_name || ogLabels.defaultReceiver;
  const headline = room?.title || ogLabels.defaultHeadline;

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          background:
            'radial-gradient(circle at 50% 25%, #16325c 0%, #09152d 55%, #040a18 100%)',
          color: '#fff8ea',
          fontFamily: 'sans-serif',
          padding: '48px',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: '26px',
            borderRadius: '28px',
            border: '2px solid rgba(255, 209, 102, 0.35)',
            display: 'flex',
          }}
        />

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '10px 26px',
            borderRadius: '999px',
            background: 'rgba(255, 209, 102, 0.14)',
            border: '1px solid rgba(255, 209, 102, 0.5)',
            color: '#ffd166',
            fontSize: '24px',
            fontWeight: 700,
            letterSpacing: '1px',
            marginBottom: '26px',
          }}
        >
          <span>{ogLabels.badge}</span>
        </div>

        <div
          style={{
            fontSize: '64px',
            fontWeight: 800,
            color: '#ffffff',
            textAlign: 'center',
            lineHeight: 1.15,
            marginBottom: '20px',
            display: 'flex',
          }}
        >
          {`${sender}  ♥  ${receiver}`}
        </div>

        <div
          style={{
            fontSize: '34px',
            color: '#ffe08a',
            textAlign: 'center',
            maxWidth: '900px',
            marginBottom: '34px',
            display: 'flex',
          }}
        >
          {headline}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '14px 32px',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, #d92638, #b5172b)',
            color: '#ffffff',
            fontSize: '26px',
            fontWeight: 700,
          }}
        >
          {ogLabels.cta}
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}

