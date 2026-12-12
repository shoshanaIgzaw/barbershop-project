"use client";
import { useTranslations } from "next-intl";
import { useRef, useState, type PointerEvent } from "react";
import { revokeConsent, signConsent } from "@/lib/actions/account";
import { FormError, Submit, useForm } from "./form";
import { Button, Field, Notice, Panel, inputClass } from "./ui";

const WIDTH = 600;
const HEIGHT = 200;

function SignaturePad({ parentName, onChange }: { parentName: string; onChange: (png: string) => void }) {
  const t = useTranslations("consent");
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);

  const context = () => {
    const c = canvas.current!.getContext("2d")!;
    c.strokeStyle = c.fillStyle = "#0b0f15";
    c.lineWidth = 4;
    c.lineCap = c.lineJoin = "round";
    return c;
  };
  const point = (e: PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    return [((e.clientX - box.left) * WIDTH) / box.width, ((e.clientY - box.top) * HEIGHT) / box.height] as const;
  };
  const clear = () => {
    context().clearRect(0, 0, WIDTH, HEIGHT);
    onChange("");
  };
  const save = () => onChange(canvas.current!.toDataURL("image/png"));

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{t("signature")}</span>
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        role="img"
        aria-label={t("signature")}
        className="w-full touch-none rounded border border-line-strong bg-white"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drawing.current = true;
          const c = context();
          c.beginPath();
          c.moveTo(...point(e));
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const c = context();
          c.lineTo(...point(e));
          c.stroke();
        }}
        onPointerUp={() => {
          if (drawing.current) save();
          drawing.current = false;
        }}
      />
      <span className="text-xs text-muted">{t("signatureHint")}</span>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={parentName.trim().length < 2}
          onClick={() => {
            clear();
            const c = context();
            c.font = "italic 48px Rubik, sans-serif";
            c.textAlign = "center";
            c.textBaseline = "middle";
            c.fillText(parentName.trim(), WIDTH / 2, HEIGHT / 2, WIDTH - 40);
            save();
          }}
        >
          {t("typeName")}
        </Button>
        <Button variant="quiet" onClick={clear}>
          {t("clear")}
        </Button>
      </div>
    </div>
  );
}

export function ConsentFlow({ token, name, signed, revoked }: { token: string; name: string; signed: boolean; revoked: boolean }) {
  const t = useTranslations("consent");
  const c = useTranslations("common");
  const sign = useForm(signConsent, undefined);
  const revoke = useForm(revokeConsent, undefined);
  const [parent, setParent] = useState("");
  const [signature, setSignature] = useState("");
  const [confirming, setConfirming] = useState(false);

  if (revoked || revoke.state?.ok) {
    return (
      <Panel className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold">{t("revokedTitle")}</h1>
        <p>{t("revokedBody", { name })}</p>
      </Panel>
    );
  }
  if (signed || sign.state?.ok) {
    return (
      <Panel className="flex flex-col gap-4">
        <h1 className="text-xl font-semibold">{t("signedTitle")}</h1>
        <p>{t("signedBody", { name })}</p>
        <FormError code={revoke.state?.error} />
        {confirming ? (
          <form onSubmit={revoke.onSubmit} className="flex flex-col gap-3">
            <input type="hidden" name="token" value={token} />
            <Notice tone="wait">{t("revokeWarning", { name })}</Notice>
            <Submit pending={revoke.pending} variant="danger">
              {t("revokeConfirm")}
            </Submit>
            <Button variant="quiet" onClick={() => setConfirming(false)}>
              {c("cancel")}
            </Button>
          </form>
        ) : (
          <Button variant="danger" onClick={() => setConfirming(true)}>
            {t("revoke")}
          </Button>
        )}
      </Panel>
    );
  }
  return (
    <form onSubmit={sign.onSubmit} className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold text-balance">{t("title", { name })}</h1>
      <p>{t("lead", { name })}</p>
      <Panel>
        <h2 className="mb-2 text-base font-semibold">{t("covers")}</h2>
        <ul className="list-disc space-y-1 ps-5">
          {(["item1", "item2", "item3", "item4"] as const).map((k) => (
            <li key={k}>{t(k)}</li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted">{t("revocable")}</p>
      </Panel>
      <Notice tone="wait">{t("draft")}</Notice>
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="signature" value={signature} />
      <Field label={t("parentName")}>
        <input name="parent_name" required minLength={2} maxLength={120} autoComplete="name" value={parent} onChange={(e) => setParent(e.target.value)} className={inputClass} />
      </Field>
      <SignaturePad parentName={parent} onChange={setSignature} />
      <FormError code={sign.state?.error} />
      <Submit pending={sign.pending}>{t("submit")}</Submit>
    </form>
  );
}
