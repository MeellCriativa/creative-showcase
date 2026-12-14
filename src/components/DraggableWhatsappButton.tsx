import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { toast } from "sonner";

import { useI18n } from "@/i18n";
import { supabase } from "@/integrations/supabase/client";
import { whatsappLink } from "@/lib/catalog";
import {
  denormalizeWhatsappButtonPosition,
  normalizeWhatsappButtonPosition,
  type NormalizedButtonPosition,
  type PixelButtonPosition,
} from "@/lib/whatsappPosition";

type DraggableWhatsappButtonProps = {
  catalogId: string;
  isOwner: boolean;
  /** modo aberto pelo painel: libera o arraste mesmo se a sessão não for reconhecida */
  forceEditable?: boolean;
  phone: string;
  storeName: string;
  color: string;
  positionX: number | null;
  positionY: number | null;
};

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  left: number;
  top: number;
  moved: boolean;
};

function validSavedPosition(x: number | null, y: number | null): NormalizedButtonPosition | null {
  if (x === null || y === null || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x, y };
}

export function DraggableWhatsappButton({
  catalogId,
  isOwner,
  forceEditable = false,
  phone,
  storeName,
  color,
  positionX,
  positionY,
}: DraggableWhatsappButtonProps) {
  const { t } = useI18n();
  const editable = isOwner || forceEditable;
  const anchorRef = useRef<HTMLAnchorElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const savedPositionRef = useRef(validSavedPosition(positionX, positionY));
  const ignoreClickRef = useRef(false);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [position, setPosition] = useState<NormalizedButtonPosition | null>(
    () => validSavedPosition(positionX, positionY),
  );
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const updateViewport = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    updateViewport();
    window.addEventListener("resize", updateViewport);
    return () => window.removeEventListener("resize", updateViewport);
  }, []);

  useEffect(() => {
    const next = validSavedPosition(positionX, positionY);
    savedPositionRef.current = next;
    setPosition(next);
  }, [catalogId, positionX, positionY]);

  const pixelPosition =
    position && viewport.width > 0 && viewport.height > 0
      ? denormalizeWhatsappButtonPosition(position, viewport)
      : null;

  const buttonStyle: CSSProperties = {
    background: color,
    ...(pixelPosition
      ? { left: pixelPosition.left, top: pixelPosition.top, right: "auto" }
      : {}),
  };

  function onPointerDown(event: PointerEvent<HTMLAnchorElement>) {
    if (!editable || event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent<HTMLAnchorElement>) {
    const drag = dragRef.current;
    if (!editable || !drag || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) < 4) return;

    drag.moved = true;
    event.preventDefault();
    const nextPixelPosition: PixelButtonPosition = {
      left: drag.left + deltaX,
      top: drag.top + deltaY,
    };
    const nextRatio = normalizeWhatsappButtonPosition(nextPixelPosition, {
      width: window.innerWidth,
      height: window.innerHeight,
    });
    setPosition(nextRatio);
    setIsDragging(true);
  }

  async function finishDrag(event: PointerEvent<HTMLAnchorElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
    if (!drag.moved) return;

    ignoreClickRef.current = true;
    const nextRatio = normalizeWhatsappButtonPosition(
      { left: drag.left + event.clientX - drag.startX, top: drag.top + event.clientY - drag.startY },
      { width: window.innerWidth, height: window.innerHeight },
    );
    setPosition(nextRatio);

    const { data, error } = await supabase
      .from("catalogs")
      .update({
        whatsapp_button_position_x: nextRatio.x,
        whatsapp_button_position_y: nextRatio.y,
      })
      .eq("id", catalogId)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      setPosition(savedPositionRef.current);
      toast.error(t("catalog.whatsapp.positionSaveError"));
      return;
    }

    savedPositionRef.current = nextRatio;
    toast.success(t("catalog.whatsapp.positionSaved"));
  }

  function cancelDrag(event: PointerEvent<HTMLAnchorElement>) {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
    setPosition(savedPositionRef.current);
    ignoreClickRef.current = false;
  }

  if (!phone) return null;

  return (
    <a
      ref={anchorRef}
      href={whatsappLink(phone, t("catalog.whatsapp.helloStore", { store: storeName }))}
      target="_blank"
      rel="noopener noreferrer"
      draggable={false}
      onDragStart={(event) => event.preventDefault()}
      className={`whatsapp-float fixed z-50 grid size-14 place-items-center rounded-full text-white shadow-lg transition-transform hover:scale-110 active:scale-95 ${
        pixelPosition ? "" : "right-4 top-16"
      } ${editable ? "touch-none cursor-grab active:cursor-grabbing" : ""} ${
        isDragging ? "scale-110" : ""
      }`}
      style={buttonStyle}
      aria-label={t("catalog.whatsapp.contactStore")}
      title={editable ? t("catalog.whatsapp.dragToPlace") : t("catalog.whatsapp.contactStore")}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => void finishDrag(event)}
      onPointerCancel={cancelDrag}
      onClick={(event) => {
        if (ignoreClickRef.current) {
          event.preventDefault();
          ignoreClickRef.current = false;
        }
      }}
    >
      <svg viewBox="0 0 24 24" fill="currentColor" className="size-7">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
      </svg>
    </a>
  );
}
