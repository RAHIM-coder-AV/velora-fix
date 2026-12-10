"use client";

import { DeliveryIntegrationsPanel } from "@/components/admin/delivery-integrations-panel";
import { useLocale } from "@/providers/locale-provider";

export default function MerchantDeliveryPage() {
  const { locale } = useLocale();

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-10">
      <header>
        <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          {locale === "ar"
            ? "إعدادات شركات التوصيل"
            : "Paramètres des transporteurs"}
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          {locale === "ar"
            ? "إدارة شركات التوصيل لكل متجر تملكه أو تديره."
            : "Gérez les transporteurs pour chaque boutique que vous administrez."}
        </p>
      </header>
      <DeliveryIntegrationsPanel />
    </main>
  );
}
