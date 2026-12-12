"use client";

import { useEffect } from "react";

import { register } from "@teamhanko/hanko-elements";

import { HANKO_LANG, hankoTranslations } from "@/lib/hanko-i18n";

const HANKO_API_URL = process.env.NEXT_PUBLIC_HANKO_API_URL ?? "";

/**
 * Hanko's own account panel: add or change a password, turn on the extra
 * protection step, see open sessions. Sign-up no longer asks for any of
 * this (lot 2), so this is where members opt in. The e-mail stays fixed:
 * Hanko is configured with `email.limit: 1` because the backend keeps the
 * sign-up address.
 */
export function HankoProfile() {
  useEffect(() => {
    register(HANKO_API_URL, {
      translations: hankoTranslations,
      fallbackLanguage: HANKO_LANG,
      enablePasskeys: false,
    }).catch(console.error);
  }, []);

  return <hanko-profile lang={HANKO_LANG} />;
}
