'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { landlordApi, type BoardingHouseInput } from '@/lib/api/properties';
import { BoardingHouseForm } from './BoardingHouseForm';
import { PageHeader } from './LandlordShell';

export function CreateHouseView() {
  const router = useRouter();

  const handleSubmit = async (input: BoardingHouseInput): Promise<void> => {
    const house = await landlordApi.createHouse(input);
    // Next step: add rooms (a default price list for electricity, water, wifi, garbage was created).
    router.replace(`/chu-tro/day-tro/${house.id}`);
  };

  return (
    <>
      <PageHeader
        back={
          <Link href="/chu-tro/day-tro" className="mb-3 inline-flex items-center gap-1.5 text-sm text-ink-soft hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden />
            Dãy trọ & phòng
          </Link>
        }
        title="Thêm dãy trọ"
        description="Sau khi lưu, bạn thêm phòng và chỉnh bảng giá điện nước rồi đăng tin."
      />
      <div className="px-5 py-8 sm:px-8">
        <BoardingHouseForm submitLabel="Lưu và thêm phòng" onSubmit={handleSubmit} />
      </div>
    </>
  );
}
