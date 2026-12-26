import { useEffect, useRef } from "react";
import "./settings-panel.js";

/**
 * React adapter for the framework-neutral SettingsPanel reference engine.
 * Hosts own categories metadata, persistence via onSave, loading/error states
 * and route/session state. Import ./settings-panel.css once in the host entry.
 */

export type SettingsValue = boolean | string | number;

export interface SettingsOption {
  value: string;
  label: string;
}

export interface SettingsItem {
  id: string;
  title: string;
  description?: string;
  keywords?: string[];
  type: "checkbox" | "select" | "number";
  defaultValue: SettingsValue;
  options?: SettingsOption[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}

export interface SettingsSection {
  id: string;
  title: string;
  summary?: (values: Record<string, SettingsValue>) => string;
  footer?: string;
  items: SettingsItem[];
}

export interface SettingsCategory {
  id: string;
  title: string;
  sections: SettingsSection[];
}

export interface SettingsChange {
  itemId: string;
  value: SettingsValue;
  values: Record<string, SettingsValue>;
}

export interface SettingsLabels {
  title: string;
  searchPlaceholder: string;
  filterButton: string;
  filterOption: string;
  filterHint: string;
  clearFilters: string;
  navLabel: string;
  mobileNavLabel: string;
}

export interface SettingsPanelProps {
  categories: SettingsCategory[];
  initialValues?: Record<string, SettingsValue>;
  onSave: (change: SettingsChange) => Promise<void> | void;
  labels?: Partial<SettingsLabels>;
  className?: string;
}

interface SettingsPanelController {
  getValues(): Record<string, SettingsValue>;
  setValues(values?: Record<string, SettingsValue>): void;
  reset(): void;
  destroy(): void;
}

interface EngineOptions {
  mount: HTMLElement;
  categories: SettingsCategory[];
  initialValues?: Record<string, SettingsValue>;
  onSave: (change: SettingsChange) => Promise<void> | void;
  labels?: Partial<SettingsLabels>;
}

export default function SettingsPanel({
  categories,
  initialValues,
  onSave,
  labels,
  className = "sp-settings-host",
}: SettingsPanelProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onSaveRef = useRef(onSave);
  const initialValuesRef = useRef(initialValues);
  const labelsRef = useRef(labels);
  onSaveRef.current = onSave;
  initialValuesRef.current = initialValues;
  labelsRef.current = labels;

  useEffect(() => {
    const mount = hostRef.current;
    if (!mount) return;
    const factory = (
      window as unknown as {
        createSettingsPanel?: (options: EngineOptions) => SettingsPanelController;
      }
    ).createSettingsPanel;
    if (typeof factory !== "function") {
      throw new Error("SettingsPanel engine is not loaded");
    }
    const controller = factory({
      mount,
      categories,
      initialValues: initialValuesRef.current,
      labels: labelsRef.current,
      onSave: (change) => onSaveRef.current(change),
    });
    return () => controller.destroy();
  }, [categories]);

  return <div ref={hostRef} className={className} />;
}
