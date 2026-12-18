import type { Metadata } from 'next';
import NoelExperience from '../../../components/NoelExperience';
import { SITE_METADATA_LABELS } from '../../../config/labelConst';
import { createAdminToken } from '../../../lib/security';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: SITE_METADATA_LABELS.admin.title,
  robots: { index: false, follow: false },
};

export default function AdminGiangPage() {
  const adminToken = createAdminToken();
  return <NoelExperience adminToken={adminToken} />;
}

