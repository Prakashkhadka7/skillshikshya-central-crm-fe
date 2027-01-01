import { api } from "@/lib/api";
import { fileNameFrom, saveBlob } from "@/lib/download";
import type { Paginated } from "@/types";
import type {
  ApiRefundCall,
  ApiRefundCase,
  ApiRefundFile,
  ApiRefundPick,
  ApiRefundReport,
  RefundApproveBody,
  RefundCallBody,
  RefundCaseCreateBody,
  RefundCaseEditBody,
  RefundCaseParams,
  RefundFileBody,
  RefundReportParams,
} from "@/types/refunds";

const BASE = "/refund-cases/";

/** Refund cases: open, call, decide (requirement 22). */
export const refundsService = {
  async list(params: RefundCaseParams = {}) {
    const { data } = await api.get<Paginated<ApiRefundCase>>(BASE, { params });
    return data;
  },
  async get(id: number) {
    const { data } = await api.get<ApiRefundCase>(`${BASE}${id}/`);
    return data;
  },
  /** Enrollments to open a case on; fewer than 2 characters returns none. */
  async students(search: string) {
    const { data } = await api.get<{ results: ApiRefundPick[] }>(`${BASE}students/`, { params: { search } });
    return data.results;
  },
  async create(body: RefundCaseCreateBody) {
    const { data } = await api.post<ApiRefundCase>(BASE, body);
    return data;
  },
  async update(id: number, body: RefundCaseEditBody) {
    const { data } = await api.patch<ApiRefundCase>(`${BASE}${id}/`, body);
    return data;
  },
  async remove(id: number) {
    await api.delete(`${BASE}${id}/`);
  },
  async approve(id: number, body: RefundApproveBody) {
    const { data } = await api.post<ApiRefundCase>(`${BASE}${id}/approve/`, body);
    return data;
  },
  async reject(id: number, reason: string) {
    const { data } = await api.post<ApiRefundCase>(`${BASE}${id}/reject/`, { reason });
    return data;
  },
  async calls(id: number) {
    const { data } = await api.get<ApiRefundCall[]>(`${BASE}${id}/calls/`);
    return data;
  },
  async logCall(id: number, body: RefundCallBody) {
    const { data } = await api.post<ApiRefundCall>(`${BASE}${id}/calls/`, body);
    return data;
  },
  async addFile(id: number, body: RefundFileBody) {
    const { data } = await api.post<ApiRefundFile>(`${BASE}${id}/files/`, body);
    return data;
  },
  async removeFile(id: number, fileId: number) {
    await api.delete(`${BASE}${id}/files/${fileId}/`);
  },
  async report(params: RefundReportParams = {}) {
    const { data } = await api.get<ApiRefundReport>(`${BASE}report/`, { params });
    return data;
  },
  /** The list's filters (not its page) as a CSV. */
  async exportCsv(params: RefundCaseParams = {}) {
    const query: Record<string, unknown> = { ...params };
    delete query.page;
    delete query.page_size;
    const res = await api.get<Blob>(`${BASE}export/`, { params: query, responseType: "blob" });
    saveBlob(res.data, fileNameFrom(res.headers["content-disposition"], "refund-cases.csv"));
  },
};
