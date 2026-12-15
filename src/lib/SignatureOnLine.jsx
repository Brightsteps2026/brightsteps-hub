// Puts the principal's signature on a signature line, placed the way Myri signs a
// printed card by hand (her photo, 15 Dec 2026): starting at the left of the line,
// about 57% of the line's width, with the base of the letters resting on the line
// and the first stroke and the tail of the "y" dropping below it.
//
// Render it directly above the element whose top border is the line. It takes no
// space itself: the image hangs from the line and is shifted down by 40% of its own
// height (the line sits about 60% down the tightly cropped image). Sizes are shares
// of the line and of the image, so it holds at any width (phone, desktop, print).
export const SIGNATURE_SPACE = 52; // px to leave above the line for the image

export function SignatureOnLine({ src }) {
  if (!src) return null;
  return (
    <div style={{ position: "relative", height: 0 }}>
      <img
        src={src}
        alt=""
        style={{
          position: "absolute", left: "3%", bottom: 0,
          width: "57%", maxWidth: 320, height: "auto",
          transform: "translateY(40%)", pointerEvents: "none", zIndex: 1
        }}
      />
    </div>
  );
}
