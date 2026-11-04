'use client';

import { useState, useEffect } from 'react';
import { Task, TaskFormData, TaskPriority } from '../types/task';

interface TaskModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (data: TaskFormData) => Promise<void>;
    initialTask?: Task | null;
}

export default function TaskModal({ isOpen, onClose, onSubmit, initialTask }: TaskModalProps) {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
    const [titleError, setTitleError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (initialTask) {
            setTitle(initialTask.title);
            setDescription(initialTask.description || '');
            setPriority(initialTask.priority);
        } else {
            setTitle('');
            setDescription('');
            setPriority('MEDIUM');
        }
        setTitleError('');
    }, [initialTask, isOpen]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmedTitle = title.trim();

        // Validate client-side
        if (!trimmedTitle) {
            setTitleError('Tiêu đề không được để trống.');
            return;
        }
        if (trimmedTitle.length > 100) {
            setTitleError('Tiêu đề không được vượt quá 100 ký tự.');
            return;
        }

        setTitleError('');
        setSubmitting(true);
        try {
            await onSubmit({
                title: trimmedTitle,
                description: description.trim() || undefined,
                priority,
            });
            onClose();
        } catch {
            // Lỗi sẽ được xử lý tại component cha
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl dark:bg-zinc-900">
                <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                    {initialTask ? 'Chỉnh sửa Task' : 'Tạo Task mới'}
                </h2>

                <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                            Tiêu đề <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => {
                                setTitle(e.target.value);
                                if (titleError) setTitleError('');
                            }}
                            placeholder="Nhập tiêu đề công việc..."
                            maxLength={105}
                            className={`mt-1 w-full rounded-lg border px-3 py-2 text-sm outline-none transition ${titleError
                                    ? 'border-red-500 focus:ring-2 focus:ring-red-400'
                                    : 'border-zinc-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-zinc-700 dark:bg-zinc-800'
                                }`}
                        />
                        {titleError && <p className="mt-1 text-xs text-red-500">{titleError}</p>}
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                            Mô tả
                        </label>
                        <textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Chi tiết công việc (không bắt buộc)..."
                            rows={3}
                            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-zinc-700 dark:bg-zinc-800"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300">
                            Mức độ ưu tiên
                        </label>
                        <select
                            value={priority}
                            onChange={(e) => setPriority(e.target.value as TaskPriority)}
                            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-zinc-700 dark:bg-zinc-800"
                        >
                            <option value="LOW">LOW (Thấp)</option>
                            <option value="MEDIUM">MEDIUM (Bình thường)</option>
                            <option value="HIGH">HIGH (Khẩn cấp)</option>
                        </select>
                    </div>

                    <div className="mt-6 flex justify-end gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                            Hủy
                        </button>
                        <button
                            type="submit"
                            disabled={submitting}
                            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                            {submitting ? 'Đang lưu...' : initialTask ? 'Cập nhật' : 'Tạo mới'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}