import type { WorkId } from "../../shared/types.ts";

export const methodReferences: Readonly<Record<WorkId, readonly { id: WorkId; source: string; role: string }[]>> = {
  W7225176081: [
    { id: "W4412887764", source: "https://arxiv.org/html/2611.00015#S1", role: "ShortGPT supplies the Block Influence score." },
    { id: "W7169817809", source: "https://arxiv.org/html/2611.00015#S2", role: "Gurnee et al. supply the pretrained Jacobian Lens." },
  ],
};
