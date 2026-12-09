import study from "@/data/study.json";

// The frozen study (web/data/study.json, written by launchlab/export_web.py)
export type Study = typeof study;
export const STUDY: Study = study;
