"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, Save, ShieldCheck, Trash2, Truck, X } from "lucide-react";
import { useLocale } from "@/providers/locale-provider";
import { ECOTRACK_PROVIDER_CODE } from "@/lib/delivery/constants";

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
  createdAt: string;
  hasCredentials: boolean;
}

interface IntegrationsResponse {
  stores: StoreOption[];
  integrations: DeliveryIntegration[];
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
    Array.isArray((value as IntegrationsResponse).integrations)
  );
}

export function DeliveryIntegrationsPanel() {
  const { locale } = useLocale();
  const isArabic = locale === "ar";
  const [stores, setStores] = useState<StoreOption[]>([]);
  const [integrations, setIntegrations] = useState<DeliveryIntegration[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState("");
  const [courierName, setCourierName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [credentialFields, setCredentialFields] = useState<CredentialField[]>([
    { id: 0, name: "", value: "" },
  ]);
  const [nextCredentialFieldId, setNextCredentialFieldId] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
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
    setCredentialFields([{ id: 0, name: "", value: "" }]);
    setEditingId(null);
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
          providerCode: ECOTRACK_PROVIDER_CODE,
          courierName,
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
    setCourierName(integration.courierName);
    setBaseUrl(integration.baseUrl);
    setCredentialFields([{ id: 0, name: "", value: "" }]);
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
                  <button
                    type="button"
                    disabled
                    title={
                      isArabic
                        ? "يتطلب وثائق API رسمية"
                        : "Documentation API officielle requise"
                    }
                    className="mt-4 cursor-not-allowed rounded-lg bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-500 dark:bg-zinc-800"
                  >
                    {isArabic
                      ? "اختبار الاتصال — معلّق"
                      : "Tester la connexion — en attente"}
                  </button>
                </article>
              ))
            )}
          </div>

          <form
            onSubmit={(event) => void saveIntegration(event)}
            className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                {editingId
                  ? isArabic
                    ? "تعديل إعدادات الشركة"
                    : "Modifier le transporteur"
                  : isArabic
                    ? "إضافة شركة توصيل"
                    : "Ajouter un transporteur"}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  aria-label={isArabic ? "إلغاء التعديل" : "Annuler la modification"}
                >
                  <X size={16} />
                </button>
              )}
            </div>

            <label className="block space-y-1 text-xs font-semibold">
              <span>{isArabic ? "منصة الربط" : "Plateforme"}</span>
              <select
                value={ECOTRACK_PROVIDER_CODE}
                disabled
                className="w-full rounded-xl border border-zinc-300 bg-zinc-100 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              >
                <option value={ECOTRACK_PROVIDER_CODE}>
                  Ecotrack — transporteur indépendant
                </option>
              </select>
            </label>

            <label className="block space-y-1 text-xs font-semibold">
              <span>{isArabic ? "اسم شركة التوصيل" : "Nom du transporteur"}</span>
              <input
                required
                maxLength={120}
                value={courierName}
                onChange={(event) => setCourierName(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>

            <label className="block space-y-1 text-xs font-semibold">
              <span>{isArabic ? "رابط API الأساسي" : "URL de base API"}</span>
              <input
                required
                type="url"
                inputMode="url"
                placeholder="https://"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
              <span className="block font-normal text-zinc-500">
                {isArabic
                  ? "يُقبل HTTPS فقط. لن يُستخدم الرابط قبل مراجعة وثائق المزود."
                  : "HTTPS uniquement. L'URL ne sera pas appelée avant la vérification de la documentation."}
              </span>
            </label>

            <div className="space-y-2">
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
                    placeholder={isArabic ? "اسم الحقل" : "Nom du champ"}
                    value={field.name}
                    onChange={(event) =>
                      updateCredentialField(field.id, { name: event.target.value })
                    }
                    className="min-w-0 rounded-lg border border-zinc-300 bg-white px-2 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                  />
                  <input
                    aria-label={isArabic ? "قيمة سرية" : "Valeur secrète"}
                    type="password"
                    autoComplete="new-password"
                    placeholder={isArabic ? "قيمة سرية" : "Valeur secrète"}
                    value={field.value}
                    onChange={(event) =>
                      updateCredentialField(field.id, { value: event.target.value })
                    }
                    className="min-w-0 rounded-lg border border-zinc-300 bg-white px-2 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                  />
                  {credentialFields.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setCredentialFields((current) =>
                          current.filter((entry) => entry.id !== field.id),
                        )
                      }
                      className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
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
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
              >
                <Plus size={14} />
                {isArabic ? "إضافة حقل" : "Ajouter un champ"}
              </button>
            </div>

            <button
              type="submit"
              disabled={saving || loading || !selectedStoreId}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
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
          </form>
        </div>
      )}
    </section>
  );
}
