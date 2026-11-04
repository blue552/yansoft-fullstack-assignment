import { Task, TaskFormData, TasksResponse, TaskStatus } from '../types/task';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

async function handleResponse<T>(res: Response): Promise<T> {
    if (!res.ok) {
        let errorMessage = `Lỗi hệ thống (${res.status})`;
        try {
            const errorData = await res.json();
            errorMessage = errorData.message || errorMessage;
        } catch {
            // Body không phải JSON (ví dụ lỗi 500 thô của web server)
        }
        throw new Error(errorMessage);
    }
    if (res.status === 204) {
        return {} as T;
    }
    return res.json();
}

export async function getTasks(params: {
    page?: number;
    limit?: number;
    status?: string;
    priority?: string;
    search?: string;
}): Promise<TasksResponse> {
    const query = new URLSearchParams();
    if (params.page) query.append('page', params.page.toString());
    if (params.limit) query.append('limit', params.limit.toString());
    if (params.status) query.append('status', params.status);
    if (params.priority) query.append('priority', params.priority);
    if (params.search) query.append('search', params.search);

    const res = await fetch(`${API_BASE}/tasks?${query.toString()}`, {
        cache: 'no-store',
    });
    return handleResponse<TasksResponse>(res);
}

export async function createTask(data: TaskFormData): Promise<Task> {
    const res = await fetch(`${API_BASE}/tasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    return handleResponse<Task>(res);
}

export async function updateTask(id: string, data: TaskFormData): Promise<Task> {
    const res = await fetch(`${API_BASE}/tasks/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    return handleResponse<Task>(res);
}

export async function updateTaskStatus(id: string, status: TaskStatus): Promise<Task> {
    const res = await fetch(`${API_BASE}/tasks/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
    });
    return handleResponse<Task>(res);
}

export async function deleteTask(id: string): Promise<void> {
    const res = await fetch(`${API_BASE}/tasks/${id}`, {
        method: 'DELETE',
    });
    return handleResponse<void>(res);
}