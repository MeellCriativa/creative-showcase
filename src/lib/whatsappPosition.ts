export const WHATSAPP_FLOAT_SIZE = 56;
export const WHATSAPP_FLOAT_MARGIN = 8;

export type NormalizedButtonPosition = {
  x: number;
  y: number;
};

export type PixelButtonPosition = {
  left: number;
  top: number;
};

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

export function clampWhatsappButtonPosition(
  position: PixelButtonPosition,
  viewport: { width: number; height: number },
): PixelButtonPosition {
  const maxLeft = Math.max(
    WHATSAPP_FLOAT_MARGIN,
    viewport.width - WHATSAPP_FLOAT_SIZE - WHATSAPP_FLOAT_MARGIN,
  );
  const maxTop = Math.max(
    WHATSAPP_FLOAT_MARGIN,
    viewport.height - WHATSAPP_FLOAT_SIZE - WHATSAPP_FLOAT_MARGIN,
  );

  return {
    left: clamp(position.left, WHATSAPP_FLOAT_MARGIN, maxLeft),
    top: clamp(position.top, WHATSAPP_FLOAT_MARGIN, maxTop),
  };
}

export function normalizeWhatsappButtonPosition(
  position: PixelButtonPosition,
  viewport: { width: number; height: number },
): NormalizedButtonPosition {
  const clamped = clampWhatsappButtonPosition(position, viewport);
  const horizontalTravel = Math.max(
    1,
    viewport.width - WHATSAPP_FLOAT_SIZE - WHATSAPP_FLOAT_MARGIN * 2,
  );
  const verticalTravel = Math.max(
    1,
    viewport.height - WHATSAPP_FLOAT_SIZE - WHATSAPP_FLOAT_MARGIN * 2,
  );

  return {
    x: clamp((clamped.left - WHATSAPP_FLOAT_MARGIN) / horizontalTravel, 0, 1),
    y: clamp((clamped.top - WHATSAPP_FLOAT_MARGIN) / verticalTravel, 0, 1),
  };
}

export function denormalizeWhatsappButtonPosition(
  position: NormalizedButtonPosition,
  viewport: { width: number; height: number },
): PixelButtonPosition {
  const horizontalTravel = Math.max(
    1,
    viewport.width - WHATSAPP_FLOAT_SIZE - WHATSAPP_FLOAT_MARGIN * 2,
  );
  const verticalTravel = Math.max(
    1,
    viewport.height - WHATSAPP_FLOAT_SIZE - WHATSAPP_FLOAT_MARGIN * 2,
  );

  return clampWhatsappButtonPosition(
    {
      left: WHATSAPP_FLOAT_MARGIN + clamp(position.x, 0, 1) * horizontalTravel,
      top: WHATSAPP_FLOAT_MARGIN + clamp(position.y, 0, 1) * verticalTravel,
    },
    viewport,
  );
}
