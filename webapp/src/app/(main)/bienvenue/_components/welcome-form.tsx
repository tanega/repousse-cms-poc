"use client";

import { useForm } from "@tanstack/react-form";
import { toast } from "sonner";
import * as z from "zod";

import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { updateCurrentUser } from "@/lib/api/me";
import { useCurrentUserStore } from "@/stores/current-user/current-user-store";

const welcomeSchema = z.object({
  first_name: z.string().trim().min(1, "Écrivez votre prénom pour continuer."),
  last_name: z.string().trim(),
});

export function WelcomeForm() {
  const form = useForm({
    defaultValues: { first_name: "", last_name: "" },
    validators: { onChange: welcomeSchema },
    onSubmit: async ({ value }) => {
      try {
        const last = value.last_name.trim();
        const updated = await updateCurrentUser({
          first_name: value.first_name.trim(),
          ...(last ? { last_name: last } : {}),
        });
        useCurrentUserStore.getState().setUser(updated);
        // A full load so the server-side /dashboard redirect sees the new name.
        window.location.href = "/dashboard";
      } catch {
        toast.error("Votre prénom n'a pas pu être enregistré. Réessayez dans un instant.");
      }
    },
  });

  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <FieldGroup>
        <form.Field name="first_name">
          {(field) => {
            const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid;
            return (
              <Field data-invalid={isInvalid}>
                <FieldLabel htmlFor={field.name}>Prénom</FieldLabel>
                <Input
                  id={field.name}
                  name={field.name}
                  autoComplete="given-name"
                  autoFocus
                  className="h-12 text-base"
                  value={field.state.value}
                  aria-invalid={isInvalid}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
                {isInvalid && <FieldError errors={field.state.meta.errors} />}
              </Field>
            );
          }}
        </form.Field>
        <form.Field name="last_name">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>Nom (facultatif)</FieldLabel>
              <Input
                id={field.name}
                name={field.name}
                autoComplete="family-name"
                className="h-12 text-base"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => field.handleChange(e.target.value)}
              />
              <FieldDescription>Vous pourrez le changer plus tard dans Paramètres.</FieldDescription>
            </Field>
          )}
        </form.Field>
      </FieldGroup>
      <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
        {([canSubmit, isSubmitting]) => (
          <Button type="submit" size="lg" className="w-full" disabled={!canSubmit || isSubmitting}>
            {isSubmitting ? "Enregistrement…" : "Continuer"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}
