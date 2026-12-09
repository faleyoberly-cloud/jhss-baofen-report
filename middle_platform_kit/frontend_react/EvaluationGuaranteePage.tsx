import React, { useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { baofenIframeSrc, normalizeWorkOrderId } from "./baofen-link";

/**
 * 教研中台左侧菜单「测评管理 -> 保分报告」独立路由页
 * 推荐路由路径：/evaluationGuarantee
 * 推荐权限码：evaluation:guarantee:view
 */
export const EvaluationGuaranteePage: React.FC<{
  baofenBaseUrl?: string;
  currentUser?: { name?: string; realName?: string };
}> = ({
  baofenBaseUrl = import.meta.env.VITE_BAOFEN_BASE_URL || "/baofen",
  currentUser,
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [searchParams] = useSearchParams();
  const userName = currentUser?.realName || currentUser?.name || "";

  const iframeSrc = baofenIframeSrc(baofenBaseUrl, normalizeWorkOrderId(searchParams.get("workOrderId")));

  const handleLoad = () => {
    if (!iframeRef.current?.contentWindow || !userName) return;
    try {
      const targetOrigin = new URL(iframeSrc).origin;
      iframeRef.current.contentWindow.postMessage(
        { type: "JH_MP_CONTEXT", teacherName: userName, advisorName: userName, theme: "light" },
        targetOrigin
      );
    } catch {
      // Ignore
    }
  };

  return (
    <div className="flex h-[calc(100vh-56px)] w-full flex-col overflow-hidden bg-white">
      <iframe
        ref={iframeRef}
        src={iframeSrc}
        title="家辉高中私塾 · 高三保分报告系统"
        onLoad={handleLoad}
        referrerPolicy="no-referrer"
        className="h-full w-full flex-1 border-0"
      />
    </div>
  );
};

export default EvaluationGuaranteePage;
