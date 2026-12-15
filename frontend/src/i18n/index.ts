import i18n from "i18next";
import { initReactI18next } from "react-i18next";

export const LOCALE_STORAGE_KEY = "stockledger_locale";

export type SupportedLocale = "en" | "hi";

const resources = {
  en: {
    translation: {
      nav: {
        dashboard: "Dashboard",
        warehouses: "Warehouses",
        items: "Items",
        resources: "Resources",
        allocations: "Allocations",
        lots: "Lots & Serials",
        salesOrders: "Sales Orders",
        cycleCounts: "Cycle Counts",
        workOrders: "Work Orders",
        aiInsights: "AI Insights",
        auditLog: "Audit Log",
        reports: "Reports",
        team: "Team",
        customFields: "Custom Fields",
      },
      dashboard: {
        title: "Dashboard",
        customize: "Customize",
        doneEditing: "Done editing",
        newWarehouse: "New warehouse",
        newAllocation: "New allocation",
        saveLayout: "Save layout",
        resetDefault: "Reset default",
        recentAllocations: "Recent Allocations",
        operationalInsights: "Operational Insights",
        loadSampleData: "Load sample data",
      },
      common: {
        save: "Save",
        cancel: "Cancel",
        delete: "Delete",
        edit: "Edit",
        viewAll: "View all",
        language: "Language",
      },
    },
  },
  hi: {
    translation: {
      nav: {
        dashboard: "डैशबोर्ड",
        warehouses: "गोदाम",
        items: "वस्तुएँ",
        resources: "संसाधन",
        allocations: "आवंटन",
        lots: "लॉट और सीरियल",
        salesOrders: "बिक्री ऑर्डर",
        cycleCounts: "साइकिल काउंट",
        workOrders: "कार्य ऑर्डर",
        aiInsights: "एआई अंतर्दृष्टि",
        auditLog: "ऑडिट लॉग",
        reports: "रिपोर्ट",
        team: "टीम",
        customFields: "कस्टम फ़ील्ड",
      },
      dashboard: {
        title: "डैशबोर्ड",
        customize: "अनुकूलित करें",
        doneEditing: "संपादन पूर्ण",
        newWarehouse: "नया गोदाम",
        newAllocation: "नया आवंटन",
        saveLayout: "लेआउट सहेजें",
        resetDefault: "डिफ़ॉल्ट रीसेट करें",
        recentAllocations: "हाल के आवंटन",
        operationalInsights: "परिचालन अंतर्दृष्टि",
        loadSampleData: "नमूना डेटा लोड करें",
      },
      common: {
        save: "सहेजें",
        cancel: "रद्द करें",
        delete: "हटाएँ",
        edit: "संपादित करें",
        viewAll: "सभी देखें",
        language: "भाषा",
      },
    },
  },
};

function getInitialLocale(): SupportedLocale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === "hi" || saved === "en") return saved;
  } catch {
    /* storage unavailable */
  }
  return "en";
}

i18n.use(initReactI18next).init({
  resources,
  lng: getInitialLocale(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export function setAppLocale(locale: SupportedLocale) {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    /* storage unavailable */
  }
  void i18n.changeLanguage(locale);
}

export function formatNumber(value: number, locale?: string): string {
  const loc = locale || i18n.language || "en";
  return new Intl.NumberFormat(loc === "hi" ? "hi-IN" : "en-US").format(value);
}

export function formatDate(value: number | Date, locale?: string): string {
  const loc = locale || i18n.language || "en";
  return new Intl.DateTimeFormat(loc === "hi" ? "hi-IN" : "en-US", {
    dateStyle: "medium",
  }).format(typeof value === "number" ? new Date(value) : value);
}

export function formatCurrency(value: number, currency = "USD", locale?: string): string {
  const loc = locale || i18n.language || "en";
  return new Intl.NumberFormat(loc === "hi" ? "hi-IN" : "en-US", {
    style: "currency",
    currency,
  }).format(value);
}

export default i18n;
