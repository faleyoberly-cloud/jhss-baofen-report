import React, { useEffect, useRef, useState } from "react";
import { Award, ExternalLink, X } from "lucide-react";
import { baofenIframeSrc, normalizeWorkOrderId } from "./baofen-link";

/**
 * 家辉教学教研中台（new-admin-teach.jhpy.com）× 高三保分报告系统
 * ------------------------------------------------------------
 * 适配技术栈：React + Vite + Tailwind CSS + Lucide Icons
 * 接入位置：测评管理 -> 测评工单 (/evaluationWorkOrders)
 *   1. GuaranteeToolbarButton：页面右上角工具栏小按钮「保分报告系统」
 *   2. GuaranteeWorkOrderActionButton：工单表格行内操作列小按钮「保分报告」
 */

export const MP_DICT = {
  PRODUCT_LINE_HIGH_SCHOOL_SISHU: "350848578677248000", // 高中私塾
  GRADE_SENIOR_3: "910000000000000002",                  // 高三
  EVALUATION_TYPE_STAGE: "STAGE",                        // 阶段考
  REVIEW_STATUS_COMPLETED: "COMPLETED",                  // 已批阅
} as const;

export interface EvaluationWorkOrderRow {
  id: string | number;
  productLineId?: string | number;
  productLineIds?: ReadonlyArray<string | number>;
  productLineName?: string;
  gradeId?: string | number;
  gradeName?: string;
  evaluationType?: string;
  reviewStatus?: string;
  validity?: string;
  studentName?: string;
  studentNo?: string;
  paperId?: string;
  paperName?: string;
  subjectName?: string;
  createTime?: string;
  reviewedAt?: string;
}

export interface GuaranteeButtonProps {
  /** 保分系统部署地址（内网反代如 "/baofen" 或云端 "https://jhss-baofen.online"） */
  baofenBaseUrl?: string;
  /** 当前中台登录老师姓名，透传给保分报告作为默认规划顾问/主讲落款 */
  currentUserName?: string;
}

/** 前端侧快速判断：仅对「高中私塾 + 高三 + 阶段考 + 已批阅有效单」展示快捷入口 */
export function isEligibleGuaranteeWorkOrder(row: EvaluationWorkOrderRow): boolean {
  const products = row.productLineId === undefined ? (row.productLineIds ?? []) : [row.productLineId];
  const subjectKnown = !row.subjectName || ["语文", "数学", "英语", "物理", "化学"].includes(row.subjectName);
  return products.some(id => String(id) === MP_DICT.PRODUCT_LINE_HIGH_SCHOOL_SISHU) &&
    String(row.gradeId) === MP_DICT.GRADE_SENIOR_3 &&
    row.evaluationType?.toUpperCase() === MP_DICT.EVALUATION_TYPE_STAGE &&
    row.reviewStatus?.toUpperCase() === MP_DICT.REVIEW_STATUS_COMPLETED &&
    row.validity?.toUpperCase() !== "INVALID" && subjectKnown && !!normalizeWorkOrderId(row.id);
}

/** 弹窗容器：以 iframe 无感嵌入保分报告系统，并透传当前登录老师上下文 */
const GuaranteeEmbedModal: React.FC<{
  open: boolean;
  title: string;
  iframeSrc: string;
  currentUserName?: string;
  onClose: () => void;
}> = ({ open, title, iframeSrc, currentUserName, onClose }) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleLoad = () => {
    if (!iframeRef.current?.contentWindow || !currentUserName) return;
    try {
      const targetOrigin = new URL(iframeSrc).origin;
      iframeRef.current.contentWindow.postMessage(
        {
          type: "JH_MP_CONTEXT",
          teacherName: currentUserName,
          advisorName: currentUserName,
          theme: "light",
        },
        targetOrigin
      );
    } catch {
      // Ignore cross-origin formatting issues
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="flex h-[94vh] w-[96vw] max-w-[1440px] flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Award className="h-4 w-4 text-purple-700" />
            <span>{title}</span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={iframeSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              新标签页打开
            </a>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-3 py-1 text-xs font-medium text-white hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" />
              关闭
            </button>
          </div>
        </div>
        <iframe
          ref={iframeRef}
          src={iframeSrc}
          title={title}
          onLoad={handleLoad}
          referrerPolicy="no-referrer"
          className="h-full w-full flex-1 border-0 bg-white"
        />
      </div>
    </div>
  );
};

/** 入口 1：测评工单页右上角小按钮（打开完整高三保分报告工作台） */
export const GuaranteeToolbarButton: React.FC<GuaranteeButtonProps> = ({
  baofenBaseUrl = import.meta.env.VITE_BAOFEN_BASE_URL || "/baofen",
  currentUserName = "",
}) => {
  const [open, setOpen] = useState(false);
  const src = baofenIframeSrc(baofenBaseUrl);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg bg-purple-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-purple-800"
      >
        <Award className="h-3.5 w-3.5" />
        保分报告
      </button>
      <GuaranteeEmbedModal
        open={open}
        title="家辉高中私塾 · 高三保分报告系统"
        iframeSrc={src}
        currentUserName={currentUserName}
        onClose={() => setOpen(false)}
      />
    </>
  );
};

/** 入口 2：测评工单表格行内小按钮（一键直达该生双面 A4 保分报告预览与下载） */
export const GuaranteeWorkOrderActionButton: React.FC<
  GuaranteeButtonProps & { row: EvaluationWorkOrderRow }
> = ({
  row,
  baofenBaseUrl = import.meta.env.VITE_BAOFEN_BASE_URL || "/baofen",
  currentUserName = "",
}) => {
  const [open, setOpen] = useState(false);
  if (!isEligibleGuaranteeWorkOrder(row)) return null;

  const src = baofenIframeSrc(baofenBaseUrl, normalizeWorkOrderId(row.id));

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-md border border-purple-200 bg-purple-50 px-2 py-1 text-xs font-semibold text-purple-800 transition hover:bg-purple-700 hover:text-white"
        title="打开该生专属双面 A4 保分报告（家长版 / 教师讲评版 / 手机链接）"
      >
        <Award className="h-3 w-3" />
        保分报告
      </button>
      <GuaranteeEmbedModal
        open={open}
        title={`${row.studentName || "学生"} · ${row.subjectName || ""}专属保分报告`}
        iframeSrc={src}
        currentUserName={currentUserName}
        onClose={() => setOpen(false)}
      />
    </>
  );
};
