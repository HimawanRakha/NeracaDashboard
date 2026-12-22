"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/misc";
import { loginAction } from "./actions";

export function LoginForm({ callbackUrl }: { callbackUrl?: string }) {
  const [state, action, pending] = useActionState(loginAction, { error: null });
  return (
    <form action={action} className="flex max-w-md flex-col gap-5">
      {state.error ? <Notice tone="bad">{state.error}</Notice> : null}
      {callbackUrl ? <input type="hidden" name="callbackUrl" value={callbackUrl} /> : null}
      <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="username" required placeholder="nama@unit.id" />}</Field>
      <Field label="Kata sandi">{(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required />}</Field>
      <Button type="submit" size="lg" loading={pending} className="self-start">
        Masuk
      </Button>
    </form>
  );
}
