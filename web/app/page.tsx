'use client';

import { useEffect, useState, useCallback } from 'react';
import { Task, TaskFormData, TaskPriority, TaskStatus } from '../types/task';
import { createTask, deleteTask, getTasks, updateTask, updateTaskStatus } from '../lib/api';
import TaskModal from '../components/TaskModal';

export default function TaskManagementPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Filters (Gồm cả điểm cộng: search và priority)
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [priorityFilter, setPriorityFilter] = useState<string>('');
  const [search, setSearch] = useState<string>('');

  // UI States (Loading & Error theo yêu cầu đề bài)
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  // Fetch tasks from API
  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getTasks({
        page,
        limit: 10,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        search: search.trim() || undefined,
      });
      setTasks(res.data);
      setTotalPages(res.meta.totalPages);
      setTotal(res.meta.total);
    } catch (err: any) {
      setError(err.message || 'Không thể tải danh sách task.');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, priorityFilter, search]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  // Đổi trạng thái kế tiếp (Quy tắc 1 chiều: TODO -> IN_PROGRESS -> DONE)
  const handleNextStatus = async (task: Task) => {
    let nextStatus: TaskStatus | null = null;
    if (task.status === 'TODO') nextStatus = 'IN_PROGRESS';
    else if (task.status === 'IN_PROGRESS') nextStatus = 'DONE';

    if (!nextStatus) return;

    try {
      await updateTaskStatus(task.id, nextStatus);
      loadTasks();
    } catch (err: any) {
      setError(err.message || 'Chuyển trạng thái thất bại.');
    }
  };

  // Xóa task
  const handleDelete = async (id: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa task này không?')) return;
    try {
      await deleteTask(id);
      loadTasks();
    } catch (err: any) {
      setError(err.message || 'Xóa task thất bại.');
    }
  };

  // Tạo hoặc cập nhật task
  const handleSaveTask = async (data: TaskFormData) => {
    try {
      if (editingTask) {
        await updateTask(editingTask.id, data);
      } else {
        await createTask(data);
      }
      loadTasks();
    } catch (err: any) {
      setError(err.message || 'Lưu task thất bại.');
      throw err;
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 p-6 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="mx-auto max-w-5xl">
        {/* Header */}
        <div className="flex flex-col items-start justify-between gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-center dark:border-zinc-800">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Quản Lý Công Việc (Task Management)</h1>
            <p className="mt-1 text-sm text-zinc-500">Hệ thống theo dõi và phân công công việc nội bộ</p>
          </div>
          <button
            onClick={() => {
              setEditingTask(null);
              setIsModalOpen(true);
            }}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            + Tạo Task Mới
          </button>
        </div>

        {/* Thông báo lỗi (Hỗ trợ bắt cả lỗi 500) */}
        {error && (
          <div className="mt-4 flex items-center justify-between rounded-lg bg-red-50 p-4 text-sm text-red-800 border border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900">
            <span>⚠️ {error}</span>
            <button onClick={() => setError(null)} className="font-semibold text-red-600 hover:underline">
              Đóng
            </button>
          </div>
        )}

        {/* Bộ lọc & Tìm kiếm */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            placeholder="🔍 Tìm kiếm theo tiêu đề..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900"
          />

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="TODO">TODO</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="DONE">DONE</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <option value="">Tất cả mức ưu tiên</option>
            <option value="LOW">LOW</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="HIGH">HIGH</option>
          </select>

          <div className="flex items-center justify-end text-sm text-zinc-500">
            Tổng cộng: <strong className="ml-1 text-zinc-800 dark:text-zinc-200">{total}</strong> tasks
          </div>
        </div>

        {/* Bảng danh sách Tasks */}
        <div className="mt-4 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
          {loading ? (
            <div className="p-12 text-center text-sm text-zinc-500">
              <span className="inline-block animate-spin mr-2">⏳</span> Đang tải dữ liệu...
            </div>
          ) : tasks.length === 0 ? (
            <div className="p-12 text-center text-sm text-zinc-500">
              Chưa có công việc nào phù hợp với bộ lọc.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-zinc-50 text-xs font-semibold text-zinc-600 border-b border-zinc-200 dark:bg-zinc-800/50 dark:text-zinc-400 dark:border-zinc-800">
                  <tr>
                    <th className="py-3 px-4">Tiêu đề</th>
                    <th className="py-3 px-4">Mức ưu tiên</th>
                    <th className="py-3 px-4">Trạng thái</th>
                    <th className="py-3 px-4">Ngày tạo</th>
                    <th className="py-3 px-4 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {tasks.map((task) => (
                    <tr key={task.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-800/20">
                      <td className="py-3 px-4">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">{task.title}</div>
                        {task.description && (
                          <div className="text-xs text-zinc-500 line-clamp-1">{task.description}</div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${task.priority === 'HIGH'
                              ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                              : task.priority === 'MEDIUM'
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            }`}
                        >
                          {task.priority}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${task.status === 'DONE'
                              ? 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300'
                              : task.status === 'IN_PROGRESS'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                                : 'bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300'
                            }`}
                        >
                          {task.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-500">
                        {new Date(task.createdAt).toLocaleDateString('vi-VN')}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        {/* Nút chuyển trạng thái kế tiếp: ẩn hoặc vô hiệu khi đã DONE */}
                        {task.status !== 'DONE' && (
                          <button
                            onClick={() => handleNextStatus(task)}
                            className="rounded bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950 dark:text-indigo-300"
                          >
                            {task.status === 'TODO' ? 'Bắt đầu →' : 'Hoàn thành ✓'}
                          </button>
                        )}

                        <button
                          onClick={() => {
                            setEditingTask(task);
                            setIsModalOpen(true);
                          }}
                          className="rounded px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        >
                          Sửa
                        </button>

                        <button
                          onClick={() => handleDelete(task.id)}
                          className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                        >
                          Xóa
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Phân trang */}
          <div className="flex items-center justify-between border-t border-zinc-200 px-4 py-3 dark:border-zinc-800">
            <span className="text-xs text-zinc-500">
              Trang <strong>{page}</strong> / <strong>{totalPages || 1}</strong>
            </span>
            <div className="space-x-2">
              <button
                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                disabled={page <= 1}
                className="rounded border border-zinc-300 px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300"
              >
                ← Trước
              </button>
              <button
                onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                disabled={page >= totalPages}
                className="rounded border border-zinc-300 px-3 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300"
              >
                Sau →
              </button>
            </div>
          </div>
        </div>

        {/* Modal Form */}
        <TaskModal
          isOpen={isModalOpen}
          onClose={() => {
            setIsModalOpen(false);
            setEditingTask(null);
          }}
          onSubmit={handleSaveTask}
          initialTask={editingTask}
        />
      </div>
    </div>
  );
}