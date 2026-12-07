"use client";

/**
 * DRAFT — needs owner review.
 * Placeholder company details ([COMPANY LEGAL NAME], [KVK], [ADDRESS],
 * [EMAIL]) must be filled in before go-live. Structure only for BW-05.
 */

import MainSiteFooter from "@/components/marketing/MainSiteFooter";
import MainSiteHeader from "@/components/marketing/MainSiteHeader";
import { useLocale } from "@/lib/i18n/context";
import Link from "next/link";

export default function MainSiteTermsPage() {
  const { locale } = useLocale();
  const isNl = locale === "nl";

  return (
    <div className="min-h-screen bg-[#f8fcff] text-slate-900">
      <MainSiteHeader />
      <main className="mx-auto max-w-3xl px-6 py-16 sm:px-8">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-amber-700">
          {isNl ? "Concept — ter review" : "Draft — needs owner review"}
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
          {isNl ? "Servicevoorwaarden" : "Terms of Service"}
        </h1>
        <p className="mt-3 text-slate-600">
          {isNl
            ? "Laatst bijgewerkt: [DATE]. Dit is een concepttekst met placeholders."
            : "Last updated: [DATE]. This is draft text with placeholders."}
        </p>

        <article className="prose prose-slate mt-10 max-w-none space-y-8 text-sm leading-relaxed sm:text-base">
          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              {isNl ? "1. Wie wij zijn" : "1. Who we are"}
            </h2>
            <p className="mt-2 text-slate-700">
              {isNl
                ? "SoloHub wordt aangeboden door [COMPANY LEGAL NAME], gevestigd te [ADDRESS], KvK [KVK], e-mail [EMAIL]."
                : "SoloHub is provided by [COMPANY LEGAL NAME], located at [ADDRESS], Chamber of Commerce [KVK], email [EMAIL]."}
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              {isNl ? "2. De dienst" : "2. The service"}
            </h2>
            <p className="mt-2 text-slate-700">
              {isNl
                ? "SoloHub levert software voor salonwebsites, online boekingen, herinneringen en een medewerkersportaal. Functies kunnen tijdens de private bèta wijzigen."
                : "SoloHub provides software for salon websites, online booking, reminders, and a staff portal. Features may change during the private beta."}
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              {isNl ? "3. Het account" : "3. The account"}
            </h2>
            <p className="mt-2 text-slate-700">
              {isNl
                ? "Je bent verantwoordelijk voor je inloggegevens en voor het juiste gebruik van je account door je medewerkers. Misbruik of wetsovertredingen kunnen leiden tot opschorting."
                : "You are responsible for your login credentials and for how your staff use the account. Abuse or unlawful use may lead to suspension."}
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              {isNl ? "4. Gegevens die we bewaren" : "4. The data we store"}
            </h2>
            <p className="mt-2 text-slate-700">
              {isNl
                ? "We verwerken account-, salon- en boekingsgegevens die nodig zijn om de dienst te leveren. Zie ons "
                : "We process account, salon, and booking data needed to provide the service. See our "}
              <Link href="/privacy" className="font-medium text-brand-700 underline">
                {isNl ? "privacybeleid" : "privacy policy"}
              </Link>
              {isNl ? " voor details." : " for details."}
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              {isNl ? "5. Opzegging" : "5. Cancellation"}
            </h2>
            <p className="mt-2 text-slate-700">
              {isNl
                ? "Tijdens de private bèta kun je stoppen door contact op te nemen. Wanneer betaalde abonnementen openen, gelden de dan gepubliceerde opzegregels. [CANCELLATION DETAILS — OWNER TO FILL]."
                : "During the private beta you can stop by contacting us. When paid plans open, the then-published cancellation rules apply. [CANCELLATION DETAILS — OWNER TO FILL]."}
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-slate-900">
              {isNl ? "6. Contact" : "6. Contact"}
            </h2>
            <p className="mt-2 text-slate-700">
              {isNl ? "Vragen over deze voorwaarden? Ga naar " : "Questions about these terms? Go to "}
              <Link href="/contact" className="font-medium text-brand-700 underline">
                /contact
              </Link>
              {isNl ? " of mail [EMAIL]." : " or email [EMAIL]."}
            </p>
          </section>
        </article>
      </main>
      <MainSiteFooter />
    </div>
  );
}
