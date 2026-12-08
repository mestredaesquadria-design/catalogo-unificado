import type { StudioPage } from '../types/studio';

interface PageThumbnailPreviewProps {
  page: StudioPage;
  maxWidth: number;
  maxHeight: number;
}

export function PageThumbnailPreview({
  page,
  maxWidth,
  maxHeight,
}: PageThumbnailPreviewProps) {
  const rotated = page.rotation === 90 || page.rotation === 270;
  const effW = rotated ? page.height : page.width;
  const effH = rotated ? page.width : page.height;
  const scale = Math.min(maxWidth / effW, maxHeight / effH);
  const boxW = Math.max(12, Math.round(effW * scale));
  const boxH = Math.max(12, Math.round(effH * scale));

  const innerTransform =
    page.rotation === 90
      ? `translate(${effW}px, 0px) rotate(90deg)`
      : page.rotation === 180
        ? `translate(${effW}px, ${effH}px) rotate(180deg)`
        : page.rotation === 270
          ? `translate(0px, ${effH}px) rotate(-90deg)`
          : 'none';

  return (
    <div
      className="relative overflow-hidden bg-white shadow-xs shrink-0"
      style={{ width: boxW, height: boxH }}
    >
      <div
        style={{
          width: effW,
          height: effH,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          pointerEvents: 'none',
        }}
      >
        <div
          style={{
            width: page.width,
            height: page.height,
            position: 'relative',
            overflow: 'hidden',
            backgroundColor: page.backgroundColor || '#FFFFFF',
            backgroundImage: page.backgroundGradient || undefined,
            transform: innerTransform,
            transformOrigin: 'top left',
          }}
        >
          {page.backgroundImage && (
            <img
              src={page.backgroundImage}
              alt=""
              referrerPolicy="no-referrer"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                opacity: page.backgroundOpacity ?? 1,
              }}
            />
          )}
          {page.pdfRasterUrl && (
            <img
              src={page.pdfRasterUrl}
              alt=""
              referrerPolicy="no-referrer"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'fill',
              }}
            />
          )}
          {page.elements.map((el) => {
            if (el.visible === false) return null;
            return (
              <div key={el.id}>
                {el.isNativePdfEdit && el.maskRect && (
                  <div
                    style={{
                      position: 'absolute',
                      left: el.maskRect.x - 1,
                      top: el.maskRect.y - 1,
                      width: el.maskRect.width + 2,
                      height: el.maskRect.height + 2,
                      backgroundColor: el.maskRect.color || '#FFFFFF',
                    }}
                  />
                )}
                <div
                  style={{
                    position: 'absolute',
                    left: el.x,
                    top: el.y,
                    width: el.width,
                    height: el.height,
                    opacity: el.opacity ?? 1,
                    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  }}
                >
                  {el.type === 'shape' && el.shapeKind === 'circle' && (
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        borderRadius: '50%',
                        backgroundColor: el.fill || 'transparent',
                        border:
                          el.stroke && (el.strokeWidth ?? 0) > 0
                            ? `${el.strokeWidth}px solid ${el.stroke}`
                            : undefined,
                      }}
                    />
                  )}
                  {el.type === 'shape' && el.shapeKind !== 'circle' && (
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        borderRadius: el.borderRadius ?? (el.shapeKind === 'rounded' ? 8 : 0),
                        backgroundColor: el.fill || 'transparent',
                        border:
                          el.stroke && (el.strokeWidth ?? 0) > 0
                            ? `${el.strokeWidth}px solid ${el.stroke}`
                            : undefined,
                      }}
                    />
                  )}
                  {el.type === 'line' && (
                    <div
                      style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        top: '50%',
                        borderTop: `${el.strokeWidth ?? 2}px ${el.lineStyle ?? 'solid'} ${el.stroke || '#0F172A'}`,
                      }}
                    />
                  )}
                  {el.type === 'image' && el.src && (
                    <img
                      src={el.src}
                      alt=""
                      referrerPolicy="no-referrer"
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: el.objectFit || 'cover',
                        borderRadius: el.borderRadius ?? 0,
                      }}
                    />
                  )}
                  {el.type === 'text' && (
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        fontFamily: `"${el.fontFamily || 'DM Sans'}", sans-serif`,
                        fontSize: el.fontSize ?? 14,
                        fontWeight: el.fontWeight ?? '400',
                        fontStyle: el.fontStyle ?? 'normal',
                        textAlign: el.textAlign ?? 'left',
                        lineHeight: el.lineHeight ?? 1.35,
                        letterSpacing: el.letterSpacing ?? 0,
                        color: el.color || '#111827',
                        backgroundColor: el.textBackground || 'transparent',
                        padding: el.textPadding ?? 0,
                        whiteSpace: 'pre-wrap',
                        overflow: 'hidden',
                      }}
                    >
                      {el.text}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
