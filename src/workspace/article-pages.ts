import { describeCmsError } from "../cms/errors";
import { isCmsError, type CmsRecord, type ListRecordsOptions } from "../cms/types";
import type { RecordQuery } from "../lib/record-query";
import type { WorkspaceDeps } from "./record-session";
import { areValuesEqual, type RecordListState } from "./state";

export const articlePageSize = 15;

export type ArticlePage = {
  offset: number;
  total: number;
  error: string | null;
  /** Only checked articles travel between pages. */
  checked: CmsRecord[];
  /** A publish interrupted by a failed page read must recheck on Retry too. */
  needsReview?: boolean;
};

function changedSinceSelection(row: CmsRecord, fresh: CmsRecord) {
  return fresh.modifiedAt !== row.modifiedAt || fresh.publishStatus !== row.publishStatus ||
    Boolean(fresh.liveValues) !== Boolean(row.liveValues) || !areValuesEqual(row.values, fresh.values) ||
    !areValuesEqual(row.liveValues ?? {}, fresh.liveValues ?? {});
}

function articleOptions({ search, status, sort }: RecordQuery): ListRecordsOptions {
  return {
    articlePage: true,
    search: search.trim() || undefined,
    publishStatus: status === "all" ? undefined : status,
    sort: {
      key: sort === "modified-desc" ? "modifiedAt" : sort === "created-desc" ? "createdAt" : "title",
      direction: sort === "name-asc" ? "asc" : "desc"
    }
  };
}

export function createArticlePages({ store, data, setError, setNotice, selectors }: WorkspaceDeps) {
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let review = 0;
  const current = () => store.get().list;
  const active = () => store.get().collections.activeId === "articles";
  const patch = (change: Partial<RecordListState>) => store.set((state) => ({ ...state, list: { ...state.list, ...change } }));

  function cancel() {
    clearTimeout(timer);
    generation++;
    review++;
  }

  async function changedArticles(expected: CmsRecord[], valid: () => boolean) {
    const changed = new Set<string>();
    for (let i = 0; i < expected.length && valid(); i += 5) {
      await Promise.all(expected.slice(i, i + 5).map(async (row) => {
        try {
          if (changedSinceSelection(row, await data.getRecord("articles", row.id))) changed.add(row.id);
        } catch (error) {
          if (isCmsError(error) && error.code === "not_found") changed.add(row.id);
          else throw error;
        }
      }));
    }
    return changed;
  }

  async function read(offset: number, debounce = false, afterPublish = false): Promise<void> {
    if (!active()) return;
    cancel();
    const version = generation;
    const valid = () => generation === version && active();
    const page = current().articlePage;
    const needsReview = Boolean((afterPublish || page?.needsReview) && page?.checked.length);
    patch({
      records: [], isLoading: true,
      ...(needsReview && { bulkIssue: null }),
      articlePage: { offset, total: page?.total ?? 0, checked: page?.checked ?? [], error: null, needsReview }
    });
    if (debounce) {
      timer = setTimeout(() => { if (valid()) void read(offset); }, 180);
      return;
    }
    try {
      const changed = needsReview ? await changedArticles(page?.checked ?? [], valid) : new Set<string>();
      if (!valid()) return;
      const options = articleOptions(current());
      const result = await data.listRecords("articles", { ...options, offset, limit: articlePageSize });
      if (!valid()) return;
      const { records, total, articleCount } = result;
      if (articleCount === undefined) throw new Error("This API does not support paged articles. Remove the pagedArticles option to use the regular list.");
      if (offset > 0 && offset >= total) {
        return await read(Math.floor(Math.max(total - 1, 0) / articlePageSize) * articlePageSize);
      }
      const byId = new Map(records.map((record) => [record.id, record]));
      const { selectedIds, articlePage } = current();
      // Never silently replace a checked snapshot with a newer version. A
      // changed article needs a fresh checkmark before another bulk action.
      const checked = (articlePage?.checked ?? []).filter((row) => {
        const fresh = byId.get(row.id);
        return selectedIds.has(row.id) && !changed.has(row.id) && (!fresh || !changedSinceSelection(row, fresh));
      });
      const removed = selectedIds.size - checked.length;
      store.set((state) => ({
        ...state,
        list: {
          ...state.list, records, isLoading: false, articlePage: { offset, total, checked, error: null },
          ...(removed > 0 && { selectedIds: new Set(checked.map((row) => row.id)), bulkIssue: null })
        },
        collections: {
          ...state.collections,
          items: state.collections.items.map((item) => item.id === "articles" && item.count !== articleCount ? { ...item, count: articleCount } : item)
        }
      }));
      if (removed > 0) setNotice({
        title: "Selection updated",
        description: `${removed} changed or deleted ${removed === 1 ? "article was" : "articles were"} removed from the selection. ${checked.length} still selected.`
      });
    } catch (error) {
      const page = current().articlePage;
      if (valid() && page) patch({ isLoading: false, articlePage: { ...page, error: describeCmsError(error) } });
    }
  }

  function select(ids: Set<string>) {
    const { articlePage, records } = current();
    if (!articlePage) return;
    const available = new Map([...articlePage.checked, ...records].map((record) => [record.id, record]));
    const checked = [...available.values()].filter((row) => ids.has(row.id));
    patch({ selectedIds: new Set(checked.map((row) => row.id)), articlePage: { ...articlePage, checked }, bulkIssue: null });
  }

  function change(query: Partial<Pick<RecordQuery, "search" | "status" | "sort">>) {
    const list = current();
    if (!list.articlePage || (query.search ?? list.search) === list.search && (query.sort ?? list.sort) === list.sort && (query.status ?? list.status) === list.status) return;
    if (list.selectedIds.size) setNotice("Selection cleared");
    patch({ ...query, selectedIds: new Set(), bulkIssue: null, articlePage: { ...list.articlePage, checked: [] } });
    void read(0, Boolean(query.search?.trim()));
  }

  /** Never commit a bulk action against an old page snapshot. A changed
   * selection, page transition or second review supersedes this one. */
  async function reviewSelection(expected: CmsRecord[], proceed?: () => void) {
    const version = ++review;
    const valid = () => active() && version === review && selectors.selectedRecords(store.get()) === expected;
    if (!valid() || current().isLoading || current().articlePage?.error || !expected.length) return;
    try {
      const changed = await changedArticles(expected, valid);
      if (!valid()) return;
      if (!changed.size) {
        proceed?.();
        return true;
      }
      select(new Set([...current().selectedIds].filter((id) => !changed.has(id))));
      setError("Some articles changed or were deleted. They were removed from the selection. Review it and try again.");
      await read(current().articlePage?.offset ?? 0);
    } catch (error) {
      if (valid()) setError(describeCmsError(error));
    }
  }

  async function exportView(download: (records: CmsRecord[]) => void) {
    const version = generation;
    try {
      const { records, articleCount } = await data.listRecords("articles", articleOptions(current()));
      if (!active() || version !== generation) return;
      if (articleCount === undefined) throw new Error("This API does not support paged articles.");
      download(records);
    } catch (error) {
      if (active() && version === generation) setError(describeCmsError(error));
    }
  }

  return {
    read, cancel, select, change, reviewSelection, exportView,
    refresh: () => read(current().articlePage?.offset ?? 0),
    afterPublish: () => read(current().articlePage?.offset ?? 0, false, true)
  };
}

export type ArticlePages = ReturnType<typeof createArticlePages>;
