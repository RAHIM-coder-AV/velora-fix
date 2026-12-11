"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CircleCheck,
  Info,
  KeyRound,
  Pencil,
  Plus,
  Power,
  Save,
  ShieldCheck,
  Star,
  TestTube2,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useLocale } from "@/providers/locale-provider";
import { ECOTRACK_PROVIDER_CODE } from "@/lib/delivery/constants";
import type { DeliveryProviderDefinition } from "@/lib/delivery/types";

interface StoreOption {
  id: string;
  name: string;
  slug: string;
}

interface DeliveryIntegration {
  id: string;
  storeId: string;
  providerCode: string;
  courierCode: string;
  courierName: string;
  baseUrl: string;
  enabled: boolean;
  connectionStatus: string;
  lastTestedAt: string | null;
  lastSyncedAt: string | null;
  defaultForOrders: boolean;
  createdAt: string;
  hasCredentials: boolean;
}

interface IntegrationsResponse {
  stores: StoreOption[];
  integrations: DeliveryIntegration[];
  supportedProviders: DeliveryProviderDefinition[];
}

interface CredentialField {
  id: number;
  name: string;
  value: string;
}

function isIntegrationsResponse(value: unknown): value is IntegrationsResponse {
  return (
    !!value &&
    typeof value === "object" &&
    Array.isArray((value as IntegrationsResponse).stores) &&
    Array.isArray((value as IntegrationsResponse).integrations) &&
    Array.isArray((value as IntegrationsResponse).supportedProviders)
  );
}

