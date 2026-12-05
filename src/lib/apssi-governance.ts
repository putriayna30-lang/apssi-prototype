export type GovernanceChapter = {
  id: string;
  parent_id: string | null;
};

export type OfficerContext = {
  chapter_id: string | null;
  chapter_level: string | null;
  is_admin: boolean;
};

export type KtaReviewAction = {
  stage: "dpc" | "dpd";
  decision: "recommend" | "reject" | "approve";
};

export function getApssiChapterScope(
  chapters: readonly GovernanceChapter[],
  context: OfficerContext | null,
): string[] {
  if (!context) return [];
  if (context.is_admin || context.chapter_level === "pusat") {
    return chapters.map((chapter) => chapter.id);
  }
  if (!context.chapter_id) return [];

  const childrenByParent = new Map<string, string[]>();
  for (const chapter of chapters) {
    if (!chapter.parent_id) continue;
    const children = childrenByParent.get(chapter.parent_id) ?? [];
    children.push(chapter.id);
    childrenByParent.set(chapter.parent_id, children);
  }

  const scope = new Set([context.chapter_id]);
  const pending = [context.chapter_id];
  while (pending.length) {
    const parentId = pending.pop();
    if (!parentId) continue;
    for (const childId of childrenByParent.get(parentId) ?? []) {
      if (scope.has(childId)) continue;
      scope.add(childId);
      pending.push(childId);
    }
  }
  return [...scope];
}

export function getApssiKtaReviewActions(
  status: string,
  context: OfficerContext | null,
): KtaReviewAction[] {
  if (!context) return [];
  if (["pending", "pending_dpc"].includes(status) && (context.is_admin || context.chapter_level === "kab_kota")) {
    return [
      { stage: "dpc", decision: "recommend" },
      { stage: "dpc", decision: "reject" },
    ];
  }
  if (
    status === "verified_dpc" &&
    (context.is_admin || ["pusat", "provinsi"].includes(context.chapter_level ?? ""))
  ) {
    return [
      { stage: "dpd", decision: "approve" },
      { stage: "dpd", decision: "reject" },
    ];
  }
  return [];
}
