export type ProjectFileKind =
  | "contract"
  | "project"
  | "drawing"
  | "measurement"
  | "spec"
  | "other";

export const PROJECT_FILE_KINDS: readonly ProjectFileKind[] = [
  "contract",
  "project",
  "drawing",
  "measurement",
  "spec",
  "other",
];

export const PROJECT_FILE_KIND_LABELS: Record<ProjectFileKind, string> = {
  contract: "Договор",
  project: "Согласованный проект",
  drawing: "Чертёж",
  measurement: "Замерный лист",
  spec: "Спецификация",
  other: "Другое",
};
