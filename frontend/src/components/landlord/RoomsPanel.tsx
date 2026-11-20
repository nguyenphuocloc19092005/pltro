'use client';

import { DoorClosed, FilePlus2, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { ApiError } from '@/lib/api/client';
import { landlordApi, type Room, type RoomInput } from '@/lib/api/properties';
import { formatVnd } from '@/lib/format';
import { RoomForm } from './RoomForm';
import { RoomStatusBadge } from './StatusBadge';

interface RoomsPanelProps {
  houseId: number;
  rooms: Room[];
  onChanged: (rooms: Room[]) => void;
}

type Editing = { mode: 'create' } | { mode: 'edit'; room: Room } | null;

function sortRooms(rooms: Room[]): Room[] {
  return [...rooms].sort((a, b) => a.floor - b.floor || a.code.localeCompare(b.code, 'vi', { numeric: true }));
}

export function RoomsPanel({ houseId, rooms, onChanged }: RoomsPanelProps) {
  const [editing, setEditing] = useState<Editing>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (input: RoomInput): Promise<void> => {
    if (editing?.mode === 'edit') {
      const updated = await landlordApi.updateRoom(editing.room.id, input);
      onChanged(sortRooms(rooms.map((room) => (room.id === updated.id ? updated : room))));
    } else {
      const created = await landlordApi.createRoom(houseId, input);
      onChanged(sortRooms([...rooms, created]));
    }
    setEditing(null);
  };

  const handleDelete = async (room: Room): Promise<void> => {
    if (!window.confirm(`Xóa phòng ${room.code}? Thao tác này không hoàn tác được.`)) {
      return;
    }
    setError(null);
    try {
      await landlordApi.deleteRoom(room.id);
      onChanged(rooms.filter((item) => item.id !== room.id));
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Xóa phòng không thành công');
    }
  };

  return (
    <section>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-ink-soft">
          {rooms.length} phòng, {rooms.filter((room) => room.status === 'AVAILABLE').length} còn trống
        </p>
        <button
          type="button"
          onClick={() => setEditing({ mode: 'create' })}
          className="flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-hover"
        >
          <Plus className="size-4" aria-hidden />
          Thêm phòng
        </button>
      </div>

      {error !== null && <p className="mb-4 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}

      {rooms.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-dashed border-line p-8">
          <DoorClosed className="size-6 text-ink-faint" aria-hidden />
          <p className="font-medium">Chưa có phòng nào</p>
          <p className="text-sm text-ink-soft">Thêm phòng với giá thuê, diện tích và tiện ích để đăng tin cho thuê.</p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line">
          <table className="w-full min-w-[880px] text-sm">
            <thead className="bg-surface text-left text-ink-soft">
              <tr>
                <th className="px-4 py-3 font-medium">Phòng</th>
                <th className="px-4 py-3 font-medium">Tầng</th>
                <th className="px-4 py-3 text-right font-medium">Diện tích</th>
                <th className="px-4 py-3 text-right font-medium">Giá thuê</th>
                <th className="px-4 py-3 text-right font-medium">Tiền cọc</th>
                <th className="px-4 py-3 text-right font-medium">Tối đa</th>
                <th className="px-4 py-3 font-medium">Trạng thái</th>
                <th className="px-4 py-3">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rooms.map((room) => (
                <tr key={room.id} className="hover:bg-surface/60">
                  <td className="px-4 py-3 font-semibold">{room.code}</td>
                  <td className="tabular px-4 py-3">{room.floor}</td>
                  <td className="tabular px-4 py-3 text-right">{room.areaM2} m²</td>
                  <td className="tabular px-4 py-3 text-right font-medium">{formatVnd(room.basePrice)}</td>
                  <td className="tabular px-4 py-3 text-right text-ink-soft">{formatVnd(room.defaultDeposit)}</td>
                  <td className="tabular px-4 py-3 text-right">{room.maxOccupants} người</td>
                  <td className="px-4 py-3">
                    <RoomStatusBadge status={room.status} />
                  </td>
                  <td className="px-2 py-2">
                    <div className="flex items-center justify-end gap-1">
                      {(room.status === 'AVAILABLE' || room.status === 'DEPOSITED') && (
                        <Link
                          href={`/chu-tro/hop-dong/moi?houseId=${houseId}&roomId=${room.id}`}
                          className="mr-1 flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-brand hover:bg-white"
                        >
                          <FilePlus2 className="size-4" aria-hidden />
                          Tạo hợp đồng
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditing({ mode: 'edit', room })}
                        className="rounded-md p-2 text-ink-soft hover:bg-white hover:text-ink"
                        aria-label={`Sửa phòng ${room.code}`}
                      >
                        <Pencil className="size-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(room)}
                        className="rounded-md p-2 text-ink-soft hover:bg-white hover:text-danger"
                        aria-label={`Xóa phòng ${room.code}`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={editing !== null}
        title={editing?.mode === 'edit' ? `Sửa phòng ${editing.room.code}` : 'Thêm phòng'}
        onClose={() => setEditing(null)}
        size="lg"
      >
        {editing !== null && (
          <RoomForm
            key={editing.mode === 'edit' ? editing.room.id : 'new'}
            initial={editing.mode === 'edit' ? editing.room : undefined}
            onSubmit={handleSubmit}
            onCancel={() => setEditing(null)}
          />
        )}
      </Modal>
    </section>
  );
}
