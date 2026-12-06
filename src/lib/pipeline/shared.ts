import { z } from "zod";

export { stripFences } from "../gateway/fences";
export { issueText, keepsNumbers, numbersIn } from "./text";

export const HumaniseSchema = z.object({
  rewrite: z.string().min(1),
  changes: z.array(z.string()),
});

export const VariantsSchema = z.array(
  z.object({
    variant_index: z.number().int(),
    hook: z.string(),
    body: z.string().min(1),
  }),
);