export function DeliveryIntegrationsPanel() {
  const { locale } = useLocale();
  const isArabic = locale === "ar";
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [integrations, setIntegrations] = useState<DeliveryIntegration[]>([]);
  const [supportedProviders, setSupportedProviders] = useState<DeliveryProviderDefinition[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [selectedProviderCode, setSelectedProviderCode] = useState(ECOTRACK_PROVIDER_CODE);
  const [courierName, setCourierName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [credentialFields, setCredentialFields] = useState<CredentialField[]>([
    { id: 0, name: "", value: "" },
  ]);
  const [nextCredentialFieldId, setNextCredentialFieldId] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogTab, setDialogTab] = useState<"details" | "credentials">("details");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function loadIntegrations() {
      setLoading(true);
      setErrorMessage("");
      try {
        const response = await fetch("/api/admin/delivery-integrations", {
          cache: "no-store",
        });
        const result: unknown = await response.json();
        if (!response.ok || !isIntegrationsResponse(result)) {
          const error =
            result && typeof result === "object" && "error" in result &&
            typeof result.error === "string"
              ? result.error
              : isArabic
                ? "تعذر تحميل إعدادات الربط."
                : "Impossible de charger les intégrations.";
          throw new Error(error);
        }
        if (!active) return;
        setStores(result.stores);
        setIntegrations(result.integrations);
        setSupportedProviders(result.supportedProviders);
        setSelectedStoreId((current) =>
          result.stores.some((store) => store.id === current)
            ? current
            : result.stores[0]?.id ?? "",
        );
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : isArabic
              ? "حدث خطأ أثناء تحميل الإعدادات."
              : "Une erreur est survenue pendant le chargement.",
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadIntegrations();
    return () => {
      active = false;
    };
  }, [isArabic]);

  const visibleIntegrations = useMemo(
    () => integrations.filter((integration) => integration.storeId === selectedStoreId),
    [integrations, selectedStoreId],
  );

  function resetForm() {
    setCourierName("");
    setBaseUrl("");
    setSelectedProviderCode(ECOTRACK_PROVIDER_CODE);
    setCredentialFields([{ id: 0, name: "", value: "" }]);
    setEditingId(null);
    setDialogOpen(false);
    setDialogTab("details");
  }

  function startNewIntegration(providerCode: string) {
    resetForm();
    setSelectedProviderCode(providerCode);
    const provider = supportedProviders.find((item) => item.code === providerCode);
    setCourierName(
      providerCode === "custom" || providerCode === ECOTRACK_PROVIDER_CODE
        ? ""
        : provider?.displayName ?? "",
    );
    setDialogOpen(true);
  }

  async function reload() {
    const response = await fetch("/api/admin/delivery-integrations", {
      cache: "no-store",
    });
    const result: unknown = await response.json();
    if (!response.ok || !isIntegrationsResponse(result)) {
      throw new Error(
        result && typeof result === "object" && "error" in result &&
        typeof result.error === "string"
          ? result.error
          : isArabic
            ? "تعذر تحديث قائمة شركات التوصيل."
            : "Impossible d'actualiser les transporteurs.",
      );
    }
    setStores(result.stores);
    setIntegrations(result.integrations);
    setSupportedProviders(result.supportedProviders);
  }

  async function saveIntegration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setErrorMessage("");
    setNotice("");

    const fields = credentialFields.filter(
      (field) => field.name.trim() || field.value.trim(),
    );
    if (fields.some((field) => !field.name.trim() || !field.value.trim())) {
      setSaving(false);
      setErrorMessage(
        isArabic
          ? "أكمل اسم وقيمة كل حقل اعتماد أو احذف الحقل الفارغ."
          : "Complétez chaque nom et valeur d'identifiant ou supprimez la ligne vide.",
      );
      return;
    }
    if (!editingId && fields.length === 0) {
      setSaving(false);
      setErrorMessage(
        isArabic
          ? "أدخل بيانات اعتماد واحدة على الأقل."
          : "Saisissez au moins un champ d'identification.",
      );
      return;
    }
    const credentials = Object.fromEntries(
      fields.map((field) => [field.name.trim(), field.value.trim()]),
    );

    try {
      const response = await fetch("/api/admin/delivery-integrations", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: selectedStoreId,
          integrationId: editingId ?? undefined,
          providerCode: selectedProviderCode,
          courierName:
            selectedProviderCode === "custom" ||
            selectedProviderCode === ECOTRACK_PROVIDER_CODE
              ? courierName
              : undefined,
          baseUrl,
          ...(fields.length ? { credentials } : {}),
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          result && typeof result === "object" && "error" in result &&
          typeof result.error === "string"
            ? result.error
            : isArabic
              ? "تعذر حفظ شركة التوصيل."
              : "Impossible d'enregistrer le transporteur.",
        );
      }
      await reload();
      resetForm();
      setNotice(
        isArabic
          ? "تم حفظ الإعدادات مشفرة. الاتصال وإنشاء الشحنات متوقفان حتى التحقق من الوثائق الرسمية."
          : "Paramètres enregistrés chiffrés. Le test et la création d'expéditions restent désactivés jusqu'à vérification de la documentation officielle.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : isArabic
            ? "تعذر حفظ شركة التوصيل."
            : "Impossible d'enregistrer le transporteur.",
      );
    } finally {
      setSaving(false);
    }
  }

  function editIntegration(integration: DeliveryIntegration) {
    setSelectedStoreId(integration.storeId);
    setEditingId(integration.id);
    setSelectedProviderCode(integration.providerCode);
    setCourierName(integration.courierName);
    setBaseUrl(integration.baseUrl);
    setCredentialFields([{ id: 0, name: "", value: "" }]);
    setDialogTab("details");
    setDialogOpen(true);
    setErrorMessage("");
    setNotice("");
  }

  async function disconnectIntegration(integration: DeliveryIntegration) {
    const confirmed = window.confirm(
      isArabic
        ? `هل تريد فصل ${integration.courierName} وحذف بيانات اعتماده المشفرة؟`
        : `Déconnecter ${integration.courierName} et supprimer ses identifiants chiffrés ?`,
    );
    if (!confirmed) return;

    setErrorMessage("");
    setNotice("");
    try {
      const query = new URLSearchParams({
        storeId: integration.storeId,
        integrationId: integration.id,
      });
      const response = await fetch(
        `/api/admin/delivery-integrations?${query.toString()}`,
        { method: "DELETE" },
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          result && typeof result === "object" && "error" in result &&
          typeof result.error === "string"
            ? result.error
            : isArabic
              ? "تعذر فصل شركة التوصيل."
              : "Impossible de déconnecter le transporteur.",
        );
      }
      if (editingId === integration.id) resetForm();
      await reload();
      setNotice(
        isArabic ? "تم فصل شركة التوصيل." : "Transporteur déconnecté.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : isArabic
            ? "تعذر فصل شركة التوصيل."
            : "Impossible de déconnecter le transporteur.",
      );
    }
  }

  async function testConnection(integration: DeliveryIntegration) {
    setErrorMessage("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/delivery-integrations/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storeId: integration.storeId,
          integrationId: integration.id,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          result && typeof result === "object" && "error" in result &&
          typeof result.error === "string"
            ? result.error
            : isArabic
              ? "تعذر اختبار اتصال الشركة."
              : "Impossible de tester la connexion.",
        );
      }
      await reload();
      setNotice(isArabic ? "تم اختبار الاتصال." : "Connexion testée.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : isArabic
            ? "تعذر اختبار الاتصال."
            : "Impossible de tester la connexion.",
      );
    }
  }

  async function setDefaultIntegration(integration: DeliveryIntegration) {
    setErrorMessage("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/delivery-integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set-default",
          storeId: integration.storeId,
          integrationId: integration.id,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          result && typeof result === "object" && "error" in result &&
          typeof result.error === "string"
            ? result.error
            : isArabic
              ? "لا يمكن تعيين شركة غير متحققة كافتراضية."
              : "Un transporteur non vérifié ne peut pas être défini par défaut.",
        );
      }
      await reload();
      setNotice(isArabic ? "تم تحديث شركة التوصيل الافتراضية." : "Transporteur par défaut mis à jour.");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : isArabic
            ? "تعذر تحديث الشركة الافتراضية."
            : "Impossible de définir le transporteur par défaut.",
      );
    }
  }

  async function setIntegrationEnabled(
    integration: DeliveryIntegration,
    enabled: boolean,
  ) {
    setErrorMessage("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/delivery-integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set-enabled",
          storeId: integration.storeId,
          integrationId: integration.id,
          enabled,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        throw new Error(
          result && typeof result === "object" && "error" in result &&
          typeof result.error === "string"
            ? result.error
            : isArabic
              ? "يلزم اتصال موثق قبل تفعيل الشركة."
              : "Une connexion vérifiée est requise pour activer ce transporteur.",
        );
      }
      await reload();
      setNotice(
        enabled
          ? isArabic
            ? "تم تفعيل شركة التوصيل."
            : "Transporteur activé."
          : isArabic
            ? "تم تعطيل شركة التوصيل."
            : "Transporteur désactivé.",
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : isArabic
            ? "تعذر تحديث حالة الشركة."
            : "Impossible de modifier l'état du transporteur.",
      );
    }
  }

  function updateCredentialField(
    id: number,
    patch: Partial<Pick<CredentialField, "name" | "value">>,
  ) {
    setCredentialFields((current) =>
      current.map((field) => (field.id === id ? { ...field, ...patch } : field)),
    );
  }

  function getConnectionStatusLabel(status: string) {
    if (status === "disconnected") {
      return isArabic ? "مفصول" : "Déconnecté";
    }
    if (status === "error") {
      return isArabic ? "خطأ" : "Erreur";
    }
    if (status === "connected") {
      return isArabic ? "متصل" : "Connecté";
    }
    return isArabic ? "غير متحقق" : "Non vérifié";
  }

  const needsCustomCourierName =
    selectedProviderCode === "custom" ||
    selectedProviderCode === ECOTRACK_PROVIDER_CODE;

  return (
    <section className="space-y-6">
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
        <p className="font-bold">
          {isArabic
            ? "عمليات شركة التوصيل معلّقة"
            : "Opérations transporteur en attente"}
        </p>
        <p className="mt-1 text-xs leading-5">
          {isArabic
            ? "يمكن حفظ إعدادات كل شركة بشكل مستقل ومشفر. اختبار الاتصال، إنشاء الشحنات، الإلغاء والتتبع غير متاح حتى مراجعة الوثائق الرسمية."
            : "Chaque transporteur peut être configuré séparément avec des identifiants chiffrés. Test, création, annulation et suivi restent indisponibles jusqu'à la vérification des documents officiels."}
        </p>
      </div>

      {stores.length > 1 && (
        <label className="block max-w-xl space-y-1 text-sm font-medium">
          <span>{isArabic ? "المتجر" : "Boutique"}</span>
          <select
            value={selectedStoreId}
            onChange={(event) => {
              setSelectedStoreId(event.target.value);
              resetForm();
            }}
            className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
          >
            {stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
        </label>
      )}

      {!loading && stores.length === 0 && !errorMessage && (
        <p className="rounded-xl border border-zinc-200 p-4 text-sm text-zinc-600 dark:border-zinc-800 dark:text-zinc-300">
          {isArabic
            ? "لا توجد متاجر لديك صلاحية إدارتها."
            : "Aucune boutique dont vous pouvez gérer les intégrations."}
        </p>
      )}

      {notice && (
        <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">
          {notice}
        </p>
      )}
      {errorMessage && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/30 dark:text-red-200">
          {errorMessage}
        </p>
      )}

      {stores.length > 0 && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(20rem,0.8fr)]">
          <div className="space-y-4 xl:col-span-2">
            <div>
              <h2 className="text-sm font-bold text-zinc-800 dark:text-zinc-100">
                {isArabic ? "اختر شركة التوصيل" : "Choisir un transporteur"}
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                {isArabic
                  ? "أضف بيانات API الخاصة بحسابك. إعداد الحساب لا يعني تفعيل الإرسال."
                  : "Ajoutez les informations API de votre compte. La configuration n'active pas l'expédition."}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {supportedProviders.map((provider) => {
                const configured = visibleIntegrations.some(
                  (integration) => integration.providerCode === provider.code,
                );
                return (
                  <article
                    key={provider.code}
                    className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <div className="flex items-start justify-between gap-3 p-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300">
                          <Truck size={21} />
                        </span>
                        <div className="min-w-0">
                          <h3 className="truncate font-bold text-zinc-900 dark:text-zinc-100">
                            {provider.displayName}
                          </h3>
                          <p className="mt-1 text-xs text-zinc-500">
                            {provider.documentationStatus === "verified"
                              ? isArabic
                                ? "تم التحقق من التوثيق"
                                : "Documentation vérifiée"
                              : isArabic
                                ? "يتطلب توثيق API"
                                : "Documentation API requise"}
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-zinc-100 px-2 py-1 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        <CircleCheck size={12} />
                        {configured
                          ? isArabic
                            ? "تم حفظ الإعداد"
                            : "Configuré"
                          : isArabic
                            ? "غير مربوط"
                            : "Non configuré"}
                      </span>
                    </div>
                    <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => startNewIntegration(provider.code)}
                        disabled={!selectedStoreId}
                        className="w-full rounded-lg bg-purple-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-800 disabled:opacity-50"
                      >
                        {isArabic ? "خيارات الربط" : "Options de connexion"}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-bold text-zinc-800 dark:text-zinc-100">
              {isArabic
                ? `شركات التوصيل المتصلة (${visibleIntegrations.length})`
                : `Transporteurs configurés (${visibleIntegrations.length})`}
            </h2>
            {loading ? (
              <p className="text-sm text-zinc-500">
                {isArabic ? "جارٍ التحميل…" : "Chargement…"}
              </p>
            ) : visibleIntegrations.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-300 p-5 text-sm text-zinc-500 dark:border-zinc-700">
                {isArabic
                  ? "لم تتم إضافة شركة توصيل لهذا المتجر."
                  : "Aucun transporteur ajouté pour cette boutique."}
              </p>
            ) : (
              visibleIntegrations.map((integration) => (
                <article
                  key={integration.id}
                  className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="rounded-xl bg-emerald-100 p-2 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                        <Truck size={18} />
                      </span>
                      <div>
                        <h3 className="font-bold text-zinc-900 dark:text-zinc-100">
                          {integration.courierName}
                        </h3>
                        <p className="mt-1 break-all font-mono text-xs text-zinc-500">
                          {integration.baseUrl}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded-full bg-zinc-100 px-2 py-1 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            {getConnectionStatusLabel(integration.connectionStatus)}
                          </span>
                          {integration.hasCredentials && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                              <ShieldCheck size={13} />
                              {isArabic
                                ? "بيانات الاعتماد مشفرة"
                                : "Identifiants chiffrés"}
                            </span>
                          )}
                          {integration.defaultForOrders && (
                            <span className="rounded-full bg-blue-100 px-2 py-1 text-blue-800 dark:bg-blue-950/50 dark:text-blue-300">
                              {isArabic ? "الافتراضية للطلبات" : "Par défaut"}
                            </span>
                          )}
                          {integration.lastSyncedAt && (
                            <span className="text-zinc-500">
                              {isArabic ? "آخر مزامنة: " : "Dernière synchro : "}
                              {new Date(integration.lastSyncedAt).toLocaleString(
                                isArabic ? "ar-DZ" : "fr-DZ",
                              )}
                            </span>
                          )}
                          {integration.lastTestedAt && (
                            <span className="text-zinc-500">
                              {isArabic ? "آخر اختبار: " : "Dernier test : "}
                              {new Date(integration.lastTestedAt).toLocaleString(
                                isArabic ? "ar-DZ" : "fr-DZ",
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => editIntegration(integration)}
                        className="rounded-lg border border-zinc-300 p-2 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        aria-label={isArabic ? "تعديل" : "Modifier"}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void disconnectIntegration(integration)}
                        className="rounded-lg border border-red-200 p-2 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/30"
                        aria-label={isArabic ? "فصل" : "Déconnecter"}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void testConnection(integration)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                    >
                      <TestTube2 size={14} />
                      {isArabic ? "اختبار الاتصال" : "Tester la connexion"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void setIntegrationEnabled(integration, !integration.enabled)
                      }
                      disabled={
                        !integration.enabled &&
                        integration.connectionStatus !== "connected"
                      }
                      title={
                        !integration.enabled &&
                        integration.connectionStatus !== "connected"
                          ? isArabic
                            ? "اختبر اتصالًا موثقًا قبل التفعيل."
                            : "Testez une connexion vérifiée avant l'activation."
                          : undefined
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-2 text-xs font-semibold text-zinc-700 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-700 dark:text-zinc-200"
                    >
                      <Power size={14} />
                      {integration.enabled
                        ? isArabic
                          ? "تعطيل"
                          : "Désactiver"
                        : isArabic
                          ? "تفعيل"
                          : "Activer"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void setDefaultIntegration(integration)}
                      disabled={
                        integration.defaultForOrders ||
                        !integration.enabled ||
                        integration.connectionStatus !== "connected"
                      }
                      title={
                        isArabic
                          ? "يلزم توثيق الشركة والتحقق من اتصالها أولًا."
                          : "Documentation et connexion vérifiées requises."
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-2 text-xs font-semibold text-zinc-700 disabled:cursor-not-allowed disabled:opacity-45 dark:border-zinc-700 dark:text-zinc-200"
                    >
                      <Star size={14} />
                      {integration.defaultForOrders
                        ? isArabic
                          ? "الافتراضية"
                          : "Par défaut"
                        : isArabic
                          ? "تعيين كافتراضية"
                          : "Définir par défaut"}
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>

          {dialogOpen && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !saving) resetForm();
            }}
          >
          <form
            onSubmit={(event) => void saveIntegration(event)}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delivery-connection-title"
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-[#171719] text-zinc-100 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-zinc-700 px-5 py-4">
              <h2 id="delivery-connection-title" className="text-base font-bold">
                {editingId
                  ? isArabic
                    ? "تعديل بيانات الربط"
                    : "Modifier le transporteur"
                  : isArabic
                    ? "ربط شركة توصيل"
                    : "Ajouter un transporteur"}
              </h2>
              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                aria-label={isArabic ? "إغلاق" : "Fermer"}
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 border-b border-zinc-700" role="tablist">
              <button
                type="button"
                id="delivery-details-tab"
                role="tab"
                aria-selected={dialogTab === "details"}
                aria-controls="delivery-details-panel"
                onClick={() => setDialogTab("details")}
                className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${
                  dialogTab === "details"
                    ? "border-purple-500 bg-purple-900/60 text-white"
                    : "border-transparent text-zinc-400 hover:bg-zinc-800"
                }`}
              >
                {isArabic ? "تفاصيل الشركة" : "Détails du transporteur"}
              </button>
              <button
                type="button"
                id="delivery-credentials-tab"
                role="tab"
                aria-selected={dialogTab === "credentials"}
                aria-controls="delivery-credentials-panel"
                onClick={() => setDialogTab("credentials")}
                className={`border-b-2 px-4 py-3 text-sm font-semibold transition ${
                  dialogTab === "credentials"
                    ? "border-purple-500 bg-purple-900/60 text-white"
                    : "border-transparent text-zinc-400 hover:bg-zinc-800"
                }`}
              >
                {isArabic ? "تفعيل الشركة" : "Connexion API"}
              </button>
            </div>
            <div
              className="flex-1 space-y-4 overflow-y-auto p-5"
              dir={isArabic ? "rtl" : "ltr"}
              role="tabpanel"
              aria-labelledby={
                dialogTab === "details"
                  ? "delivery-details-tab"
                  : "delivery-credentials-tab"
              }
              id={
                dialogTab === "details"
                  ? "delivery-details-panel"
                  : "delivery-credentials-panel"
              }
            >
            {errorMessage && (
              <p role="alert" className="rounded-lg bg-red-950/50 p-3 text-sm text-red-200">
                {errorMessage}
              </p>
            )}
            {dialogTab === "details" && (
            <>
            <label className="block space-y-1 text-xs font-semibold">
              <span>{isArabic ? "منصة الربط" : "Plateforme"}</span>
              <select
                value={selectedProviderCode}
                disabled={!!editingId}
                onChange={(event) => {
                  const code = event.target.value;
                  setSelectedProviderCode(code);
                  const provider = supportedProviders.find((item) => item.code === code);
                  setCourierName(
                    code === "custom" || code === ECOTRACK_PROVIDER_CODE
                      ? ""
                      : provider?.displayName ?? "",
                  );
                }}
                className="w-full rounded-xl border border-zinc-700 bg-[#1d1d1f] px-3 py-3 text-sm disabled:opacity-60"
              >
                {supportedProviders.map((provider) => (
                  <option key={provider.code} value={provider.code}>
                    {provider.displayName}
                    {provider.documentationStatus !== "verified"
                      ? isArabic
                        ? " — بانتظار التوثيق"
                        : " — documentation requise"
                      : ""}
                  </option>
                ))}
              </select>
            </label>

            {needsCustomCourierName && (
              <label className="block space-y-1 text-xs font-semibold">
                <span>{isArabic ? "اسم شركة التوصيل" : "Nom du transporteur"}</span>
                <input
                  required
                  maxLength={120}
                  value={courierName}
                  onChange={(event) => setCourierName(event.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-[#1d1d1f] px-3 py-3 text-sm"
                />
              </label>
            )}

            <div className="flex items-start gap-2 rounded-lg border border-amber-900 bg-amber-950/30 p-3 text-xs leading-5 text-amber-200">
                <Info className="mt-0.5 shrink-0" size={15} />
                {isArabic
                  ? "يُحفظ الإعداد لهذه الشركة فقط. العمليات الفعلية ستبقى معطلة حتى توثيق API وإضافة Adapter واختباره."
                  : "Cette configuration est propre à ce transporteur. Les opérations restent désactivées tant que son API n'est pas documentée et son adapter testé."}
            </div>

            <label className="block space-y-1 text-xs font-semibold">
              <span>{isArabic ? "رابط API الأساسي" : "URL de base API"}</span>
              <input
                required
                type="url"
                inputMode="url"
                placeholder="https://"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-[#1d1d1f] px-3 py-3 font-mono text-sm"
              />
              <span className="block font-normal text-zinc-500">
                {isArabic
                  ? "يُقبل HTTPS فقط. لن يُستخدم الرابط قبل مراجعة وثائق المزود."
                  : "HTTPS uniquement. L'URL ne sera pas appelée avant la vérification de la documentation."}
              </span>
            </label>

            </>
            )}

            {dialogTab === "credentials" && (
            <div className="space-y-4">
              <div className="flex items-start gap-2 rounded-xl border border-purple-900 bg-purple-950/30 p-4 text-sm text-purple-100">
                <KeyRound className="mt-0.5 shrink-0 text-purple-300" size={17} />
                <p className="leading-6">
                  {isArabic
                    ? "أدخل أسماء الحقول وقيمها كما تظهر في حساب API الخاص بك. تُشفّر القيم على الخادم ولا يمكن عرضها بعد الحفظ."
                    : "Saisissez les champs et valeurs fournis par votre compte API. Les secrets sont chiffrés côté serveur et ne seront pas réaffichés."}
                </p>
              </div>
              {editingId && (
                <p className="text-xs text-zinc-400">
                  {isArabic
                    ? "القيم المحفوظة مخفية. اتركها فارغة للاحتفاظ بها، أو أدخل قيماً جديدة لاستبدالها."
                    : "Les valeurs enregistrées sont masquées. Laissez vide pour les conserver ou saisissez de nouvelles valeurs."}
                </p>
              )}
              <div>
                <h3 className="text-xs font-bold">
                  {isArabic ? "حقول بيانات الاعتماد" : "Champs d'identification"}
                </h3>
                <p className="mt-1 text-[11px] leading-5 text-zinc-500">
                  {editingId
                    ? isArabic
                      ? "القيم المحفوظة لا تُعرض مطلقاً. اترك الحقول فارغة للإبقاء عليها، أو أدخل القيم الجديدة لاستبدالها."
                      : "Les valeurs enregistrées ne sont jamais affichées. Laissez vide pour les conserver, ou saisissez les nouvelles valeurs pour les remplacer."
                    : isArabic
                      ? "أدخل أسماء الحقول التي يوفرها حسابك؛ لا نفترض أسماء أو أنواع بيانات اعتماد."
                      : "Saisissez les champs fournis par votre compte; aucun nom ni type d'identifiant n'est présumé."}
                </p>
              </div>
              {credentialFields.map((field) => (
                <div key={field.id} className="grid grid-cols-[1fr_1.2fr_auto] gap-2">
                  <input
                    aria-label={isArabic ? "اسم الحقل" : "Nom du champ"}
                    placeholder={
                      isArabic
                        ? "مثال: API Token أو Account ID"
                        : "Ex. API Token ou Account ID"
                    }
                    list={`credential-field-options-${field.id}`}
                    value={field.name}
                    onChange={(event) =>
                      updateCredentialField(field.id, { name: event.target.value })
                    }
                    className="min-w-0 rounded-lg border border-zinc-700 bg-[#1d1d1f] px-2 py-3 text-xs"
                  />
                  <datalist id={`credential-field-options-${field.id}`}>
                    {["apiKey", "apiToken", "accountId", "username", "password"].map(
                      (fieldName) => (
                        <option key={fieldName} value={fieldName} />
                      ),
                    )}
                  </datalist>
                  <input
                    aria-label={isArabic ? "قيمة سرية" : "Valeur secrète"}
                    type="password"
                    autoComplete="new-password"
                    placeholder={isArabic ? "قيمة سرية" : "Valeur secrète"}
                    value={field.value}
                    onChange={(event) =>
                      updateCredentialField(field.id, { value: event.target.value })
                    }
                    className="min-w-0 rounded-lg border border-zinc-700 bg-[#1d1d1f] px-2 py-3 text-xs"
                  />
                  {credentialFields.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCredentialFields((current) =>
                          current.filter((entry) => entry.id !== field.id),
                        )
                      }
                      className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800"
                      aria-label={isArabic ? "حذف الحقل" : "Supprimer le champ"}
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  setCredentialFields((current) => [
                    ...current,
                    { id: nextCredentialFieldId, name: "", value: "" },
                  ]);
                  setNextCredentialFieldId((current) => current + 1);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-purple-300"
              >
                <Plus size={14} />
                {isArabic ? "إضافة حقل" : "Ajouter un champ"}
              </button>
            </div>
            )}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-zinc-700 p-4">
            <button
              type="button"
              onClick={resetForm}
              disabled={saving}
              className="rounded-lg border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-300 hover:bg-zinc-800"
            >
              {isArabic ? "إغلاق" : "Fermer"}
            </button>
            <button
              type="submit"
              disabled={saving || loading || !selectedStoreId}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-purple-700 px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {editingId ? <Save size={16} /> : <Plus size={16} />}
              {saving
                ? isArabic
                  ? "جارٍ الحفظ…"
                  : "Enregistrement…"
                : editingId
                  ? isArabic
                    ? "حفظ التعديلات"
                    : "Enregistrer les modifications"
                  : isArabic
                    ? "حفظ شركة التوصيل"
                    : "Enregistrer le transporteur"}
            </button>
            </div>
          </form>
          </div>
          )}
        </div>
      )}
    </section>
  );
}
