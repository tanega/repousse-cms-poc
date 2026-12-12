import { all } from "@teamhanko/hanko-elements/i18n/all";
import { fr } from "@teamhanko/hanko-elements/i18n/fr";

export const HANKO_LANG = "fr";

fr.headlines.loginEmail = "Connexion à votre espace Repousse";
fr.headlines.loginEmailNoSignup = "Connexion à votre espace Repousse";

// Plain words for every member: no "code d'accès", "MFA" or method jargon.
// U+2011 (non-breaking hyphen) keeps "e‑mail" on one line in narrow headings.
fr.headlines.loginPasscode = "Entrez le code reçu par e\u2011mail";
fr.texts.enterPasscode = "Nous venons de vous envoyer un code à 6 chiffres. Recopiez-le ci-dessous.";
fr.labels.passcode = "Recevoir un code par e-mail";
fr.labels.signInPasscode = "Recevoir un code par e-mail";
fr.labels.passkey = "Clé d'identification (avancé)";
fr.headlines.selectLoginMethod = "Comment voulez-vous vous connecter ?";
fr.texts.howDoYouWantToLogin = "Le plus simple : recevoir un code par e-mail.";
fr.headlines.mfaSetUp = "Protection supplémentaire (facultatif)";
fr.texts.mfaSetUp =
  "Vous pouvez ajouter une sécurité en plus à votre compte. Ce n'est pas obligatoire : appuyez sur « Passer » pour continuer.";
fr.errors.invalidPasscode = "Ce code ne correspond pas. Vérifiez le dernier e-mail reçu.";
all.fr = fr;

// register() replaces its whole bundled translation set with whatever is passed
// here, so the full `all` map is spread through to keep every other language
// (e.g. "en") available instead of triggering a network fetch that 404s.
export const hankoTranslations = all;
