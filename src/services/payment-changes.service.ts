import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  ApiPaymentChange,
  ApiPaymentEditBody,
  ApiPaymentEditResult,
  PaymentChangeListParams,
} from "@/types/leads-api";

const BASE = "/payment-changes/";

/** Editing a payment: at once (Payment: Edit) or asked for and approved (requirement 20). */
export const paymentChangesService = {
  /** 200: applied now. 202: waiting for approval. Send only the fields that change. */
  async edit(leadId: number, enrollmentId: number, paymentId: number, body: ApiPaymentEditBody) {
    const { data } = await api.post<ApiPaymentEditResult>(
      `/leads/${leadId}/enrollments/${enrollmentId}/payments/${paymentId}/edit/`,
      body,
    );
    return data;
  },
  async list(params: PaymentChangeListParams = {}) {
    const { data } = await api.get<Paginated<ApiPaymentChange>>(BASE, { params });
    return data;
  },
  async approve(id: number) {
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/approve/`);
    return data;
  },
  async reject(id: number, reason?: string) {
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/reject/`, reason ? { reason } : {});
    return data;
  },
  async cancel(id: number) {
    const { data } = await api.post<ApiPaymentChange>(`${BASE}${id}/cancel/`);
    return data;
  },
};
