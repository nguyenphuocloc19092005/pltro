'use client';

import { BadgeCheck, Lock, Search, Unlock } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '@/components/landlord/LandlordShell';
import { Modal } from '@/components/ui/Modal';
import { adminApi, type AdminUser, type AdminUserPage } from '@/lib/api/admin';
import { ApiError, type UserRole } from '@/lib/api/client';
import { useAuth } from '@/lib/auth/AuthProvider';
import { formatDateVi } from '@/lib/date-vn';

const ROLE_LABEL: Record<UserRole, string> = { TENANT: 'Người thuê', LANDLORD: 'Chủ trọ', ADMIN: 'Quản trị' };
const SIGN_IN_LABEL: Record<AdminUser['signInMethod'], string> = { password: 'Mật khẩu', google: 'Google', both: 'Mật khẩu, Google' };

const ROLE_FILTERS: Array<{ id: UserRole | 'ALL'; label: string }> = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'TENANT', label: 'Người thuê' },
  { id: 'LANDLORD', label: 'Chủ trọ' },
  { id: 'ADMIN', label: 'Quản trị' },
];

function activityLabel(user: AdminUser): string {
  if (user.role === 'LANDLORD') return `${user.activityCount} dãy trọ`;
  if (user.role === 'TENANT') return user.activityCount > 0 ? `${user.activityCount} hợp đồng đang thuê` : 'Chưa thuê phòng';
  return '';
}

