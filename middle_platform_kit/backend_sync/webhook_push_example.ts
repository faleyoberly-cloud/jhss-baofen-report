import crypto from "crypto";

/**
 * 中台 Node.js / TypeScript 后端推送示例：工单批阅完成事件 -> 保分报告系统
 */
export interface BaofenPushOptions {
  webhookUrl: string;      // 内网 FastAPI: http://baofen-svc:8765/api/middle-platform/work-order-graded
                           // EdgeOne 云端: https://baofen.jhss.vip/api/middle-platform-sync
  webhookSecret?: string;  // HMAC-SHA256 签名密钥，接收端为 FastAPI 的 JHSS_MP_WEBHOOK_SECRET 或 EdgeOne 的 JHSS_MP_HMAC_SECRET
  apiToken?: string;       // 仅 FastAPI 可选 Bearer Token (JHSS_MP_API_TOKEN)
}

export async function pushWorkOrderToBaofen(
  payload: Record<string, unknown>,
  opts: BaofenPushOptions
) {
  if (!opts.webhookSecret && !opts.apiToken) throw new Error("缺少中台推送凭据");
  const rawBody = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const headers: Record<string, string> = {
    "Content-Type": "application/json; charset=utf-8",
    "X-JHSS-Timestamp": timestamp,
  };
  if (opts.webhookSecret) {
    headers["X-JHSS-Signature"] = crypto
      .createHmac("sha256", opts.webhookSecret)
      .update(`${timestamp}.${rawBody}`, "utf8")
      .digest("hex");
  }
  if (!opts.webhookSecret && opts.apiToken) {
    headers["Authorization"] = `Bearer ${opts.apiToken}`;
  }

  const res = await fetch(opts.webhookUrl, { method: "POST", headers, body: rawBody, redirect: "error", signal: AbortSignal.timeout(10000) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`保分工单推送失败（HTTP ${res.status}）`);
  }
  return data;
}
