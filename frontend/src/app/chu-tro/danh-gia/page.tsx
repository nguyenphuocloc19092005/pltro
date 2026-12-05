import type { Metadata } from 'next';
import { LandlordShell } from '@/components/landlord/LandlordShell';
import { ReviewList } from '@/components/landlord/reviews/ReviewList';

export const metadata: Metadata = { title: 'Đánh giá - PLtro' };

export default function LandlordReviewsPage() {
  return (
    <LandlordShell activeHref="/chu-tro/danh-gia">
      <ReviewList />
    </LandlordShell>
  );
}
