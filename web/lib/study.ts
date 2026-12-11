import study from "@/data/study.json";

// The frozen study (web/data/study.json, written by launchlab/export_web.py)
export type Study = typeof study;
export const STUDY: Study = study;

// Frozen only once the data comes from the freeze run (peer review item 10).
// build_dataset.py measures as of min(now, freeze), so the freeze run writes
// generated_at equal to the freeze and every earlier build an earlier time.
// Going by the data, not the clock, a pre-freeze build deployed later never
// claims to be frozen.
export const isFrozen = (generatedAt: string, freeze: string) => Date.parse(generatedAt) >= Date.parse(freeze);
export const FROZEN = isFrozen(STUDY.generated_at, STUDY.freeze);

// "14 Dec", in UTC
export const freezeDay = (freeze: string) =>
  new Date(freeze).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const FREEZE_LABEL = `${FROZEN ? "frozen" : "freezes"} ${freezeDay(STUDY.freeze)}`;
