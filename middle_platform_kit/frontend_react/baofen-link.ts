const WORK_ORDER_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export function normalizeWorkOrderId(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value)) value = String(value);
  return typeof value === "string" && WORK_ORDER_ID.test(value) ? value : undefined;
}

export function baofenIframeSrc(base: string, id?: string): string {
  const url = new URL(base.replace(/\/+$/, "") + "/", window.location.origin);
  if (url.username || url.password || (url.protocol !== "https:" && url.origin !== window.location.origin)) {
    throw new Error("保分报告地址须使用 HTTPS 或中台同源代理");
  }
  url.search = "";
  url.hash = "";
  url.searchParams.set("embed", "middle-platform");
  if (id) {
    url.searchParams.set("workOrderId", id);
    url.searchParams.set("action", "report");
  }
  return url.href;
}