export function UserManagement() {
  const { user: me } = useAuth();
  const [role, setRole] = useState<UserRole | 'ALL'>('ALL');
  const [status, setStatus] = useState<'all' | 'active' | 'locked'>('all');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AdminUserPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [locking, setLocking] = useState<AdminUser | null>(null);

  const load = useCallback(() => {
    setError(null);
    adminApi
      .users({
        role: role === 'ALL' ? undefined : role,
        status: status === 'all' ? undefined : status,
        q: keyword.trim(),
        page,
      })
      .then(setData)
      .catch((caught: unknown) => setError(caught instanceof ApiError ? caught.message : 'Không tải được người dùng'));
  }, [role, status, keyword, page]);

  useEffect(() => {
    const timer = setTimeout(load, 300);
    return () => clearTimeout(timer);
  }, [load]);

  const replace = (updated: AdminUser): void => {
    setData((current) =>
      current === null ? current : { ...current, items: current.items.map((item) => (item.id === updated.id ? updated : item)) },
    );
  };

  const run = async (target: AdminUser, action: () => Promise<AdminUser>, message: string): Promise<void> => {
    setBusyId(target.id);
    setNotice(null);
    try {
      replace(await action());
      setNotice(message);
    } catch (caught) {
      setNotice(caught instanceof ApiError ? caught.message : 'Thao tác không thành công');
    } finally {
      setBusyId(null);
    }
  };

  const totalPages = data !== null ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const resetPage = (): void => setPage(1);

  return (
    <>
      <PageHeader
        title="Người dùng"
        description={data !== null ? `${data.total.toLocaleString('vi-VN')} tài khoản phù hợp bộ lọc.` : 'Tài khoản người thuê, chủ trọ và quản trị.'}
      />
      <div className="px-5 py-6 sm:px-8">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div role="tablist" aria-label="Vai trò" className="flex flex-wrap gap-1 rounded-full bg-surface p-1">
            {ROLE_FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={role === item.id}
                onClick={() => {
                  setRole(item.id);
                  resetPage();
                }}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  role === item.id ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value as 'all' | 'active' | 'locked');
              resetPage();
            }}
            aria-label="Trạng thái tài khoản"
            className="h-10 rounded-full border border-line bg-white px-4 text-sm outline-none hover:border-ink-faint focus:border-ink"
          >
            <option value="all">Mọi trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="locked">Đã khóa</option>
          </select>
          <label className="relative flex min-w-64 flex-1 items-center sm:max-w-sm">
            <span className="sr-only">Tìm người dùng</span>
            <Search className="pointer-events-none absolute left-3.5 size-4 text-ink-faint" aria-hidden />
            <input
              type="search"
              value={keyword}
              onChange={(event) => {
                setKeyword(event.target.value);
                resetPage();
              }}
              placeholder="Email, họ tên, số điện thoại"
              className="h-10 w-full rounded-full border border-line pl-10 pr-4 text-sm outline-none placeholder:text-ink-faint hover:border-ink-faint focus:border-ink"
            />
          </label>
        </div>

        {notice !== null && <p className="mb-4 rounded-lg bg-brand-soft px-4 py-3 text-sm text-brand">{notice}</p>}
        {error !== null && <p className="mb-4 rounded-lg bg-danger-soft px-4 py-3 text-sm text-danger">{error}</p>}
        {data === null && error === null && <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-surface" />}

        {data !== null && data.items.length === 0 && (
          <p className="rounded-[var(--radius-card)] border border-dashed border-line p-6 text-sm text-ink-soft">
            Không có người dùng nào phù hợp.
          </p>
        )}

        {data !== null && data.items.length > 0 && (
          <>
            <div className="overflow-x-auto rounded-[var(--radius-card)] border border-line">
              <table className="w-full min-w-[920px] text-sm">
                <thead className="bg-surface text-left text-ink-soft">
                  <tr>
                    <th className="px-4 py-3 font-medium">Người dùng</th>
                    <th className="px-4 py-3 font-medium">Vai trò</th>
                    <th className="px-4 py-3 font-medium">Hoạt động</th>
                    <th className="px-4 py-3 font-medium">Đăng nhập bằng</th>
                    <th className="px-4 py-3 font-medium">Ngày tạo</th>
                    <th className="px-4 py-3 font-medium">Lần cuối</th>
                    <th className="px-4 py-3">
                      <span className="sr-only">Thao tác</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {data.items.map((account) => {
                    const editable = account.role !== 'ADMIN' && account.id !== me?.id;
                    return (
                      <tr key={account.id} className={account.isActive ? '' : 'bg-surface/60 text-ink-soft'}>
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-1.5 font-medium text-ink">
                            {account.fullName}
                            {account.landlordVerified && <BadgeCheck className="size-4 text-brand" aria-label="Chủ trọ đã xác minh" />}
                            {!account.isActive && (
                              <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger">Đã khóa</span>
                            )}
                          </span>
                          <span className="block text-xs text-ink-soft">
                            {account.email}
                            {account.phone !== null ? `, ${account.phone}` : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3">{ROLE_LABEL[account.role]}</td>
                        <td className="px-4 py-3">{activityLabel(account)}</td>
                        <td className="px-4 py-3">{SIGN_IN_LABEL[account.signInMethod]}</td>
                        <td className="tabular px-4 py-3">{formatDateVi(account.createdAt.slice(0, 10))}</td>
                        <td className="tabular px-4 py-3">
                          {account.lastLoginAt !== null ? formatDateVi(account.lastLoginAt.slice(0, 10)) : 'Chưa đăng nhập'}
                        </td>
                        <td className="px-2 py-2">
                          {editable && (
                            <div className="flex items-center justify-end gap-1">
                              {account.role === 'LANDLORD' && (
                                <button
                                  type="button"
                                  disabled={busyId === account.id}
                                  onClick={() =>
                                    void run(
                                      account,
                                      () => adminApi.setVerified(account.id, !account.landlordVerified),
                                      account.landlordVerified
                                        ? `Đã bỏ xác minh ${account.fullName}.`
                                        : `Đã xác minh chủ trọ ${account.fullName}.`,
                                    )
                                  }
                                  className="rounded-full px-3 py-1.5 text-xs font-medium hover:bg-surface disabled:opacity-50"
                                >
                                  {account.landlordVerified ? 'Bỏ xác minh' : 'Xác minh'}
                                </button>
                              )}
                              {account.isActive ? (
                                <button
                                  type="button"
                                  disabled={busyId === account.id}
                                  onClick={() => setLocking(account)}
                                  className="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft disabled:opacity-50"
                                >
                                  <Lock className="size-3.5" aria-hidden />
                                  Khóa
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyId === account.id}
                                  onClick={() =>
                                    void run(account, () => adminApi.setLocked(account.id, false), `Đã mở khóa ${account.fullName}.`)
                                  }
                                  className="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium text-brand hover:bg-brand-soft disabled:opacity-50"
                                >
                                  <Unlock className="size-3.5" aria-hidden />
                                  Mở khóa
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <nav className="mt-4 flex items-center justify-end gap-3 text-sm" aria-label="Phân trang">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                  className="rounded-full border border-line px-4 py-1.5 hover:border-ink disabled:opacity-40"
                >
                  Trước
                </button>
                <span className="tabular text-ink-soft">
                  Trang {page}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((current) => current + 1)}
                  className="rounded-full border border-line px-4 py-1.5 hover:border-ink disabled:opacity-40"
                >
                  Sau
                </button>
              </nav>
            )}
          </>
        )}
      </div>

      <Modal open={locking !== null} title="Khóa tài khoản" onClose={() => setLocking(null)}>
        {locking !== null && (
          <div className="space-y-4">
            <p className="text-sm">
              Khóa <span className="font-semibold">{locking.fullName}</span> ({locking.email})?
            </p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink-soft">
              <li>Người dùng bị đăng xuất khỏi mọi thiết bị và không đăng nhập lại được.</li>
              <li>Dữ liệu (dãy trọ, hợp đồng, hóa đơn) được giữ nguyên, có thể mở khóa bất cứ lúc nào.</li>
              {locking.role === 'LANDLORD' && <li>Tin đăng vẫn hiển thị. Gỡ tin riêng ở mục Duyệt tin đăng nếu cần.</li>}
            </ul>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLocking(null)}
                className="h-11 rounded-full border border-line text-sm font-semibold hover:border-ink"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = locking;
                  setLocking(null);
                  void run(target, () => adminApi.setLocked(target.id, true), `Đã khóa ${target.fullName}.`);
                }}
                className="h-11 rounded-full bg-danger text-sm font-semibold text-white hover:opacity-90"
              >
                Khóa tài khoản
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
