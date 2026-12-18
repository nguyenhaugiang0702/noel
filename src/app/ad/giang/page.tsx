import type { Metadata } from 'next';
import NoelExperience from '../../../components/NoelExperience';
import { createAdminToken } from '../../../lib/security';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Admin — Quản lý Noel 3D',
  robots: { index: false, follow: false },
};

export default function AdminGiangPage() {
  const adminToken = createAdminToken();
  return <NoelExperience adminToken={adminToken} />;
}

