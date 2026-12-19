"use client";

import * as React from "react";
import { Check, Copy, Download, Share2, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ShareModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  imageUrl: string | null;
  imageBlob: Blob | null;
  filename: string;
  onDownload: () => void;
}

const emptySubscribe = () => () => {};
const getCopySupportedSnapshot = () =>
  typeof navigator !== "undefined" &&
  typeof navigator.clipboard?.write === "function" &&
  typeof ClipboardItem !== "undefined";
const getCopySupportedServerSnapshot = () => false;

export function ShareModal({
  open,
  onOpenChange,
  imageUrl,
  imageBlob,
  filename,
  onDownload,
}: ShareModalProps) {
  const [copied, setCopied] = React.useState(false);
  const copySupported = React.useSyncExternalStore(
    emptySubscribe,
    getCopySupportedSnapshot,
    getCopySupportedServerSnapshot
  );

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setCopied(false);
    }
    onOpenChange(nextOpen);
  };

  const handleCopyImage = async () => {
    if (!imageBlob || !copySupported) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": imageBlob }),
      ]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90dvh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="size-4 text-primary" />
            완성 이미지 미리보기
          </DialogTitle>
          <DialogDescription>
            현재 브라우저에서는 직접 공유하기(Web Share API)를 지원하지 않아요.
            아래 이미지를 저장하거나 복사해서 친구에게 보내 보세요.
          </DialogDescription>
        </DialogHeader>

        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-auto rounded-xl bg-muted/60 p-4 ring-1 ring-border">
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt="완성된 포토부스 사진"
              className="max-h-[50dvh] w-auto rounded-sm object-contain shadow-lg"
            />
          ) : (
            <div className="py-12 text-sm text-muted-foreground">이미지를 생성하는 중...</div>
          )}
          <p className="mt-3 text-center text-xs text-muted-foreground">
            모바일에서는 이미지를 길게 눌러 사진함에 바로 저장할 수 있습니다.
            <br />
            <span className="font-mono text-[11px]">{filename}</span>
          </p>
          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-emerald-400">
            <ShieldCheck className="size-3.5 shrink-0" />
            <span>사진은 외부로 전송되지 않습니다</span>
          </div>
        </div>

        <DialogFooter className="sm:justify-between">
          {copySupported ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={handleCopyImage}
              disabled={!imageBlob}
              className="w-full sm:w-auto"
            >
              {copied ? (
                <>
                  <Check className="size-4 text-emerald-600" />
                  복사 완료!
                </>
              ) : (
                <>
                  <Copy className="size-4" />
                  이미지 복사
                </>
              )}
            </Button>
          ) : (
            <div className="hidden sm:block" />
          )}

          <Button
            type="button"
            size="lg"
            onClick={onDownload}
            disabled={!imageBlob}
            className="w-full sm:w-auto"
          >
            <Download className="size-4" />
            PNG 다운로드
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
