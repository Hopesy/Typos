import { getMomentsEntries } from '@/lib/content';
import { MomentsGrid } from '@/components/moments-grid';

export const dynamic = 'force-dynamic';

export default async function MomentsPage() {
  return <MomentsGrid moments={await getMomentsEntries()} />;
}
