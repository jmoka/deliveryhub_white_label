-- Cortesia: item lançado (ou já lançado) marcado como brinde — valor não entra no total
-- cobrado do cliente nem no caixa, mas aparece no resumo de fechamento à parte (ver
-- calcularResumo em restaurante.service.ts). Só o estabelecimento marca (SalaoPdvService),
-- o garçom nunca grava true (SalaoService nem lê esse campo do body).
ALTER TABLE public.order_items ADD COLUMN IF NOT EXISTS cortesia BOOLEAN NOT NULL DEFAULT false;
