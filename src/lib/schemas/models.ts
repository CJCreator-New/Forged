import { z } from "zod";

export const TaskModelRouteSchema = z.object({
  primary: z.string().min(1),
  fallback: z.array(z.string().min(1)).default([]),
});

export const ModelsConfigSchema = z.object({
  tasks: z.record(z.string(), TaskModelRouteSchema),
});

export type TaskModelRoute = z.infer<typeof TaskModelRouteSchema>;
export type ModelsRoutingMap = Record<string, TaskModelRoute>;
export type ModelsConfig = z.infer<typeof ModelsConfigSchema>;
