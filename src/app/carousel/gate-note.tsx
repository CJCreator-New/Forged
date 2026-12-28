"use client";

import { useState } from "react";
import { Alert, Button } from "@/components/ui";
import type { RenderGate } from "./options";

type GateNoteProps = { gate: RenderGate; makes: string; disabled: boolean; onTurnOn: () => void; onSave: () => void };

export function GateNote({ gate, makes, disabled, onTurnOn, onSave }: GateNoteProps) {
  const [asked, setAsked] = useState<RenderGate>(gate);
  if (gate !== "on" && gate !== asked) setAsked(gate);
  if (asked === "on") return null;
  const off = asked === "off";
  const request = (
    <Alert mode="bare" role="note" tone="warning" className="col-start-1 row-start-1">
      <span className="flex flex-col items-start gap-2">
        <span className="min-w-0">
          {off ? `Rendering is off. Turn it on to make ${makes}.` : `Rendering is on but not saved yet. Save it to make ${makes}.`}
        </span>
        <Button type="button" variant="secondary" size="sm" disabled={disabled} onClick={off ? onTurnOn : onSave}>
          {off ? "Turn on rendering" : "Save the switch"}
        </Button>
      </span>
    </Alert>
  );
  if (gate !== "on") return request;
  return (
    <div className="grid">
      <div className="invisible col-start-1 row-start-1">{request}</div>
      <Alert mode="bare" role="status" tone="success" className="col-start-1 row-start-1">
        Rendering is on. You can make {makes} now.
      </Alert>
    </div>
  );
}
