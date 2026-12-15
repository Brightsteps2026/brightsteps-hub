// Puts the principal's signature on a signature line.
//
// Render it directly above the element whose top border is the line. It takes no
// space itself: the image hangs from the line, right-aligned, and is shifted down by
// 18% of its own height. The stored image is levelled and tightly cropped, so the
// signature sits just above the line and only the tail of the "y" crosses it
// (Myri, 15 Dec 2026: crossing the letters looked crossed out). Because the shift is
// a share of the image's own height, it holds at any width (phone, desktop, print).
export const SIGNATURE_SPACE = 48; // px to leave above the line for the image

export function SignatureOnLine({ src, width = 170 }) {
  if (!src) return null;
  return (
    <div style={{ position: "relative", height: 0 }}>
      <img
        src={src}
        alt=""
        style={{
          position: "absolute", right: 0, bottom: 0,
          width: `min(100%, ${width}px)`, height: "auto", maxWidth: "none",
          transform: "translateY(18%)", pointerEvents: "none", zIndex: 1
        }}
      />
    </div>
  );
}
