import { api } from "../lib/api";

// Categorias de negócio (barbearia, salão, etc.)
export interface Category {
  _id: string;
  name: string;
  slug: string;
  icon?: string;
  segment?: string;
}

// duração do serviço por profissional (override)
export interface ProfessionalDuration {
  professional: string;
  durationMinutes: number;
}

export interface Service {
  _id: string;
  // vêm populados do backend (objeto), não o id cru
  establishment: { _id: string; name: string; city?: string };
  category: { _id: string; name: string; icon?: string };
  title: string;
  description: string;
  price: number;
  durationMinutes: number;
  photos: string[];
  professionals?: string[];
  professionalDurations?: ProfessionalDuration[];
  bufferMinutes?: number;
  processingGapAfter?: number;
  processingGapMinutes?: number;
  depositType?: "none" | "percent" | "fixed";
  depositValue?: number;
  serviceMode?: "local" | "domicilio" | "ambos";
  kind?: "servico" | "aula";
  classMode?: "individual" | "turma";
  capacity?: number;
  billing?: "por_sessao" | "mensal" | "diaria";
  monthlyPrice?: number;
  homeBaseFee?: number | null;
  homeFeePerKm?: number | null;
  active: boolean;
}

export const catalogApi = {
  // categorias (público)
  categories: () =>
    api.get<Category[]>("/categories").then((r) => r.data),

  // serviços de um estabelecimento
  byEstablishment: (establishmentId: string) =>
    api
      .get<Service[]>("/services", {
        params: { establishment: establishmentId },
      })
      .then((r) => r.data),

  // um serviço pelo id
  getService: (id: string) =>
    api.get<Service>(`/services/${id}`).then((r) => r.data),

  // cria um serviço
  createService: (payload: Record<string, unknown>) =>
    api.post<Service>("/services", payload).then((r) => r.data),

  // atualiza um serviço
  updateService: (id: string, payload: Record<string, unknown>) =>
    api.put<Service>(`/services/${id}`, payload).then((r) => r.data),

  // remove um serviço
  deleteService: (id: string) =>
    api.delete(`/services/${id}`).then((r) => r.data),
};
