"use client";
import { useTranslations } from "next-intl";
import { startTransition, useActionState, type ComponentProps, type FormEvent } from "react";
import { Button, Notice, type Variant } from "./ui";

/**
 * Runs a server action from a form and keeps what was typed when it fails
 * (a plain form action would clear the fields).
 */
export function useForm<S>(action: (state: Awaited<S>, form: FormData) => S | Promise<S>, initial: Awaited<S>) {
  const [state, dispatch, pending] = useActionState(action, initial);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => dispatch(data));
  };
  return { state, pending, onSubmit };
}

export function FormError({ code }: { code?: string }) {
  const t = useTranslations("errors");
  if (!code) return null;
  return <Notice tone="bad">{t.has(code) ? t(code) : t("generic")}</Notice>;
}

export function Submit({ pending, children, ...props }: ComponentProps<"button"> & { pending: boolean; variant?: Variant }) {
  const t = useTranslations("common");
  return (
    <Button type="submit" disabled={pending} {...props}>
      {pending ? t("wait") : children}
    </Button>
  );
}
